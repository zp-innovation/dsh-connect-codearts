//! 纯格式计算与受控随机/时钟；不访问环境、文件、进程或线程。
//! SHA-1 手写实现：工具名改写只需要确定性哈希，不引 sha1 依赖（签名纪律：密码学原语手写、有向量测试）。
use agent2api_wasm_sdk::{self as sdk, json, Error, Result, Value};
use base64::Engine;

pub fn integer(value: &Value) -> Option<i64> {
    value.as_i64().or_else(|| value.as_str().and_then(|text| text.trim().parse().ok()))
}
pub fn random(length: usize) -> Result<Vec<u8>> {
    let value = sdk::host("random.bytes", json!({ "length": length }))?;
    let bytes = base64::engine::general_purpose::STANDARD.decode(value.as_str().unwrap_or(""))
        .map_err(|_| Error::new("宿主随机数据编码无效"))?;
    if bytes.len() != length { return Err(Error::new("宿主随机数据长度无效")); }
    Ok(bytes)
}
pub fn random_hex(length: usize) -> Result<String> { Ok(random(length)?.iter().map(|byte| format!("{byte:02x}")).collect()) }

/// 随机 hex 的容错版（宿主随机源失效时退回全零；仅用于展示性 id）。
pub fn random_hex_lossy(length: usize) -> String {
    random_hex(length).unwrap_or_else(|_| "0".repeat(length * 2))
}

/// 把字符串截到指定字符数（超出加省略号）。与 native chat::truncate 同口径。
pub fn truncate(text: &str, limit: usize) -> String {
    if text.chars().count() <= limit { return text.to_string(); }
    text.chars().take(limit).collect::<String>() + "…"
}

/// SHA-1 摘要（20 字节），RFC 3174 逐条实现；工具名短名后缀专用。
pub fn sha1_bytes(message: &[u8]) -> [u8; 20] {
    let mut h: [u32; 5] = [0x67452301, 0xEFCDAB89, 0x98BADCFE, 0x10325476, 0xC3D2E1F0];
    let ml = (message.len() as u64) * 8;
    let mut data = message.to_vec();
    data.push(0x80);
    while data.len() % 64 != 56 { data.push(0); }
    data.extend_from_slice(&ml.to_be_bytes());
    let mut w = [0u32; 80];
    for block in data.chunks_exact(64) {
        for (i, word) in block.chunks_exact(4).enumerate() {
            w[i] = u32::from_be_bytes([word[0], word[1], word[2], word[3]]);
        }
        for i in 16..80 {
            w[i] = (w[i - 3] ^ w[i - 8] ^ w[i - 14] ^ w[i - 16]).rotate_left(1);
        }
        let (mut a, mut b, mut c, mut d, mut e) = (h[0], h[1], h[2], h[3], h[4]);
        for (i, word) in w.iter().enumerate() {
            let (f, k) = match i {
                0..=19 => ((b & c) | ((!b) & d), 0x5A827999u32),
                20..=39 => (b ^ c ^ d, 0x6ED9EBA1),
                40..=59 => ((b & c) | (b & d) | (c & d), 0x8F1BBCDC),
                _ => (b ^ c ^ d, 0xCA62C1D6),
            };
            let temp = a.rotate_left(5).wrapping_add(f).wrapping_add(e).wrapping_add(k).wrapping_add(*word);
            e = d; d = c; c = b.rotate_left(30); b = a; a = temp;
        }
        h[0] = h[0].wrapping_add(a); h[1] = h[1].wrapping_add(b); h[2] = h[2].wrapping_add(c);
        h[3] = h[3].wrapping_add(d); h[4] = h[4].wrapping_add(e);
    }
    let mut out = [0u8; 20];
    for (i, word) in h.iter().enumerate() {
        out[i * 4..i * 4 + 4].copy_from_slice(&word.to_be_bytes());
    }
    out
}
pub fn sha1_hex(message: &[u8]) -> String { sha1_bytes(message).iter().map(|byte| format!("{byte:02x}")).collect() }

/// 浮点紧凑展示：整值按整数输出，其余原样。与 native balance::compact 同口径。
pub fn compact(value: f64) -> String {
    if value == value.trunc() && value.abs() < 1e15 { return format!("{}", value as i64); }
    format!("{value}")
}

/// JWT（refresh token）payload.exp → 毫秒。解析不了就 None（仅展示用，不参与判定）。
pub fn jwt_expiry_ms(token: &str) -> Option<i64> {
    let token = token.trim();
    let mut parts = token.split('.');
    let _header = parts.next()?;
    let payload = parts.next()?;
    if parts.next().is_none() { return None; }
    let decoded = base64::engine::general_purpose::URL_SAFE_NO_PAD.decode(payload).ok()?;
    let value: Value = serde_json::from_slice(&decoded).ok()?;
    let exp = value.get("exp").and_then(Value::as_i64)?;
    if exp <= 0 { return None; }
    Some(exp.saturating_mul(1000))
}
