import z from '@deepseek-ai/schemastery';
import { CodeArtsAdapter, handleLoopbackRequest } from './adapter.js';
import {
  BASE_URL,
  KEEP_ALIVE_INTERVAL_MS,
  name,
  normalizeEffortId,
  PLUGIN_VERSION,
  PROVIDER,
  PROVIDER_DISPLAY_NAME,
  REASONING_EFFORT_IDS,
  RESOURCE_URL,
  ROUTE_PREFIX,
  sortModelsByOrder,
} from './constants.js';
import { logInfo, readFailures, readLogs, recordFailure } from './logger.js';
import { readKeeperStatus, spawnKeeper, stopKeeper } from './keeper.js';
import { CodeArtsPool } from './pool.js';
import { CodeArtsCredentialStore, displayNameOf, identityOf, parseCookieExport, safeErrorMessage } from './store.js';
import { CodeArtsUsageLedger } from './usage-ledger.js';
import { CodeArtsUpstreamClient } from './upstream.js';
import {
  authorizeWithCookies,
  buildAuthorizeUrl,
  exchangeAuthorizationCode,
  extractCodeFromCallback,
  generateDpopKeyPair,
  generatePkcePair,
} from './oauth.js';
import { OAUTH_CLIENT_ID, OAUTH_STATE_TTL_MS } from './constants.js';
import { randomBytes } from 'node:crypto';

export const Config = z.object({
  enabled: z.boolean().default(true).description('Enable the CodeArts provider route').volatile(),
  baseUrl: z.string().default(BASE_URL).description('CodeArts gateway base URL').volatile(),
  apiBase: z.string().default(RESOURCE_URL).description('CodeArts resource API base URL').volatile(),
  showComposerCredits: z.boolean().default(true).description('Show a compact credit pill when credits are available').volatile(),
  composerDockPosition: z.string().default('composer').description('Where to show the composer credit pill: composer or dock').volatile(),
  pollIntervalSec: z.number().default(300).description('Credit status poll interval in seconds').volatile(),
  sidebarPanelEnabled: z.boolean().default(false).description('Show an independent CodeArts entry in the left sidebar').volatile(),
  iconStyle: z.string().default('color').description('Plugin icon style: color or mono').volatile(),
  stripHarnessIdentity: z.boolean().default(true).description('Avoid sending foreign agent identities to CodeArts').volatile(),
  poolFailoverEnabled: z.boolean().default(false).description('Try fallback saved accounts if active account stream fails').volatile(),
  poolRotationStrategy: z.string().default('priority').description('Multi-account rotation strategy: priority or round-robin').volatile(),
  poolPrioritizeExpiring: z.boolean().default(false).description('Prioritize accounts whose credits expire soonest').volatile(),
  poolOrder: z.array(z.string()).default([]).description('Explicit account priority order in pool').volatile(),
  poolExcludedIds: z.array(z.string()).default([]).description('Account IDs excluded from automatic pool rotation').volatile(),
  autoClaim: z.boolean().default(false).description('Automatically claim available welfare campaigns in the background').volatile(),
  keepAliveDaemon: z.boolean().default(false).description('Run a detached keeper process that renews refresh_token while DSH is closed').volatile(),
  sessionOpenCapability: z.string().default('').description('Optional host capability name used to open a CodeArts session').volatile(),
  sessionCloseCapability: z.string().default('').description('Optional host capability name used to close a CodeArts session').volatile(),
  credentialRefreshCapability: z.string().default('').description('Optional host capability name used to refresh CodeArts credentials').volatile(),
  shimToken: z.string().default('').description('Bearer token required by the loopback OpenAI-compatible shim').volatile(),
  visibleModelIds: z.array(z.string()).default([]).description('Explicit list of visible CodeArts model IDs').volatile(),
  modelOrder: z.array(z.string()).default([]).description('Explicit display order of CodeArts model IDs').volatile(),
  visibleModelsExplicit: z.boolean().default(false).description('Whether visibleModelIds has been explicitly configured').volatile(),
  imageModelIds: z.array(z.string()).default([]).description('Model IDs with image input enabled').volatile(),
  imageSelectionExplicit: z.boolean().default(false).description('Whether imageModelIds has been explicitly configured').volatile(),
  defaultEfforts: z.dict(z.string()).default({}).description('Per-model default reasoning effort').volatile(),
  contextOverrides: z.dict(z.number()).default({}).description('Per-model context window budget overrides').volatile(),
}).description('CodeArts connection settings');

export const inject = ['llm', 'settings'];
export { name };

function settingsNamespaceOf(ctx) {
  const id = ctx?.fiber?.entry?.options?.id;
  if (typeof id === 'string' && id !== '') return id;
  try {
    const row = ctx?.settings?.describe?.()?.find?.(item => String(item?.ns ?? '').includes('codearts'));
    if (row?.ns) return String(row.ns);
  } catch {}
  return name;
}

function unwrap(value) {
  if (value && typeof value === 'object' && typeof value.get === 'function') return unwrap(value.get());
  if (Array.isArray(value)) return value.map(unwrap);
  if (value && typeof value === 'object') {
    const out = {};
    for (const [key, item] of Object.entries(value)) out[key] = unwrap(item);
    return out;
  }
  return value;
}

function json(res, status, value) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.end(JSON.stringify(value));
}

async function readBody(req) {
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  if (chunks.length === 0) return {};
  return JSON.parse(Buffer.concat(chunks).toString('utf8'));
}

function queryParam(req, key) {
  try {
    const url = new URL(req.url ?? '/', 'http://127.0.0.1');
    return url.searchParams.get(key) ?? '';
  } catch {
    return '';
  }
}

function capabilitiesFromConfig(cfg) {
  const rawEfforts = cfg.defaultEfforts && typeof cfg.defaultEfforts === 'object' ? cfg.defaultEfforts : {};
  const defaultEfforts = {};
  for (const [k, v] of Object.entries(rawEfforts)) {
    if (typeof v === 'string' && v.trim() !== '') {
      const norm = v.trim().toLowerCase();
      defaultEfforts[k] = norm === 'none' ? 'off' : norm;
    }
  }
  const rawCtx = cfg.contextOverrides && typeof cfg.contextOverrides === 'object' ? cfg.contextOverrides : {};
  const contextOverrides = {};
  for (const [k, v] of Object.entries(rawCtx)) {
    const num = Number(v);
    if (Number.isFinite(num) && num > 0) contextOverrides[k] = Math.round(num);
  }
  return {
    showComposerCredits: cfg.showComposerCredits !== false,
    composerDockPosition: cfg.composerDockPosition === 'dock' ? 'dock' : 'composer',
    pollIntervalSec: typeof cfg.pollIntervalSec === 'number' && cfg.pollIntervalSec >= 30 ? cfg.pollIntervalSec : 300,
    sidebarPanelEnabled: cfg.sidebarPanelEnabled === true,
    iconStyle: cfg.iconStyle === 'mono' ? 'mono' : 'color',
    stripHarnessIdentity: cfg.stripHarnessIdentity !== false,
    poolFailoverEnabled: cfg.poolFailoverEnabled === true,
    poolRotationStrategy: cfg.poolRotationStrategy === 'round-robin' ? 'round-robin' : 'priority',
    poolPrioritizeExpiring: cfg.poolPrioritizeExpiring === true,
    poolOrder: Array.isArray(cfg.poolOrder) ? cfg.poolOrder.map(String).filter(Boolean) : [],
    poolExcludedIds: Array.isArray(cfg.poolExcludedIds) ? cfg.poolExcludedIds.map(String).filter(Boolean) : [],
    autoClaim: cfg.autoClaim === true,
    keepAliveDaemon: cfg.keepAliveDaemon === true,
    baseUrl: String(cfg.baseUrl || BASE_URL).replace(/\$/, ''),
    apiBase: String(cfg.apiBase || RESOURCE_URL).replace(/\$/, ''),
    sessionOpenCapability: String(cfg.sessionOpenCapability || ''),
    sessionCloseCapability: String(cfg.sessionCloseCapability || ''),
    credentialRefreshCapability: String(cfg.credentialRefreshCapability || ''),
    shimTokenConfigured: Boolean(cfg.shimToken || process.env.DSH_CODEARTS_SHIM_TOKEN),
    modelOrder: Array.isArray(cfg.modelOrder) ? cfg.modelOrder.map(String).filter(Boolean) : [],
    imageModelIds: Array.isArray(cfg.imageModelIds) ? cfg.imageModelIds.map(String) : [],
    defaultEfforts,
    contextOverrides,
  };
}

function toPublicModels(rawModels, caps) {
  const imageIds = caps.imageModelIds;
  return sortModelsByOrder(rawModels, caps.modelOrder).map(model => {
    const overrideCtx = caps.contextOverrides[model.id];
    const baseCtx = Number(model.contextWindow || 0);
    const contextWindow = typeof overrideCtx === 'number' && overrideCtx > 0
      ? (baseCtx > 0 ? Math.min(baseCtx, overrideCtx) : overrideCtx)
      : baseCtx;
    const defaultEffort = caps.defaultEfforts[model.id] ?? '';
    return {
      id: model.id,
      name: model.name || model.id,
      source: model.source || 'builtin',
      benefit: Boolean(model.benefit || model.source === 'benefit'),
      contextWindow,
      maxTokens: Number(model.maxOutputTokens || 0),
      vision: imageIds.length ? imageIds.includes(model.id) : Boolean(model.supportsImages),
      toolCall: model.supportsToolCall !== false,
      reasoning: true,
      efforts: [...REASONING_EFFORT_IDS],
      ...(normalizeEffortId(defaultEffort) ? { defaultEffort: normalizeEffortId(defaultEffort) } : {}),
      ...(model.description ? { description: model.description } : {}),
    };
  });
}

export function apply(ctx, initialConfig) {
  let config = unwrap(initialConfig ?? {});
  const settingsNs = settingsNamespaceOf(ctx);
  const store = new CodeArtsCredentialStore();
  const probeStore = new Map();
  const usageLedger = new CodeArtsUsageLedger();

  const getSettings = () => {
    try {
      return ctx?.get?.('settings') ?? ctx?.settings;
    } catch {
      return undefined;
    }
  };

  const readLiveConfig = () => {
    try {
      const settings = getSettings();
      const row = settings?.describe?.()?.find?.(item => item?.ns === settingsNs);
      if (row?.value && typeof row.value === 'object') {
        config = { ...config, ...unwrap(row.value) };
      }
    } catch {}
    return config;
  };

  const writeConfigPatch = async patch => {
    const next = { ...readLiveConfig(), ...patch };
    const settings = getSettings();
    if (typeof settings?.update === 'function') {
      await settings.update(settingsNs, patch);
    } else if (typeof settings?.mutate === 'function') {
      await settings.mutate(settingsNs, cur => ({ ...(cur && typeof cur === 'object' ? cur : {}), ...patch }), undefined);
    } else if (typeof settings?.set === 'function') {
      await settings.set(settingsNs, next);
    }
    config = next;
    return config;
  };

  const hostCall = async (capability, params) => {
    if (typeof capability !== 'string' || capability === '') return undefined;
    const host = ctx?.host ?? ctx?.runtime ?? globalThis;
    const invoke = host?.[capability] ?? host?.call?.(capability);
    if (typeof invoke !== 'function') return undefined;
    return invoke(params ?? {});
  };
  if (config.credentialRefreshCapability) {
    globalThis.__codeartsHostCredentialRefresh = params => hostCall(config.credentialRefreshCapability, params);
  }

  const client = new CodeArtsUpstreamClient(store, {
    baseUrl: config.baseUrl,
    apiBase: config.apiBase,
    clockNow: () => Date.now(),
    sessionOpen: () => hostCall(readLiveConfig().sessionOpenCapability, {}),
    sessionClose: () => hostCall(readLiveConfig().sessionCloseCapability, {}),
  });

  const getPreferences = () => {
    const live = readLiveConfig();
    return {
      enabled: live.enabled !== false,
      visibleModelIds: Array.isArray(live.visibleModelIds) ? live.visibleModelIds.map(String) : [],
      visibleModelsExplicit: live.visibleModelsExplicit === true,
      modelOrder: Array.isArray(live.modelOrder) ? live.modelOrder.map(String).filter(Boolean) : [],
      imageModelIds: Array.isArray(live.imageModelIds) ? live.imageModelIds.map(String) : [],
      imageSelectionExplicit: live.imageSelectionExplicit === true,
      defaultEfforts: capabilitiesFromConfig(live).defaultEfforts,
      contextOverrides: capabilitiesFromConfig(live).contextOverrides,
      poolFailoverEnabled: live.poolFailoverEnabled === true,
      poolRotationStrategy: live.poolRotationStrategy === 'round-robin' ? 'round-robin' : 'priority',
      poolPrioritizeExpiring: live.poolPrioritizeExpiring === true,
      poolOrder: Array.isArray(live.poolOrder) ? live.poolOrder.map(String).filter(Boolean) : [],
      poolExcludedIds: Array.isArray(live.poolExcludedIds) ? live.poolExcludedIds.map(String).filter(Boolean) : [],
    };
  };

  const pendingOAuth = new Map();
  const pruneOAuthState = () => {
    const now = Date.now();
    for (const [key, value] of pendingOAuth.entries()) {
      if (now - value.createdAt > OAUTH_STATE_TTL_MS) pendingOAuth.delete(key);
    }
  };

  const pool = new CodeArtsPool({
    store,
    client,
    getPoolConfig: () => getPreferences(),
    clockNow: () => Date.now(),
    log: logInfo,
  });

  const adapter = new CodeArtsAdapter(client, {
    stripHarnessIdentity: config.stripHarnessIdentity,
    getPreferences,
    usageLedger,
    pool,
  });
  const disposers = [];

  const refreshModelDiscovery = () => {
    try { ctx.llm?.refreshModelDiscovery?.(settingsNs); } catch {}
    try { ctx.emit?.('llm/models-updated', { provider: PROVIDER }); } catch {}
  };

  const refreshCatalogBackground = () => {
    if (!store.get()) return;
    void client.refreshModels()
      .then(() => {
        adapter.setModels(client.models);
        refreshModelDiscovery();
      })
      .catch(error => {
        recordFailure(error);
      });
  };

  const disposeHandle = handle => {
    try {
      if (typeof handle === 'function') handle();
      else handle?.dispose?.();
    } catch {}
  };

  let adapterHandle;
  if (config.enabled !== false && typeof ctx.llm?.registerAdapter === 'function') {
    adapterHandle = ctx.llm.registerAdapter([PROVIDER], adapter);
  } else if (config.enabled !== false && typeof ctx.llm?.register === 'function') {
    const dispose = ctx.llm.register(PROVIDER, adapter);
    if (typeof dispose === 'function') disposers.push(dispose);
  }
  disposers.push(() => disposeHandle(adapterHandle));

  let directoryHandle;
  if (typeof ctx.llm?.registerConfigurableProviders === 'function') {
    directoryHandle = ctx.llm.registerConfigurableProviders([{
      provider: PROVIDER,
      displayName: PROVIDER_DISPLAY_NAME,
      settingsNs,
      settingsPath: [],
      declared: false,
    }]);
  }
  disposers.push(() => disposeHandle(directoryHandle));

  let discoveryHandle;
  if (typeof ctx.llm?.registerModelDiscovery === 'function') {
    discoveryHandle = ctx.llm.registerModelDiscovery(settingsNs, async request => {
      const live = readLiveConfig();
      if (live.enabled === false) return [];
      if (request?.provider && request.provider !== PROVIDER) return [];
      if (store.get()) {
        await client.listModels();
      }
      const decorated = await adapter.listModels();
      return decorated.map(model => ({
        id: model.id,
        name: model.name,
        ...(model.contextWindow ? { contextWindow: model.contextWindow } : {}),
        ...(model.maxOutputTokens ? { maxTokens: model.maxOutputTokens } : {}),
        inputModalities: model.inputModalities,
        ...(model.benefit ? { badge: { text: '福利', tone: 'info' } } : {}),
      }));
    });
  }
  disposers.push(() => disposeHandle(discoveryHandle));

  const backfillIdentity = async (credentialOrId) => {
    try {
      const acc = typeof credentialOrId === 'string' ? store.findAccount(credentialOrId) : credentialOrId;
      if (!acc?.accessKeyId || !acc?.secretAccessKey) return;
      const info = await client.fetchCurrentUser(acc);
      if (info) store.updateAccountIdentity(acc.id || identityOf(acc), info);
    } catch {}
  };

  const saveOAuthCredential = async (tokenFields, pkce, dpopKeyPair, extra = {}) => {
    const saved = store.set({
      ...tokenFields,
      oauthContext: {
        pkcePair: { codeVerifier: pkce.codeVerifier, codeChallenge: pkce.codeChallenge, codeChallengeMethod: pkce.codeChallengeMethod },
        dpopKeyPair,
        clientId: tokenFields.clientId || OAUTH_CLIENT_ID,
        ...(extra.port ? { redirectPort: extra.port } : {}),
      },
      source: 'oauth-web',
    }, { source: 'oauth-web' });
    client.clearUsageCache();
    pool.resetRuntime(saved.identity);
    try { await backfillIdentity(saved.identity); } catch {}
    try { await client.refreshModels(true); adapter.setModels(client.models); } catch {}
    refreshModelDiscovery();
    logInfo('oauth credential saved:', saved.identity);
    return saved;
  };

  // ---- 保活与自动领取 ----
  let keepAliveTimer;
  let keepAliveRunning = false;

  const runAutoClaimSweep = async () => {
    const live = readLiveConfig();
    if (live.autoClaim !== true) return;
    const summary = client.welfareLedgerSummary();
    const now = Date.now();
    if (summary.todayAttempts >= summary.maxAttempts) return;
    if (summary.nextEligibleAtMs && now < summary.nextEligibleAtMs) return;
    const campaigns = await client.welfareCampaigns(true);
    const target = campaigns.find(item => item.claimable);
    if (!target) return;
    const outcome = await client.claim(target.id);
    logInfo('auto claim outcome:', target.campaignId, outcome);
    if (outcome === 'Confirmed') client.clearUsageCache();
  };

  const keepAliveLoop = async () => {
    if (keepAliveRunning) return;
    keepAliveRunning = true;
    try {
      const live = readLiveConfig();
      if (!store.get()) return;
      const keeper = readKeeperStatus(live.keepAliveDaemon === true);
      const results = await store.reviveAndMaintainAll({ skipStsRefresh: keeper.alive });
      const failed = results.filter(r => !r.ok);
      if (failed.length) recordFailure('keepalive: ' + failed.map(r => (r.id || '') + ' ' + (r.error || '')).join(' | ').slice(0, 400));
      const refreshed = results.filter(r => r.ok && r.action === 'refreshed');
      if (refreshed.length) {
        for (const item of refreshed) pool.resetRuntime(item.id);
        logInfo('keepalive refreshed accounts:', refreshed.map(r => r.id).join(','));
      }
      try { await runAutoClaimSweep(); } catch (error) { recordFailure(error); }
    } catch (error) {
      recordFailure(error);
    } finally {
      keepAliveRunning = false;
    }
  };

  const scheduleKeepAlive = () => {
    if (keepAliveTimer) return;
    keepAliveTimer = setTimeout(() => {
      keepAliveTimer = undefined;
      void keepAliveLoop().finally(() => scheduleKeepAlive());
    }, KEEP_ALIVE_INTERVAL_MS);
    keepAliveTimer.unref?.();
  };

  const setKeepAlive = async (enabled) => {
    await writeConfigPatch({ keepAliveDaemon: Boolean(enabled) });
    if (enabled) {
      const outcome = spawnKeeper();
      if (!outcome.ok) recordFailure('keeper spawn failed: ' + (outcome.reason || 'unknown'));
      else logInfo('keeper spawned pid:', outcome.pid);
    } else {
      stopKeeper();
      logInfo('keeper stopped');
    }
    scheduleKeepAlive();
    return readKeeperStatus(enabled);
  };

  let detailInflight = null;
  const runDetailFetch = force => {
    if (detailInflight) return detailInflight;
    detailInflight = Promise.allSettled([
      client.usageForAllAccounts(force).then(res => {
        for (const acc of store.accounts) {
          const id = acc.id || identityOf(acc);
          const cached = client.getCachedUsage(id);
          if (cached?.credits) pool.syncUsage(id, cached.credits);
        }
        return res;
      }),
      client.listModels(force).then(list => {
        adapter.setModels(client.models);
        return list;
      }),
      client.welfareCampaigns(force),
    ]).finally(() => { detailInflight = null; });
    return detailInflight;
  };

  let pendingKeeperToggle;

  const buildSnapshot = async (options = {}) => {
    const startedAtMs = Date.now();
    const live = readLiveConfig();
    const caps = capabilitiesFromConfig(live);
    const active = store.get();
    const activeId = active ? (active.id || identityOf(active)) : undefined;

    let credits;
    let creditsError;
    let creditsSummary;
    let campaigns = [];
    let campaignsError;

    if (active) {
      // 轻量路径：只读缓存汇总，不出网。
      let totalAvailable = 0;
      let loadedCount = 0;
      let totalQuota = 0;
      let totalUsed = 0;
      let totalExpiring7d = 0;
      let nearestExpireAtMs;
      let nearestAccountId;
      let nearestAccountName;
      let nearestBatchAmount;
      let scheduleNearestExpireAtMs;
      let scheduleNearestAccountId;
      let scheduleNearestAccountName;
      let scheduleNearestBatchAmount;
      for (const acc of store.accounts) {
        const id = acc.id || identityOf(acc);
        const cached = client.getCachedUsage(id)?.credits;
        if (!cached) continue;
        loadedCount += 1;
        const avail = Number(cached.available) || 0;
        totalAvailable += avail;
        if (Number.isFinite(cached.totalCredit)) totalQuota += Number(cached.totalCredit) || 0;
        if (Number.isFinite(cached.usedCredit)) totalUsed += Number(cached.usedCredit) || 0;
        totalExpiring7d += Number(cached.expiring7dAmount) || 0;
        const estBoth = Boolean(cached.batches?.[0]?.estimated);
        const candidate = Number(cached.nearestExpireAt);
        const batchAmt = Number(cached.nearestBatchAmount ?? cached.expiring7dAmount ?? 0);
        if (avail > 0 && Number.isFinite(candidate) && candidate > 0) {
          if (
            nearestExpireAtMs === undefined ||
            candidate < nearestExpireAtMs - (estBoth ? 10_000 : 0) ||
            (Math.abs(candidate - nearestExpireAtMs) <= (estBoth ? 10_000 : 0) && batchAmt > (nearestBatchAmount ?? 0))
          ) {
            nearestExpireAtMs = candidate;
            nearestAccountId = id;
            nearestAccountName = displayNameOf(acc);
            nearestBatchAmount = batchAmt;
          }
        }
        const schedCandidate = Number(cached.scheduleExpireAt ?? cached.nearestExpireAt);
        const schedAmt = Number(cached.nearestBatchAmount ?? cached.expiring7dAmount ?? cached.available ?? 0);
        if (avail > 0 && Number.isFinite(schedCandidate) && schedCandidate > 0) {
          if (
            scheduleNearestExpireAtMs === undefined ||
            schedCandidate < scheduleNearestExpireAtMs - (estBoth ? 10_000 : 0) ||
            (Math.abs(schedCandidate - scheduleNearestExpireAtMs) <= (estBoth ? 10_000 : 0) && schedAmt > (scheduleNearestBatchAmount ?? 0))
          ) {
            scheduleNearestExpireAtMs = schedCandidate;
            scheduleNearestAccountId = id;
            scheduleNearestAccountName = displayNameOf(acc);
            scheduleNearestBatchAmount = schedAmt;
          }
        }
      }
      if (loadedCount > 0) {
        creditsSummary = {
          totalAvailable,
          totalQuota,
          totalUsed,
          totalExpiring7d,
          ...(nearestExpireAtMs !== undefined ? { nearestExpireAt: nearestExpireAtMs } : { nearestExpireAt: null }),
          ...(nearestAccountId ? { nearestAccountId, nearestAccountName } : {}),
          ...(nearestBatchAmount !== undefined && nearestBatchAmount > 0 ? { nearestBatchAmount } : {}),
          ...(scheduleNearestExpireAtMs !== undefined ? { scheduleNearestExpireAt: scheduleNearestExpireAtMs } : { scheduleNearestExpireAt: null }),
          ...(scheduleNearestAccountId ? { scheduleNearestAccountId, scheduleNearestAccountName } : {}),
          ...(scheduleNearestBatchAmount !== undefined && scheduleNearestBatchAmount > 0 ? { scheduleNearestBatchAmount } : {}),
          accountCount: store.accounts.length,
          loadedCount,
        };
      }
      if (options.detail || options.refresh) {
        const [usageResult, modelsResult, welfareResult] = await runDetailFetch(Boolean(options.refresh));
        if (usageResult.status === 'fulfilled') {
          credits = usageResult.value.activeCredits;
          creditsError = usageResult.value.activeError;
          creditsSummary = usageResult.value.summary;
        } else {
          creditsError = safeErrorMessage(usageResult.reason);
          recordFailure(creditsError);
        }
        if (modelsResult.status === 'rejected') recordFailure(modelsResult.reason);
        if (welfareResult.status === 'fulfilled') {
          campaigns = welfareResult.value;
        } else {
          campaignsError = safeErrorMessage(welfareResult.reason);
        }
      } else {
        const cached = client.getCachedUsage(activeId);
        if (cached?.credits) credits = cached.credits;
        else if (cached?.error) creditsError = cached.error;
      }
    }

    const accountsWithUsage = store.listAccounts().map(acc => {
      const cached = client.getCachedUsage(acc.id);
      if (cached?.credits) pool.syncUsage(acc.id, cached.credits);
      return {
        ...acc,
        ...(acc.current && credits ? { credits } : cached?.credits ? { credits: cached.credits } : {}),
        ...(acc.current && creditsError ? { creditsError } : cached?.error ? { creditsError: cached.error } : {}),
      };
    });
    const accounts = pool.describeAccounts(accountsWithUsage, caps);

    const models = toPublicModels(client.models, caps);
    const visibleModelsExplicit = live.visibleModelsExplicit === true;
    const rawVisible = Array.isArray(live.visibleModelIds) ? live.visibleModelIds.map(String) : [];
    const visibleModelIds = visibleModelsExplicit
      ? rawVisible
      : models.map(m => m.id);

    const statusValue = !active
      ? 'signed-out'
      : (creditsError || active.needsRelogin)
        ? 'error'
        : 'signed-in';

    const cat = client.catalogStatus();
    const probes = {};
    for (const [k, v] of probeStore.entries()) probes[k] = v;

    return {
      plugin: name,
      version: PLUGIN_VERSION,
      providerId: PROVIDER,
      origin: caps.baseUrl,
      apiBase: caps.apiBase,
      enabled: live.enabled !== false,
      status: statusValue,
      ...(activeId ? { activeAccountId: activeId } : {}),
      ...(active ? { activeAccountName: displayNameOf(active) } : {}),
      accounts,
      desktopCandidates: store.discoverDesktopCandidates(),
      ...(credits ? { credits } : {}),
      ...(creditsError ? { creditsError } : {}),
      ...(creditsSummary ? { creditsSummary } : {}),
      ...(options.detail ? { usageLedger: usageLedger.summary() } : {}),
      keeper: readKeeperStatus(live.keepAliveDaemon === true),
      pool: pool.summary(caps),
      models,
      visibleModelIds,
      visibleModelsExplicit,
      imageSelectionExplicit: live.imageSelectionExplicit === true,
      ...(cat.refreshedAtMs ? { catalogRefreshedAtMs: cat.refreshedAtMs } : {}),
      catalogWarnings: cat.warnings,
      probes,
      welfare: {
        campaigns,
        ...(campaignsError ? { campaignsError } : {}),
        ...client.welfareLedgerSummary(),
      },
      capabilities: caps,
      hostCapabilities: {
        sessionOpenConfigured: Boolean(caps.sessionOpenCapability),
        sessionCloseConfigured: Boolean(caps.sessionCloseCapability),
        credentialRefreshConfigured: Boolean(caps.credentialRefreshCapability),
      },
      recentFailures: readFailures(),
      logs: readLogs(60),
      snapshotMs: Date.now() - startedAtMs,
    };
  };

  const status = () => ({
    plugin: name,
    version: PLUGIN_VERSION,
    provider: PROVIDER,
    enabled: readLiveConfig().enabled !== false,
    configured: Boolean(store.get()),
    credential: store.view(),
    models: client.models.map(model => model.id),
  });

  if (typeof ctx.inject === 'function') {
    const disposeWeb = ctx.inject(['webServer'], injected => {
      const server = injected.webServer;
      const routeDisposers = [];
      const register = (routePath, handler) => {
        if (typeof server?.register !== 'function') return () => {};
        try {
          return server.register({ kind: 'exact', path: routePath, handler });
        } catch (error) {
          if (!/duplicate exact route/i.test(String(error?.message ?? error))) throw error;
          return () => {};
        }
      };
      const jsonHandler = fn => async (req, res) => {
        try {
          json(res, 200, await fn(req, res));
        } catch (error) {
          const msg = safeErrorMessage(error);
          recordFailure(msg);
          json(res, 400, { error: msg, message: msg });
        }
      };

      const routes = [
        [ROUTE_PREFIX + '/status', jsonHandler(() => status())],
        [ROUTE_PREFIX + '/snapshot', jsonHandler(async req => {
          const detail = queryParam(req, 'detail') === '1';
          const refresh = queryParam(req, 'refresh') === '1';
          return buildSnapshot({ detail, refresh });
        })],
        [ROUTE_PREFIX + '/toggle', jsonHandler(async req => {
          const body = await readBody(req);
          const enabled = Boolean(body.enabled);
          await writeConfigPatch({ enabled });
          refreshModelDiscovery();
          logInfo('provider toggled:', enabled);
          return buildSnapshot({ detail: true });
        })],
        [ROUTE_PREFIX + '/credential', jsonHandler(async req => {
          if (req.method === 'GET') return store.view();
          const saved = store.set(await readBody(req), { source: 'manual' });
          client.clearUsageCache();
          refreshModelDiscovery();
          logInfo('credential saved:', saved.identity);
          return saved;
        })],
        [ROUTE_PREFIX + '/credential/refresh', jsonHandler(async req => {
          const body = await readBody(req).catch(() => ({}));
          const targetId = String(body.accountId || '') || undefined;
          const refreshed = await store.refresh(targetId);
          client.clearUsageCache(refreshed.identity);
          pool.resetRuntime(refreshed.identity);
          logInfo('credential refreshed:', refreshed.identity);
          return { ok: true, credential: refreshed, snapshot: await buildSnapshot({ detail: true, refresh: true }) };
        })],
        [ROUTE_PREFIX + '/accounts/import', jsonHandler(async req => {
          const body = await readBody(req);
          const input = body.raw ?? body.text ?? body;
          const isCookieExport = (Array.isArray(input) && input.length > 0)
            || Boolean(input && typeof input === 'object' && Array.isArray(input.cookies));
          if (isCookieExport) {
            const saved = store.setCookies(input);
            refreshModelDiscovery();
            logInfo('web cookie session saved via import:', saved.identity, saved.cookieCount);
            return { ...saved, snapshot: await buildSnapshot({ detail: true }) };
          }
          const saved = store.set(input, { source: 'manual' });
          client.clearUsageCache(saved.identity);
          pool.resetRuntime(saved.identity);
          try { await backfillIdentity(saved.identity); } catch {}
          try { await client.refreshModels(true); adapter.setModels(client.models); } catch {}
          refreshModelDiscovery();
          logInfo('account imported:', saved.identity);
          return { ok: true, credential: saved, snapshot: await buildSnapshot({ detail: true, refresh: true }) };
        })],
        [ROUTE_PREFIX + '/oauth/start', jsonHandler(async req => {
          const body = await readBody(req);
          pruneOAuthState();
          const port = Number(body.port) > 0 ? Number(body.port) : 43123;
          const pkce = generatePkcePair();
          const dpopKeyPair = generateDpopKeyPair();
          const ticketId = randomBytes(32).toString('hex');
          const state = randomBytes(12).toString('hex');
          pendingOAuth.set(state, { pkce, dpopKeyPair, ticketId, port, createdAt: Date.now() });
          const authorizeUrl = buildAuthorizeUrl({
            codeChallenge: pkce.codeChallenge,
            ticketId,
            port,
            clientId: OAUTH_CLIENT_ID,
          });
          logInfo('oauth authorize url generated:', state);
          return {
            state,
            port,
            authorizeUrl,
            expiresAt: Date.now() + OAUTH_STATE_TTL_MS,
            hint: '在浏览器打开授权链接完成登录，然后粘贴地址栏里的完整回调地址（含 code=…）',
          };
        })],
        [ROUTE_PREFIX + '/oauth/finish', jsonHandler(async req => {
          const body = await readBody(req);
          pruneOAuthState();
          const state = String(body.state || '');
          const pending = pendingOAuth.get(state);
          if (!pending) throw new Error('授权会话已过期或不存在，请重新生成授权链接');
          const code = extractCodeFromCallback(body.callbackUrl ?? body.code ?? body.raw ?? '');
          const tokenFields = await exchangeAuthorizationCode({
            code,
            codeVerifier: pending.pkce.codeVerifier,
            dpopKeyPair: pending.dpopKeyPair,
            port: pending.port,
            clientId: OAUTH_CLIENT_ID,
          });
          pendingOAuth.delete(state);
          const saved = await saveOAuthCredential(tokenFields, pending.pkce, pending.dpopKeyPair, { port: pending.port });
          return { ok: true, credential: saved, snapshot: await buildSnapshot({ detail: true, refresh: true }) };
        })],
        [ROUTE_PREFIX + '/oauth/cookies', jsonHandler(async req => {
          const body = await readBody(req);
          const cookies = parseCookieExport(body.cookies ?? body.raw ?? body.text ?? body);
          const pkce = generatePkcePair();
          const dpopKeyPair = generateDpopKeyPair();
          const ticketId = randomBytes(32).toString('hex');
          const port = Number(body.port) > 0 ? Number(body.port) : 43123;
          const authorized = await authorizeWithCookies({
            cookies,
            pkce,
            codeChallenge: pkce.codeChallenge,
            ticketId,
            port,
            clientId: OAUTH_CLIENT_ID,
          });
          const tokenFields = await exchangeAuthorizationCode({
            code: authorized.code,
            codeVerifier: pkce.codeVerifier,
            dpopKeyPair,
            port,
            clientId: OAUTH_CLIENT_ID,
          });
          const saved = await saveOAuthCredential(tokenFields, pkce, dpopKeyPair, { port });
          return {
            ok: true,
            credential: saved,
            callbackUrl: authorized.callbackUrl,
            snapshot: await buildSnapshot({ detail: true, refresh: true }),
          };
        })],
        [ROUTE_PREFIX + '/accounts/cookies', jsonHandler(async req => {
          const body = await readBody(req);
          const payload = body.cookies ?? body.raw ?? body.text ?? body;
          const saved = store.setCookies(payload);
          refreshModelDiscovery();
          logInfo('web cookie session saved:', saved.identity, saved.cookieCount);
          return { ...saved, snapshot: await buildSnapshot({ detail: true }) };
        })],
        [ROUTE_PREFIX + '/accounts/desktop', jsonHandler(async req => {
          const body = await readBody(req);
          const saved = store.importDesktopAuth(body.key);
          client.clearUsageCache(saved.identity);
          pool.resetRuntime(saved.identity);
          try { await backfillIdentity(saved.identity); } catch {}
          try { await client.refreshModels(true); adapter.setModels(client.models); } catch {}
          refreshModelDiscovery();
          logInfo('desktop account imported:', saved.identity);
          return { ok: true, credential: saved, snapshot: await buildSnapshot({ detail: true, refresh: true }) };
        })],
        [ROUTE_PREFIX + '/accounts/select', jsonHandler(async req => {
          const body = await readBody(req);
          const selected = store.selectAccount(String(body.id || ''));
          refreshModelDiscovery();
          logInfo('account selected:', selected.identity);
          return { ok: true, credential: selected, snapshot: await buildSnapshot({ detail: true, refresh: true }) };
        })],
        [ROUTE_PREFIX + '/accounts/remove', jsonHandler(async req => {
          const body = await readBody(req);
          const targetId = String(body.id || '');
          store.removeAccount(targetId);
          client.clearUsageCache(targetId);
          pool.resetRuntime(targetId);
          refreshModelDiscovery();
          logInfo('account removed:', targetId);
          return { ok: true, snapshot: await buildSnapshot({ detail: true }) };
        })],
        [ROUTE_PREFIX + '/models', jsonHandler(async req => {
          const body = await readBody(req);
          client.models = await client.listModels(Boolean(body.force));
          adapter.setModels(client.models);
          return client.models;
        })],
        [ROUTE_PREFIX + '/models/refresh', jsonHandler(async () => {
          await client.refreshModels(true);
          adapter.setModels(client.models);
          refreshModelDiscovery();
          logInfo('models refreshed:', client.models.length);
          return { ok: true, snapshot: await buildSnapshot({ detail: true }) };
        })],
        [ROUTE_PREFIX + '/models/save', jsonHandler(async req => {
          const body = await readBody(req);
          const patch = {};
          if (Array.isArray(body.visibleModelIds)) {
            patch.visibleModelIds = body.visibleModelIds.map(String);
            patch.visibleModelsExplicit = true;
          }
          if (Array.isArray(body.modelOrder)) {
            patch.modelOrder = body.modelOrder.map(String).filter(Boolean);
          }
          if (Array.isArray(body.imageModelIds)) {
            patch.imageModelIds = body.imageModelIds.map(String);
            patch.imageSelectionExplicit = true;
          }
          if (body.defaultEfforts && typeof body.defaultEfforts === 'object') {
            const clean = {};
            for (const [k, v] of Object.entries(body.defaultEfforts)) {
              if (typeof v === 'string' && v.trim() !== '') clean[k] = v.trim().toLowerCase();
            }
            patch.defaultEfforts = clean;
          }
          if (body.contextOverrides && typeof body.contextOverrides === 'object') {
            const cleanCtx = {};
            for (const [k, v] of Object.entries(body.contextOverrides)) {
              const num = Number(v);
              if (Number.isFinite(num) && num > 0) cleanCtx[k] = Math.round(num);
            }
            patch.contextOverrides = cleanCtx;
          }
          await writeConfigPatch(patch);
          refreshModelDiscovery();
          logInfo('models config saved');
          return { ok: true, snapshot: await buildSnapshot({ detail: true }) };
        })],
        [ROUTE_PREFIX + '/models/probe', jsonHandler(async req => {
          const body = await readBody(req);
          const modelId = String(body.modelId || '');
          if (!modelId) throw new Error('缺少 modelId');
          const result = await adapter.probeModel(modelId, body.speedtest === true);
          probeStore.set(modelId, result);
          if (!result.ok && result.error) recordFailure(modelId + ': ' + result.error);
          return { ok: result.ok, probe: result, snapshot: await buildSnapshot() };
        })],
        [ROUTE_PREFIX + '/models/probe-batch', jsonHandler(async req => {
          const body = await readBody(req);
          const mode = String(body.mode || 'enabled');
          const speedtest = mode === 'speedtest' || body.speedtest === true;
          const live = readLiveConfig();
          const allIds = client.models.map(m => m.id);
          const targetIds = mode === 'all'
            ? allIds
            : (live.visibleModelsExplicit && Array.isArray(live.visibleModelIds)
              ? allIds.filter(id => live.visibleModelIds.includes(id))
              : allIds);
          const results = [];
          for (const modelId of targetIds) {
            const resProbe = await adapter.probeModel(modelId, speedtest);
            probeStore.set(modelId, resProbe);
            if (!resProbe.ok && resProbe.error) recordFailure(modelId + ': ' + resProbe.error);
            results.push(resProbe);
          }
          return { ok: true, results, snapshot: await buildSnapshot() };
        })],
        [ROUTE_PREFIX + '/usage', jsonHandler(async () => {
          const result = await client.usageForAllAccounts(true);
          return { credits: result.activeCredits, summary: result.summary, error: result.activeError };
        })],
        [ROUTE_PREFIX + '/usage/ledger', jsonHandler(() => usageLedger.summary())],
        [ROUTE_PREFIX + '/welfare', jsonHandler(async req => {
          if (req.method === 'GET') {
            const campaigns = await client.welfareCampaigns();
            return { campaigns, ...client.welfareLedgerSummary() };
          }
          const body = await readBody(req);
          return client.claim(body.id ?? body.campaignId);
        })],
        [ROUTE_PREFIX + '/welfare/claim', jsonHandler(async req => {
          const body = await readBody(req);
          let targetId = String(body.campaignId ?? body.id ?? '');
          if (!targetId) {
            const list = await client.welfareCampaigns();
            const firstClaimable = list.find(item => item.claimable) ?? list[0];
            targetId = firstClaimable?.id ?? '';
          }
          const outcome = await client.claim(targetId);
          client.clearUsageCache();
          logInfo('welfare claim outcome:', outcome);
          return { ok: ['Confirmed', 'AlreadyClaimed'].includes(outcome), outcome, snapshot: await buildSnapshot({ detail: true, refresh: true }) };
        })],
        [ROUTE_PREFIX + '/welfare/claim-all', jsonHandler(async () => {
          const list = await client.welfareCampaigns(true);
          const targets = list.filter(item => item.claimable);
          if (targets.length === 0) {
            return { ok: true, attempted: 0, outcomes: [], snapshot: await buildSnapshot({ detail: true }) };
          }
          const outcomes = [];
          for (const item of targets) {
            const outcome = await client.claim(item.id);
            outcomes.push({ campaignId: item.id, title: item.title, outcome });
            if (outcome === 'Confirmed') client.clearUsageCache();
          }
          logInfo('welfare claim-all:', outcomes.map(o => o.outcome).join(','));
          return { ok: true, attempted: targets.length, outcomes, snapshot: await buildSnapshot({ detail: true, refresh: true }) };
        })],
        [ROUTE_PREFIX + '/pool/save', jsonHandler(async req => {
          const body = await readBody(req);
          const patch = {};
          if (typeof body.poolFailoverEnabled === 'boolean') patch.poolFailoverEnabled = body.poolFailoverEnabled;
          if (typeof body.poolPrioritizeExpiring === 'boolean') patch.poolPrioritizeExpiring = body.poolPrioritizeExpiring;
          if (body.poolRotationStrategy === 'round-robin' || body.poolRotationStrategy === 'priority') {
            patch.poolRotationStrategy = body.poolRotationStrategy;
          }
          if (Array.isArray(body.poolOrder)) {
            patch.poolOrder = body.poolOrder.map(String).filter(Boolean);
          }
          if (Array.isArray(body.poolExcludedIds)) {
            patch.poolExcludedIds = body.poolExcludedIds.map(String).filter(Boolean);
          }
          await writeConfigPatch(patch);
          logInfo('pool config saved');
          return { ok: true, snapshot: await buildSnapshot({ detail: true }) };
        })],
        [ROUTE_PREFIX + '/pool/sweep', jsonHandler(async req => {
          const body = await readBody(req).catch(() => ({}));
          const result = await pool.sweep({ resetTransient: Boolean(body.resetTransient) });
          return { ok: true, ...result, snapshot: await buildSnapshot({ detail: true }) };
        })],
        [ROUTE_PREFIX + '/pool/reset', jsonHandler(async req => {
          const body = await readBody(req).catch(() => ({}));
          const accountId = body.accountId ? String(body.accountId) : undefined;
          pool.resetRuntime(accountId);
          logInfo('pool runtime reset:', accountId || 'all');
          return { ok: true, snapshot: await buildSnapshot({ detail: true }) };
        })],
        [ROUTE_PREFIX + '/keeper/toggle', jsonHandler(async req => {
          const body = await readBody(req);
          const keeper = await setKeepAlive(Boolean(body.enabled));
          return { ok: true, keeper, snapshot: await buildSnapshot({ detail: true }) };
        })],
        [ROUTE_PREFIX + '/capabilities/save', jsonHandler(async req => {
          const body = await readBody(req);
          const patch = {};
          if (typeof body.showComposerCredits === 'boolean') patch.showComposerCredits = body.showComposerCredits;
          if (body.composerDockPosition === 'dock' || body.composerDockPosition === 'composer') patch.composerDockPosition = body.composerDockPosition;
          if (typeof body.pollIntervalSec === 'number' && Number.isFinite(body.pollIntervalSec)) {
            patch.pollIntervalSec = Math.max(30, Math.min(3600, Math.round(body.pollIntervalSec)));
          }
          if (typeof body.sidebarPanelEnabled === 'boolean') patch.sidebarPanelEnabled = body.sidebarPanelEnabled;
          if (body.iconStyle === 'mono' || body.iconStyle === 'color') patch.iconStyle = body.iconStyle;
          if (typeof body.stripHarnessIdentity === 'boolean') patch.stripHarnessIdentity = body.stripHarnessIdentity;
          if (typeof body.poolFailoverEnabled === 'boolean') patch.poolFailoverEnabled = body.poolFailoverEnabled;
          if (typeof body.poolPrioritizeExpiring === 'boolean') patch.poolPrioritizeExpiring = body.poolPrioritizeExpiring;
          if (body.poolRotationStrategy === 'round-robin' || body.poolRotationStrategy === 'priority') {
            patch.poolRotationStrategy = body.poolRotationStrategy;
          }
          if (typeof body.autoClaim === 'boolean') patch.autoClaim = body.autoClaim;
          if (typeof body.keepAliveDaemon === 'boolean') {
            patch.keepAliveDaemon = body.keepAliveDaemon;
            pendingKeeperToggle = body.keepAliveDaemon;
          }
          if (typeof body.baseUrl === 'string' && body.baseUrl.trim()) patch.baseUrl = body.baseUrl.trim().replace(/\$/, '');
          if (typeof body.apiBase === 'string' && body.apiBase.trim()) patch.apiBase = body.apiBase.trim().replace(/\$/, '');
          if (typeof body.sessionOpenCapability === 'string') patch.sessionOpenCapability = body.sessionOpenCapability.trim();
          if (typeof body.sessionCloseCapability === 'string') patch.sessionCloseCapability = body.sessionCloseCapability.trim();
          if (typeof body.credentialRefreshCapability === 'string') patch.credentialRefreshCapability = body.credentialRefreshCapability.trim();
          if (typeof body.shimToken === 'string') patch.shimToken = body.shimToken;

          const updated = await writeConfigPatch(patch);
          client.setBases(updated.baseUrl, updated.apiBase);
          if (updated.credentialRefreshCapability) {
            globalThis.__codeartsHostCredentialRefresh = params => hostCall(updated.credentialRefreshCapability, params);
          } else if (globalThis.__codeartsHostCredentialRefresh) {
            delete globalThis.__codeartsHostCredentialRefresh;
          }
          logInfo('capabilities saved');
          if (pendingKeeperToggle !== undefined) {
            const enabled = pendingKeeperToggle;
            pendingKeeperToggle = undefined;
            await setKeepAlive(enabled);
            logInfo('keep-alive daemon ' + (enabled ? 'enabled' : 'disabled') + ' via capabilities/save');
          }
          return buildSnapshot({ detail: true });
        })],
        [ROUTE_PREFIX + '/shim/v1/models', (req, res) => handleLoopbackRequest(req, res, { adapter, bearerToken: readLiveConfig().shimToken || process.env.DSH_CODEARTS_SHIM_TOKEN })],
        [ROUTE_PREFIX + '/shim/v1/chat/completions', (req, res) => handleLoopbackRequest(req, res, { adapter, bearerToken: readLiveConfig().shimToken || process.env.DSH_CODEARTS_SHIM_TOKEN })],
      ];
      for (const [routePath, handler] of routes) routeDisposers.push(register(routePath, handler));
      return () => {
        for (const handle of routeDisposers) disposeHandle(handle);
        routeDisposers.length = 0;
      };
    });
    if (disposeWeb !== undefined) disposers.push(() => disposeHandle(disposeWeb));
  }

  refreshCatalogBackground();
  scheduleKeepAlive();

  ctx.effect?.(() => () => {
    for (const dispose of disposers.splice(0)) disposeHandle(dispose);
    if (globalThis.__codeartsHostCredentialRefresh) delete globalThis.__codeartsHostCredentialRefresh;
    if (keepAliveTimer) clearTimeout(keepAliveTimer);
    usageLedger.flush();
  });

  if (typeof ctx.on === 'function') {
    ctx.on('loader/volatile-update', () => {
      try {
        const live = ctx.config?.get?.(settingsNs) ?? initialConfig;
        config = { ...config, ...unwrap(live ?? {}) };
        client.setBases(config.baseUrl, config.apiBase);
        if (config.credentialRefreshCapability) {
          globalThis.__codeartsHostCredentialRefresh = params => hostCall(config.credentialRefreshCapability, params);
        }
        refreshModelDiscovery();
      } catch {}
    });
    ctx.on('dispose', () => {
      for (const dispose of disposers.splice(0)) disposeHandle(dispose);
      if (globalThis.__codeartsHostCredentialRefresh) delete globalThis.__codeartsHostCredentialRefresh;
      if (keepAliveTimer) clearTimeout(keepAliveTimer);
      usageLedger.flush();
    });
  }

  return;
}

export { buildUpstreamPayload, CodeArtsAdapter, deriveSessionId, hostIsLoopback, originIsLoopback } from './adapter.js';
export { normalizeEffortId, REASONING_EFFORTS, REASONING_EFFORT_IDS, REASONING_EFFORT_LABELS } from './constants.js';
export { canonicalQueryOf, canonicalUriOf, signRequest } from './signing.js';
export { CodeArtsCredentialStore, credentialCanRefresh, normalizeCredential, normalizeCookieSession, parseCookieExport, redactCredential, safeErrorMessage } from './store.js';
export { CodeArtsUpstreamClient } from './upstream.js';
export { CodeArtsUsageLedger } from './usage-ledger.js';
export { pidAlive, withRefreshLock } from './refresh-lock.js';
export { readKeeperStatus, spawnKeeper, stopKeeper } from './keeper.js';
export { classifyPoolFailure, CodeArtsPool } from './pool.js';

export {
  buildAuthorizeUrl,
  createDpopProof,
  exchangeAuthorizationCode,
  extractCodeFromCallback,
  generateDpopKeyPair,
  generatePkcePair,
  hasDpopPrivateKey,
  normalizeDpopKeyPair,
  refreshWithDpop,
  resolveDpopMaterial,
  tokenToCredential,
} from './oauth.js';

export { sortModelsByOrder } from './constants.js';
