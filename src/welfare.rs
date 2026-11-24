//! CodeArts ops 福利：每日登录送积分（签到）+ 一次性新人注册礼，共用同一条
//! delivery/claim/confirm 执行体。幂等与限流全靠本地台账先落盘：写请求只有
//! 在台账已经记下「这次尝试」之后才发出去 —— 崩溃/断网都不会造成重复领取。
use agent2api_wasm_sdk::{self as sdk, json, Error, Result, Value};
use std::collections::BTreeMap;

use crate::{account, client, endpoints, redact};

pub const DELIVERY_PATH: &str = "/v1/ops/delivery?channel=IDE";
pub const CLAIM_PATH: &str = "/v1/ops/claim";
pub const CONFIRM_PATH: &str = "/v1/ops/confirm";

pub const LEDGER_VERSION: i64 = 2;
pub const MAX_ATTEMPTS_PER_DAY: i64 = 6;
pub const MIN_ATTEMPT_GAP_MS: i64 = 10 * 60 * 1000;
/// 上游日界按北京时钟计算（UTC+8 固定偏移）。
const DAY_ZONE_OFFSET_SECONDS: i64 = 8 * 60 * 60;
/// 台账挂在宿主账号 ledger 上的键（codeartsWelfare，与 native 同名）。
pub const LEDGER_KIND: &str = "codeartsWelfare";

#[derive(Clone, Debug, Default, PartialEq)]
pub struct Campaign {
    pub id: Value,
    pub kind: String,
    pub title: String,
    pub claimable: bool,
    pub status: String,
    pub benefit_amount: f64,
    pub benefit_unit: String,
}

impl Campaign {
    pub fn key(&self) -> String {
        match &self.id {
            Value::String(text) => text.trim().to_string(),
            Value::Number(number) => number.to_string(),
            _ => String::new(),
        }
    }
    pub fn is_confirmed(&self) -> bool {
        !self.claimable && (self.status == "CONFIRMED" || self.status == "CONSUMED")
    }
    pub fn is_daily_login_credit(&self) -> bool {
        self.kind == "USER_LOGIN" && self.benefit_unit == "CREDIT" && !self.key().is_empty()
    }
    pub fn display_title(&self) -> String {
        let mapped = match self.kind.as_str() {
            "DAILY_CLAIM" => "每日签到",
            "USER_LOGIN" => "用户登录送积分",
            "NEW_USER_REGISTER" => "新用户注册礼",
            "STUDENT_CERTIFIED" => "学生认证",
            "INVITE_USER" => "邀请好友",
            _ => "",
        };
        if !mapped.is_empty() { return mapped.to_string(); }
        if !self.title.trim().is_empty() { return self.title.clone(); }
        self.kind.clone()
    }
    pub fn is_newbie_gift(&self) -> bool {
        self.kind == "NEW_USER_REGISTER" && !self.key().is_empty()
    }
    pub fn has_work(&self) -> bool {
        self.claimable || self.status == "CLAIMED"
    }
}
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Outcome {
    Confirmed,
    Already,
    NotEligible,
    Skipped,
}

impl Outcome {
    pub fn label(self) -> &'static str {
        match self {
            Outcome::Confirmed => "官方已确认到账",
            Outcome::Already => "已领取并确认",
            Outcome::NotEligible => "暂无可领取活动",
            Outcome::Skipped => "等待重试",
        }
    }
}

fn excerpt(text: &str, credential: &crate::account::Credential) -> String {
    let cleaned = redact::redact(text, credential, false);
    if cleaned.chars().count() <= 300 { return cleaned; }
    cleaned.chars().take(300).collect::<String>() + "…"
}

/// 北京日界：把毫秒换算成 UTC+8 的 %Y-%m-%d（chrono 无时区库也能算，固定偏移）。
pub fn today(now_ms: i64) -> String {
    let days = (now_ms / 1000 + DAY_ZONE_OFFSET_SECONDS).div_euclid(86_400);
    let epoch_day = chrono::naive::NaiveDate::from_ymd_opt(1970, 1, 1).unwrap_or_default();
    match epoch_day.checked_add_signed(chrono::Duration::days(days)) {
        Some(date) => date.format("%Y-%m-%d").to_string(),
        None => "1970-01-01".to_string(),
    }
}

fn welfare_request(
    method: &str,
    path: &str,
    body: Option<Value>,
    credential: &crate::account::Credential,
) -> Result<Value> {
    let url = format!("{}{path}", endpoints::BASE_URL.trim_end_matches('/'));
    let payload: Vec<u8> = body.clone().map(|value| value.to_string().into_bytes()).unwrap_or_default();
    let headers: Vec<(String, String)> = vec![
        ("Content-Type".to_string(), "application/json".to_string()),
        ("Agent-Type".to_string(), "PromptCenter".to_string()),
        ("X-Language".to_string(), endpoints::LANGUAGE.to_string()),
    ];
    let response = client::signed_open(method, &url, headers, Some(&payload), credential, false, false)?;
    let status = response.status;
    let bytes = response.bytes(4 * 1024 * 1024)?;
    let text = String::from_utf8_lossy(&bytes).to_string();
    if status != 200 {
        return Err(Error::http(status, format!("CodeArts 活动接口返回 HTTP {status}：{}", excerpt(&text, credential))));
    }
    let parsed: Value = serde_json::from_str(&text)
        .map_err(|_| Error::http(502, "CodeArts 活动接口响应不是合法 JSON，未记录为已领取"))?;
    match parsed.get("code").and_then(Value::as_i64) {
        Some(0) => {}
        other => {
            return Err(Error::http(
                502,
                format!("CodeArts 活动接口未确认成功（需要 code=0，实际 {other:?}），未记录为已领取"),
            ));
        }
    }
    Ok(parsed.get("data").cloned().unwrap_or(Value::Null))
}

pub fn delivery(credential: &crate::account::Credential) -> Result<Vec<Campaign>> {
    let data = welfare_request("GET", DELIVERY_PATH, None, credential)?;
    parse_delivery(&data)
}

fn parse_delivery(data: &Value) -> Result<Vec<Campaign>> {
    let items = data
        .get("items")
        .and_then(Value::as_array)
        .ok_or_else(|| Error::http(502, "CodeArts 活动列表响应缺少 items"))?;
    Ok(items
        .iter()
        .map(|item| Campaign {
            id: item.get("campaignId").cloned().unwrap_or(Value::Null),
            kind: item.get("type").and_then(Value::as_str).unwrap_or("").to_string(),
            title: item.get("title").and_then(Value::as_str).unwrap_or("").to_string(),
            claimable: item.get("claimable").and_then(Value::as_bool).unwrap_or(false),
            status: item.get("status").and_then(Value::as_str).unwrap_or("").to_string(),
            benefit_amount: item.get("benefitAmount").and_then(Value::as_f64).unwrap_or(0.0),
            benefit_unit: item.get("benefitUnit").and_then(Value::as_str).unwrap_or("").to_string(),
        })
        .collect())
}
pub fn claim(
    credential: &crate::account::Credential,
    campaign_id: &Value,
    idempotent_key: &str,
) -> Result<()> {
    let data = welfare_request(
        "POST",
        CLAIM_PATH,
        Some(json!({ "campaignId": campaign_id, "idempotentKey": idempotent_key, "channel": "IDE" })),
        credential,
    )?;
    let returned = data.get("campaignId").cloned().unwrap_or(Value::Null);
    let expected = Campaign { id: campaign_id.clone(), ..Campaign::default() }.key();
    let actual = Campaign { id: returned, ..Campaign::default() }.key();
    if actual != expected || expected.is_empty() {
        return Err(Error::http(
            502,
            format!("CodeArts 领取响应活动 ID 不匹配（要 {expected}，回 {actual}），未进入确认阶段"),
        ));
    }
    Ok(())
}

pub fn confirm(credential: &crate::account::Credential, campaign_id: &Value) -> Result<()> {
    welfare_request("POST", CONFIRM_PATH, Some(json!({ "campaignId": campaign_id })), credential).map(|_| ())
}

#[derive(Clone, Debug, Default, PartialEq)]
pub struct Progress {
    pub idempotent_key: String,
    pub claimed: bool,
    pub confirmed: bool,
}

#[derive(Clone, Debug, Default, PartialEq)]
pub struct Ledger {
    pub version: i64,
    pub day: String,
    pub attempts: i64,
    pub last_attempt_ms: i64,
    pub accepted: bool,
    pub campaigns: BTreeMap<String, Progress>,
}

impl Ledger {
    fn from_value(value: &Value) -> Option<Ledger> {
        let day = value.get("day").and_then(Value::as_str)?.to_string();
        chrono::naive::NaiveDate::parse_from_str(&day, "%Y-%m-%d").ok()?;
        let attempts = value.get("attempts").and_then(Value::as_i64)?;
        if value.get("version").and_then(Value::as_i64)? != LEDGER_VERSION
            || !(0..=MAX_ATTEMPTS_PER_DAY).contains(&attempts)
        {
            return None;
        }
        let mut campaigns = BTreeMap::new();
        if let Some(map) = value.get("campaigns").and_then(Value::as_object) {
            for (key, item) in map {
                campaigns.insert(
                    key.clone(),
                    Progress {
                        idempotent_key: item.get("idempotentKey").and_then(Value::as_str).unwrap_or("").to_string(),
                        claimed: item.get("claimed").and_then(Value::as_bool).unwrap_or(false),
                        confirmed: item.get("confirmed").and_then(Value::as_bool).unwrap_or(false),
                    },
                );
            }
        }
        Some(Ledger {
            version: LEDGER_VERSION,
            day,
            attempts,
            last_attempt_ms: value.get("lastAttemptMs").and_then(Value::as_i64).unwrap_or(0).max(0),
            accepted: value.get("accepted").and_then(Value::as_bool).unwrap_or(false),
            campaigns,
        })
    }

    fn to_value(&self) -> Value {
        let mut campaigns = serde_json::Map::new();
        for (key, progress) in &self.campaigns {
            campaigns.insert(
                key.clone(),
                json!({
                    "idempotentKey": progress.idempotent_key,
                    "claimed": progress.claimed,
                    "confirmed": progress.confirmed,
                }),
            );
        }
        json!({
            "version": self.version,
            "day": self.day,
            "attempts": self.attempts,
            "lastAttemptMs": self.last_attempt_ms,
            "accepted": self.accepted,
            "campaigns": Value::Object(campaigns),
        })
    }
}

/// 台账读出：不可读 → 拒领（500，让用户修台账），不是当作全新的一天重开。
fn ledger_of(now_ms: i64) -> Result<Ledger> {
    let day = today(now_ms);
    let fresh = || Ledger { version: LEDGER_VERSION, day: day.clone(), attempts: 0, last_attempt_ms: 0, accepted: false, campaigns: BTreeMap::new() };
    let stored = match sdk::host("ledger.get", json!({ "kind": LEDGER_KIND })) {
        Ok(value) if value.is_object() => value,
        _ => return Ok(fresh()),
    };
    let Some(ledger) = Ledger::from_value(&stored) else {
        return Err(Error::http(
            500,
            "CodeArts 领取台账无效，未发送领取请求（请先在账号页删除并重新添加该账号，或手工修正 codeartsWelfare 字段）",
        ));
    };
    match ledger.day.cmp(&day) {
        std::cmp::Ordering::Equal => Ok(ledger),
        std::cmp::Ordering::Less => Ok(fresh()),
        std::cmp::Ordering::Greater => Err(Error::http(
            500,
            format!("系统日期（{day}）早于领取记录（{}），先纠正时钟再领取", ledger.day),
        )),
    }
}

fn save_ledger(ledger: &Ledger) -> Result<()> {
    sdk::host("ledger.put", json!({ "kind": LEDGER_KIND, "value": ledger.to_value() }))
        .map(|_| ())
        .map_err(|error| Error::http(502, format!("领取台账落盘失败：{}", error.message)))
}
pub fn gap_remaining(ledger: &Ledger, now_ms: i64) -> Option<i64> {
    if ledger.last_attempt_ms == 0 { return None; }
    let elapsed = now_ms.saturating_sub(ledger.last_attempt_ms);
    if elapsed >= MIN_ATTEMPT_GAP_MS { None } else { Some(MIN_ATTEMPT_GAP_MS - elapsed) }
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Rewards {
    DailyLogin,
    NewbieGift,
}

impl Rewards {
    fn selects(&self, item: &Campaign) -> bool {
        match self {
            Rewards::DailyLogin => item.is_daily_login_credit(),
            Rewards::NewbieGift => item.is_newbie_gift(),
        }
    }
}

pub struct Run {
    pub outcome: Outcome,
    pub before: Vec<Campaign>,
    pub after: Vec<Campaign>,
}

pub fn claim_account(now_ms: i64, manual: bool) -> Result<Outcome> {
    claim_rewards(now_ms, manual, Rewards::DailyLogin).map(|run| run.outcome)
}

/// 主执行体：delivery → 过滤 → 本地限流 → 台账先落盘 → 逐条 claim/confirm → 回读确认。
/// 每一步失败都把台账留在「已尝试」状态，绝不假装成功。
pub fn claim_rewards(now_ms: i64, manual: bool, which: Rewards) -> Result<Run> {
    let credential = account::read_credential()?;
    let mut ledger = ledger_of(now_ms)?;
    let items = delivery(&credential)?;
    let picked: Vec<Campaign> = items.into_iter().filter(|item| which.selects(item)).collect();
    if picked.is_empty() {
        return Ok(Run { outcome: Outcome::NotEligible, before: Vec::new(), after: Vec::new() });
    }
    if picked.iter().all(Campaign::is_confirmed) {
        return Ok(Run { outcome: Outcome::Already, before: picked, after: Vec::new() });
    }
    if !manual && (ledger.attempts >= MAX_ATTEMPTS_PER_DAY || gap_remaining(&ledger, now_ms).is_some()) {
        return Ok(Run { outcome: Outcome::Skipped, before: picked, after: Vec::new() });
    }
    if !picked.iter().any(Campaign::has_work) {
        return Ok(Run { outcome: Outcome::NotEligible, before: picked, after: Vec::new() });
    }
    ledger.attempts = ledger.attempts.saturating_add(1).min(MAX_ATTEMPTS_PER_DAY);
    ledger.last_attempt_ms = now_ms;
    ledger.accepted = false;
    save_ledger(&ledger)?;
    for item in &picked {
        let id = item.key();
        if item.is_confirmed() { continue; }
        let mut progress = ledger.campaigns.get(&id).cloned().unwrap_or_default();
        if item.status == "CLAIMED" { progress.claimed = true; }
        if !progress.claimed && item.claimable {
            if progress.idempotent_key.is_empty() {
                progress.idempotent_key = format!("claim_{id}_{now_ms}");
            }
            ledger.campaigns.insert(id.clone(), progress.clone());
            save_ledger(&ledger)?;
            claim(&credential, &item.id, &progress.idempotent_key)?;
            progress.claimed = true;
            ledger.campaigns.insert(id.clone(), progress.clone());
            save_ledger(&ledger)?;
        }
        if progress.claimed {
            ledger.campaigns.insert(id.clone(), progress.clone());
            confirm(&credential, &item.id)?;
        }
    }
    let verified = delivery(&credential)?;
    for item in picked.iter().filter(|item| item.has_work()) {
        let id = item.key();
        let confirmed = verified
            .iter()
            .any(|seen| seen.key() == id && seen.kind == item.kind && seen.is_confirmed());
        if !confirmed {
            return Err(Error::http(
                502,
                "请求已提交，但官方活动列表尚未确认到账；将重试确认，不显示领取成功",
            ));
        }
        let mut progress = ledger.campaigns.get(&id).cloned().unwrap_or_default();
        progress.confirmed = true;
        ledger.campaigns.insert(id, progress);
    }
    ledger.accepted = true;
    save_ledger(&ledger)?;
    Ok(Run { outcome: Outcome::Confirmed, before: picked, after: verified })
}

pub fn retry_at(now_ms: i64) -> Result<Option<i64>> {
    let ledger = ledger_of(now_ms)?;
    if ledger.attempts >= MAX_ATTEMPTS_PER_DAY { return Ok(None); }
    Ok(Some(now_ms.saturating_add(gap_remaining(&ledger, now_ms).unwrap_or(600_000))))
}

pub fn newbie_gift() -> Result<Vec<Campaign>> {
    let credential = account::read_credential()?;
    Ok(delivery(&credential)?.into_iter().filter(Campaign::is_newbie_gift).collect())
}

pub fn preview(now_ms: i64) -> Result<Value> {
    let credential = account::read_credential()?;
    let items = delivery(&credential)?;
    let daily: Vec<&Campaign> = items.iter().filter(|item| item.is_daily_login_credit()).collect();
    let ledger = ledger_of(now_ms)?;
    Ok(json!({
        "day": ledger.day,
        "attempts": ledger.attempts,
        "attemptsLeft": (MAX_ATTEMPTS_PER_DAY - ledger.attempts).max(0),
        "nextAttemptInMs": gap_remaining(&ledger, now_ms).unwrap_or(0),
        "acceptedToday": ledger.accepted,
        "campaigns": daily
            .iter()
            .map(|item| json!({
                "id": item.key(),
                "status": item.status,
                "claimable": item.claimable,
                "benefitAmount": item.benefit_amount,
                "benefitUnit": item.benefit_unit,
                "confirmed": item.is_confirmed(),
                "localClaimed": ledger.campaigns.get(&item.key()).map(|p| p.claimed).unwrap_or(false),
            }))
            .collect::<Vec<_>>(),
        "eligible": daily.iter().any(|item| item.has_work()),
        "note": "领取到账的是套餐赠送积分，不增加福利模型 token 池",
    }))
}
