# internals —— 会静默出错的约束（codearts-custom）

> 人类入口见 README.md；AGENTS.md 是不变量清单。这里放机制细节与"为什么"。
> 宿主探测源码基准：probes/agent2api-build-egress-namefix-20261121/desktop-tauri/src-tauri/server/src（下称 `server/src`）。

## 1. 能力闭包（manifest.rs 规则，wasm.json 必须满足）

| 能力 | 依赖闭包 | provider 限定 |
| --- | --- | --- |
| `http.codearts-session.v1` | `http.v1` + `http.timeout.v1` + `accounts.cas.v1` + `chat.stream.v1` | `providers[0].id == "codearts"`（manifest.rs:137） |
| `login.codearts.v1` | `login.forms.v1` + `sessions.v1` | 同上（manifest.rs:193） |
| `credential.codearts-refresh.v1` | `accounts.cas.v1` + `accounts.identity.v1` | 同上 |

三个能力都必须声明；官方 wasm beta.5 恰好只漏了第三个（本次从部署机 `wasm.json` 原文实锤），
这正是「凭证续期失败：CodeArts原换证调用或运行来源已失效」的根因（server/src ... call.rs:85 的
`options.allows` 能力门把 capture 拦下；5 个槽 revision 全 = 1，0 次换证成功）。

## 2. 主机与签名契约

| 主机 | 用途 | 签名 Host |
| --- | --- | --- |
| `https://snap-access.cn-north-4.myhuaweicloud.com`（models.rs:348 `DEFAULT_BASE_URL`） | 对话 completions、statistics/plugin、/v1/ops/* 福利、agent-center、builtin 模型 | **不带**（区域 API） |
| `https://opengw.developer.huaweicloud.com`（models.rs:349 `DEFAULT_BENEFIT_GATEWAY_URL`） | 福利网关配置与福利模型清单（/api/v1/gateway/config 等） | **带**（跨主机契约，session.rs 注释：心跳带 Host、区域 API 不带——不要"统一"掉） |
| `https://codearts.huaweicloud.com`（oauth.rs:51 `WEB_LOGIN_BASE`） | 仅网页登录；wasm 不直连（login.codearts.v1 宿主代管） | — |

signer（上游 signer.rs，611 行含金向量）要点：
- 算法 `SDK-HMAC-SHA256`；CanonicalURI **强制尾斜杠**；
- unreserved 集 = JS `encodeURIComponent`（**含 `!'()`**）——与 RFC3986 不同，不要"修正"；
- SignedHeaders = **全部发出头**；Authorization 头自身不参与；
- 签名四件套头：`Accept` / `X-Language` / `plugin-name` / `plugin-version`，另有 `x-sdk-date`；
- 以 `signer_vectors.json` 金向量逐字对拍（上游仓库 crates/providers/src/providers/codearts/）。
- HMAC-SHA256 在 wasm 内手写（sha2 组合，不新增 hmac 依赖）；金向量测试随移植一起落。

## 3. 会话心跳（宿主代管）

- 插件对话前调 `codearts.session.open`，拿到 32 位十六进制 session id；对话请求带
  `User-Session-Id` 头 = 该 id。宿主 http.open 特例（services.rs:433-440）：URL 以
  `https://snap-access.cn-north-4.myhuaweicloud.com/api/v2/chat/completions` 开头时强制校验
  「会话已开 + 头匹配」，否则报「对话缺少本次 CodeArts 心跳会话」。
- 宿主每 30s 续 busy、结束时 idle（codearts_session.rs）；每 identity（`domain_id:user_id`）
  3 路并发，满员回 **429 codearts_concurrency_limited**「CodeArts 当前账号已有三路对话」——
  上游规则是本地满员 409、上游占槽 400（TM.00001041），分类时不要混。
- **绝不自造/复用 session id**：给别人会话发 idle 等于踢掉别人的对话（session.rs 规则 3）。

## 4. 换证（宿主槽式，wasm 只做触发与比对）

- 调用链：rpc.rs:1129 `ensure_access_token` → readiness（rpc_refresh.rs:12-28）→
  `refresh_access_token` → `call_wasm_codearts_refresh`。插件侧 `token.refresh` /
  `token.ensure` 调宿主 `credential.codearts.refresh` 固定入口（services.rs:94-102：仅在
  rpc refresh_access_token 设置 `self.codearts_refresh` 后可调；空 params）。
- 宿主槽协议（protocol.rs wasm/codearts_refresh）要求 secret 平铺
  access/secret/security/refresh/expiration/domain/user + `oauth_context{client_id, pkce_pair, dpop_key_pair}`
  **全必填**——部署账号实测材料完整。DPoP/PKCE 都在宿主，wasm **不**自做（无 p256 依赖）。
- 槽三元组比对（codearts_slot.rs:112-156 `read_ready`）：epoch/born/revision 任一失配 →
  ReceiptChanged → 409 unconfirmed。**born 由账号 version.born 驱动**；任何 Replace 型账号写
  （ordinary.rs:192-201 `Replace|Imported → born=random_id`）都会重掷 born——这就是导入脚本
  打死 #1/#2 的机理。部署前置：停掉 80 分钟节奏的自动导入脚本（或改 update_in_place）。
- 换证前后必须 CAS 比对（`account::same`），变了回 409 拒用旧凭据（autoclaw-custom 同款纪律）。

## 5. 积分倒计时（本包核心增量）

- 数据源：`GET /snap-manager/v1/statistics/plugin`（balance.rs `STATISTICS_PATH`）。
  解析纪律：`show:false` 丢弃；`value:-1` 是哨兵不进百分比；`value:0` 是真信息。
- 标签表（quota_meter_label）：usageDataCodeCompletions=代码补全额度 / usageDataChatMessages=对话消息额度 /
  usageTokenChatMessages=对话 token 额度 / usageTotalPackageCredit=套餐积分 / usageBasicPackageCredit=基础包积分 /
  usageOnDemandPackageCredit=按需付费积分 / usageBonusPackageCredit=赠送积分。
- **credits[] 设计（DECISION-1）**：statistics 没有逐笔积分到期批次；唯一的绝对时刻是订阅
  `end_date`（周期结束 = 套餐积分重置/失效时刻，试用与付费都成立）。每张非零积分表一行：
  `{name: 标签, total, used, remain: credit_remaining, expireAt: end_date 毫秒, unit: "积分"}`。
  `usageTotalPackageCredit` 汇总行与分项之和差 ≤ `EPSILON.max(left*1e-6)` 时**去重**（不重复计时）；
  不命中宁可全加（宁多勿漏，与 usage_document available 口径一致）。
- UI 链：宿主 `supports_credit_expiry` 读插件 metadata `account_features.credit_expiry`
  （account_order.rs:59）；排序规则「到期 近-远」由 `credits[].expireAt` 去重升序驱动；
  UI 徽标 7 天窗口 `now < expireAt <= now + 7d`（islands/ui.js uC/dC/vW）。行上带
  `unit: "积分"` 以进入金额聚合（否则徽标退化为「N 份」）。
- `expires_at`（token，~24h）**不是**积分，不进 credits；走 account_features.expiry。

## 6. 模型目录（三源合并）

- agent（`/v1/agent-center/agents/useragents` + detail `gpts.models`）→ builtin
  （`/v1/model/builtin`，**必须** `Agent-Type: PromptCenter`）→ benefit（`{benefit_gateway_url}/api/v1/gateway/config`，
  先 `{base}/v1/benefit-gateway-config` 总开关）。按 id **先到先得**。
- 模型 id **大小写敏感**（GLM-5.2 ≠ glm-5.2）：resolve 大小写无关查找、返回上游真名转发。
- trial 账号 agent detail 会 200 但无 `gpts.models`——**绝不硬编码兜底**（会广告幽灵模型）。
- 福利源模型转发必须带 `maas_type: benefit` 头，别的源带了反而被判"没领福利"。
- 倍率取 `credit[].ratio_display`（如 0.7x）原样透传，不换算 `ratio`（量纲不同）。
- 目录缓存走账号台账（catalog.accounts.v1 / ledger）；上游 5 分钟 / 有告警 30 秒。

## 7. 福利与新手礼

- `GET /v1/ops/delivery?channel=IDE` → `POST /v1/ops/claim` → `POST /v1/ops/confirm`（同一 base）。
- 自动领 `USER_LOGIN` + `CREDIT`；新手礼 `NEW_USER_REGISTER`；STUDENT_CERTIFIED/INVITE_USER **不做**（给按钮=给必然失败/替人决定）。
- 硬约束：幂等键**先落盘**（ledger key `codeartsWelfare`，LEDGER_VERSION=2）→ claim → confirm →
  回读 delivery 二次确认；MAX_ATTEMPTS_PER_DAY=6，MIN_ATTEMPT_GAP=10min，日界 +8h。
- 领到的是套餐赠送积分（usageBonusPackageCredit），不加福利 token 池。

## 8. 部署 owner 规则

- `ownership.rs` 按 registry 顺序写 `owners[provider]`，**后者覆盖**。本包条目必须放在
  registry **末尾**（或移除官方 `agent2api-wasm-codearts` 条目，autoclaw-custom 先例）。
- native `agent2api-providers`（第一包）也声明 codearts——无所谓，它排最前。
- 改 registry 前备份；重启容器后验证 healthy + `curl -I 127.0.0.1:3065` = 302 +
  日志「插件包「agent2api-wasm-codearts-custom」v0.1.0-beta.1 已加载」。

## 9. AGPL

上游 crates/providers 是 AGPL-3.0-only；本包同许可，`licenses/SOURCES.json` 保留来源声明，
不得删除。图标取自官方包 assets（品牌素材，商标归华为，仅用于标识对应服务）。
