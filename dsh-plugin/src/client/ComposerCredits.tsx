import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { PROVIDER, ROUTE_PREFIX } from '../constants.js';
import type { CodeArtsSnapshot } from '../types.js';
import { CODEARTS_CARD_CSS } from './styles.js';

function unwrapVolatile(value: any): any {
  if (value !== null && typeof value === 'object') {
    if (typeof value.get === 'function') return unwrapVolatile(value.get());
    if (Array.isArray(value)) return value.map(unwrapVolatile);
    const out: Record<string, unknown> = {};
    for (const k of Object.keys(value)) out[k] = unwrapVolatile(value[k]);
    return out;
  }
  return value;
}

function selectedProviderOf(projection: unknown): string | undefined {
  const view = projection as { next?: { provider?: unknown }; lastUsed?: { provider?: unknown } } | undefined;
  const sel = view?.next ?? view?.lastUsed;
  return typeof sel?.provider === 'string' && sel.provider ? sel.provider : undefined;
}

function resolveRequestUrl(logical: string): string {
  const base = typeof document !== 'undefined' ? document.baseURI : undefined;
  if (!base) return logical;
  try {
    const u = new URL(logical.replace(/^\//, ''), base);
    return u.pathname + u.search;
  } catch {
    return logical;
  }
}

export function ComposerCreditsGate(props: {
  position: 'composer' | 'dock';
  useProjection?: <K extends string>(key: K) => any;
  settingsScope?: { getSnapshot(): unknown; subscribe?: (fn: () => void) => () => void };
  onOpenSettings?: () => boolean;
}) {
  const { position, useProjection, settingsScope, onOpenSettings } = props;
  const [, setRev] = useState(0);
  useEffect(() => settingsScope?.subscribe?.(() => setRev(v => v + 1)), [settingsScope]);

  const projection = useProjection ? useProjection('modelSelection') : undefined;
  const provider = selectedProviderOf(projection);
  if (provider !== PROVIDER) return null;

  const settings = settingsScope ? unwrapVolatile(settingsScope.getSnapshot()) : undefined;
  if (settings && settings.showComposerCredits === false) return null;
  const wanted = settings?.composerDockPosition === 'dock' ? 'dock' : 'composer';
  if (wanted !== position) return null;

  return <ComposerCredits position={position} onOpenSettings={onOpenSettings} />;
}

function formatCountdown(ms?: number | null): string {
  if (!ms || !Number.isFinite(ms)) return '';
  const diff = ms - Date.now();
  if (diff <= 0) return '已过期';
  const mins = Math.round(diff / 60_000);
  if (mins < 60) return mins + 'm 后';
  const hours = diff / 3_600_000;
  if (hours < 24) return (Math.round(hours * 10) / 10) + 'h 后';
  return Math.max(1, Math.round(hours / 24)) + 'd 后';
}

function formatShortDate(ms?: number | null): string {
  if (!ms || !Number.isFinite(ms)) return '';
  const d = new Date(ms);
  return String(d.getMonth() + 1).padStart(2, '0') + '/' + String(d.getDate()).padStart(2, '0');
}

function ComposerCredits(props: { position: 'composer' | 'dock'; onOpenSettings?: () => boolean }) {
  const { position, onOpenSettings } = props;
  const [snap, setSnap] = useState<CodeArtsSnapshot | undefined>();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const rootRef = useRef<HTMLSpanElement | null>(null);
  const panelRef = useRef<HTMLDivElement | null>(null);
  const [pos, setPos] = useState<{ left: number; top: number } | null>(null);

  useEffect(() => {
    if (typeof document !== 'undefined') {
      const cssId = 'dsh-connect-codearts/client.css';
      let tag = document.querySelector('style[data-plugin-css="' + cssId + '"]') as HTMLStyleElement | null;
      if (!tag) {
        tag = document.createElement('style');
        tag.dataset.plugin = 'dsh-connect-codearts';
        tag.dataset.pluginCss = cssId;
        document.head.appendChild(tag);
      }
      tag.textContent = CODEARTS_CARD_CSS;
    }
  }, []);

  const load = useCallback(async (force = false) => {
    try {
      const res = await fetch(resolveRequestUrl(ROUTE_PREFIX + '/snapshot' + (force ? '?refresh=1' : '')), {
        credentials: 'same-origin',
        headers: { accept: 'application/json' },
      });
      if (!res.ok) return;
      const data = (await res.json()) as CodeArtsSnapshot;
      setSnap(data);
    } catch {}
  }, []);

  useEffect(() => {
    void load(false);
    const ms = Math.max(30, snap?.capabilities?.pollIntervalSec ?? 300) * 1000;
    const timer = window.setInterval(() => { void load(false); }, ms);
    return () => window.clearInterval(timer);
  }, [load, snap?.capabilities?.pollIntervalSec]);

  useEffect(() => {
    if (!open) return;
    void load(true);
    const onDown = (e: PointerEvent) => {
      if (
        e.target instanceof Node &&
        !rootRef.current?.contains(e.target) &&
        !panelRef.current?.contains(e.target)
      ) {
        setOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('pointerdown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open, load]);

  useLayoutEffect(() => {
    if (!open) { setPos(null); return; }
    const place = () => {
      const r = rootRef.current?.getBoundingClientRect();
      const p = panelRef.current;
      if (!r) return;
      const w = p?.offsetWidth ?? 264;
      const h = p?.offsetHeight ?? 150;
      const left = Math.min(Math.max(r.left, 12), window.innerWidth - w - 12);
      const top = Math.min(Math.max(r.top - 8 - h, 48), window.innerHeight - h - 12);
      setPos({ left, top });
    };
    place();
    window.addEventListener('resize', place);
    return () => window.removeEventListener('resize', place);
  }, [open, snap]);

  if (snap?.capabilities.showComposerCredits === false) return null;
  if (snap && snap.capabilities.composerDockPosition !== position) return null;

  const total = snap?.credits?.available;
  const summary = snap?.creditsSummary;
  // 多账号池：优先展示全部账号合计读数；单账号与原逻辑一致。
  const multi = summary && summary.loadedCount > 1 ? summary.totalAvailable : undefined;
  const shown = multi ?? total;
  const valueText = typeof shown === 'number' && shown > 0 ? shown.toLocaleString() : '—';
  const nearestExpMs = summary?.scheduleNearestExpireAt ?? summary?.nearestExpireAt ?? null;
  const nearestAccId = summary?.scheduleNearestAccountId ?? summary?.nearestAccountId;
  const nearestAccName = summary?.scheduleNearestAccountName ?? summary?.nearestAccountName;
  const nearestBatchAmt = summary?.scheduleNearestBatchAmount ?? summary?.nearestBatchAmount;

  const switchTo = async (id: string) => {
    setBusy(true);
    try {
      await fetch(resolveRequestUrl(ROUTE_PREFIX + '/accounts/select'), {
        method: 'POST',
        credentials: 'same-origin',
        headers: { accept: 'application/json', 'content-type': 'application/json' },
        body: JSON.stringify({ id }),
      });
      await load(true);
    } finally {
      setBusy(false);
    }
  };

  return (
    <span ref={rootRef} className="dsm-codearts-composer-credits">
      <button
        type="button"
        className="dsm-codearts-composer-trigger"
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        CodeArts · {valueText}
      </button>
      {open && createPortal(
        <div
          ref={panelRef}
          className="dsm-codearts-composer-panel"
          style={pos ?? { visibility: 'hidden', left: 0, top: 0 }}
          role="dialog"
          aria-label="CodeArts 积分"
        >
          <div className="dsm-codearts-composer-head">
            <span className="dsm-codearts-composer-title">CodeArts 积分</span>
            <div className="dsm-codearts-row">
              <button
                type="button"
                className="dsm-codearts-btn dsm-codearts-btn-outline dsm-codearts-btn-sm"
                disabled={busy}
                onClick={() => { setBusy(true); void load(true).finally(() => setBusy(false)); }}
              >
                {busy ? '刷新中' : '刷新'}
              </button>
              {onOpenSettings ? (
                <button
                  type="button"
                  className="dsm-codearts-btn dsm-codearts-btn-outline dsm-codearts-btn-sm"
                  onClick={() => { onOpenSettings(); setOpen(false); }}
                >
                  设置
                </button>
              ) : null}
            </div>
          </div>

          {nearestExpMs ? (
            <div className="dsm-codearts-composer-exp">
              最先到期：{nearestAccName ? nearestAccName + ' · ' : ''}
              {formatCountdown(nearestExpMs)} ({formatShortDate(nearestExpMs)})
              {nearestBatchAmt ? ' · 约 ' + Math.round(nearestBatchAmt * 100) / 100 : ''}
            </div>
          ) : null}

          {snap?.accounts.length ? (
            <table className="dsm-codearts-composer-table">
              <thead>
                <tr>
                  <th>账号</th>
                  <th className="dsm-codearts-composer-num">积分</th>
                </tr>
              </thead>
              <tbody>
                {snap.accounts.map(acc => {
                  const accExp = acc.credits?.scheduleExpireAt ?? acc.nearestExpireAt ?? null;
                  const isFirstExp = Boolean(nearestAccId && acc.id === nearestAccId && accExp);
                  return (
                    <tr key={acc.id}>
                      <td>
                        <button
                          type="button"
                          className="dsm-codearts-composer-switch"
                          disabled={busy || acc.current}
                          onClick={() => { void switchTo(acc.id); }}
                        >
                          <span
                            className="dsm-codearts-dot"
                            style={{ background: acc.current ? '#22a06b' : '#71717a' }}
                          />
                          <span>
                            {acc.label} ({acc.accessKeyTail})
                            {acc.current ? ' · 当前' : ''}
                            {isFirstExp ? ' · 最先到期' : ''}
                          </span>
                        </button>
                        {accExp ? (
                          <span className="dsm-codearts-composer-sub">
                            到期 {formatCountdown(accExp)} ({formatShortDate(accExp)})
                            {acc.expiringSoonAmount ? ' · 7日 ' + Math.round(acc.expiringSoonAmount * 100) / 100 : ''}
                          </span>
                        ) : null}
                      </td>
                      <td className="dsm-codearts-composer-num">
                        {acc.credits ? acc.credits.available.toLocaleString() : '—'}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          ) : (
            <p className="dsm-codearts-sub">尚未添加 CodeArts 账号</p>
          )}
        </div>,
        document.body,
      )}
    </span>
  );
}
