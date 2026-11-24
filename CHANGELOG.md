## 0.1.0-beta.3-refresh-fixed-entry (2026-11-24)

### 修复：换证上下文里先读凭据，撞上宿主收窄的服务面（第二次掐死换证链）

- 根因：`refresh.rs` 的 `force()` 先 `account::read_credential()`（内部 `account.get`）做
  `can_refresh()` 预检，再调 `credential.codearts.refresh`。宿主在 `call_wasm_codearts_refresh`
  捕获的这次调用里把服务面收窄成「只允许 `credential.codearts.refresh`」（`wasm/services.rs:94-102`），
  其它任何方法都回 `forbidden`「CodeArts换证只接受原调用的固定宿主入口」，于是第一行就失败。
- 生产现象（beta.2 上线后首个维护轮）：bug 从「维护一直 skip」变成
  `[Accounts] ❌ 账号 codearts-account-… 凭证自动刷新失败: 凭证续期失败：CodeArts换证只接受原调用的固定宿主入口`（4/4 账号）。
- 附带发现（宿主侧数据面）：这四个账号的记录里缺 `_hostCredentialVersion`（导入/非登录路径会剥掉），
  即使 `token.expiring` 修好，`read_codearts_ready` 也会回 `not_ready` →
  `codearts_refresh_registration_required`（现已按续期槽重建该字段，见 reports/codearts-access-token-expired-fix-20261124.md）。
- 修复：`force()` 换证上下文里只发宿主入口，不再问别的；材料齐不齐交给宿主 worker 判
  （`codearts_refresh_material_missing` / `_pkce_invalid` / `_dpop_invalid` / `_client_invalid` …），
  `relogin_hint()` 只把「材料不齐」翻译成「请重新登录」，上游拒绝/未确认等仍原样上抛。

## 0.1.0-beta.2-auto-refresh-expiring (2026-11-24)

### 修复：临期判定恒 false，导致 STS 过期后全量 400（Access Token 已过期 / 更新失败）

- 根因：`refresh.rs` 的 `due()` 用 `record.get("secret").and_then(Value::as_str)` 判断凭据是否存在。
  宿主 `account.get` 返回的 `secret` 是 **JSON 对象**（`wasm/services.rs` 原样转发 store_get；
  `legacy_secret::expose` 只在 secret 为字符串时才拆包），`as_str()` 恒 `None` ⇒ `token.expiring` 恒 `false`。
- 后果链（生产实测）：`credentials_expiring_async` 恒 false → 维护队列四个账号全部
  `skipped "凭证未过期或临期"`、`prepare_read_credentials` 也不换证 → STS（约 2 小时）到期后
  余额/签到/对话全部 `HTTP 400 {"error_code":"APIG.0602","error_msg":"Bad request: the security token has expired"}`
  → 面板「更新失败 · 23 小时前更新」+「Access Token 已过期」。
- 修复：`due()` 不再假设 secret 的形状，只用 `secret_is_empty()` 判断空/非空；
  解析交给 `Credential::from_payload`（同一个 secret 在 `read_credential`/`view` 里一直是按对象解析的）；
  停用、不属本插件、残缺一律回 `false` 而不是抛错（`? ` 会把整条判定变成 error → 宿主同样当 false，但没有日志）。
- 顺带：`needsRelogin` 检查提前到读凭据之前，避免被标记账号在解析失败时打无谓错误。

## 0.1.0-beta.1-refresh-host-port (2026-11-23)

- 宿主侧：gk 生产镜像换为移植 beta10 换证链的 agent2api:codearts-refresh-20261123；插件 wasm.json 恢复声明 credential.codearts-refresh.v1（19 项 requires），换证走宿主 Call 门。

# Changelog

## 0.1.0-beta.1-balance-view (2026-11-23)
- usage.query 返回 availableView，余额列显示「可用 ** 积分」；保留 subscription.planName 供明细弹层显示套餐名。

## 0.1.0-beta.1-countdown-fallback (2026-11-22)
- 生产宿主 `gov403-credits-20261122` 不支持 `credential.codearts-refresh.v1`；wasm.json requires 降回 18 项，先保证插件启动与 usage/accountFeatures 可用。
- package/credit/page 与 ops/credit/* 三端点在生产 snap-access 全 404；签名已对齐脚本插件仍无效，判定为上游未发布。
- credits 从 statistics 的 `package_credit_expiring_amount` 保守拆出一行「（即将到期）」，expireAt=now+7天-1分钟，触发 WorkBuddy 同款 `7天 {n}` 徽标；其余金额保持 end_date。

## 0.1.0-beta.1

- 脚手架：pack/wasm/registry 清单、能力闭包（三个 codearts 专属能力全声明，补齐官方缺失的
  `credential.codearts-refresh.v1`）、构建工具链（build.mjs/zip.mjs/check.mjs）、vendored SDK、
  官方图标与 AGPL 许可链。
- 设计文档 [DESIGN.md](DESIGN.md)：刷新失败根因回顾、模块移植映射、积分倒计时数据源决策（end_date）、
  对话/换证/登录链路、部署与回滚、风险登记簿。
- src 移植进行中（native providers codearts 22 文件 → wasm SDK 面）。

### 修复：添加账号弹窗读取登录方式失败

- auth.methods 返回宿主动态登录元数据（{"methods":[...]}，methodIndex/type/prompts），
  不再误用 init 握手的 ProviderInfo proto 枚举；两条登录面保持各自形状。
- 手动凭据输入改为 codeartsCredentialText，避免 SDK 自动补出「导入凭据文件」；
  normalize 摊平 inputs，凭据解析支持整份 JSON、嵌套 auth 文件以及 AK/SK 交替文本。
- check.mjs 增加 auth.methods 契约断言；生产部署已验证端点返回 200 且插件启动 0 失败。

### 修复：网页登录点了不弹授权页、也没有粘贴回调入口

- 根因（宿主侧，非插件）：web_shim 的 dynamic 登录分支在 `await /api/session/login/start`
  **之后**才 window.open，已脱离用户手势 → 浏览器拦截弹窗；而 `manualCallback` 为 false 时
  shim 直接 `return await waiting`，只显示「等待账号登录完成…」，既不弹授权页也不给粘贴框。
- 修复：oauth methodIndex=1 声明 `manualCallback: true` + `callbackInput: "url"`。
  CodeArts 的回调落在**发起登录那台机器**的 127.0.0.1:<随机端口>/oauth/callback，网页面板在
  另一台电脑上打开时浏览器永远够不到那个端口，只能粘贴回调地址；声明手动回调后面板会弹出
  「需要粘贴回调地址」窗口（「打开授权页」「复制链接」按钮 + 粘贴框 + 实时进度）。
- 已验证：/api/session/login/methods 与 /login/start 均返回 `manualCallback: true`；用形如
  `http://127.0.0.1:<port>/oauth/callback?code=...` 的地址投递回调，网关返回
  `{"accepted":true,"continue":true}`（listener::query 的端口/路径/一次性 code 校验通过）。

### 修复：登录已完成但落库报「新授权保存来源未确认」

- 根因：宿主 host.rs:430 在拿到插件 `login.poll` 结果后调用 `codearts_login::accept()`，
  而 accept **只认宿主 poll 回执里的 `codeartsLoginReceipt`**（48 hex，一次性）。
  我们的 `shape()` 之前把 done 结果重新拼成 `{state,account}`，把回执丢了 →
  accept 静默返回 Ok 但没登记 → 落库时 `take()` 取不到完成回执 →
  rpc.rs:2108 报 503「CodeArts 新授权保存来源未确认，未改用普通导入或再次交换授权码」。
  此时授权码已经换过（一次性），用户只能重新登录。
- 修复：`shape()` 的 done 分支改为原样透传宿主结果（`answer.clone()` + 保持 state=done），
  account 与 codeartsLoginReceipt 都不改写；check.mjs 增加回执透传断言。
