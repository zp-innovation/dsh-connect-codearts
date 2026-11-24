//! 华为云 **SDK-HMAC-SHA256** 请求签名（CodeArts Agent 上游那套 AK/SK/STS 签名）。
//!
//! 移植自 native signer.rs（参考实现 cpa-codearts-plugin v0.1.18 signer.go）。
//! 三条容易写错的细节与 native 完全一致（docs/internals.md §2）：
//!   1. canonicalURI 强制补尾斜杠：少斜杠上游直接 401。
//!   2. 未保留字符集是 JS encodeURIComponent 那一组（含 !'()）。
//!   3. 参与签名的头集合 = 发出去的全部头（X-Sdk-Date / X-Security-Token /
//!      X-Domain-Id / 可选 Host 都在内），Authorization 本身不参与。
//! wasm 差异：SDK 无 hmac crate，HMAC-SHA256 按标准两轮哈希手写（与 native
//! 的 Hmac::<Sha256> 等价）。

use sha2::{Digest, Sha256};

const SIGNING_ALGORITHM: &str = "SDK-HMAC-SHA256";
const HEADER_XSDK_DATE: &str = "X-Sdk-Date";
const HEADER_AUTHORIZATION: &str = "Authorization";
const HEADER_CONTENT_SHA256: &str = "X-Sdk-Content-Sha256";
const HEADER_SECURITY_TOKEN: &str = "X-Security-Token";
const HEADER_DOMAIN_ID: &str = "X-Domain-Id";
/// sha256("")，无体请求固定签这个
const EMPTY_BODY_SHA256: &str = "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855";

/// 已解析出的上游凭据：一次登录换来的临时 AK/SK + STS + 域号。
///
/// security_token / domain_id 为空时完全不进头集合（不是进一个空值），
/// 否则签名头集合与上游收到的不一致。
#[derive(Clone, Debug, Default)]
pub struct SigningCredential {
    pub access_key_id: String,
    pub secret_access_key: String,
    pub security_token: String,
    pub domain_id: String,
}

impl SigningCredential {
    /// AK 与 SK 缺一即不可签（与参考实现的 credential.valid() 同口径）。
    fn valid(&self) -> bool {
        !self.access_key_id.is_empty() && !self.secret_access_key.is_empty()
    }
}

/// 标准 HMAC-SHA256（RFC 2104）：SDK 未带 hmac crate，手写两轮哈希。
/// 密钥长于块长（64B）时先对密钥取一次摘要 —— 与 RFC 一致。
pub(crate) fn hmac_sha256(key: &[u8], message: &[u8]) -> [u8; 32] {
    let mut block = [0u8; 64];
    if key.len() > 64 {
        block[..32].copy_from_slice(&Sha256::digest(key));
    } else {
        block[..key.len()].copy_from_slice(key);
    }
    let mut inner = Sha256::new();
    for byte in block.iter() {
        inner.update(&[byte ^ 0x36]);
    }
    inner.update(message);
    let inner = inner.finalize();
    let mut outer = Sha256::new();
    for byte in block.iter() {
        outer.update(&[byte ^ 0x5c]);
    }
    outer.update(&inner);
    outer.finalize().into()
}

fn sha256_hex(bytes: &[u8]) -> String {
    format!("{:x}", Sha256::digest(bytes))
}

fn hmac_sha256_hex(key: &[u8], message: &str) -> String {
    let digest = hmac_sha256(key, message.as_bytes());
    let mut out = String::with_capacity(64);
    for byte in digest.iter() {
        out.push_str(&format!("{:02x}", byte));
    }
    out
}

/// 按 Go 的 unhex 把一个 hex 字符折成数值，非 hex 返回 None。
fn unhex(byte: u8) -> Option<u8> {
    match byte {
        b'0'..=b'9' => Some(byte - b'0'),
        b'a'..=b'f' => Some(byte - b'a' + 10),
        b'A'..=b'F' => Some(byte - b'A' + 10),
        _ => None,
    }
}

/// Go net/url.unescape 的 query 分量语义：+ 当空格，%XX 解一个字节，
/// 转义坏了返回 None（调用方丢弃这一对键值而不是整条请求报错）。
fn query_unescape(input: &str) -> Option<Vec<u8>> {
    unescape_bytes(input, true)
}

/// Go net/url.unescape(…, encodePath) 的语义：按 %XX 解字节，但 + 是字面量。
fn path_unescape(input: &str) -> Option<Vec<u8>> {
    unescape_bytes(input, false)
}

fn unescape_bytes(input: &str, plus_as_space: bool) -> Option<Vec<u8>> {
    let bytes = input.as_bytes();
    let mut out = Vec::with_capacity(bytes.len());
    let mut index = 0;
    while index < bytes.len() {
        match bytes[index] {
            b'%' => {
                if index + 2 >= bytes.len() {
                    return None;
                }
                let high = unhex(bytes[index + 1])?;
                let low = unhex(bytes[index + 2])?;
                out.push(high << 4 | low);
                index += 3;
            }
            b'+' if plus_as_space => {
                out.push(b' ');
                index += 1;
            }
            other => {
                out.push(other);
                index += 1;
            }
        }
    }
    Some(out)
}

/// JS encodeURIComponent 的未保留集（= 参考实现 signer.go 的 unreserved）：
/// 字母数字加上 - _ . ! ~ * ' ( )，其余按字节百分号编码、大写十六进制。
fn unreserved(byte: u8) -> bool {
    byte.is_ascii_alphanumeric()
        || matches!(byte, b'-' | b'_' | b'.' | b'!' | b'~' | b'*' | b'\'' | b'(' | b')')
}

/// JS encodeURIComponent 的百分号编码。签名与授权页地址共用这一份：
/// 两处对「哪些字符不转义」的口径必须一致，否则登录 URL 与签名串会各说一套。
pub(crate) fn encode_component(bytes: &[u8]) -> String {
    const HEX: &[u8; 16] = b"0123456789ABCDEF";
    let mut out = String::with_capacity(bytes.len());
    for byte in bytes {
        if unreserved(*byte) {
            out.push(*byte as char);
        } else {
            out.push('%');
            out.push(HEX[(byte >> 4) as usize] as char);
            out.push(HEX[(byte & 0x0f) as usize] as char);
        }
    }
    out
}

/// 拆出 scheme://authority 之后的 path 与 raw query。
/// authority 供 include_host 注入 Host 头用；path 是已解码的字节串（Go 的
/// URL.Path），raw_query 保持原样交给 query_pairs。路径里的坏转义在这里就
/// 报错（对应 url.Parse 失败），query 里的坏转义不报错。
struct ParsedUrl {
    authority: String,
    path: Vec<u8>,
    raw_query: String,
}

fn parse_url(url: &str) -> Result<ParsedUrl, String> {
    let (_, rest) = url
        .split_once("://")
        .ok_or_else(|| format!("上游地址缺少 scheme：{url}"))?;
    let (authority, tail) = match rest.find(['/', '?', '#']) {
        Some(index) => rest.split_at(index),
        None => (rest, ""),
    };
    if authority.is_empty() {
        return Err(format!("上游地址缺少主机名：{url}"));
    }
    // 片段（fragment）不参与签名：Go 把它单独放在 URL.Fragment 里
    let (before_fragment, _) = tail.split_once('#').unwrap_or((tail, ""));
    let (raw_path, raw_query) = match before_fragment.split_once('?') {
        Some((path, query)) => (path, query),
        None => (before_fragment, ""),
    };
    Ok(ParsedUrl {
        authority: authority.to_string(),
        path: path_unescape(raw_path).ok_or_else(|| format!("上游地址路径转义非法：{raw_path}"))?,
        raw_query: raw_query.to_string(),
    })
}

/// canonicalURI：逐段按未保留集重编码，并保证以 / 结尾。
///
/// 空路径给 /。先按 / 切再逐段编码，所以解码进来的 %2F（一个真斜杠字节）
/// 在这里会被当成段边界 —— 与参考实现一致，不是 bug。
fn canonical_uri(path: &[u8]) -> String {
    if path.is_empty() {
        return "/".to_string();
    }
    let mut segments = Vec::new();
    for segment in path.split(|byte| *byte == b'/') {
        segments.push(encode_component(segment));
    }
    let mut escaped = segments.join("/");
    if !escaped.ends_with('/') {
        escaped.push('/');
    }
    escaped
}

/// Go net/url.ParseQuery 的逐对语义（坏对丢弃，不整条废）：
///   · 按 & 切分；含 ; 的那一对直接丢弃；
///   · 空串丢弃；
///   · 第一个 = 分键值，没有 = 则值为空（键可以空，?=v 会留下 =v）；
///   · 键或值解不开就丢掉这一对，继续处理后面的。
fn query_pairs(raw: &str) -> Vec<(Vec<u8>, Vec<u8>)> {
    let mut pairs = Vec::new();
    for part in raw.split('&') {
        if part.is_empty() || part.contains(';') {
            continue;
        }
        let (key, value) = match part.split_once('=') {
            Some((key, value)) => (key, value),
            None => (part, ""),
        };
        let Some(key) = query_unescape(key) else { continue };
        let Some(value) = query_unescape(value) else { continue };
        pairs.push((key, value));
    }
    pairs
}

/// canonicalQueryString：按键排序，同键的多值再按值排序，键与值都用未保留集编码。
fn canonical_query_string(raw: &str) -> String {
    let mut pairs = query_pairs(raw);
    if pairs.is_empty() {
        return String::new();
    }
    // Go 是 map[string][]string：同键的多个值被合并后排序。先聚到一起，
    // 再整体按 (键, 值) 排 —— 与「键排序 + 组内值排序」等价。
    pairs.sort_by(|a, b| {
        let key_a = encode_component(&a.0);
        let key_b = encode_component(&b.0);
        (&key_a, &a.1).cmp(&(&key_b, &b.1))
    });
    pairs
        .iter()
        .map(|(key, value)| format!("{}={}", encode_component(key), encode_component(value)))
        .collect::<Vec<_>>()
        .join("&")
}

/// 只有 PUT / PATCH / POST 被视为「带体」，其余恒签空体摘要。
fn request_carries_body(method: &str) -> bool {
    matches!(method.to_ascii_uppercase().as_str(), "PUT" | "PATCH" | "POST")
}

/// 头集合：按插入顺序保名值，同名（大小写无关）覆盖前值、位置不变。
/// 先到先得位置、后到覆盖值。真实调用方不会同时给 Host 与 host。
#[derive(Default)]
struct Headers {
    items: Vec<(String, String)>,
}

impl Headers {
    fn from_slice(input: &[(String, String)]) -> Self {
        let mut headers = Self::default();
        for (name, value) in input {
            headers.set(name, value);
        }
        headers
    }

    fn set(&mut self, name: &str, value: &str) {
        let lower = name.to_ascii_lowercase();
        for (existing, slot) in self.items.iter_mut() {
            if existing.to_ascii_lowercase() == lower {
                *slot = value.to_string();
                return;
            }
        }
        self.items.push((name.to_string(), value.to_string()));
    }

    fn contains_name(&self, name: &str) -> bool {
        let lower = name.to_ascii_lowercase();
        self.items.iter().any(|(existing, _)| existing.to_ascii_lowercase() == lower)
    }

    fn value_of(&self, name: &str) -> Option<&str> {
        let lower = name.to_ascii_lowercase();
        self.items
            .iter()
            .find(|(existing, _)| existing.to_ascii_lowercase() == lower)
            .map(|(_, value)| value.as_str())
    }
}

/// 一次签名的全部中间量。canonical_request / string_to_sign 带出来只为排障
/// （端口出错时能一眼看出是哪一段没对齐），正常调用方只看 headers。
pub(crate) struct Material {
    pub headers: Vec<(String, String)>,
    #[allow(dead_code)]
    pub canonical_request: String,
    #[allow(dead_code)]
    pub string_to_sign: String,
    #[allow(dead_code)]
    pub signed_headers: String,
    #[allow(dead_code)]
    pub signature: String,
}

pub(crate) fn sign_material(
    method: &str,
    url: &str,
    headers: &[(String, String)],
    body: &[u8],
    credential: &SigningCredential,
    include_host: bool,
) -> Result<Material, String> {
    if !credential.valid() {
        return Err("凭据不完整：access key 与 secret key 都得有".to_string());
    }
    let parsed = parse_url(url)?;
    let mut out = Headers::from_slice(headers);
    if !credential.security_token.is_empty() {
        out.set(HEADER_SECURITY_TOKEN, &credential.security_token);
    }
    if !credential.domain_id.is_empty() {
        out.set(HEADER_DOMAIN_ID, &credential.domain_id);
    }
    if !out.contains_name(HEADER_XSDK_DATE) {
        out.set(HEADER_XSDK_DATE, &sdk_date_now());
    }
    if include_host && !out.contains_name("host") {
        out.set("Host", &parsed.authority);
    }
    let date = out.value_of(HEADER_XSDK_DATE).unwrap_or_default().to_string();

    // 规范头视图：名字转小写、值去空白、按名字排序
    let mut canonical: Vec<(String, String)> = out
        .items
        .iter()
        .map(|(name, value)| (name.to_ascii_lowercase(), value.trim().to_string()))
        .collect();
    canonical.sort_by(|a, b| a.0.cmp(&b.0));
    let canonical_headers = canonical
        .iter()
        .map(|(name, value)| format!("{name}:{value}\n"))
        .collect::<String>();
    let signed_headers = canonical.iter().map(|(name, _)| name.as_str()).collect::<Vec<_>>().join(";");

    let mut payload_hash = sha256_hex(body);
    let override_hash = canonical
        .iter()
        .find(|(name, _)| name == &HEADER_CONTENT_SHA256.to_ascii_lowercase())
        .map(|(_, value)| value.clone())
        .filter(|value| !value.is_empty());
    if let Some(value) = override_hash {
        payload_hash = value;
    } else if !request_carries_body(method) {
        payload_hash = EMPTY_BODY_SHA256.to_string();
    }

    let canonical_request = [
        method,
        &canonical_uri(&parsed.path),
        &canonical_query_string(&parsed.raw_query),
        &canonical_headers,
        &signed_headers,
        &payload_hash,
    ]
    .join("\n");
    let string_to_sign = [SIGNING_ALGORITHM, &date, &sha256_hex(canonical_request.as_bytes())].join("\n");
    let signature = hmac_sha256_hex(credential.secret_access_key.as_bytes(), &string_to_sign);
    out.set(
        HEADER_AUTHORIZATION,
        &format!("{SIGNING_ALGORITHM} Access={}, SignedHeaders={signed_headers}, Signature={signature}", credential.access_key_id),
    );
    Ok(Material { headers: out.items, canonical_request, string_to_sign, signed_headers, signature })
}

/// 给请求签名，返回应当发出去的头集合（入参头 + 注入项 + Authorization）。
///
/// * headers 是调用方已经要发的头（不含 Authorization）
/// * body 参与 payloadHash；用 X-Sdk-Content-Sha256 可以显式覆盖它
///   （官方客户端对 SSE 长流就是这么做的，签名时不算体）
/// * include_host 决定是否把 Host 也纳入签名 —— 参考实现只对某些上游开
///   （福利网关要、snap-access 不要），别统一开
/// * 没给 X-Sdk-Date 时按当前 UTC 注入 yyyyMMddTHHmmssZ
/// 对外（crate 内 client）可用别名：pub(crate) sign 的公开形态。
pub fn sign_public(method: &str, url: &str, headers: &[(String, String)], body: &[u8], credential: &SigningCredential, include_host: bool) -> Result<Vec<(String, String)>, String> {
    sign(method, url, headers, body, credential, include_host)
}

/// 查询串转义（RFC3986 未保留 + 空格→'+'），目录/统计拼接 query 用。
pub fn form_escape_public(value: &str) -> String {
    let mut out = String::with_capacity(value.len());
    for byte in value.as_bytes() {
        match byte {
            b'A'..=b'Z' | b'a'..=b'z' | b'0'..=b'9' | b'-' | b'_' | b'.' | b'~' => out.push(*byte as char),
            b' ' => out.push('+'),
            other => out.push_str(&format!("%{other:02X}")),
        }
    }
    out
}

pub(crate) fn sign(
    method: &str,
    url: &str,
    headers: &[(String, String)],
    body: &[u8],
    credential: &SigningCredential,
    include_host: bool,
) -> Result<Vec<(String, String)>, String> {
    Ok(sign_material(method, url, headers, body, credential, include_host)?.headers)
}

/// X-Sdk-Date 的格式：UTC 的 yyyyMMddTHHmmssZ（Go 版式 20060102T150405Z）。
/// wasm 取宿主 clock.now（毫秒）折算 UTC，宿主时钟不可用时退回本地估算。
fn sdk_date_now() -> String {
    let now_ms = crate::account::now_ms();
    match chrono::DateTime::from_timestamp_millis(now_ms) {
        Some(time) => time.format("%Y%m%dT%H%M%SZ").to_string(),
        None => "19700101T000000Z".to_string(),
    }
}
