//! 上游错误体的凭据脱敏：上游有时会把被拒的凭据或请求头原文回显在错误体里，
//! 而这份错误体会一路冒到客户端与请求日志。
//!
//! 为什么这不是装饰：一处回显就够把一份 AK/SK/STS、一份 refresh token、一把
//! DPoP 私钥交给所有能看到日志的人。四个要点与 native redact.rs 一致：
//!   1. 同一份秘密要盖三种拼法：原文、url.QueryEscape 形、JSON 字符串转义形。
//!   2. 长的先盖：完整令牌要先于它的任何子串被替换。
//!   3. 截断会切在秘密中间：末尾正好是某个秘密的前缀时按后缀匹配也盖掉。
//!   4. 盖上之后不再比对原文：替换成 [REDACTED] 后再做下一次判断。
//!
//! 秘密只在本函数内出现，绝不进返回值以外的任何地方（不打印、不计数）。

use super::account::Credential;
use serde_json::Value;

/// 替换标记。与宿主 debug_traffic 的常量同一拼写，便于日志里肉眼一致。
pub const REDACTED: &str = "[REDACTED]";

fn jwk_field(jwk: &Value, key: &str) -> String {
    jwk.get(key).and_then(Value::as_str).unwrap_or_default().to_string()
}

/// 按 Credential 收集要盖的秘密（含 OAuth 上下文里的 PKCE 与 DPoP）。
///
/// 空串必须剔除：str::replace("", …) 会在每个字符之间插替换标记
/// （"abc".replace("", "X") 得到 "XaXbXcX"），一条空秘密就足以把整条错误
/// 消息毁掉。凭据里空字段很常见（DPoP 的公开 JWK 常常缺省）。
fn secrets_of(credential: &Credential) -> Vec<String> {
    let mut secrets = vec![
        credential.access_key_id.clone(),
        credential.secret_access_key.clone(),
        credential.security_token.clone(),
        credential.refresh_token.clone(),
    ];
    if let Some(context) = credential.oauth_context.as_ref() {
        secrets.push(context.pkce_pair.code_verifier.clone());
        secrets.push(context.pkce_pair.code_challenge.clone());
        let private = &context.dpop_key_pair.private_key_jwk;
        secrets.push(jwk_field(private, "d"));
        secrets.push(jwk_field(private, "x"));
        secrets.push(jwk_field(private, "y"));
        let public = &context.dpop_key_pair.public_key_jwk;
        secrets.push(jwk_field(public, "x"));
        secrets.push(jwk_field(public, "y"));
    }
    secrets.retain(|secret| !secret.is_empty());
    secrets
}

/// 一份秘密的三种拼法（原文 / URL 转义 / JSON 字符串转义）。
fn spellings(secret: &str) -> Vec<String> {
    let mut out = vec![secret.to_string()];
    out.push(url_form_escape(secret));
    // JSON 字符串体会把引号与反斜杠转义；这里只取引号内部那一截
    if let Ok(encoded) = serde_json::to_string(secret) {
        out.push(encoded.trim_matches('"').to_string());
    }
    out.retain(|value| !value.is_empty());
    out.sort();
    out.dedup();
    out
}

/// url.QueryEscape 的等价实现（Go 那边用的是它）。
///
/// 与 oauth 表单编码同口径：空格成 +，其余非未保留字符按 %XX 大写。
fn url_form_escape(value: &str) -> String {
    let mut out = String::with_capacity(value.len());
    for byte in value.as_bytes() {
        match byte {
            b'A'..=b'Z' | b'a'..=b'z' | b'0'..=b'9' | b'-' | b'_' | b'.' | b'~' => {
                out.push(*byte as char);
            }
            b' ' => out.push('+'),
            other => out.push_str(&format!("%{other:02X}")),
        }
    }
    out
}

/// 把 message 里出现过的所有凭据盖掉。
///
/// truncated 表示这段消息来自被截断的错误体（8 KiB 上限或读超时）：为真时
/// 额外处理「末尾正好是某个秘密的前缀」这一情形。
pub fn redact(message: &str, credential: &Credential, truncated: bool) -> String {
    redact_values(message, &secrets_of(credential), truncated)
}

/// 同 redact，但秘密清单由调用方给。
///
/// 存在的理由：不是所有秘密都在 Credential 里。令牌端点的错误体可能回显我们
/// 发过去的 refresh_token / PKCE verifier，而那条请求的组装处只拿得到
/// OAuthContext 与表单值，没有完整凭据对象。
pub fn redact_values(message: &str, secrets: &[String], truncated: bool) -> String {
    let mut secrets: Vec<String> = secrets
        .iter()
        .filter(|secret| !secret.is_empty())
        .flat_map(|secret| spellings(secret))
        .collect();
    // 长的先盖（要点 2）
    secrets.sort_by_key(|secret| std::cmp::Reverse(secret.chars().count()));
    let mut message = message.to_string();
    for secret in secrets {
        message = message.replace(&secret, REDACTED);
        if !truncated {
            continue;
        }
        // 截断残段：末尾若正好是某个秘密的前缀，把那一截也盖掉（要点 3）
        let length = message.chars().count();
        for size in (1..secret.chars().count()).rev() {
            let prefix: String = secret.chars().take(size).collect();
            if message.ends_with(&prefix) {
                let kept: String = message.chars().take(length - size).collect();
                message = format!("{kept}{REDACTED}");
                break;
            }
        }
    }
    message
}
