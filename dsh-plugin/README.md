# dsh-connect-codearts

Independent TypeScript/Cordis DSH bundle plugin for the **codearts** provider.

This directory is additive: the existing Rust/WASM plugin in the repository root remains untouched.
The two packages serve different hosts:

- root \`pack.json\` / \`wasm.json\` → Agent2API WASM host;
- this \`dsh-plugin/\` → DSH bundle/Cordis host with web client settings.

The plugin is self-developed for this repository. It borrows only public DSH integration patterns from
\`dsh-connect-autoclaw\` and \`dsh-connect-workbuddy\`; no source files were copied from those projects.
The repository keeps AGPL-3.0-only because the root WASM provider is derived from Agent2Providers sources.

## Capabilities

- Provider registration: \`ctx.llm.registerAdapter(['codearts'], adapter)\`.
- Provider directory: \`ctx.llm.registerConfigurableProviders\` without changing the profile default model.
- Model discovery: \`ctx.llm.registerModelDiscovery\` with merged agent/builtin/benefit catalogs.
- Credentials: local 0600 credential store plus host-injected refresh capability; secrets never returned to the client.
- Chat: streamed CodeArts SSE translated to DSH text/reasoning/tool-call/usage chunks; host-opened session id is mandatory.
- Credits: statistics parsing, 7-day absolute \`expireAt\`, de-duplicated total vs. component rows.
- Welfare: delivery/claim/confirm with a persisted idempotency ledger, 6 attempts/day, 10-minute gap, +08:00 day boundary.
- Web routes: \`/plugins/dsh-connect-codearts/*\` for status, credentials, catalog, usage, welfare, and strict loopback shim.
- Settings UI: flat \`settings.section\` with only \`dsm-codearts-*\` CSS classes.

## Build and checks

\`\`\`bash
cd dsh-plugin
node build.mjs
node scripts/test.mjs
node scripts/check-namespace.mjs
\`\`\`

Build output lives in \`lib/\`:

- \`lib/index.js\` — bundled server plugin (ESM, Node 22 target, host packages external);
- \`lib/client.js\` — browser CJS client wrapped for \`window.__ModuleLoader__\`;
- \`lib/index.d.ts\` — minimal entry declaration.

## Host capabilities

The TypeScript package does **not** implement OAuth, DPoP, PKCE, or session heartbeats. Those remain host-owned:

- credential refresh: set \`credentialRefreshCapability\` to a host capability name, or expose \`globalThis.__codeartsHostCredentialRefresh\`;
- session open/close: set \`sessionOpenCapability\` / \`sessionCloseCapability\` to host capability names that return/close a CodeArts session id.

The adapter refuses to send a chat request when no host-issued session id is available.

## Loopback shim

The OpenAI-compatible shim requires loopback Host, loopback Origin, and a bearer token from
\`shimToken\` config or \`DSH_CODEARTS_SHIM_TOKEN\`. It is not exposed on a public interface.
