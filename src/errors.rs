//! 错误面：流内信封/HTTP 错误体 → 网关能分类的 sdk Error。
//! 三条口径与 native 一致：403 = 额度（insufficient_quota）、429 = 限流
//! （rate_limit_exceeded）、401 = 凭据过期（token_expired，触发换账号重试）。
//! CodeArts 的业务失败常常不体现在状态码上（额度耗尽是 HTTP 200 SSE 信封），
//! 那部分由 stream_fault 负责；这里只管带状态码或带 error 信封的形状。
use agent2api_wasm_sdk::{json, Error, Value};
use agent2api_wasm_sdk::http::Response;

use crate::{account, stream_fault, util};

/// SSE JSON 帧是否带错误信封（`error` 字段非空，或 type=error）。
pub fn has_error(body: &Value) -> bool {
    body.get("error").is_some_and(|value| !value.is_null())
        || body.get("type").and_then(Value::as_str) == Some("error")
}

fn raw_message(body: &Value) -> String {
    for key in ["message", "error_msg", "error"] {
        if let Some(text) = body.get(key).and_then(Value::as_str) {
            let text = text.trim();
            if !text.is_empty() { return text.to_string(); }
        }
    }
    // error 是对象时取 message/error_msg/error_code
    let nested = &body["error"];
    for key in ["message", "error_msg", "error_code"] {
        if let Some(text) = nested.get(key).and_then(Value::as_str) {
            let text = text.trim();
            if !text.is_empty() { return text.to_string(); }
        }
    }
    body.as_str().unwrap_or("").trim().to_string()
}

/// 非 2xx / 错误信封 → 网关四档分类（quota_limited / token_expired / fatal）。
pub fn classify(status: u16, body: &Value) -> Value {
    let raw = raw_message(body);
    let suffix = if raw.is_empty() { String::new() } else { format!(": {raw}") };
    let kind = match status {
        403 | 429 => "quota_limited",
        401 => "token_expired",
        _ => "fatal",
    };
    let status = if (400..600).contains(&status) { status } else { 502 };
    json!({ "kind": kind, "status": status, "message": format!("上游返回 {status}{suffix}"),
        "upstream_code": util::integer(&body["code"]), "reset_at": Value::Null })
}

/// 错误体 → sdk Error（保留原状态码；403/429 附机器码）。
pub fn failure(status: u16, body: &Value) -> Error {
    let class = classify(status, body);
    let status = class["status"].as_u64().unwrap_or(502) as u16;
    let error = Error::http(status, class["message"].as_str().unwrap_or("上游请求失败"));
    match status {
        403 => error.with_code("insufficient_quota"),
        429 => error.with_code("rate_limit_exceeded"),
        401 => error.with_code("token_expired"),
        _ => error,
    }
}

/// 流内错误事件（网关把 error 帧转成对客户端的错误应答）。
pub fn event(error: &Error) -> Value {
    json!({ "error": { "message": error.message, "status": error.status.unwrap_or(502), "code": error.code,
        "upstreamCode": error.upstream_code, "type": if error.status == Some(401) { "authentication_error" }
            else if error.status == Some(429) { "rate_limit_error" } else if error.status == Some(403) { "insufficient_quota" }
            else { "upstream_error" } } })
}
/// 上游非 2xx：保留原始 HTTP 状态 + 脱敏诊断体（预算 8 KiB，截断要标注）。
pub const ERROR_BODY_BUDGET: usize = 8 * 1024;

pub fn upstream_http_error(
    status: u16,
    body: &[u8],
    credential: &account::Credential,
    truncated: bool,
    model: &str,
) -> Error {
    let detail = crate::redact::redact(&String::from_utf8_lossy(body), credential, truncated);
    let detail = detail.trim();
    let mut message = format!("CodeArts 上游返回 HTTP {status}");
    if !detail.is_empty() {
        message.push('：');
        message.push_str(&crate::util::truncate(detail, 2000));
    }
    if truncated {
        message.push_str("（诊断体已截断）");
    }
    message = stream_fault::humanize_fault_message(message, model);
    let error = Error::http(status, message);
    match status {
        403 => error.with_code("insufficient_quota"),
        429 => error.with_code("rate_limit_exceeded"),
        401 => error.with_code("token_expired"),
        _ => error,
    }
}

/// 读诊断体，带上限；第二个返回值表示是否被截断（截断时未读部分丢弃）。
pub fn read_error_body(response: &mut Response, budget: usize) -> (Vec<u8>, bool) {
    let mut body: Vec<u8> = Vec::new();
    let mut truncated = false;
    while let Ok(Some(chunk)) = response.read() {
        let room = budget.saturating_sub(body.len());
        if chunk.len() > room {
            body.extend_from_slice(&chunk[..room]);
            truncated = true;
            break;
        }
        body.extend_from_slice(&chunk);
        if body.len() >= budget {
            truncated = true;
            break;
        }
    }
    (body, truncated)
}
