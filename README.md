# CodeArts · zp—— 自研 CodeArts WASM 插件

包 ID：`agent2api-wasm-codearts-custom` · provider：`codearts`（不变） · 许可：AGPL-3.0-only
上游：[ProvidersPlugin/Agent2Providers](https://github.com/ProvidersPlugin/Agent2Providers)（native providers 源码，AGPL）

## 为什么自研

官方 `agent2api-wasm-codearts` beta.5 有两个致命点（详见 [DESIGN.md](DESIGN.md) §1）：

1. **manifest 未声明 `credential.codearts-refresh.v1`** —— 宿主槽式换证的 capture 被
   call.rs:85 能力门拦下，生产 5 个换证槽 revision 全 = 1，**从未成功换过一次证**。
   账号刷新报「CodeArts原换证调用或运行来源已失效」即此。
2. **无积分到期显示** —— statistics 接口有积分量没有倒计时；本包按 WorkBuddy 契约补
   `credits[].expireAt`（数据源决策见 DESIGN.md §7）。

另外：**外部自动导入脚本（80 分钟节奏，Replace 型写）会重掷账号 born**，把宿主换证槽的
三元组校验打死（409 unconfirmed）。这是数据层问题，任何插件都救不了 —— 部署本包前必须停掉
该脚本（或把它改成 update_in_place）。

## 能力面

- 对话：stateful，宿主代管会话心跳（`http.codearts-session.v1`，每账号 3 路）+ wasm 签名 SSE 转发
- 换证：宿主槽式（`credential.codearts-refresh.v1`，本包核心修复），wasm 只触发 + CAS 比对
- 登录：官方网页 OAuth（`login.codearts.v1` 宿主代管，loopback 回调）
- 模型目录：agent/builtin/benefit 三源合并，账号隔离缓存
- 余额：statistics/plugin + WorkBuddy 式 `credits[]` 倒计时（end_date）
- 福利：每日 `USER_LOGIN` 积分自动领 + 新手注册礼；幂等键先落盘、回读确认

> 2026-11-23：余额列增加 `availableView`，固定显示「可用 ** 积分」（availableView 自带“可用”前缀）；`subscription.planName` 仍保留给明细弹层的「套餐 Trial」。

## 构建

```bash
node scripts/check.mjs      # 自检
node build.mjs              # cargo build wasm32 + 打包 dist/*.zip + sha256（未签名包）
```

构建要求：`AGENT2API_WASM_SIGNING_KEY` 必须未设置（自研包不签名）；首次构建先跑一次
`cargo build --target wasm32-unknown-unknown --release --offline` 生成 Cargo.lock 后再用
`--locked`（build.mjs 已带）。

## 部署（gkserver）

1. **停自动导入脚本**。
2. 备份 `/data/projects/agent2api/data/plugins/plugins.json`。
3. 移除官方 `agent2api-wasm-codearts` 条目（或保证本包条目在末尾）。
4. 上传 `dist/*.zip` 解包到 `/data/projects/agent2api/data/plugins/agent2api-wasm-codearts-custom/0.1.0-beta.1/`。
5. registry 追加本包条目（末尾）→ 重启容器。
6. 验证：容器 healthy；`curl -I 127.0.0.1:3065` = 302；日志出现
   「插件包「agent2api-wasm-codearts-custom」v0.1.0-beta.1 已加载」；CodeArts 账号 usage 拉取成功；
   手动刷新一次账号 token，观察换证槽 revision 增长。

回滚：恢复 registry 备份 + 官方条目 + 重启。

## 已知限制

- 华为云管理面 ALTCHA 使管理 API 无法静态 Key 自动安装（与 autoclaw-custom 相同，手动装包）。
- `credential.codearts-refresh.v1` 宿主链路生产从未跑通过（官方包能力缺失所致），上线先灰度一个账号。
- 积分倒计时的语义是「本期积分随订阅周期结束重置」（end_date），非逐笔积分批次到期——
  statistics 接口没有批次数据；若后续探测到批次接口再升级。

## 2026-11-22 生产兼容与倒计时现状（最终实测）

- 生产网关已切到 `agent2api:gov403-credits-20261122`。该宿主 `manifest.rs` 不认识 `credential.codearts-refresh.v1`；本包已把 `wasm.json` 降回 18 项 requires，否则插件会被宿主拒绝启动（`当前网关不支持插件所需能力：credential.codearts-refresh.v1`）。旧宿主 beta10 若要启用槽式换证，需要重新声明该能力并切换到支持它的宿主镜像。
- UI 倒计时已经按 WorkBuddy 同款路径打通：`/api/session` 的 `accountFeatures.codearts` 为 `credit_detail:true / credit_expiry:true / usage:true / usage_detail:false`，credits 行带毫秒 `expireAt`。
- 逐批明细端点（`package/credit/page`、`ops/credit/overview`、`ops/credit/campaign/{id}`）在生产 snap-access 上均为 404，签名修正（scripts 同款 host/x-sdk-date/x-sdk-content-sha256/x-security-token + unsigned Agent-Type/X-Language）后仍是 404，说明接口未发布而非签名问题。因此当前从 statistics 的 `package_credit_expiring_amount` 拆出「即将到期」积分行，`expireAt = now + 7 天 - 1 分钟`，保守落在 UI 的 7 天窗口内；其余积分仍用订阅 end_date。上游明细接口恢复后可无缝切回逐批精确到期。

## 附加：DSH bundle / Cordis 插件

本仓库根部的 Rust/WASM 包仍是 `agent2api-wasm-codearts-custom`。`dsh-plugin/` 是新增的、独立的 TypeScript/Cordis DSH bundle 插件（包名 `dsh-connect-codearts`），供 DSH Web/Cordis 宿主使用；它不修改根部 `pack.json`、`wasm.json`、`Cargo.toml` 或任何 Rust 源码。

该插件实现 provider `codearts` 适配器、账号凭据、模型目录、积分/福利、设置页和严格 loopback OpenAI 兼容 shim。OAuth/DPoP/PKCE、会话心跳与换证均由宿主能力注入，TypeScript 侧不自建这些流程。构建与自检：

```bash
cd dsh-plugin
node build.mjs
node scripts/test.mjs
node scripts/check-namespace.mjs
```

详见 [dsh-plugin/README.md](dsh-plugin/README.md)。
