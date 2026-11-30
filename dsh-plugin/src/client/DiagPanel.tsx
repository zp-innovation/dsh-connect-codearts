import React from 'react';
import type { CodeArtsSnapshot } from '../types.js';

export function DiagPanel(props: { snapshot: CodeArtsSnapshot }) {
  const { snapshot } = props;
  const active = snapshot.accounts.find(a => a.current) ?? snapshot.accounts[0];
  const hostCaps = snapshot.hostCapabilities;

  return (
    <div className="dsm-codearts-panel-stack">
      <div className="dsm-codearts-diag-grid">
        <div className="dsm-codearts-diag-row">
          <span className="dsm-codearts-diag-label">插件标识 / 版本</span>
          <span className="dsm-codearts-diag-mono">{snapshot.plugin} · v{snapshot.version}</span>
        </div>
        <div className="dsm-codearts-diag-row">
          <span className="dsm-codearts-diag-label">供应商 ID / 区域网关</span>
          <span className="dsm-codearts-diag-mono">{snapshot.providerId} · {snapshot.origin}</span>
        </div>
        <div className="dsm-codearts-diag-row">
          <span className="dsm-codearts-diag-label">福利网关</span>
          <span className="dsm-codearts-diag-mono">{snapshot.apiBase}</span>
        </div>
        <div className="dsm-codearts-diag-row">
          <span className="dsm-codearts-diag-label">当前账号</span>
          <span>
            {active
              ? active.label + ' (AK ···' + active.accessKeyTail + ')' + (active.expired ? ' · STS 已过期' : '')
              : '未配置'}
          </span>
        </div>
        <div className="dsm-codearts-diag-row">
          <span className="dsm-codearts-diag-label">续期能力就绪度</span>
          <span>
            {active
              ? (active.canRefresh && hostCaps.credentialRefreshConfigured
                ? 'PKCE/Refresh 就绪 + 宿主能力已配置'
                : '需宿主配置 credentialRefreshCapability 且凭据含 PKCE 上下文')
              : '未登录'}
          </span>
        </div>
        <div className="dsm-codearts-diag-row">
          <span className="dsm-codearts-diag-label">宿主会话能力</span>
          <span>
            sessionOpen: {hostCaps.sessionOpenConfigured ? '已配置' : '未配置'} · sessionClose: {hostCaps.sessionCloseConfigured ? '已配置' : '未配置'}
          </span>
        </div>
        <div className="dsm-codearts-diag-row">
          <span className="dsm-codearts-diag-label">目录同步与告警</span>
          <span>
            {snapshot.models.length} 个模型
            {snapshot.catalogRefreshedAtMs ? ' (' + new Date(snapshot.catalogRefreshedAtMs).toLocaleTimeString() + ')' : ''}
            {snapshot.catalogWarnings.length > 0 ? ' · ' + snapshot.catalogWarnings[0] : ''}
          </span>
        </div>
        <div className="dsm-codearts-diag-row">
          <span className="dsm-codearts-diag-label">已启用模型</span>
          <span>{snapshot.visibleModelIds.length} / {snapshot.models.length}</span>
        </div>
        <div className="dsm-codearts-diag-row">
          <span className="dsm-codearts-diag-label">最近失败记录</span>
          <span className="dsm-codearts-diag-mono">
            {snapshot.recentFailures.length > 0 ? snapshot.recentFailures.join(' | ') : '无异常'}
          </span>
        </div>
      </div>

      <section className="dsm-codearts-section">
        <h4 className="dsm-codearts-section-title">运行日志（已脱敏）</h4>
        <div className="dsm-codearts-log-list">
          {snapshot.logs.length > 0
            ? snapshot.logs.map((line, i) => <div key={i}>{line}</div>)
            : <div>暂无日志</div>}
        </div>
      </section>
    </div>
  );
}
