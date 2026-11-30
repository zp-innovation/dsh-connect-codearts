# CodeArts 自研插件深度分析与设计文档
## agent2api-wasm-codearts-custom · v0.1.0-beta.1 · 2026-11-22

> 结论先行：官方 wasm 包有两个结构性缺陷——**换证能力门缺失**（5 个换证槽 0 次成功，账号刷新必失败）
> 与**无积分到期显示**；自研包按 autoclaw-custom 先例重建执行体，provider 保持 `codearts`，
> 补齐第三个 codearts 专属能力门 + WorkBuddy 式 `credits[].expireAt` 倒计时。
> 部署前置条件只有一条硬性的：**停掉 80 分钟节奏的外部自动导入脚本**（数据层 born 失配，插件救不了）。

---

## 0. 事实基线（全部来自本会话取证）

| 事实 | 证据 |
| --- | --- |
| 三账号事件：#1(18122032590) 正常，#2(18998405512) 报「CodeArts 上次续期或登记来源未确认…」，#3(18928906066) 报「凭证续期失败：CodeArts原换证调用或运行来源生产…」 | m00003 用户报告 + 远程探测 |
| 两错误 = 两层：readiness 槽三元组失配（epoch/born/revision）vs Call::capture 能力门拦截 | rpc_refresh.rs:12-28；codearts_slot.rs:112-156；call.rs:85 |
| 导入脚本 80 分钟节奏「📥 账号导入完成: 共 1 条，新增 0 个，更新 1 个」= Replace 型写 → born 重掷 | ordinary.rs:192-201 `Replace|Imported → born=random_id`；#1/#2 updatedAt=导入时间为铁证 |
| 官方 wasm beta.5 的 wasm.json requires **无 credential.codearts-refresh.v1**（18 项能力，缺换证门） | 部署机 `/data/projects/agent2api/data/plugins/agent2api-wasm-codearts/0.1.0-beta.5/wasm.json` 原文（本次会话取证） |
| 生产 5 个换证槽 revision 全 = 1，0 次成功换证 | codearts_refresh_slots 表全量取证 |
| 官方 wasm licenses 含 p256-MIT.txt → wasm 内嵌 DPoP 能力，但宿主槽链路没接（能力门缺失） | 部署机 licenses/ 目录 |
| UI 徽标/排序由 `credits[].expireAt` 驱动，7 天窗口 `now < expireAt <= now + 7d` | islands/ui.js uC/dC/vW；account_order.rs:59 supports_credit_expiry |
| CodeArts statistics 无逐笔积分到期；唯一绝对时刻 = 订阅 end_date（截图：试用版 直至 2026-12-14） | balance.rs parse_statistics；m00002 截图 |
| 上游 native 源码完整可移植（22 文件 ~10.6K LOC，AGPL-3.0-only 开源） | D:\Development\Agent2Providers beta 分支 |

## 1. 背景：官方 wasm 包救不了刷新

### 1.1 三账号事件的完整机理（回顾）

刷新失败是**两层独立故障**叠加，症状相似、根因不同：

**层 1（数据层）：导入脚本打死换证槽。**
账号每次被外部脚本 Replace 型导入（ordinary.rs:192-201：`Replace|Imported → born=random_id`），
`version.born` 重掷 → `codearts_refresh_slots` 槽记录的 born 与账号当前 born 失配 →
`read_ready`（codearts_slot.rs:112-156）返回 ReceiptChanged → 409「上次续期或登记来源未确认…」。
#1/#2 的 updatedAt 恰等于脚本导入时间（铁证）；#1 显示的「43 分钟后」token 是**导入时给的**，
不是网关自己换的。

**层 2（能力层）：官方包从未具备换证能力。**
宿主槽式换证最终要调进插件（`call_wasm_codearts_refresh`，rpc.rs:1129 链路终点），
call.rs:85 按 manifest `options.allows` 校验 `credential.codearts-refresh.v1`。
官方 beta.5 的 wasm.json（本次从部署机取证原文，18 项 requires）**没有这一项** → capture 必败 →
「CodeArts原换证调用或运行来源已失效」。铁证：部署 5 个换证槽 revision 全 = 1。

#3 是两层叠加：网页登录加回后 capture 三次失败（层 2），01:56:15 签到同秒的 Replace 型写又重掷了 born（层 1）。

### 1.2 官方包能力面（部署机取证原文）

```json
// /data/projects/agent2api/data/plugins/agent2api-wasm-codearts/0.1.0-beta.5/wasm.json（requires 摘录）
["http.v1","resources.v1","http.timeout.v1","accounts.cas.v1","accounts.identity.v1","clock.v1",
 "random.v1","locks.v1","state.v1","catalog.v1","catalog.accounts.v1","login.forms.v1","errors.v1",
 "chat.stream.v1","request.context.v1","sessions.v1","http.codearts-session.v1","login.codearts.v1"]
```

- `http.codearts-session.v1`（对话心跳）、`login.codearts.v1`（网页登录）都在 —— 对话与登录一直是好的。
- 唯独缺 `credential.codearts-refresh.v1` —— **恰是根因报告建议的「配套升级」**。
- licenses 里有 p256-MIT.txt：官方 wasm 内嵌了 DPoP 签名能力（自换证材料齐备），但宿主槽链路
  从未接上（能力门缺失）。自研包不重复造这条链，直接声明能力走宿主。

## 2. 目标与非目标

**目标**
1. 修复换证：声明 `credential.codearts-refresh.v1`，走宿主槽式换证（DPoP/PKCE 都在宿主，wasm 不自做）。
2. WorkBuddy 式积分倒计时：`credits[].expireAt`（毫秒绝对时刻）→ 组行「N 到期 近-远」徽标 + 账号行倒计时，显示形式与 WorkBuddy 一致。
3. 保持官方全部既有能力：对话（3 路并发心跳）、网页登录、三源模型目录、余额、每日福利、新手礼。
4. 与 autoclaw-custom 同构的工程纪律：独立文件夹、无签名、registry 末尾 owner、自检脚本、checksum 对齐。

**非目标**
- 不修网关侧代码（`ordinary.rs` 的 Replace 语义、签到路径 update_in_place 建议已交根因报告）。
- 不做 wasm 内 DPoP/PKCE 自换证（需要 vendor p256 依赖树，宿主链路已可用且被生产验证过协议）。
- 不做 STUDENT_CERTIFIED / INVITE_USER 福利（上游有意不做，见 onboarding.rs 注释）。

## 3. 总体架构（与 autoclaw-custom 同构）

```
plugins/agent2api-plugin-codearts/
├─ pack.json            agent2api-wasm-codearts-custom · CodeArts · zp· 0.1.0-beta.1 · AGPL-3.0-only
├─ wasm.json            19 项 requires（官方 18 + credential.codearts-refresh.v1）
├─ registry-entry.json
├─ Cargo.toml           cdylib；deps: sdk(path) + serde_json + base64 + sha2 + chrono（无 md-5，无 p256）
├─ Cargo.lock           自 autoclaw-custom 派生（根包改名 + 去 md-5）
├─ build.mjs / zip.mjs  通用构建（manifest 驱动，无签名强制）
├─ scripts/check.mjs    自检：清单 + 能力闭包 + origins + checksum 对齐
├─ sdk/                 vendored agent2api-wasm-sdk（通用，无 autoclaw 引用）
├─ assets/              codearts.png / logo.png（官方包 assets，品牌素材）
├─ licenses/            AGPL-3.0.txt + SOURCES.json（来源声明，不得删）
├─ docs/internals.md    会静默出错的约束（能力闭包/签名契约/credits 设计/owner 规则）
├─ AGENTS.md / README.md / CHECKLIST.md / CHANGELOG.md / NOTICE.md / LICENSE
└─ src/                 ← 移植面（§6 映射表），进行中
```

**owner 规则**：ownership.rs 按 registry 顺序写 `owners[provider]`，后者覆盖。本包条目放末尾
（或移除官方条目，autoclaw 先例）。native `agent2api-providers`（第一包）也声明 codearts，
但它排最前，不构成竞争。

## 4. 能力面设计（wasm.json）

### 4.1 requires（19 项）

官方 18 项全保留 + `credential.codearts-refresh.v1`。三个 codearts 专属能力的依赖闭包
（manifest.rs:137/193 + services.rs:94-102）：

| 能力 | 闭包 | 用途 |
| --- | --- | --- |
| `http.codearts-session.v1` | http.v1 + http.timeout.v1 + accounts.cas.v1 + chat.stream.v1 | 宿主代管对话会话心跳（30s busy/idle，每 identity 3 路 Semaphore，满员 429 codearts_concurrency_limited） |
| `login.codearts.v1` | login.forms.v1 + sessions.v1 | 官方网页 OAuth 登录（loopback 回调，Completed→EnrollmentInput） |
| `credential.codearts-refresh.v1` | accounts.cas.v1 + accounts.identity.v1 | **宿主槽式换证入口**（services.rs:94-102 固定入口，DPoP+PKCE 全在宿主） |

provider 限定 `providers[0].id == "codearts"` —— 本包 providers 数组唯一元素即 codearts，合法。

### 4.2 origins（2 台）

- `https://snap-access.cn-north-4.myhuaweicloud.com`：对话 completions、statistics/plugin、/v1/ops/*、agent-center、builtin 模型（models.rs:348 DEFAULT_BASE_URL）。
- `https://opengw.developer.huaweicloud.com`：福利网关配置与福利模型清单（models.rs:349 DEFAULT_BENEFIT_GATEWAY_URL）。
- **sts.cn-north-4 不进 origins**：换证走宿主，wasm 不直连 sts（官方包带 sts 是因为它的 licenses 内嵌 p256——它有 wasm 内自换证的材料，但宿主链路没接上；本包架构决定不重复这条链）。

## 5. 协议与签名移植面

**三主机签名差异**（不"统一"掉，AGENTS.md 不变量 7）：
- 区域 API（snap-access）：签名**不带** Host；
- 跨主机（opengw）：签名**带** Host（session.rs 注释明示心跳带 Host 与区域 API 不同，同契约差异）；
- 心跳请求由宿主代发（codearts_session.rs），wasm 不签名心跳。

**signer 契约**（上游 signer.rs 611 行含金向量，逐字移植 + 金向量对拍）：
- `SDK-HMAC-SHA256`；CanonicalURI 强制尾斜杠；unreserved 集 = JS encodeURIComponent（含 `!'()`）；
- SignedHeaders = 全部发出头；Authorization 不参与；x-sdk-date 参与签名；
- 四件套头 Accept/X-Language/plugin-name/plugin-version；
- HMAC-SHA256 在 wasm 内用 sha2 手写组合（不新增 hmac 依赖，离线构建可控），金向量测试随移植落地。

## 6. 模块移植映射（native 22 文件 → wasm）

| 上游模块 | LOC | 处置 | wasm 落点 / 理由 |
| --- | --- | --- | --- |
| signer.rs | 611 | **移植**（HMAC 手写） | src/signer.rs + 金向量对拍 |
| balance.rs | 430 | **移植 + 增强** | src/balance.rs：statistics 解析原样 + §7 credits 增强 |
| welfare.rs / onboarding.rs | 1127+375 | **移植**（ledger 落 sdk ledger_get/put） | src/checkin.rs：幂等键先落盘/限频/回读确认全保留 |
| models.rs | 1306 | **移植** | src/models.rs：三源合并 + 台账缓存（catalog.accounts.v1） |
| chat.rs + adapter 对话部分 | 2193 | **移植（改网络面）** | src/chat.rs：session.open → 签名 SSE → 完整性门 → stream_event |
| credentials.rs / accounts.rs | 363+241 | **移植（瘦身）** | src/account.rs：secret 平铺双命名解析 + identity（domain_id:user_id） |
| errors.rs + stream_fault.rs + size_gate.rs + tool_names.rs | 370+111+371+214 | **移植** | src/errors.rs 等：InferHub.4291.200 / TM.00001041 / 首包额度门 / 工具名映射 |
| redact.rs | 214 | **移植** | 错误文案脱敏（不回显含令牌的上游文案） |
| session.rs | 579 | **宿主代管** | 不移植：codearts.session.open/close 由宿主做（心跳节奏/并发/注销规则宿主已实现且更稳） |
| oauth.rs + dpop.rs | 904+304 | **宿主代管** | 不移植：credential.codearts.refresh 宿主入口（DPoP/PKCE 宿主已有，protocol.rs 槽协议齐全） |
| login.rs + callback_server.rs | 409+294 | **宿主代管** | 不移植：login.codearts.v1 宿主流（loopback/flow/300s/8 上限全部宿主实现） |
| authorization.rs / response_stream.rs | 56+109 | **并入** | 常量与流解析并入对应模块 |

净移植量 ≈ **7.2K LOC 上游逻辑 → ~4K LOC wasm 面**（网络面换 http.v1，ctx 换 sdk 服务面，
derive 结构改 Value 操作）。

## 7. 积分倒计时设计（核心增量 · DECISION-1）

### 7.1 数据源决策：end_date

statistics/plugin 的 metrics 只有「量与百分比」，没有逐笔积分批次到期。账号侧仅有的绝对时刻：
- 订阅 `end_date`（周期结束）——试用与付费都成立：套餐/基础/按需/赠送积分都随周期结束重置或失效；
- token `expires_at`（~24h）——不是积分，不进 credits（走 account_features.expiry 显示 token 倒计时）。

**决策**：credits[].expireAt = end_date（毫秒）。语义 =「本期积分随订阅周期结束重置」。
与 WorkBuddy 的「每份资源包到期」不同源但同形：UI 拿到的都是绝对毫秒时刻，展示链完全复用。

**展望**：若后续探测到积分批次接口（当前未在上游源码与官方客户端流量中发现），可升级为逐批次行。

### 7.2 credits[] 行构造

```json
"credits": [
  { "name": "套餐积分",   "total": 10917.43, "used": 5172.57, "remain": 5744.86, "expireAt": <end_date 毫秒>, "unit": "积分", "grantReason": "套餐积分" },
  { "name": "基础包积分", "total": 493,      "used": 172.57,  "remain": 320.43,  "expireAt": <end_date 毫秒>, "unit": "积分" },
  { "name": "赠送积分",   "total": 5000,     "used": 0,       "remain": 5000,    "expireAt": <end_date 毫秒>, "unit": "积分" }
]
```

构造规则：
1. 每张 `credit_remaining > 0` 的积分表一行（quota_meter_label 中文标签）；
2. `usageTotalPackageCredit` 汇总行与分项之和差 ≤ `EPSILON.max(left*1e-6)` 时**去重**（上游 usage_document 同判据）；
3. 任一行失败 → 整个 credits 不进文档（增强不能破坏余额，AGENTS 不变量 5）；
4. 行带 `unit: "积分"` 以进入 UI 金额聚合（否则徽标退化为「N 份」）。

### 7.3 metadata 与 UI 链

```json
"account_features": { "usage": true, "credit_detail": true, "credit_expiry": true,
                      "identifier": ["userId"], "expiry": ["expiresAt"] }
```

- `credit_expiry: true` → 宿主 `supports_credit_expiry`（account_order.rs:59）→「到期 近-远」排序可用；
- `credits[].expireAt` → UI 7 天窗口徽标「7天 {金额}」+ 组行「N 到期 近-远」+ 账号行倒计时（uC/dC/vW 链）；
- `expiry: ["expiresAt"]` → 账号行 token 倒计时（截图中的「1.9 小时后」形态）照旧。

**预期显示形态**（对照截图）：CodeArts 组行在 12-07 之后出现「N 到期 近-远」徽标（end_date 2026-12-14
进入 7 天窗口）；账号行显示「X 天后」倒计时 + 余额「可用 X 积分」不变。

## 8. 对话链路（stateful）

```
conversation(params)
  → refresh::ensure()                    // 宿主换证保 token 新鲜
  → account::read() + CAS 比对           // 409 保护
  → models::route(model)                 // 大小写无关 resolve → 真名 + benefit 头标志
  → sdk codearts.session.open            // 宿主抢槽（identity = domain_id:user_id）
  → http.open POST /api/v2/chat/completions
       headers: model-id / model-name / x-model-id（福利源 + maas_type: benefit）
                User-Session-Id = session.id；签名覆盖全部发出头（区域 API 不带 Host）
  → SseDecoder 逐事件：错误帧分类（errors.rs）→ productive 判定 → pending 缓冲
  → [DONE] + finish_reason 完整性门（不伪造成功完成）
  → codearts.session.close（宿主 idle 注销）
```

宿主侧强制点（services.rs:433-440）：URL 以 chat/completions 开头 → 必须会话已开且
`User-Session-Id` == session.id。错误分类保留上游判据：InferHub.4291.200（流内失败）、
首包 insufficient quota 门、TM.00001041 → 429「三路并发」。

## 9. 换证链路

```
token.ensure / token.refresh（wasm 方法）
  → 宿主 credential.codearts.refresh（services.rs:94-102 固定入口；空 params）
  → 宿主槽式换证（DPoP proof + PKCE verifier + 表单 → sts TOKEN_URI）
  → 宿主写回账号（CAS）
  → wasm account.get 复读 + account::same 比对（变了 409）
  → 返回新 expiration
```

**与层 1 故障的交互**：born 失配的账号（被脚本 Replace 过且未重加）走这条链仍会 409 unconfirmed
——这是数据层问题，如实透传，不冒充成功。停脚本 + 必要时网页登录重加账号后，该链路首次真正投产
（生产 0 次成功记录 → 灰度先看一个账号）。

## 10. 登录链路（宿主 browser flow）

login.start/poll/cancel → 宿主 codearts.login.*（codearts_login.rs：method=browser、loopback
TcpListener、flow `codearts_login_<24urlsafe>`、300s、8 flow 上限、Completed→EnrollmentInput）。
宿主登记落库后 wasm `account.normalize` 负责把 EnrollmentInput 归一成部署兼容的平铺双命名 secret
（实测部署账号形状：access_key_id+accessKeyId 等双命名 + oauth_context 全齐）。

## 11. 福利与新手礼（checkin）

- `checkin.claim`：USER_LOGIN+CREDIT 自动领；幂等键**先落盘**（ledger key `codeartsWelfare`，
  LEDGER_VERSION=2）→ delivery → claim → confirm → 回读二次确认；MAX_ATTEMPTS_PER_DAY=6、
  MIN_ATTEMPT_GAP=10min、日界 +8h 全保留。
- 新手礼（NEW_USER_REGISTER）并入同执行体；STUDENT_CERTIFIED / INVITE_USER 不给入口（上游纪律）。
- 领到的是套餐赠送积分（usageBonusPackageCredit）——余额与倒计时自然反映。

## 12. 部署与回滚

**前置**：停自动导入脚本（硬性）。账号 born 已被破坏的（#1/#2/#3 都算），网页登录重加一次
（宿主登记会建立 born 对齐的槽记录）。

**上线**（CHECKLIST.md 全文）：
1. 备份 registry；
2. 移除官方 `agent2api-wasm-codearts` 条目（autoclaw 先例）；
3. dist zip 解包至 `/data/projects/agent2api/data/plugins/agent2api-wasm-codearts-custom/0.1.0-beta.1/`；
4. registry 末尾追加本包条目；
5. 重启容器；
6. 验证：healthy / 302 / 加载日志「插件包「agent2api-wasm-codearts-custom」v0.1.0-beta.1 已加载」/
   usage 拉取 / 手动刷新一次看槽 revision 增长 / 7 天窗口内倒计时徽标。

**回滚**：registry 备份恢复 + 官方条目还原 + 重启（dist 目录保留不碍事）。

## 13. 测试与自检

- `scripts/check.mjs`：清单严格校验 + **能力闭包校验**（三闭包规则硬编码）+ origins 校验 +
  checksum 对齐 + src 收紧分支（移植完成后去掉条件）。
- 金向量对拍：上游 signer_vectors.json 作为 src/signer.rs 单测输入（wasm 包本地 cargo test）。
- 构建纪律：`--locked --offline`；`AGENT2API_WASM_SIGNING_KEY` 未设置；build.mjs 原样复用（manifest 驱动）。

## 14. 风险登记簿

| 风险 | 等级 | 处置 |
| --- | --- | --- |
| 导入脚本继续跑 → born 失配复发（409 unconfirmed，症状与插件无关） | **高** | 部署硬前置：停脚本；AGENTS.md/CHECKLIST/README 三处明示 |
| 宿主换证链路生产 0 次成功记录，首次启用可能暴露新问题 | 中 | 灰度：上线后先手动刷新 1 个账号观察槽 revision/日志，再放开 |
| credentials 槽协议 secret 字段缺失（旧账号导入不全） | 中 | 部署前逐账号校验 secret 平铺字段 + oauth_context（已有探测脚本套路） |
| UI 徽标金额聚合对 `unit` 字段的依赖是推断（pW 按 unit 聚合） | 低 | 行带 `unit:"积分"`；首版观察徽标形态，不符再调 JI 解包层 |
| benefit 双主机签名差异（带 Host）移植失真 | 中 | 金向量对拍 + 签名契约单测 |
| AGPL 合规（移植上游代码） | 低 | 同许可 + SOURCES.json + NOTICE；私有部署不分发，义务低但保持许可链 |
| 华为管理面 ALTCHA（手动装包） | 低 | 已知限制，手动部署路径不变 |

## 15. 实施清单（当前状态）

- [x] 脚手架：pack/wasm/registry/Cargo/build/check/sdk/assets/licenses/docs（本回合）
- [x] 设计文档（本文件）
- [ ] src/signer.rs + 金向量
- [ ] src/account.rs（secret 解析/identity/CAS）
- [ ] src/endpoints.rs + client.rs（签名请求封装）
- [ ] src/balance.rs + usage.rs（statistics + credits 增强）
- [ ] src/refresh.rs（宿主换证委托 + CAS）
- [ ] src/models.rs（三源目录）
- [ ] src/chat.rs（会话 + SSE 转发）
- [ ] src/checkin.rs（welfare + onboarding）
- [ ] src/errors.rs / tool_names.rs / size_gate.rs / stream_fault.rs / redact.rs
- [ ] src/lib.rs（metadata + handle 方法表）
- [ ] cargo check 通过 + check.mjs 收紧
- [ ] 构建 dist + 部署 + 灰度验证

## 附：TypeScript/Cordis 插件移植边界

- 新插件位于 `dsh-plugin/`，包名 `dsh-connect-codearts`，provider 仍为 `codearts`；根部 Rust/WASM 包及 AGPL/SOURCES 不改动。
- DSH 侧只实现 wire/UI/缓存：签名、SSE、统计、模型三源、福利台账按本文件协议复刻；OAuth/DPoP/PKCE、换证与会话心跳由宿主能力注入。
- 积分 `expireAt` 保持绝对毫秒且落在 `now..now+7d`；`usageTotalPackageCredit` 与分项和不重复计时；福利幂等键先落盘再回读确认。
- CSS 只允许 `dsm-codearts-*`，由 `scripts/check-namespace.mjs` 强制。
