//! 余额两份账：snap-access 统计（/snap-manager/v1/statistics/plugin）+ 积分行构造。
//! 套餐积分的汇总行（usageTotalPackageCredit）与分项和一致时去重（容差
//! EPSILON.max(left*1e-6)，与 native usage_document 同判据；不命中宁可全加）。
//! credits 行按 DECISION-1：expireAt = 订阅 end_date（毫秒，绝对时刻），UI 7 天
//! 窗口吃它出倒计时徽标；token 有效期不是积分，不进 credits。
use agent2api_wasm_sdk::{self as sdk, json, Result, Value};

use crate::account::Credential;
use crate::client;
use crate::endpoints;
use crate::redact;
use crate::credit_batches;
use crate::util;

/// 积分行（autoclaw-custom wallets::credits 同形状 + 补 total/used/unit）。
fn credit_row(name: &str, total: Option<f64>, used: Option<f64>, remain: f64, expire_at: i64) -> Value {
    let mut row = json!({
        "name": name,
        "remain": util::compact(remain),
        "startAt": Value::Null,
        "expireAt": expire_at,
    });
    if let Some(total) = total { row["total"] = json!(util::compact(total)); }
    if let Some(used) = used { row["used"] = json!(util::compact(used)); }
    row["unit"] = json!("积分");
    row
}

/// "2026-12-14" → 当日结束时刻（次日 0 点）的毫秒；解析失败回 0（无倒计时，不谎报）。
fn end_date_to_ms(text: &str) -> i64 {
    let text = text.trim();
    if text.is_empty() { return 0; }
    match chrono::NaiveDate::parse_from_str(text, "%Y-%m-%d") {
        Ok(date) => date.succ_opt().map(|next| next.and_hms_opt(0, 0, 0).map(|t| t.and_utc().timestamp_millis()).unwrap_or(0)).unwrap_or(0),
        Err(_) => 0,
    }
}

fn meter_label(name: &str) -> Option<&'static str> {
    Some(match name {
        "usageDataCodeCompletions" => "代码补全额度",
        "usageDataChatMessages" => "对话消息额度",
        "usageTokenChatMessages" => "对话 token 额度",
        "usageTotalPackageCredit" => "套餐积分",
        "usageBasicPackageCredit" => "基础包积分",
        "usageOnDemandPackageCredit" => "按需付费积分",
        "usageBonusPackageCredit" => "赠送积分",
        _ => return None,
    })
}
/// 诊断体摘要：脱敏后 300 字（统计接口的错误体可能带凭据回声）。
fn excerpt(text: &str, credential: &Credential) -> String {
    let cleaned = redact::redact(text, credential, false);
    util::truncate(cleaned.trim(), 300)
}

/// 统计接口（签名 GET）→ 原始 Value。
pub fn fetch_statistics(credential: &Credential) -> Result<(Value, String)> {
    let url = format!("{}{}", endpoints::BASE_URL.trim_end_matches('/'), endpoints::STATISTICS_PATH);
    let headers = vec![
        ("Accept".to_string(), "application/json".to_string()),
        ("X-Language".to_string(), endpoints::LANGUAGE.to_string()),
        ("plugin-name".to_string(), endpoints::PLUGIN_NAME.to_string()),
        ("plugin-version".to_string(), endpoints::PLUGIN_VERSION.to_string()),
    ];
    let response = client::signed_open("GET", &url, headers, None, credential, false, false)?;
    let status = response.status;
    let bytes = response.bytes(4 * 1024 * 1024)?;
    let text = String::from_utf8_lossy(&bytes).to_string();
    if status != 200 {
        return Err(sdk::Error::http(status, format!("CodeArts 统计接口返回 HTTP {status}：{}", excerpt(&text, credential))));
    }
    let parsed: Value = serde_json::from_str(&text)
        .map_err(|_| sdk::Error::http(502, "CodeArts 统计响应不是合法 JSON"))?;
    Ok((parsed, text))
}

/// 从统计原文构造 usage 文档 + credits 行（expiresAt 绝对时刻）。
/// （balance 的完整 usage_document 见 usage.rs；这里给「能直接进 UI 的行」。）
pub fn credits_from_statistics(parsed: &Value) -> Vec<Value> {
    let reset_date = parsed.get("end_date").and_then(Value::as_str).unwrap_or("").trim().to_string();
    let expire_at = end_date_to_ms(&reset_date);
    let mut rows = Vec::new();
    let mut parts_sum = 0.0f64;
    let mut any_part = false;
    let mut total_row: Option<(String, Option<f64>, Option<f64>, f64)> = None;
    for metric in parsed.get("metrics").and_then(Value::as_array).into_iter().flatten() {
        let name = metric.get("name").and_then(Value::as_str).unwrap_or("").trim();
        if name.is_empty() { continue; }
        if metric.get("show").and_then(Value::as_bool) != Some(true) { continue; }
        let credit_remaining = metric.get("package_credit_remain").and_then(Value::as_f64);
        let Some(remain) = credit_remaining else { continue };
        if remain <= 0.0 { continue; }
        let label = meter_label(name).unwrap_or(name).to_string();
        if name == "usageTotalPackageCredit" {
            total_row = Some((label,
                metric.get("package_credit_amount").and_then(Value::as_f64),
                metric.get("package_credit_used").and_then(Value::as_f64),
                remain));
            continue;
        }
        parts_sum += remain;
        any_part = true;
        rows.push(credit_row(&label,
            metric.get("package_credit_amount").and_then(Value::as_f64),
            metric.get("package_credit_used").and_then(Value::as_f64),
            remain, expire_at));
    }
    if let Some((label, total, used, remain)) = total_row {
        // 汇总行与分项和一致 ⇒ 去重（分项已经代表了全部）；不一致 ⇒ 两个都要
        let duplicated = any_part && (parts_sum - remain).abs() <= f64::EPSILON.max(remain.abs() * 1e-6);
        if !duplicated {
            rows.push(credit_row(&label, total, used, remain, expire_at));
        }
    }
    rows
}

/// 逐批明细覆盖 credits 行（失败保持 end_date，可用性优先）。
pub fn credits_with_batches(parsed: &Value, credential: &Credential) -> Vec<Value> {
    credit_batches::apply(credits_from_statistics(parsed), parsed, credential)
}

/// usage.rs 用的标签别名（pub 形态）。
pub fn meter_label_public(name: &str) -> Option<&'static str> {
    meter_label(name)
}
