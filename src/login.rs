//! 登录链路走宿主 codearts.login.*（浏览器打开 + 授权码换证 + enrollment 登记 +
//! 换证槽 born 全由宿主完成）。插件只做四入口包装与返回形状整形。
//! 登录形状参照 sdk::login 的 {state:pending|done|failed} 协议。
use agent2api_wasm_sdk::{self as sdk, json, Error, Result, Value};

/// login.start：宿主只认 method=browser + methodIndex=1（其它已被宿主拒绝）。
pub fn start(params: &Value) -> Result<Value> {
    let payload = params.get("payload").cloned().unwrap_or(Value::Null);
    let method_index = match payload.get("methodIndex") {
        Some(value) if value.as_u64().is_some_and(|n| n >= 1) => value.as_u64().unwrap_or(1),
        _ => 1,
    };
    let answer = sdk::host(
        "codearts.login.start",
        json!({ "method": "browser", "payload": { "methodIndex": method_index } }),
    )?;
    let flow = answer.get("flow").and_then(Value::as_str).unwrap_or("").to_string();
    if flow.is_empty() {
        return Err(Error::http(502, "CodeArts 登录流程开启失败（宿主未返回 flow）"));
    }
    Ok(json!({
        "flow": flow,
        "url": answer.get("url").cloned().unwrap_or(json!("")),
        "poll_interval_ms": answer.get("poll_interval_ms").and_then(Value::as_i64).unwrap_or(1500),
        // 宿主的默认文案只说「远程面板可粘贴」，没告诉人怎么开始。这里换成可执行的步骤：
        // 回调落在发起登录那台机器的 127.0.0.1:<随机端口>，网页面板够不到，必须靠粘贴。
        "instructions": json!("点弹层里的「打开授权页」（或复制链接到浏览器）完成华为云登录；登录后浏览器会跳到 127.0.0.1 的回调地址，页面打不开是正常的，把地址栏里那一整条地址粘贴回弹层提交即可"),
        "externalBrowser": answer.get("external_browser").cloned().unwrap_or(json!(true)),
        "allowedHosts": answer.get("allowed_hosts").cloned().unwrap_or(json!([])),
    }))
}

fn shape(answer: &Value) -> Value {
    match answer.get("state").and_then(Value::as_str).unwrap_or("") {
        "done" => {
            // 必须原样透传宿主 poll 的结果，尤其是 codeartsLoginReceipt：宿主
            // host.rs:430 在拿到插件 poll 结果后调用 codearts_login::accept()，
            // 它只认这个 48 位回执令牌；丢掉回执 → 完成回执从未登记 →
            // rpc.rs:2108 落库时报「CodeArts 新授权保存来源未确认」，
            // 而那时授权码已经换过，用户只能重新登录。
            let mut done = answer.clone();
            done["state"] = json!("done");
            done
        }
        "failed" => json!({
            "state": "failed",
            "message": answer.get("message").cloned().unwrap_or(json!("CodeArts 登录失败")),
        }),
        _ => json!({ "state": "pending" }),
    }
}
pub fn poll(params: &Value) -> Result<Value> {
    let flow = params_flow(params)?;
    let answer = sdk::host("codearts.login.poll", json!({ "flow": flow }))?;
    Ok(shape(&answer))
}

pub fn callback(params: &Value) -> Result<Value> {
    let flow = params_flow(params)?;
    let url = params.get("url").and_then(Value::as_str).unwrap_or("").trim().to_string();
    let code = params.get("code").and_then(Value::as_str).unwrap_or("").trim().to_string();
    if url.is_empty() && code.is_empty() {
        return Err(Error::http(400, "CodeArts 登录回调缺少 url 或 code：请把浏览器地址栏里的回调地址完整粘贴过来"));
    }
    let mut payload = json!({ "flow": flow });
    if !url.is_empty() { payload["url"] = json!(url); }
    if !code.is_empty() { payload["code"] = json!(code); }
    let answer = sdk::host("codearts.login.callback", payload)?;
    Ok(shape(&answer))
}

pub fn cancel(params: &Value) -> Result<Value> {
    let flow = params_flow(params)?;
    sdk::host("codearts.login.cancel", json!({ "flow": flow }))?;
    Ok(json!({ "state": "cancelled" }))
}

fn params_flow(params: &Value) -> Result<String> {
    let flow = params
        .get("flow")
        .and_then(Value::as_str)
        .map(str::trim)
        .unwrap_or("");
    if flow.is_empty() {
        return Err(Error::http(400, "CodeArts 登录请求缺少 flow"));
    }
    Ok(flow.to_string())
}
