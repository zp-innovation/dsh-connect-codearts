//! 尺寸门：这一家刚在「体 ≥ N 字节」上被上游拒过（TTL 内），同尺寸的就别再发出去。
//! 上游那道墙按字节判（推理后端约 6 MiB、APIG 网关约 12 MiB），重发同一份体结论不变，
//! 先探路是白花一次计费/请求。native 用进程级单槽；wasm 挂在账号 state 上（跨请求、TTL 到期放行）。
//!
//! 只收窄不放宽：门存在时只把 floor 往下取 min，不延长寿命；过期/新建整条重来。
use agent2api_wasm_sdk::{self as sdk, json, state, Result};

pub const GATE_TTL_MS: i64 = 120_000;
/// 门挡住时给客户端的状态码（503：临时不可用，不是配额也不是参数错）。
pub const BLOCKED_STATUS: u16 = 503;
const GATE_KEY: &str = "codearts:size-gate";
const GATE_SCHEMA: u32 = 1;

struct Gate {
    floor_bytes: i64,
    expires_at_ms: i64,
}

fn read() -> Result<Option<Gate>> {
    let snapshot = match state::get(state::Scope::Account, GATE_KEY, GATE_SCHEMA) {
        Ok(snapshot) => snapshot,
        Err(_) => return Ok(None),
    };
    if !snapshot.compatible { return Ok(None); }
    let floor_bytes = snapshot.value["floorBytes"].as_i64().unwrap_or(0);
    let expires_at_ms = snapshot.value["expiresAtMs"].as_i64().unwrap_or(0);
    if floor_bytes <= 0 || expires_at_ms <= 0 { return Ok(None); }
    Ok(Some(Gate { floor_bytes, expires_at_ms }))
}
/// 这一发会不会被已知门挡住？命中返回 503 错误（文案里带剩余秒数与绕行提示）。
pub fn check(now_ms: i64, wire_estimate: i64) -> Result<()> {
    let Some(gate) = read()? else { return Ok(()) };
    if now_ms >= gate.expires_at_ms { return Ok(()); }
    if wire_estimate + ESTIMATE_SLACK_BYTES < gate.floor_bytes { return Ok(()); }
    Err(sdk::Error::http(
        BLOCKED_STATUS,
        format!(
            "CodeArts 发不出这么大的请求体（本次约 {} 字节，这一家已知 ≥ {} 字节会被上游拒）：本轮绕开这一家，最长 {} 秒后会重新探一次；要立刻可用就减小上下文（少带历史 / 别整份贴文件）",
            wire_estimate, gate.floor_bytes, (gate.expires_at_ms - now_ms) / 1000
        ),
    ))
}

pub const ESTIMATE_SLACK_BYTES: i64 = 64 * 1024;

/// 撞墙后登记：`reason` 是 chat::size_rejection_* 给出的原因，`wire_bytes` 是这次实际发出的字节数。
/// 门已存在时只往下收窄（不放宽、不续命）；没有门或已过期才整条新建。
pub fn hold(now_ms: i64, reason: Option<&str>, wire_bytes: i64) {
    let Some(_reason) = reason else { return };
    let _ = _reason;
    let snapshot = match state::get(state::Scope::Account, GATE_KEY, GATE_SCHEMA) {
        Ok(snapshot) if snapshot.compatible => Some(snapshot),
        _ => None,
    };
    let floor = wire_bytes.max(1);
    if let Some(snapshot) = snapshot {
        let old_floor = snapshot.value["floorBytes"].as_i64().unwrap_or(i64::MAX);
        let old_expiry = snapshot.value["expiresAtMs"].as_i64().unwrap_or(0);
        if now_ms < old_expiry && old_floor <= floor { return; }
        let value = json!({
            "floorBytes": floor.min(if old_expiry > now_ms { old_floor } else { i64::MAX }),
            "expiresAtMs": now_ms + GATE_TTL_MS,
        });
        let _ = state::compare_exchange(state::Scope::Account, GATE_KEY, GATE_SCHEMA, snapshot.revision, value, GATE_TTL_MS + 1000);
        return;
    }
    let value = json!({ "floorBytes": floor, "expiresAtMs": now_ms + GATE_TTL_MS });
    let _ = state::compare_exchange(state::Scope::Account, GATE_KEY, GATE_SCHEMA, snapshot.map(|s| s.revision).unwrap_or(0), value, GATE_TTL_MS + 1000);
}
