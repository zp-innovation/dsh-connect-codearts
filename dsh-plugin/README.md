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
- Strictly loopback OpenAI-compatible shim (`/plugins/dsh-connect-codearts/shim/v1/models`, `/plugins/dsh-connect-codearts/shim/v1/chat/completions`).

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

## Commands

```bash
node build.mjs
node scripts/test.mjs
node scripts/check-namespace.mjs
```

## Host capability requirements

Login/OAuth/DPoP/PKCE, token refresh (`credentialRefreshCapability`), and session heartbeat (`sessionOpenCapability` / `sessionCloseCapability`) are delegated to the DSH host.

## License

AGPL-3.0-only, consistent with the root repository (`../licenses/SOURCES.json`).
