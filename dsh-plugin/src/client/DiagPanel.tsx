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
          <span className="dsm-codearts-diag-label">多账号故障转移池</span>
          <span className="dsm-codearts-diag-mono">
            {snapshot.pool
              ? (snapshot.pool.enabled ? '已启用' : '未启用')
                + ' · 策略 ' + (snapshot.pool.strategy === 'round-robin' ? 'Round-Robin 轮换' : '优先级顺序') + (snapshot.pool.prioritizeExpiring ? '（到期优先）' : '')
                + ' · 健康 ' + snapshot.pool.healthyCount + '/' + snapshot.pool.totalMembers
                + ' · 冷却 ' + snapshot.pool.coolingCount
                + ' · 耗尽 ' + snapshot.pool.outOfCreditCount
                + ' · 排除 ' + snapshot.pool.rejectedCount
                + ' · 切换 ' + snapshot.pool.failoverCount + ' 次 / 轮换 ' + snapshot.pool.rotationCount + ' 次'
                + (snapshot.pool.lastSweepAtMs ? ' · 巡检 ' + new Date(snapshot.pool.lastSweepAtMs).toLocaleTimeString() : '')
              : '未知'}
          </span>
        </div>
        <div className="dsm-codearts-diag-row">
          <span className="dsm-codearts-diag-label">续期守护进程</span>
          <span>
            {snapshot.keeper
              ? (snapshot.keeper.enabled
                ? (snapshot.keeper.alive
                  ? '运行中 (pid ' + (snapshot.keeper.pid ?? '?') + ')' + (snapshot.keeper.lastBeatAt ? ' · 心跳 ' + new Date(snapshot.keeper.lastBeatAt).toLocaleTimeString() : '')
                  : '已启用但未运行' + (snapshot.keeper.error ? ' · ' + snapshot.keeper.error : ''))
                : '未启用（宿主内 15 分钟巡检兜底）')
              : '未知'}
          </span>
        </div>
        <div className="dsm-codearts-diag-row">
          <span className="dsm-codearts-diag-label">最近一次续期（当前账号）</span>
          <span className="dsm-codearts-diag-mono">
            {active
              ? (active.lastRefreshAt
                ? new Date(active.lastRefreshAt).toLocaleString() + (active.lastRefreshError ? ' · 上次错误：' + active.lastRefreshError : ' · 成功')
                : (active.lastRefreshError ? '从未成功 · ' + active.lastRefreshError : '暂无记录'))
              : '未登录'}
            {active?.refreshCooldownUntil && active.refreshCooldownUntil > Date.now()
              ? ' · 冷却至 ' + new Date(active.refreshCooldownUntil).toLocaleTimeString()
              : ''}
            {typeof active?.usedStreak === 'number' && active.usedStreak > 0 ? ' · token-used 连击 ' + active.usedStreak : ''}
          </span>
        </div>
        {snapshot.usageLedger ? (
          <>
            <div className="dsm-codearts-diag-row">
              <span className="dsm-codearts-diag-label">今日调用（30 天台账）</span>
              <span className="dsm-codearts-diag-mono">
                {snapshot.usageLedger.today.requests} 次 · tokens {snapshot.usageLedger.today.totalTokens.toLocaleString()}
                （缓存 {snapshot.usageLedger.today.cachedTokens.toLocaleString()} · 推理 {snapshot.usageLedger.today.reasoningTokens.toLocaleString()}）
                · 命中率 {Math.round((snapshot.usageLedger.today.cacheHitRate || 0) * 100)}%
              </span>
            </div>
            <div className="dsm-codearts-diag-row">
              <span className="dsm-codearts-diag-label">30 天累计</span>
              <span className="dsm-codearts-diag-mono">
                {snapshot.usageLedger.total30d.requests} 次（失败 {snapshot.usageLedger.total30d.errors}）· tokens {snapshot.usageLedger.total30d.totalTokens.toLocaleString()}
                {snapshot.usageLedger.byModel.length > 0
                  ? ' · 最常用：' + snapshot.usageLedger.byModel[0].model + ' (' + snapshot.usageLedger.byModel[0].requests + ')'
                  : ''}
              </span>
            </div>
          </>
        ) : null}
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
