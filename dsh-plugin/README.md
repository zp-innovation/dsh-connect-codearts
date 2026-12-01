# dsh-connect-codearts

Independent TypeScript/Cordis DSH bundle plugin for the `codearts` provider.

This directory is additive: the existing Rust/WASM plugin in the repository root remains untouched.

## Features

- Loomy/AutoClaw-aligned flat settings UI & sidebar independent page (`dsm-codearts-*` CSS namespace):
  - **账号与积分**: Remaining credits hero, 7-day absolute `expireAt` countdown badges, pool breakdown cards, local `~/.dsh/.codearts-auth.json` one-click import, manual/JSON AK+SK import, multi-account switcher, host refresh delegation, and daily welfare campaigns + ledger tracking.
  - **模型**: Three-source model catalog (`agent` -> `builtin` -> `benefit`), per-model visibility toggle, image modality toggle, context budget override, default reasoning effort, and single/batch connectivity & speedtest probes.
  - **界面与能力**: Composer credits pill (`composer` or `dock`), color/mono icon style, poll interval, sidebar independent entry toggle, upstream endpoints, and host capability bindings.
  - **诊断**: Redacted runtime diagnostics, host capability readiness, catalog warnings, and log viewer.
- Composer credits capsule (`conversation.input.right` / `conversation.composer.dock`) and model tag (`conversation.input.model.label`).
- Reasoning ceiling in the composer: every model advertises the gateway's ladder (`none` / `minimal` / `low` / `medium` / `high` / `xhigh` / `max`) through `reasoning.efforts`, so the chat input shows the effort picker; the settings panel default is used when the composer leaves it at "默认". The picker value reaches the wire as `reasoning_effort` (`off` is normalized to `none`).
- Strictly loopback OpenAI-compatible shim (`/plugins/dsh-connect-codearts/shim/v1/models`, `/plugins/dsh-connect-codearts/shim/v1/chat/completions`).

## 网页登录（OAuth + PKCE + DPoP）

与 CodeArts 桌面端同一套授权链，不依赖任何宿主能力：

1. 账号页点「生成授权链接」→ 得到
   `https://codearts.huaweicloud.com/portal/authorize?theme=2&locale=zh-cn&uri_scheme=codearts&client_id=codearts&port=43123&code_challenge=…&code_challenge_method=SHA-256&ticket_id=…&plugin-name=snap_AIIDE&plugin-version=5.1.0`
2. 浏览器完成华为云登录，回调会被重定向到 `http://127.0.0.1:43123/oauth/callback?code=…`（即使页面打不开也不影响）
3. 把浏览器地址栏里的完整回调地址粘回面板 → 「完成登录」
   - 服务端 `POST https://sts.cn-north-4.myhuaweicloud.com/v1/oauth2/tokens`
   - `grant_type=authorization_code` + `code_verifier` + `DPoP: ES256 JWT`
   - 换回 AK/SK/STS/refresh_token，并保存 PKCE/DPoP 上下文

拿到凭据后，续期走 `grant_type=refresh_token` 直连 STS（同样 PKCE+DPoP），
不再需要宿主提供 `credentialRefreshCapability`；若宿主提供了该能力，仍优先走宿主槽式换证以保持 CAS 对齐。

也可以用「用 Cookie 换取凭据」：插件带着浏览器 Cookie 直接跟随授权链拿到 `code`，
再走同一套兑换，无需人工粘贴回调。

## 支持的导入格式

账号页「手动导入 / 添加账号凭据」与「浏览器 Cookie 导入」接受以下格式（自动识别，无需选择）：

| 格式 | 示例 | 结果 |
| --- | --- | --- |
| 桌面端 SecretStorage | `%APPDATA%\codearts\secretStorage\*.enc` | 一键导入，含 AK/SK/STS/refresh/PKCE/DPoP |
| DSH 缓存凭据 | `~/.dsh/.codearts-auth.json` | 一键导入（形如 `{accessKeyId,secretAccessKey,token,refreshToken,dpopPrivateKey,expiration}`） |
| 桌面端原始对象 | `{"session":{...},"loginContext":{...}}` | 归一化后导入 |
| AK/SK JSON | `{"accessKeyId":"…","secretAccessKey":"…","securityToken":"…"}` | 保存为可签名账号 |
| 键值文本 | `AK=xxx` / `SK=xxx` / `STS=xxx`，或首行两段裸 AK SK | 保存为可签名账号 |
| 浏览器 Cookie JSON | Cookie-Editor / EditThisCookie 导出的**数组**，或 `{"cookies":[…]}`，或 `{"name":"value"}` 纯对象 | 保存为 **网页 Cookie 会话**（仅身份与网页侧查询） |
| Netscape cookies.txt | `domain\tTRUE\t/\tTRUE\t1829814387\tname\tvalue` | 同上 |

Cookie 会话不产生 AK/SK，因此 **不能** 发起需要 `SDK-HMAC-SHA256` 签名的对话请求；对话仍必须使用桌面端凭据或 AK/SK。
账号下拉框会以 `[网页 Cookie N]` 标注这类记录，避免误认为可对话账号。

## 图标（官方 logo）

插件卡片图标由 `package.json` 的 `"icon": "icons/dsh-connect-codearts-128.png"` 提供：DSH 在每次插件清点（`PluginPackages.metaOf` → `readPluginMeta`）时读取清单，把图标转成 `data:image/png;base64,…` 交给界面，**不缓存**，所以改完只需重开设置页。

| 用途 | 文件 |
| --- | --- |
| 已安装插件列表卡片 | `icons/dsh-connect-codearts-128.png`（128×128，5.7 KB） |
| 设置页页头 / 侧栏槽位 / 分组图标 | `src/icon.mjs` 内嵌的同一张官方图 256×256 |

图标取自本机 CodeArts IDE 安装目录 `resources/build/icon.png`（512×512 官方应用图标），高位三次卷积等比缩放，保留原透明圆角。宿主对清单图标的硬约束（`src/check-icon.mjs` 逐条断言）：

- 必须是相对路径，且 realpath 后仍留在清单所在目录内；
- 只接受 SVG/PNG/JPEG/WebP，且不超过 256 KiB；
- 解析失败只会丢掉图标并保留文案，但这里选择让 `check:icon` 直接失败。

## Commands

```bash
node build.mjs
node scripts/test.mjs
node scripts/check-namespace.mjs
node scripts/check-icon.mjs
```

## Host capability requirements

Login/OAuth/DPoP/PKCE, token refresh (`credentialRefreshCapability`), and session heartbeat (`sessionOpenCapability` / `sessionCloseCapability`) are delegated to the DSH host.

## License

AGPL-3.0-only, consistent with the root repository (`../licenses/SOURCES.json`).
