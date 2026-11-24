//! 签名 HTTP 薄封装：所有带签名的上游调用都从这里走，保证头集合
//! （四件套 + x-sdk-date + x-security-token）与签名口径一致，也保证
//! 「签名覆盖的字节」与「实际发出的字节」完全相同（raw 通道，原字节出门）。
use agent2api_wasm_sdk::{self as sdk, http, Result};

use crate::account::Credential;

/// 签好名直接发出；body 为 None 时不带正文（GET 统计/目录都是这条）。
/// domainless 为真时签名不带 domain_id（福利网关那一路）。
/// 返回的 Response 用 bytes()/read() 消费。
pub fn signed_open(
    method: &str,
    url: &str,
    headers: Vec<(String, String)>,
    body: Option<&[u8]>,
    credential: &Credential,
    host_signed: bool,
    domainless: bool,
) -> Result<http::Response> {
    let mut signing = signer_credential(credential);
    if domainless {
        signing.domain_id = String::new();
    }
    let signed = crate::signer::sign_public(method, url, &headers, body.unwrap_or(b""), &signing, host_signed)
        .map_err(|reason| sdk::Error::http(500, format!("CodeArts 请求签名失败：{reason}")))?;
    // 头集合转成 host 的对象形状；重复键不允许，直接按序构造。
    let header_value = sdk::json!(signed.iter().map(|(key, value)| (key.as_str(), value.as_str()))
        .collect::<std::collections::BTreeMap<&str, &str>>());
    let payload = body.map(|bytes| bytes.to_vec());
    http::open_raw(method, url, header_value, payload.as_deref())
}

/// native oauth::signer_credential 同款映射（凭据模块不反向依赖签名模块）。
pub fn signer_credential(credential: &Credential) -> crate::signer::SigningCredential {
    crate::signer::SigningCredential {
        access_key_id: credential.access_key_id.clone(),
        secret_access_key: credential.secret_access_key.clone(),
        security_token: credential.security_token.clone(),
        domain_id: credential.domain_id.clone(),
    }
}
