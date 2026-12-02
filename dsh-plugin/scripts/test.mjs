import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFileSync, existsSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const base = resolve(here, '..');
const required = [
  'package.json', 'cordis.patch.yml', 'build.mjs', 'README.md',
  'locale/settings.codearts.json', 'src/index.ts', 'src/types.ts', 'src/logger.ts', 'src/pool.ts',
  'src/client/index.tsx', 'src/client/CodeArtsCard.tsx', 'src/client/AccountPanel.tsx',
  'src/client/ModelsPanel.tsx', 'src/client/CapabilitiesPanel.tsx', 'src/client/DiagPanel.tsx',
  'src/client/ComposerCredits.tsx', 'src/client/ModelLabel.tsx', 'src/client/PluginIcon.tsx',
  'src/client/settings-jump.ts', 'src/client/styles.ts',
];
for (const file of required) assert.ok(existsSync(resolve(base, file)), 'missing ' + file);

const pkg = JSON.parse(readFileSync(resolve(base, 'package.json'), 'utf8'));
assert.equal(pkg.name, 'dsh-connect-codearts');
assert.equal(pkg.license, 'AGPL-3.0-only');
assert.equal(pkg.main, 'lib/index.js');
assert.equal(pkg.dsh.bundle.patch, './cordis.patch.yml');
assert.equal(pkg.dsh.client.platform, 'web');
assert.ok(pkg.dsh.client.inject.includes('@deepseek-ai/dsh-client-ui-slots'));

const patch = readFileSync(resolve(base, 'cordis.patch.yml'), 'utf8');
assert.match(patch, /id: dsh-connect-codearts/);
assert.match(patch, /name: dsh-connect-codearts/);

const src = readFileSync(resolve(base, 'src/index.ts'), 'utf8');
assert.match(src, /registerAdapter\(\[PROVIDER\], adapter\)/);
assert.match(src, /registerConfigurableProviders/);
assert.match(src, /registerModelDiscovery/);
assert.match(src, /shimToken: z\.string/);
assert.match(src, /clockNow: \(\) => Date\.now\(\)/);
assert.match(src, /\/snapshot/);
assert.match(src, /\/accounts\/desktop/);
assert.match(src, /\/models\/save/);
assert.match(src, /\/capabilities\/save/);

const signerSrc = readFileSync(resolve(base, 'src/signing.ts'), 'utf8');
assert.match(signerSrc, /SIGNING_ALGORITHM/);
assert.match(signerSrc, /canonicalUriOf/);
assert.match(signerSrc, /canonicalQueryOf/);
assert.match(signerSrc, /force trailing slash|endsWith\('\/'\)/);

const upstreamSrc = readFileSync(resolve(base, 'src/upstream.ts'), 'utf8');
assert.match(upstreamSrc, /useragents/);
assert.match(upstreamSrc, /\/v1\/model\/builtin/);
assert.match(upstreamSrc, /benefit-gateway-config/);
assert.match(upstreamSrc, /package_credit_expiring_amount/);
assert.match(upstreamSrc, /WELFARE_LEDGER_VERSION/);
assert.match(upstreamSrc, /AgentCenter/);
assert.match(upstreamSrc, /PromptCenter/);

const adapterSrc = readFileSync(resolve(base, 'src/adapter.ts'), 'utf8');
assert.match(adapterSrc, /User-Session-Id/);
assert.match(adapterSrc, /\[DONE\]/);
assert.match(adapterSrc, /MAX_REQUEST_BYTES/);
assert.match(adapterSrc, /hostIsLoopback/);
assert.match(adapterSrc, /originIsLoopback/);

// Behavioral runtime tests against pure ES/TS modules
const {
  generatePkcePair,
  generateDpopKeyPair,
  createDpopProof,
  buildAuthorizeUrl,
  extractCodeFromCallback,
  tokenToCredential,
  parseCookieExport,
  normalizeCookieSession,
  canonicalUriOf,
  canonicalQueryOf,
  signRequest,
  normalizeCredential,
  safeErrorMessage,
  CodeArtsUpstreamClient,
  buildUpstreamPayload,
  hostIsLoopback,
  originIsLoopback,
  deriveSessionId,
} = await import(pathToFileURL(resolve(base, 'lib/index.js')).href);

// 1. Signing canonicalization & dual-host Host header discipline
assert.equal(canonicalUriOf("https://example.com/a/b!'()"), "/a/b!'()/");
assert.equal(canonicalQueryOf('https://example.com/p?b=2&a=1+2'), 'a=1%202&b=2');
const cred = { accessKeyId: 'AKTEST1234', secretAccessKey: 'SKTEST5678', securityToken: 'STSTOK', domainId: 'DOM1' };
const regionalSigned = Object.fromEntries(signRequest('GET', 'https://snap-access.cn-north-4.myhuaweicloud.com/snap-manager/v1/statistics/plugin', [['Accept', 'application/json']], '', cred, false));
assert.equal(regionalSigned.Host, undefined);
assert.ok(regionalSigned['X-Security-Token'] === 'STSTOK');
assert.match(regionalSigned.Authorization, /^SDK-HMAC-SHA256 Access=AKTEST1234, SignedHeaders=accept;x-domain-id;x-sdk-content-sha256;x-sdk-date;x-security-token, Signature=[0-9a-f]{64}$/);
const benefitSigned = Object.fromEntries(signRequest('GET', 'https://opengw.developer.huaweicloud.com/api/v1/gateway/config', [['Accept', 'application/json']], '', cred, true, { domainless: true }));
assert.equal(benefitSigned.Host, 'opengw.developer.huaweicloud.com');
assert.equal(benefitSigned['X-Domain-Id'], undefined);
assert.equal(benefitSigned['X-Security-Token'], undefined);

// 2. Credential normalization (.codearts-auth.json & text aliases) and redaction
const desktopNorm = normalizeCredential(JSON.stringify({
  accessKeyId: 'AK12345678',
  secretAccessKey: 'SK12345678',
  token: 'STSTOKEN999',
  expiration: '2026-12-02T00:00:00.000Z',
  dpopPrivateKey: { kty: 'EC', crv: 'P-256' },
}));
assert.equal(desktopNorm.securityToken, 'STSTOKEN999');
assert.ok(desktopNorm.expiresAt > 0);
assert.equal(desktopNorm.oauthContext?.dpopKeyPair?.kty, 'EC');
const desktopAppNorm = normalizeCredential({
  session: {
    userId: 'u1',
    userName: 'tester',
    domainId: 'd1',
    accessKey: 'AKDESK999',
    secretKey: 'SKDESK999',
    securityToken: 'STSDESK999',
    refreshToken: 'RTDESK999',
    expiresAt: Date.now() + 3600000,
    clientId: 'codearts',
  },
  loginContext: {
    pkcePair: { codeVerifier: 'verif123' },
    dpopKeyPair: { kty: 'EC', crv: 'P-256' },
  },
});
assert.equal(desktopAppNorm.accessKeyId, 'AKDESK999');
assert.equal(desktopAppNorm.secretAccessKey, 'SKDESK999');
assert.equal(desktopAppNorm.securityToken, 'STSDESK999');
assert.equal(desktopAppNorm.oauthContext?.pkcePair?.codeVerifier, 'verif123');
assert.equal(desktopAppNorm.oauthContext?.dpopKeyPair?.kty, 'EC');
const textNorm = normalizeCredential('AK=AKLINE1\nSK=SKLINE2\nSTS=STSLINE3');
assert.equal(textNorm.accessKeyId, 'AKLINE1');
assert.equal(textNorm.secretAccessKey, 'SKLINE2');
assert.equal(textNorm.securityToken, 'STSLINE3');
const pkce = generatePkcePair();
assert.match(pkce.codeVerifier, /^[A-Za-z0-9_-]{43}$/);
assert.match(pkce.codeChallenge, /^[A-Za-z0-9_-]{43}$/);
assert.notEqual(pkce.codeVerifier, pkce.codeChallenge);
const dpop = generateDpopKeyPair();
assert.equal(dpop.publicKey.kty, 'EC');
assert.equal(dpop.publicKey.crv, 'P-256');
assert.match(dpop.privateKey, /BEGIN PRIVATE KEY/);
const proof = createDpopProof(dpop, 'POST', 'https://sts.cn-north-4.myhuaweicloud.com/v1/oauth2/tokens');
const [ph, pl, ps] = proof.split('.');
assert.equal(ph.split('.').length, 1);
const proofHeader = JSON.parse(Buffer.from(ph, 'base64url').toString('utf8'));
const proofPayload = JSON.parse(Buffer.from(pl, 'base64url').toString('utf8'));
assert.equal(proofHeader.alg, 'ES256');
assert.equal(proofHeader.typ, 'dpop+jwt');
assert.equal(proofHeader.jwk.kty, 'EC');
assert.equal(proofPayload.htm, 'POST');
assert.equal(proofPayload.htu, 'https://sts.cn-north-4.myhuaweicloud.com/v1/oauth2/tokens');
assert.equal(Buffer.from(ps, 'base64url').length, 64);
const authUrl = buildAuthorizeUrl({ codeChallenge: pkce.codeChallenge, ticketId: 'tid', port: 43123 });
assert.match(authUrl, /^https:\/\/codearts\.huaweicloud\.com\/portal\/authorize\?/);
assert.match(authUrl, /code_challenge_method=SHA-256/);
assert.match(authUrl, /client_id=codearts/);
assert.match(authUrl, /port=43123/);
assert.equal(extractCodeFromCallback('http://127.0.0.1:43123/oauth/callback?code=abc123'), 'abc123');
assert.equal(extractCodeFromCallback('abcdefgh12345678'), 'abcdefgh12345678');
const tokenFields = tokenToCredential({
  user_id: 'u1',
  user_name: 'tester',
  domain_id: 'd1',
  refresh_token: 'rt1',
  credentials: { access_key_id: 'AK1', secret_access_key: 'SK1', security_token: 'STS1', expiration: new Date(Date.now() + 7200000).toISOString() },
});
assert.equal(tokenFields.accessKeyId, 'AK1');
assert.equal(tokenFields.securityToken, 'STS1');
assert.equal(tokenFields.refreshToken, 'rt1');
assert.ok(tokenFields.expiresAt > Date.now());

const cookieJson = JSON.stringify([
  { domain: '.huaweicloud.com', hostOnly: false, httpOnly: true, name: 'masked_user', path: '/', secure: true, session: true, value: 'v****2010' },
  { domain: '.huaweicloud.com', hostOnly: false, httpOnly: false, name: 'SessionID', path: '/', secure: false, session: true, value: '22934d20-8ec0-4544-9d28-8fe69b23ff3c' },
  { domain: 'devcloud.cn-north-4.huaweicloud.com', hostOnly: true, httpOnly: false, name: 'HWWAFSESID', path: '/', secure: false, session: true, value: 'a63c573cc0c4541855' },
]);
const parsedCookies = parseCookieExport(cookieJson);
assert.equal(parsedCookies.length, 3);
assert.equal(parsedCookies[0].name, 'masked_user');
assert.equal(parseCookieExport(JSON.stringify({ cookies: parsedCookies })).length, 3);
const netNetscape = parseCookieExport('.huaweicloud.com\tTRUE\t/\tTRUE\t1829814387\tmasked_phone\t189****6066');
assert.equal(netNetscape.length, 1);
assert.equal(netNetscape[0].name, 'masked_phone');
const cookieSession = normalizeCookieSession(cookieJson);
assert.ok(cookieSession.id.startsWith('codearts-web-'));
assert.equal(cookieSession.userName, 'v****2010');
assert.equal(cookieSession.webCookies.length, 3);
assert.equal(cookieSession.accessKeyId, '');

assert.equal(safeErrorMessage(new Error('Authorization: Bearer eyJhbGciOiJIUzI1NiJ9.aaa.bbb')), 'Authorization: [redacted] [redacted-jwt]');

// 3. Credits deduplication & 7-day absolute expireAt
const now = 1796000000000;
const client = new CodeArtsUpstreamClient({ get: () => cred }, { clockNow: () => now });
const dedupRows = client.creditRows({
  end_date: new Date(now + 3 * 86400000).toISOString().slice(0, 10),
  metrics: [
    { name: 'usageBasicPackageCredit', show: true, package_credit_remain: 100, package_credit_amount: 200, package_credit_used: 100 },
    { name: 'usageBonusPackageCredit', show: true, package_credit_remain: 50, package_credit_amount: 50, package_credit_used: 0 },
    { name: 'usageTotalPackageCredit', show: true, package_credit_remain: 150, package_credit_amount: 250, package_credit_used: 100 },
  ],
});
assert.equal(dedupRows.length, 2);
assert.ok(dedupRows.every(r => r.expireAt > now && r.expireAt <= now + 7 * 86400000));
const expRows = client.creditRows({ package_credit_remain: 80, package_credit_expiring_amount: 30 });
assert.equal(expRows.length, 1);
assert.equal(expRows[0].expireAt, now + 7 * 86400000 - 60000);

// 4. Chat payload hygiene & loopback guards
const built = buildUpstreamPayload({
  model: 'DeepSeek-V3.2',
  max_tokens: 100,
  reasoning_effort: 'off',
  tools: [{ type: 'function', function: { name: 'a'.repeat(80), parameters: {} } }],
  tool_choice: { type: 'function', function: { name: 'x' } },
  messages: [
    { role: 'assistant', content: [{ type: 'thinking', text: 'secret' }, { type: 'text', text: 'hi' }], reasoning_content: 'old' },
    { role: 'user', content: 'hello' },
  ],
}, { maxOutputTokens: 8192 });
assert.equal(built.stream, true);
assert.equal(built.stream_options.include_usage, true);
assert.equal(built.max_tokens, 1124);
assert.equal(built.reasoning_effort, 'none'); // 上游只认 none，'off' 在签名前归一
assert.equal(built.tool_choice, 'required');
assert.ok(built.tools[0].function.name.length <= 64);
assert.equal(built.messages[0].reasoning_content, undefined);
assert.equal(built.messages[0].content.length, 1);
assert.match(deriveSessionId('chat-abc'), /^[0-9a-f]{32}$/);
assert.equal(deriveSessionId('chat-abc'), deriveSessionId('chat-abc'));
assert.notEqual(deriveSessionId('chat-abc'), deriveSessionId('chat-abd'));
// 4b. Reasoning effort plumbing: composer -> wire, and the capability the composer menu reads
const { normalizeEffortId, REASONING_EFFORT_IDS, CodeArtsAdapter } = await import(pathToFileURL(resolve(base, 'lib/index.js')).href);
assert.deepEqual([...REASONING_EFFORT_IDS], ['none', 'minimal', 'low', 'medium', 'high', 'xhigh', 'max']);
assert.equal(normalizeEffortId('off'), 'none');
assert.equal(normalizeEffortId('XHigh'), 'xhigh');
assert.equal(normalizeEffortId('extra-high'), 'xhigh');
assert.equal(normalizeEffortId('bogus'), '');
const effortBuilt = buildUpstreamPayload({
  model: 'GLM-5.2',
  reasoningEffort: 'high',
  maxTokens: 4096,
  provider: 'codearts',
  chatId: 'chat-1',
  sessionId: 'sess-1',
  signal: new AbortController().signal,
  messages: [{ role: 'user', content: 'hi' }],
}, { maxOutputTokens: 8192 });
assert.equal(effortBuilt.reasoning_effort, 'high');
assert.equal(effortBuilt.reasoningEffort, undefined);
assert.equal(effortBuilt.max_tokens, 4096);
assert.equal(effortBuilt.maxTokens, undefined);
for (const key of ['provider', 'chatId', 'sessionId', 'signal']) assert.equal(effortBuilt[key], undefined, key + ' must not reach the wire');
const thinkingOff = buildUpstreamPayload({ model: 'm', enable_thinking: false, reasoning_effort: 'high', messages: [{ role: 'user', content: 'hi' }] }, { maxOutputTokens: 8192 });
assert.equal(thinkingOff.reasoning_effort, undefined);
assert.equal(thinkingOff.enable_thinking, undefined);
const adapterForInfo = new CodeArtsAdapter({}, { getPreferences: () => ({ defaultEfforts: { 'glm-5.2': 'off' } }) });
const info = adapterForInfo.decorateModel({ id: 'glm-5.2', name: 'GLM-5.2', supportsImages: true, contextWindow: 202752, maxOutputTokens: 65536 });
assert.equal(info.provider, 'codearts');
assert.equal(info.context.contextWindow, 202752);
assert.equal(info.defaultMaxTokens, 65536);
assert.deepEqual(info.inputModalities, ['text', 'image']);
assert.deepEqual(info.reasoning.efforts.map(e => e.id), ['none', 'minimal', 'low', 'medium', 'high', 'xhigh', 'max']);
assert.equal(info.reasoning.defaultEffort, 'none');
assert.equal(adapterForInfo.decorateModel({ id: 'x', name: 'X', supportsImages: false }).reasoning.defaultEffort, undefined);
// resolveModel 必须让装饰结果盖住上游原始行，否则宿主读到的还是“没有档位、没有图片开关”的模型。
const rawOnlyClient = { models: [{ id: 'glm-5.2', name: 'GLM-5.2', contextWindow: 202752, maxOutputTokens: 65536, supportsImages: true, providerModel: 'glm-5.2' }] };
const resolveAdapter = new CodeArtsAdapter(rawOnlyClient, { getPreferences: () => ({ imageSelectionExplicit: true, imageModelIds: [] }) });
const resolvedInfo = await resolveAdapter.resolveModel('codearts', 'GLM-5.2');
assert.equal(resolvedInfo.id, 'glm-5.2');
assert.equal(resolvedInfo.reasoning.efforts.length, 7);
assert.deepEqual(resolvedInfo.inputModalities, ['text']);
assert.equal(resolvedInfo.context.contextWindow, 202752);

assert.equal(hostIsLoopback('127.0.0.1:56294'), true);
assert.equal(hostIsLoopback('evil.example.com'), false);
assert.equal(originIsLoopback('http://localhost:3000'), true);
assert.equal(originIsLoopback('https://evil.example.com'), false);

const card = readFileSync(resolve(base, 'src/client/CodeArtsCard.tsx'), 'utf8');
assert.match(card, /function readCachedSnapshot/);
assert.match(card, /function writeCachedSnapshot/);
assert.match(card, /apiFetch<CodeArtsSnapshot>\('\/snapshot'\)/);
assert.match(card, /snapshot\?detail=1/);
assert.ok(card.indexOf("'/snapshot'") < card.indexOf('snapshot?detail=1'), 'fast snapshot must be requested before detail snapshot');
assert.match(upstreamSrc, /welfareCampaigns\(force = false(, options)?\s*=|welfareCampaigns\(force = false/);
assert.match(upstreamSrc, /welfareCache/);
const indexSrc = readFileSync(resolve(base, 'src/index.ts'), 'utf8');
assert.match(indexSrc, /runDetailFetch/);
assert.match(indexSrc, /Promise\.allSettled\(/);
assert.match(indexSrc, /snapshotMs: Date\.now\(\) - startedAtMs/);

const clientEntry = readFileSync(resolve(base, 'src/client/index.tsx'), 'utf8');
const capabilitiesPanelSrc = readFileSync(resolve(base, 'src/client/CapabilitiesPanel.tsx'), 'utf8');
const accountPanelSrc = readFileSync(resolve(base, 'src/client/AccountPanel.tsx'), 'utf8');
const diagPanelSrc = readFileSync(resolve(base, 'src/client/DiagPanel.tsx'), 'utf8');
assert.match(clientEntry, /name:\s*'main'[\s\S]*?key:\s*PANEL_ID/);
assert.match(clientEntry, /name:\s*'sidebar\.panellist'/);

// Regression: duplicate case-insensitive headers must be deduplicated before signing (avoid APIG.0301)
const dupSigned = signRequest(
  'GET',
  'https://snap-access.cn-north-4.myhuaweicloud.com/v1/ops/delivery?channel=IDE',
  [['X-Language', 'en-us'], ['X-Sdk-Date', '20261201T000000Z'], ['x-language', 'zh-cn']],
  '',
  cred,
  false,
);
const singleSigned = signRequest(
  'GET',
  'https://snap-access.cn-north-4.myhuaweicloud.com/v1/ops/delivery?channel=IDE',
  [['x-language', 'zh-cn'], ['X-Sdk-Date', '20261201T000000Z']],
  '',
  cred,
  false,
);
assert.equal(dupSigned.filter(([k]) => k.toLowerCase() === 'x-language').length, 1);
assert.equal(Object.fromEntries(dupSigned).Authorization, Object.fromEntries(singleSigned).Authorization);

// Regression: welfareCampaigns() via signedFetch must not emit duplicate x-language in SignedHeaders
{
  const savedFetch = globalThis.fetch;
  let capturedAuth = '';
  let capturedLang = '';
  globalThis.fetch = async (_url, init) => {
    const h = new Headers(init.headers);
    capturedAuth = h.get('authorization') ?? '';
    capturedLang = h.get('x-language') ?? '';
    return new Response(JSON.stringify({ code: 0, message: 'ok', data: { items: [{ campaignId: 1, title: 'T', claimable: true }] } }), { status: 200 });
  };
  try {
    const fakeStore = { ensure: async () => cred, canRefresh: () => false };
    const fakeClient = new CodeArtsUpstreamClient(fakeStore, { clockNow: () => 1_700_000_000_000 });
    const welfare = await fakeClient.welfareCampaigns(true);
    assert.equal(welfare.length, 1);
    assert.equal(capturedLang, 'zh-cn');
    const sh = capturedAuth.match(/SignedHeaders=([^,]+)/)?.[1] ?? '';
    assert.equal(sh.split(';').filter(x => x === 'x-language').length, 1);
  } finally {
    globalThis.fetch = savedFetch;
  }
}

// Regression: compact all-accounts list (no <select>) and credits popover
assert.doesNotMatch(accountPanelSrc, /<select[\s>]/);
assert.match(accountPanelSrc, /createPortal/);
for (const label of ['总积分', '积分', '套餐积分', '基础包积分', '按需付费积分', '赠送积分']) {
  assert.ok(accountPanelSrc.includes(label), 'missing popover label: ' + label);
}

// Regression: model drag order sorting & ModelsPanel DnD wiring
{
  const { sortModelsByOrder } = await import('../lib/index.js');
  assert.equal(typeof sortModelsByOrder, 'function');
  const libIndexJs = readFileSync(resolve(base, 'lib/index.js'), 'utf8');
  assert.match(libIndexJs, /shimTokenConfigured:[\s\S]{0,120}modelOrder:/, 'lib/index.js must return modelOrder in capabilitiesFromConfig');
  const sorted = sortModelsByOrder([{ id: 'a' }, { id: 'b' }, { id: 'c' }], ['c', 'a']);
  assert.deepEqual(sorted.map(m => m.id), ['c', 'a', 'b']);
  const modelsPanelSrc = readFileSync(resolve(base, 'src/client/ModelsPanel.tsx'), 'utf8');
  assert.match(modelsPanelSrc, /draggable=/);
  assert.match(modelsPanelSrc, /onDragStart=/);
  assert.match(modelsPanelSrc, /onDrop=/);
  assert.match(modelsPanelSrc, /dsm-codearts-drag-handle/);
  assert.match(modelsPanelSrc, /modelOrder/);
  const clientJs = readFileSync(resolve(base, 'lib/client.js'), 'utf8');
  assert.match(clientJs, /dsm-codearts-drag-handle/);
  assert.match(clientJs, /modelOrder/);
}


// Multi-account failover & rotation pool tests (autoclaw / loomy pattern)
{
  const { classifyPoolFailure, CodeArtsPool } = await import('../lib/index.js');
  assert.equal(typeof classifyPoolFailure, 'function');
  assert.equal(typeof CodeArtsPool, 'function');

  assert.equal(classifyPoolFailure(new Error('codearts_concurrency_limited'), 429).kind, 'concurrency-limited');
  assert.equal(classifyPoolFailure(new Error('too many requests'), 429).kind, 'rate-limited');
  assert.equal(classifyPoolFailure(new Error('insufficient quota'), 402).kind, 'out-of-credit');
  assert.equal(classifyPoolFailure(new Error('APIG.0301 decrypt token fail'), 401).kind, 'auth-error');
  assert.equal(classifyPoolFailure(new Error('model busy'), 503).kind, 'model-busy');
  assert.equal(classifyPoolFailure(new Error('STS5.1804 expired'), 400).kind, 'hard-rejected');

  let now = 1_764_550_000_000; // 2025-12-01 Asia/Shanghai
  const accA = { id: 'acc-a', accessKeyId: 'AK_A', secretAccessKey: 'SK_A', expiresAt: now + 3_600_000 };
  const accB = { id: 'acc-b', accessKeyId: 'AK_B', secretAccessKey: 'SK_B', expiresAt: now + 3_600_000 };
  const accC = { id: 'acc-c', accessKeyId: 'AK_C', secretAccessKey: 'SK_C', expiresAt: now + 3_600_000 };
  const poolCfg = {
    poolFailoverEnabled: false,
    poolRotationStrategy: 'priority',
    poolOrder: ['acc-b', 'acc-a', 'acc-c'],
    poolExcludedIds: [],
  };
  let revivedCalled = 0;
  const fakeStore = {
    accounts: [accA, accB, accC],
    cooldownUntil: new Map(),
    usedStreak: new Map(),
    getActiveId: () => 'acc-a',
    canRefresh: () => true,
    reviveAndMaintainAll: async () => {
      revivedCalled += 1;
      return [{ id: 'acc-a', ok: true, action: 'ok' }];
    },
  };
  const fakeClient = {
    usageForAllAccounts: async () => ({ activeCredits: null, summary: {} }),
    getCachedUsage: () => undefined,
  };
  const pool = new CodeArtsPool({
    store: fakeStore,
    client: fakeClient,
    getPoolConfig: () => poolCfg,
    clockNow: () => now,
  });

  // Disabled -> active account only
  assert.deepEqual(pool.selectCandidates({ modelId: 'GLM-5.2' }).map(a => a.id), ['acc-a']);

  // Priority ordering respects poolOrder
  poolCfg.poolFailoverEnabled = true;
  assert.deepEqual(pool.selectCandidates({ modelId: 'GLM-5.2' }).map(a => a.id), ['acc-b', 'acc-a', 'acc-c']);

  // Excluded account omitted when other members exist
  poolCfg.poolExcludedIds = ['acc-c'];
  assert.deepEqual(pool.selectCandidates({ modelId: 'GLM-5.2' }).map(a => a.id), ['acc-b', 'acc-a']);
  poolCfg.poolExcludedIds = [];

  // Round-robin advances cursor across healthy members; advanceCursor:false / skipRotation:true preserve cursor
  poolCfg.poolRotationStrategy = 'round-robin';
  assert.deepEqual(pool.selectCandidates({ modelId: 'GLM-5.2' }).map(a => a.id), ['acc-b', 'acc-a', 'acc-c']);
  assert.deepEqual(pool.selectCandidates({ modelId: 'GLM-5.2', advanceCursor: false }).map(a => a.id), ['acc-a', 'acc-c', 'acc-b']);
  assert.deepEqual(pool.selectCandidates({ modelId: 'GLM-5.2', skipRotation: true }).map(a => a.id), ['acc-b', 'acc-a', 'acc-c']);
  assert.deepEqual(pool.selectCandidates({ modelId: 'GLM-5.2' }).map(a => a.id), ['acc-a', 'acc-c', 'acc-b']);
  assert.deepEqual(pool.selectCandidates({ modelId: 'GLM-5.2' }).map(a => a.id), ['acc-c', 'acc-b', 'acc-a']);

  // Model-busy cools only that model on acc-b
  poolCfg.poolRotationStrategy = 'priority';
  pool.recordFailure('acc-b', 'GLM-5.2', new Error('busy'), 503);
  assert.equal(pool.evaluateAccount(accB, 'GLM-5.2').state, 'cooling');
  assert.equal(pool.evaluateAccount(accB, 'qwen3-coder-plus').state, 'healthy');
  assert.deepEqual(pool.selectCandidates({ modelId: 'GLM-5.2' }).map(a => a.id), ['acc-a', 'acc-c', 'acc-b']);
  assert.deepEqual(pool.selectCandidates({ modelId: 'qwen3-coder-plus' }).map(a => a.id), ['acc-b', 'acc-a', 'acc-c']);

  // 2-strike auth rejection: 1st 401 cools, 2nd 401 rejects
  const r1 = pool.recordFailure('acc-c', 'GLM-5.2', new Error('APIG.0301'), 401);
  assert.equal(r1.kind, 'auth-suspect');
  assert.equal(pool.evaluateAccount(accC, 'GLM-5.2').state, 'cooling');
  const r2 = pool.recordFailure('acc-c', 'GLM-5.2', new Error('APIG.0301'), 401);
  assert.equal(r2.kind, 'rejected');
  assert.equal(pool.evaluateAccount(accC, 'GLM-5.2').state, 'rejected');

  // Out-of-credit resets at next Beijing midnight
  pool.syncUsage('acc-a', { isCreditPackage: true, available: 0, totalCredit: 100 });
  assert.equal(pool.evaluateAccount(accA).state, 'out-of-credit');
  now += 24 * 60 * 60 * 1000;
  assert.equal(pool.evaluateAccount(accA).state, 'healthy');

  // Sweep refreshes and clears rejected if refresh succeeds
  const sweepOut = await pool.sweep();
  assert.equal(revivedCalled, 1);
  assert.ok(sweepOut.summary.lastSweepAtMs > 0);

  // Client UI wiring assertions
  assert.doesNotMatch(accountPanelSrc, /<select[\s>]/);
  for (const needle of ['/pool/save', '/pool/sweep', '/pool/reset', '多账号故障转移池', 'Round-Robin']) {
    assert.ok(
      accountPanelSrc.includes(needle) || readFileSync(resolve(base, 'src/client/CapabilitiesPanel.tsx'), 'utf8').includes(needle),
      'missing pool UI control: ' + needle,
    );
  }
  const diagSrc = readFileSync(resolve(base, 'src/client/DiagPanel.tsx'), 'utf8');
  assert.match(diagSrc, /snapshot\.pool/);
}


// End-to-end CodeArtsAdapter.stream() failover + ensure() + post-visible guard test
{
  const { CodeArtsAdapter, CodeArtsPool } = await import('../lib/index.js');
  let mode = 'failover';
  const seenAuthHeaders = [];
  const server = createServer((req, res) => {
    const auth = String(req.headers['authorization'] || '');
    seenAuthHeaders.push(auth);
    const chunks = [];
    req.on('data', c => chunks.push(c));
    req.on('end', () => {
      if (mode === 'failover') {
        if (auth.includes('Access=AK_A')) {
          res.statusCode = 429;
          res.setHeader('Content-Type', 'application/json');
          res.end(JSON.stringify({ error: { code: 'codearts_concurrency_limited' } }));
          return;
        }
        res.statusCode = 200;
        res.setHeader('Content-Type', 'text/event-stream');
        res.end('data: {"choices":[{"delta":{"content":"ok-from-B"}}]}\n\ndata: [DONE]\n\n');
        return;
      }
      // post-visible abort test: emit visible text then abruptly drop before [DONE]
      res.statusCode = 200;
      res.setHeader('Content-Type', 'text/event-stream');
      res.write('data: {"choices":[{"delta":{"content":"partial-A"}}]}\n\n');
      res.end();
    });
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  try {
    const port = server.address().port;
    const now = Date.now();
    const accA = { id: 'acc-a', accessKeyId: 'AK_A', secretAccessKey: 'SK_A', expiresAt: now + 3_600_000 };
    const accB = { id: 'acc-b', accessKeyId: 'AK_B', secretAccessKey: 'SK_B', expiresAt: now + 3_600_000 };
    const ensuredIds = [];
    const store = {
      accounts: [accA, accB],
      cooldownUntil: new Map(),
      usedStreak: new Map(),
      getActiveId: () => 'acc-a',
      canRefresh: () => false,
      ensure: async (id) => {
        ensuredIds.push(id);
        return id === 'acc-b' ? accB : accA;
      },
      orderedAccounts: () => [accA, accB],
    };
    const client = {
      baseUrl: 'http://127.0.0.1:' + port,
      store,
      models: [{ id: 'GLM-5.2', name: 'GLM-5.2', contextWindow: 202752, maxOutputTokens: 65536 }],
      listModels: async () => client.models,
      openSession: async () => 'sess-1',
      closeSession: async () => {},
    };
    const cfg = { poolFailoverEnabled: true, poolRotationStrategy: 'priority', poolOrder: ['acc-a', 'acc-b'], poolExcludedIds: [] };
    const pool = new CodeArtsPool({ store, client, getPoolConfig: () => cfg });
    const adapter = new CodeArtsAdapter(client, { getPreferences: () => cfg, pool });

    const outChunks = [];
    for await (const c of adapter.stream({ model: 'GLM-5.2', messages: [{ role: 'user', content: 'hi' }] })) {
      outChunks.push(c);
    }
    assert.deepEqual(ensuredIds, ['acc-a', 'acc-b']);
    assert.equal(outChunks.find(c => c.type === 'text')?.text, 'ok-from-B');
    assert.equal(pool.summary().failoverCount, 1);
    assert.equal(pool.evaluateAccount(accA).state, 'cooling');

    // Post-visible mid-stream drop must throw immediately without failing over to another account
    mode = 'midstream-drop';
    pool.resetRuntime();
    seenAuthHeaders.length = 0;
    let threw = false;
    const partial = [];
    try {
      for await (const c of adapter.stream({ model: 'GLM-5.2', messages: [{ role: 'user', content: 'hi' }] })) {
        partial.push(c);
      }
    } catch (err) {
      threw = /\[DONE\]/.test(err.message);
    }
    assert.ok(threw, 'expected [DONE] interruption error');
    assert.equal(partial.find(c => c.type === 'text')?.text, 'partial-A');
    assert.equal(seenAuthHeaders.length, 1, 'must NOT failover after yielding visible content');
  } finally {
    await new Promise(resolve => server.close(resolve));
  }
}


// Credit expiry scheduling (by earliest expireAt, AutoClaw pattern)
{
  const { CodeArtsPool, CodeArtsUpstreamClient } = await import('../lib/index.js');
  const baseNow = 1_764_590_000_000;
  const savedFetch = globalThis.fetch;
  try {
    const client = new CodeArtsUpstreamClient({ get: () => cred }, { clockNow: () => baseNow });
    const endDateStr = new Date(baseNow + 20 * 86400000).toISOString().slice(0, 10);
    const usageA = {
      available: 400,
      availableView: '400',
      planName: 'Pro',
      totalCredit: 500,
      usedCredit: 100,
      resetDate: endDateStr,
      source: 'statistics',
      credits: [
        { name: '7日即将到期积分', remain: 80, startAt: baseNow, expireAt: baseNow + 2 * 86400000, total: 80, used: 0, unit: 'credits' },
      ],
      sources: [],
      wallets: [],
    };
    const rowsA = client.creditRows({
      end_date: endDateStr,
      package_credit_remain: 400,
      package_credit_expiring_amount: 80,
      metrics: [{ name: 'usageBasicPackageCredit', show: true, package_credit_remain: 400, package_credit_amount: 500, package_credit_used: 100 }],
    }, baseNow);
    assert.equal(rowsA.length, 2);
    const soonRow = rowsA.find(r => r.name === '即将到期积分');
    assert.ok(soonRow, 'expected 7-day expiring row');
    assert.equal(soonRow.expireAt, baseNow + 7 * 86400000 - 60000);

    // usageForAllAccounts picks earliest scheduleExpireAt and breaks estimated 10s ties by expiringAmount
    const acc1 = { id: 'exp-1', userName: 'Early', accessKeyId: 'AK1', secretAccessKey: 'SK1', expiresAt: baseNow + 3600000 };
    const acc2 = { id: 'exp-2', userName: 'Later', accessKeyId: 'AK2', secretAccessKey: 'SK2', expiresAt: baseNow + 3600000 };
    const acc3 = { id: 'exp-3', userName: 'Zero', accessKeyId: 'AK3', secretAccessKey: 'SK3', expiresAt: baseNow + 3600000 };
    const fakeStore = {
      accounts: [acc2, acc1, acc3],
      cooldownUntil: new Map(),
      usedStreak: new Map(),
      getActiveId: () => 'exp-2',
      canRefresh: () => false,
      ensure: async (id) => fakeStore.accounts.find(a => a.id === id),
    };
    const fakeClient = new CodeArtsUpstreamClient(fakeStore, { clockNow: () => baseNow });
    const statsByAk = new Map([
      ['AK1', {
        end_date: new Date(baseNow + 20 * 86400000).toISOString().slice(0, 10),
        package_credit_remain: 400,
        package_credit_expiring_amount: 80,
        creditBatches: [{ name: '7日活动积分', remain: 80, expireAt: baseNow + 2 * 86400000 }],
        metrics: [{ name: 'usageBasicPackageCredit', show: true, package_credit_remain: 400, package_credit_amount: 500, package_credit_used: 100 }],
      }],
      ['AK2', {
        end_date: new Date(baseNow + 15 * 86400000).toISOString().slice(0, 10),
        package_credit_remain: 900,
        package_credit_expiring_amount: 0,
        metrics: [{ name: 'usageBasicPackageCredit', show: true, package_credit_remain: 900, package_credit_amount: 1000, package_credit_used: 100 }],
      }],
      ['AK3', {
        end_date: new Date(baseNow + 5 * 86400000).toISOString().slice(0, 10),
        package_credit_remain: 0,
        package_credit_expiring_amount: 0,
        metrics: [{ name: 'usageBasicPackageCredit', show: true, package_credit_remain: 0, package_credit_amount: 100, package_credit_used: 100 }],
      }],
    ]);
    fakeClient.signedFetch = async (_path, _init, opts) => {
      const ak = opts?.credential?.accessKeyId;
      return new Response(JSON.stringify(statsByAk.get(ak) ?? {}), { status: 200 });
    };
    const allRes = await fakeClient.usageForAllAccounts(true);
    assert.equal(allRes.summary.scheduleNearestAccountId, 'exp-1');
    assert.equal(allRes.summary.scheduleNearestExpireAt, baseNow + 2 * 86400000);
    assert.equal(allRes.summary.nearestAccountId, 'exp-1');

    // Pool prioritizeExpiring sorts positive credits by earliest scheduleExpireAt, zero-credit last
    const cfg = {
      poolFailoverEnabled: true,
      poolRotationStrategy: 'priority',
      poolPrioritizeExpiring: true,
      poolOrder: ['exp-2', 'exp-3', 'exp-1'],
      poolExcludedIds: [],
    };
    const pool = new CodeArtsPool({ store: fakeStore, client: fakeClient, getPoolConfig: () => cfg, clockNow: () => baseNow });
    assert.deepEqual(pool.selectCandidates({ modelId: 'GLM-5.2' }).map(a => a.id), ['exp-1', 'exp-2', 'exp-3']);
    assert.equal(pool.summary().prioritizeExpiring, true);
    assert.equal(pool.summary().nearestAccountId, 'exp-1');

    // Estimated 10s tie-breaker prefers larger expiring batch amount (120 > 80)
    fakeClient.usageCache.set('exp-1', {
      atMs: baseNow,
      credits: {
        ...fakeClient.getCachedUsage('exp-1').credits,
        scheduleExpireAt: baseNow + 7 * 86400000 - 60000,
        nearestExpireAt: baseNow + 7 * 86400000 - 60000,
        expiring7dAmount: 80,
        nearestBatchAmount: 80,
        batches: [{ name: '7日到期', remain: 80, expireAt: baseNow + 7 * 86400000 - 60000, within7d: true, estimated: true }],
      },
    });
    fakeClient.usageCache.set('exp-2', {
      atMs: baseNow,
      credits: {
        ...fakeClient.getCachedUsage('exp-2').credits,
        scheduleExpireAt: baseNow + 7 * 86400000 - 59990,
        nearestExpireAt: baseNow + 7 * 86400000 - 59990,
        expiring7dAmount: 120,
        nearestBatchAmount: 120,
        batches: [{ name: '7日到期', remain: 120, expireAt: baseNow + 7 * 86400000 - 59990, within7d: true, estimated: true }],
      },
    });
    assert.deepEqual(pool.selectCandidates({ modelId: 'GLM-5.2' }).map(a => a.id), ['exp-2', 'exp-1', 'exp-3']);
    assert.equal(pool.summary().nearestAccountId, 'exp-2');

    // Turning off prioritizeExpiring restores poolOrder priority
    cfg.poolPrioritizeExpiring = false;
    assert.deepEqual(pool.selectCandidates({ modelId: 'GLM-5.2' }).map(a => a.id), ['exp-2', 'exp-3', 'exp-1']);
    pool.syncUsage('exp-3', fakeClient.getCachedUsage('exp-3').credits);
    assert.deepEqual(pool.selectCandidates({ modelId: 'GLM-5.2' }).map(a => a.id), ['exp-2', 'exp-1', 'exp-3']);
    cfg.poolOrder = ['exp-1', 'exp-2', 'exp-3'];
    assert.deepEqual(pool.selectCandidates({ modelId: 'GLM-5.2' }).map(a => a.id), ['exp-1', 'exp-2', 'exp-3']);
    cfg.poolPrioritizeExpiring = true;
    // Now with prioritizeExpiring=true, exp-2 (120 expiring) beats exp-1 (80 expiring) despite poolOrder
    assert.deepEqual(pool.selectCandidates({ modelId: 'GLM-5.2' }).map(a => a.id), ['exp-2', 'exp-1', 'exp-3']);

  } finally {
    globalThis.fetch = savedFetch;
  }

  // Client UI wiring for expiry scheduling
  const accUi = readFileSync(resolve(base, 'src/client/AccountPanel.tsx'), 'utf8');
  const compUi = readFileSync(resolve(base, 'src/client/ComposerCredits.tsx'), 'utf8');
  const capUi = readFileSync(resolve(base, 'src/client/CapabilitiesPanel.tsx'), 'utf8');
  assert.doesNotMatch(accUi, /<select[s>]/);
  for (const label of ['优先消耗最先到期积分的账号', '按到期顺序排', '到期排期队列', '最先到期']) {
    assert.ok(accUi.includes(label), 'missing AccountPanel expiry UI: ' + label);
  }
  assert.ok(compUi.includes('最先到期'), 'missing ComposerCredits expiry UI');
  assert.ok(capUi.includes('poolPrioritizeExpiring'), 'missing CapabilitiesPanel poolPrioritizeExpiring');

  // Floating top-right Toast wiring (no inline flow-shifting feedback banners in panels)
  const cardUi = readFileSync(resolve(base, 'src/client/CodeArtsCard.tsx'), 'utf8');
  const modUi = readFileSync(resolve(base, 'src/client/ModelsPanel.tsx'), 'utf8');
  const stylesSrc = readFileSync(resolve(base, 'src/client/styles.ts'), 'utf8');
  assert.ok(cardUi.includes('createPortal'), 'CodeArtsCard should portal floating toast to document.body');
  assert.ok(cardUi.includes('dsm-codearts-toast-host'), 'CodeArtsCard should render floating toast host');
  assert.ok(cardUi.includes('onNotify={notify}'), 'CodeArtsCard should pass onNotify to sub-panels');
  assert.ok(stylesSrc.includes('dsm-codearts-toast-host{position:fixed;top:16px;right:20px'), 'styles.ts should define fixed top-right toast host');
  for (const [name, src] of [['AccountPanel', accUi], ['ModelsPanel', modUi], ['CapabilitiesPanel', capUi]]) {
    assert.ok(!src.includes('dsm-codearts-ok-banner'), name + ' must not render inline ok banner');
    assert.ok(!src.includes('dsm-codearts-error'), name + ' must not render inline error banner');
    assert.ok(src.includes('onNotify'), name + ' should emit feedback through onNotify');
  }
}

console.log('dsh-connect-codearts static and behavioral checks passed');
