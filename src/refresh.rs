//! token 三方法：ensure（当前 AK）/ refresh（宿主换证）/ expiring（临期判定）。
//! 换证本体只在宿主：token.refresh 的调用上下文里插件拿到的宿主入口
//! credential.codearts.refresh 才有效（服务端按 InvocationContext 校验，
//! 对话路径里调用会报 forbidden——这是设计不是缺陷，防插件乱刷）。
use agent2api_wasm_sdk::{self as sdk, json, Result, Value};

use crate::account;

/// token.ensure：返回当前 access key（gateway 平时走这条）。
pub fn ensure() -> Result<Value> {
    let credential = account::read_credential()?;
    if !credential.valid() {
        return Err(sdk::Error::http(400, "CodeArts 账号缺少可用的临时凭据，请重新登录"));
    }
    Ok(json!(credential.access_key_id))
}

/// token.refresh：面板「刷新凭据」与后台维护都走这条（不看临期窗口）。
/// 宿主 worker 用捕获的 egress 完成 STS 换证 + 槽登记 + secret 落盘后返回新 AK；
/// 插件原样透传该字符串（漏了它，用户点刷新看着成功但什么都没发生）。
///
/// ── 0.1.0-beta.3 修的 bug（上一版在这里第二次掐死换证链）──────────────
/// 旧实现先 `account::read_credential()`（内部 `account.get`）做 can_refresh 预检，
/// 再调 `credential.codearts.refresh`。但宿主在这次调用里把服务面收窄成
/// 「只允许 credential.codearts.refresh」（wasm/services.rs:94-102：同一个
/// InvocationContext 里别的任何方法都回 forbidden「CodeArts换证只接受原调用的
/// 固定宿主入口」），于是第一行就撞墙，维护日志变成
/// 「凭证续期失败：CodeArts换证只接受原调用的固定宿主入口」。
/// 修法：换证上下文里先发宿主入口、其余什么都不问；材料齐不齐由 worker 自己判
/// （codearts_refresh_material_missing / _pkce_invalid / _dpop_invalid …），
/// 这里只把「要重新登录」的那几类翻译成人话。
pub fn force() -> Result<Value> {
    match sdk::host("credential.codearts.refresh", json!({})) {
        Ok(refreshed) => match refreshed.as_str() {
            Some(token) if !token.is_empty() => Ok(json!(token)),
            _ => Err(sdk::Error::http(502, "CodeArts 换证没有返回新的 access key")),
        },
        Err(error) => Err(relogin_hint(error)),
    }
}

/// worker 的「材料不齐」类错误统一成一句可操作的话；其它错误原样上抛，
/// 免得把「上游拒绝」「本次未确认」这类需要看原文的失败也说成「请重新登录」。
fn relogin_hint(error: sdk::Error) -> sdk::Error {
    const RELOGIN: &str = "CodeArts 凭据缺少 refresh token 或 OAuth 上下文（PKCE/DPoP），无法续期，请重新登录";
    let code = error.code.clone().unwrap_or_default();
    for missing in [
        "codearts_refresh_material_missing",
        "codearts_refresh_material_invalid",
        "codearts_refresh_client_invalid",
        "codearts_refresh_pkce_invalid",
        "codearts_refresh_dpop_invalid",
        "codearts_refresh_identity_invalid",
        "codearts_refresh_token_material_invalid",
    ] {
        if code == missing {
            return sdk::Error::http(400, RELOGIN).with_code(code);
        }
    }
    error
}

/// token.expiring：临期判定（15 分钟提前量，可被 minLeadMs 抬高）。
/// needsRelogin 的账号回 false——让它退出维护范围，别再自动动它。
///
/// ── 0.1.0-beta.2 修的 bug（上一版把整个自动换证链掐死在这里）──────────
/// 旧实现是 `record.get("secret").and_then(Value::as_str).is_none_or(空串)` 就回 false。
/// 宿主 account.get 给的 secret 早就是**对象**（wasm/services.rs 原样转发 store_get，
/// legacy_secret::expose 只在 "secret" 是字符串时才拆包），as_str() 恒 None ⇒
/// 恒回 false。后果链（生产实测：11-23 04:22 登录、06:24 起全部 400
/// APIG.0602 the security token has expired、面板「更新失败 · 23 小时前」）：
///   token.expiring=false → credentials_expiring_async=false
///   → 维护 slots 全「凭证未过期或临期」跳过、prepare_read_credentials 也不换证
///   → STS（约 2 小时）到期后一切上游请求 400。
/// 修法：形状判断交给 Credential::from_payload（本文件其他函数一直是按对象解析的），
/// 这里只看「secret 是不是空的」；解析失败（停用/不属本插件/残缺）一律回 false。
pub fn due(params: &Value) -> Result<Value> {
    let record = sdk::account()?;
    if record.get("needsRelogin").and_then(Value::as_bool).unwrap_or(false) {
        return Ok(json!(false));
    }
    if secret_is_empty(record.get("secret")) {
        return Ok(json!(false));
    }
    let Ok(credential) = account::read_credential() else {
        return Ok(json!(false));
    };
    let lead = sdk::expiring_lead(params, account::REFRESH_LEAD_MS);
    Ok(json!(credential.can_refresh() && credential.needs_refresh(lead, account::now_ms())))
}

/// secret 有没有东西。两种历史形状都认：现代记录是 JSON 对象，早期是字符串化的 JSON。
/// 这里不解析内容——内容由 Credential::from_payload 负责。
fn secret_is_empty(secret: Option<&Value>) -> bool {
    match secret {
        None | Some(Value::Null) => true,
        Some(Value::String(text)) => text.trim().is_empty(),
        Some(Value::Object(map)) => map.is_empty(),
        Some(_) => false,
    }
}
