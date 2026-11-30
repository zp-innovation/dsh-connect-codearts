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
