import React, { useEffect, useMemo, useState } from 'react';
import { LOCALE_NS, PLUGIN_VERSION, PROVIDER, ROUTE_PREFIX, SETTINGS_SECTION_ID } from '../constants.js';
import { LOCALE_MESSAGES } from './locale.js';

export const name = 'dsh-connect-codearts';
export const inject = ['slots', 'locale'];

const STYLE_ID = 'dsh-codearts-client-css';
const CSS = [
  '.dsm-codearts-page { display: flex; flex-direction: column; gap: 16px; padding: 16px; }',
  '.dsm-codearts-card { border: 1px solid var(--dsh-border, #30363d); border-radius: 10px; padding: 14px; background: var(--dsh-panel, transparent); }',
  '.dsm-codearts-card h3 { margin: 0 0 10px; font-size: 14px; }',
  '.dsm-codearts-row { display: flex; gap: 8px; align-items: center; margin: 8px 0; }',
  '.dsm-codearts-label { width: 152px; flex: 0 0 152px; opacity: 0.8; font-size: 12px; }',
  '.dsm-codearts-input { flex: 1; min-width: 0; padding: 7px 9px; border-radius: 7px; border: 1px solid var(--dsh-border, #30363d); background: var(--dsh-input, #161b22); color: inherit; }',
  '.dsm-codearts-button { padding: 7px 12px; border: 0; border-radius: 7px; cursor: pointer; background: #2f81f7; color: #fff; }',
  '.dsm-codearts-button--secondary { background: #3d444d; }',
  '.dsm-codearts-button:disabled { opacity: 0.55; cursor: not-allowed; }',
  '.dsm-codearts-list { margin: 0; padding-left: 18px; font-size: 12px; }',
  '.dsm-codearts-hint { font-size: 12px; opacity: 0.7; line-height: 1.5; }',
  '.dsm-codearts-badge { display: inline-block; padding: 2px 7px; border-radius: 999px; background: rgba(47,129,247,0.16); color: #58a6ff; font-size: 11px; margin-right: 6px; }',
  '.dsm-codearts-error { color: #f85149; font-size: 12px; }',
].join('\n');

async function request(path, init) {
  const response = await fetch(ROUTE_PREFIX + path, init);
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data?.error?.message ?? 'HTTP ' + response.status);
  return data;
}

function ensureStyle() {
  if (typeof document === 'undefined' || document.getElementById(STYLE_ID)) return;
  const style = document.createElement('style');
  style.id = STYLE_ID;
  style.textContent = CSS;
  document.head.appendChild(style);
}

function CodeArtsSettingsCard() {
  const t = useMemo(() => key => {
    const value = globalThis.__dshCodeArtsLocale?.[key];
    return value ?? key;
  }, []);
  const [status, setStatus] = useState(null);
  const [models, setModels] = useState([]);
  const [welfare, setWelfare] = useState([]);
  const [usage, setUsage] = useState(null);
  const [credential, setCredential] = useState({ accessKeyId: '', secretAccessKey: '', securityToken: '', domainId: '', userId: '', userName: '' });
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const load = async () => {
    setError('');
    try {
      const [s, m, w, u] = await Promise.all([
        request('/status'),
        request('/models'),
        request('/welfare'),
        request('/usage').catch(() => null),
      ]);
      setStatus(s);
      setModels(Array.isArray(m) ? m : []);
      setWelfare(Array.isArray(w) ? w : []);
      setUsage(u);
    } catch (e) { setError(String(e?.message ?? e)); }
  };
  useEffect(() => { ensureStyle(); load(); }, []);

  const setField = key => event => setCredential(current => ({ ...current, [key]: event.target.value }));
  const save = async () => {
    try {
      await request('/credential', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(credential) });
      setMessage(t('accounts.saved'));
      setCredential(current => ({ ...current, secretAccessKey: '' }));
      load();
    } catch (e) { setError(String(e?.message ?? e)); }
  };
  const refresh = async () => { try { await request('/models', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' }); load(); } catch (e) { setError(String(e?.message ?? e)); } };
  const claim = async id => { try { await request('/welfare', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id }) }); setMessage(t('welfare.claimed')); load(); } catch (e) { setError(String(e?.message ?? e)); } };

  return (
    <section className="dsm-codearts-page">
      <article className="dsm-codearts-card">
        <h3>{t('status.title')}</h3>
        <div><span className="dsm-codearts-badge">{PROVIDER}</span>{status?.configured ? t('status.ready') : t('status.needsCredential')}</div>
        <div className="dsm-codearts-hint">v{PLUGIN_VERSION} · {status?.models?.length ?? 0} models</div>
        {usage?.availableView ? <div className="dsm-codearts-hint">{usage.availableView}</div> : null}
      </article>
      <article className="dsm-codearts-card">
        <h3>{t('accounts.title')}</h3>
        {['accessKeyId','secretAccessKey','securityToken','domainId','userId','userName'].map(key => (
          <div className="dsm-codearts-row" key={key}>
            <span className="dsm-codearts-label">{t('accounts.' + key)}</span>
            <input className="dsm-codearts-input" type={key === 'secretAccessKey' ? 'password' : 'text'} value={credential[key]} onChange={setField(key)} />
          </div>
        ))}
        <button className="dsm-codearts-button" onClick={save}>{t('accounts.save')}</button>
      </article>
      <article className="dsm-codearts-card">
        <h3>{t('catalog.title')}</h3>
        <button className="dsm-codearts-button dsm-codearts-button--secondary" onClick={refresh}>{t('catalog.refresh')}</button>
        <ul className="dsm-codearts-list">{models.map(model => <li key={model.id}>{model.name || model.id} <span className="dsm-codearts-hint">({model.id})</span></li>)}</ul>
      </article>
      <article className="dsm-codearts-card">
        <h3>{t('welfare.title')}</h3>
        {welfare.map(item => (
          <div className="dsm-codearts-row" key={item.id}>
            <span className="dsm-codearts-label">{item.title || item.id}</span>
            <button className="dsm-codearts-button dsm-codearts-button--secondary" disabled={!item.claimable} onClick={() => claim(item.id)}>{t('welfare.claim')}</button>
          </div>
        ))}
      </article>
      <article className="dsm-codearts-card">
        <h3>{t('diagnosis.title')}</h3>
        <div className="dsm-codearts-hint">{t('diagnosis.hint')}</div>
        {message ? <div className="dsm-codearts-hint">{message}</div> : null}
        {error ? <div className="dsm-codearts-error">{error}</div> : null}
      </article>
    </section>
  );
}

export function apply(ctx) {
  const disposers = [];
  if (typeof ctx.locale?.register === 'function') {
    ctx.effect?.(() => ctx.locale.register(LOCALE_NS, LOCALE_MESSAGES), 'dsh-connect-codearts: settings copy');
    ctx.locale.bind?.(LOCALE_NS);
  }
  const label = locale => locale?.t?.('nav.panel', LOCALE_NS) ?? locale?.t?.(LOCALE_NS + '.nav.panel') ?? 'CodeArts';
  const icon = () => React.createElement('span', { className: 'dsm-codearts-badge' }, 'C');
  if (typeof ctx.slots?.inject === 'function') {
    disposers.push(ctx.slots.inject('settings.section', () => ctx.slots.register({
      name: 'settings.section',
      id: SETTINGS_SECTION_ID,
      order: 36,
      locale: LOCALE_NS,
      label,
    }, CodeArtsSettingsCard)));
    disposers.push(ctx.slots.inject('settings.section.icon', () => ctx.slots.register({
      name: 'settings.section.icon',
      id: SETTINGS_SECTION_ID,
      order: 36,
    }, icon)));
  }
  ctx.effect?.(() => () => {
    for (const dispose of disposers) { try { dispose?.(); } catch {} }
    if (typeof document !== 'undefined') document.getElementById(STYLE_ID)?.remove();
  });
}
