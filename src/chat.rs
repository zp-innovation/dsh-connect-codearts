//! CodeArts 对话：出站请求构造、流内错误判定、聚合与首包门的接线（wasm 版）。
//!
//! ── 上游协议 ────────────────────────────────────────────────
//! 对话打 POST {base}/api/v2/chat/completions，除标准 OpenAI 形状外还要带模型名
//! 三个头（model-id/model-name/x-model-id），福利模型额外带 maas_type: benefit。
//! 这些头全部参与签名，必须与 body 一起决定。
//!
//! ── wasm 版与 native 的差异 ────────────────────────────────
//! 请求恒为流（gateway 对非流式客户端自行聚合，sdk stream_head 固定 SSE）；
//! 会话槽走宿主 codearts.session.*（并发上限/心跳由宿主代管）；
//! SSE 解析用 sdk SseDecoder（data 载荷逐条出来，事件重序列化天然安全）。
use agent2api_wasm_sdk::{self as sdk, http, json, sse::SseDecoder, Error, Result, Value};
use std::collections::BTreeMap;

use crate::account::Credential;
use crate::endpoints;
use crate::errors;
use crate::models;
use crate::session_guard::SessionGuard;
use crate::size_gate;
use crate::stream_fault::{self, StreamFault};
use crate::tool_names::{self, Restorer};
use crate::util;

/// SSE 结束哨兵。
pub const DONE_SENTINEL: &str = "[DONE]";
/// 实测的可用上界（错误文案判据用）：5,310,247 字节走得过去，6,372,244 起被拒。
pub const SIZE_CEILING_KNOWN_BYTES: i64 = 6 * 1024 * 1024;
/// 客户端 max_tokens 小值门槛：撑不下思考的额度要抬，否则「成功的空回答」。
pub const SHORT_OUTPUT_TOKENS: i64 = 1024;
pub const THINKING_RESERVE: i64 = 1024;
/// 一次响应里最多接受多少个并行 tool_call（内存防线，不是协议）。
#[allow(dead_code)] // 非流式聚合路径专用（gateway 恒走流式，保留 native 语义）
const MAX_TOOL_CALLS: usize = 64;
/// 首包缓冲上限（事件条数/字节双闸，防无界缓冲；对齐 native HEAD_BUFFER_LIMIT 语义）。
const HEAD_PENDING_EVENTS: usize = 128;
const HEAD_PENDING_BYTES: usize = 64 * 1024;

/// 一次对话请求要用的头（不含签名；签名在 build_upstream_request 里做）。
pub struct HeaderProfile {
    pub plugin_name: String,
    pub plugin_version: String,
    pub language: String,
    pub is_confidential: bool,
    /// 会话并发心跳用的 User-Session-Id（宿主会话 open 返回的 id）
    pub chat_session_id: Option<String>,
}

impl Default for HeaderProfile {
    fn default() -> Self {
        Self {
            plugin_name: endpoints::PLUGIN_NAME.to_string(),
            plugin_version: endpoints::PLUGIN_VERSION.to_string(),
            language: endpoints::LANGUAGE.to_string(),
            is_confidential: false,
            chat_session_id: None,
        }
    }
}

impl HeaderProfile {
    fn headers(&self, model: &str) -> Vec<(String, String)> {
        let mut headers = vec![
            ("Content-Type".to_string(), "application/json".to_string()),
            ("Accept".to_string(), "text/event-stream".to_string()),
            ("client_version".to_string(), format!("Vscode_{}", self.plugin_version)),
            ("Agent-Type".to_string(), "ChatAgent".to_string()),
            ("X-Language".to_string(), self.language.clone()),
            ("is_confidential".to_string(), self.is_confidential.to_string()),
            ("plugin-name".to_string(), self.plugin_name.clone()),
            ("plugin-version".to_string(), self.plugin_version.clone()),
            // 上游把模型名也当请求头（三个键都要，少一个都不行）
            ("model-id".to_string(), model.to_string()),
            ("model-name".to_string(), model.to_string()),
            ("x-model-id".to_string(), model.to_string()),
        ];
        if let Some(session_id) = self.chat_session_id.as_ref() {
            headers.push(("User-Session-Id".to_string(), session_id.clone()));
        }
        headers
    }
}

fn reasoning_is_off(value: &str) -> bool {
    matches!(value.trim().to_ascii_lowercase().as_str(), "off" | "none")
}

/// 「关思考」在本家没有可发送的表达：off/none 会被始终思考的模型整条拒收
/// （InferHub.malformed_json.400），所以直接把这类键摘掉，不注入上游。
fn drop_thinking_off(payload: &mut Value) {
    let Some(object) = payload.as_object_mut() else { return };
    for key in ["reasoning_effort", "reasoningEffort", "effort"] {
        let off = object.get(key).and_then(Value::as_str).is_some_and(|value| reasoning_is_off(value));
        if off { object.remove(key); }
    }
    let disable = object.get("enable_thinking").and_then(Value::as_bool) == Some(false);
    if disable { object.remove("enable_thinking"); }
}
/// 历史里的思考文本默认不发上游（上游拒收；CODEARTS_KEEP_REASONING 逃生口不存在于 wasm）。
/// assistant 轮的 reasoning_content/reasoning 字段与 content 数组里的 thinking 块都摘；
/// 只剩思考的条目留空串内容，不删整条（保住轮次结构）。
fn strip_historical_reasoning(payload: &mut Value) -> usize {
    let mut dropped = 0usize;
    let Some(messages) = payload.get_mut("messages").and_then(Value::as_array_mut) else { return 0 };
    for message in messages.iter_mut() {
        if message.get("role").and_then(Value::as_str) != Some("assistant") { continue; }
        let Some(object) = message.as_object_mut() else { continue };
        for key in ["reasoning_content", "reasoning"] {
            if let Some(value) = object.remove(key) {
                match value {
                    Value::String(text) if !text.is_empty() => dropped += 1,
                    Value::String(_) => {}
                    _ => dropped += 1,
                }
            }
        }
        if let Some(parts) = object.get_mut("content").and_then(Value::as_array_mut) {
            let before = parts.len();
            parts.retain(|part| {
                let kind = part.get("type").and_then(Value::as_str).unwrap_or("");
                kind != "thinking" && kind != "redacted_thinking"
            });
            dropped += before - parts.len();
            if parts.is_empty() && before > 0 {
                object.insert("content".to_string(), Value::String(String::new()));
            }
        }
    }
    dropped
}

/// 显式工具名折成 required（上游只认字符串形态的强制选择）。
fn fold_forced_tool_choice(payload: &mut Value) -> Option<String> {
    let choice = payload.get("tool_choice")?;
    let name = choice.get("type").and_then(Value::as_str).filter(|kind| *kind == "function")
        .and_then(|_| choice.get("function")?.get("name").and_then(Value::as_str).map(str::to_owned))?;
    payload["tool_choice"] = json!("required");
    Some(name)
}

/// max_tokens / max_completion_tokens 超过上游硬顶的钳到 65536 —— 超顶整条拒收
/// （InferHub.001001005.400），不钳等于每次对话全账号 502。缺省不注入，非整数不碰。
fn clamp_output_tokens(payload: &mut Value) {
    for key in ["max_tokens", "max_completion_tokens"] {
        let over = payload.get(key).and_then(Value::as_i64).is_some_and(|value| value > endpoints::MAX_OUTPUT_TOKENS);
        if over {
            payload[key] = json!(endpoints::MAX_OUTPUT_TOKENS);
        }
    }
}

/// 客户端额度太小、而这个模型一定先思考时，抬到 +预留：不抬的话上游会把额度
/// 全花在 reasoning 上，客户端收到一次「成功的空回答」。
pub fn reserve_for_thinking(payload: &mut Value, max_output_tokens: i64) -> Option<(i64, i64)> {
    let key = ["max_tokens", "max_completion_tokens"]
        .into_iter()
        .find(|name| payload.get(*name).and_then(Value::as_i64).is_some())?;
    let client = payload.get(key).and_then(Value::as_i64)?;
    if client <= 0 || client >= SHORT_OUTPUT_TOKENS { return None; }
    let wanted = client.saturating_add(THINKING_RESERVE);
    let next = if max_output_tokens > 0 { wanted.min(max_output_tokens) } else { wanted };
    if next <= client { return None; }
    payload.as_object_mut()?.insert(key.to_string(), Value::from(next));
    Some((client, next))
}

/// 构造一次出站对话请求：返回 (完整地址, 已签名的头, 签名覆盖的请求体字节)。
/// credential 允许为空（排障逃生口不签名）——wasm 侧保留该形态。
pub fn build_upstream_request(
    base_url: &str,
    model: &str,
    mut payload: Value,
    stream: bool,
    benefit: bool,
    profile: &HeaderProfile,
    credential: Option<&Credential>,
) -> Result<(String, Vec<(String, String)>, Vec<u8>)> {
    let model = model.trim();
    if model.is_empty() {
        return Err(Error::http(400, "CodeArts 模型名为空，请从 /v1/models 里选一个"));
    }
    if payload.get("messages").and_then(Value::as_array).is_none() {
        return Err(Error::http(400, "请求体缺少 messages 数组"));
    }
    if !payload.is_object() {
        return Err(Error::http(400, "请求体必须是 JSON 对象"));
    }
    let endpoint = format!("{}{}", base_url.trim_end_matches('/'), endpoints::CHAT_PATH);
    drop_thinking_off(&mut payload);
    strip_historical_reasoning(&mut payload);
    fold_forced_tool_choice(&mut payload);
    clamp_output_tokens(&mut payload);
    let object = payload.as_object_mut().expect("已确认是对象");
    object.insert("model".to_string(), Value::String(model.to_string()));
    object.insert("stream".to_string(), Value::Bool(stream));
    if stream {
        // 让上游在最后一帧带上 usage（不要求它就永远不会给）
        object.insert("stream_options".to_string(), json!({ "include_usage": true }));
    }
    let payload_bytes = serde_json::to_vec(&payload)
        .map_err(|_| Error::http(400, "请求体序列化失败"))?;
    let mut headers = profile.headers(model);
    if benefit {
        headers.push(("maas_type".to_string(), "benefit".to_string()));
    }
    let Some(credential) = credential else {
        // 排障逃生口：不签名原样出门
        return Ok((endpoint, headers, payload_bytes));
    };
    let signing = crate::client::signer_credential(credential);
    let signed = crate::signer::sign_public("POST", &endpoint, &headers, &payload_bytes, &signing, false)
        .map_err(|reason| Error::http(500, format!("CodeArts 对话请求签名失败：{reason}")))?;
    Ok((endpoint, signed, payload_bytes))
}

/// 非流式聚合器（wasm 版保留该路径：gateway 可能请求非流式聚合应答）。
#[derive(Default)]
pub struct Aggregated {
    pub content: String,
    pub reasoning: String,
    pub tool_calls: Vec<Value>,
    pub usage: Option<Value>,
    pub finish_reason: String,
    pub id: String,
    pub model: String,
}

impl Aggregated {
    fn has_content(&self) -> bool {
        !self.content.is_empty() || !self.reasoning.is_empty() || !self.tool_calls.is_empty()
    }

    /// 折叠成一条 OpenAI 形状的 completion（只有 reasoning 也按有内容计）。
    #[allow(dead_code)] // 非流式聚合路径专用
    pub fn completion(&self, fallback_model: &str) -> Value {
        let mut message = json!({ "role": "assistant", "content": self.content });
        if !self.reasoning.is_empty() {
            message["reasoning_content"] = json!(self.reasoning);
        }
        if !self.tool_calls.is_empty() {
            message["tool_calls"] = json!(self.tool_calls);
        }
        let finish = if self.finish_reason.is_empty() {
            if self.tool_calls.is_empty() { "stop" } else { "tool_calls" }
        } else {
            self.finish_reason.as_str()
        };
        let model = if self.model.is_empty() { fallback_model.to_string() } else { self.model.clone() };
        let mut body = json!({
            "id": if self.id.is_empty() { format!("chatcmpl-codearts-{}", util::random_hex_lossy(8)) } else { self.id.clone() },
            "object": "chat.completion",
            "created": sdk::now() / 1000,
            "model": model,
            "choices": [{ "index": 0, "message": message, "finish_reason": finish }],
        });
        if let Some(usage) = self.usage.clone() {
            body["usage"] = usage;
        }
        body
    }
}

/// 一帧 choices[].delta 合进聚合器（tool_calls 按下标合并，参数是分片拼接）。
#[allow(dead_code)] // 非流式聚合路径专用
fn merge_chunk(aggregated: &mut Aggregated, payload: &str) {
    let Ok(chunk) = serde_json::from_str::<Value>(payload) else { return };
    if let Some(id) = chunk.get("id").and_then(Value::as_str).filter(|value| !value.is_empty()) {
        aggregated.id = id.to_string();
    }
    if let Some(model) = chunk.get("model").and_then(Value::as_str).filter(|value| !value.is_empty()) {
        aggregated.model = model.to_string();
    }
    if let Some(usage) = chunk.get("usage").filter(|value| !value.is_null()) {
        aggregated.usage = Some(usage.clone());
    }
    let Some(choices) = chunk.get("choices").and_then(Value::as_array) else { return };
    for choice in choices {
        if let Some(delta) = choice.get("delta").and_then(Value::as_object) {
            if let Some(content) = delta.get("content").and_then(Value::as_str) {
                aggregated.content.push_str(content);
            }
            if let Some(reasoning) = delta.get("reasoning_content").and_then(Value::as_str) {
                aggregated.reasoning.push_str(reasoning);
            }
            if let Some(calls) = delta.get("tool_calls").and_then(Value::as_array) {
                for call in calls {
                    merge_tool_call(&mut aggregated.tool_calls, call);
                }
            }
        }
        if let Some(reason) = choice.get("finish_reason").and_then(Value::as_str).filter(|value| !value.is_empty()) {
            aggregated.finish_reason = reason.to_string();
        }
    }
}

/// 按 index 合并 tool_call 分片：id/type/name 取首个非空，arguments 是拼接。
#[allow(dead_code)] // 非流式聚合路径专用
fn merge_tool_call(calls: &mut Vec<Value>, incoming: &Value) {
    let index = incoming.get("index").and_then(Value::as_u64).unwrap_or(0) as usize;
    if index >= MAX_TOOL_CALLS {
        // 越界的分片丢掉而不是扩容：异常数据宁可少一个工具调用也不炸实例
        return;
    }
    while calls.len() <= index {
        calls.push(json!({ "index": calls.len(), "type": "function", "function": { "name": "", "arguments": "" } }));
    }
    let target = &mut calls[index];
    if let Some(id) = incoming.get("id").and_then(Value::as_str).filter(|value| !value.is_empty()) {
        target["id"] = Value::String(id.to_string());
    }
    if let Some(kind) = incoming.get("type").and_then(Value::as_str).filter(|value| !value.is_empty()) {
        target["type"] = Value::String(kind.to_string());
    }
    if let Some(function) = incoming.get("function").and_then(Value::as_object) {
        if let Some(name) = function.get("name").and_then(Value::as_str).filter(|value| !value.is_empty()) {
            target["function"]["name"] = Value::String(name.to_string());
        }
        if let Some(arguments) = function.get("arguments").and_then(Value::as_str) {
            let joined = format!("{}{}", target["function"]["arguments"].as_str().unwrap_or(""), arguments);
            target["function"]["arguments"] = Value::String(joined);
        }
    }
}

#[allow(dead_code)] // 非流式聚合路径专用
/// 把一整段上游 SSE 体折叠成一条回答；同时把流内错误信封挖出来。
/// 返回 Err 的两种情形都要与「成功但空」区分开：流里带了错误信封 → 那个错误
/// （这是换账号的唯一触发点）；流干净结束但一个字都没有 → 502（空回答按失败处理）。
pub fn aggregate_sse(body: &[u8], fallback_model: &str) -> Result<Value> {
    let mut events = SseDecoder::default();
    let mut aggregated = Aggregated::default();
    let mut seen_done = false;
    let mut error: Option<Error> = None;
    for event in events.push(body)? {
        let payload = event.trim();
        if payload.is_empty() { continue; }
        if seen_done || error.is_some() { break; }
        if payload == DONE_SENTINEL { seen_done = true; continue; }
        if let Some(fault) = stream_fault::stream_frame_fault(payload) {
            error = Some(stream_fault::fault_error(&fault, fallback_model));
            break;
        }
        merge_chunk(&mut aggregated, payload);
    }
    if let Some(error) = error { return Err(error); }
    if !aggregated.has_content() {
        return Err(Error::http(502, if seen_done {
            "CodeArts 上游流正常结束但没有返回任何内容"
        } else {
            "CodeArts 上游流意外中断且没有返回任何内容"
        }));
    }
    Ok(aggregated.completion(fallback_model))
}

/// 这一发是不是体积被拒？两条判据（文案标记优先，体积相关性兜底）：
/// APIG.0201 是过载码，状态码不可信，判据只取文案；
/// 泛化的「请求参数无效」+ 发出字节数越过实测上界 ⇒ 也按尺寸处理。
pub fn size_rejection_text(text: &str) -> Option<&'static str> {
    let lowered = text.to_lowercase();
    if lowered.contains("parse_request_data_exception") {
        return Some("上游解析不了该体积的请求体（400 PARSE_REQUEST_DATA_EXCEPTION）");
    }
    if lowered.contains("request entity too large") {
        return Some("上游网关拒收该体积（413 Request entity too large）");
    }
    None
}

pub fn size_rejection_by_shape(text: &str, wire_bytes: i64) -> Option<&'static str> {
    if wire_bytes <= SIZE_CEILING_KNOWN_BYTES { return None; }
    if text.to_lowercase().contains("inferhub.001001005.400") {
        return Some("上游回「请求参数无效」，而这发已越过实测的 6 MiB 上界（按尺寸失败处理）");
    }
    None
}

/// 三处出口统一走这里：标记版优先，命不中再按体积相关性判。
pub fn size_rejection_any(status: u16, text: &str, wire_bytes: i64) -> Option<&'static str> {
    let _ = status;
    size_rejection_text(text).or_else(|| size_rejection_by_shape(text, wire_bytes))
}

/// 首包判定：一串已解析的 SSE 数据帧里，能不能在发出第一字节前给出结论。
#[allow(dead_code)] // Output.push 内联了同判定；保留给非流式/核对用
enum HeadVerdict {
    Answered,
    Empty,
    Fault(StreamFault),
}

#[allow(dead_code)] // Output.push 内联了同判定
fn head_verdict(data_frames: &[&str]) -> HeadVerdict {
    for data in data_frames {
        let data = data.trim();
        if data.is_empty() || data == DONE_SENTINEL { continue; }
        if let Some(fault) = stream_fault::stream_frame_fault(data) {
            return HeadVerdict::Fault(fault);
        }
        let mut scratch = Aggregated::default();
        merge_chunk(&mut scratch, data);
        if scratch.has_content() { return HeadVerdict::Answered; }
    }
    HeadVerdict::Empty
}

/// 流式转发器：把上游 SSE 原样转给网关，带首包门（在发出第一字节之前按住，
/// 直到看到内容/错误/流结束）。事件重序列化天然安全（sdk 解码器给的是 data 载荷）。
struct Output {
    decoder: SseDecoder,
    started: bool,
    done: bool,
    pending: Vec<Value>,
    pending_bytes: usize,
    choices: BTreeMap<u64, bool>,
    restorer: Option<Restorer>,
}

impl Output {
    fn new(restorer: Option<Restorer>) -> Self {
        Self { decoder: SseDecoder::default(), started: false, done: false, pending: Vec::new(), pending_bytes: 0, choices: BTreeMap::new(), restorer }
    }

    fn push(&mut self, bytes: &[u8], model: &str, wire_bytes: i64) -> Result<()> {
        for text in self.decoder.push(bytes)? {
            if self.done { break; }
            let payload = text.trim();
            if payload.is_empty() { continue; }
            if payload == DONE_SENTINEL {
                if self.choices.is_empty() || !self.choices.values().all(|finished| *finished) {
                    return Err(Error::http(502, "CodeArts 未返回完整结束原因，未伪造成功完成"));
                }
                self.flush()?;
                sdk::stream_bytes(b"data: [DONE]\n\n")?;
                self.done = true;
                break;
            }
            let mut value: Value = serde_json::from_str(payload)
                .map_err(|_| Error::http(502, "CodeArts SSE 事件格式无效"))?;
            // 流内错误信封（先挖尺寸墙再判故障，两条都登记尺寸门）
            if let Some(fault) = stream_fault::stream_frame_fault(payload) {
                if let Some(reason) = size_rejection_any(0, payload, wire_bytes) {
                    size_gate::hold(sdk::now(), Some(reason), wire_bytes);
                }
                return Err(stream_fault::fault_error(&fault, model));
            }
            if errors::has_error(&value) {
                let status = value["error"]["status"].as_u64()
                    .or_else(|| value["status"].as_u64())
                    .and_then(|value| u16::try_from(value).ok())
                    .unwrap_or(502);
                return Err(errors::failure(status, &value));
            }
            if let Some(restorer) = self.restorer.as_ref() {
                restorer.apply(&mut value);
            }
            let choices = value.get("choices").and_then(Value::as_array).unwrap_or(&Vec::new()).clone();
            let mut productive = false;
            for (at, choice) in choices.iter().enumerate() {
                let index = choice.get("index").and_then(Value::as_u64).unwrap_or(at as u64);
                let finished = choice.get("finish_reason").and_then(Value::as_str).is_some_and(|reason| !reason.is_empty());
                *self.choices.entry(index).or_insert(false) |= finished;
                let mut scratch = Aggregated::default();
                if let Some(delta) = choice.get("delta") {
                    if let Some(content) = delta.get("content").and_then(Value::as_str) { scratch.content.push_str(content); }
                    if let Some(reasoning) = delta.get("reasoning_content").and_then(Value::as_str) { scratch.reasoning.push_str(reasoning); }
                    if let Some(calls) = delta.get("tool_calls").and_then(Value::as_array) {
                        scratch.tool_calls = calls.iter().filter(|_| true).cloned().collect();
                    }
                }
                productive |= finished || scratch.has_content();
            }
            if self.started {
                sdk::stream_event(&value)?;
            } else {
                self.pending_bytes = self.pending_bytes.saturating_add(payload.len());
                if self.pending.len() >= HEAD_PENDING_EVENTS || self.pending_bytes > HEAD_PENDING_BYTES {
                    return Err(Error::http(502, "CodeArts 上游在给出内容前已发送超过 64 KiB 的元数据（按失败处理，避免无界缓冲）"));
                }
                self.pending.push(value);
                if productive { self.flush()?; }
            }
        }
        Ok(())
    }

    fn flush(&mut self) -> Result<()> {
        if !self.started {
            sdk::stream_head(200)?;
            self.started = true;
        }
        for event in self.pending.drain(..) {
            sdk::stream_event(&event)?;
        }
        self.pending_bytes = 0;
        Ok(())
    }
}

/// 会话转发入口。流程与 native adapter::conversation 同构：
/// ① 读凭据 ② 模型归一 ②.5 尺寸门 ③ 占宿主会话槽 ④ 构造签名请求 ⑤ 发出
/// ⑥ 非 2xx 脱敏诊断 ⑦ 首包门 ⑧ 流式透传（结束释放会话）。
pub fn forward(mut params: Value) -> Result<()> {
    let credential = crate::account::read_credential()?;
    if !credential.valid() {
        return Err(Error::http(400, "CodeArts 账号缺少可用的临时凭据，请重新登录"));
    }
    let body = sdk::take_body(&mut params).unwrap_or(Value::Null);
    if !body.is_object() {
        return Err(Error::http(400, "CodeArts 请求体必须是对象"));
    }
    let requested = body.get("model").and_then(Value::as_str).unwrap_or("").trim().to_string();
    let model = models::resolve(&requested)?;
    let benefit = model.benefit;
    let upstream_model = model.id.clone();
    // ②.5 尺寸门：估的是客户端 body 的字节数（只在有门时才付这一次序列化）
    let now_ms = sdk::now();
    let estimate = serde_json::to_string(&body).map(|text| text.len() as i64).unwrap_or(0);
    size_gate::check(now_ms, estimate)?;

    // ③ 占一个上游会话槽（宿主代管心跳与并发；close 在 Guard Drop 里兜底）
    let opened = sdk::host("codearts.session.open", json!({}))?;
    let session_id = opened.get("id").and_then(Value::as_str).unwrap_or("").to_string();
    if session_id.is_empty() {
        return Err(Error::http(502, "CodeArts 会话槽开启失败（宿主未返回会话 id）"));
    }
    let _guard = SessionGuard::new();

    // ④ 构造并发出（签名要覆盖到刚生成的 session id，所以顺序在后）
    let profile = HeaderProfile { chat_session_id: Some(session_id), ..Default::default() };
    let mut outbound = body.clone();
    if let Some((from, to)) = reserve_for_thinking(&mut outbound, model.max_output_tokens) {
        let _ = (from, to);
    }
    let restorer = tool_names::shorten(&mut outbound);
    let (url, headers, payload) = build_upstream_request(
        endpoints::BASE_URL,
        &upstream_model,
        outbound,
        true,
        benefit,
        &profile,
        Some(&credential),
    )?;
    let wire_bytes = payload.len() as i64;
    let mut response = http::open_raw("POST", &url,
        sdk::json!(headers.iter().map(|(key, value)| (key.as_str(), value.as_str()))
            .collect::<std::collections::BTreeMap<&str, &str>>()),
        Some(&payload))?;

    // ⑥ 非 2xx：原样带状态码 + 脱敏诊断体（8 KiB 预算）
    let status = response.status;
    if !(200..300).contains(&status) {
        let (error_body, truncated) = errors::read_error_body(&mut response, errors::ERROR_BODY_BUDGET);
        let error_text = String::from_utf8_lossy(&error_body).to_string();
        let reason = size_rejection_any(status, &error_text, wire_bytes);
        size_gate::hold(sdk::now(), reason, wire_bytes);
        return Err(errors::upstream_http_error(status, &error_body, &credential, truncated, &upstream_model));
    }

    // ⑦⑧ 流式透传（首包门在 Output 内：内容到齐才发 stream_head）
    let content_type = response.headers_raw.iter()
        .find(|(key, _)| key.eq_ignore_ascii_case("content-type"))
        .map(|(_, value)| value.to_ascii_lowercase())
        .unwrap_or_default();
    if content_type.contains("text/html") {
        return Err(Error::http(502, "CodeArts 返回网页而不是模型结果"));
    }
    let mut output = Output::new(restorer);
    let result = (|| -> Result<()> {
        while let Some(bytes) = response.read()? {
            output.push(&bytes, &upstream_model, wire_bytes)?;
            if output.done { return Ok(()); }
        }
        if !output.started {
            return Err(Error::http(502, "CodeArts 上游流结束但未返回任何内容（空回答按失败处理，以便换账号重试）"));
        }
        Err(Error::http(502, "CodeArts 上游流提前中断，未收到完成标记").with_code("runtime_stream_interrupted"))
    })();
    if let Err(error) = result {
        if output.started && !output.done {
            let _ = sdk::stream_event(&errors::event(&error));
        }
        return Err(error);
    }
    Ok(())
}
