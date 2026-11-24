#!/usr/bin/env node
// codearts-custom 自检：脚手架清单校验 + 能力依赖闭包校验。
// src 移植完成后再收紧（见 CHECKLIST.md 第 0 步）。
import { readFileSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');
const failures = [];
const warnings = [];
const read = (p) => readFileSync(join(root, p), 'utf8');
const has = (p) => existsSync(join(root, p));
const must = (ok, message) => { if (!ok) failures.push(message); };

const expectedId = 'agent2api-wasm-codearts-custom';
const expectedVersion = '0.1.0-beta.3';
const expectedZip = expectedId + '-' + expectedVersion + '-wasm32-unknown-unknown.zip';

for (const p of ['README.md', 'AGENTS.md', 'CHECKLIST.md', 'CHANGELOG.md', 'NOTICE.md', 'LICENSE',
  'docs/internals.md', 'Cargo.toml', 'Cargo.lock', 'sdk/Cargo.toml', 'pack.json', 'wasm.json',
  'assets/codearts.png', 'assets/logo.png', 'licenses/SOURCES.json', 'licenses/AGPL-3.0.txt',
  'build.mjs', 'zip.mjs', 'scripts/check.mjs', 'registry-entry.json']) {
  if (!has(p)) failures.push('missing ' + p);
}

let pack, wasmJson, entry;
try {
  pack = JSON.parse(read('pack.json'));
  wasmJson = JSON.parse(read('wasm.json'));
  entry = JSON.parse(read('registry-entry.json'));
} catch (error) {
  console.error('FAIL 解析清单失败：' + error.message);
  process.exit(1);
}

must(pack.id === expectedId, 'pack.id mismatch');
must(pack.version === expectedVersion, 'pack.version mismatch');
must(pack.name === 'CodeArts · zp', 'pack.name mismatch');
must(pack.license === 'AGPL-3.0-only', 'pack.license mismatch');
must(pack.providers?.length === 1 && pack.providers[0].id === 'codearts', 'provider 必须保持 codearts（唯一）');
must(pack.entry?.['wasm32-unknown-unknown'] === 'codearts-custom.wasm', 'wasm entry mismatch');
must(!Object.prototype.hasOwnProperty.call(pack, 'signature'), 'pack.json 必须无 signature（自研包不签名）');

const requires = new Set(wasmJson.requires);
// 三个 codearts 专属能力的依赖闭包（manifest.rs 规则）
const closures = {
  'http.codearts-session.v1': ['http.v1', 'http.timeout.v1', 'accounts.cas.v1', 'chat.stream.v1'],
  'login.codearts.v1': ['login.forms.v1', 'sessions.v1'],
  'credential.codearts-refresh.v1': ['accounts.cas.v1', 'accounts.identity.v1'],
};
for (const [capability, needs] of Object.entries(closures)) {
  if (!requires.has(capability)) continue;
  for (const need of needs) must(requires.has(need), capability + ' 缺少依赖 ' + need);
}
// 生产 403fix 宿主 manifest 不认 credential.codearts-refresh.v1；声明会被能力门直接拒绝
// （启动 failed：当前网关不支持插件所需能力）。当前构建按 403fix 取 18 项，换证走兼容路径。
must(requires.has('credential.codearts-refresh.v1'), '缺少 credential.codearts-refresh.v1（宿主换证链必需，gov403 老镜像会拒绝启动）');
must(requires.has('http.codearts-session.v1'), '缺少 http.codearts-session.v1（对话心跳）');
must(requires.has('login.codearts.v1'), '缺少 login.codearts.v1（网页登录）');

// origins：对话与统计/福利两台主机必须都在；换证走宿主，sts 不应由 wasm 直连
for (const origin of ['https://snap-access.cn-north-4.myhuaweicloud.com', 'https://opengw.developer.huaweicloud.com']) {
  must(wasmJson.origins?.includes(origin), 'origins 缺少 ' + origin);
}
must(Array.isArray(wasmJson.helpers) && wasmJson.helpers.length === 0, '本包不依赖 desktop helpers');

const cargo = read('Cargo.toml');
must(cargo.includes('name = "' + expectedId + '"'), 'Cargo package name mismatch');
must(cargo.includes('version = "' + expectedVersion + '"'), 'Cargo version mismatch');
must(cargo.includes('license = "AGPL-3.0-only"'), 'Cargo license mismatch');
must(cargo.includes('agent2api-wasm-sdk = { path = "sdk" }'), 'SDK path is not self-contained');
must(!cargo.includes('md-5'), 'Cargo.toml 不应包含 md-5（与 Cargo.lock 对齐）');

must(entry.package === expectedId, 'registry-entry package mismatch');
must(Array.isArray(entry.providers) && entry.providers.length === 1 && entry.providers[0] === 'codearts', 'registry-entry provider mismatch');

const sources = JSON.parse(read('licenses/SOURCES.json'));
must(Array.isArray(sources.sources) && sources.sources.length >= 1, 'licenses/SOURCES.json 缺少 sources');

// dist（发布时构建产物）与 checksum 对齐
if (has('dist/' + expectedZip)) {
  must(has('dist/' + expectedZip + '.sha256'), 'missing dist sha256');
  const shaLine = read('dist/' + expectedZip + '.sha256').trim();
  const [expectedSha, expectedName] = shaLine.split(/\s+/);
  must(expectedName === expectedZip, 'sha256 filename mismatch');
  const actualSha = createHash('sha256').update(readFileSync(join(root, 'dist', expectedZip))).digest('hex');
  must(actualSha === expectedSha, 'zip sha256 mismatch: ' + actualSha);
} else {
  warnings.push('dist 未构建（发布时运行 node build.mjs）');
}

// src：移植完成后收紧
if (has('src/lib.rs')) {
  const lib = read('src/lib.rs');
  must(lib.includes('"credit_detail": true') && lib.includes('"credit_expiry": true'),
    'metadata account_features 缺少 credit_detail/credit_expiry');
  must(lib.includes('"stateful": true'), 'capabilities 缺少 stateful: true（codearts 是会话式 provider）');
  must(lib.includes('"label": "CodeArts · zp"'), 'provider label 必须为 CodeArts · zp');
  must(!lib.includes('"settings_group"') || lib.includes('"settings_schema"'),
    'metadata 的 settings_group 必须同时声明 settings_schema（宿主 schema.rs:168 硬校验）');
  must(lib.includes('"kind": "browser"') && lib.includes('"button": "网页登录"')
      && !lib.includes('"kind": "credentials"'),
    'login_methods 必须使用 ProviderProtocol 合法变体：Browser{kind,button,hint} / Token{kind,label,placeholder,extra_fields}');
  const loginMethods = read('src/login_methods.rs');
  must(loginMethods.includes('"methods":'), 'auth.methods 必须返回 LoginMethodsMetadata {"methods":[...]}')
  must(loginMethods.includes('"methodIndex": 1') && loginMethods.includes('"type": "oauth"'),
    'auth.methods 必须包含可启动宿主浏览器登录的 oauth methodIndex=1');
  must(/"methodIndex":\s*1[\s\S]{0,400}?"manualCallback":\s*true/.test(loginMethods),
    'oauth methodIndex=1 必须声明 manualCallback: true（回调落在发起机 127.0.0.1，网页面板只能粘贴回调地址）');
  must(loginMethods.includes('"methodIndex": 2') && loginMethods.includes('"type": "api"')
      && loginMethods.includes('"prompts":') && loginMethods.includes('"codeartsCredentialText"'),
    'auth.methods 必须包含手动凭据 api methodIndex=2 与 codeartsCredentialText 输入项');
  const loginSrc = read('src/login.rs');
  must(loginSrc.includes('codeartsLoginReceipt') && !/json!\(\{\s*"state":\s*"done"\s*\}\)/.test(loginSrc),
    'login.poll 的 done 结果必须原样透传宿主的 codeartsLoginReceipt（宿主 host.rs:430 的 accept 只认它，丢了就报「新授权保存来源未确认」）');
  must(!/["']kind["']\s*:\s*["'](browser|token)["']/.test(loginMethods),
    'auth.methods 不得返回 ProviderInfo proto 枚举；那是 init 握手专用');
  for (const mod of ['balance.rs', 'usage.rs', 'signer.rs', 'account.rs', 'refresh.rs', 'chat.rs',
    'models.rs', 'welfare.rs', 'onboarding.rs', 'errors.rs', 'endpoints.rs', 'client.rs']) {
    if (!has('src/' + mod)) failures.push('missing src/' + mod);
  }
  const balance = read('src/balance.rs');
  must(balance.includes('expireAt'), 'balance.rs 未输出 credits[].expireAt');
  must(balance.includes('/snap-manager/v1/statistics/plugin'), 'balance.rs 统计路径缺失');
  const usage = read('src/usage.rs');
  must(usage.includes('"availableView"'), 'usage.rs 必须给出 availableView，否则余额列退回 subscription.planName（显示「套餐 Trial」）');
  must(usage.includes('"可用 {} 积分"'), 'availableView 必须是「可用 ** 积分」同款文案');
  const creditBatches = read('src/credit_batches.rs');
  must(creditBatches.includes('/snap-manager/v1/package/credit/page') && creditBatches.includes('/v1/ops/credit/overview') && creditBatches.includes('expiresAt'),
    '逐批积分到期查询缺失（package/credit/page + ops/credit/overview + expiresAt）');
  must(has('src/credit_batches.rs'), 'missing src/credit_batches.rs');
  const signer = read('src/signer.rs');
  must(signer.includes('SDK-HMAC-SHA256'), 'signer.rs 签名算法标识缺失');
  for (const mod of ['redact.rs', 'size_gate.rs', 'stream_fault.rs', 'tool_names.rs', 'util.rs', 'session_guard.rs', 'login.rs', 'login_methods.rs', 'lib.rs']) {
    if (!has('src/' + mod)) failures.push('missing src/' + mod);
  }
} else {
  warnings.push('src 未移植（进行中）：当前仅校验脚手架与清单');
}

if (failures.length) {
  console.error(failures.map((f) => 'FAIL ' + f).join('\n'));
  process.exit(1);
}
for (const w of warnings) console.log('WARN ' + w);
console.log('codearts-custom plugin check OK');
