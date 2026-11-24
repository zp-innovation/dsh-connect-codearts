//! 模型目录：三源合并（agent / builtin / benefit），id 先到先得。
//! 缓存挂在账号 state（跨请求），TTL 5 分钟、有告警 30 秒；大小写不敏感匹配但
//! 一定发上游真名。试用账号 detail 200 但没有 gpts.models 时如实告警，不硬编码
//! 兜底（幽灵模型比空白更害人：客户端会选一个必然 404 的名字）。
use agent2api_wasm_sdk::{self as sdk, json, state, Error, Result, Value};

use crate::account::Credential;
use crate::client;
use crate::endpoints;

const CATALOG_KEY: &str = "codearts:catalog";
const CATALOG_SCHEMA: u32 = 1;
pub const CACHE_TTL_MS: i64 = 5 * 60 * 1000;
pub const CACHE_TTL_WARNING_MS: i64 = 30 * 1000;
const PAGE: usize = 100;
const MAX_PAGES: usize = 100;

/// 对话要用的模型事实（上游真名 + 头部开关 + 输出上限）。
pub struct ResolvedModel {
    pub id: String,
    pub benefit: bool,
    pub max_output_tokens: i64,
}

fn ttl_for(entry: &Value) -> i64 {
    let warnings = entry["catalog"]["warnings"].as_array().map(Vec::len).unwrap_or(0);
    if warnings == 0 { CACHE_TTL_MS } else { CACHE_TTL_WARNING_MS }
}

/// 读缓存（state 不可用/不兼容 = 无缓存）。
pub fn cached_entry() -> Result<Option<Value>> {
    let snapshot = match state::get(state::Scope::Account, CATALOG_KEY, CATALOG_SCHEMA) {
        Ok(snapshot) => snapshot,
        Err(_) => return Ok(None),
    };
    if !snapshot.compatible { return Ok(None); }
    let models = snapshot.value["catalog"]["models"].as_array().map(Vec::len).unwrap_or(0);
    if models == 0 { return Ok(None); }
    Ok(Some(snapshot.value))
}

fn put_cached(value: Value) -> Result<()> {
    let revision = match state::get(state::Scope::Account, CATALOG_KEY, CATALOG_SCHEMA) {
        Ok(snapshot) if snapshot.compatible => snapshot.revision,
        _ => 0,
    };
    let _ = state::compare_exchange(state::Scope::Account, CATALOG_KEY, CATALOG_SCHEMA, revision, value, 0);
    Ok(())
}
/// 目录条目行（转发与 models.list 共用一张表）。
fn entry_row(id: &str, display_name: &str, description: &str, source: &str,
             context_length: i64, max_output_tokens: i64, supports_images: bool,
             credit_display: &str, display_enabled: Option<bool>) -> Value {
    let mut row = json!({
        "id": id,
        "name": if display_name.is_empty() { id } else { display_name },
        "providerModel": id,
        "supportsImages": supports_images,
        "supportsToolCall": true,
        "source": source,
        "benefit": source == "benefit",
    });
    if context_length > 0 { row["contextWindow"] = json!(context_length); }
    if max_output_tokens > 0 { row["maxOutputTokens"] = json!(max_output_tokens); }
    if !description.is_empty() { row["description"] = json!(description); }
    if !credit_display.is_empty() { row["credits"] = json!(credit_display); }
    if let Some(flag) = display_enabled { row["display_enabled"] = json!(flag); }
    row["visibility"] = json!(if display_enabled == Some(false) { "hidden" } else { "shown" });
    row
}

fn text_of(value: &Value, key: &str) -> String {
    value.get(key).and_then(Value::as_str).map(str::trim).unwrap_or("").to_string()
}

fn number_of(value: &Value, key: &str) -> i64 {
    value.get(key).and_then(Value::as_i64).unwrap_or(0)
}

/// 声明的输出上限不可信（131072/393216 都见过）：declared>0 时钳到实测硬顶。
fn capped_output(value: &Value, key: &str) -> i64 {
    let declared = number_of(value, key);
    if declared <= 0 { declared } else { declared.min(endpoints::MAX_OUTPUT_TOKENS) }
}

/// 倍率列取 credit[].ratio_display 原样（0.7x，与 ratio 不同量纲）；只认活跃 tier。
fn credit_display_of(entry: &Value) -> String {
    let Some(tiers) = entry.get("credit").and_then(Value::as_array) else { return String::new() };
    let mut fallback = String::new();
    for tier in tiers {
        if tier.get("status").and_then(Value::as_str).is_some_and(|status| status.trim() != "0") { continue; }
        let display = text_of(tier, "ratio_display");
        if display.is_empty() { continue; }
        if number_of(tier, "input_from") == 0 { return display; }
        if fallback.is_empty() { fallback = display; }
    }
    fallback
}

fn append_unique(target: &mut Vec<Value>, incoming: Vec<Value>) {
    for model in incoming {
        let id = model["id"].as_str().unwrap_or("").to_string();
        if id.is_empty() { continue; }
        if !target.iter().any(|existing| existing["id"].as_str() == Some(id.as_str())) {
            target.push(model);
        }
    }
}

/// builtin：/v1/model/builtin（Agent-Type: PromptCenter）。
fn parse_builtin(payload: &Value) -> Vec<Value> {
    let mut models = Vec::new();
    for entry in payload.get("builtinModels").and_then(Value::as_array).into_iter().flatten() {
        if entry.get("enable").and_then(Value::as_bool) == Some(false) { continue; }
        let model_id = text_of(entry, "model_id");
        let model_name = text_of(entry, "model_name");
        let id = if model_id.is_empty() { model_name.clone() } else { model_id };
        if id.is_empty() { continue; }
        models.push(entry_row(
            &id,
            &if model_name.is_empty() { id.clone() } else { model_name },
            &text_of(entry, "model_desc"),
            "builtin",
            number_of(entry, "context_window"),
            capped_output(entry, "max_tokens"),
            entry.get("supports_images").and_then(Value::as_bool).unwrap_or(false),
            &credit_display_of(entry),
            entry.get("display_enabled").and_then(Value::as_bool),
        ));
    }
    models
}

/// agent detail：payload.gpts.models[]；id = model_parameters.model_id | model_alias | model_id。
fn parse_agent_detail(payload: &Value, language: &str) -> Result<Vec<Value>> {
    let gpts = payload.get("gpts")
        .ok_or_else(|| Error::http(502, "agent detail 没有 gpts 目录（该账号可能没有可用模型）"))?;
    let english = language.trim().to_ascii_lowercase().starts_with("en");
    let mut models = Vec::new();
    for entry in gpts.get("models").and_then(Value::as_array).into_iter().flatten() {
        let parameters = entry.get("model_parameters").cloned().unwrap_or(Value::Null);
        if parameters.get("enabled").and_then(Value::as_bool) == Some(false) { continue; }
        let id = [
            text_of(&parameters, "model_id"),
            text_of(entry, "model_alias"),
            text_of(entry, "model_id"),
        ].into_iter().find(|value| !value.is_empty()).unwrap_or_default();
        if id.is_empty() { continue; }
        let description = if english {
            [text_of(&parameters, "model_desc_en"), text_of(&parameters, "model_desc")]
        } else {
            [text_of(&parameters, "model_desc"), text_of(&parameters, "model_desc_en")]
        }.into_iter().find(|value| !value.is_empty()).unwrap_or_default();
        let model_name = text_of(entry, "model_name");
        models.push(entry_row(
            &id,
            &if model_name.is_empty() { id.clone() } else { model_name },
            &description,
            "agent",
            number_of(&parameters, "context_window"),
            capped_output(&parameters, "max_tokens"),
            parameters.get("supports_images").and_then(Value::as_bool).unwrap_or(false),
            &credit_display_of(entry),
            parameters.get("display_enabled").and_then(Value::as_bool),
        ));
    }
    Ok(models)
}

/// agent 列表分页：agents[] → agent_id | original_id。
fn parse_agent_ids(payload: &Value) -> Result<Vec<String>> {
    let agents = payload.get("agents").and_then(Value::as_array)
        .ok_or_else(|| Error::http(502, "agent 列表响应没有 agents 数组"))?;
    let mut ids = Vec::new();
    for agent in agents {
        let id = [text_of(agent, "agent_id"), text_of(agent, "original_id")]
            .into_iter().find(|value| !value.is_empty()).unwrap_or_default();
        if !id.is_empty() && !ids.contains(&id) { ids.push(id); }
    }
    Ok(ids)
}

/// 福利开关：enabled bool；false = 没开福利，不是错误。
fn parse_benefit_gate(payload: &Value) -> Result<bool> {
    payload.get("enabled").and_then(Value::as_bool)
        .ok_or_else(|| Error::http(502, "福利开关响应没有 enabled 字段"))
}

/// 福利目录：error_code 必须 0000；result.models[] 按 sort 升序。
fn parse_benefit(payload: &Value) -> Result<Vec<Value>> {
    let code = text_of(payload, "error_code");
    if code != "0000" {
        return Err(Error::http(502, format!("福利目录未成功（error_code={code:?}）")));
    }
    let result = payload.get("result").ok_or_else(|| Error::http(502, "福利目录缺少 result"))?;
    let mut entries: Vec<(i64, &Value)> = result.get("models").and_then(Value::as_array)
        .map(|models| models.iter().map(|entry| (number_of(entry, "sort"), entry)).collect())
        .unwrap_or_default();
    entries.sort_by_key(|(sort, _)| *sort);
    let mut models = Vec::new();
    for (_, entry) in entries {
        let id = text_of(entry, "model_id");
        if id.is_empty() { continue; }
        let name = text_of(entry, "model_name");
        models.push(entry_row(
            &id,
            &if name.is_empty() { id.clone() } else { name },
            "",
            "benefit",
            number_of(entry, "context_window"),
            capped_output(entry, "max_tokens"),
            false,
            "",
            None,
        ));
    }
    if models.is_empty() {
        return Err(Error::http(502, "福利网关没有返回任何模型"));
    }
    Ok(models)
}

/// 签名 GET 一发（30s 超时）；非 200 报「HTTP {status}」。失败不致命的调用方自己转告警。
fn fetch_signed(url: &str, agent_type: &str, language: &str, credential: &Credential,
                host_signed: bool, domainless: bool) -> Result<Value> {
    let mut headers = vec![
        ("Content-Type".to_string(), "application/json".to_string()),
        ("Accept".to_string(), "application/json".to_string()),
        ("X-Language".to_string(), language.to_string()),
        ("plugin-name".to_string(), endpoints::PLUGIN_NAME.to_string()),
        ("plugin-version".to_string(), endpoints::PLUGIN_VERSION.to_string()),
        ("client_version".to_string(), format!("Vscode_{}", endpoints::PLUGIN_VERSION)),
        ("is_confidential".to_string(), "false".to_string()),
    ];
    if !agent_type.is_empty() {
        headers.push(("Agent-Type".to_string(), agent_type.to_string()));
    }
    let response = client::signed_open("GET", url, headers, None, credential, host_signed, domainless)?;
    let status = response.status;
    let bytes = response.bytes(16 * 1024 * 1024)?;
    if status != 200 {
        return Err(Error::http(if (400..600).contains(&status) { status } else { 502 }, format!("HTTP {status}")));
    }
    serde_json::from_slice(&bytes).map_err(|_| Error::http(502, "目录响应不是合法 JSON"))
}

/// 三源发现。返回 (模型行, 告警)。源失败不整单失败：警告进缓存影响 TTL。
pub fn discover(credential: &Credential) -> (Vec<Value>, Vec<String>) {
    let mut warnings = Vec::new();
    let mut models: Vec<Value> = Vec::new();
    // agent：分页拉 id → 每个 id 拉 detail
    match fetch_agent_ids(credential, endpoints::LANGUAGE) {
        Ok(ids) => {
            for id in ids {
                let url = format!(
                    "{}/v1/agent-center/agents/detail?agent_id={}",
                    endpoints::BASE_URL.trim_end_matches('/'),
                    crate::signer::form_escape_public(&id)
                );
                match fetch_signed(&url, "AgentCenter", endpoints::LANGUAGE, credential, false, false) {
                    Ok(payload) => match parse_agent_detail(&payload, endpoints::LANGUAGE) {
                        Ok(rows) => append_unique(&mut models, rows),
                        Err(error) => warnings.push(format!("agent 目录 {id}：{}", error.message)),
                    },
                    Err(error) => warnings.push(format!("agent 目录 {id}：{}", error.message)),
                }
            }
        }
        Err(error) => warnings.push(format!("agent 列表：{}", error.message)),
    }
    // builtin
    match fetch_signed(&format!("{}/v1/model/builtin", endpoints::BASE_URL.trim_end_matches('/')),
        "PromptCenter", endpoints::LANGUAGE, credential, false, false)
    {
        Ok(payload) => {
            let rows = parse_builtin(&payload);
            if rows.is_empty() { warnings.push("builtin 目录：没有可用模型或解析失败".to_string()); }
            append_unique(&mut models, rows);
        }
        Err(error) => warnings.push(format!("builtin 目录：{}", error.message)),
    }
    // benefit：先总开关再网关配置（签名带 Host + domainless）
    match fetch_signed(&format!("{}/v1/benefit-gateway-config", endpoints::BASE_URL.trim_end_matches('/')),
        "PromptCenter", endpoints::LANGUAGE, credential, false, false)
    {
        Ok(gate) => match parse_benefit_gate(&gate) {
            Ok(true) => {
                match fetch_signed(&format!("{}/api/v1/gateway/config", endpoints::BENEFIT_GATEWAY_URL.trim_end_matches('/')),
                    "", endpoints::LANGUAGE, credential, true, true)
                {
                    Ok(payload) => match parse_benefit(&payload) {
                        Ok(rows) => append_unique(&mut models, rows),
                        Err(error) => warnings.push(format!("福利目录：{}", error.message)),
                    },
                    Err(error) => warnings.push(format!("福利目录：{}", error.message)),
                }
            }
            Ok(false) => {}
            Err(error) => warnings.push(format!("福利开关：{}", error.message)),
        },
        Err(error) => warnings.push(format!("福利开关：{}", error.message)),
    }
    if models.is_empty() {
        warnings.push("该账号没有返回任何可用模型".to_string());
    }
    (models, warnings)
}

fn fetch_agent_ids(credential: &Credential, language: &str) -> Result<Vec<String>> {
    let mut ids: Vec<String> = Vec::new();
    for page in 0..MAX_PAGES {
        let query = format!(
            "offset={}&limit={}&is_primary_agent=true&supported_client=VSCODE&min_compatible_plugin_version={}",
            page * PAGE,
            PAGE,
            crate::signer::form_escape_public(endpoints::PLUGIN_VERSION)
        );
        let url = format!("{}/v1/agent-center/agents/useragents?{query}", endpoints::BASE_URL.trim_end_matches('/'));
        let payload = fetch_signed(&url, "AgentCenter", language, credential, false, false)?;
        let page_ids = parse_agent_ids(&payload)?;
        let count = page_ids.len();
        for id in page_ids {
            if !ids.contains(&id) { ids.push(id); }
        }
        if count < PAGE { break; }
    }
    Ok(ids)
}

/// 转发入口用的解析：大小写不敏感匹配，返回上游真名。
pub fn resolve(requested: &str) -> Result<ResolvedModel> {
    let wanted = requested.trim();
    let entry = cached_entry()?.and_then(|cached| {
        cached["catalog"]["models"].as_array().and_then(|models| {
            models.iter().find(|model| model["id"].as_str().is_some_and(|id| id.eq_ignore_ascii_case(wanted))).cloned()
        })
    });
    let Some(model) = entry else { return Err(unknown_model_error(wanted)) };
    Ok(ResolvedModel {
        id: model["id"].as_str().unwrap_or(wanted).to_string(),
        benefit: model["benefit"].as_bool().unwrap_or(false),
        max_output_tokens: model["maxOutputTokens"].as_i64().unwrap_or(0),
    })
}

pub fn unknown_model_error(requested: &str) -> Error {
    let available = cached_entry().ok().flatten()
        .and_then(|cached| cached["catalog"]["models"].as_array().cloned())
        .unwrap_or_default();
    let mut hint: Vec<String> = available.iter().filter_map(|model| model["id"].as_str().map(str::to_owned)).take(6).collect();
    if available.len() > hint.len() { hint.push("…".to_string()); }
    Error::http(400, format!("CodeArts 账号没有模型 {requested:?}（该账号当前可用：{}）", hint.join(", ")))
        .with_code("model_not_found")
}

/// models.list：缓存优先（空则提醒刷新），返回 {models, meta}。
pub fn list() -> Result<Value> {
    match cached_entry()? {
        Some(entry) => Ok(json!({ "models": entry["catalog"]["models"], "meta": {
            "remote": true, "refreshed_at": entry["fetchedAt"].as_i64().unwrap_or(0),
            "warnings": entry["catalog"]["warnings"].as_array().cloned().unwrap_or_default() } })),
        None => Ok(json!({ "models": [], "meta": { "remote": false, "refreshed_at": 0 } })),
    }
}

/// models.refresh：TTL 内不重拉（force 例外）；成功写 state，失败保留旧清单。
pub fn refresh(params: &Value) -> Result<Value> {
    let force = params.get("force").and_then(Value::as_bool).unwrap_or(false);
    let previous = cached_entry()?;
    if let Some(entry) = previous.as_ref() {
        let age = sdk::now().saturating_sub(entry["fetchedAt"].as_i64().unwrap_or(0));
        if !force && age >= 0 && age < ttl_for(entry) {
            return Ok(sdk::catalog::unchanged(entry["catalog"]["models"].as_array().map(Vec::len).unwrap_or(0)));
        }
    }
    let outcome = (|| -> Result<(Vec<Value>, Vec<String>)> {
        let credential = crate::account::read_credential()?;
        Ok(discover(&credential))
    })();
    let count_before = previous.as_ref().and_then(|entry| entry["catalog"]["models"].as_array()).map(Vec::len).unwrap_or(0);
    match outcome {
        Ok((models, warnings)) => {
            if models.is_empty() {
                return Ok(json!({ "refreshed": false, "count": count_before,
                    "message": warnings.first().cloned().unwrap_or_else(|| "该账号没有返回任何可用模型".to_string()) }));
            }
            let value = json!({ "fetchedAt": sdk::now(), "catalog": { "models": models, "warnings": warnings } });
            put_cached(value.clone())?;
            let models = value["catalog"]["models"].as_array().cloned().unwrap_or_default();
            Ok(sdk::catalog::refreshed(models))
        }
        Err(error) if error.code.as_deref() == Some("forbidden") => Err(error),
        Err(error) => Ok(json!({ "refreshed": false, "count": count_before, "message": error.message })),
    }
}
