//! usage.query：统计 → usage 文档（wallets/subscription/credits/quotaSources）。
//! 余额查询不隐式消耗刷新凭据（只读 secret 里已有的 AK/SK/STS）。
use agent2api_wasm_sdk::{json, Result, Value};

use crate::balance;
use crate::endpoints;
use crate::util;

pub fn query() -> Result<Value> {
    let credential = crate::account::read_credential()?;
    let (statistics, raw_text) = balance::fetch_statistics(&credential)?;
    let credits = balance::credits_with_batches(&statistics, &credential);
    // credits[].remain 由 util::compact 生成，是 JSON 字符串；数值/字符串都要认。
    let available = credits.iter().filter_map(|row| match &row["remain"] {
        Value::Number(number) => number.as_f64(),
        Value::String(text) => text.trim().parse::<f64>().ok(),
        _ => None,
    }).sum::<f64>();
    let mut wallets = Vec::new();
    for metric in statistics.get("metrics").and_then(Value::as_array).into_iter().flatten() {
        let name = metric.get("name").and_then(Value::as_str).unwrap_or("").trim();
        if name.is_empty() { continue; }
        if metric.get("show").and_then(Value::as_bool) != Some(true) { continue; }
        let credit_remaining = metric.get("package_credit_remain").and_then(Value::as_f64);
        let credit_total = metric.get("package_credit_amount").and_then(Value::as_f64);
        let credit_used = metric.get("package_credit_used").and_then(Value::as_f64);
        if credit_remaining.is_none() && credit_total.is_none() && credit_used.is_none() { continue; }
        let used_tokens = metric.get("usage_token_num").and_then(Value::as_i64).unwrap_or(0);
        let allowance = metric.get("package_token_amount").and_then(Value::as_i64).unwrap_or(0);
        let used_percent = metric.get("value").and_then(Value::as_f64).filter(|value| *value >= 0.0);
        let label = crate::balance::meter_label_public(name).unwrap_or(name);
        let balance_view = match (credit_remaining, credit_total) {
            (Some(remain), Some(total)) => format!("剩 {} / {} 积分", util::compact(remain), util::compact(total)),
            _ if allowance > 1 && used_percent.is_some() =>
                format!("已用 {} / {} token（{}%）", used_tokens, allowance, util::compact(used_percent.unwrap())),
            _ if allowance > 1 => format!("已用 {} / {} token", used_tokens, allowance),
            _ if used_tokens > 0 => format!("已用 {} token", used_tokens),
            _ if used_percent.is_some() => format!("已用 {}%", util::compact(used_percent.unwrap())),
            _ => continue,
        };
        wallets.push(json!({
            "type": format!("meter:{name}"),
            "displayName": label,
            "balanceView": balance_view,
            "usedTokens": used_tokens,
            "allowanceTokens": allowance,
            "usedPercent": used_percent,
            "creditTotal": credit_total,
            "creditUsed": credit_used,
            "creditRemaining": credit_remaining,
        }));
    }
    let package = statistics.get("package").filter(|value| !value.is_null());
    let plan_name = package
        .map(|value| {
            let en = value.get("package_name_en").and_then(Value::as_str).unwrap_or("").trim();
            if en.is_empty() { value.get("package_name_cn").and_then(Value::as_str).unwrap_or("").trim().to_string() } else { en.to_string() }
        })
        .unwrap_or_default();
    // 余额列按钮显示的是 summary.text（等于 usage.availableView）；
    // 明细弹层里的「套餐 Trial」由 subscription.planName 负责，不能动。
    let available_view = format!("可用 {} 积分", util::compact(available));
    let subscription = json!({
        "planName": plan_name,
        "planCode": package.and_then(|value| value.get("spec_code")).and_then(Value::as_str).unwrap_or(""),
        "planUrl": package.and_then(|value| value.get("package_url")).and_then(Value::as_str).unwrap_or(""),
        "resetDate": statistics.get("end_date").and_then(Value::as_str).unwrap_or(""),
    });
    let mut report = json!({
        "available": if available > 0.0 { json!(util::compact(available)) } else { Value::Null },
        "availableView": if available > 0.0 { json!(available_view) } else { json!("暂无可用积分") },
        "unit": "积分",
        "wallets": wallets,
        "subscription": subscription,
        "raw": { "statistics": raw_text },
    });
    if !credits.is_empty() { report["credits"] = json!(credits); }
    report["quotaSources"] = sources(&report);
    Ok(report)
}

/// 额度来源行（admin.action quota.sources 同款）。
pub fn sources(report: &Value) -> Value {
    let mut rows = Vec::new();
    if let Some(available) = report["available"].as_f64() {
        rows.push(json!({ "id": "account", "provider": endpoints::PROVIDER, "label": "账号主额度",
            "unit": "积分", "remaining": available, "total": Value::Null, "used": Value::Null, "unlimited": false }));
    }
    for wallet in report["wallets"].as_array().into_iter().flatten() {
        let Some(remaining) = wallet["creditRemaining"].as_f64() else { continue };
        rows.push(json!({ "id": format!("wallet:{}", wallet["type"].as_str().unwrap_or("")), "provider": endpoints::PROVIDER,
            "label": wallet["displayName"].as_str().unwrap_or(""), "unit": "积分", "remaining": remaining,
            "total": wallet["creditTotal"], "used": wallet["creditUsed"] }));
    }
    json!(rows)
}
