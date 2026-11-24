//! 流内故障信封判定：额度耗尽走 HTTP 200 + SSE 首帧的错误信封，
//! 不判它就等于永远抓不到「该换账号」的信号。金向量语义与 native 完全一致：
//! 普通流量帧（空 / [DONE] / 半截 JSON / 成功信封 / 零码带内容 / 普通增量 /
//! 用量帧 / 带错误码但有内容 / 原生阶段帧）绝不误判。
use agent2api_wasm_sdk::{Error, Value};

pub const DONE_SENTINEL: &str = "[DONE]";
/// 「模型不吃图片」的判定材料：上游错误码片段 + 英文原文片段，命中即翻成人话。
pub const NOT_MULTIMODAL_CODE: &str = "001001020";
const NOT_MULTIMODAL_MARKER: &str = "is not multimodal";

fn is_success_code(code: &str) -> bool {
    matches!(code.to_ascii_lowercase().as_str(), "0" | "0000" | "success")
}

fn delta_has_content(delta: &Value) -> bool {
    let Some(object) = delta.as_object() else { return false };
    let content = match object.get("content") {
        Some(Value::String(text)) => !text.is_empty(),
        Some(Value::Array(parts)) => parts.iter().any(|part| {
            part.get("text").and_then(Value::as_str).is_some_and(|text| !text.is_empty())
        }),
        _ => false,
    };
    if content { return true; }
    if object.get("reasoning_content").and_then(Value::as_str).is_some_and(|text| !text.is_empty()) {
        return true;
    }
    object.get("tool_calls").and_then(Value::as_array).is_some_and(|calls| !calls.is_empty())
}

fn choices_have_content(choices: &Value) -> bool {
    let Some(items) = choices.as_array() else { return false };
    items.iter().any(|choice| {
        delta_has_content(choice.get("delta").unwrap_or(&Value::Null))
            || delta_has_content(choice.get("message").unwrap_or(&Value::Null))
            || choice.get("text").and_then(Value::as_str).is_some_and(|text| !text.is_empty())
    })
}

/// 一帧 SSE 数据里挖出来的故障（只挖，不翻文案；文案在 fault_error）。
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct StreamFault {
    pub code: String,
    pub message: String,
    pub status: u16,
}

pub fn is_not_multimodal(text: &str) -> bool {
    let lowered = text.to_lowercase();
    lowered.contains(NOT_MULTIMODAL_CODE) || lowered.contains(NOT_MULTIMODAL_MARKER)
}

/// 只翻「不支持图片」这一类；其余错误逐字透传。
pub fn humanize_fault_message(message: String, model: &str) -> String {
    if !is_not_multimodal(&message) { return message; }
    let model = model.trim();
    let subject = if model.is_empty() { "当前模型".to_string() } else { format!("模型 {model} ") };
    format!(
        "{subject}不支持图片输入：请去掉消息里的图片改用纯文本，或在模型列表里换一个支持图片的模型（上游原文：{message}）"
    )
}
/// 一帧 `data:` 载荷是不是错误信封。判据：顶层 error_code 非空且非成功码，
/// 且这一帧没有任何可当回答的内容（text/delta/choices 三处都看过）。
pub fn stream_frame_fault(payload: &str) -> Option<StreamFault> {
    let payload = payload.trim();
    if payload.is_empty() || payload == DONE_SENTINEL { return None; }
    let frame: Value = serde_json::from_str(payload).ok()?;
    if !frame.is_object() { return None; }
    let code = frame.get("error_code").and_then(Value::as_str).unwrap_or("").trim().to_string();
    if code.is_empty() || is_success_code(&code) { return None; }
    let text = frame.get("text").and_then(Value::as_str).unwrap_or("").trim();
    let has_answer = delta_has_content(frame.get("delta").unwrap_or(&Value::Null))
        || choices_have_content(frame.get("choices").unwrap_or(&Value::Null))
        || (!text.is_empty() && text != DONE_SENTINEL);
    if has_answer { return None; }
    let mut message = format!("上游报告 {code}");
    if let Some(detail) = frame.get("error_msg").and_then(Value::as_str).map(str::trim) {
        if !detail.is_empty() {
            message.push('：');
            message.push_str(detail);
        }
    }
    if let Some(items) = frame.get("details").and_then(Value::as_array) {
        for item in items {
            let detail = ["error_msg", "error_code"].iter().find_map(|key| item.get(*key).and_then(Value::as_str)).unwrap_or("").trim();
            if detail.is_empty() || message.contains(detail) || detail.contains(':') { continue; }
            message.push_str(&format!("（{detail}）"));
            break;
        }
    }
    let lowered = message.to_lowercase();
    let status = if lowered.contains("insufficient quota") {
        403
    } else if code.contains("429") || lowered.contains("rate limit") || lowered.contains("too many") {
        429
    } else {
        502
    };
    Some(StreamFault { code, message, status })
}

/// 故障 → sdk Error（403 额度 / 429 限流的 code 表与 HTTP 路径共用一张）。
pub fn fault_to_error(fault: &StreamFault) -> Error {
    let error = Error::http(fault.status, fault.message.clone());
    match fault.status {
        403 => error.with_code("insufficient_quota"),
        429 => error.with_code("rate_limit_exceeded"),
        _ => error,
    }
}

/// 故障 → 错误 + 文案翻译（多模态那类翻成人话，其余原样带 code）。
pub fn fault_error(fault: &StreamFault, model: &str) -> Error {
    let error = fault_to_error(fault);
    if !is_not_multimodal(&error.message) { return error; }
    let message = humanize_fault_message(error.message.clone(), model);
    Error { message, ..error }
}

// 流内尺寸墙金向量样本（403 insufficient_quota），保留给核对：
// {"error_code":"InferHub.4291.200","error_msg":"insufficient quota"}
