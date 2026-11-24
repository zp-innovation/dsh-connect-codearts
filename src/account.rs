//! CodeArts 凭证：一次登录换来的**临时** AK/SK/STS + 域号，外加续期所需的
//! 长期那一半（refresh token、PKCE verifier、DPoP 私钥）。
//!
//! ── 两半的分工（这是本模块存在的理由）────────────────────
//! 上游登录（sts.cn-north-4.myhuaweicloud.com/v1/oauth2/tokens）返回三段
//! 短期材料 —— access_key_id / secret_access_key / security_token，
//! 有效期由 credentials.expiration 给出（实测约 24 小时）。这三段用过就
//! 必须续，而续期不能只靠 refresh token：同一个令牌请求还要出示
//! 当初那次登录所用的 PKCE verifier 与 DPoP 私钥（官方扩展把它们一起落盘
//! 就是因为这个）。所以凭据是一整块、不能只存 AK/SK/STS；少存一半，到期后
//! 就再也续不回来。wasm 移植：续期本体由宿主 credential.codearts-refresh
//! 执行（needs_refresh 只做「该不该续」的判断，供 token.ensure/forward 使用）。
//!
//! ── 字段名为什么是 snake_case ──────────────────────────────
//! 与上游 JSON 对齐（credentials.access_key_id、expiration），也与参考
//! 实现 cpa-codearts-plugin 的 credential 结构逐字一致。驼峰别名不认：
//! 只有驼峰名时明确报错而不是收下一份空凭据。

use agent2api_wasm_sdk::{self as sdk, host};
use serde_json::{json, Value};

/// 上游契约里 access 材料的最小有效期；低于它就不该再发请求（提前续期见
/// refresh 逻辑的 15 分钟提前量）。这条只是兜底，真正的判据是 expires_at。
pub const MAX_TOKEN_LENGTH: usize = 8192;

/// PKCE 的两半：verifier 是秘密（只在后端），challenge 是它的一次性公开形式。
#[derive(Clone, Debug, Default, PartialEq)]
pub struct PkcePair {
    pub code_verifier: String,
    pub code_challenge: String,
    pub code_challenge_method: String,
}

/// DPoP 密钥对。私钥用来签每一次令牌请求的 proof，公钥嵌在 proof 的 JWS 头里
/// 让上游验证签名；两者都由私钥推出，都存是为了迁移时原样搬运。
#[derive(Clone, Debug, Default, PartialEq)]
pub struct DpopKeyPair {
    pub private_key_jwk: Value,
    pub public_key_jwk: Value,
}

/// 长期那一半：续期要用、短期材料可以整块替换的东西。
#[derive(Clone, Debug, Default, PartialEq)]
pub struct OAuthContext {
    pub pkce_pair: PkcePair,
    pub dpop_key_pair: DpopKeyPair,
}

/// 一份 CodeArts 凭据（wasm 版直接持有 Value 形态的 JWK，避免重复定义 JWK 字段）。
#[derive(Clone, Debug, Default)]
pub struct Credential {
    pub access_key_id: String,
    pub secret_access_key: String,
    pub security_token: String,
    /// 上游给的到期时刻（RFC3339，如 2026-09-27T16:17:00.327Z）
    pub expires_at: String,
    pub domain_id: String,
    pub user_id: String,
    pub user_name: String,
    pub login_type: String,
    pub refresh_token: String,
    pub oauth_context: Option<OAuthContext>,
}

/// 宿主时钟（毫秒）；宿主 clock.now 不可用时退回按调用进度的粗估（不会用到：
/// 能进 wasm 说明宿主活着）。
pub(crate) fn now_ms() -> i64 {
    match host("clock.now", json!({})) {
        Ok(value) => value.as_i64().unwrap_or(0),
        Err(_) => 0,
    }
}

fn text_of(value: &Value, keys: &[&str]) -> String {
    keys.iter()
        .find_map(|key| value.get(*key).and_then(Value::as_str))
        .map(str::trim)
        .unwrap_or_default()
        .to_string()
}

fn first_non_empty(values: &[String]) -> String {
    values
        .iter()
        .map(|value| value.trim())
        .find(|value| !value.is_empty())
        .unwrap_or_default()
        .to_string()
}

impl Credential {
    /// 能拿它去签上游请求吗（签名的两个必要材料）。
    pub fn valid(&self) -> bool {
        !self.access_key_id.is_empty() && !self.secret_access_key.is_empty()
    }

    /// 能拿它去续期吗 —— 续期要 refresh token 和当初那次登录的上下文。
    pub fn can_refresh(&self) -> bool {
        self.refresh_token.trim() != ""
            && self
                .oauth_context
                .as_ref()
                .is_some_and(|context| !context.pkce_pair.code_verifier.trim().is_empty())
    }

    /// 账号身份（用于同账号判定与单飞 key，不要拿去展示）。
    /// 与宿主 codearts_session 的 identity 口径对齐（domain:user，不是 \0）。
    pub fn identity(&self) -> String {
        let domain = self.domain_id.trim();
        let user = self.user_id.trim();
        if !domain.is_empty() || !user.is_empty() {
            return format!("{domain}:{user}");
        }
        if !self.user_name.trim().is_empty() {
            return self.user_name.trim().to_string();
        }
        self.access_key_id.trim().to_string()
    }

    /// 是否同一个账号（三项按优先级回退，与参考实现同口径）。
    #[allow(dead_code)] // native 口径保留（wasm 路径暂无快照比对场景）
    pub fn same_account(&self, other: &Credential) -> bool {
        let both = |left: &str, right: &str| !left.trim().is_empty() && !right.trim().is_empty();
        if both(&self.domain_id, &other.domain_id) && both(&self.user_id, &other.user_id) {
            return self.domain_id.trim() == other.domain_id.trim()
                && self.user_id.trim() == other.user_id.trim();
        }
        if both(&self.user_name, &other.user_name) {
            return self.user_name.trim() == other.user_name.trim();
        }
        both(&self.access_key_id, &other.access_key_id)
            && self.access_key_id.trim() == other.access_key_id.trim()
    }

    /// 短期材料是否变化（决定要不要落盘）。
    #[allow(dead_code)] // native 口径保留
    pub fn material_changed(&self, other: &Credential) -> bool {
        self.access_key_id != other.access_key_id
            || self.secret_access_key != other.secret_access_key
            || self.security_token != other.security_token
            || self.refresh_token != other.refresh_token
            || self.expires_at != other.expires_at
    }

    /// 到期时刻（毫秒 epoch）。只有能解析出 RFC3339 才有值 ——
    /// 解析不出来不能当成「还新鲜」：那会让一个坏时间戳永久躲在缓存里。
    pub fn expires_at_ms(&self) -> Option<i64> {
        let text = self.expires_at.trim();
        if text.is_empty() {
            return None;
        }
        chrono::DateTime::parse_from_rfc3339(text)
            .ok()
            .map(|time| time.timestamp_millis())
    }

    /// 是否需要续期（lead_ms 是提前量；lead_ms = 0 即「已经过期了吗」）。
    ///
    /// 三条与参考实现一致的行为：没有 security token 的凭据不刷（它本来就不完整）；
    /// 没有到期时间的不刷（无从判断，交给登录补全）；解析不出来的当作要刷
    /// （坏时间戳绝不能被当成新鲜）。
    pub fn needs_refresh(&self, lead_ms: i64, at_ms: i64) -> bool {
        if self.security_token.trim().is_empty() || !self.valid() {
            return false;
        }
        if self.expires_at.trim().is_empty() {
            return false;
        }
        match self.expires_at_ms() {
            Some(expiry) => expiry <= at_ms + lead_ms,
            None => true,
        }
    }

    /// 迁移/导入时用：上游 JSON 里字段名可能落在嵌套或平铺两种位置。
    ///
    /// 参考实现把凭据存在 codearts_provider_credential 这个键下（CPA 的 auth
    /// 文件就是这么写的），但手工粘贴时人是平铺给的，所以两种都认。
    pub fn from_payload(payload: &Value) -> Result<Self, String> {
        // 动态登录方式的手填文本框把整段凭据放在 codeartsCredentialText 里。
        // 它可能是 CPA auth 文件的 JSON，也可能是手写 AK/SK —— 先尽量按 JSON
        // 解释，失败再按分段文本解析，避免把整个文本框当成一个超长 token。
        let mut detached: Option<Value> = None;
        if payload.get("access_key_id").is_none()
            && payload.get("codearts_provider_credential").is_none()
            && payload.get("credential").is_none()
        {
            if let Some(text) = payload.get("codeartsCredentialText").and_then(Value::as_str) {
                detached = Some(parse_manual_credential_text(text));
            }
        }
        let base = detached.as_ref().unwrap_or(payload);
        let body = base
            .get("codearts_provider_credential")
            .or_else(|| base.get("credential"))
            .unwrap_or(base);
        let mut credential = Credential {
            access_key_id: text_of(body, &["access_key_id"]),
            secret_access_key: text_of(body, &["secret_access_key"]),
            security_token: text_of(body, &["security_token"]),
            expires_at: text_of(body, &["expires_at"]),
            domain_id: text_of(body, &["domain_id"]),
            user_id: text_of(body, &["user_id"]),
            user_name: text_of(body, &["user_name"]),
            login_type: text_of(body, &["login_type"]),
            refresh_token: text_of(body, &["refresh_token"]),
            oauth_context: parse_oauth_context(body.get("oauth_context")),
        };
        // 到期时间可能写在 expiration（上游 OAuth 响应里的原生键名）
        if credential.expires_at.trim().is_empty() {
            credential.expires_at = text_of(body, &["expiration", "expires_at", "expiresAt"]);
        }
        credential.domain_id = first_non_empty(&[
            credential.domain_id.clone(),
            text_of(body, &["domain_id", "account_id"]),
        ]);
        credential.user_id = first_non_empty(&[
            credential.user_id.clone(),
            text_of(body, &["user_id", "principal_id"]),
        ]);
        credential.user_name = first_non_empty(&[
            credential.user_name.clone(),
            text_of(body, &["user_name", "principal_urn"]),
        ]);
        credential.login_type = first_non_empty(&[
            credential.login_type.clone(),
            text_of(body, &["login_type"]),
            "WEB".to_string(),
        ]);
        if !credential.valid() {
            return Err("CodeArts 凭据缺少 access_key_id 或 secret_access_key".to_string());
        }
        if credential.access_key_id.len() > MAX_TOKEN_LENGTH
            || credential.secret_access_key.len() > MAX_TOKEN_LENGTH
            || credential.security_token.len() > MAX_TOKEN_LENGTH
        {
            return Err("CodeArts 凭据过长".to_string());
        }
        Ok(credential)
    }

    /// 落库形状：除本家的专有字段外，同时写通用键名（accessToken /
    /// refreshToken / expiresAt / userId）。
    ///
    /// 这不是冗余：账号存储的投影（StoredAccount::has_token → access_token()、
    /// user_id()、token_expires_at()）读的是这些通用键，账号列表里「这个账号
    /// 能不能用/什么时候过期」的判定都走它们；不写就会让 codearts 账号被当成
    /// 「没有 token」而永远选不中。Qoder 也是同一套共享键名。
    pub fn to_record_value(&self) -> Value {
        let mut record = serde_json::Map::new();
        record.insert("access_key_id".into(), json!(self.access_key_id));
        record.insert("secret_access_key".into(), json!(self.secret_access_key));
        record.insert("security_token".into(), json!(self.security_token));
        record.insert("expires_at".into(), json!(self.expires_at));
        record.insert("domain_id".into(), json!(self.domain_id));
        record.insert("user_id".into(), json!(self.user_id));
        record.insert("user_name".into(), json!(self.user_name));
        record.insert("login_type".into(), json!(self.login_type));
        record.insert("refresh_token".into(), json!(self.refresh_token));
        if let Some(context) = &self.oauth_context {
            record.insert("oauth_context".into(), oauth_context_value(context));
        }
        record.insert("accessToken".to_string(), Value::String(self.access_key_id.clone()));
        record.insert("refreshToken".to_string(), Value::String(self.refresh_token.clone()));
        record.insert("userId".to_string(), Value::String(self.user_id.clone()));
        record.insert(
            "expiresAt".to_string(),
            self.expires_at_ms().map(Value::from).unwrap_or(Value::Null),
        );
        Value::Object(record)
    }
}

fn parse_oauth_context(value: Option<&Value>) -> Option<OAuthContext> {
    let value = value?;
    let pkce = value.get("pkce_pair");
    let dpop = value.get("dpop_key_pair");
    let pkce_pair = PkcePair {
        code_verifier: pkce.and_then(|v| v.get("code_verifier")).and_then(Value::as_str).unwrap_or_default().to_string(),
        code_challenge: pkce.and_then(|v| v.get("code_challenge")).and_then(Value::as_str).unwrap_or_default().to_string(),
        code_challenge_method: pkce.and_then(|v| v.get("code_challenge_method")).and_then(Value::as_str).unwrap_or_default().to_string(),
    };
    let dpop_key_pair = DpopKeyPair {
        private_key_jwk: dpop.and_then(|v| v.get("private_key_jwk")).cloned().unwrap_or(Value::Null),
        public_key_jwk: dpop.and_then(|v| v.get("public_key_jwk")).cloned().unwrap_or(Value::Null),
    };
    Some(OAuthContext { pkce_pair, dpop_key_pair })
}

fn oauth_context_value(context: &OAuthContext) -> Value {
    json!({
        "pkce_pair": {
            "code_verifier": context.pkce_pair.code_verifier,
            "code_challenge": context.pkce_pair.code_challenge,
            "code_challenge_method": context.pkce_pair.code_challenge_method,
        },
        "dpop_key_pair": {
            "private_key_jwk": context.dpop_key_pair.private_key_jwk,
            "public_key_jwk": context.dpop_key_pair.public_key_jwk,
        },
    })
}

/// 提前续期窗口（15 分钟，与 native REFRESH_LEAD_MS 一致）。
pub const REFRESH_LEAD_MS: i64 = 15 * 60 * 1000;

/// 会话入口用的凭据读取：校验账号归属与停用状态，再解析凭据。
pub fn read_credential() -> Result<Credential, agent2api_wasm_sdk::Error> {
    let record = sdk::account()?;
    if record.get("provider").and_then(agent2api_wasm_sdk::Value::as_str).is_some_and(|p| p != crate::endpoints::PROVIDER)
        || sdk::account_disabled(&record) {
        return Err(agent2api_wasm_sdk::Error::coded("CodeArts 当前账号已停用或不属于本插件", "forbidden"));
    }
    let secret = record.get("secret").cloned().unwrap_or(agent2api_wasm_sdk::Value::Null);
    Credential::from_payload(&secret).map_err(agent2api_wasm_sdk::Error::new)
}


/// 面板投影（账号列表那一行）。字段与 native accounts.rs::account_view 同名：
/// 没有的值一律 Null（不虚构），needsRelogin 读 secret 里的登记键。
pub fn view(secret: &Value) -> Result<Value, agent2api_wasm_sdk::Error> {
    let credential = Credential::from_payload(secret).ok();
    let available = credential.as_ref().is_some_and(|value| value.valid() && !value.security_token.trim().is_empty());
    let can_refresh = credential.as_ref().is_some_and(Credential::can_refresh);
    let pick = |keys: &[&str]| {
        keys.iter()
            .find_map(|key| secret.get(*key).and_then(Value::as_str).map(str::trim).filter(|text| !text.is_empty()))
            .unwrap_or("")
            .to_string()
    };
    let tail = token_tail(&pick(&["access_key_id", "accessToken"]));
    let expires_at = credential.as_ref().and_then(Credential::expires_at_ms);
    let refresh_exp = credential
        .as_ref()
        .map(|value| crate::util::jwt_expiry_ms(&value.refresh_token))
        .unwrap_or(None);
    let relogin = secret.get("needsRelogin").and_then(Value::as_bool).unwrap_or(false);
    let mut public = json!({
        "name": default_name(secret),
        "uid": pick(&["user_id", "userId"]),
        "userName": pick(&["user_name"]),
        "domainId": pick(&["domain_id"]),
        "loginType": pick(&["login_type"]),
        "tokenTail": tail,
        "expiresAt": expires_at.map(Value::from).unwrap_or(Value::Null),
        "accessTokenExpiresAt": expires_at.map(Value::from).unwrap_or(Value::Null),
        "refreshTokenExpiresAt": refresh_exp.map(Value::from).unwrap_or(Value::Null),
        "hasAccessToken": available,
        "hasRefreshToken": can_refresh,
        "needsRelogin": relogin,
        "needsReloginReason": if relogin {
            secret.get("needsReloginReason").cloned().unwrap_or(Value::Null)
        } else {
            Value::Null
        },
        "available": available,
        "edition": Value::Null,
        "editionLabel": Value::Null,
    });
    public["userId"] = json!(pick(&["user_id", "userId"]));
    Ok(public)
}

/// 账号身份：domain+user 优先，回退 AK 尾号。与宿主并发槽 identity 口径一致
/// （domain:user），宿主取不到时退 'account:{id}'，这里只给面板与 identity 用。
pub fn identity_of(credential: &Credential) -> String {
    let domain = credential.domain_id.trim();
    let user = credential.user_id.trim();
    if !domain.is_empty() || !user.is_empty() {
        return format!("codearts-{domain}-{user}");
    }
    let tail = token_tail(&credential.access_key_id);
    if tail.is_empty() { String::new() } else { format!("codearts-ak-{tail}") }
}

fn token_tail(token: &str) -> String {
    let token = token.trim();
    if token.chars().count() <= 8 {
        return token.to_string();
    }
    token.chars().skip(token.chars().count() - 4).collect()
}

fn default_name(secret: &Value) -> String {
    let pick = |keys: &[&str]| {
        keys.iter()
            .find_map(|key| secret.get(*key).and_then(Value::as_str).map(str::trim).filter(|text| !text.is_empty()))
            .unwrap_or("")
            .to_string()
    };
    let user_name = pick(&["user_name"]);
    if !user_name.is_empty() {
        return crate::util::truncate(&user_name, 100);
    }
    let ak = pick(&["access_key_id", "accessToken"]);
    format!("CodeArts {}", crate::util::truncate(&ak, 8))
}

/// 把手动文本框里的凭据解析为 JSON 对象：优先整份 JSON；否则按行/分隔符
/// 取出 key=value 或 key: value，剩下的第一段非标签文本当作 access_key_id，
/// 第二段当作 secret_access_key。保留原样值，不擅自 base64 解码。
fn parse_manual_credential_text(text: &str) -> Value {
    let trimmed = text.trim();
    if trimmed.starts_with('{') {
        if let Ok(value) = serde_json::from_str::<Value>(trimmed) {
            return value;
        }
    }
    let mut value = serde_json::Map::new();
    let mut positional: Vec<String> = Vec::new();
    if !trimmed.contains(':') && !trimmed.contains('=') {
        positional.extend(
            trimmed
                .split(|c: char| c.is_whitespace() || c == ',')
                .map(str::trim)
                .filter(|text| !text.is_empty())
                .map(str::to_string),
        );
        if positional.len() >= 2 {
            value.insert("access_key_id".into(), Value::String(positional[0].clone()));
            value.insert("secret_access_key".into(), Value::String(positional[1].clone()));
            return Value::Object(value);
        }
        positional.clear();
    }
    let keys = [
        ("access_key_id", vec!["access_key_id", "accesskeyid", "ak", "access key id", "access"]),
        ("secret_access_key", vec!["secret_access_key", "secretaccesskey", "sk", "secret key", "secret"]),
        ("security_token", vec!["security_token", "securitytoken", "sts", "token"]),
        ("refresh_token", vec!["refresh_token", "refreshtoken"]),
        ("expires_at", vec!["expires_at", "expiration", "expiresat"]),
        ("domain_id", vec!["domain_id", "domainid", "domain"]),
        ("user_id", vec!["user_id", "userid"]),
        ("user_name", vec!["user_name", "username"]),
    ];
    for line in trimmed.lines().map(str::trim).filter(|line| !line.is_empty()) {
        let mut parts = line.splitn(2, |c: char| c == '=' || c == ':');
        let left = parts.next().unwrap_or("").trim();
        let right = parts.next().map(str::trim).filter(|text| !text.is_empty());
        let matched = keys.iter().find(|(_, aliases)| aliases.iter().any(|alias| alias.eq_ignore_ascii_case(left)));
        if let (Some((key, _)), Some(right)) = (matched, right) {
            value.insert(key.to_string(), Value::String(right.to_string()));
        } else if left.starts_with('{') {
            if let Ok(parsed) = serde_json::from_str::<Value>(left) {
                if let Some(object) = parsed.as_object() {
                    for (key, item) in object { value.insert(key.clone(), item.clone()); }
                }
                continue;
            }
            positional.push(line.to_string());
        } else {
            positional.push(line.to_string());
        }
    }
    if !value.contains_key("access_key_id") && !positional.is_empty() {
        value.insert("access_key_id".into(), Value::String(positional[0].clone()));
    }
    if !value.contains_key("secret_access_key") && positional.len() > 1 {
        value.insert("secret_access_key".into(), Value::String(positional[1].clone()));
    }
    Value::Object(value)
}
