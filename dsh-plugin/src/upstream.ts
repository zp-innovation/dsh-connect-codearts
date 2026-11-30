import {
  BASE_URL,
  BENEFIT_CONFIG_PATH,
  CATALOG_TTL_MS,
  CREDIT_WINDOW_MS,
  ESTIMATE_GUARD_MS,
  MAX_CATALOG_BYTES,
  MAX_RESPONSE_BYTES,
  PLUGIN_VERSION,
  PROVIDER,
  RESOURCE_URL,
  STATISTICS_PATH,
  UPSTREAM_LANGUAGE,
  UPSTREAM_PLUGIN_NAME,
  UPSTREAM_PLUGIN_VERSION,
  WELFARE_CLAIM_PATH,
  WELFARE_CONFIRM_PATH,
  WELFARE_DAY_OFFSET_MS,
  WELFARE_DELIVERY_PATH,
  WELFARE_LEDGER_VERSION,
  WELFARE_MAX_ATTEMPTS,
  WELFARE_MIN_GAP_MS,
} from './constants.js';
import { atomicWrite, identityOf, ledgerPath, readJson } from './store.js';
import { formEncode, signRequest } from './signing.js';

function asArray(value) {
  return Array.isArray(value) ? value : [];
}

function firstDefined(...values) {
  for (const value of values) if (value !== undefined && value !== null && value !== '') return value;
  return undefined;
}

function finiteNumber(value, fallback = 0) {
  const parsed = typeof value === 'string' ? Number(value.trim()) : Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function parseDateMs(value) {
  if (value === undefined || value === null || value === '') return undefined;
  if (typeof value === 'number' && Number.isFinite(value)) return value < 1e12 ? value * 1000 : value;
  const raw = String(value).trim();
  const numeric = Number(raw);
  if (Number.isFinite(numeric)) return numeric < 1e12 ? numeric * 1000 : numeric;
  let normalized = raw.replace(' ', 'T');
  if (!/[zZ]|[+-]\d\d:?\d\d$/.test(normalized)) normalized += '+08:00';
  const parsed = Date.parse(normalized);
  return Number.isFinite(parsed) ? parsed : undefined;
}

function validExpiry(value) {
  const now = Date.now();
  return typeof value === 'number' && value > now && value <= now + CREDIT_WINDOW_MS;
}

function compact(value) {
  const number = finiteNumber(value);
  if (!Number.isFinite(number) || number === 0) return '0';
  if (Math.abs(number) >= 10000) return (number / 10000).toFixed(1).replace(/\.0$/, '') + ' 万';
  return String(number);
}

function displayEnabled(row) {
  return row?.display_enabled !== false && row?.displayEnabled !== false;
}

function parseCredits(row) {
  const credits = asArray(row?.credit ?? row?.credits);
  const active = credits.find(item => String(item?.status ?? '') === '0' && Number(item?.input_from ?? -1) === 0)
    ?? credits.find(item => String(item?.status ?? '') === '0');
  return String(firstDefined(active?.ratio_display, active?.ratioDisplay, '') ?? '');
}

function modelRow(raw, source, benefit = false) {
  const id = String(firstDefined(raw?.model_parameters?.model_id, raw?.model_parameters?.model_alias, raw?.model_id, raw?.modelId, raw?.model, raw?.id, raw?.agent_id, raw?.original_id) ?? '').trim();
  if (!id) return null;
  const name = String(firstDefined(raw?.model_parameters?.model_alias, raw?.model_name, raw?.name, raw?.title, raw?.description, id) ?? id);
  const contextWindow = finiteNumber(firstDefined(raw?.context_window, raw?.contextWindow, raw?.context_length), 0);
  const maxOutputTokens = Math.min(finiteNumber(firstDefined(raw?.max_tokens, raw?.maxTokens, raw?.max_output_tokens), 0), 65536);
  return {
    id,
    name,
    providerModel: String(firstDefined(raw?.model_parameters?.model_id, raw?.model_id, id)),
    supportsImages: Boolean(firstDefined(raw?.supports_images, raw?.supportsImages, false)),
    supportsToolCall: true,
    source,
    benefit: benefit || source === 'benefit',
    contextWindow: contextWindow > 0 ? contextWindow : undefined,
    maxOutputTokens: maxOutputTokens > 0 ? maxOutputTokens : undefined,
    description: String(firstDefined(raw?.model_desc_en, raw?.model_desc, raw?.description, '') ?? ''),
    credits: parseCredits(raw),
    display_enabled: displayEnabled(raw),
  };
}

function mergeModels(groups) {
  const seen = new Set();
  const out = [];
  for (const [source, rows] of groups) {
    for (const raw of asArray(rows)) {
      const row = modelRow(raw, source, source === 'benefit');
      if (!row || !row.display_enabled || seen.has(row.id)) continue;
      seen.add(row.id);
      delete row.display_enabled;
      out.push(row);
    }
  }
  return out;
}

export class CodeArtsUpstreamClient {
  constructor(store, options = {}) {
    this.store = store;
    this.baseUrl = String(options.baseUrl ?? BASE_URL).replace(/\/$/, '');
    this.apiBase = String(options.apiBase ?? RESOURCE_URL).replace(/\/$/, '');
    this.models = [];
    this.modelsFetchedAt = 0;
    this.modelWarnings = [];
    this.sessionOpen = options.sessionOpen;
    this.sessionClose = options.sessionClose;
    this.clockNow = options.clockNow ?? (() => Date.now());
  }

  setBases(baseUrl, apiBase) {
    if (baseUrl) this.baseUrl = String(baseUrl).replace(/\/$/, '');
    if (apiBase) this.apiBase = String(apiBase).replace(/\/$/, '');
    this.modelsFetchedAt = 0;
  }

  async signedFetch(url, init = {}, options = {}) {
    const credential = options.credential ?? await this.store.ensure();
    const headers = [
      ['Accept', 'application/json'],
      ['X-Language', UPSTREAM_LANGUAGE],
      ['plugin-name', UPSTREAM_PLUGIN_NAME],
      ['plugin-version', UPSTREAM_PLUGIN_VERSION],
      ...Object.entries(init.headers ?? {}),
    ];
    const signed = signRequest(init.method ?? 'GET', url, headers, init.body ?? '', credential, Boolean(options.includeHost), options);
    const outgoing = new Headers(Object.fromEntries(signed));
    outgoing.set('user-agent', 'CodeArts-DSH/' + PLUGIN_VERSION);
    return fetch(url, {
      ...init,
      headers: outgoing,
      signal: options.signal ?? init.signal,
    });
  }

  async readJsonResponse(response, limit = MAX_RESPONSE_BYTES) {
    const text = await response.text();
    if (text.length > limit) throw new Error('CodeArts 上游响应超出限制');
    try { return JSON.parse(text); }
    catch { throw new Error('CodeArts 上游响应不是合法 JSON'); }
  }

  async refreshModels(force = false) {
    if (!force && this.models.length && Date.now() - this.modelsFetchedAt < CATALOG_TTL_MS) return this.models;
    const warnings = [];
    const groups = [];
    const read = async (url, includeHost = false, domainless = false) => {
      const response = await this.signedFetch(url, { method: 'GET' }, { includeHost, domainless });
      if (!response.ok) throw new Error('HTTP ' + response.status);
      return this.readJsonResponse(response, MAX_CATALOG_BYTES);
    };

    try {
      const escape = formEncode(UPSTREAM_PLUGIN_VERSION);
      const agentUrl = this.baseUrl + '/v1/agent-center/agents/useragents?offset=0&limit=100&is_primary_agent=true&supported_client=VSCODE&min_compatible_plugin_version=' + escape;
      const agentData = await read(agentUrl);
      const agents = asArray(firstDefined(agentData?.data?.agents, agentData?.agents, agentData?.data));
      const details = [];
      for (const agent of agents.slice(0, 100)) {
        const id = firstDefined(agent?.agent_id, agent?.original_id);
        if (!id) continue;
        try {
          const data = await read(this.baseUrl + '/v1/agent-center/agents/detail?agent_id=' + formEncode(id));
          details.push(...asArray(firstDefined(data?.data?.gpts?.models, data?.gpts?.models, data?.data?.models)));
        } catch (error) { warnings.push(String(error?.message ?? error)); }
      }
      groups.push(['agent', details]);
    } catch (error) { warnings.push(String(error?.message ?? error)); }

    try {
      const data = await read(this.baseUrl + '/v1/model/builtin');
      groups.push(['builtin', firstDefined(data?.payload?.builtinModels, data?.builtinModels, data?.data?.builtinModels)]);
    } catch (error) { warnings.push(String(error?.message ?? error)); }

    try {
      const gate = await read(this.baseUrl + '/v1/benefit-gateway-config');
      if (firstDefined(gate?.enabled, gate?.payload?.enabled, gate?.data?.enabled) !== false) {
        const data = await read(this.apiBase + BENEFIT_CONFIG_PATH, true, true);
        if (String(firstDefined(data?.payload?.error_code, data?.error_code, '0000')) === '0000') {
          groups.push(['benefit', firstDefined(data?.payload?.result?.models, data?.result?.models, data?.data?.models)]);
        }
      }
    } catch (error) { warnings.push(String(error?.message ?? error)); }

    const merged = mergeModels(groups);
    if (merged.length === 0) warnings.push('该账号没有返回任何可用模型');
    this.models = merged;
    this.modelWarnings = warnings;
    this.modelsFetchedAt = merged.length ? Date.now() : 0;
    if (merged.length === 0 && warnings.length) throw new Error(warnings[0]);
    return this.models;
  }

  async listModels(force = false) {
    try { await this.refreshModels(force); } catch {}
    return this.models;
  }

  async openSession() {
    if (typeof this.sessionOpen !== 'function') return undefined;
    const result = await this.sessionOpen({});
    const id = typeof result === 'string' ? result : result?.id ?? result?.sessionId ?? result?.session_id;
    return id === undefined || id === '' ? undefined : String(id);
  }

  async closeSession() {
    if (typeof this.sessionClose !== 'function') return;
    try { await this.sessionClose({}); } catch {}
  }

  creditRows(root) {
    const rows = [];
    const seen = new Set();
    const add = (name, remain, total, expireAt, unit = '积分') => {
      const value = finiteNumber(remain);
      if (!(value > 0)) return;
      const totalValue = finiteNumber(total);
      const row = {
        name: String(name ?? '积分'),
        remain: compact(value),
        startAt: null,
        expireAt: validExpiry(expireAt) ? expireAt : undefined,
        total: totalValue > 0 ? totalValue : undefined,
        used: totalValue > 0 ? Math.max(0, totalValue - value) : undefined,
        unit: String(unit),
      };
      const key = row.name + ':' + row.remain + ':' + String(row.expireAt ?? '');
      if (seen.has(key)) return;
      seen.add(key);
      rows.push(row);
    };

    const metrics = asArray(root.metrics ?? root.metric ?? root.data?.metrics);
    const values = {};
    for (const metric of metrics) {
      const key = String(firstDefined(metric?.key, metric?.name, metric?.code, '') ?? '');
      const show = metric?.show !== false && metric?.show !== 'false';
      if (key && show) values[key] = firstDefined(metric?.value, metric?.remain, metric?.amount, 0);
    }
    const get = (...keys) => {
      for (const key of keys) if (values[key] !== undefined && finiteNumber(values[key]) > 0) return values[key];
      return firstDefined(root[key], root[key.replace(/([a-z])([A-Z])/g, '$1_$2').toLowerCase()]);
    };

    const endDate = parseDateMs(firstDefined(root.end_date, root.endDate, root.subscription?.endDate, root.subscription?.end_date));
    const fallbackExpiry = validExpiry(endDate) ? endDate : undefined;
    const labels = {
      usageDataCodeCompletions: '代码补全额度',
      usageDataChatMessages: '对话消息额度',
      usageTokenChatMessages: '对话 token 额度',
      usageBasicPackageCredit: '基础包积分',
      usageOnDemandPackageCredit: '按需付费积分',
      usageBonusPackageCredit: '赠送积分',
    };
    for (const [key, label] of Object.entries(labels)) add(label, get(key), undefined, fallbackExpiry);

    const totalRemain = finiteNumber(get('usageTotalPackageCredit', 'package_credit_remain', 'creditRemain'));
    const parts = ['usageBasicPackageCredit', 'usageOnDemandPackageCredit', 'usageBonusPackageCredit'].map(key => finiteNumber(get(key)));
    const partsCount = ['usageBasicPackageCredit', 'usageOnDemandPackageCredit', 'usageBonusPackageCredit'].filter(key => finiteNumber(get(key)) > 0).length;
    const duplicateTotal = partsCount > 0 && Math.abs(totalRemain - parts.reduce((a, b) => a + b, 0)) <= Math.max(Math.abs(totalRemain) * 1e-6, Number.EPSILON);
    if (!duplicateTotal) {
      const expiring = finiteNumber(firstDefined(root.package_credit_expiring_amount, root.expiringAmount, values.package_credit_expiring_amount));
      add('套餐积分', totalRemain, firstDefined(root.package_credit_total, root.creditTotal, values.package_credit_total),
        expiring > 0 ? Date.now() + CREDIT_WINDOW_MS - ESTIMATE_GUARD_MS : fallbackExpiry);
    }

    for (const batch of asArray(root.creditBatches ?? root.credit_batches ?? root.batches ?? root.data?.creditBatches)) {
      const remain = finiteNumber(firstDefined(batch.remain, batch.amount, batch.balance));
      const expireAt = parseDateMs(firstDefined(batch.expireAt, batch.expire_at, batch.endDate, batch.end_date));
      add(String(firstDefined(batch.name, batch.title, '积分批次')), remain,
        firstDefined(batch.total, batch.totalAmount), validExpiry(expireAt) ? expireAt : undefined,
        firstDefined(batch.unit, '积分'));
    }
    return rows;
  }

  async usage() {
    const url = this.baseUrl + STATISTICS_PATH;
    const response = await this.signedFetch(url, { method: 'GET' });
    if (!response.ok) {
      const text = (await response.text()).slice(0, 300);
      throw new Error('CodeArts 统计接口返回 HTTP ' + response.status + '：' + text);
    }
    const data = await this.readJsonResponse(response);
    const root = data?.data ?? data ?? {};
    const credits = this.creditRows(root);
    const available = finiteNumber(firstDefined(root.package_credit_remain, root.creditRemain, root.available,
      root.metrics?.find?.(m => m?.key === 'package_credit_remain')?.value));
    return {
      available,
      availableView: '可用 ' + compact(available) + ' 积分',
      planName: String(firstDefined(root.plan_name, root.planName, root.subscription?.planName) ?? ''),
      source: 'account',
      credits,
      sources: [{ id: identityOf(this.store.get() ?? {}), provider: PROVIDER, label: '账号主额度', unit: '积分' }],
      wallets: asArray(root.wallets),
      subscription: root.subscription ?? null,
    };
  }

  async welfareCampaigns() {
    const url = this.apiBase + WELFARE_DELIVERY_PATH;
    const response = await this.signedFetch(url, {
      method: 'GET',
      headers: { 'Content-Type': 'application/json', 'Agent-Type': 'PromptCenter' },
    }, { includeHost: true, domainless: true });
    if (!response.ok) return [];
    const data = await this.readJsonResponse(response).catch(() => ({}));
    if (finiteNumber(data?.code, -1) !== 0) return [];
    const rows = asArray(firstDefined(data?.data?.items, data?.data?.campaigns, data?.campaigns, data?.data));
    return rows.map(row => ({
      id: String(firstDefined(row.campaignId, row.id) ?? ''),
      kind: String(firstDefined(row.type, row.kind) ?? ''),
      title: String(firstDefined(row.title, row.name) ?? ''),
      claimable: Boolean(firstDefined(row.claimable, false)),
      status: String(firstDefined(row.status, '')),
      benefitAmount: finiteNumber(firstDefined(row.benefitAmount, row.benefit_amount)),
      benefitUnit: String(firstDefined(row.benefitUnit, row.benefit_unit, '')),
    })).filter(row => row.id);
  }

  async claim(campaignId) {
    const id = String(campaignId ?? '');
    if (!id) return 'NotEligible';
    const dayKey = String(Math.floor((Date.now() + WELFARE_DAY_OFFSET_MS) / 86400000));
    const ledger = readJson(ledgerPath(), { version: WELFARE_LEDGER_VERSION, day: dayKey, attempts: {}, lastAttemptMs: 0, accepted: false, campaigns: {} });
    if (ledger.version !== WELFARE_LEDGER_VERSION || Number(ledger.day) > Number(dayKey)) {
      throw new Error('CodeArts 福利台账版本无效，未提交领取');
    }
    ledger.attempts ??= {};
    ledger.campaigns ??= {};
    const attempt = ledger.attempts[dayKey] ?? { count: 0, lastAt: 0 };
    if (finiteNumber(attempt.count) >= WELFARE_MAX_ATTEMPTS || Date.now() - finiteNumber(attempt.lastAt) < WELFARE_MIN_GAP_MS) {
      return 'Skipped';
    }
    attempt.count = finiteNumber(attempt.count) + 1;
    attempt.lastAt = Date.now();
    ledger.attempts[dayKey] = attempt;
    ledger.day = dayKey;
    ledger.lastAttemptMs = Date.now();
    ledger.accepted = false;
    const idempotentKey = 'claim_' + id + '_' + Date.now();
    ledger.campaigns[idempotentKey] = { campaignId: id, idempotentKey, claimed: false, confirmed: false, createdAt: Date.now() };
    atomicWrite(ledgerPath(), ledger);

    const claimResponse = await this.signedFetch(this.apiBase + WELFARE_CLAIM_PATH, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Agent-Type': 'PromptCenter' },
      body: JSON.stringify({ campaignId: id, idempotentKey, channel: 'IDE' }),
    }, { includeHost: true, domainless: true });
    const claimJson = await this.readJsonResponse(claimResponse).catch(() => ({}));
    if (finiteNumber(claimJson?.code, -1) !== 0 || String(claimJson?.data?.campaignId ?? id) !== id) return 'Skipped';
    ledger.campaigns[idempotentKey].claimed = true;
    atomicWrite(ledgerPath(), ledger);

    const confirmResponse = await this.signedFetch(this.apiBase + WELFARE_CONFIRM_PATH, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Agent-Type': 'PromptCenter' },
      body: JSON.stringify({ campaignId: id }),
    }, { includeHost: true, domainless: true });
    const confirmJson = await this.readJsonResponse(confirmResponse).catch(() => ({}));
    if (finiteNumber(confirmJson?.code, -1) !== 0) return 'Skipped';
    ledger.campaigns[idempotentKey].confirmed = true;
    atomicWrite(ledgerPath(), ledger);

    const after = await this.welfareCampaigns();
    const row = after.find(item => item.id === id);
    if (!row || row.claimable || !['CONFIRMED', 'CONSUMED'].includes(row.status)) {
      return 'Pending';
    }
    ledger.accepted = true;
    atomicWrite(ledgerPath(), ledger);
    return 'Confirmed';
  }
}
