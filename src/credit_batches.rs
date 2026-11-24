//! 逐批积分到期：复刻上游控制台「获取明细」的三条签名查询，把每行 credits 的
//! expireAt 从订阅总 end_date 升级为该桶最早仍有效批次的真实到期时刻。
//! 失败一律降级到 balance.rs 原来的 end_date，绝不让明细接口拖垮余额查询。
use agent2api_wasm_sdk::{self as sdk, json, Result, Value};
use chrono::{DateTime, NaiveDate, NaiveDateTime, TimeZone, Utc};
use sha2::{Digest, Sha256};

use crate::account::{self, Credential};
use crate::client;
use crate::endpoints;
use crate::redact;
use crate::util;

const PACKAGE_CREDIT_PAGE: &str = "/snap-manager/v1/package/credit/page";
const OPS_CREDIT_OVERVIEW: &str = "/v1/ops/credit/overview";
const CREDIT_EXPIRY_WINDOW_MS: i64 = 7 * 24 * 3600 * 1000;
const ESTIMATE_GUARD_MS: i64 = 60 * 1000;
const CACHE_KEY_PREFIX: &str = "codearts:credit-batches:";
const CACHE_TTL_MS: i64 = 10 * 60 * 1000;

#[derive(Clone, Debug)]
struct Batch { metric: String, left: f64, expires_at: i64 }

#[allow(dead_code)]
pub(crate) fn value_number(value: Option<&Value>) -> Option<f64> {
    match value {
        Some(Value::Number(number)) => number.as_f64(),
        Some(Value::String(text)) => text.trim().parse::<f64>().ok(),
        _ => None,
    }
}

fn num(value: Option<&Value>) -> f64 {
    match value {
        Some(Value::Number(number)) => number.as_f64().unwrap_or(0.0),
        Some(Value::String(text)) => text.trim().parse().unwrap_or(0.0),
        _ => 0.0,
    }
}

fn metric_for(package_type: &str) -> Option<&'static str> {
    match package_type {
        "basic" => Some("usageBasicPackageCredit"),
        "ondemand" => Some("usageOnDemandPackageCredit"),
        "bonus" => Some("usageBonusPackageCredit"),
        _ => None,
    }
}

/// "YYYY-MM-DD[ HH:mm:ss]" 无时区按北京 +08:00；epoch 秒/字符串秒按同一口径；其它 ISO 走 chrono。
fn vendor_date(value: Option<&Value>) -> Option<i64> {
    let value = value?;
    if let Some(number) = value.as_f64() {
        if number <= 0.0 || !number.is_finite() { return None; }
        return Some(if number < 1e11 { (number * 1000.0) as i64 } else { number as i64 });
    }
    let text = value.as_str()?.trim();
    if text.is_empty() { return None; }
    if let Ok(number) = text.parse::<f64>() {
        if number <= 0.0 || !number.is_finite() { return None; }
        return Some(if number < 1e11 { (number * 1000.0) as i64 } else { number as i64 });
    }
    if let Ok(date) = NaiveDate::parse_from_str(text, "%Y-%m-%d") {
        return date.and_hms_opt(0, 0, 0).map(|t| Utc.from_utc_datetime(&t).timestamp_millis());
    }
    for format in ["%Y-%m-%d %H:%M:%S", "%Y-%m-%dT%H:%M:%S", "%Y-%m-%d %H:%M", "%Y-%m-%dT%H:%M"] {
        if let Ok(time) = NaiveDateTime::parse_from_str(text, format) {
            return Some(time.and_utc().timestamp_millis() - 8 * 3600 * 1000);
        }
    }
    DateTime::parse_from_rfc3339(text)
        .or_else(|_| DateTime::parse_from_str(text, "%Y-%m-%dT%H:%M:%S%:z"))
        .map(|time| time.timestamp_millis())
        .ok()
}

fn request(method: &str, path_with_query: &str, body: Option<Value>, credential: &Credential) -> Result<Value> {
    let url = format!("{}{}", endpoints::BASE_URL.trim_end_matches('/'), path_with_query);
    let bytes = body.as_ref().map(|value| serde_json::to_vec(value).unwrap_or_default());
    // 与脚本插件 snapRequest / signRequestHuawei 完全一致：签 host、x-sdk-date、
    // x-sdk-content-sha256、x-security-token（非 GET 再签 content-type），返回后
    // 删 host，再由调用侧补 Agent-Type / X-Language 两个不参与签名的路由头。
    // 不能带 X-Domain-Id：脚本插件的签名头集合里没有它，带上会 403。
    let payload = bytes.as_deref().unwrap_or(b"");
    let mut headers: Vec<(String, String)> = vec![
        ("X-Sdk-Content-Sha256".to_string(), format!("{:x}", Sha256::digest(payload))),
    ];
    if method.eq_ignore_ascii_case("POST") || method.eq_ignore_ascii_case("PUT") || method.eq_ignore_ascii_case("PATCH") {
        headers.push(("Content-Type".to_string(), "application/json".to_string()));
    }
    let mut signing = client::signer_credential(credential);
    signing.domain_id.clear();
    let sent = crate::signer::sign_public(method, &url, &headers, payload, &signing, true)
        .map_err(|reason| sdk::Error::http(500, format!("CodeArts 积分明细签名失败：{reason}")))?;
    let mut outgoing: Vec<(String, String)> = sent.into_iter().filter(|(name, _)| !name.eq_ignore_ascii_case("host")).collect();
    outgoing.push(("Agent-Type".to_string(), "PromptCenter".to_string()));
    outgoing.push(("X-Language".to_string(), "zh-cn".to_string()));
    let header_value = sdk::json!(outgoing.iter().map(|(k, v)| (k.as_str(), v.as_str()))
        .collect::<std::collections::BTreeMap<&str, &str>>());
    let response = sdk::http::open_raw(method, &url, header_value, bytes.as_deref())?;
    let status = response.status;
    let raw = response.bytes(4 * 1024 * 1024)?;
    let text = String::from_utf8_lossy(&raw);
    if status != 200 { return Err(sdk::Error::http(status, format!("上游积分明细请求失败 HTTP {status}：{}", util::truncate(&text, 300)))); }
    let parsed: Value = serde_json::from_str(&text)
        .map_err(|_| sdk::Error::http(502, "CodeArts 积分明细响应不是合法 JSON"))?;
    if parsed.get("code").and_then(Value::as_i64).unwrap_or(0) != 0 {
        let message = parsed.get("message").and_then(Value::as_str).unwrap_or("上游拒绝积分明细请求");
        return Err(sdk::Error::http(502, format!("CodeArts 积分明细失败：{}", redact::redact(message, credential, false))));
    }
    Ok(parsed.get("data").cloned().unwrap_or(parsed))
}

fn fetch_batches(credential: &Credential) -> Result<Vec<Batch>> {
    let mut batches = Vec::new();
    let queries = [
        json!({"pageNum":1,"pageSize":100,"sortField":"created_time","sortOrder":"desc","packageTypes":["basic","ondemand"]}),
        json!({"pageNum":1,"pageSize":100,"packageTypes":["bonus"]}),
    ];
    for query in queries {
        if let Ok(data) = request("POST", PACKAGE_CREDIT_PAGE, Some(query), credential) {
            if let Some(list) = data.get("list").and_then(Value::as_array) {
                for item in list {
                    let Some(metric) = item.get("packageType").and_then(Value::as_str).and_then(metric_for) else { continue };
                    let amount = num(item.get("creditAmount"));
                    let left = (amount - num(item.get("creditUsed"))).max(0.0);
                    let Some(expires_at) = vendor_date(item.get("expiredTime")) else { continue };
                    batches.push(Batch { metric: metric.to_string(), left, expires_at });
                }
            }
        }
    }
    if let Ok(overview) = request("GET", OPS_CREDIT_OVERVIEW, None, credential) {
        if let Some(campaigns) = overview.get("items").and_then(Value::as_array) {
            for campaign in campaigns {
                let left = num(campaign.get("totalClaimed")) - num(campaign.get("totalConsumed")) - num(campaign.get("totalExpired"));
                let Some(id) = campaign.get("campaignId").and_then(Value::as_str) else { continue };
                if left <= 0.0 { continue; }
                if let Ok(page) = request("GET", &format!("/v1/ops/credit/campaign/{}?pageNum=1&pageSize=100", crate::signer::encode_component(id.as_bytes())), None, credential) {
                    if let Some(benefits) = page.get("benefits").and_then(Value::as_array) {
                        for benefit in benefits {
                            let amount = num(benefit.get("claimedAmount"));
                            let left = (amount - num(benefit.get("consumedAmount")) - num(benefit.get("expiredAmount"))).max(0.0);
                            let Some(expires_at) = vendor_date(benefit.get("expireAt")) else { continue };
                            batches.push(Batch { metric: "usageBonusPackageCredit".to_string(), left, expires_at });
                        }
                    }
                }
            }
        }
    }
    Ok(batches)
}

/// 某桶最早仍有效的批次：同北京日的 left 相加，并受该桶剩余总量与上游
/// package_credit_expiring_amount 双重约束（没说即将过期多少就不伪装倒计时）。
fn bucket_lapse(batches: &[Batch], remain: f64, expiring: Option<f64>, now: i64) -> Option<(i64, f64)> {
    let live: Vec<&Batch> = batches.iter().filter(|b| b.left > 0.0 && b.expires_at > now).collect();
    let earliest = live.iter().map(|b| b.expires_at).min()?;
    let day = |at: i64| (at + 8 * 3600 * 1000) / 86_400_000;
    let credit: f64 = live.iter().filter(|b| day(b.expires_at) == day(earliest)).map(|b| b.left).sum();
    let cap = match expiring { Some(amount) => remain.min(amount), None => remain };
    let credit = credit.min(cap);
    if credit > 0.0 { Some((earliest, credit)) } else { None }
}

fn amount_text(value: f64) -> String {
    if (value - value.round()).abs() < 0.005 { return format!("{}", value.round() as i64); }
    let text = format!("{:.2}", value);
    text.trim_end_matches('0').trim_end_matches('.').to_string()
}

/// 上游逐批明细当前未发布（三个端点在生产的 snap-access 上都是 404），但
/// statistics 的 package_credit_expiring_amount 明确告诉了我们「即将过期的金额」。
/// UI 的倒计时窗口就是 7 天：把这笔金额单独拆成一行，expireAt 用窗口上界
/// （减 1 分钟避免边界），其余金额保留原订阅到期日。这样徽标显示的是
/// 「7天 {expiring}」，且不会把整桶积分冒充即将过期。
fn split_estimated_expiry(rows: &mut Vec<Value>, parsed: &Value, now: i64) {
    let metrics = parsed.get("metrics").and_then(Value::as_array).into_iter().flatten().collect::<Vec<_>>();
    let mut budget = 0.0f64;
    for metric in &metrics {
        if metric.get("name").and_then(Value::as_str) == Some("usageTotalPackageCredit") {
            budget = metric.get("package_credit_expiring_amount").and_then(Value::as_f64).unwrap_or(0.0).max(0.0);
            break;
        }
    }
    if budget <= 0.0 { return; }
    let estimate_at = now + CREDIT_EXPIRY_WINDOW_MS - ESTIMATE_GUARD_MS;
    for metric in metrics {
        let name = metric.get("name").and_then(Value::as_str).unwrap_or("");
        if name == "usageTotalPackageCredit" || name == "usageBasicPackageCredit" { continue; }
        let metric_expiring = metric.get("package_credit_expiring_amount").and_then(Value::as_f64).unwrap_or(0.0).max(0.0);
        if metric_expiring <= 0.0 { continue; }
        let Some(label) = crate::balance::meter_label_public(name) else { continue };
        let Some(row) = rows.iter_mut().find(|row| row.get("name").and_then(Value::as_str) == Some(label)) else { continue };
        let remain = num(row.get("remain"));
        let total = num(row.get("total"));
        let used = num(row.get("used"));
        let credit = metric_expiring.min(remain).min(budget);
        if credit <= 0.0 { continue; }
        budget -= credit;
        let left = remain - credit;
        if left > 0.0 {
            row["remain"] = json!(amount_text(left));
            row["total"] = json!(amount_text((total - used).max(left) + used));
            rows.push(json!({
                "name": format!("{}（即将到期）", label),
                "total": amount_text(credit),
                "used": "0",
                "remain": amount_text(credit),
                "startAt": null,
                "expireAt": estimate_at,
                "unit": "积分",
            }));
        } else {
            *row = json!({
                "name": format!("{}（即将到期）", label),
                "total": amount_text(credit),
                "used": "0",
                "remain": amount_text(credit),
                "startAt": null,
                "expireAt": estimate_at,
                "unit": "积分",
            });
        }
        if budget <= 0.0 { break; }
    }
}

/// 用逐批明细覆盖 credits 行里同一桶的 expireAt。任何一步失败都原样返回旧行。
pub fn apply(rows: Vec<Value>, parsed: &Value, credential: &Credential) -> Vec<Value> {
    let now = account::now_ms();
    let cache_key = format!("{}{}", CACHE_KEY_PREFIX, credential.identity());
    let cached = sdk::session_get(&cache_key).ok().and_then(|value| {
        let saved_at = value.get("at").and_then(Value::as_i64).unwrap_or(0);
        if now.saturating_sub(saved_at) >= CACHE_TTL_MS { return None; }
        let items = value.get("batches").and_then(Value::as_array)?.clone();
        Some(items.iter().filter_map(|item| {
            Some(Batch {
                metric: item.get("metric").and_then(Value::as_str)?.to_string(),
                left: num(item.get("left")),
                expires_at: item.get("expiresAt").and_then(Value::as_i64)?,
            })
        }).collect::<Vec<_>>())
    });
    let batches = match cached {
        Some(batches) => batches,
        None => match fetch_batches(credential) {
            Ok(batches) => {
                let plain = batches.iter().map(|batch| json!({
                    "metric": batch.metric, "left": batch.left, "expiresAt": batch.expires_at,
                })).collect::<Vec<_>>();
                let _ = sdk::session_put(&cache_key, json!({"at":now,"batches":plain}), CACHE_TTL_MS);
                batches
            }
            Err(_) => return rows,
        },
    };
    // 每个指标算出最早的到期时刻（基础包按订阅重置，不在这里改）。
    let mut expiry_by_metric: std::collections::HashMap<String, i64> = std::collections::HashMap::new();
    let mut soonest: Option<(i64, f64)> = None;
    for metric in parsed.get("metrics").and_then(Value::as_array).into_iter().flatten() {
        let name = metric.get("name").and_then(Value::as_str).unwrap_or("");
        if name == "usageTotalPackageCredit" || name == "usageBasicPackageCredit" { continue; }
        let remain = metric.get("package_credit_remain").and_then(Value::as_f64).unwrap_or(0.0);
        let expiring = metric.get("package_credit_expiring_amount").and_then(Value::as_f64);
        if let Some((at, credit)) = bucket_lapse(&batches, remain, expiring, now) {
            expiry_by_metric.insert(name.to_string(), at);
            if soonest.map_or(true, |(best, _)| at < best) { soonest = Some((at, credit)); }
        }
    }
    let mut out = rows;
    let has_real_lapse = soonest.is_some() || !expiry_by_metric.is_empty();
    for row in out.iter_mut() {
        let label = row.get("name").and_then(Value::as_str).unwrap_or("");
        let name = match label {
            "套餐积分" => "usageTotalPackageCredit",
            "基础包积分" => "usageBasicPackageCredit",
            "按需付费积分" => "usageOnDemandPackageCredit",
            "赠送积分" => "usageBonusPackageCredit",
            _ => label,
        };
        if name == "usageTotalPackageCredit" {
            if let Some((at, _)) = soonest { row["expireAt"] = json!(at); }
        } else if let Some(at) = expiry_by_metric.get(name) {
            row["expireAt"] = json!(at);
        }
    }
    if !has_real_lapse { split_estimated_expiry(&mut out, parsed, now); }
    out
}
