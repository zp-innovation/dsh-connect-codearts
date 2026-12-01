import {
  POOL_AUTH_SUSPECT_COOLDOWN_MS,
  POOL_CONCURRENCY_COOLDOWN_MS,
  POOL_CONCURRENCY_MAX_MS,
  POOL_ERROR_BASE_MS,
  POOL_ERROR_MAX_MS,
  POOL_MODEL_BUSY_COOLDOWN_MS,
  POOL_OUT_OF_CREDIT_COOLDOWN_MS,
  POOL_RATE_LIMIT_BASE_MS,
  POOL_RATE_LIMIT_MAX_MS,
  WELFARE_DAY_OFFSET_MS,
} from './constants.js';
import { identityOf, safeErrorMessage } from './store.js';

function dayKeyChina(ms) {
  return new Date(ms + WELFARE_DAY_OFFSET_MS).toISOString().slice(0, 10);
}

function accountIdOf(acc) {
  return acc?.id || identityOf(acc);
}

function isSignable(acc) {
  return Boolean(acc && acc.accessKeyId && acc.secretAccessKey && acc.loginType !== 'web-cookie');
}

function isHardDead(acc) {
  return Boolean(
    acc?.needsRelogin &&
    /invalid_grant|STS5\.1804|多次消费/i.test(String(acc?.needsReloginReason || '')),
  );
}

/**
 * 分类上游失败原因（参考 autoclaw & loomy）：
 * - concurrency-limited: 3 槽位并发占满 (codearts_concurrency_limited / 会话槽开启失败)
 * - rate-limited: HTTP 429 / 限流
 * - out-of-credit: 积分或配额耗尽 / 402
 * - hard-rejected: 凭据明确失效 (invalid_grant / STS5.1804 / needsRelogin)
 * - auth-error: HTTP 401 / 403 / APIG.030x / 签名失败（首次仅短冷却，连续 2 次才剔除）
 * - model-busy: 503 / 模型过载（仅避让该账号上的该模型 45s）
 * - transient-error: 5xx / 空流 / 网络断流（递增短冷却，不永久剔除）
 */
export function classifyPoolFailure(error, statusCode) {
  const status = Number(statusCode ?? error?.statusCode ?? error?.status ?? 0);
  const message = safeErrorMessage(error);
  const lower = message.toLowerCase();

  if (/invalid_grant|sts5\.1804|needsrelogin|多次消费/i.test(message)) {
    return { kind: 'hard-rejected', status, message };
  }
  if (/codearts_concurrency_limited|会话槽开启失败|并发.*上限|concurrency/i.test(message)) {
    return { kind: 'concurrency-limited', status, message };
  }
  if (status === 402 || /out.?of.?credit|insufficient|quota.?exceeded|余额不足|积分不足|配额.*耗尽|额度用尽/i.test(lower)) {
    return { kind: 'out-of-credit', status, message };
  }
  if (status === 429 || /too many requests|rate.?limit|throttl|请求过于频繁|限流/i.test(lower)) {
    return { kind: 'rate-limited', status, message };
  }
  if (status === 401 || status === 403 || /apig\.030|apig\.0602|decrypt token fail|dpop|签名.*失败|unauthorized/i.test(lower)) {
    return { kind: 'auth-error', status, message };
  }
  if (status === 503 || /model.?busy|overloaded|service unavailable|繁忙|过载/i.test(lower)) {
    return { kind: 'model-busy', status, message };
  }
  return { kind: 'transient-error', status, message };
}

export class CodeArtsPool {
  constructor(options = {}) {
    this.store = options.store;
    this.client = options.client;
    this.getPoolConfig = options.getPoolConfig ?? (() => ({}));
    this.clockNow = options.clockNow ?? (() => Date.now());
    this.log = options.log ?? (() => {});
    this.runtimeByAccount = new Map();
    this.rrCursor = 0;
    this.lastSweepAtMs = undefined;
    this.failoverCount = 0;
    this.rotationCount = 0;
  }

  ensureRuntime(accountId) {
    let rt = this.runtimeByAccount.get(accountId);
    if (!rt) {
      rt = {
        consecutiveFailures: 0,
        authFailures: 0,
        successes: 0,
        excludedReason: undefined,
        excludedDayKey: undefined,
        cooldownUntilMs: undefined,
        cooldownReason: undefined,
        lastAttemptAtMs: undefined,
        lastSuccessAtMs: undefined,
        lastError: undefined,
        modelBusyUntil: new Map(),
      };
      this.runtimeByAccount.set(accountId, rt);
    }
    return rt;
  }

  normalizePoolConfig(override) {
    const raw = { ...(this.getPoolConfig?.() ?? {}), ...(override ?? {}) };
    return {
      enabled: raw.poolFailoverEnabled === true,
      strategy: raw.poolRotationStrategy === 'round-robin' ? 'round-robin' : 'priority',
      order: Array.isArray(raw.poolOrder) ? raw.poolOrder.map(String).filter(Boolean) : [],
      excludedIds: new Set(Array.isArray(raw.poolExcludedIds) ? raw.poolExcludedIds.map(String).filter(Boolean) : []),
    };
  }

  /** 将最新积分/套餐状态同步入池状态（积分耗尽标记 out-of-credit，恢复即解除）。 */
  syncUsage(accountId, usage) {
    if (!accountId || !usage) return;
    const rt = this.ensureRuntime(accountId);
    const now = this.clockNow();
    const frozenOrExpired = usage.planStatus === 'expired' || usage.planStatus === 'frozen';
    const zeroCredit = Boolean(usage.isCreditPackage && Number(usage.available ?? 0) <= 0 && Number(usage.totalCredit ?? 0) > 0);
    if (frozenOrExpired || zeroCredit) {
      rt.excludedReason = 'out-of-credit';
      rt.excludedDayKey = dayKeyChina(now);
      rt.cooldownUntilMs = now + POOL_OUT_OF_CREDIT_COOLDOWN_MS;
      rt.cooldownReason = frozenOrExpired ? '套餐已' + (usage.planStatus === 'frozen' ? '冻结' : '失效') : '积分已耗尽';
      return;
    }
    if (Number(usage.available ?? 0) > 0 && rt.excludedReason === 'out-of-credit') {
      rt.excludedReason = undefined;
      rt.excludedDayKey = undefined;
      rt.cooldownUntilMs = undefined;
      rt.cooldownReason = undefined;
    }
  }

  /** 评估单个账号在当前时刻及指定模型下的有效健康状态。 */
  evaluateAccount(acc, modelId) {
    const id = accountIdOf(acc);
    const rt = this.runtimeByAccount.get(id);
    const now = this.clockNow();

    // 跨北京零点自动清除昨日 out-of-credit 排除标记（给免费/周期配额恢复机会）。
    if (rt && rt.excludedReason === 'out-of-credit' && rt.excludedDayKey && rt.excludedDayKey !== dayKeyChina(now)) {
      rt.excludedReason = undefined;
      rt.excludedDayKey = undefined;
      rt.cooldownUntilMs = undefined;
      rt.cooldownReason = undefined;
    }

    // 1. 强凭据失效：needsRelogin 且已硬失效或 token 已过期
    if (acc?.needsRelogin) {
      const expired = Boolean(acc.expiresAt && acc.expiresAt <= now);
      if (isHardDead(acc) || expired || !this.store?.canRefresh?.(acc)) {
        return {
          state: 'rejected',
          reason: acc.needsReloginReason || '需要重新登录',
          cooldownUntilMs: null,
        };
      }
    }

    // 2. 运行时持久排除（二次 401/403 或明确被拒）
    if (rt?.excludedReason === 'rejected') {
      return {
        state: 'rejected',
        reason: rt.cooldownReason || rt.lastError || '凭据被上游拒绝',
        cooldownUntilMs: null,
      };
    }

    // 3. 积分耗尽
    if (rt?.excludedReason === 'out-of-credit') {
      if (!rt.cooldownUntilMs || rt.cooldownUntilMs > now) {
        return {
          state: 'out-of-credit',
          reason: rt.cooldownReason || '积分已耗尽',
          cooldownUntilMs: rt.cooldownUntilMs ?? null,
        };
      }
      // 15 分钟冷却到期后降级为允许试探一次（但若再次 402/0 积分会重新标回）
      rt.excludedReason = undefined;
      rt.cooldownUntilMs = undefined;
      rt.cooldownReason = undefined;
    }

    // 4. 账号级短期冷却（429 / 并发槽满 / 首次 401 观察 / 5xx 退避）
    if (rt?.cooldownUntilMs && rt.cooldownUntilMs > now) {
      return {
        state: 'cooling',
        reason: rt.cooldownReason || '冷却中',
        cooldownUntilMs: rt.cooldownUntilMs,
      };
    }

    // 5. store 级续期冷却（token 已过期且 STS 续期在冷却）
    const storeCooldown = this.store?.cooldownUntil?.get?.(id) ?? 0;
    const tokenExpired = Boolean(acc?.expiresAt && acc.expiresAt <= now);
    if (tokenExpired && storeCooldown > now) {
      return {
        state: 'cooling',
        reason: acc.lastRefreshError || '续期冷却中',
        cooldownUntilMs: storeCooldown,
      };
    }

    // 6. 模型级繁忙避让（仅对该模型冷却 45s，不连累其它模型）
    if (modelId && rt?.modelBusyUntil?.has(modelId)) {
      const busyUntil = rt.modelBusyUntil.get(modelId);
      if (busyUntil > now) {
        return {
          state: 'cooling',
          reason: modelId + ' 繁忙避让',
          cooldownUntilMs: busyUntil,
        };
      }
      rt.modelBusyUntil.delete(modelId);
    }

    return {
      state: 'healthy',
      reason: null,
      cooldownUntilMs: null,
    };
  }

  /** 按 poolOrder 与 active 顺序整理所有可签名账号（含被移出池标记）。 */
  orderedSignableAccounts(poolConfigOverride) {
    const cfg = this.normalizePoolConfig(poolConfigOverride);
    const all = (this.store?.accounts ?? []).filter(isSignable);
    if (!all.length) return [];

    const activeId = this.store?.getActiveId?.() || '';
    const rank = new Map();
    for (let i = 0; i < cfg.order.length; i += 1) {
      if (!rank.has(cfg.order[i])) rank.set(cfg.order[i], i);
    }

    return [...all].sort((a, b) => {
      const idA = accountIdOf(a);
      const idB = accountIdOf(b);
      const rA = rank.has(idA) ? rank.get(idA) : Number.MAX_SAFE_INTEGER;
      const rB = rank.has(idB) ? rank.get(idB) : Number.MAX_SAFE_INTEGER;
      if (rA !== rB) return rA - rB;
      if (rank.size === 0) {
        if (idA === activeId && idB !== activeId) return -1;
        if (idB === activeId && idA !== activeId) return 1;
      }
      return 0;
    });
  }

  /**
   * 为本次对话选出候选账号序列：
   * - poolFailoverEnabled=false：仅当前 active 账号；
   * - poolFailoverEnabled=true：按 healthy -> cooling（按解锁时间） -> out-of-credit -> rejected 分层；
   * - strategy='round-robin'：在 healthy 桶内按游标轮换起点并推进游标（probe 不推进游标）。
   */
  selectCandidates(options = {}) {
    const cfg = this.normalizePoolConfig(options.poolConfig);
    const ordered = this.orderedSignableAccounts(cfg);
    if (!ordered.length) return [];

    if (!cfg.enabled) {
      const activeId = this.store?.getActiveId?.() || '';
      const active = ordered.find(a => accountIdOf(a) === activeId) ?? ordered[0];
      return active ? [active] : [];
    }

    const included = ordered.filter(a => !cfg.excludedIds.has(accountIdOf(a)));
    const members = included.length > 0 ? included : ordered.slice(0, 1);

    const healthy = [];
    const cooling = [];
    const outOfCredit = [];
    const rejected = [];

    const now = this.clockNow();
    for (const acc of members) {
      const ev = this.evaluateAccount(acc, options.modelId);
      const entry = { acc, ev };
      if (ev.state === 'healthy') healthy.push(entry);
      else if (ev.state === 'cooling') cooling.push(entry);
      else if (ev.state === 'out-of-credit') outOfCredit.push(entry);
      else {
        const expired = Boolean(acc.expiresAt && acc.expiresAt <= now);
        if (!expired || !acc.needsRelogin) rejected.push(entry);
      }
    }

    cooling.sort((a, b) => (a.ev.cooldownUntilMs ?? 0) - (b.ev.cooldownUntilMs ?? 0));

    let orderedHealthy = healthy.map(e => e.acc);
    if (cfg.strategy === 'round-robin' && !options.skipRotation && orderedHealthy.length > 1) {
      const start = ((this.rrCursor % orderedHealthy.length) + orderedHealthy.length) % orderedHealthy.length;
      if (start > 0) this.rotationCount += 1;
      orderedHealthy = [...orderedHealthy.slice(start), ...orderedHealthy.slice(0, start)];
      if (options.advanceCursor !== false) {
        this.rrCursor = (start + 1) % orderedHealthy.length;
      }
    }

    return [
      ...orderedHealthy,
      ...cooling.map(e => e.acc),
      ...outOfCredit.map(e => e.acc),
      ...rejected.map(e => e.acc),
    ];
  }

  recordAttempt(accountId) {
    if (!accountId) return;
    const rt = this.ensureRuntime(accountId);
    rt.lastAttemptAtMs = this.clockNow();
  }

  recordFailover() {
    this.failoverCount += 1;
  }

  recordSuccess(accountId, modelId) {
    if (!accountId) return;
    const rt = this.ensureRuntime(accountId);
    const now = this.clockNow();
    rt.consecutiveFailures = 0;
    rt.authFailures = 0;
    rt.successes += 1;
    rt.excludedReason = undefined;
    rt.excludedDayKey = undefined;
    rt.cooldownUntilMs = undefined;
    rt.cooldownReason = undefined;
    rt.lastError = undefined;
    rt.lastSuccessAtMs = now;
    if (modelId) rt.modelBusyUntil.delete(modelId);
  }

  recordFailure(accountId, modelId, error, statusCode) {
    if (!accountId) return { kind: 'transient-error', cooldownUntilMs: null };
    const rt = this.ensureRuntime(accountId);
    const now = this.clockNow();
    const { kind, message } = classifyPoolFailure(error, statusCode);
    rt.lastError = message;

    if (kind === 'hard-rejected') {
      rt.consecutiveFailures += 1;
      rt.authFailures += 1;
      rt.excludedReason = 'rejected';
      rt.cooldownReason = '凭据已失效';
      rt.cooldownUntilMs = undefined;
      this.log('pool rejected (hard):', accountId, message);
      return { kind, cooldownUntilMs: null };
    }

    if (kind === 'auth-error') {
      rt.consecutiveFailures += 1;
      rt.authFailures += 1;
      if (rt.authFailures >= 2) {
        rt.excludedReason = 'rejected';
        rt.cooldownReason = '连续鉴权失败';
        rt.cooldownUntilMs = undefined;
        this.log('pool rejected (2nd auth error):', accountId, message);
        return { kind: 'rejected', cooldownUntilMs: null };
      }
      // 首次 401/403：仅短暂避让 10 秒，避免瞬时网关抖动误杀账号
      rt.cooldownUntilMs = now + POOL_AUTH_SUSPECT_COOLDOWN_MS;
      rt.cooldownReason = '鉴权异常暂避';
      this.log('pool auth suspect cooling 10s:', accountId);
      return { kind: 'auth-suspect', cooldownUntilMs: rt.cooldownUntilMs };
    }

    if (kind === 'out-of-credit') {
      rt.consecutiveFailures += 1;
      rt.excludedReason = 'out-of-credit';
      rt.excludedDayKey = dayKeyChina(now);
      rt.cooldownUntilMs = now + POOL_OUT_OF_CREDIT_COOLDOWN_MS;
      rt.cooldownReason = '积分不足';
      this.log('pool out-of-credit 15m:', accountId);
      return { kind, cooldownUntilMs: rt.cooldownUntilMs };
    }

    if (kind === 'concurrency-limited') {
      rt.consecutiveFailures += 1;
      const delay = Math.min(
        POOL_CONCURRENCY_MAX_MS,
        POOL_CONCURRENCY_COOLDOWN_MS * Math.pow(2, Math.max(0, rt.consecutiveFailures - 1)),
      );
      rt.cooldownUntilMs = now + delay;
      rt.cooldownReason = '并发槽满 (429)';
      this.log('pool concurrency cooling:', accountId, delay + 'ms');
      return { kind, cooldownUntilMs: rt.cooldownUntilMs };
    }

    if (kind === 'rate-limited') {
      rt.consecutiveFailures += 1;
      const delay = Math.min(
        POOL_RATE_LIMIT_MAX_MS,
        POOL_RATE_LIMIT_BASE_MS * Math.pow(2, Math.max(0, rt.consecutiveFailures - 1)),
      );
      rt.cooldownUntilMs = now + delay;
      rt.cooldownReason = '请求限流 (429)';
      this.log('pool rate-limit cooling:', accountId, delay + 'ms');
      return { kind, cooldownUntilMs: rt.cooldownUntilMs };
    }

    if (kind === 'model-busy' && modelId) {
      const busyUntil = now + POOL_MODEL_BUSY_COOLDOWN_MS;
      rt.modelBusyUntil.set(modelId, busyUntil);
      this.log('pool model-busy 45s:', accountId, modelId);
      return { kind, cooldownUntilMs: busyUntil };
    }

    rt.consecutiveFailures += 1;
    const delay = Math.min(POOL_ERROR_MAX_MS, POOL_ERROR_BASE_MS * Math.min(rt.consecutiveFailures, 8));
    rt.cooldownUntilMs = now + delay;
    rt.cooldownReason = '上游异常退避';
    this.log('pool transient cooling:', accountId, delay + 'ms', message);
    return { kind: 'transient-error', cooldownUntilMs: rt.cooldownUntilMs };
  }

  resetRuntime(accountId) {
    if (accountId) {
      this.runtimeByAccount.delete(accountId);
      this.store?.cooldownUntil?.delete?.(accountId);
      this.store?.usedStreak?.delete?.(accountId);
      return;
    }
    this.runtimeByAccount.clear();
    this.store?.cooldownUntil?.clear?.();
    this.store?.usedStreak?.clear?.();
    this.rrCursor = 0;
  }

  /**
   * 主动巡检账号池：续期临近/异常凭据、同步桌面端并拉取最新积分，更新每个成员健康状态。
   */
  async sweep(options = {}) {
    if (options.resetTransient) {
      for (const [id, rt] of this.runtimeByAccount.entries()) {
        if (rt.excludedReason !== 'rejected') {
          this.runtimeByAccount.delete(id);
        }
      }
    }

    let refreshResults = [];
    if (typeof this.store?.reviveAndMaintainAll === 'function') {
      refreshResults = await this.store.reviveAndMaintainAll({ skipStsRefresh: false });
      for (const item of refreshResults) {
        if (item.ok) {
          const rt = this.runtimeByAccount.get(item.id);
          if (rt && rt.excludedReason === 'rejected') {
            rt.excludedReason = undefined;
            rt.authFailures = 0;
            rt.cooldownReason = undefined;
          }
        }
      }
    }

    if (typeof this.client?.usageForAllAccounts === 'function') {
      try {
        await this.client.usageForAllAccounts(true);
        for (const acc of this.store?.accounts ?? []) {
          const id = accountIdOf(acc);
          const cached = this.client.getCachedUsage?.(id);
          if (cached?.credits) this.syncUsage(id, cached.credits);
        }
      } catch {}
    }

    this.lastSweepAtMs = this.clockNow();
    const summary = this.summary();
    this.log('pool sweep complete:', JSON.stringify(summary));
    return { refreshResults, summary };
  }

  describeAccounts(publicAccounts, poolConfigOverride) {
    const cfg = this.normalizePoolConfig(poolConfigOverride);
    const ordered = this.orderedSignableAccounts(cfg);
    const priorityMap = new Map();
    ordered.forEach((acc, index) => {
      priorityMap.set(accountIdOf(acc), index + 1);
    });

    const accById = new Map((this.store?.accounts ?? []).map(a => [accountIdOf(a), a]));

    return (publicAccounts ?? []).map(pub => {
      const rawAcc = accById.get(pub.id);
      if (!rawAcc || !isSignable(rawAcc)) {
        return { ...pub, poolIncluded: false };
      }
      const rt = this.runtimeByAccount.get(pub.id);
      const ev = this.evaluateAccount(rawAcc);
      return {
        ...pub,
        poolIncluded: !cfg.excludedIds.has(pub.id),
        poolPriority: priorityMap.get(pub.id),
        poolState: ev.state,
        poolReason: ev.reason,
        poolCooldownUntil: ev.cooldownUntilMs,
        poolFailures: rt?.consecutiveFailures ?? 0,
        poolSuccesses: rt?.successes ?? 0,
        poolLastUsedAt: rt?.lastAttemptAtMs ?? null,
        poolLastError: rt?.lastError ?? null,
      };
    });
  }

  summary(poolConfigOverride) {
    const cfg = this.normalizePoolConfig(poolConfigOverride);
    const ordered = this.orderedSignableAccounts(cfg);
    let excludedCount = 0;
    let healthyCount = 0;
    let coolingCount = 0;
    let outOfCreditCount = 0;
    let rejectedCount = 0;

    for (const acc of ordered) {
      const id = accountIdOf(acc);
      if (cfg.excludedIds.has(id)) {
        excludedCount += 1;
        continue;
      }
      const ev = this.evaluateAccount(acc);
      if (ev.state === 'healthy') healthyCount += 1;
      else if (ev.state === 'cooling') coolingCount += 1;
      else if (ev.state === 'out-of-credit') outOfCreditCount += 1;
      else rejectedCount += 1;
    }

    const preview = this.selectCandidates({ poolConfig: cfg, advanceCursor: false });
    const nextAccountId = preview[0] ? accountIdOf(preview[0]) : undefined;

    return {
      enabled: cfg.enabled,
      strategy: cfg.strategy,
      totalMembers: Math.max(0, ordered.length - excludedCount),
      healthyCount,
      coolingCount,
      outOfCreditCount,
      rejectedCount,
      excludedCount,
      ...(nextAccountId ? { nextAccountId } : {}),
      ...(this.lastSweepAtMs ? { lastSweepAtMs: this.lastSweepAtMs } : {}),
      failoverCount: this.failoverCount,
      rotationCount: this.rotationCount,
    };
  }
}
