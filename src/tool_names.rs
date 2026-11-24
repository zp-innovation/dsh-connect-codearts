//! 工具名超长改写：客户端的 MCP 名经常破上游 64 字符上限，整条请求会被拒。
//! 改名动的是 tools 定义，所以必须在签名之前完成；流里的短名要在转发前还原，
//! 且只重序列化命中的事件（其余逐字节原样，保住上游的成帧形状）。
use agent2api_wasm_sdk::Value;
use std::collections::{BTreeMap, HashSet};

pub const MAX_NAME_CHARS: usize = 64;
const HASH_WIDTHS: [usize; 3] = [7, 10, 14];
/// 缓冲上限：超过就整段放行（native StreamFixer 同口径，防无界缓冲）。
pub const MAX_EVENT_BYTES: usize = 1024 * 1024;

fn function_name(tool: &Value) -> Option<&str> {
    tool.get("function").and_then(|function| function.get("name")).and_then(Value::as_str).filter(|name| !name.is_empty())
}

fn short_name(original: &str, taken: &mut HashSet<String>) -> Option<String> {
    let hex = crate::util::sha1_hex(original.as_bytes());
    for width in HASH_WIDTHS {
        let head = MAX_NAME_CHARS.checked_sub(width + 1)?;
        let prefix: String = original.chars().take(head).collect();
        let candidate = format!("{prefix}_{}", &hex[..width]);
        if taken.insert(candidate.clone()) { return Some(candidate); }
    }
    None
}

/// 改写 body.tools 里超限的名字，返回「短名 → 原名」还原器（没有超限名就 None）。
pub fn shorten(body: &mut Value) -> Option<Restorer> {
    let tools = body.get_mut("tools")?.as_array_mut()?;
    let mut taken: HashSet<String> = tools.iter().filter_map(function_name).map(str::to_owned).collect();
    let mut sent_to_original: BTreeMap<String, String> = BTreeMap::new();
    for tool in tools.iter_mut() {
        let Some(original) = function_name(tool).map(str::to_owned) else { continue };
        if original.chars().count() <= MAX_NAME_CHARS { continue; }
        let Some(sent) = short_name(&original, &mut taken) else { continue };
        if let Some(object) = tool.get_mut("function").and_then(Value::as_object_mut) {
            object.insert("name".to_string(), Value::String(sent.clone()));
        }
        sent_to_original.insert(sent, original);
    }
    (!sent_to_original.is_empty()).then_some(Restorer { sent_to_original })
}

pub struct Restorer {
    sent_to_original: BTreeMap<String, String>,
}

impl Restorer {
    /// 把 chunk 里的短名还原回原名（delta 与 message 两种形态都覆盖）。
    pub fn apply(&self, chunk: &mut Value) -> bool {
        let Some(choices) = chunk.get_mut("choices").and_then(Value::as_array_mut) else { return false };
        let mut touched = false;
        for choice in choices.iter_mut() {
            for slot in ["delta", "message"] {
                let Some(calls) = choice.get_mut(slot).and_then(|part| part.get_mut("tool_calls")).and_then(Value::as_array_mut) else { continue };
                for call in calls.iter_mut() {
                    let Some(object) = call.get_mut("function").and_then(Value::as_object_mut) else { continue };
                    let original = object.get("name").and_then(Value::as_str).and_then(|sent| self.sent_to_original.get(sent)).cloned();
                    if let Some(original) = original {
                        object.insert("name".to_string(), Value::String(original));
                        touched = true;
                    }
                }
            }
        }
        touched
    }

    /// 一条完整 SSE 事件的重写：含 tool_calls 字样才尝试解析，命中才重序列化。
    #[allow(dead_code)] // 字节级通道（wasm 用值级 restorer；保留给非流式/核对）
    pub fn rewrite_event(&self, event: &[u8]) -> Vec<u8> {
        let text = String::from_utf8_lossy(event);
        if !text.contains("tool_calls") { return event.to_vec(); }
        let Some(data) = data_of(event) else { return event.to_vec() };
        let Ok(mut value) = serde_json::from_slice::<Value>(&data) else { return event.to_vec() };
        if !self.apply(&mut value) { return event.to_vec(); }
        let mut out = Vec::with_capacity(event.len());
        let mut replaced = false;
        for line in lines_inclusive(&text) {
            let body = line.trim_end_matches(['\r', '\n']);
            let trailing = &line[body.len()..];
            let payload = body.strip_prefix("data:").or_else(|| (body == "data").then_some(""));
            if let Some(payload) = payload {
                if !replaced {
                    let spaces = payload.len() - payload.trim_start().len();
                    out.extend_from_slice(b"data:");
                    out.extend(std::iter::repeat_n(b' ', spaces));
                    out.extend_from_slice(value.to_string().as_bytes());
                    out.extend_from_slice(trailing.as_bytes());
                    replaced = true;
                }
            } else {
                out.extend_from_slice(line.as_bytes());
            }
        }
        out
    }
}
#[allow(dead_code)] // 字节级通道（wasm 用值级 restorer）
pub struct StreamFixer {
    restorer: Option<Restorer>,
    pending: Vec<u8>,
}

#[allow(dead_code)] // 字节级通道（wasm 用值级 restorer）
impl StreamFixer {
    pub fn new(restorer: Option<Restorer>) -> Self { Self { restorer, pending: Vec::new() } }
    /// 没有还原器时零缓冲零拷贝，字节直通。
    pub fn idle(&self) -> bool { self.restorer.is_none() }
    pub fn push(&mut self, bytes: &[u8]) -> Vec<u8> {
        let Some(restorer) = self.restorer.as_ref() else { return bytes.to_vec() };
        self.pending.extend_from_slice(bytes);
        let mut out = Vec::new();
        while let Some(edge) = event_end(&self.pending) {
            let event: Vec<u8> = self.pending.drain(..edge).collect();
            out.extend(restorer.rewrite_event(&event));
        }
        if self.pending.len() > MAX_EVENT_BYTES {
            out.extend(std::mem::take(&mut self.pending));
        }
        out
    }
    pub fn finish(&mut self) -> Vec<u8> { std::mem::take(&mut self.pending) }
}

/// 在字节流里找一条 SSE 事件的结束位置（空行边界；兼容 \r\n\r\n 与 \n\n）。
#[allow(dead_code)] // StreamFixer 专用
fn event_end(bytes: &[u8]) -> Option<usize> {
    let mut at = 0;
    while at + 1 < bytes.len() {
        if bytes[at] == b'\n' {
            if bytes[at + 1] == b'\n' { return Some(at + 2); }
            if bytes[at + 1] == b'\r' && at + 2 < bytes.len() && bytes[at + 2] == b'\n' { return Some(at + 3); }
        }
        at += 1;
    }
    None
}

/// 取一条事件里第一个 `data:` 行的载荷（还原只需要首条 data 行）。
fn data_of(event: &[u8]) -> Option<Vec<u8>> {
    let text = String::from_utf8_lossy(event);
    for line in text.split('\n') {
        let line = line.trim_end_matches('\r');
        if let Some(payload) = line.strip_prefix("data:") {
            let payload = payload.strip_prefix(' ').unwrap_or(payload);
            if payload == "[DONE]" { return None; }
            return Some(payload.as_bytes().to_vec());
        }
    }
    None
}

/// 保留行尾（含换行）切分，重写时用。
fn lines_inclusive(text: &str) -> Vec<&str> {
    let mut lines = Vec::new();
    let mut start = 0;
    for (index, ch) in text.char_indices() {
        if ch == '\n' {
            lines.push(&text[start..index + 1]);
            start = index + 1;
        }
    }
    if start < text.len() { lines.push(&text[start..]); }
    lines
}
