import { randomBytes } from 'node:crypto';
import {
  BASE_URL,
  BENEFIT_CONFIG_PATH,
  CATALOG_TTL_MS,
  CREDIT_CACHE_TTL_MS,
  CREDIT_WINDOW_MS,
  CURRENT_USER_PATH,
  ESTIMATE_GUARD_MS,
  MAX_CATALOG_BYTES,
  MAX_RESPONSE_BYTES,
  PLUGIN_VERSION,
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
import { atomicWrite, displayNameOf, identityOf, ledgerPath, readJson, safeErrorMessage } from './store.js';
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

function mapPackageStatus(rawStatus) {
  const val = String(rawStatus ?? '').trim().toLowerCase();
  if (val === 'normal' || val === 'active') return 'active';
  if (val === 'closed' || val === 'expired') return 'expired';
  if (val === 'freeze' || val === 'frozen') return 'frozen';
  return 'unknown';
}

function describeWelfareError(code, msg) {
  const raw = String(msg ?? '').trim();
  if (code === 40001 || /already|重复|已领/i.test(raw)) return 'AlreadyClaimed';
  if (code === 40002 || /not eligible|不符合|无资格/i.test(raw)) return 'NotEligible';
  if (code === 40003 || /exhaust|已领完|库存/i.test(raw)) return 'Unavailable';
  return raw ? 'Failed: ' + raw : 'Failed';
}

const METER_LABELS = {
  usageDataCodeCompletions: '代码补全额度',
  usageDataChatMessages: '对话消息额度',
  usageTokenChatMessages: '对话 Token 额度',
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
    this.welfareCacheByAccount = new Map();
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
    const credential = options.credential ?? await this.store.ensure(options.accountId);
    const headerMap = new Map([
      ['accept', ['Accept', 'application/json']],
      ['x-language', ['X-Language', UPSTREAM_LANGUAGE]],
      ['plugin-name', ['plugin-name', UPSTREAM_PLUGIN_NAME]],
      ['plugin-version', ['plugin-version', UPSTREAM_PLUGIN_VERSION]],
    ]);
    const extraEntries = init.headers instanceof Headers
      ? [...init.headers.entries()]
      : Array.isArray(init.headers)
        ? init.headers
        : Object.entries(init.headers ?? {});
    for (const [k, v] of extraEntries) {
      if (v !== undefined && v !== null) {
        headerMap.set(String(k).toLowerCase(), [String(k), String(v)]);
      }
    }
    const headers = [...headerMap.values()];
    const signed = signRequest(init.method ?? 'GET', url, headers, init.body ?? '', credential, Boolean(options.includeHost), options);
    const outgoing = new Headers(Object.fromEntries(signed));
    outgoing.set('user-agent', 'CodeArts-DSH/' + PLUGIN_VERSION);
    const response = await fetch(url, {
      ...init,
      headers: outgoing,
      signal: options.signal ?? init.signal ?? AbortSignal.timeout(20000),
    });

    if (!options._retried && !options.skipAuthRetry && (response.status === 401 || response.status === 403)) {
      const id = credential.id || identityOf(credential);
      if (this.store.canRefresh?.(credential)) {
        const preview = await response.clone().text().catch(() => '');
        if (response.status === 401 || /APIG\.030[13]|APIG\.0602|invalid_iam_token|expired/i.test(preview)) {
          try {
            await this.store.forceRefresh(id, credential.securityToken);
            const updated = this.store.findAccount?.(id) ?? await this.store.ensure(id);
            return this.signedFetch(url, init, { ...options, credential: updated, _retried: true });
          } catch {}
        }
      }
    }
    return response;
  }

  async readJsonResponse(response, limit = MAX_RESPONSE_BYTES) {
    const text = await response.text();
    if (text.length > limit) throw new Error('CodeArts 上游响应超出限制');
    try { return JSON.parse(text); }
    catch { throw new Error('CodeArts 上游响应不是合法 JSON'); }
  }

  async fetchCurrentUser(credential) {
    try {
      const response = await this.signedFetch(this.baseUrl + CURRENT_USER_PATH, {
        method: 'GET',
        headers: { 'Content-Type': 'application/json', 'Agent-Type': 'PromptCenter' },
      }, { credential, skipAuthRetry: true, signal: AbortSignal.timeout(10000) });
      if (!response.ok) return null;
      const json = await this.readJsonResponse(response);
      const data = json?.data ?? json ?? {};
      const userId = String(firstDefined(data.user_id, data.userId, '') ?? '').trim();
      const userName = String(firstDefined(data.user_name, data.userName, data.nick_name, data.nickName, '') ?? '').trim();
      const domainId = String(firstDefined(data.domain_id, data.domainId, '') ?? '').trim();
      if (!userId && !userName && !domainId) return null;
      return { userId, userName, domainId };
    } catch {
      return null;
    }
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

  creditRows(root, nowOverride) {
    const now = nowOverride ?? this.clockNow();
    const rows = [];
    const seen = new Set();
    const add = (name, remain, total, used, expireAt, unit = '积分') => {
      const value = finiteNumber(remain);
      const totalValue = finiteOptional(total);
      if (!(value > 0) && !(totalValue !== undefined && totalValue > 0)) return;
      const effTotal = totalValue !== undefined && totalValue > 0 ? totalValue : value;
      const usedValue = finiteOptional(used);
      const effUsed = usedValue !== undefined && usedValue >= 0
        ? usedValue
        : (effTotal > value ? Math.max(0, effTotal - value) : 0);
      const percent = effTotal > 0 ? Math.min(100, Math.max(0, Math.round((effUsed / effTotal) * 100))) : 0;
      const row = {
        name: String(name ?? '积分'),
        remain: value,
        startAt: null,
        expireAt: validExpiry(expireAt, now) ? expireAt : null,
        total: effTotal,
        used: effUsed,
        percent,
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
      const total = finiteOptional(firstDefined(metric.package_credit_amount, metric.total, metric.creditTotal));
      const used = finiteOptional(firstDefined(metric.package_credit_used, metric.used, metric.creditUsed));
      if (mName === 'usageTotalPackageCredit') {
        if (remain !== undefined || (total !== undefined && total > 0)) {
          totalRow = { label, total, used, remain: remain ?? 0 };
        }
        continue;
      }
      if (remain === undefined || (!(remain > 0) && !(total && total > 0))) continue;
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
    const totalAmount = totalRow?.total ?? finiteOptional(getRoot('package_credit_total', 'creditTotal'));
    const duplicateTotal = anyPart && totalRemain > 0 && Math.abs(partsSum - totalRemain) <= Math.max(Math.abs(totalRemain) * 1e-6, Number.EPSILON);
    const expiring = finiteNumber(firstDefined(root.package_credit_expiring_amount, root.expiringAmount, metricMap.get('usageTotalPackageCredit')?.package_credit_expiring_amount));

    if (!duplicateTotal && (totalRemain > 0 || (totalAmount !== undefined && totalAmount > 0))) {
      const expiry = expiring > 0 ? now + CREDIT_WINDOW_MS - ESTIMATE_GUARD_MS : fallbackExpiry;
      add(
        '套餐积分',
        totalRemain,
        totalAmount,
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
    const credential = options.credential ?? await this.store.ensure(options.accountId);
    const accountId = credential.id || identityOf(credential);
    const now = options.clockNow ?? this.clockNow();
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
    const credits = this.creditRows(root, now);
    const metrics = asArray(root.metrics);
    const totalMetric = metrics.find(m => m?.name === 'usageTotalPackageCredit' || m?.key === 'package_credit_remain');
    const tokenMetric = metrics.find(m => m?.name === 'usageTokenChatMessages');

    const sumFromRows = credits.reduce((acc, row) => acc + finiteNumber(row.remain), 0);
    const rawAvailable = finiteNumber(firstDefined(
      totalMetric?.package_credit_remain,
      root.package_credit_remain,
      root.creditRemain,
      root.available,
    ));
    const available = sumFromRows > 0 ? sumFromRows : rawAvailable;

    const totalCredit = finiteOptional(totalMetric?.package_credit_amount)
      ?? (credits.length ? credits.reduce((acc, r) => acc + finiteNumber(r.total), 0) : undefined);
    const usedCredit = finiteOptional(totalMetric?.package_credit_used)
      ?? (credits.length ? credits.reduce((acc, r) => acc + finiteNumber(r.used), 0) : undefined);
    const rawPct = finiteOptional(totalMetric?.value);
    const usagePercent = rawPct !== undefined
      ? Math.min(100, Math.max(0, Math.round(rawPct)))
      : (totalCredit && totalCredit > 0 && usedCredit !== undefined
        ? Math.min(100, Math.max(0, Math.round((usedCredit / totalCredit) * 100)))
        : undefined);

    const pkg = root.package && typeof root.package === 'object' ? root.package : null;
    const planName = String(firstDefined(
      pkg?.package_name_cn,
      pkg?.package_name_en,
      root.plan_name,
      root.planName,
      root.subscription?.planName,
    ) ?? '').trim();
    const planStatus = mapPackageStatus(pkg?.status ?? root.status);
    const isCreditPackage = Boolean(pkg?.is_credit_package ?? (totalCredit !== undefined && totalCredit > 0) ?? credits.length > 0);
    const isTokenPackage = Boolean(pkg?.is_token_package);
    const resetDate = String(firstDefined(root.end_date, root.endDate, pkg?.end_time, '') ?? '').trim();
    const packageUrl = String(firstDefined(pkg?.package_url, root.package_url, '') ?? '').trim();

    const wallets = [];
    for (const metric of metrics) {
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

    const tokenQuota = tokenMetric && (finiteNumber(tokenMetric.package_token_amount) > 1 || finiteNumber(tokenMetric.usage_token_num) > 0)
      ? {
          usedTokens: finiteNumber(tokenMetric.usage_token_num),
          totalTokens: finiteNumber(tokenMetric.package_token_amount),
          remainTokens: Math.max(0, finiteNumber(tokenMetric.package_token_amount) - finiteNumber(tokenMetric.usage_token_num)),
        }
      : undefined;

    const expiringRows = credits.filter(r => typeof r.expireAt === 'number' && validExpiry(r.expireAt, now));
    const metricExpiring = finiteNumber(firstDefined(totalMetric?.package_credit_expiring_amount, root.package_credit_expiring_amount));
    const expiring7dAmount = Math.max(
      expiringRows.reduce((acc, r) => acc + finiteNumber(r.remain), 0),
      metricExpiring,
    );
    const nearestExpireAt = expiringRows.length
      ? Math.min(...expiringRows.map(r => r.expireAt))
      : null;
    const rawResetMs = parseDateMs(firstDefined(root.end_date, root.endDate, root.subscription?.endDate, root.subscription?.end_date, pkg?.end_time));
    const resetExpireAt = rawResetMs && rawResetMs > now ? rawResetMs : null;

    const batches = [];
    for (const batch of asArray(root.creditBatches ?? root.credit_batches ?? root.batches ?? root.data?.creditBatches)) {
      const remain = finiteNumber(firstDefined(batch?.remain, batch?.amount, batch?.balance));
      const expireAt = parseDateMs(firstDefined(batch?.expireAt, batch?.expire_at, batch?.endDate, batch?.end_date));
      if (remain > 0 && expireAt && expireAt > now) {
        batches.push({
          name: String(firstDefined(batch?.name, batch?.title, '积分批次')),
          remain: Math.round(remain * 100) / 100,
          expireAt,
          within7d: expireAt <= now + CREDIT_WINDOW_MS,
          estimated: false,
          unit: String(firstDefined(batch?.unit, '积分')),
        });
      }
    }
    if (batches.length === 0) {
      let est7dSum = 0;
      for (const row of credits) {
        if (typeof row.expireAt === 'number' && row.expireAt > now && row.remain > 0) {
          const isEstimated = row.name === '即将到期积分';
          if (isEstimated) est7dSum += row.remain;
          batches.push({
            name: row.name,
            remain: Math.round(row.remain * 100) / 100,
            expireAt: row.expireAt,
            within7d: row.expireAt <= now + CREDIT_WINDOW_MS,
            estimated: isEstimated,
            unit: row.unit || '积分',
          });
        }
      }
      if (resetExpireAt && resetExpireAt > now + CREDIT_WINDOW_MS) {
        let addedNon7d = false;
        for (const row of credits) {
          if (row.expireAt || !(row.remain > 0)) continue;
          let rem = row.remain;
          if (row.name === '赠送积分' && est7dSum > 0) {
            rem = Math.max(0, rem - est7dSum);
            est7dSum = 0;
          }
          if (rem > 0.005) {
            addedNon7d = true;
            batches.push({
              name: row.name,
              remain: Math.round(rem * 100) / 100,
              expireAt: resetExpireAt,
              within7d: false,
              estimated: false,
              unit: row.unit || '积分',
            });
          }
        }
        if (!addedNon7d && available > est7dSum + 0.005) {
          batches.push({
            name: (planName || '套餐') + '积分',
            remain: Math.round((available - est7dSum) * 100) / 100,
            expireAt: resetExpireAt,
            within7d: false,
            estimated: false,
            unit: '积分',
          });
        }
      }
    }
    batches.sort((a, b) => a.expireAt - b.expireAt);
    const scheduleExpireAt = batches.length > 0 ? batches[0].expireAt : resetExpireAt;
    const nearestBatchAmount = scheduleExpireAt
      ? Math.round(
          batches
            .filter(b => Math.abs(b.expireAt - scheduleExpireAt) <= 60_000)
            .reduce((sum, b) => sum + b.remain, 0) * 100,
        ) / 100
      : undefined;

    let availableView;
    if (available > 0) availableView = '可用 ' + compact(available) + ' 积分';
    else if (totalCredit && totalCredit > 0) availableView = '积分已用尽 (0 / ' + compact(totalCredit) + ')';
    else if (isTokenPackage && tokenQuota) availableView = 'Token 套餐（剩余 ' + compact(tokenQuota.remainTokens) + '）';
    else availableView = '暂无可用积分';

    const snapshot = {
      available,
      availableView,
      planName,
      planStatus,
      isCreditPackage,
      isTokenPackage,
      ...(totalCredit !== undefined ? { totalCredit } : {}),
      ...(usedCredit !== undefined ? { usedCredit } : {}),
      ...(usagePercent !== undefined ? { usagePercent } : {}),
      ...(resetDate ? { resetDate } : {}),
      ...(packageUrl ? { packageUrl } : {}),
      fetchedAt: now,
      source: 'account',
      credits,
      sources: [{ name: 'account', label: '账号主额度', remain: available, total: totalCredit, used: usedCredit, unit: '积分' }],
      wallets,
      ...(tokenQuota ? { tokenQuota } : {}),
      subscription: {
        planName,
        planCode: String(pkg?.spec_code ?? ''),
        resetDate,
        status: planStatus,
      },
      ...(expiring7dAmount > 0 ? { expiring7dAmount } : {}),
      nearestExpireAt,
      scheduleExpireAt,
      ...(nearestBatchAmount !== undefined && nearestBatchAmount > 0 ? { nearestBatchAmount } : {}),
      resetExpireAt,
      batches,
    };

    this.usageCache.set(accountId, { atMs: now, credits: snapshot });
    return snapshot;
  }

  /** 并发拉取所有可签名账号的积分，并汇总跨账号总池。 */
  async usageForAllAccounts(force = false) {
    const allAccounts = (this.store.accounts ?? []).filter(a => a && a.accessKeyId && a.secretAccessKey && a.loginType !== 'web-cookie');
    const activeId = this.store.getActiveId?.();
    const batchNow = this.clockNow();
    await Promise.allSettled(allAccounts.map(async acc => {
      const id = acc.id || identityOf(acc);
      if (acc.needsRelogin) return;
      try {
        const cred = await this.store.ensure(id);
        await this.usage({ credential: cred, force, clockNow: batchNow });
      } catch (err) {
        this.usageCache.set(id, {
          atMs: batchNow,
          credits: this.usageCache.get(id)?.credits,
          error: safeErrorMessage(err),
        });
      }
    }));

    let totalAvailable = 0;
    let totalQuota = 0;
    let totalUsed = 0;
    let totalExpiring7d = 0;
    let nearestExpireAt = null;
    let nearestAccountId;
    let nearestAccountName;
    let nearestBatchAmount;
    let scheduleNearestExpireAt = null;
    let scheduleNearestAccountId;
    let scheduleNearestAccountName;
    let scheduleNearestBatchAmount;
    let loadedCount = 0;

    for (const acc of allAccounts) {
      const id = acc.id || identityOf(acc);
      const name = displayNameOf(acc);
      const cached = this.usageCache.get(id)?.credits;
      if (!cached) continue;
      loadedCount += 1;
      const avail = finiteNumber(cached.available);
      totalAvailable += avail;
      totalQuota += finiteNumber(cached.totalCredit, cached.available);
      totalUsed += finiteNumber(cached.usedCredit);
      totalExpiring7d += finiteNumber(cached.expiring7dAmount);
      if (avail > 0 && typeof cached.nearestExpireAt === 'number' && cached.nearestExpireAt > 0) {
        const amt = finiteNumber(cached.nearestBatchAmount ?? cached.expiring7dAmount);
        const estBoth = Boolean(cached.batches?.[0]?.estimated);
        if (
          nearestExpireAt === null ||
          cached.nearestExpireAt < nearestExpireAt - (estBoth ? 10_000 : 0) ||
          (Math.abs(cached.nearestExpireAt - nearestExpireAt) <= (estBoth ? 10_000 : 0) && amt > (nearestBatchAmount ?? 0))
        ) {
          nearestExpireAt = cached.nearestExpireAt;
          nearestAccountId = id;
          nearestAccountName = name;
          nearestBatchAmount = amt;
        }
      }
      const schedExp = typeof cached.scheduleExpireAt === 'number' && cached.scheduleExpireAt > 0
        ? cached.scheduleExpireAt
        : (typeof cached.nearestExpireAt === 'number' && cached.nearestExpireAt > 0 ? cached.nearestExpireAt : null);
      if (avail > 0 && schedExp) {
        const amt = finiteNumber(cached.nearestBatchAmount ?? cached.expiring7dAmount ?? cached.available);
        const estBoth = Boolean(cached.batches?.[0]?.estimated);
        if (
          scheduleNearestExpireAt === null ||
          schedExp < scheduleNearestExpireAt - (estBoth ? 10_000 : 0) ||
          (Math.abs(schedExp - scheduleNearestExpireAt) <= (estBoth ? 10_000 : 0) && amt > (scheduleNearestBatchAmount ?? 0))
        ) {
          scheduleNearestExpireAt = schedExp;
          scheduleNearestAccountId = id;
          scheduleNearestAccountName = name;
          scheduleNearestBatchAmount = amt;
        }
      }
    }

    const activeCache = activeId ? this.usageCache.get(activeId) : undefined;
    return {
      activeCredits: activeCache?.credits,
      activeError: activeCache?.error,
      summary: {
        totalAvailable,
        totalQuota,
        totalUsed,
        totalExpiring7d,
        nearestExpireAt,
        ...(nearestAccountId ? { nearestAccountId, nearestAccountName } : {}),
        ...(nearestBatchAmount !== undefined && nearestBatchAmount > 0 ? { nearestBatchAmount } : {}),
        scheduleNearestExpireAt,
        ...(scheduleNearestAccountId ? { scheduleNearestAccountId, scheduleNearestAccountName } : {}),
        ...(scheduleNearestBatchAmount !== undefined && scheduleNearestBatchAmount > 0 ? { scheduleNearestBatchAmount } : {}),
        accountCount: allAccounts.length,
        loadedCount,
      },
    };
  }

  async welfareRequest(path, method, credential, bodyObj, signal) {
    const url = this.baseUrl + path;
    const body = bodyObj !== undefined ? JSON.stringify(bodyObj) : undefined;
    const headers = {
      'Content-Type': 'application/json',
      'X-Language': 'zh-cn',
      'x-snap-traceid': randomBytes(16).toString('hex'),
      'Agent-Type': 'PromptCenter',
      ...(credential.securityToken ? { 'x-auth-token': credential.securityToken } : {}),
    };
    const response = await this.signedFetch(url, {
      method,
      headers,
      ...(body !== undefined ? { body } : {}),
    }, { credential, includeHost: false, domainless: false, signal });
    const text = await response.text().catch(() => '');
    if (!response.ok) {
      throw new Error('HTTP ' + response.status + (text ? '：' + text.slice(0, 200) : ''));
    }
    let parsed;
    try {
      parsed = JSON.parse(text);
    } catch {
      throw new Error('福利接口返回非 JSON：' + text.slice(0, 200));
    }
    return parsed;
  }

  async welfareCampaigns(force = false, options = {}) {
    const credential = options.credential ?? await this.store.ensure(options.accountId);
    const accountId = credential.id || identityOf(credential);
    const now = this.clockNow();
    const acctCached = this.welfareCacheByAccount.get(accountId);
    if (!force && acctCached && now - acctCached.atMs < WELFARE_CACHE_TTL_MS) {
      this.welfareCache = acctCached;
      return acctCached.value;
    }

    let data;
    try {
      data = await this.welfareRequest(WELFARE_DELIVERY_PATH, 'GET', credential, undefined, options.signal);
    } catch (err) {
      if (acctCached?.value) return acctCached.value;
      throw err;
    }

    const code = finiteNumber(data?.code, 0);
    if (code !== 0 && data?.code !== undefined) {
      const msg = String(data?.message ?? data?.error_msg ?? 'code=' + code);
      if (acctCached?.value) return acctCached.value;
      throw new Error('获取福利活动失败：' + msg);
    }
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
        status: String(firstDefined(row.status) ?? ''),
        benefitAmount: finiteNumber(firstDefined(row.benefitAmount, row.benefit_amount)),
        benefitUnit: String(firstDefined(row.benefitUnit, row.benefit_unit) ?? ''),
      };
    }).filter(row => row.id);
    const entry = { atMs: now, value: mapped };
    this.welfareCacheByAccount.set(accountId, entry);
    this.welfareCache = entry;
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

  async claim(campaignId, options = {}) {
    const id = String(campaignId ?? '');
    if (!id) return 'NotEligible';
    const credential = options.credential ?? await this.store.ensure(options.accountId);
    const now = this.clockNow();
    const dayKey = String(Math.floor((now + WELFARE_DAY_OFFSET_MS) / 86400000));
    const ledger = readJson(ledgerPath(), { version: WELFARE_LEDGER_VERSION, day: dayKey, attempts: {}, lastAttemptMs: 0, accepted: false, campaigns: {} });
    if (ledger.version !== WELFARE_LEDGER_VERSION || Number(ledger.day) > Number(dayKey)) {
      throw new Error('CodeArts 福利台账版本无效，未提交领取');
    }
    ledger.attempts ??= {};
    ledger.campaigns ??= {};
    const attempt = ledger.attempts[dayKey] ?? { count: 0, lastAt: 0 };
    if (finiteNumber(attempt.count) >= WELFARE_MAX_ATTEMPTS || (!options.ignoreMinGap && now - finiteNumber(attempt.lastAt) < WELFARE_MIN_GAP_MS)) {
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

    let claimJson;
    try {
      claimJson = await this.welfareRequest(WELFARE_CLAIM_PATH, 'POST', credential, {
        campaignId: Number(id) || id,
        idempotentKey,
        channel: 'IDE',
      });
    } catch (err) {
      const outcome = 'Failed: ' + safeErrorMessage(err);
      ledger.lastOutcome = outcome;
      atomicWrite(ledgerPath(), ledger);
      return outcome;
    }

    const claimCode = finiteNumber(claimJson?.code, 0);
    if (claimCode !== 0 && claimJson?.code !== undefined) {
      const outcome = describeWelfareError(claimCode, claimJson?.message);
      ledger.lastOutcome = outcome;
      if (outcome === 'AlreadyClaimed') ledger.accepted = true;
      atomicWrite(ledgerPath(), ledger);
      return outcome;
    }
    ledger.campaigns[idempotentKey].claimed = true;
    atomicWrite(ledgerPath(), ledger);

    let confirmJson;
    try {
      confirmJson = await this.welfareRequest(WELFARE_CONFIRM_PATH, 'POST', credential, {
        campaignId: Number(id) || id,
      });
    } catch (err) {
      const outcome = 'Failed: ' + safeErrorMessage(err);
      ledger.lastOutcome = outcome;
      atomicWrite(ledgerPath(), ledger);
      return outcome;
    }

    const confirmCode = finiteNumber(confirmJson?.code, 0);
    if (confirmCode !== 0 && confirmJson?.code !== undefined) {
      const outcome = describeWelfareError(confirmCode, confirmJson?.message);
      ledger.lastOutcome = outcome;
      atomicWrite(ledgerPath(), ledger);
      return outcome;
    }
    ledger.campaigns[idempotentKey].confirmed = true;
    atomicWrite(ledgerPath(), ledger);

    const after = await this.welfareCampaigns(true, { credential }).catch(() => []);
    const row = after.find(item => item.id === id);
    if (row && (row.claimable || !['CONFIRMED', 'CONSUMED'].includes(row.status))) {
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
