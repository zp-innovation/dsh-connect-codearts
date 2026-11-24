# AGENTS.md —— CodeArts · zp（WASM 插件）

> 人类入口见 [README.md](README.md)。这里只记录会静默出错的约束；机制细节见 [docs/internals.md](docs/internals.md)。

## 必读顺序

| 任务 | 先读 |
| --- | --- |
| 改倒计时 / 积分余额 | `src/balance.rs`、`src/usage.rs`、`docs/internals.md` §5 |
| 改签名 / 出网 | `src/signer.rs`、`docs/internals.md` §2 |
| 改能力声明 | `src/lib.rs` 的 `metadata()`、`wasm.json`、`docs/internals.md` §1 |
| 改 manifest / 包 ID | `pack.json`、`docs/internals.md` §8 |
| 发版 | `CHECKLIST.md`、`scripts/check.mjs` |

## 不变量

1. **Provider 必须保持 `codearts`**。新包 ID 只是执行体 ID；账号、凭据、能力门和模型路径全部依赖 provider id。
2. **不要给官方 ID 打补丁或伪造签名**。宿主内置 ed25519 公钥强制验签；官方包删签名也启动失败。自研包必须用新 ID、manifest 无 signature、registry `signed=false`。
3. **custom 条目必须在 registry 末尾或成为最终 owner**。`owners_using` 按 registry 顺序写入 `owners[provider]`，后出现的包取得 owner。
4. **倒计时依赖绝对时刻**。UI 只认 `credits[].expireAt`（毫秒，且 `now < expireAt <= now + 7d`）；相对窗口行不能点亮徽标。
5. **增强不能破坏余额**。statistics 解析任何失败都回退到无 credits 的原始 usage_document，不影响 available/wallets。
6. **不要重复计时同一笔积分**。`usageTotalPackageCredit` 汇总行与分项之和差 ≤ `EPSILON.max(left*1e-6)` 时去重；不命中宁可全加。
7. **签名契约不得"统一"**。opengw 请求签名带 Host、区域 API 不带；CanonicalURI 强制尾斜杠；unreserved 集 = JS encodeURIComponent（含 `!'()`）；SignedHeaders = 全部发出头；以金向量对拍。
8. **会话 id 只用宿主发放的**。`User-Session-Id` 必须等于 `codearts.session.open` 返回值；不自造、不跨账号复用。
9. **换证走宿主**。`token.refresh`/`token.ensure` 调宿主 `credential.codearts.refresh` 后 CAS 比对，变了回 409；wasm 不自做 DPoP/PKCE。
10. **模型 id 大小写敏感**。resolve 大小写无关查找并返回上游真名；trial 账号无 `gpts.models` 时不得硬编码兜底（幽灵模型）；福利源必须带 `maas_type: benefit`。
11. **福利幂等键先落盘 + 回读确认**。限频 6 次/天、间隔 10 分钟、日界 +8h 保留；领不到如实报，不冒充成功。
12. **构建产物必须 checksum 对齐**。`dist/*.sha256` 与 `pack.json` / `Cargo.toml` 版本一致。
13. **AGPL-3.0-only 保持**。`licenses/SOURCES.json` 不得删除。

## 自检

```bash
node scripts/check.mjs
```

## 发版 checklist

见 [CHECKLIST.md](CHECKLIST.md)。生产部署涉及 registry 修改，务必先备份并验证容器 healthy。
**部署前置：停掉 80 分钟节奏的外部自动导入脚本**（Replace 型写会重掷账号 born，槽校验永久失配——与插件无关但症状相同）。
