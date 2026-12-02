import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ROUTE_PREFIX } from '../constants.js';
import type { CodeArtsSnapshot, CodeArtsTabKey } from '../types.js';
import { AccountPanel } from './AccountPanel.js';
import { CapabilitiesPanel } from './CapabilitiesPanel.js';
import { DiagPanel } from './DiagPanel.js';
import { ModelsPanel } from './ModelsPanel.js';
import { PluginIcon } from './PluginIcon.js';
import { CODEARTS_CARD_CSS } from './styles.js';

export function resolveRequestUrl(logical: string): string {
  const base = typeof document !== 'undefined' ? document.baseURI : undefined;
  if (!base) return logical;
  try {
    const u = new URL(logical.replace(/^\//, ''), base);
    return u.pathname + u.search;
  } catch {
    return logical;
  }
}

export async function apiFetch<T = any>(subPath: string, init?: RequestInit): Promise<T> {
  const res = await fetch(resolveRequestUrl(ROUTE_PREFIX + subPath), {
    credentials: 'same-origin',
    ...init,
    headers: {
      accept: 'application/json',
      ...(init?.body ? { 'content-type': 'application/json' } : {}),
      ...(init?.headers ?? {}),
    },
  });
  const text = await res.text();
  let data: any;
  try {
    data = text ? JSON.parse(text) : {};
  } catch {
    throw new Error('Invalid response (' + res.status + ')');
  }
  const errMsg = typeof data?.error === 'string' ? data.error : data?.error?.message;
  if (!res.ok || errMsg) throw new Error(errMsg || 'Request failed (' + res.status + ')');
  return data as T;
}

const SNAPSHOT_CACHE_KEY = 'dsh-connect-codearts/snapshot-cache/v1';
const SNAPSHOT_CACHE_MAX_CHARS = 512 * 1024;

function readCachedSnapshot(): CodeArtsSnapshot | undefined {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return undefined;
    const raw = window.localStorage.getItem(SNAPSHOT_CACHE_KEY);
    if (!raw) return undefined;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return undefined;
    if (!Array.isArray(parsed.accounts) || !parsed.capabilities) return undefined;
    return parsed as CodeArtsSnapshot;
  } catch {
    return undefined;
  }
}

function writeCachedSnapshot(snap: CodeArtsSnapshot): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    const text = JSON.stringify({ ...snap, logs: [], recentFailures: [] });
    if (text.length > SNAPSHOT_CACHE_MAX_CHARS) return;
    window.localStorage.setItem(SNAPSHOT_CACHE_KEY, text);
  } catch {}
}

function mergeSnapshots(prev: CodeArtsSnapshot | undefined, next: CodeArtsSnapshot): CodeArtsSnapshot {
  if (!prev) return next;
  const merged: CodeArtsSnapshot = { ...next };
  if (!next.models?.length && prev.models?.length) merged.models = prev.models;
  if (!next.visibleModelIds?.length && prev.visibleModelIds?.length) merged.visibleModelIds = prev.visibleModelIds;
  if (!next.credits && prev.credits) merged.credits = prev.credits;
  if (!next.creditsSummary && prev.creditsSummary) merged.creditsSummary = prev.creditsSummary;
  if (Array.isArray(next.accounts) && Array.isArray(prev.accounts)) {
    const prevById = new Map(prev.accounts.map(a => [a.id, a]));
    merged.accounts = next.accounts.map(acc => {
      const old = prevById.get(acc.id);
      if (!old) return acc;
      if (acc.credits) {
        return {
          ...acc,
          expiringSoonAmount: acc.expiringSoonAmount ?? old.expiringSoonAmount,
          nearestExpireAt: acc.nearestExpireAt ?? old.nearestExpireAt,
          nearestBatchAmount: acc.nearestBatchAmount ?? old.nearestBatchAmount,
          batches: acc.batches?.length ? acc.batches : old.batches,
        };
      }
      return old.credits
        ? {
            ...acc,
            credits: old.credits,
            expiringSoonAmount: acc.expiringSoonAmount ?? old.expiringSoonAmount,
            nearestExpireAt: acc.nearestExpireAt ?? old.nearestExpireAt,
            nearestBatchAmount: acc.nearestBatchAmount ?? old.nearestBatchAmount,
            batches: acc.batches?.length ? acc.batches : old.batches,
          }
        : acc;
    });
  }
  const nextCampaigns = next.welfare?.campaigns ?? [];
  if (!nextCampaigns.length && (prev.welfare?.campaigns?.length ?? 0) > 0) {
    merged.welfare = { ...next.welfare, campaigns: prev.welfare!.campaigns };
  }
  return merged;
}

function dotColor(status?: CodeArtsSnapshot['status'], enabled = true): string {
  if (!enabled) return 'var(--dsw-alias-label-dimmed, #71717a)';
  if (status === 'signed-in') return 'var(--dsw-alias-state-success-primary, #22a06b)';
  if (status === 'error') return 'var(--dsw-alias-state-error-primary, #d92d20)';
  return 'var(--dsw-alias-label-dimmed, #71717a)';
}

type CodeArtsToast = {
  id: number;
  kind: 'ok' | 'error';
  text: string;
};

export function CodeArtsCard(props: {
  surface?: 'settings' | 'main';
  backToConversation?: () => void;
  onSidebarPanelChanged?: (enabled: boolean) => void;
  onIconStyleChanged?: (mono: boolean) => void;
}) {
  const [panel, setPanel] = useState<CodeArtsTabKey>('account');
  const [snapshot, setSnapshot] = useState<CodeArtsSnapshot | undefined>(() => readCachedSnapshot());
  const [loadErr, setLoadErr] = useState<string | undefined>();
  const [toggling, setToggling] = useState(false);
  const [toast, setToast] = useState<CodeArtsToast | null>(null);
  const mounted = useRef(true);
  const painted = useRef(snapshot !== undefined);
  const snapshotRef = useRef<CodeArtsSnapshot | undefined>(snapshot);
  const toastTimerRef = useRef<number | null>(null);
  const toastSeqRef = useRef(0);

  useEffect(() => {
    mounted.current = true;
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
    return () => {
      mounted.current = false;
      if (toastTimerRef.current !== null && typeof window !== 'undefined') {
        window.clearTimeout(toastTimerRef.current);
        toastTimerRef.current = null;
      }
    };
  }, []);

  const dismissToast = useCallback(() => {
    if (toastTimerRef.current !== null && typeof window !== 'undefined') {
      window.clearTimeout(toastTimerRef.current);
      toastTimerRef.current = null;
    }
    setToast(null);
  }, []);

  const notify = useCallback((kind: 'ok' | 'error', text: string) => {
    if (!mounted.current || !text) return;
    if (toastTimerRef.current !== null && typeof window !== 'undefined') {
      window.clearTimeout(toastTimerRef.current);
      toastTimerRef.current = null;
    }
    const id = ++toastSeqRef.current;
    setToast({ id, kind, text });
    const ms = kind === 'error' ? 5500 : 3000;
    if (typeof window !== 'undefined') {
      toastTimerRef.current = window.setTimeout(() => {
        toastTimerRef.current = null;
        if (mounted.current) setToast(prev => (prev?.id === id ? null : prev));
      }, ms);
    }
  }, []);

  const syncSnapshot = useCallback((snap: CodeArtsSnapshot) => {
    if (!mounted.current) return;
    const merged = mergeSnapshots(snapshotRef.current, snap);
    painted.current = true;
    snapshotRef.current = merged;
    writeCachedSnapshot(merged);
    setSnapshot(merged);
    props.onSidebarPanelChanged?.(snap.capabilities.sidebarPanelEnabled);
    props.onIconStyleChanged?.(snap.capabilities.iconStyle === 'mono');
  }, [props.onSidebarPanelChanged, props.onIconStyleChanged]);

  const loadSnapshot = useCallback(async () => {
    // 第一段：轻量快照（服务端只用内存缓存，不出网），先把界面画出来
    try {
      const fast = await apiFetch<CodeArtsSnapshot>('/snapshot');
      if (!mounted.current) return;
      setLoadErr(undefined);
      syncSnapshot(fast);
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      if (mounted.current) {
        if (!painted.current) setLoadErr(msg);
        else notify('error', msg);
      }
      return;
    }
    // 第二段：积分 / 模型目录 / 福利，后台补齐，不挡首屏
    try {
      const data = await apiFetch<CodeArtsSnapshot>('/snapshot?detail=1');
      if (!mounted.current) return;
      syncSnapshot(data);
    } catch {}
  }, [syncSnapshot, notify]);

  useEffect(() => {
    void loadSnapshot();
  }, [loadSnapshot]);

  const enabled = snapshot?.enabled !== false;
  const activeAccount = snapshot?.accounts.find(a => a.current) ?? snapshot?.accounts[0];
  const iconMono = snapshot?.capabilities.iconStyle === 'mono';

  const onToggleEnabled = async (next: boolean) => {
    setToggling(true);
    try {
      const snap = await apiFetch<CodeArtsSnapshot>('/toggle', {
        method: 'POST',
        body: JSON.stringify({ enabled: next }),
      });
      syncSnapshot(snap);
      notify('ok', next ? 'CodeArts 供应商已启用' : 'CodeArts 供应商已停用');
    } catch (e) {
      if (mounted.current) notify('error', e instanceof Error ? e.message : String(e));
    } finally {
      if (mounted.current) setToggling(false);
    }
  };

  const innerBody = (
    <div className="dsm-codearts-usage">
      {loadErr && !snapshot ? <p className="dsm-codearts-error" role="alert">{loadErr}</p> : null}

      {snapshot ? (
        <div className="dsm-codearts-status-bar">
          <div className="dsm-codearts-status-left">
            <span className="dsm-codearts-dot" style={{ background: dotColor(snapshot.status, enabled) }} />
            <span>
              CodeArts · 华为云
              {activeAccount ? ' · ' + activeAccount.label : ' · 尚未配置账号'}
            </span>
            {snapshot.credits && snapshot.credits.available > 0 ? (
              <span className="dsm-codearts-badge dsm-codearts-badge-gray">
                {snapshot.credits.available.toLocaleString()} 积分
              </span>
            ) : (
              <span className="dsm-codearts-badge dsm-codearts-badge-gray">
                v{snapshot.version} · {snapshot.models.length} 模型
              </span>
            )}
          </div>
          <label className="dsm-codearts-switch">
            <input
              type="checkbox"
              checked={enabled}
              disabled={toggling}
              onChange={e => { void onToggleEnabled(e.target.checked); }}
            />
            <span>{enabled ? '已启用' : '已停用'}</span>
          </label>
        </div>
      ) : null}

      {snapshot && !enabled ? (
        <p className="dsm-codearts-off-notice">
          CodeArts 供应商已停用，开启上方开关后可在 DSH 模型选择器中使用 CodeArts 模型。
        </p>
      ) : null}

      {snapshot ? (
        <>
          <div className="dsm-codearts-panels" role="tablist" aria-label="CodeArts 管理分页">
            <button
              type="button"
              role="tab"
              id="dsm-codearts-tab-account"
              aria-selected={panel === 'account'}
              aria-controls="dsm-codearts-panel-account"
              className="dsm-codearts-panel-tab"
              onClick={() => setPanel('account')}
            >
              账号与积分
            </button>
            <button
              type="button"
              role="tab"
              id="dsm-codearts-tab-models"
              aria-selected={panel === 'models'}
              aria-controls="dsm-codearts-panel-models"
              className="dsm-codearts-panel-tab"
              onClick={() => setPanel('models')}
            >
              模型 ({snapshot.models.length})
            </button>
            <button
              type="button"
              role="tab"
              id="dsm-codearts-tab-capabilities"
              aria-selected={panel === 'capabilities'}
              aria-controls="dsm-codearts-panel-capabilities"
              className="dsm-codearts-panel-tab"
              onClick={() => setPanel('capabilities')}
            >
              界面与能力
            </button>
            <button
              type="button"
              role="tab"
              id="dsm-codearts-tab-diag"
              aria-selected={panel === 'diag'}
              aria-controls="dsm-codearts-panel-diag"
              className="dsm-codearts-panel-tab"
              onClick={() => setPanel('diag')}
            >
              诊断
            </button>
          </div>

          <div
            className="dsm-codearts-panel"
            role="tabpanel"
            id="dsm-codearts-panel-account"
            aria-labelledby="dsm-codearts-tab-account"
            hidden={panel !== 'account'}
          >
            <AccountPanel snapshot={snapshot} apiFetch={apiFetch} onUpdate={syncSnapshot} onNotify={notify} />
          </div>

          <div
            className="dsm-codearts-panel"
            role="tabpanel"
            id="dsm-codearts-panel-models"
            aria-labelledby="dsm-codearts-tab-models"
            hidden={panel !== 'models'}
          >
            <ModelsPanel snapshot={snapshot} apiFetch={apiFetch} onUpdate={syncSnapshot} onNotify={notify} />
          </div>

          <div
            className="dsm-codearts-panel"
            role="tabpanel"
            id="dsm-codearts-panel-capabilities"
            aria-labelledby="dsm-codearts-tab-capabilities"
            hidden={panel !== 'capabilities'}
          >
            <CapabilitiesPanel
              snapshot={snapshot}
              apiFetch={apiFetch}
              onUpdate={syncSnapshot}
              onSidebarPanelChanged={props.onSidebarPanelChanged}
              onNotify={notify}
            />
          </div>

          <div
            className="dsm-codearts-panel"
            role="tabpanel"
            id="dsm-codearts-panel-diag"
            aria-labelledby="dsm-codearts-tab-diag"
            hidden={panel !== 'diag'}
          >
            <DiagPanel snapshot={snapshot} />
          </div>
        </>
      ) : (
        <p className="dsm-codearts-sub">正在加载 CodeArts 状态…</p>
      )}
    </div>
  );

  const pageHead = (
    <div className={props.surface === 'settings' ? 'dsm-codearts-page-head dsm-codearts-settings-head' : 'dsm-codearts-page-head'}>
      {props.surface === 'main' && props.backToConversation !== undefined ? (
        <button type="button" className="dsm-codearts-page-back" onClick={props.backToConversation}>
          <svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true">
            <path d="M10 3.5 5.5 8l4.5 4.5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          <span>返回会话</span>
        </button>
      ) : null}
      <PluginIcon className="dsm-codearts-page-icon" mono={iconMono} />
      <span className="dsm-codearts-page-title">接入使用 CodeArts 积分与模型（dsh-connect-codearts）</span>
      <span className="dsm-codearts-page-desc">
        在 DSH 中使用华为云 CodeArts 模型：支持本机客户端凭据一键导入与 AK/SK 手动配置、多账号切换与宿主续期委托、三源模型目录同步与逐模型测试/推理强度/上下文预算、每日福利领取与 7 天到期积分倒计时，以及输入框胶囊积分读数。
      </span>
    </div>
  );

  const toastNode = toast && typeof document !== 'undefined'
    ? createPortal(
        <div className="dsm-codearts-toast-host" aria-live="polite">
          <div
            key={toast.id}
            className={`dsm-codearts-toast ${toast.kind === 'error' ? 'dsm-codearts-toast-error' : 'dsm-codearts-toast-ok'}`}
            role={toast.kind === 'error' ? 'alert' : 'status'}
          >
            <span className="dsm-codearts-toast-icon" aria-hidden="true">
              {toast.kind === 'error' ? '!' : '✓'}
            </span>
            <span className="dsm-codearts-toast-text">{toast.text}</span>
            <button
              type="button"
              className="dsm-codearts-toast-close"
              aria-label="关闭提示"
              onClick={dismissToast}
            >
              ×
            </button>
          </div>
        </div>,
        document.body,
      )
    : null;

  return (
    <div className={props.surface === 'settings' ? 'dsm-codearts-page dsm-codearts-settings' : 'dsm-codearts-page'}>
      {pageHead}
      <div className="dsm-codearts-page-body">{innerBody}</div>
      {toastNode}
    </div>
  );
}
