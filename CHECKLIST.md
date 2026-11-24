# 发版 checklist —— codearts-custom

## 前置（一次性）

- [ ] **停掉外部自动导入脚本**（80 分钟节奏，Replace 型写）——否则换证槽 born 失配复发。
- [ ] 账号 secret 材料齐全：平铺 access/secret/security/refresh/expiration/domain/user +
      `oauth_context{client_id, pkce_pair, dpop_key_pair}`（部署账号已实测齐全）。

## 每次发版

0. [ ] src 移植完成后收紧 `scripts/check.mjs`（去掉 src 条件分支）。
1. [ ] `cargo check -p agent2api-wasm-codearts-custom --target wasm32-unknown-unknown --release --offline`
2. [ ] `node scripts/check.mjs` 全绿。
3. [ ] `unset AGENT2API_WASM_SIGNING_KEY`（必须未设置）。
4. [ ] `node build.mjs` → `dist/agent2api-wasm-codearts-custom-<ver>-wasm32-unknown-unknown.zip` + `.sha256`。
5. [ ] `pack.json` / `Cargo.toml` / dist 文件名三处版本一致；`sha256sum -c` 通过。
6. [ ] 生产：备份 registry → 移官方条目（或本包置末尾）→ 上传解包 → registry 追加 → 重启容器。
7. [ ] 验证：healthy；302；加载日志；usage 拉取；一次手动刷新看槽 revision 增长；倒计时徽标（7 天窗口内）。
8. [ ] 回滚预案：registry 备份路径 + 官方包版本号记录在案。

## 灰度

- 先保留 1 个账号挂本包（owner 切换影响全部 codearts 账号——owner 是 provider 级的，
  实际上无法按账号分包；灰度 = 上线后先只对 1 个账号点手动刷新观察，再放开自动任务）。
