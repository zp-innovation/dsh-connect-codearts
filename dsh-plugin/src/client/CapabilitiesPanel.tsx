import React, { useEffect, useState } from 'react';
import type { CodeArtsSnapshot } from '../types.js';

export function CapabilitiesPanel(props: {
  snapshot: CodeArtsSnapshot;
  apiFetch: <T = any>(path: string, init?: RequestInit) => Promise<T>;
  onUpdate: (snap: CodeArtsSnapshot) => void;
  onSidebarPanelChanged?: (enabled: boolean) => void;
}) {
  const { snapshot, apiFetch, onUpdate, onSidebarPanelChanged } = props;
  const caps = snapshot.capabilities;

  const [showComposerCredits, setShowComposerCredits] = useState(caps.showComposerCredits);
  const [composerDockPosition, setComposerDockPosition] = useState<'composer' | 'dock'>(caps.composerDockPosition);
  const [iconStyle, setIconStyle] = useState<'color' | 'mono'>(caps.iconStyle);
  const [pollIntervalSec, setPollIntervalSec] = useState(caps.pollIntervalSec);
  const [sidebarEnabled, setSidebarEnabled] = useState(caps.sidebarPanelEnabled);
  const [stripHarnessIdentity, setStripHarnessIdentity] = useState(caps.stripHarnessIdentity);
  const [poolFailoverEnabled, setPoolFailoverEnabled] = useState(caps.poolFailoverEnabled);
  const [poolRotationStrategy, setPoolRotationStrategy] = useState<'priority' | 'round-robin'>(caps.poolRotationStrategy ?? 'priority');
  const [poolPrioritizeExpiring, setPoolPrioritizeExpiring] = useState(Boolean(caps.poolPrioritizeExpiring));
  const [autoClaim, setAutoClaim] = useState(caps.autoClaim);
  const [keepAliveDaemon, setKeepAliveDaemon] = useState(caps.keepAliveDaemon);
  const [baseUrl, setBaseUrl] = useState(caps.baseUrl);
  const [apiBase, setApiBase] = useState(caps.apiBase);
  const [sessionOpenCapability, setSessionOpenCapability] = useState(caps.sessionOpenCapability);
  const [sessionCloseCapability, setSessionCloseCapability] = useState(caps.sessionCloseCapability);
  const [credentialRefreshCapability, setCredentialRefreshCapability] = useState(caps.credentialRefreshCapability);

  const [busy, setBusy] = useState(false);
  const [sidebarBusy, setSidebarBusy] = useState(false);
  const [err, setErr] = useState<string | undefined>();
  const [notice, setNotice] = useState<string | undefined>();

  useEffect(() => {
    setShowComposerCredits(caps.showComposerCredits);
    setComposerDockPosition(caps.composerDockPosition);
    setIconStyle(caps.iconStyle);
    setPollIntervalSec(caps.pollIntervalSec);
    setSidebarEnabled(caps.sidebarPanelEnabled);
    setStripHarnessIdentity(caps.stripHarnessIdentity);
    setPoolFailoverEnabled(caps.poolFailoverEnabled);
    setPoolRotationStrategy(caps.poolRotationStrategy ?? 'priority');
    setPoolPrioritizeExpiring(Boolean(caps.poolPrioritizeExpiring));
    setAutoClaim(caps.autoClaim);
    setKeepAliveDaemon(caps.keepAliveDaemon);
    setBaseUrl(caps.baseUrl);
    setApiBase(caps.apiBase);
    setSessionOpenCapability(caps.sessionOpenCapability);
    setSessionCloseCapability(caps.sessionCloseCapability);
    setCredentialRefreshCapability(caps.credentialRefreshCapability);
  }, [JSON.stringify(caps)]);

  const toggleSidebar = async (enabled: boolean) => {
    const prev = sidebarEnabled;
    setSidebarBusy(true);
    setErr(undefined);
    setNotice(undefined);
    setSidebarEnabled(enabled);
    try {
      const snap = await apiFetch<CodeArtsSnapshot>('/capabilities/save', {
        method: 'POST',
        body: JSON.stringify({ sidebarPanelEnabled: enabled }),
      });
      onUpdate(snap);
      onSidebarPanelChanged?.(snap.capabilities.sidebarPanelEnabled);
      setNotice(snap.capabilities.sidebarPanelEnabled ? '已启用左侧边栏独立入口' : '已关闭左侧边栏独立入口');
    } catch (e) {
      setSidebarEnabled(prev);
      setErr(e instanceof Error ? e.message : String(e));
    } finally {
      setSidebarBusy(false);
    }
  };

  const saveAll = async () => {
    setBusy(true);
    setErr(undefined);
    setNotice(undefined);
    try {
      const snap = await apiFetch<CodeArtsSnapshot>('/capabilities/save', {
        method: 'POST',
        body: JSON.stringify({
          showComposerCredits,
          composerDockPosition,
          iconStyle,
          pollIntervalSec: Number(pollIntervalSec) || 300,
          stripHarnessIdentity,
          poolFailoverEnabled,
          poolRotationStrategy,
          poolPrioritizeExpiring,
          autoClaim,
          keepAliveDaemon,
          baseUrl,
          apiBase,
          sessionOpenCapability,
          sessionCloseCapability,
          credentialRefreshCapability,
        }),
      });
      onUpdate(snap);
      setNotice('界面与能力配置已保存');
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="dsm-codearts-panel-stack">
      {err ? <p className="dsm-codearts-error" role="alert">{err}</p> : null}
      {notice ? <p className="dsm-codearts-ok-banner">{notice}</p> : null}

      <div className="dsm-codearts-pref-group">
        <h4 className="dsm-codearts-section-title">界面显示与积分胶囊</h4>
        <div className="dsm-codearts-prefs">
          <label className="dsm-codearts-pref">
            <input
              type="checkbox"
              checked={showComposerCredits}
              onChange={e => setShowComposerCredits(e.target.checked)}
            />
            <span className="dsm-codearts-pref-copy">
              <span className="dsm-codearts-pref-label">在对话框显示 CodeArts 剩余积分读数</span>
              <span className="dsm-codearts-pref-hint">选择 CodeArts 模型时在对话输入框附近显示积分胶囊，点击可切号与刷新。</span>
            </span>
          </label>

          <div className="dsm-codearts-row">
            <span className="dsm-codearts-sub">积分显示位置：</span>
            <select
              className="dsm-codearts-select"
              value={composerDockPosition}
              onChange={e => setComposerDockPosition(e.target.value === 'dock' ? 'dock' : 'composer')}
            >
              <option value="composer">输入框右侧工具栏</option>
              <option value="dock">输入框底部状态栏</option>
            </select>

            <span className="dsm-codearts-sub">图标风格：</span>
            <select
              className="dsm-codearts-select"
              value={iconStyle}
              onChange={e => setIconStyle(e.target.value === 'mono' ? 'mono' : 'color')}
            >
              <option value="color">彩色品牌图标</option>
              <option value="mono">单色极简图标</option>
            </select>

          </div>
          <div className="dsm-codearts-row">
            <span className="dsm-codearts-sub">积分轮询间隔：</span>
            <select
              className="dsm-codearts-select"
              value={String(pollIntervalSec)}
              onChange={e => setPollIntervalSec(Number(e.target.value) || 300)}
            >
              <option value="60">1 分钟</option>
              <option value="300">5 分钟</option>
              <option value="600">10 分钟</option>
              <option value="1800">30 分钟</option>
            </select>
          </div>
        </div>
      </div>

      <div className="dsm-codearts-pref-group">
        <h4 className="dsm-codearts-section-title">独立全屏页面</h4>
        <label className="dsm-codearts-pref">
          <input
            type="checkbox"
            checked={sidebarEnabled}
            disabled={sidebarBusy}
            onChange={e => { void toggleSidebar(e.target.checked); }}
          />
          <span className="dsm-codearts-pref-copy">
            <span className="dsm-codearts-pref-label">在左侧边栏显示 CodeArts 独立入口</span>
            <span className="dsm-codearts-pref-hint">开启后可在主界面侧边栏直接打开完整管理页面，无需反复进入设置弹窗。</span>
          </span>
        </label>
      </div>

      <div className="dsm-codearts-pref-group">
        <h4 className="dsm-codearts-section-title">上游网关、账号池与宿主能力</h4>
        <div className="dsm-codearts-prefs">
          <label className="dsm-codearts-pref">
            <input
              type="checkbox"
              checked={stripHarnessIdentity}
              onChange={e => setStripHarnessIdentity(e.target.checked)}
            />
            <span className="dsm-codearts-pref-copy">
              <span className="dsm-codearts-pref-label">剥离外部 Agent 身份头（stripHarnessIdentity）</span>
              <span className="dsm-codearts-pref-hint">仅向 CodeArts 发送插件约定的 plugin-name / user-agent，避免泄露其它客户端特征。</span>
            </span>
          </label>
          <label className="dsm-codearts-pref">
            <input
              type="checkbox"
              checked={poolFailoverEnabled}
              onChange={e => setPoolFailoverEnabled(e.target.checked)}
            />
            <span className="dsm-codearts-pref-copy">
              <span className="dsm-codearts-pref-label">启用多账号故障转移池（不跨账号复用会话 ID）</span>
              <span className="dsm-codearts-pref-hint">按健康 / 冷却 / 积分状态自动切号，支持 429 并发槽退避与模型级避让；每个账号独立使用 User-Session-Id，绝不跨账号共享槽位。</span>
            </span>
          </label>

          <div className="dsm-codearts-row">
            <span className="dsm-codearts-sub">账号池调度策略：</span>
            <select
              className="dsm-codearts-select"
              value={poolRotationStrategy}
              onChange={e => setPoolRotationStrategy(e.target.value === 'round-robin' ? 'round-robin' : 'priority')}
            >
              <option value="priority">按优先级顺序（主号异常才切换）</option>
              <option value="round-robin">健康账号轮换（Round-Robin）</option>
            </select>
          </div>

          <label className="dsm-codearts-pref">
            <input
              type="checkbox"
              checked={poolPrioritizeExpiring}
              onChange={e => setPoolPrioritizeExpiring(e.target.checked)}
            />
            <span className="dsm-codearts-pref-copy">
              <span className="dsm-codearts-pref-label">优先消耗最先到期积分的账号（poolPrioritizeExpiring）</span>
              <span className="dsm-codearts-pref-hint">启用后按各账号最早积分到期时间升序调度，避免即将到期的 7 日或周期积分过期浪费。</span>
            </span>
          </label>

          <label className="dsm-codearts-pref">
            <input
              type="checkbox"
              checked={autoClaim}
              onChange={e => setAutoClaim(e.target.checked)}
            />
            <span className="dsm-codearts-pref-copy">
              <span className="dsm-codearts-pref-label">自动领取每日福利（autoClaim）</span>
              <span className="dsm-codearts-pref-hint">保活巡检时自动领取首个可领福利：每天最多 6 次、最小间隔 10 分钟，幂等键先落盘再回读确认，不冒充成功。</span>
            </span>
          </label>

          <label className="dsm-codearts-pref">
            <input
              type="checkbox"
              checked={keepAliveDaemon}
              onChange={e => setKeepAliveDaemon(e.target.checked)}
            />
            <span className="dsm-codearts-pref-copy">
              <span className="dsm-codearts-pref-label">独立续期守护进程（keepAliveDaemon）</span>
              <span className="dsm-codearts-pref-hint">宿主退出后仍由后台进程每 20 分钟巡检并续期凭据（避免 STS 过期后对话中断）。关闭则仅在宿主运行时每 15 分钟巡检。</span>
            </span>
          </label>
        </div>

        <div className="dsm-codearts-field-grid">
          <label className="dsm-codearts-field">
            <span className="dsm-codearts-field-label">区域网关 Base URL</span>
            <input className="dsm-codearts-input" value={baseUrl} onChange={e => setBaseUrl(e.target.value)} />
          </label>
          <label className="dsm-codearts-field">
            <span className="dsm-codearts-field-label">福利网关 API Base</span>
            <input className="dsm-codearts-input" value={apiBase} onChange={e => setApiBase(e.target.value)} />
          </label>
          <label className="dsm-codearts-field">
            <span className="dsm-codearts-field-label">宿主 Session Open 能力名</span>
            <input className="dsm-codearts-input" placeholder="例如 codearts.session.open" value={sessionOpenCapability} onChange={e => setSessionOpenCapability(e.target.value)} />
          </label>
          <label className="dsm-codearts-field">
            <span className="dsm-codearts-field-label">宿主 Session Close 能力名</span>
            <input className="dsm-codearts-input" placeholder="例如 codearts.session.close" value={sessionCloseCapability} onChange={e => setSessionCloseCapability(e.target.value)} />
          </label>
          <label className="dsm-codearts-field">
            <span className="dsm-codearts-field-label">宿主 Credential Refresh 能力名</span>
            <input className="dsm-codearts-input" placeholder="例如 credential.codearts.refresh" value={credentialRefreshCapability} onChange={e => setCredentialRefreshCapability(e.target.value)} />
          </label>
        </div>

        <div className="dsm-codearts-save-bar">
          <button
            type="button"
            className="dsm-codearts-btn dsm-codearts-btn-primary"
            disabled={busy}
            onClick={() => { void saveAll(); }}
          >
            {busy ? '保存中…' : '保存界面与能力配置'}
          </button>
        </div>
      </div>

      <div className="dsm-codearts-pref-group">
        <h4 className="dsm-codearts-section-title">上游协议保护（已内置启用）</h4>
        <ul className="dsm-codearts-sub">
          <li>双主机签名分离：snap-access 区域 API 不签 Host；opengw 福利接口签 Host 且 domainless。</li>
          <li>会话隔离：User-Session-Id 严格来自宿主 sessionOpen，缺失时不伪造、不跨账号复用。</li>
          <li>模型纪律：id 大小写敏感查找并透传上游真名；福利源自动附带 maas_type=benefit；空目录不硬编码兜底。</li>
          <li>积分与福利：expireAt 保持 now..now+7d 绝对毫秒；总计与分项容差去重；福利幂等键先落盘再回读确认。</li>
        </ul>
      </div>
    </div>
  );
}
