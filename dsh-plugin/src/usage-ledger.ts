import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { USAGE_LEDGER_RETENTION_MS, WELFARE_DAY_OFFSET_MS } from './constants.js';
import { atomicWrite, dshRootDir } from './store.js';

const MAX_EVENTS = 2000;

function usageLedgerFile() {
  return join(dshRootDir(), 'dsh-connect-codearts', 'usage-ledger.json');
}

function dayKeyOf(ms) {
  const shifted = new Date(ms + WELFARE_DAY_OFFSET_MS);
  const y = shifted.getUTCFullYear();
  const m = String(shifted.getUTCMonth() + 1).padStart(2, '0');
  const d = String(shifted.getUTCDate()).padStart(2, '0');
  return y + '-' + m + '-' + d;
}

function emptyBucket() {
  return {
    requests: 0,
    ok: 0,
    errors: 0,
    promptTokens: 0,
    completionTokens: 0,
    cachedTokens: 0,
    reasoningTokens: 0,
    totalTokens: 0,
    cacheHitRate: 0,
  };
}

function addToBucket(bucket, row) {
  bucket.requests += 1;
  if (row.ok) bucket.ok += 1;
  else bucket.errors += 1;
  bucket.promptTokens += row.promptTokens;
  bucket.completionTokens += row.completionTokens;
  bucket.cachedTokens += row.cachedTokens;
  bucket.reasoningTokens += row.reasoningTokens;
  bucket.totalTokens += row.totalTokens;
}

function finalizeBucket(bucket) {
  bucket.cacheHitRate = bucket.promptTokens > 0
    ? Number(((bucket.cachedTokens / bucket.promptTokens) * 100).toFixed(1))
    : 0;
  return bucket;
}

export class CodeArtsUsageLedger {
  constructor(file = usageLedgerFile()) {
    this.file = file;
    this.events = [];
    this.flushTimer = null;
    this.load();
  }

  load() {
    try {
      if (!existsSync(this.file)) return;
      const parsed = JSON.parse(readFileSync(this.file, 'utf8'));
      if (Array.isArray(parsed?.events)) {
        const cutoff = Date.now() - USAGE_LEDGER_RETENTION_MS;
        this.events = parsed.events.filter(e => e && Number(e.atMs) > cutoff).slice(-MAX_EVENTS);
      }
    } catch {
      this.events = [];
    }
  }

  flush() {
    if (this.flushTimer) {
      clearTimeout(this.flushTimer);
      this.flushTimer = null;
    }
    try {
      mkdirSync(dirname(this.file), { recursive: true });
      atomicWrite(this.file, { version: 1, updatedAtMs: Date.now(), events: this.events.slice(-MAX_EVENTS) });
    } catch {}
  }

  scheduleFlush() {
    if (this.flushTimer) return;
    this.flushTimer = setTimeout(() => {
      this.flushTimer = null;
      this.flush();
    }, 1500);
    this.flushTimer.unref?.();
  }

  record(entry) {
    const now = Number(entry?.atMs) || Date.now();
    const promptTokens = Math.max(0, Number(entry?.promptTokens) || 0);
    const completionTokens = Math.max(0, Number(entry?.completionTokens) || 0);
    const cachedTokens = Math.max(0, Number(entry?.cachedTokens) || 0);
    const reasoningTokens = Math.max(0, Number(entry?.reasoningTokens) || 0);
    const totalTokens = Math.max(promptTokens + completionTokens, Number(entry?.totalTokens) || 0);
    const row = {
      atMs: now,
      accountId: String(entry?.accountId || ''),
      model: String(entry?.model || ''),
      ok: entry?.ok !== false,
      promptTokens,
      completionTokens,
      cachedTokens,
      reasoningTokens,
      totalTokens,
      ...(Number.isFinite(entry?.ttftMs) ? { ttftMs: Math.round(entry.ttftMs) } : {}),
      ...(entry?.purpose ? { purpose: String(entry.purpose) } : {}),
    };
    const cutoff = now - USAGE_LEDGER_RETENTION_MS;
    if (this.events.length >= MAX_EVENTS) {
      this.events = this.events.filter(e => e.atMs > cutoff).slice(-(MAX_EVENTS - 1));
    }
    this.events.push(row);
    this.scheduleFlush();
    return row;
  }

  summary(now = Date.now()) {
    const todayKey = dayKeyOf(now);
    const cutoff = now - USAGE_LEDGER_RETENTION_MS;
    const today = emptyBucket();
    const total30d = emptyBucket();
    const byAccount = {};
    const modelMap = new Map();

    for (const ev of this.events) {
      if (!ev || ev.atMs < cutoff) continue;
      addToBucket(total30d, ev);
      if (dayKeyOf(ev.atMs) === todayKey) addToBucket(today, ev);
      if (ev.accountId) {
        const acc = byAccount[ev.accountId] ?? {
          requests: 0,
          totalTokens: 0,
          cachedTokens: 0,
          reasoningTokens: 0,
          lastUsedAtMs: 0,
        };
        acc.requests += 1;
        acc.totalTokens += ev.totalTokens;
        acc.cachedTokens += ev.cachedTokens;
        acc.reasoningTokens += ev.reasoningTokens;
        if (ev.atMs > acc.lastUsedAtMs) acc.lastUsedAtMs = ev.atMs;
        byAccount[ev.accountId] = acc;
      }
      if (ev.model) {
        const m = modelMap.get(ev.model) ?? { model: ev.model, requests: 0, totalTokens: 0, ttftSum: 0, ttftCount: 0 };
        m.requests += 1;
        m.totalTokens += ev.totalTokens;
        if (typeof ev.ttftMs === 'number' && ev.ttftMs > 0) {
          m.ttftSum += ev.ttftMs;
          m.ttftCount += 1;
        }
        modelMap.set(ev.model, m);
      }
    }

    const byModel = Array.from(modelMap.values())
      .map(m => ({
        model: m.model,
        requests: m.requests,
        totalTokens: m.totalTokens,
        ...(m.ttftCount > 0 ? { avgTtftMs: Math.round(m.ttftSum / m.ttftCount) } : {}),
      }))
      .sort((a, b) => b.totalTokens - a.totalTokens || b.requests - a.requests);

    return {
      today: finalizeBucket(today),
      total30d: finalizeBucket(total30d),
      byAccount,
      byModel,
    };
  }
}
