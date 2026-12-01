import React, { useEffect, useState } from 'react';
import type { CodeArtsSnapshot } from '../types.js';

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

export function AccountPanel(props: {
  snapshot: CodeArtsSnapshot;
  apiFetch: <T = any>(path: string, init?: RequestInit) => Promise<T>;
  onUpdate: (snap: CodeArtsSnapshot) => void;
}) {
  const { snapshot, apiFetch, onUpdate } = props;
  const [busy, setBusy] = useState<string | undefined>();
  const [err, setErr] = useState<string | undefined>();
  const [notice, setNotice] = useState<string | undefined>();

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
  const credits = snapshot.credits;
  const campaigns = snapshot.welfare?.campaigns ?? [];
  const summary = snapshot.creditsSummary;
  const keeper = snapshot.keeper;

  useEffect(() => {
    if (!keeper?.alive && keeper?.enabled && !keeper?.error) {
      apiFetch<CodeArtsSnapshot>('/keeper/toggle', {
        method: 'POST',
        body: JSON.stringify({ enabled: true }),
      }).then(snap => onUpdate(snap)).catch(() => {});
    }
  }, [keeper?.enabled, keeper?.alive]);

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

  const summaryCard = summary && summary.accountCount > 0 ? (
    <div className="dsm-codearts-pool-card">
      <div className="dsm-codearts-pool-card-head">
        <span className="dsm-codearts-pool-card-name">全部账号合计（{summary.loadedCount}/{summary.accountCount} 已加载）</span>
        <span className="dsm-codearts-pool-card-val">{summary.totalAvailable.toLocaleString()}</span>
      </div>
      <div className="dsm-codearts-row" style={{ gap: 6 }}>
        {summary.totalQuota > 0 ? (
          <span className="dsm-codearts-badge dsm-codearts-badge-gray">
            额度 {summary.totalUsed.toLocaleString()} / {summary.totalQuota.toLocaleString()}
          </span>
        ) : null}
        {summary.totalExpiring7d > 0 ? (
          <span className="dsm-codearts-badge dsm-codearts-badge-amber">
            7 天内到期 {summary.totalExpiring7d.toLocaleString()}
          </span>
        ) : null}
        {summary.nearestExpireAt ? (
          <span className="dsm-codearts-badge dsm-codearts-badge-gray">
            最近到期 {formatExpire(summary.nearestExpireAt)}
          </span>
        ) : null}
      </div>
    </div>
  ) : null;

  const keeperRow = keeper ? (
    <div className="dsm-codearts-row">
      <span className="dsm-codearts-sub">续期守护：</span>
      {keeper.enabled ? (
        keeper.alive ? (
          <span className="dsm-codearts-badge dsm-codearts-badge-green">
            运行中{keeper.pid ? ' (pid ' + keeper.pid + ')' : ''}{keeper.lastBeatAt ? ' · 心跳 ' + formatExpire(keeper.lastBeatAt) : ''}
          </span>
        ) : (
          <span className="dsm-codearts-badge dsm-codearts-badge-amber">已启用，进程未在运行</span>
        )
      ) : (
        <span className="dsm-codearts-badge dsm-codearts-badge-gray">未启用（仅宿主运行时巡检）</span>
      )}
      {keeper.error ? <span className="dsm-codearts-badge dsm-codearts-badge-red">{keeper.error}</span> : null}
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
    </div>
  ) : null;

  return (
    <div className="dsm-codearts-panel-stack">
      {err ? <p className="dsm-codearts-error" role="alert">{err}</p> : null}
      {notice ? <p className="dsm-codearts-ok-banner">{notice}</p> : null}

      <section className="dsm-codearts-section">
        <div className="dsm-codearts-section-head">
          <h4 className="dsm-codearts-section-title">剩余积分</h4>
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

        {summaryCard}
        {keeperRow}

        {credits ? (
          <>
            <div className="dsm-codearts-credits-hero">
              <span className="dsm-codearts-credits-num">{credits.available.toLocaleString()}</span>
              <span className="dsm-codearts-sub">{credits.availableView || '积分'}</span>
              {credits.expiring7dAmount ? (
                <span className="dsm-codearts-badge dsm-codearts-badge-amber">
                  7 天内到期 {credits.expiring7dAmount.toLocaleString()}
                </span>
              ) : null}
              {credits.nearestExpireAt ? (
                <span className="dsm-codearts-badge dsm-codearts-badge-gray">
                  最近到期 {formatExpire(credits.nearestExpireAt)}
                </span>
              ) : null}
              {credits.planName ? (
                <span className="dsm-codearts-badge dsm-codearts-badge-blue">
                  套餐 {credits.planName}
                </span>
              ) : null}
              {credits.planStatus && credits.planStatus !== 'active' && credits.planStatus !== 'unknown' ? (
                <span className={'dsm-codearts-badge ' + (credits.planStatus === 'frozen' ? 'dsm-codearts-badge-amber' : 'dsm-codearts-badge-red')}>
                  {credits.planStatus === 'frozen' ? '套餐已冻结' : '套餐已失效'}
                </span>
              ) : null}
            </div>

            {Number.isFinite(credits.usagePercent) && credits.usagePercent != null ? (
              <div className="dsm-codearts-pool-card">
                <div className="dsm-codearts-pool-card-head">
                  <span className="dsm-codearts-pool-card-name">套餐用量</span>
                  <span className="dsm-codearts-pool-card-val">
                    {(credits.usedCredit ?? 0).toLocaleString()} / {(credits.totalCredit ?? 0).toLocaleString()}（{Math.round(credits.usagePercent)}%）
                  </span>
                </div>
                <div style={{ height: 6, borderRadius: 3, background: 'rgba(128,128,128,0.25)', overflow: 'hidden' }}>
                  <div style={{
                    height: '100%',
                    width: Math.max(0, Math.min(100, credits.usagePercent)) + '%',
                    background: credits.usagePercent >= 90 ? '#e5484d' : credits.usagePercent >= 70 ? '#f5a623' : '#30a46c',
                  }} />
                </div>
                {credits.resetDate ? (
                  <span className="dsm-codearts-pool-card-sub">重置日：{credits.resetDate}</span>
                ) : null}
              </div>
            ) : null}

            {credits.credits.length > 0 ? (
              <div className="dsm-codearts-pool-cards">
                {credits.credits.map((row, idx) => (
                  <div key={row.name + '-' + idx} className="dsm-codearts-pool-card">
                    <div className="dsm-codearts-pool-card-head">
                      <span className="dsm-codearts-pool-card-name">{row.name}</span>
                      <span className="dsm-codearts-pool-card-val">
                        {row.remain.toLocaleString()} {row.total > row.remain ? '/ ' + row.total.toLocaleString() : row.unit}
                      </span>
                    </div>
                    {row.total > 0 && Number.isFinite(row.percent) ? (
                      <div style={{ height: 4, borderRadius: 2, background: 'rgba(128,128,128,0.25)', overflow: 'hidden', marginTop: 4 }}>
                        <div style={{
                          height: '100%',
                          width: Math.max(0, Math.min(100, row.percent ?? 0)) + '%',
                          background: (row.percent ?? 0) >= 90 ? '#e5484d' : (row.percent ?? 0) >= 70 ? '#f5a623' : '#30a46c',
                        }} />
                      </div>
                    ) : null}
                    <span className="dsm-codearts-pool-card-sub">
                      到期时刻：{formatExpire(row.expireAt)}
                      {row.used > 0 ? ' · 已用 ' + row.used.toLocaleString() : ''}
                    </span>
                  </div>
                ))}
              </div>
            ) : null}

            {credits.wallets.length > 0 ? (
              <div className="dsm-codearts-row">
                {credits.wallets.map((w, i) => (
                  <span key={w.name + '-' + i} className="dsm-codearts-badge dsm-codearts-badge-gray">
                    {w.label}：{w.remain.toLocaleString()}{w.total ? ' / ' + w.total.toLocaleString() : ''} {w.unit || ''}
                  </span>
                ))}
              </div>
            ) : null}
          </>
        ) : (
          <p className="dsm-codearts-sub">
            {snapshot.creditsError || '暂无积分读数，请先在下方导入或添加 CodeArts 账号'}
          </p>
        )}

        {snapshot.accounts.length > 0 ? (
          <div className="dsm-codearts-row">
            <span className="dsm-codearts-sub">当前账号：</span>
            <select
              className="dsm-codearts-select"
              value={snapshot.activeAccountId || ''}
              disabled={!!busy}
              onChange={e => runAction('select', async () => {
                const res = await apiFetch<{ snapshot: CodeArtsSnapshot }>('/accounts/select', {
                  method: 'POST',
                  body: JSON.stringify({ id: e.target.value }),
                });
                onUpdate(res.snapshot);
                return '已切换当前账号';
              })}
            >
              {snapshot.accounts.map(acc => (
                <option key={acc.id} value={acc.id}>
                  {acc.label} (AK ···{acc.accessKeyTail}) {acc.expired ? '[已过期]' : ''}
                </option>
              ))}
            </select>
            <button
              type="button"
              className="dsm-codearts-btn dsm-codearts-btn-outline dsm-codearts-btn-sm"
              disabled={!!busy || !activeAccount}
              onClick={() => runAction('credRefresh', async () => {
                const res = await apiFetch<{ snapshot: CodeArtsSnapshot }>('/credential/refresh', {
                  method: 'POST',
                  body: JSON.stringify({}),
                });
                onUpdate(res.snapshot);
                return '已向宿主请求续期凭据';
              })}
            >
              {busy === 'credRefresh' ? '续期中…' : '续期令牌'}
            </button>
            <button
              type="button"
              className="dsm-codearts-btn dsm-codearts-btn-danger dsm-codearts-btn-sm"
              disabled={!!busy || !activeAccount}
              onClick={() => runAction('remove', async () => {
                const res = await apiFetch<{ snapshot: CodeArtsSnapshot }>('/accounts/remove', {
                  method: 'POST',
                  body: JSON.stringify({ id: activeAccount?.id }),
                });
                onUpdate(res.snapshot);
                return '已移除账号';
              })}
            >
              移除账号
            </button>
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
