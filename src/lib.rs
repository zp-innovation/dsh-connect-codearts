//! CodeArts 独立 Wasm（codearts-custom）：能力闭包含 credential.codearts-refresh.v1
//! （官方 beta.5 缺失它导致全部换证报「原换证调用或运行来源已失效」——见 docs/internals.md §4）。
//! 换证走宿主固定入口（token.refresh → credential.codearts.refresh），对话签名/SSE 语义
//! 与 native 实现一致：流内故障信封、首包门、尺寸门、工具名改写还原全保留。
mod account;
mod balance;
mod chat;
mod client;
mod credit_batches;
mod endpoints;
mod errors;
mod login;
mod login_methods;
mod models;
mod onboarding;
mod redact;
mod refresh;
mod session_guard;
mod signer;
mod size_gate;
mod stream_fault;
mod tool_names;
mod usage;
mod util;
mod welfare;

use agent2api_wasm_sdk::{self as sdk, json, Error, Result, Value};
sdk::export_provider!(handle);

fn metadata() -> Value {
    json!({ "id": endpoints::PROVIDER, "label": "CodeArts · zp", "order": 28,
        "capabilities": { "chat": true, "stateful": true, "refresh": true, "model_refresh": true,
            "usage": true, "checkin": true, "claims": true, "web_login": true,
            "sse_model_rewrite": false, "sse_strip_newline_chunks": false,
            "anonymous_default_session": false, "system_proxy_when_unset": false,
            "refresh_uses_account": true, "supports_default_model": false, "env_credentials": false },
        "login_methods": [{ "kind": "browser", "button": "网页登录", "hint": "打开华为云授权页，完成后自动收下账号" },
            { "kind": "token", "label": "登录凭据", "placeholder": "粘贴 access_key_id / secret_access_key（或整份 auth 文件内容）", "extra_fields": [] }],
        "account_features": { "usage": true, "credit_detail": true, "credit_expiry": true,
            "identifier": ["userId"], "expiry": ["expiresAt"] },
        "checkin": { "description": "华为云 CodeArts 每日登录送积分（ops 福利，回读确认到账）", "modes": ["checkin"], "daily": true } })
}

fn handle(method: &str, params: Value) -> Result<Value> {
    match method {
        "init" => Ok(json!([metadata()])),
        "ping" => Ok(json!(true)),
        "provider.info" => Ok(metadata()),
        "account.normalize" => login_methods::normalize(&params),
        "account.view" => account::view(&params["secret"]),
        "account.identity" => Ok(json!(account::identity_of(&match account::Credential::from_payload(&params["secret"]) {
            Ok(credential) => credential,
            Err(message) => return Err(Error::http(400, message)),
        }))),
        "token.ensure" => refresh::ensure(),
        "token.refresh" => refresh::force(),
        "token.expiring" => refresh::due(&params),
        "models.list" => models::list(),
        "models.refresh" => models::refresh(&params),
        "usage.query" => usage::query(),
        "checkin.claim" => checkin_claim(),
        "claim.status" => onboarding::get_tasks(params["refresh"].as_bool().unwrap_or(false)).map_err(into_http),
        "claim" => onboarding::claim_all().map_err(into_http),
        "conversation" => {
            chat::forward(params)?;
            Ok(Value::Null)
        }
        "login.start" => login::start(&params),
        "login.poll" => login::poll(&params),
        "login.callback" => login::callback(&params),
        "login.cancel" => login::cancel(&params),
        "classify" => Ok(errors::classify(
            params["status"].as_u64().unwrap_or(502) as u16,
            &params["body"],
        )),
        "is_error_response" => Ok(json!(
            params["status"].as_u64().unwrap_or(502) >= 400 || errors::has_error(&params["body"])
        )),
        "error.policy" => Ok(json!({ "stop": false })),
        "retry.decision" => Ok(json!({ "action": "default" })),
        "retry_advice" => Ok(Value::Null),
        "refusal_markers" => Ok(json!({ "finishes": [], "markers": [] })),
        "cooldown_models" => Ok(json!({ "models": [] })),
        "reasoning_patch" => Ok(
            json!({ "action": "skip", "reason": "CodeArts 原生透传客户端思考参数；关思考的请求在出站层被摘除（上游没有可发送的表达）" }),
        ),
        "images.capabilities" => Ok(json!({ "generation": false, "editing": false })),
        "admin.action" => admin(&params),
        _ => Err(Error::unsupported()),
    }
}

fn into_http(error: Error) -> Error {
    // claim/claim.status 的业务失败多数已是带状态码的 Error；纯消息兜成 502。
    if error.status.is_some() {
        return error;
    }
    let message = error.message.clone();
    match error.code {
        Some(code) => {
            let mut fallback = Error::new(message);
            fallback.code = Some(code);
            fallback.reset_at = error.reset_at;
            fallback
        }
        None => Error::http(502, message),
    }
}

fn checkin_claim() -> Result<Value> {
    let now_ms = sdk::now();
    let outcome = welfare::claim_account(now_ms, true).map_err(into_http)?;
    let retry_at = match outcome {
        welfare::Outcome::NotEligible => Some(now_ms + 10 * 60_000),
        welfare::Outcome::Skipped => welfare::retry_at(now_ms).map_err(into_http)?,
        _ => None,
    };
    let mut report = json!({
        "outcome": match outcome {
            welfare::Outcome::Confirmed => "claimed",
            welfare::Outcome::Already => "done",
            welfare::Outcome::NotEligible | welfare::Outcome::Skipped => "inactive",
        },
        "message": outcome.label(),
    });
    if let Some(retry_at) = retry_at {
        report["retryAt"] = json!(retry_at);
    }
    Ok(report)
}

fn admin(params: &Value) -> Result<Value> {
    let payload = &params["payload"];
    match params["action"].as_str().unwrap_or("") {
        "auth.methods" => Ok(login_methods::methods(payload["locale"].as_str().unwrap_or("zh-CN"))),
        "quota.sources" => Ok(usage::sources(&payload["report"])),
        "welfare.preview" => welfare::preview(sdk::now()).map_err(into_http),
        "welfare.claim" => {
            let auto = payload["auto"].as_bool().unwrap_or(false);
            let now_ms = sdk::now();
            let outcome = welfare::claim_account(now_ms, !auto).map_err(into_http)?;
            let usage = match usage::query() {
                Ok(value) => value,
                Err(_) => Value::Null,
            };
            Ok(json!({
                "result": outcome.label(),
                "confirmed": outcome == welfare::Outcome::Confirmed,
                "usage": usage,
                "note": "领取到账的是套餐赠送积分",
            }))
        }
        _ => Err(Error::unsupported()),
    }
}
