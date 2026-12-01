import {
  BASE_URL,
  BENEFIT_CONFIG_PATH,
  CATALOG_TTL_MS,
  CREDIT_CACHE_TTL_MS,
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
  WELFARE_CACHE_TTL_MS,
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

function finiteOptional(value) {
  if (value === undefined || value === null || value === '') return undefined;
  const parsed = typeof value === 'string' ? Number(value.trim()) : Number(value);
  return Number.isFinite(parsed) ? parsed : undefined;
}

function parseDateMs(value) {
  if (value === undefined || value === null || value === '') return undefined;
  if (typeof value === 'number' && Number.isFinite(value)) return value < 1e12 ? value * 1000 : value;
  const raw = String(value).trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) {
    const parsed = Date.parse(raw + 'T00:00:00.000Z');
    return Number.isFinite(parsed) ? parsed + 24 * 60 * 60 * 1000 : undefined;
  }
  const numeric = Number(raw);
  if (Number.isFinite(numeric)) return numeric < 1e12 ? numeric * 1000 : numeric;
  let normalized = raw.replace(' ', 'T');
  if (!/[zZ]|[+-]\d\d:?\d\d$/.test(normalized)) normalized += '+08:00';
  const parsed = Date.parse(normalized);
  return Number.isFinite(parsed) ? parsed : undefined;
}

function validExpiry(value, now = Date.now()) {
  return typeof value === 'number' && value > now && value <= now + CREDIT_WINDOW_MS;
}

function compact(value) {
  const number = finiteNumber(value);
  if (!Number.isFinite(number) || number === 0) return '0';
  if (Math.abs(number - Math.round(number)) < 1e-6) return String(Math.round(number));
  return number.toFixed(2).replace(/\.?0+$/, '');
}

function displayEnabled(row) {
  const params = row?.model_parameters;
  if (row?.enable === false || params?.enabled === false) return false;
  return row?.display_enabled !== false && row?.displayEnabled !== false && params?.display_enabled !== false;
}

function parseCredits(row) {
  const credits = asArray(row?.credit ?? row?.credits);
  const active = credits.find(item => String(item?.status ?? '').trim() === '0' && Number(item?.input_from ?? -1) === 0)
    ?? credits.find(item => String(item?.status ?? '').trim() === '0');
  return String(firstDefined(active?.ratio_display, active?.ratioDisplay, '') ?? '');
}

function modelRow(raw, source, benefit = false) {
  const params = raw?.model_parameters ?? {};
  const id = String(firstDefined(
    params?.model_id,
    raw?.model_alias,
    params?.model_alias,
    raw?.model_id,
    raw?.modelId,
    raw?.model,
    raw?.id,
    raw?.agent_id,
    raw?.original_id,
  ) ?? '').trim();
  if (!id) return null;
  const name = String(firstDefined(raw?.model_name, params?.model_alias, raw?.name, raw?.title, id) ?? id).trim() || id;
  const contextWindow = finiteNumber(firstDefined(params?.context_window, raw?.context_window, raw?.contextWindow, raw?.context_length), 0);
  const maxOutputTokens = Math.min(finiteNumber(firstDefined(params?.max_tokens, raw?.max_tokens, raw?.maxTokens, raw?.max_output_tokens), 0), 65536);
  return {
    id,
    name,
    providerModel: String(firstDefined(params?.model_id, raw?.model_id, id)),
    supportsImages: Boolean(firstDefined(params?.supports_images, raw?.supports_images, raw?.supportsImages, false)),
    supportsToolCall: true,
    source,
    benefit: benefit || source === 'benefit',
    contextWindow: contextWindow > 0 ? contextWindow : undefined,
    maxOutputTokens: maxOutputTokens > 0 ? maxOutputTokens : undefined,
    description: String(firstDefined(params?.model_desc_en, params?.model_desc, raw?.model_desc_en, raw?.model_desc, raw?.description, '') ?? ''),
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

const METER_LABELS = {
  usageDataCodeCompletions: '代码补全额度',
  usageDataChatMessages: '对话消息额度',
  usageTokenChatMessages: '对话 token 额度',
  usageTotalPackageCredit: '套餐积分',
  usageBasicPackageCredit: '基础包积分',
  usageOnDemandPackageCredit: '按需付费积分',
  usageBonusPackageCredit: '赠送积分',
};

export class CodeArtsUpstreamClient {
  constructor(store, options = {}) {
    this.store = store;
    this.baseUrl = String(options.baseUrl ?? BASE_URL).replace(/\/$/, '');
    this.apiBase = String(options.apiBase ?? RESOURCE_URL).replace(/\/$/, '');
    this.models = [];
    this.modelsFetchedAt = 0;
    this.modelWarnings = [];
    this.usageCache = new Map();
    this.welfareCache = undefined;
    this.sessionOpen = options.sessionOpen;
    this.sessionClose = options.sessionClose;
    this.clockNow = options.clockNow ?? (() => Date.now());
  }

  setBases(baseUrl, apiBase) {
    if (baseUrl) this.baseUrl = String(baseUrl).replace(/\/$/, '');
    if (apiBase) this.apiBase = String(apiBase).replace(/\/$/, '');
    this.modelsFetchedAt = 0;
  }

  catalogStatus() {
    return {
      refreshedAtMs: this.modelsFetchedAt || undefined,
      warnings: [...this.modelWarnings],
      count: this.models.length,
    };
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
    const now = this.clockNow();
    if (!force && this.models.length && now - this.modelsFetchedAt < CATALOG_TTL_MS) return this.models;
    const warnings = [];
    const groups = [];
    const read = async (url, agentType = '', includeHost = false, domainless = false) => {
      const headers = {
        'Content-Type': 'application/json',
        client_version: 'Vscode_' + UPSTREAM_PLUGIN_VERSION,
        is_confidential: 'false',
      };
      if (agentType) headers['Agent-Type'] = agentType;
      const response = await this.signedFetch(url, { method: 'GET', headers }, { includeHost, domainless });
      if (!response.ok) {
        const errBody = (await response.text().catch(() => '')).trim().slice(0, 200);
        throw new Error('HTTP ' + response.status + (errBody ? '：' + errBody : ''));
      }
      return this.readJsonResponse(response, MAX_CATALOG_BYTES);
    };

    try {
      const escape = formEncode(UPSTREAM_PLUGIN_VERSION);
      const agentUrl = this.baseUrl + '/v1/agent-center/agents/useragents?offset=0&limit=100&is_primary_agent=true&supported_client=VSCODE&min_compatible_plugin_version=' + escape;
      const agentData = await read(agentUrl, 'AgentCenter');
      const agents = asArray(firstDefined(agentData?.data?.agents, agentData?.agents, agentData?.data));
      const details = [];
      for (const agent of agents.slice(0, 100)) {
        const id = firstDefined(agent?.agent_id, agent?.original_id);
        if (!id) continue;
        try {
          const data = await read(this.baseUrl + '/v1/agent-center/agents/detail?agent_id=' + formEncode(id), 'AgentCenter');
          details.push(...asArray(firstDefined(data?.data?.gpts?.models, data?.gpts?.models, data?.data?.models)));
        } catch (error) { warnings.push('agent 目录 ' + id + '：' + String(error?.message ?? error)); }
      }
      groups.push(['agent', details]);
    } catch (error) { warnings.push('agent 列表：' + String(error?.message ?? error)); }

    try {
      const data = await read(this.baseUrl + '/v1/model/builtin', 'PromptCenter');
      groups.push(['builtin', firstDefined(data?.payload?.builtinModels, data?.builtinModels, data?.data?.builtinModels)]);
    } catch (error) { warnings.push('builtin 目录：' + String(error?.message ?? error)); }

    try {
      const gate = await read(this.baseUrl + '/v1/benefit-gateway-config', 'PromptCenter');
      if (firstDefined(gate?.enabled, gate?.payload?.enabled, gate?.data?.enabled) === true) {
        const data = await read(this.apiBase + BENEFIT_CONFIG_PATH, '', true, true);
        if (String(firstDefined(data?.payload?.error_code, data?.error_code, '0000')) === '0000') {
          const rawBenefit = asArray(firstDefined(data?.payload?.result?.models, data?.result?.models, data?.data?.models));
          rawBenefit.sort((a, b) => finiteNumber(a?.sort, 0) - finiteNumber(b?.sort, 0));
          groups.push(['benefit', rawBenefit]);
        }
      }
    } catch (error) { warnings.push('福利目录：' + String(error?.message ?? error)); }

    const merged = mergeModels(groups);
    if (merged.length === 0) warnings.push('该账号没有返回任何可用模型');
    this.models = merged;
    this.modelWarnings = warnings;
    this.modelsFetchedAt = merged.length ? this.clockNow() : 0;
    if (merged.length === 0 && warnings.length) throw new Error(warnings[0]);
    return this.models;
  }

  async listModels(force = false) {
    try { await this.refreshModels(force); } catch {}
    return this.models;
  }

  async openSession(context = {}) {
    if (typeof this.sessionOpen !== 'function') return undefined;
    const result = await this.sessionOpen(context);
    const id = typeof result === 'string' ? result : result?.id ?? result?.sessionId ?? result?.session_id;
    return id === undefined || id === '' ? undefined : String(id);
  }

  async closeSession(context = {}) {
    if (typeof this.sessionClose !== 'function') return;
    try { await this.sessionClose(context); } catch {}
  }

  creditRows(root) {
    const now = this.clockNow();
    const rows = [];
    const seen = new Set();
    const add = (name, remain, total, used, expireAt, unit = '积分') => {
      const value = finiteNumber(remain);
      if (!(value > 0)) return;
      const totalValue = finiteOptional(total);
      const usedValue = finiteOptional(used);
      const row = {
        name: String(name ?? '积分'),
        remain: value,
        startAt: null,
        expireAt: validExpiry(expireAt, now) ? expireAt : null,
        total: totalValue !== undefined && totalValue > 0 ? totalValue : value,
        used: usedValue !== undefined && usedValue >= 0 ? usedValue : (totalValue && totalValue > value ? Math.max(0, totalValue - value) : 0),
        unit: String(unit || '积分'),
      };
      const key = row.name + ':' + compact(row.remain) + ':' + String(row.expireAt ?? '');
      if (seen.has(key)) return;
      seen.add(key);
      rows.push(row);
    };

    const metrics = asArray(root.metrics ?? root.metric ?? root.data?.metrics);
    const metricMap = new Map();
    for (const metric of metrics) {
      const mName = String(firstDefined(metric?.name, metric?.key, metric?.code, '') ?? '').trim();
      const show = metric?.show !== false && metric?.show !== 'false';
      if (mName && show) metricMap.set(mName, metric);
    }

    const endDate = parseDateMs(firstDefined(root.end_date, root.endDate, root.subscription?.endDate, root.subscription?.end_date));
    const fallbackExpiry = validExpiry(endDate, now) ? endDate : undefined;

    let partsSum = 0;
    let anyPart = false;
    let totalRow = null;

    for (const [mName, metric] of metricMap.entries()) {
      const label = METER_LABELS[mName] || mName;
      const remain = finiteOptional(firstDefined(metric.package_credit_remain, metric.remain, metric.creditRemaining, metric.value));
      if (remain === undefined || !(remain > 0)) continue;
      const total = finiteOptional(firstDefined(metric.package_credit_amount, metric.total, metric.creditTotal));
      const used = finiteOptional(firstDefined(metric.package_credit_used, metric.used, metric.creditUsed));
      if (mName === 'usageTotalPackageCredit') {
        totalRow = { label, total, used, remain };
        continue;
      }
      partsSum += remain;
      anyPart = true;
      add(label, remain, total, used, fallbackExpiry, '积分');
    }

    const getRoot = (...keys) => {
      for (const key of keys) {
        const val = firstDefined(root[key], root[key.replace(/([a-z])([A-Z])/g, '$1_$2').toLowerCase()]);
        if (val !== undefined && val !== '') return val;
      }
      return undefined;
    };

    if (!anyPart) {
      for (const [mName, label] of Object.entries(METER_LABELS)) {
        if (mName === 'usageTotalPackageCredit') continue;
        const val = finiteOptional(getRoot(mName));
        if (val !== undefined && val > 0) {
          partsSum += val;
          anyPart = true;
          add(label, val, undefined, undefined, fallbackExpiry, '积分');
        }
      }
    }

    const totalRemain = totalRow ? totalRow.remain : finiteNumber(getRoot('usageTotalPackageCredit', 'package_credit_remain', 'creditRemain'));
    const duplicateTotal = anyPart && totalRemain > 0 && Math.abs(partsSum - totalRemain) <= Math.max(Math.abs(totalRemain) * 1e-6, Number.EPSILON);
    const expiring = finiteNumber(firstDefined(root.package_credit_expiring_amount, root.expiringAmount));

    if (!duplicateTotal && totalRemain > 0) {
      const expiry = expiring > 0 ? now + CREDIT_WINDOW_MS - ESTIMATE_GUARD_MS : fallbackExpiry;
      add(
        '套餐积分',
        totalRemain,
        totalRow?.total ?? firstDefined(root.package_credit_total, root.creditTotal),
        totalRow?.used,
        expiry,
        '积分',
      );
    } else if (expiring > 0) {
      add('即将到期积分', expiring, expiring, 0, now + CREDIT_WINDOW_MS - ESTIMATE_GUARD_MS, '积分');
    }

    for (const batch of asArray(root.creditBatches ?? root.credit_batches ?? root.batches ?? root.data?.creditBatches)) {
      const remain = finiteNumber(firstDefined(batch.remain, batch.amount, batch.balance));
      const expireAt = parseDateMs(firstDefined(batch.expireAt, batch.expire_at, batch.endDate, batch.end_date));
      add(
        String(firstDefined(batch.name, batch.title, '积分批次')),
        remain,
        firstDefined(batch.total, batch.totalAmount),
        firstDefined(batch.used),
        expireAt,
        firstDefined(batch.unit, '积分'),
      );
    }
    return rows;
  }

  getCachedUsage(accountId) {
    if (!accountId) return undefined;
    return this.usageCache.get(accountId);
  }

  clearUsageCache(accountId) {
    if (accountId) this.usageCache.delete(accountId);
    else this.usageCache.clear();
  }

  async usage(options = {}) {
    const credential = options.credential ?? await this.store.ensure();
    const accountId = credential.id || identityOf(credential);
    const now = this.clockNow();
    const cached = this.usageCache.get(accountId);
    if (!options.force && cached && now - cached.atMs < CREDIT_CACHE_TTL_MS && cached.credits) {
      return cached.credits;
    }

    const url = this.baseUrl + STATISTICS_PATH;
    const response = await this.signedFetch(url, { method: 'GET' }, { credential });
    if (!response.ok) {
      const text = (await response.text()).slice(0, 300);
      const err = 'CodeArts 统计接口返回 HTTP ' + response.status + '：' + text;
      this.usageCache.set(accountId, { atMs: now, error: err });
      throw new Error(err);
    }
    const data = await this.readJsonResponse(response);
    const root = data?.data ?? data ?? {};
    const credits = this.creditRows(root);
    const sumFromRows = credits.reduce((acc, row) => acc + finiteNumber(row.remain), 0);
    const rawAvailable = finiteNumber(firstDefined(
      root.package_credit_remain,
      root.creditRemain,
      root.available,
      asArray(root.metrics).find?.(m => m?.key === 'package_credit_remain' || m?.name === 'usageTotalPackageCredit')?.package_credit_remain,
      asArray(root.metrics).find?.(m => m?.key === 'package_credit_remain')?.value,
    ));
    const available = sumFromRows > 0 ? sumFromRows : rawAvailable;

    const pkg = root.package && typeof root.package === 'object' ? root.package : null;
    const planName = String(firstDefined(
      pkg?.package_name_en,
      pkg?.package_name_cn,
      root.plan_name,
      root.planName,
      root.subscription?.planName,
    ) ?? '').trim();

    const wallets = [];
    for (const metric of asArray(root.metrics)) {
      const mName = String(firstDefined(metric?.name, metric?.key, '') ?? '').trim();
      if (!mName || metric?.show === false || metric?.show === 'false') continue;
      const remain = finiteOptional(metric.package_credit_remain);
      const total = finiteOptional(metric.package_credit_amount);
      const used = finiteOptional(metric.package_credit_used);
      const usedTokens = finiteNumber(metric.usage_token_num);
      const allowance = finiteNumber(metric.package_token_amount);
      if (remain === undefined && total === undefined && usedTokens <= 0 && allowance <= 1) continue;
      wallets.push({
        name: mName,
        label: METER_LABELS[mName] || mName,
        remain: remain ?? Math.max(0, allowance - usedTokens),
        total: total ?? (allowance > 1 ? allowance : undefined),
        used: used ?? (usedTokens > 0 ? usedTokens : undefined),
        unit: remain !== undefined ? '积分' : 'token',
      });
    }

    const expiringRows = credits.filter(r => typeof r.expireAt === 'number' && validExpiry(r.expireAt, now));
    const expiring7dAmount = expiringRows.reduce((acc, r) => acc + finiteNumber(r.remain), 0);
    const nearestExpireAt = expiringRows.length
      ? Math.min(...expiringRows.map(r => r.expireAt))
      : null;

    const snapshot = {
      available,
      availableView: available > 0 ? '可用 ' + compact(available) + ' 积分' : '暂无可用积分',
      planName,
      source: 'account',
      credits,
      sources: [{ name: 'account', label: '账号主额度', remain: available, unit: '积分' }],
      wallets,
      subscription: {
        planName,
        planCode: String(pkg?.spec_code ?? ''),
        resetDate: String(root.end_date ?? ''),
      },
      ...(expiring7dAmount > 0 ? { expiring7dAmount } : {}),
      nearestExpireAt,
    };

    this.usageCache.set(accountId, { atMs: now, credits: snapshot });
    return snapshot;
  }

  async welfareCampaigns(force = false) {
    const now = this.clockNow();
    if (!force && this.welfareCache && now - this.welfareCache.atMs < WELFARE_CACHE_TTL_MS) {
      return this.welfareCache.value;
    }
    const url = this.apiBase + WELFARE_DELIVERY_PATH;
    const response = await this.signedFetch(url, {
      method: 'GET',
      headers: { 'Content-Type': 'application/json', 'Agent-Type': 'PromptCenter' },
    }, { includeHost: true, domainless: true });
    if (!response.ok) return this.welfareCache?.value ?? [];
    const data = await this.readJsonResponse(response).catch(() => ({}));
    if (finiteNumber(data?.code, -1) !== 0) return this.welfareCache?.value ?? [];
    const rows = asArray(firstDefined(data?.data?.items, data?.data?.campaigns, data?.campaigns, data?.data));
    const mapped = rows.map(row => {
      const id = String(firstDefined(row.campaignId, row.id) ?? '');
      const kind = String(firstDefined(row.type, row.kind) ?? '');
      return {
        id,
        campaignId: id,
        kind,
        type: kind,
        title: String(firstDefined(row.title, row.name) ?? ''),
        claimable: Boolean(firstDefined(row.claimable, false)),
        status: String(firstDefined(row.status, '')),
        benefitAmount: finiteNumber(firstDefined(row.benefitAmount, row.benefit_amount)),
        benefitUnit: String(firstDefined(row.benefitUnit, row.benefit_unit, '')),
      };
    }).filter(row => row.id);
    this.welfareCache = { atMs: now, value: mapped };
    return mapped;
  }

  welfareLedgerSummary() {
    const now = this.clockNow();
    const dayKey = String(Math.floor((now + WELFARE_DAY_OFFSET_MS) / 86400000));
    const ledger = readJson(ledgerPath(), null);
    if (!ledger || ledger.version !== WELFARE_LEDGER_VERSION) {
      return { todayAttempts: 0, maxAttempts: WELFARE_MAX_ATTEMPTS, day: dayKey };
    }
    const attempt = ledger.attempts?.[dayKey];
    const lastAt = finiteNumber(attempt?.lastAt || ledger.lastAttemptMs);
    const nextEligibleAtMs = lastAt > 0 && now - lastAt < WELFARE_MIN_GAP_MS
      ? lastAt + WELFARE_MIN_GAP_MS
      : undefined;
    return {
      todayAttempts: finiteNumber(attempt?.count),
      maxAttempts: WELFARE_MAX_ATTEMPTS,
      ...(nextEligibleAtMs ? { nextEligibleAtMs } : {}),
      day: dayKey,
      lastOutcome: ledger.lastOutcome || (ledger.accepted ? 'Confirmed' : undefined),
    };
  }

  async claim(campaignId) {
    const id = String(campaignId ?? '');
    if (!id) return 'NotEligible';
    const now = this.clockNow();
    const dayKey = String(Math.floor((now + WELFARE_DAY_OFFSET_MS) / 86400000));
    const ledger = readJson(ledgerPath(), { version: WELFARE_LEDGER_VERSION, day: dayKey, attempts: {}, lastAttemptMs: 0, accepted: false, campaigns: {} });
    if (ledger.version !== WELFARE_LEDGER_VERSION || Number(ledger.day) > Number(dayKey)) {
      throw new Error('CodeArts 福利台账版本无效，未提交领取');
    }
    ledger.attempts ??= {};
    ledger.campaigns ??= {};
    const attempt = ledger.attempts[dayKey] ?? { count: 0, lastAt: 0 };
    if (finiteNumber(attempt.count) >= WELFARE_MAX_ATTEMPTS || now - finiteNumber(attempt.lastAt) < WELFARE_MIN_GAP_MS) {
      return 'Skipped';
    }
    attempt.count = finiteNumber(attempt.count) + 1;
    attempt.lastAt = now;
    ledger.attempts[dayKey] = attempt;
    ledger.day = dayKey;
    ledger.lastAttemptMs = now;
    ledger.accepted = false;
    ledger.lastOutcome = 'Pending';
    const idempotentKey = 'claim_' + id + '_' + now;
    ledger.campaigns[idempotentKey] = { campaignId: id, idempotentKey, claimed: false, confirmed: false, createdAt: now };
    atomicWrite(ledgerPath(), ledger);

    const claimResponse = await this.signedFetch(this.apiBase + WELFARE_CLAIM_PATH, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Agent-Type': 'PromptCenter' },
      body: JSON.stringify({ campaignId: id, idempotentKey, channel: 'IDE' }),
    }, { includeHost: true, domainless: true });
    const claimJson = await this.readJsonResponse(claimResponse).catch(() => ({}));
    if (finiteNumber(claimJson?.code, -1) !== 0 || String(claimJson?.data?.campaignId ?? id) !== id) {
      ledger.lastOutcome = 'Skipped';
      atomicWrite(ledgerPath(), ledger);
      return 'Skipped';
    }
    ledger.campaigns[idempotentKey].claimed = true;
    atomicWrite(ledgerPath(), ledger);

    const confirmResponse = await this.signedFetch(this.apiBase + WELFARE_CONFIRM_PATH, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Agent-Type': 'PromptCenter' },
      body: JSON.stringify({ campaignId: id }),
    }, { includeHost: true, domainless: true });
    const confirmJson = await this.readJsonResponse(confirmResponse).catch(() => ({}));
    if (finiteNumber(confirmJson?.code, -1) !== 0) {
      ledger.lastOutcome = 'Skipped';
      atomicWrite(ledgerPath(), ledger);
      return 'Skipped';
    }
    ledger.campaigns[idempotentKey].confirmed = true;
    atomicWrite(ledgerPath(), ledger);

    const after = await this.welfareCampaigns();
    const row = after.find(item => item.id === id);
    if (!row || row.claimable || !['CONFIRMED', 'CONSUMED'].includes(row.status)) {
      ledger.lastOutcome = 'Pending';
      atomicWrite(ledgerPath(), ledger);
      return 'Pending';
    }
    ledger.accepted = true;
    ledger.lastOutcome = 'Confirmed';
    atomicWrite(ledgerPath(), ledger);
    return 'Confirmed';
  }
}
