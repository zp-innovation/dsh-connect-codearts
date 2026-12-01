import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { CodeArtsPublicAccount, CodeArtsSnapshot, CodeArtsUsageSnapshot } from '../types.js';

function formatExpire(ms?: number | null): string {
  if (!ms || !Number.isFinite(ms)) return '随订阅周期';
  try {
    const d = new Date(ms);
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const dd = String(d.getDate()).padStart(2, '0');
    const hh = String(d.getHours()).padStart(2, '0');
    const mi = String(d.getMinutes()).padStart(2, '0');
    return mm + '/' + dd + ' ' + hh + ':' + mi;
  } catch {
    return String(ms);
  }
}

function formatNum(n?: number | null): string {
  if (typeof n !== 'number' || !Number.isFinite(n)) return '0';
  const rounded = Math.round(n * 100) / 100;
  return rounded.toLocaleString();
}

function formatCountdown(ms?: number | null): string {
  if (!ms || !Number.isFinite(ms)) return '';
  const diffMs = ms - Date.now();
  if (diffMs <= 0) return '已过期';
  const mins = Math.round(diffMs / 60_000);
  if (mins < 60) return mins + ' 分钟后';
  const hours = diffMs / 3_600_000;
  if (hours < 24) return (Math.round(hours * 10) / 10) + ' 小时后';
  const days = Math.round(hours / 24);
  return days + ' 天后';
}

interface ExpiringQueueItem {
  key: string;
  accountId: string;
  accountLabel: string;
  accessKeyTail: string;
  current: boolean;
  batchName: string;
  remain: number;
  expireAt: number;
  within7d: boolean;
  estimated: boolean;
}

function buildExpiringQueue(accounts: CodeArtsPublicAccount[]): ExpiringQueueItem[] {
  const items: ExpiringQueueItem[] = [];
  for (const acc of accounts) {
    const batches = acc.batches?.length ? acc.batches : acc.credits?.batches;
    if (batches && batches.length > 0) {
      for (let i = 0; i < batches.length; i += 1) {
        const b = batches[i];
        if (!b.expireAt || !Number.isFinite(b.expireAt) || b.remain <= 0) continue;
        items.push({
          key: acc.id + ':' + b.name + ':' + b.expireAt + ':' + i,
          accountId: acc.id,
          accountLabel: acc.label,
          accessKeyTail: acc.accessKeyTail,
          current: acc.current,
          batchName: b.name || '积分批次',
          remain: b.remain,
          expireAt: b.expireAt,
          within7d: Boolean(b.within7d),
          estimated: Boolean(b.estimated),
        });
      }
      continue;
    }
    const exp = acc.credits?.scheduleExpireAt ?? acc.nearestExpireAt;
    const amt = acc.nearestBatchAmount ?? acc.credits?.nearestBatchAmount ?? acc.credits?.available ?? 0;
    if (exp && Number.isFinite(exp) && amt > 0) {
      items.push({
        key: acc.id + ':fallback:' + exp,
        accountId: acc.id,
        accountLabel: acc.label,
        accessKeyTail: acc.accessKeyTail,
        current: acc.current,
        batchName: acc.credits?.planName || '账号积分',
        remain: amt,
        expireAt: exp,
        within7d: Boolean(acc.expiringSoonAmount && acc.expiringSoonAmount > 0),
        estimated: false,
      });
    }
  }
  items.sort((a, b) => a.expireAt - b.expireAt || b.remain - a.remain || a.accountId.localeCompare(b.accountId));
  return items;
}

function formatRelativeTtl(expiresAt?: number): string {
  if (!expiresAt || !Number.isFinite(expiresAt)) return '未知';
  const diffMs = expiresAt - Date.now();
  if (diffMs <= 0) return '已过期';
  const mins = Math.round(diffMs / 60_000);
  if (mins < 60) return mins + ' 分钟后';
  const hours = diffMs / 3_600_000;
  if (hours < 24) return (Math.round(hours * 10) / 10) + ' 小时后';
  const days = Math.round(hours / 24);
  return days + ' 天后';
}

interface WalletBarItem {
  key: string;
  label: string;
  remain: number;
  total?: number;
}

function buildWalletBars(credits: CodeArtsUsageSnapshot): WalletBarItem[] {
  const walletMap = new Map(credits.wallets.map(w => [w.name, w]));
  const rowMap = new Map(credits.credits.map(r => [r.name, r]));

  const pkg = walletMap.get('usageTotalPackageCredit');
  const basic = walletMap.get('usageBasicPackageCredit');
  const onDemand = walletMap.get('usageOnDemandPackageCredit');
  const bonus = walletMap.get('usageBonusPackageCredit');

  const basicRow = rowMap.get('基础包积分');
  const bonusRow = rowMap.get('赠送积分');

  const pkgRemain = pkg?.remain ?? Math.max(0, (credits.totalCredit ?? 0) - (credits.usedCredit ?? 0));
  const pkgTotal = pkg?.total ?? credits.totalCredit;

  return [
    {
      key: 'usageTotalPackageCredit',
      label: '套餐积分',
      remain: pkgRemain,
      total: pkgTotal,
    },
    {
      key: 'usageBasicPackageCredit',
      label: '基础包积分',
      remain: basic?.remain ?? basicRow?.remain ?? 0,
      total: basic?.total ?? basicRow?.total,
    },
    {
      key: 'usageOnDemandPackageCredit',
      label: '按需付费积分',
      remain: onDemand?.remain ?? 0,
      total: onDemand?.total,
    },
    {
      key: 'usageBonusPackageCredit',
      label: '赠送积分',
      remain: bonus?.remain ?? bonusRow?.remain ?? 0,
      total: bonus?.total ?? bonusRow?.total,
    },
  ];
}

function accountStatusBadge(acc: CodeArtsPublicAccount): { cls: string; text: string; title?: string } {
  if (acc.needsRelogin) {
    return {
      cls: 'dsm-codearts-badge dsm-codearts-badge-red',
      text: '● 需重登',
      title: acc.needsReloginReason || acc.lastRefreshError || undefined,
    };
  }
  if (acc.refreshCooldownUntil && acc.refreshCooldownUntil > Date.now()) {
    return {
      cls: 'dsm-codearts-badge dsm-codearts-badge-amber',
      text: '● 冷却中',
      title: acc.lastRefreshError || undefined,
    };
  }
  if (acc.expired) {
    return {
      cls: 'dsm-codearts-badge dsm-codearts-badge-amber',
      text: '● 已过期',
      title: acc.lastRefreshError || undefined,
    };
  }
  return {
    cls: 'dsm-codearts-badge dsm-codearts-badge-green',
    text: '● 正常',
  };
}

function poolStateBadge(acc: CodeArtsPublicAccount): { cls: string; text: string; title?: string } | null {
  if (acc.poolIncluded === false) {
    return { cls: 'dsm-codearts-badge dsm-codearts-badge-gray', text: '已移出池', title: '不参与自动故障转移或轮换' };
  }
  if (!acc.poolState) return null;
  if (acc.poolState === 'healthy') {
    return { cls: 'dsm-codearts-badge dsm-codearts-badge-green', text: '池:可用', title: acc.poolSuccesses ? '成功 ' + acc.poolSuccesses + ' 次' : undefined };
  }
  if (acc.poolState === 'cooling') {
    const leftSec = acc.poolCooldownUntil ? Math.max(1, Math.ceil((acc.poolCooldownUntil - Date.now()) / 1000)) : 0;
    return {
      cls: 'dsm-codearts-badge dsm-codearts-badge-amber',
      text: '池:冷却' + (leftSec > 0 ? ' ' + leftSec + 's' : ''),
      title: acc.poolReason || acc.poolLastError || undefined,
    };
  }
  if (acc.poolState === 'out-of-credit') {
    return { cls: 'dsm-codearts-badge dsm-codearts-badge-amber', text: '池:积分耗尽', title: acc.poolReason || undefined };
  }
  return { cls: 'dsm-codearts-badge dsm-codearts-badge-red', text: '池:已排除', title: acc.poolReason || acc.poolLastError || undefined };
}

export function AccountPanel(props: {
  snapshot: CodeArtsSnapshot;
  apiFetch: <T = any>(path: string, init?: RequestInit) => Promise<T>;
  onUpdate: (snap: CodeArtsSnapshot) => void;
}) {
  const { snapshot, apiFetch, onUpdate } = props;
  const [busy, setBusy] = useState<string | undefined>();
  const [err, setErr] = useState<string | undefined>();
  const [notice, setNotice] = useState<string | undefined>();

  const [openCreditsId, setOpenCreditsId] = useState<string | null>(null);
  const [showAllQueue, setShowAllQueue] = useState(false);
  const [popoverPos, setPopoverPos] = useState<{ left: number; top: number } | null>(null);
  const triggerRefs = useRef<Map<string, HTMLButtonElement>>(new Map());
  const popoverRef = useRef<HTMLDivElement | null>(null);

  const [rawPaste, setRawPaste] = useState('');
  const [cookiePaste, setCookiePaste] = useState('');
  const [oauthState, setOauthState] = useState('');
  const [authorizeUrl, setAuthorizeUrl] = useState('');
  const [callbackPaste, setCallbackPaste] = useState('');
  const [ak, setAk] = useState('');
  const [sk, setSk] = useState('');
  const [sts, setSts] = useState('');
  const [domainId, setDomainId] = useState('');
  const [userId, setUserId] = useState('');
  const [userName, setUserName] = useState('');

  const runAction = async (tag: string, fn: () => Promise<string | void>) => {
    setBusy(tag);
    setErr(undefined);
    setNotice(undefined);
    try {
      const msg = await fn();
      if (msg) setNotice(msg);
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(undefined);
    }
  };

  const activeAccount = snapshot.accounts.find(a => a.current) ?? snapshot.accounts[0];
  const campaigns = snapshot.welfare?.campaigns ?? [];
  const summary = snapshot.creditsSummary;
  const keeper = snapshot.keeper;
  const popoverAccount = openCreditsId ? snapshot.accounts.find(a => a.id === openCreditsId) : undefined;

  useEffect(() => {
    if (openCreditsId && !popoverAccount) setOpenCreditsId(null);
  }, [openCreditsId, popoverAccount]);

  useEffect(() => {
    if (!keeper?.alive && keeper?.enabled && !keeper?.error) {
      apiFetch<CodeArtsSnapshot>('/keeper/toggle', {
        method: 'POST',
        body: JSON.stringify({ enabled: true }),
      }).then(snap => onUpdate(snap)).catch(() => {});
    }
  }, [keeper?.enabled, keeper?.alive]);

  useEffect(() => {
    if (!openCreditsId) return;
    const onDown = (e: PointerEvent) => {
      const target = e.target;
      if (!(target instanceof Node)) return;
      if (popoverRef.current?.contains(target)) return;
      for (const btn of triggerRefs.current.values()) {
        if (btn.contains(target)) return;
      }
      setOpenCreditsId(null);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpenCreditsId(null);
    };
    document.addEventListener('pointerdown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [openCreditsId]);

  useLayoutEffect(() => {
    if (!openCreditsId) {
      setPopoverPos(null);
      return;
    }
    const place = () => {
      const anchor = triggerRefs.current.get(openCreditsId);
      const pop = popoverRef.current;
      if (!anchor) return;
      const r = anchor.getBoundingClientRect();
      const w = pop?.offsetWidth ?? 312;
      const h = pop?.offsetHeight ?? 260;
      const left = Math.min(Math.max(r.right - w, 12), window.innerWidth - w - 12);
      const fitsBelow = r.bottom + 6 + h <= window.innerHeight - 12;
      const top = fitsBelow
        ? r.bottom + 6
        : Math.max(12, r.top - 6 - h);
      setPopoverPos({ left, top });
    };
    place();
    window.addEventListener('resize', place);
    window.addEventListener('scroll', place, true);
    return () => {
      window.removeEventListener('resize', place);
      window.removeEventListener('scroll', place, true);
    };
  }, [openCreditsId, popoverAccount?.credits?.available]);

  const claimAll = async () => {
    await runAction('claimAll', async () => {
      const res = await apiFetch<{ outcomes: Array<{ campaignId: string; outcome: string; message?: string }>; snapshot: CodeArtsSnapshot }>('/welfare/claim-all', {
        method: 'POST',
        body: JSON.stringify({}),
      });
      onUpdate(res.snapshot);
      const ok = (res.outcomes || []).filter(o => o.outcome === 'Confirmed' || o.outcome === 'AlreadyClaimed').length;
      return '批量领取完成：' + ok + '/' + (res.outcomes || []).length + ' 成功';
    });
  };

  const pool = snapshot.pool;
  const poolEnabled = snapshot.capabilities.poolFailoverEnabled;
  const poolStrategy = snapshot.capabilities.poolRotationStrategy ?? 'priority';
  const poolPrioritizeExpiring = Boolean(snapshot.capabilities.poolPrioritizeExpiring ?? pool?.prioritizeExpiring);
  const signableAccounts = snapshot.accounts.filter(a => a.loginType !== 'web-cookie');

  const savePoolPatch = async (patch: {
    poolFailoverEnabled?: boolean;
    poolRotationStrategy?: 'priority' | 'round-robin';
    poolPrioritizeExpiring?: boolean;
    poolOrder?: string[];
    poolExcludedIds?: string[];
  }, msg: string) => {
    await runAction('poolSave', async () => {
      const res = await apiFetch<{ ok: boolean; snapshot: CodeArtsSnapshot }>('/pool/save', {
        method: 'POST',
        body: JSON.stringify(patch),
      });
      onUpdate(res.snapshot);
      return msg;
    });
  };

  const movePoolAccount = async (accountId: string, delta: -1 | 1) => {
    const currentOrder = signableAccounts.map(a => a.id);
    const idx = currentOrder.indexOf(accountId);
    const target = idx + delta;
    if (idx < 0 || target < 0 || target >= currentOrder.length) return;
    const nextOrder = [...currentOrder];
    const [moved] = nextOrder.splice(idx, 1);
    nextOrder.splice(target, 0, moved);
    await savePoolPatch({ poolOrder: nextOrder }, '已更新账号池优先级顺序');
  };

  const togglePoolMember = async (acc: CodeArtsPublicAccount) => {
    const currentExcluded = new Set(snapshot.capabilities.poolExcludedIds ?? []);
    const willInclude = acc.poolIncluded === false;
    if (willInclude) currentExcluded.delete(acc.id);
    else currentExcluded.add(acc.id);
    await savePoolPatch(
      { poolExcludedIds: Array.from(currentExcluded) },
      (willInclude ? '已重新加入账号池：' : '已移出账号池：') + acc.label,
    );
  };

  const totalAvailable = summary
    ? summary.totalAvailable
    : snapshot.accounts.reduce((acc, a) => acc + (a.credits?.available ?? 0), 0);
  const totalExpiring7d = summary
    ? summary.totalExpiring7d
    : snapshot.accounts.reduce((acc, a) => acc + (a.credits?.expiring7dAmount ?? 0), 0);
  const nearestExpMs = summary?.scheduleNearestExpireAt ?? summary?.nearestExpireAt ?? pool?.nearestExpireAt ?? null;
  const nearestAccId = summary?.scheduleNearestAccountId ?? summary?.nearestAccountId ?? pool?.nearestAccountId;
  const nearestAccName = summary?.scheduleNearestAccountName ?? summary?.nearestAccountName;
  const nearestBatchAmt = summary?.scheduleNearestBatchAmount ?? summary?.nearestBatchAmount;
  const expiringQueue = buildExpiringQueue(snapshot.accounts);
  const visibleQueue = showAllQueue ? expiringQueue : expiringQueue.slice(0, 4);

  const sortPoolByExpiry = async () => {
    const ordered = [...signableAccounts].sort((a, b) => {
      const aAvail = a.credits?.available ?? 0;
      const bAvail = b.credits?.available ?? 0;
      const aHas = aAvail > 0 ? 0 : 1;
      const bHas = bAvail > 0 ? 0 : 1;
      if (aHas !== bHas) return aHas - bHas;
      const aExp = a.credits?.scheduleExpireAt ?? a.nearestExpireAt ?? Number.POSITIVE_INFINITY;
      const bExp = b.credits?.scheduleExpireAt ?? b.nearestExpireAt ?? Number.POSITIVE_INFINITY;
      if (aExp !== bExp) return aExp - bExp;
      return bAvail - aAvail;
    }).map(a => a.id);
    await savePoolPatch(
      { poolFailoverEnabled: true, poolPrioritizeExpiring: true, poolOrder: ordered },
      '已按积分到期先后重排账号池优先级',
    );
  };

  return (
    <div className="dsm-codearts-panel-stack">
      {err ? <p className="dsm-codearts-error" role="alert">{err}</p> : null}
      {notice ? <p className="dsm-codearts-ok-banner">{notice}</p> : null}

      <section className="dsm-codearts-section">
        <div className="dsm-codearts-section-head">
          <div className="dsm-codearts-acc-summary">
            <h4 className="dsm-codearts-section-title">账号与积分</h4>
            {snapshot.accounts.length > 0 ? (
              <>
                <span>{snapshot.accounts.length} 个账号</span>
                <span>
                  可用合计 <span className="dsm-codearts-acc-total">{formatNum(totalAvailable)}</span>
                </span>
                {totalExpiring7d > 0 ? (
                  <span className="dsm-codearts-badge dsm-codearts-badge-amber">
                    即将过期 {formatNum(totalExpiring7d)}
                  </span>
                ) : null}
                {nearestExpMs ? (
                  <span className="dsm-codearts-badge dsm-codearts-badge-amber" title={'最先到期时刻：' + formatExpire(nearestExpMs)}>
                    最近到期：{nearestAccName ? nearestAccName + ' · ' : ''}{formatCountdown(nearestExpMs)} ({formatExpire(nearestExpMs)})
                    {nearestBatchAmt ? ' · ' + formatNum(nearestBatchAmt) : ''}
                  </span>
                ) : null}
              </>
            ) : null}
          </div>
          <div className="dsm-codearts-row">
            {keeper ? (
              <>
                <span className={keeper.enabled ? (keeper.alive ? 'dsm-codearts-badge dsm-codearts-badge-green' : 'dsm-codearts-badge dsm-codearts-badge-amber') : 'dsm-codearts-badge dsm-codearts-badge-gray'}>
                  {keeper.enabled ? (keeper.alive ? '守护中' : '守护未运行') : '守护未开'}
                </span>
                <button
                  type="button"
                  className="dsm-codearts-btn dsm-codearts-btn-outline dsm-codearts-btn-sm"
                  disabled={!!busy}
                  onClick={() => runAction('keeperToggle', async () => {
                    const res = await apiFetch<{ ok: boolean; snapshot: CodeArtsSnapshot }>('/keeper/toggle', {
                      method: 'POST',
                      body: JSON.stringify({ enabled: !(keeper.enabled === true) }),
                    });
                    onUpdate(res.snapshot);
                    return '守护进程已' + (keeper.enabled ? '停止' : '启动');
                  })}
                >
                  {keeper.enabled ? '停止守护' : '启动守护'}
                </button>
              </>
            ) : null}
            <button
              type="button"
              className="dsm-codearts-btn dsm-codearts-btn-outline dsm-codearts-btn-sm"
              disabled={!!busy}
              onClick={() => runAction('refresh', async () => {
                const snap = await apiFetch<CodeArtsSnapshot>('/snapshot?detail=1&refresh=1');
                onUpdate(snap);
                return '已刷新 CodeArts 状态与积分';
              })}
            >
              {busy === 'refresh' ? '刷新中…' : '刷新状态'}
            </button>
          </div>
        </div>

        {snapshot.accounts.length > 0 ? (
          <div className="dsm-codearts-pool-bar">
            <div className="dsm-codearts-pool-left">
              <label className="dsm-codearts-row" style={{ gap: 6, cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={poolEnabled}
                  disabled={!!busy}
                  onChange={e => { void savePoolPatch({ poolFailoverEnabled: e.target.checked }, e.target.checked ? '已开启多账号故障转移池' : '已关闭多账号故障转移池'); }}
                />
                <span style={{ fontWeight: 600 }}>多账号故障转移池</span>
              </label>
              <div className="dsm-codearts-seg" role="group" aria-label="轮换策略">
                <button
                  type="button"
                  disabled={!!busy}
                  className={'dsm-codearts-seg-btn' + (poolStrategy === 'priority' ? ' dsm-codearts-seg-btn-active' : '')}
                  onClick={() => { void savePoolPatch({ poolFailoverEnabled: true, poolRotationStrategy: 'priority' }, '已切换为：按优先级顺序故障转移'); }}
                >
                  优先级
                </button>
                <button
                  type="button"
                  disabled={!!busy}
                  className={'dsm-codearts-seg-btn' + (poolStrategy === 'round-robin' ? ' dsm-codearts-seg-btn-active' : '')}
                  onClick={() => { void savePoolPatch({ poolFailoverEnabled: true, poolRotationStrategy: 'round-robin' }, '已切换为：健康账号轮换 (Round-Robin)'); }}
                >
                  轮换
                </button>
              </div>
              <label className="dsm-codearts-row" style={{ gap: 6, cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={poolPrioritizeExpiring}
                  disabled={!!busy}
                  onChange={e => {
                    void savePoolPatch(
                      { poolFailoverEnabled: true, poolPrioritizeExpiring: e.target.checked },
                      e.target.checked ? '已启用：优先消耗最先到期积分的账号' : '已关闭优先消耗最先到期积分',
                    );
                  }}
                />
                <span>优先消耗最先到期积分的账号</span>
              </label>
              {pool ? (
                <span className="dsm-codearts-sub">
                  可用 {pool.healthyCount}/{pool.totalMembers}
                  {pool.coolingCount > 0 ? ' · 冷却 ' + pool.coolingCount : ''}
                  {pool.outOfCreditCount > 0 ? ' · 耗尽 ' + pool.outOfCreditCount : ''}
                  {pool.rejectedCount > 0 ? ' · 排除 ' + pool.rejectedCount : ''}
                  {(pool.failoverCount > 0 || pool.rotationCount > 0)
                    ? ' · 切换 ' + pool.failoverCount + ' / 轮换 ' + pool.rotationCount
                    : ''}
                </span>
              ) : null}
            </div>
            <div className="dsm-codearts-pool-right">
              {signableAccounts.length > 1 ? (
                <button
                  type="button"
                  className="dsm-codearts-btn dsm-codearts-btn-outline dsm-codearts-btn-sm"
                  disabled={!!busy}
                  onClick={() => { void sortPoolByExpiry(); }}
                >
                  按到期顺序排
                </button>
              ) : null}
              <button
                type="button"
                className="dsm-codearts-btn dsm-codearts-btn-outline dsm-codearts-btn-sm"
                disabled={!!busy}
                onClick={() => runAction('poolSweep', async () => {
                  const res = await apiFetch<{ summary?: { healthyCount: number; totalMembers: number }; snapshot: CodeArtsSnapshot }>('/pool/sweep', {
                    method: 'POST',
                    body: JSON.stringify({ resetTransient: false }),
                  });
                  onUpdate(res.snapshot);
                  return '账号池巡检完成：可用 ' + (res.summary?.healthyCount ?? 0) + '/' + (res.summary?.totalMembers ?? 0);
                })}
              >
                {busy === 'poolSweep' ? '巡检中…' : '巡检池'}
              </button>
              {pool && (pool.coolingCount > 0 || pool.rejectedCount > 0 || pool.outOfCreditCount > 0) ? (
                <button
                  type="button"
                  className="dsm-codearts-btn dsm-codearts-btn-outline dsm-codearts-btn-sm"
                  disabled={!!busy}
                  onClick={() => runAction('poolReset', async () => {
                    const res = await apiFetch<{ snapshot: CodeArtsSnapshot }>('/pool/reset', {
                      method: 'POST',
                      body: JSON.stringify({}),
                    });
                    onUpdate(res.snapshot);
                    return '已重置账号池冷却与排除状态';
                  })}
                >
                  重置冷却
                </button>
              ) : null}
            </div>
          </div>
        ) : null}

        {snapshot.accounts.length > 0 ? (
          <div className="dsm-codearts-acc-list">
            {snapshot.accounts.map((acc, idx) => {
              const st = accountStatusBadge(acc);
              const pBadge = poolStateBadge(acc);
              const signIdx = signableAccounts.findIndex(a => a.id === acc.id);
              const accCredits = acc.credits ?? (acc.current ? snapshot.credits : undefined);
              const accCreditsErr = acc.creditsError ?? (acc.current ? snapshot.creditsError : undefined);
              const accExpMs = accCredits?.scheduleExpireAt ?? acc.nearestExpireAt ?? null;
              const isFirstExpiry = Boolean(nearestAccId && acc.id === nearestAccId && accExpMs);
              const isPopOpen = openCreditsId === acc.id;
              return (
                <div
                  key={acc.id}
                  className={acc.current ? 'dsm-codearts-acc-row dsm-codearts-acc-row-active' : 'dsm-codearts-acc-row'}
                >
                  <div className="dsm-codearts-acc-left">
                    <span className="dsm-codearts-acc-idx">#{idx + 1}</span>
                    <button
                      type="button"
                      className="dsm-codearts-acc-pick"
                      disabled={!!busy || acc.current}
                      title={acc.current ? '当前主用账号' : '点击设为主用账号'}
                      onClick={() => runAction('select-' + acc.id, async () => {
                        const res = await apiFetch<{ snapshot: CodeArtsSnapshot }>('/accounts/select', {
                          method: 'POST',
                          body: JSON.stringify({ id: acc.id }),
                        });
                        onUpdate(res.snapshot);
                        return '已设为主用账号：' + acc.label;
                      })}
                    >
                      <span
                        className="dsm-codearts-dot"
                        style={{ background: acc.current ? 'var(--dsw-alias-state-success-primary,#22a06b)' : 'var(--dsw-alias-label-dimmed,#71717a)' }}
                      />
                      <span>{acc.label}</span>
                    </button>
                    <span className="dsm-codearts-code">AK ···{acc.accessKeyTail}</span>
                    {acc.current ? (
                      <span className="dsm-codearts-badge dsm-codearts-badge-blue">当前</span>
                    ) : null}
                    <span className={st.cls} title={st.title}>{st.text}</span>
                    {poolEnabled && pBadge ? (
                      <span className={pBadge.cls} title={pBadge.title}>{pBadge.text}</span>
                    ) : null}
                    {isFirstExpiry ? (
                      <span className="dsm-codearts-badge dsm-codearts-badge-amber">最先到期</span>
                    ) : null}
                    {accExpMs ? (
                      <span className="dsm-codearts-acc-ttl" title={'最早积分到期：' + formatExpire(accExpMs)}>
                        {acc.expiringSoonAmount ? '7日 ' + formatNum(acc.expiringSoonAmount) + ' · ' : '积分到期 '}
                        {formatCountdown(accExpMs)} ({formatExpire(accExpMs)})
                      </span>
                    ) : null}
                    <span className="dsm-codearts-acc-ttl" title={acc.expiresAt ? 'Access 过期时间：' + formatExpire(acc.expiresAt) : undefined}>
                      Access {formatRelativeTtl(acc.expiresAt)}
                    </span>
                  </div>

                  <div className="dsm-codearts-acc-right">
                    {accCredits?.planName ? (
                      <span className="dsm-codearts-badge dsm-codearts-badge-gray">{accCredits.planName}</span>
                    ) : null}
                    {accCredits?.planStatus && accCredits.planStatus !== 'active' && accCredits.planStatus !== 'unknown' ? (
                      <span className={'dsm-codearts-badge ' + (accCredits.planStatus === 'frozen' ? 'dsm-codearts-badge-amber' : 'dsm-codearts-badge-red')}>
                        {accCredits.planStatus === 'frozen' ? '已冻结' : '已失效'}
                      </span>
                    ) : null}
                    {accCredits?.resetDate ? (
                      <span className="dsm-codearts-acc-ttl">重置 {accCredits.resetDate}</span>
                    ) : null}

                    {accCredits ? (
                      <button
                        type="button"
                        ref={el => {
                          if (el) triggerRefs.current.set(acc.id, el);
                          else triggerRefs.current.delete(acc.id);
                        }}
                        className="dsm-codearts-credits-trigger"
                        aria-haspopup="dialog"
                        aria-expanded={isPopOpen}
                        onClick={() => setOpenCreditsId(isPopOpen ? null : acc.id)}
                      >
                        <span>可用 {formatNum(accCredits.available)} 积分</span>
                        <span aria-hidden="true">{isPopOpen ? '▴' : '▾'}</span>
                      </button>
                    ) : (
                      <span className="dsm-codearts-acc-ttl" title={accCreditsErr || undefined}>
                        {accCreditsErr ? '积分读取失败' : '暂无积分'}
                      </span>
                    )}

                    {acc.loginType !== 'web-cookie' && signableAccounts.length > 1 ? (
                      <>
                        <button
                          type="button"
                          className="dsm-codearts-icon-btn"
                          title="上移优先级"
                          disabled={!!busy || signIdx <= 0}
                          onClick={() => { void movePoolAccount(acc.id, -1); }}
                        >
                          ↑
                        </button>
                        <button
                          type="button"
                          className="dsm-codearts-icon-btn"
                          title="下移优先级"
                          disabled={!!busy || signIdx < 0 || signIdx >= signableAccounts.length - 1}
                          onClick={() => { void movePoolAccount(acc.id, 1); }}
                        >
                          ↓
                        </button>
                        <button
                          type="button"
                          className="dsm-codearts-btn dsm-codearts-btn-outline dsm-codearts-btn-sm"
                          title={acc.poolIncluded === false ? '重新加入故障转移池' : '暂时移出故障转移池'}
                          disabled={!!busy}
                          onClick={() => { void togglePoolMember(acc); }}
                        >
                          {acc.poolIncluded === false ? '入池' : '出池'}
                        </button>
                      </>
                    ) : null}
                    <button
                      type="button"
                      className="dsm-codearts-btn dsm-codearts-btn-outline dsm-codearts-btn-sm"
                      disabled={!!busy}
                      onClick={() => runAction('credRefresh-' + acc.id, async () => {
                        const res = await apiFetch<{ snapshot: CodeArtsSnapshot }>('/credential/refresh', {
                          method: 'POST',
                          body: JSON.stringify({ accountId: acc.id }),
                        });
                        onUpdate(res.snapshot);
                        return '已续期账号：' + acc.label;
                      })}
                    >
                      {busy === 'credRefresh-' + acc.id ? '续期中…' : '续期'}
                    </button>
                    <button
                      type="button"
                      className="dsm-codearts-btn dsm-codearts-btn-danger dsm-codearts-btn-sm"
                      disabled={!!busy}
                      onClick={() => runAction('remove-' + acc.id, async () => {
                        const res = await apiFetch<{ snapshot: CodeArtsSnapshot }>('/accounts/remove', {
                          method: 'POST',
                          body: JSON.stringify({ id: acc.id }),
                        });
                        onUpdate(res.snapshot);
                        return '已移除账号：' + acc.label;
                      })}
                    >
                      移除
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <p className="dsm-codearts-sub">
            {snapshot.creditsError || '暂无账号与积分读数，请先在下方导入或添加 CodeArts 账号'}
          </p>
        )}

        {popoverAccount && (popoverAccount.credits || (popoverAccount.current && snapshot.credits)) && createPortal(
          (() => {
            const popCredits = (popoverAccount.credits ?? snapshot.credits)!;
            const bars = buildWalletBars(popCredits);
            return (
              <div
                ref={popoverRef}
                className="dsm-codearts-credits-popover"
                style={popoverPos ?? { visibility: 'hidden', left: 0, top: 0 }}
                role="dialog"
                aria-label={popoverAccount.label + ' 积分详情'}
              >
                <div className="dsm-codearts-pop-total">
                  <span className="dsm-codearts-pop-total-label">总积分</span>
                  <span className="dsm-codearts-pop-total-val">{formatNum(popCredits.available)} 积分</span>
                </div>

                <div className="dsm-codearts-pop-sec">积分</div>
                <div className="dsm-codearts-pop-rows">
                  {bars.map(item => {
                    const hasTotal = typeof item.total === 'number' && item.total > 0;
                    const pct = hasTotal
                      ? Math.min(100, Math.max(0, (item.remain / item.total!) * 100))
                      : 0;
                    const barColor = pct <= 5 && hasTotal
                      ? '#e5484d'
                      : pct <= 20 && hasTotal
                        ? '#f5a623'
                        : '#22a06b';
                    return (
                      <div key={item.key} className="dsm-codearts-pop-row">
                        <div className="dsm-codearts-pop-row-head">
                          <span className="dsm-codearts-pop-row-name">{item.label}</span>
                          <span className={item.remain > 0 ? 'dsm-codearts-pop-row-val' : 'dsm-codearts-pop-row-zero'}>
                            剩 {formatNum(item.remain)}{hasTotal ? ' / ' + formatNum(item.total) : ''}
                          </span>
                        </div>
                        <div className="dsm-codearts-pop-bar">
                          <div
                            className="dsm-codearts-pop-bar-fill"
                            style={{ width: pct + '%', background: barColor }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>

                {popCredits.batches && popCredits.batches.length > 0 ? (
                  <div className="dsm-codearts-pop-batches">
                    <div className="dsm-codearts-pop-sec" style={{ marginBottom: 2 }}>到期排期</div>
                    {popCredits.batches.slice(0, 4).map((b, i) => (
                      <div key={b.name + ':' + b.expireAt + ':' + i} className="dsm-codearts-pop-batch-row">
                        <span>{b.name}{b.estimated ? ' (估算)' : ''}</span>
                        <span>
                          {formatNum(b.remain)} · {formatCountdown(b.expireAt)} ({formatExpire(b.expireAt)})
                        </span>
                      </div>
                    ))}
                  </div>
                ) : null}

                {(popCredits.expiring7dAmount || popCredits.resetDate || popCredits.planName) ? (
                  <div className="dsm-codearts-pop-foot">
                    <span>
                      {popCredits.planName || '账号积分'}
                      {popCredits.resetDate ? ' · 重置 ' + popCredits.resetDate : ''}
                    </span>
                    {popCredits.expiring7dAmount ? (
                      <span style={{ color: 'var(--dsw-alias-state-warn-primary,#f59e0b)' }}>
                        7日到期 {formatNum(popCredits.expiring7dAmount)}（{formatExpire(popCredits.nearestExpireAt)}）
                      </span>
                    ) : null}
                  </div>
                ) : null}
              </div>
            );
          })(),
          document.body,
        )}

        {expiringQueue.length > 0 ? (
          <div className="dsm-codearts-exp-queue">
            <div className="dsm-codearts-exp-queue-head">
              <span className="dsm-codearts-exp-queue-title">
                到期排期队列（按到期先后 · {expiringQueue.length} 批）
              </span>
              {expiringQueue.length > 4 ? (
                <button
                  type="button"
                  className="dsm-codearts-exp-toggle"
                  onClick={() => setShowAllQueue(!showAllQueue)}
                >
                  {showAllQueue ? '收起' : '展开全部 (' + expiringQueue.length + ')'}
                </button>
              ) : null}
            </div>
            <div className="dsm-codearts-exp-queue-list">
              {visibleQueue.map((item, qIdx) => (
                <div key={item.key} className="dsm-codearts-exp-queue-item">
                  <div className="dsm-codearts-exp-queue-main">
                    <span className="dsm-codearts-acc-idx">#{qIdx + 1}</span>
                    <span style={{ fontWeight: 600 }}>{item.accountLabel}</span>
                    <span className="dsm-codearts-code">({item.accessKeyTail})</span>
                    <span>· {item.batchName}</span>
                    {qIdx === 0 ? (
                      <span className="dsm-codearts-badge dsm-codearts-badge-amber">最先到期</span>
                    ) : null}
                    {item.within7d ? (
                      <span className="dsm-codearts-badge dsm-codearts-badge-red">7日内</span>
                    ) : null}
                    {item.estimated ? (
                      <span className="dsm-codearts-badge dsm-codearts-badge-gray">估算</span>
                    ) : null}
                  </div>
                  <div className="dsm-codearts-exp-queue-meta">
                    <span style={{ fontWeight: 600, color: 'var(--dsw-alias-label-primary,#e6e6e6)' }}>
                      剩 {formatNum(item.remain)}
                    </span>
                    <span>
                      {formatCountdown(item.expireAt)} ({formatExpire(item.expireAt)})
                    </span>
                    <button
                      type="button"
                      className="dsm-codearts-btn dsm-codearts-btn-outline dsm-codearts-btn-sm"
                      disabled={!!busy || item.current}
                      onClick={() => runAction('queue-select-' + item.accountId, async () => {
                        const res = await apiFetch<{ snapshot: CodeArtsSnapshot }>('/accounts/select', {
                          method: 'POST',
                          body: JSON.stringify({ id: item.accountId }),
                        });
                        onUpdate(res.snapshot);
                        return '已设为主用账号：' + item.accountLabel;
                      })}
                    >
                      {item.current ? '当前主号' : '设为主号'}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        ) : null}
      </section>

      <section className="dsm-codearts-section">
        <div className="dsm-codearts-section-head">
          <h4 className="dsm-codearts-section-title">每日福利与活动领取</h4>
          <div className="dsm-codearts-row">
            <button
              type="button"
              className="dsm-codearts-btn dsm-codearts-btn-outline dsm-codearts-btn-sm"
              disabled={!!busy || !activeAccount}
              onClick={() => runAction('welfareRefresh', async () => {
                const snap = await apiFetch<CodeArtsSnapshot>('/snapshot?detail=1');
                onUpdate(snap);
                return '已刷新可领福利列表';
              })}
            >
              刷新福利
            </button>
            <button
              type="button"
              className="dsm-codearts-btn dsm-codearts-btn-primary dsm-codearts-btn-sm"
              disabled={!!busy || !activeAccount}
              onClick={() => runAction('welfareClaim', async () => {
                const res = await apiFetch<{ outcome: string; snapshot: CodeArtsSnapshot }>('/welfare/claim', {
                  method: 'POST',
                  body: JSON.stringify({}),
                });
                onUpdate(res.snapshot);
                return '福利领取结果：' + res.outcome;
              })}
            >
              {busy === 'welfareClaim' ? '领取中…' : '领取今日福利'}
            </button>
            <button
              type="button"
              className="dsm-codearts-btn dsm-codearts-btn-outline dsm-codearts-btn-sm"
              disabled={!!busy}
              onClick={() => { void claimAll(); }}
            >
              {busy === 'claimAll' ? '批量领取中…' : '一键领取全部'}
            </button>
          </div>
        </div>

        <div className="dsm-codearts-row">
          <span className="dsm-codearts-sub">
            今日台账次数：{snapshot.welfare.todayAttempts} / {snapshot.welfare.maxAttempts}（最小间隔 10 分钟，幂等键先落盘后回读确认）
          </span>
          {snapshot.welfare.lastOutcome ? (
            <span className="dsm-codearts-badge dsm-codearts-badge-blue">
              最近结果：{snapshot.welfare.lastOutcome}
            </span>
          ) : null}
        </div>

        {snapshot.welfare.campaignsError ? (
          <p className="dsm-codearts-sub">{snapshot.welfare.campaignsError}</p>
        ) : null}

        {campaigns.length > 0 ? (
          <div className="dsm-codearts-pool-cards">
            {campaigns.map(item => (
              <div key={item.campaignId} className="dsm-codearts-candidate">
                <div className="dsm-codearts-candidate-meta">
                  <div className="dsm-codearts-candidate-title">
                    <span>{item.title || item.type || item.campaignId}</span>
                    {item.benefitAmount ? (
                      <span className="dsm-codearts-badge dsm-codearts-badge-green">
                        +{item.benefitAmount} {item.benefitUnit || '积分'}
                      </span>
                    ) : null}
                    <span className={item.claimable ? 'dsm-codearts-badge dsm-codearts-badge-blue' : 'dsm-codearts-badge dsm-codearts-badge-gray'}>
                      {item.status || (item.claimable ? '可领取' : '不可领取')}
                    </span>
                  </div>
                  <span className="dsm-codearts-code">{item.campaignId}</span>
                </div>
                <button
                  type="button"
                  className="dsm-codearts-btn dsm-codearts-btn-outline dsm-codearts-btn-sm"
                  disabled={!!busy || !item.claimable}
                  onClick={() => runAction('claim-' + item.campaignId, async () => {
                    const res = await apiFetch<{ outcome: string; snapshot: CodeArtsSnapshot }>('/welfare/claim', {
                      method: 'POST',
                      body: JSON.stringify({ campaignId: item.campaignId }),
                    });
                    onUpdate(res.snapshot);
                    return '活动 ' + (item.title || item.campaignId) + ' 结果：' + res.outcome;
                  })}
                >
                  领取
                </button>
              </div>
            ))}
          </div>
        ) : (
          <p className="dsm-codearts-sub">
            {activeAccount ? '暂无可展示的活动条目，可点击「刷新福利」或「领取今日福利」' : '导入账号后可拉取与领取 CodeArts 福利活动'}
          </p>
        )}
      </section>

      <section className="dsm-codearts-section">
        <div className="dsm-codearts-section-head">
          <div>
            <h4 className="dsm-codearts-section-title">本机 CodeArts 客户端凭据</h4>
            <p className="dsm-codearts-sub">扫描位置：CodeArts 桌面端 (%APPDATA%/codearts/secretStorage) 与 ~/.dsh/.codearts-auth.json</p>
          </div>
          <button
            type="button"
            className="dsm-codearts-btn dsm-codearts-btn-outline dsm-codearts-btn-sm"
            disabled={!!busy}
            onClick={() => runAction('rescan', async () => {
              const snap = await apiFetch<CodeArtsSnapshot>('/snapshot?detail=1');
              onUpdate(snap);
              return '已重新扫描本机凭据文件';
            })}
          >
            重新扫描本机
          </button>
        </div>

        {snapshot.desktopCandidates.length > 0 ? (
          snapshot.desktopCandidates.map(cand => (
            <div key={cand.key} className="dsm-codearts-candidate">
              <div className="dsm-codearts-candidate-meta">
                <div className="dsm-codearts-candidate-title">
                  <span>{cand.label} (AK ···{cand.accessKeyTail})</span>
                  <span className={cand.expired ? 'dsm-codearts-badge dsm-codearts-badge-amber' : 'dsm-codearts-badge dsm-codearts-badge-green'}>
                    {cand.expired ? 'STS 已过期' : '有效'}
                  </span>
                  {cand.canRefresh ? <span className="dsm-codearts-badge dsm-codearts-badge-blue">PKCE</span> : null}
                  {cand.hasDpop ? <span className="dsm-codearts-badge dsm-codearts-badge-blue">DPoP</span> : null}
                  {cand.alreadyAdded ? <span className="dsm-codearts-badge dsm-codearts-badge-gray">已导入</span> : null}
                </div>
                <span className="dsm-codearts-sub">
                  来源：{cand.source}{cand.expiresAt ? ' · 到期 ' + formatExpire(cand.expiresAt) : ''}
                </span>
              </div>
              <button
                type="button"
                className="dsm-codearts-btn dsm-codearts-btn-primary dsm-codearts-btn-sm"
                disabled={!!busy}
                onClick={() => runAction('desktop-' + cand.key, async () => {
                  const res = await apiFetch<{ snapshot: CodeArtsSnapshot }>('/accounts/desktop', {
                    method: 'POST',
                    body: JSON.stringify({ key: cand.key }),
                  });
                  onUpdate(res.snapshot);
                  return '已导入本机 CodeArts 凭据';
                })}
              >
                {cand.alreadyAdded ? '重新同步' : '一键导入'}
              </button>
            </div>
          ))
        ) : (
          <p className="dsm-codearts-sub">未在本机检测到 CodeArts 桌面端或 ~/.dsh/.codearts-auth.json 的有效凭据文件。</p>
        )}
      </section>

      <section className="dsm-codearts-section">
        <h4 className="dsm-codearts-section-title">网页登录（OAuth + PKCE + DPoP）</h4>
        <p className="dsm-codearts-sub">
          与 CodeArts 桌面端同一套授权：生成授权链接 → 浏览器完成华为云登录 → 把地址栏里的完整回调地址粘回来换 AK/SK。
          换到的凭据自带 PKCE/DPoP，可在过期前直连 STS 自动续期，无需宿主能力。
        </p>

        <div className="dsm-codearts-row">
          <button
            type="button"
            className="dsm-codearts-btn dsm-codearts-btn-outline dsm-codearts-btn-sm"
            disabled={!!busy}
            onClick={() => runAction('oauthStart', async () => {
              const res = await apiFetch<{ state: string; authorizeUrl: string }>('/oauth/start', {
                method: 'POST',
                body: JSON.stringify({}),
              });
              setOauthState(res.state);
              setAuthorizeUrl(res.authorizeUrl);
              return '授权链接已生成，请在浏览器打开并完成登录';
            })}
          >
            {busy === 'oauthStart' ? '生成中…' : '生成授权链接'}
          </button>
          {authorizeUrl ? (
            <>
              <button
                type="button"
                className="dsm-codearts-btn dsm-codearts-btn-outline dsm-codearts-btn-sm"
                onClick={() => {
                  try { navigator.clipboard?.writeText(authorizeUrl); } catch {}
                }}
              >
                复制链接
              </button>
              <button
                type="button"
                className="dsm-codearts-btn dsm-codearts-btn-outline dsm-codearts-btn-sm"
                onClick={() => { try { window.open(authorizeUrl, '_blank', 'noopener'); } catch {} }}
              >
                在浏览器打开
              </button>
            </>
          ) : null}
        </div>

        {authorizeUrl ? (
          <input
            className="dsm-codearts-input dsm-codearts-code"
            readOnly
            value={authorizeUrl}
            onFocus={e => e.currentTarget.select()}
          />
        ) : null}

        <div className="dsm-codearts-field">
          <span className="dsm-codearts-field-label">粘贴回调地址（含 code=…）或授权码</span>
          <textarea
            className="dsm-codearts-textarea"
            placeholder="http://127.0.0.1:43123/oauth/callback?code=…"
            value={callbackPaste}
            onChange={e => setCallbackPaste(e.target.value)}
          />
          <div className="dsm-codearts-row">
            <button
              type="button"
              className="dsm-codearts-btn dsm-codearts-btn-primary dsm-codearts-btn-sm"
              disabled={!!busy || !oauthState || !callbackPaste.trim()}
              onClick={() => runAction('oauthFinish', async () => {
                const res = await apiFetch<{ snapshot: CodeArtsSnapshot }>('/oauth/finish', {
                  method: 'POST',
                  body: JSON.stringify({ state: oauthState, callbackUrl: callbackPaste.trim() }),
                });
                onUpdate(res.snapshot);
                setCallbackPaste('');
                setAuthorizeUrl('');
                setOauthState('');
                return '网页登录成功，凭据已保存并可自动续期';
              })}
            >
              {busy === 'oauthFinish' ? '换取中…' : '完成登录'}
            </button>
          </div>
        </div>

        <div className="dsm-codearts-field">
          <span className="dsm-codearts-field-label">或者：粘贴浏览器 Cookie，由插件直接走授权链换取凭据</span>
          <textarea
            className="dsm-codearts-textarea"
            placeholder='支持 Cookie-Editor / EditThisCookie 导出的 JSON 数组、{"cookies":[…]} 或 Netscape cookies.txt'
            value={cookiePaste}
            onChange={e => setCookiePaste(e.target.value)}
          />
          <div className="dsm-codearts-row">
            <button
              type="button"
              className="dsm-codearts-btn dsm-codearts-btn-outline dsm-codearts-btn-sm"
              disabled={!!busy || !cookiePaste.trim()}
              onClick={() => runAction('oauthCookies', async () => {
                const res = await apiFetch<{ snapshot: CodeArtsSnapshot; callbackUrl: string }>('/oauth/cookies', {
                  method: 'POST',
                  body: JSON.stringify({ raw: cookiePaste.trim() }),
                });
                onUpdate(res.snapshot);
                setCookiePaste('');
                return '已用 Cookie 换取 AK/SK 凭据并保存';
              })}
            >
              {busy === 'oauthCookies' ? '换取中…' : '用 Cookie 换取凭据'}
            </button>
          </div>
        </div>
      </section>

      <section className="dsm-codearts-section">
        <h4 className="dsm-codearts-section-title">手动导入 / 添加账号凭据</h4>
        <div className="dsm-codearts-field">
          <span className="dsm-codearts-field-label">快速粘贴 JSON 或 AK / SK 文本（可选）</span>
          <textarea
            className="dsm-codearts-textarea"
            placeholder='支持直接粘贴 {"accessKeyId":"...","secretAccessKey":"...","securityToken":"..."} 或 AK=xxx / SK=xxx'
            value={rawPaste}
            onChange={e => setRawPaste(e.target.value)}
          />
          <div className="dsm-codearts-row">
            <button
              type="button"
              className="dsm-codearts-btn dsm-codearts-btn-outline dsm-codearts-btn-sm"
              disabled={!!busy || !rawPaste.trim()}
              onClick={() => runAction('importRaw', async () => {
                const res = await apiFetch<{ snapshot: CodeArtsSnapshot }>('/accounts/import', {
                  method: 'POST',
                  body: JSON.stringify({ raw: rawPaste.trim() }),
                });
                onUpdate(res.snapshot);
                setRawPaste('');
                return '已解析并保存 CodeArts 账号凭据';
              })}
            >
              解析并导入
            </button>
          </div>
        </div>

        <div className="dsm-codearts-field-grid">
          <label className="dsm-codearts-field">
            <span className="dsm-codearts-field-label">Access Key ID *</span>
            <input
              className="dsm-codearts-input"
              type="text"
              placeholder="输入 AK"
              value={ak}
              onChange={e => setAk(e.target.value)}
            />
          </label>
          <label className="dsm-codearts-field">
            <span className="dsm-codearts-field-label">Secret Access Key *</span>
            <input
              className="dsm-codearts-input"
              type="password"
              placeholder="输入 SK"
              value={sk}
              onChange={e => setSk(e.target.value)}
            />
          </label>
          <label className="dsm-codearts-field">
            <span className="dsm-codearts-field-label">Security Token（可选）</span>
            <input
              className="dsm-codearts-input"
              type="password"
              placeholder="临时 STS Token"
              value={sts}
              onChange={e => setSts(e.target.value)}
            />
          </label>
          <label className="dsm-codearts-field">
            <span className="dsm-codearts-field-label">Domain ID（可选）</span>
            <input
              className="dsm-codearts-input"
              type="text"
              placeholder="华为云 Domain ID"
              value={domainId}
              onChange={e => setDomainId(e.target.value)}
            />
          </label>
          <label className="dsm-codearts-field">
            <span className="dsm-codearts-field-label">User ID（可选）</span>
            <input
              className="dsm-codearts-input"
              type="text"
              placeholder="华为云 User ID"
              value={userId}
              onChange={e => setUserId(e.target.value)}
            />
          </label>
          <label className="dsm-codearts-field">
            <span className="dsm-codearts-field-label">显示名称（可选）</span>
            <input
              className="dsm-codearts-input"
              type="text"
              placeholder="例如：主账号 / Trial"
              value={userName}
              onChange={e => setUserName(e.target.value)}
            />
          </label>
        </div>

        <div className="dsm-codearts-row">
          <button
            type="button"
            className="dsm-codearts-btn dsm-codearts-btn-primary"
            disabled={!!busy || !ak.trim() || !sk.trim()}
            onClick={() => runAction('saveManual', async () => {
              const res = await apiFetch<{ snapshot: CodeArtsSnapshot }>('/accounts/import', {
                method: 'POST',
                body: JSON.stringify({
                  accessKeyId: ak.trim(),
                  secretAccessKey: sk.trim(),
                  securityToken: sts.trim() || undefined,
                  domainId: domainId.trim() || undefined,
                  userId: userId.trim() || undefined,
                  userName: userName.trim() || undefined,
                }),
              });
              onUpdate(res.snapshot);
              setAk('');
              setSk('');
              setSts('');
              return '账号凭据已加密权限落盘';
            })}
          >
            保存账号
          </button>
        </div>
      </section>
    </div>
  );
}
