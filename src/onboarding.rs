//! 新人注册礼（一次性奖励）任务页与领取。结清快照挂宿主账号 ledger
//! （onboardingSettled）：一旦全部到账就长期免打扰，后续 get_tasks 直接回快照。
use agent2api_wasm_sdk::{json, Value};

use crate::welfare::{self, Campaign};

pub const LEDGER_KIND: &str = "onboardingSettled";
const TASK_GROUP: &str = "新人注册礼";
const TASK_NOTE: &str = "一次性奖励：领一次就没了，且到账的是套餐赠送积分（不增加福利模型 token 池）";

fn actionable(item: &Campaign) -> bool { item.has_work() }
fn settled(item: &Campaign) -> bool { item.is_confirmed() }

fn task_row(item: &Campaign) -> Value {
    json!({
        "key": item.kind,
        "title": item.display_title(),
        "group": TASK_GROUP,
        "points": item.benefit_amount,
        "unit": item.benefit_unit,
        "done": settled(item),
        "blocked": !actionable(item) && !settled(item),
        "claimable": item.claimable,
        "status": item.status,
    })
}

fn unclaimed_of(rows: &[Value]) -> i64 {
    rows.iter()
        .filter(|row| row.get("blocked").and_then(Value::as_bool) != Some(true))
        .filter(|row| row.get("done").and_then(Value::as_bool) != Some(true))
        .count() as i64
}

fn all_settled(rows: &[Value]) -> bool {
    !rows.is_empty()
        && rows.iter().all(|row| row.get("done").and_then(Value::as_bool) == Some(true))
}

fn points_sum(rows: &[Value], only_done: bool) -> f64 {
    rows.iter()
        .filter(|row| !only_done || row.get("done").and_then(Value::as_bool) == Some(true))
        .filter_map(|row| row.get("points").and_then(Value::as_f64))
        .sum()
}

fn with_meta(mut payload: Value) -> Value {
    if let Some(object) = payload.as_object_mut() {
        object.insert("provider".to_string(), json!("codearts"));
        object.insert("note".to_string(), json!(TASK_NOTE));
    }
    payload
}

/// 结清快照：{at,tasks,earned,total}。 remembers() 与 native onboarding_memory 同语义。
fn load_snapshot() -> Option<Value> {
    sdk_host_ledger_get()
}
fn sdk_host_ledger_get() -> Option<Value> {
    agent2api_wasm_sdk::host("ledger.get", json!({ "kind": LEDGER_KIND }))
        .ok()
        .filter(Value::is_object)
}
fn remember(payload: &mut Value, previous: Option<&Value>) {
    let settled = payload.get("settled").and_then(Value::as_bool).unwrap_or(false);
    if !settled { return; }
    let tasks = payload.get("tasks").cloned().unwrap_or(Value::Null);
    let earned = payload.get("earned").cloned().unwrap_or(json!(0));
    let total = payload.get("total").cloned().unwrap_or(json!(0));
    let now = agent2api_wasm_sdk::now();
    let at = previous
        .and_then(|previous| previous.get("at").and_then(Value::as_i64))
        .filter(|_| {
            previous.map(|previous| previous.get("tasks") == Some(&tasks)).unwrap_or(false)
        })
        .unwrap_or(now);
    let snapshot = json!({ "at": at, "tasks": tasks, "earned": earned, "total": total });
    let _ = agent2api_wasm_sdk::host("ledger.put", json!({ "kind": LEDGER_KIND, "value": snapshot }));
    if let Some(object) = payload.as_object_mut() {
        object.insert("settledAt".to_string(), json!(at));
    }
}

fn serve(snapshot: &Value) -> Value {
    json!({
        "tasks": snapshot.get("tasks").cloned().unwrap_or(json!([])),
        "earned": snapshot.get("earned").cloned().unwrap_or(json!(0)),
        "total": snapshot.get("total").cloned().unwrap_or(json!(0)),
        "unclaimed": 0,
        "settled": true,
        "settledAt": snapshot.get("at").cloned().unwrap_or(json!(0)),
    })
}

fn settled_claim_response(snapshot: &Value) -> Value {
    let mut payload = serve(snapshot);
    if let Some(object) = payload.as_object_mut() {
        object.insert("results".to_string(), json!([]));
        object.insert("claimed".to_string(), json!(0));
        object.insert("failed".to_string(), json!(0));
        object.insert("claimedPoints".to_string(), json!(0));
        object.insert("outcome".to_string(), json!(welfare::Outcome::Already.label()));
    }
    with_meta(payload)
}

/// 任务列表：refresh=false 时优先用结清快照（免打扰）；有活动行时重算并记忆。
pub fn get_tasks(refresh: bool) -> Result<Value, agent2api_wasm_sdk::Error> {
    let previous = load_snapshot();
    if !refresh {
        if let Some(snapshot) = previous.as_ref() {
            return Ok(with_meta(serve(snapshot)));
        }
    }
    let items = welfare::newbie_gift()?;
    let rows: Vec<Value> = items.iter().map(task_row).collect();
    if rows.is_empty() {
        if let Some(snapshot) = previous.as_ref() {
            return Ok(with_meta(serve(snapshot)));
        }
    }
    let mut payload = with_meta(json!({
        "tasks": rows,
        "earned": points_sum(&rows, true),
        "total": points_sum(&rows, false),
        "unclaimed": unclaimed_of(&rows),
        "settled": all_settled(&rows),
    }));
    remember(&mut payload, previous.as_ref());
    Ok(payload)
}

/// 一键领取全部新人任务（manual=true 绕过每日限流；一次性奖励没有日界概念）。
pub fn claim_all() -> Result<Value, agent2api_wasm_sdk::Error> {
    let previous = load_snapshot();
    if let Some(snapshot) = previous.as_ref() {
        return Ok(settled_claim_response(snapshot));
    }
    let now_ms = agent2api_wasm_sdk::now();
    let run = welfare::claim_rewards(now_ms, true, welfare::Rewards::NewbieGift)?;
    let after: Vec<Campaign> = if run.after.is_empty() { run.before.clone() } else { run.after };
    let rows: Vec<Value> = after.iter().filter(|item| item.is_newbie_gift()).map(task_row).collect();
    let landed: Vec<&Campaign> = run
        .before
        .iter()
        .filter(|item| actionable(item))
        .filter(|item| after.iter().any(|seen| seen.key() == item.key() && settled(seen)))
        .collect();
    let results: Vec<Value> = run
        .before
        .iter()
        .filter(|item| actionable(item))
        .map(|item| {
            let done = landed.iter().any(|seen| seen.key() == item.key());
            json!({
                "key": item.kind,
                "ok": done,
                "already": item.is_confirmed(),
                "error": if done { Value::Null } else { Value::String("官方活动列表尚未确认到账".to_string()) },
            })
        })
        .collect();
    let claimed = landed.len() as i64;
    let has_tasks = !rows.is_empty();
    let mut payload = with_meta(json!({
        "results": results,
        "claimed": claimed,
        "failed": results.len() as i64 - claimed,
        "claimedPoints": landed.iter().map(|item| item.benefit_amount).sum::<f64>(),
        "tasks": rows,
        "earned": points_sum(&rows, true),
        "total": points_sum(&rows, false),
        "unclaimed": unclaimed_of(&rows),
        "settled": all_settled(&rows),
        "outcome": run.outcome.label(),
    }));
    if has_tasks {
        remember(&mut payload, None);
    }
    Ok(payload)
}
