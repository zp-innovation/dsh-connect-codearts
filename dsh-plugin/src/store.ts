import { randomUUID } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { homedir } from 'node:os';
import { MAX_TOKEN_LENGTH } from './constants.js';

export function safeErrorMessage(error) {
  const raw = error instanceof Error ? error.message : String(error ?? 'unknown error');
  return raw
    .replace(/\beyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\b/g, '[redacted-jwt]')
    .replace(/(\b(?:token|access_token|refresh_token|accessToken|refreshToken|secretAccessKey|authorization)\s*[:=]\s*)["']?[^\s"',}]+["']?/gi, '$1[redacted]');
}

function dshRootDir() {
  return process.env.DSH_STATE_DIR || process.env.XDG_STATE_HOME || join(homedir(), '.dsh');
}

function stateDir() {
  return join(dshRootDir(), 'dsh-connect-codearts');
}

export function credentialPath() {
  return join(stateDir(), 'credential.json');
}

export function accountsPath() {
  return join(stateDir(), 'accounts.json');
}

export function ledgerPath() {
  return join(stateDir(), 'ledger.json');
}

export function atomicWrite(file, value, mode = 0o600) {
  mkdirSync(dirname(file), { recursive: true });
  const tmp = file + '.tmp-' + process.pid + '-' + randomUUID();
  writeFileSync(tmp, JSON.stringify(value, null, 2), { encoding: 'utf8', mode });
  renameSync(tmp, file);
}

export function readJson(file, fallback) {
  try { return JSON.parse(readFileSync(file, 'utf8')); } catch { return fallback; }
}

export function tokenTail(value) {
  const raw = String(value ?? '').trim();
  return raw.length > 8 ? raw.slice(-4) : raw.slice(-6);
}

export function identityOf(credential) {
  const row = credential ?? {};
  const domain = String(row.domainId ?? row.domain_id ?? '').trim();
  const user = String(row.userId ?? row.user_id ?? '').trim();
  if (domain || user) {
    return 'codearts-' + domain + '-' + user;
  }
  return 'codearts-ak-' + tokenTail(row.accessKeyId ?? row.access_key_id);
}

export function sessionIdentityOf(credential) {
  const row = credential ?? {};
  const domain = String(row.domainId ?? row.domain_id ?? '').trim();
  const user = String(row.userId ?? row.user_id ?? '').trim();
  if (domain || user) return domain + ':' + user;
  const name = String(row.userName ?? row.user_name ?? '').trim();
  if (name) return name;
  return String(row.accessKeyId ?? row.access_key_id ?? '').trim();
}

export function displayNameOf(credential) {
  if (!credential) return '';
  const name = String(credential.userName ?? credential.label ?? '').trim();
  if (name) return name;
  const tail = tokenTail(credential.accessKeyId);
  return tail ? 'AK ···' + tail : identityOf(credential);
}

export function redactCredential(credential) {
  if (!credential) return { configured: false };
  const expiresAt = credential.expiresAt || null;
  return {
    configured: true,
    identity: identityOf(credential),
    name: displayNameOf(credential),
    source: credential.source || 'manual',
    tokenTail: tokenTail(credential.accessKeyId),
    expiresAt,
    expired: Boolean(expiresAt && expiresAt <= Date.now()),
    hasSecurityToken: Boolean(credential.securityToken),
    hasRefreshToken: Boolean(credential.refreshToken),
    hasDpop: Boolean(credential.oauthContext?.dpopKeyPair || credential.dpopPrivateKey),
    canRefresh: Boolean(credential.refreshToken && credential.oauthContext?.pkcePair?.codeVerifier),
    needsRelogin: Boolean(credential.needsRelogin),
    needsReloginReason: credential.needsReloginReason ?? null,
    updatedAt: credential.updatedAt ?? null,
  };
}

const ALIASES = {
  accessKeyId: ['access_key_id', 'accesskeyid', 'ak', 'access key id', 'access'],
  secretAccessKey: ['secret_access_key', 'secretaccesskey', 'sk', 'secret key', 'secret'],
  securityToken: ['security_token', 'securitytoken', 'sts', 'token'],
  refreshToken: ['refresh_token', 'refreshtoken'],
  expiresAt: ['expires_at', 'expiration', 'expiresat'],
  domainId: ['domain_id', 'domainid', 'domain'],
  userId: ['user_id', 'userid'],
  userName: ['user_name', 'username', 'label'],
};

function normalizedKey(key) {
  return String(key ?? '').toLowerCase().replace(/[\s_-]/g, '');
}

function findAlias(input, aliases) {
  for (const alias of aliases) {
    const normalized = normalizedKey(alias);
    if (input[alias] !== undefined && input[alias] !== '') return input[alias];
    const found = Object.keys(input).find(key => normalizedKey(key) === normalized && input[key] !== '');
    if (found) return input[found];
  }
  return undefined;
}

function parseExpiry(value) {
  if (value === undefined || value === null || value === '') return 0;
  if (typeof value === 'number' && Number.isFinite(value)) return value < 1e12 ? value * 1000 : value;
  const numeric = Number(value);
  if (Number.isFinite(numeric)) return numeric < 1e12 ? numeric * 1000 : numeric;
  const parsed = Date.parse(String(value));
  return Number.isFinite(parsed) ? parsed : 0;
}

export function normalizeCredential(input, meta = {}) {
  const row = input && typeof input === 'object' ? input : String(input ?? '');
  let source = row;
  if (typeof row === 'string') {
    const text = row.trim();
    if (text.startsWith('{')) {
      try {
        const parsed = JSON.parse(text);
        if (parsed && typeof parsed === 'object') source = parsed;
      } catch {
        // Fall through to line-by-line parser below.
      }
    }
    if (typeof source === 'string') {
      const lines = text.split(/\r?\n/).map(line => line.trim()).filter(Boolean);
      source = {};
      for (const line of lines) {
        const match = line.match(/^([^:=]+)[:=]\s*(.+)$/);
        if (match) source[match[1].trim()] = match[2].trim();
        else {
          const parts = line.split(/\s+/);
          if (!source.accessKeyId) source.accessKeyId = parts.shift();
          if (!source.secretAccessKey && parts.length) source.secretAccessKey = parts.shift();
        }
      }
    }
  }
  const rawOauth = source.oauthContext ?? source.oauth_context ?? null;
  const oauthContext = rawOauth && typeof rawOauth === 'object'
    ? rawOauth
    : (source.dpopPrivateKey || source.dpop_key_pair ? { dpopKeyPair: source.dpopPrivateKey ?? source.dpop_key_pair } : null);
  const credential = {
    id: String(source.id || '').trim() || undefined,
    accessKeyId: String(findAlias(source, ALIASES.accessKeyId) ?? '').trim(),
    secretAccessKey: String(findAlias(source, ALIASES.secretAccessKey) ?? '').trim(),
    securityToken: String(findAlias(source, ALIASES.securityToken) ?? '').trim(),
    refreshToken: String(findAlias(source, ALIASES.refreshToken) ?? '').trim(),
    expiresAt: parseExpiry(findAlias(source, ALIASES.expiresAt)),
    domainId: String(findAlias(source, ALIASES.domainId) ?? '').trim(),
    userId: String(findAlias(source, ALIASES.userId) ?? '').trim(),
    userName: String(findAlias(source, ALIASES.userName) ?? '').trim(),
    loginType: String(source.loginType ?? source.login_type ?? ''),
    clientId: String(source.clientId ?? source.client_id ?? '').trim(),
    oauthContext,
    source: meta.source || source.source || 'manual',
    needsRelogin: false,
    needsReloginReason: null,
    createdAt: Number(source.createdAt) || Date.now(),
    updatedAt: Date.now(),
  };
  credential.id = credential.id || identityOf(credential);
  for (const key of ['accessKeyId', 'secretAccessKey', 'securityToken']) {
    if (credential[key].length > MAX_TOKEN_LENGTH) throw new Error('CodeArts 凭据字段超过 ' + MAX_TOKEN_LENGTH + ' 字符');
  }
  if (!credential.accessKeyId || !credential.secretAccessKey) {
    throw new Error('Access Key ID and Secret Access Key are required');
  }
  return credential;
}

function desktopAuthCandidatePaths() {
  const list = [join(dshRootDir(), '.codearts-auth.json')];
  const homeAuth = join(homedir(), '.dsh', '.codearts-auth.json');
  if (!list.includes(homeAuth)) list.push(homeAuth);
  return list;
}

export class CodeArtsCredentialStore {
  constructor() {
    this.accounts = [];
    this.activeId = '';
    this.current = null;
    this.reloadFromDisk();
  }

  reloadFromDisk() {
    const legacy = readJson(credentialPath(), null);
    const vault = readJson(accountsPath(), null);
    if (vault && Array.isArray(vault.accounts)) {
      this.accounts = vault.accounts.filter(item => item && item.accessKeyId && item.secretAccessKey);
      this.activeId = typeof vault.activeId === 'string' ? vault.activeId : '';
    } else if (legacy && legacy.accessKeyId && legacy.secretAccessKey) {
      const normalized = { ...legacy, id: legacy.id || identityOf(legacy), source: legacy.source || 'manual' };
      this.accounts = [normalized];
      this.activeId = normalized.id;
      atomicWrite(accountsPath(), { activeId: this.activeId, accounts: this.accounts });
    } else {
      this.accounts = [];
      this.activeId = '';
    }
    this.current = this.accounts.find(a => a.id === this.activeId) || this.accounts[0] || legacy || null;
    if (this.current && !this.activeId) this.activeId = this.current.id || identityOf(this.current);
  }

  persistAll() {
    if (this.current) {
      atomicWrite(credentialPath(), this.current);
    }
    atomicWrite(accountsPath(), { activeId: this.activeId, accounts: this.accounts });
  }

  get() {
    return this.current;
  }

  getActiveId() {
    return this.activeId || (this.current ? identityOf(this.current) : '');
  }

  listAccounts() {
    const active = this.getActiveId();
    return this.accounts.map(acc => {
      const id = acc.id || identityOf(acc);
      const expiresAt = acc.expiresAt || null;
      return {
        id,
        label: displayNameOf(acc),
        source: acc.source || 'manual',
        accessKeyTail: tokenTail(acc.accessKeyId),
        domainId: acc.domainId || '',
        userId: acc.userId || '',
        userName: acc.userName || '',
        expiresAt: expiresAt || undefined,
        expired: Boolean(expiresAt && expiresAt <= Date.now()),
        canRefresh: Boolean(acc.refreshToken && acc.oauthContext?.pkcePair?.codeVerifier),
        needsRelogin: Boolean(acc.needsRelogin),
        needsReloginReason: acc.needsReloginReason ?? null,
        updatedAt: acc.updatedAt || undefined,
        current: id === active,
      };
    });
  }

  set(input, meta = {}) {
    const credential = normalizeCredential(input, meta);
    const id = credential.id || identityOf(credential);
    credential.id = id;
    const idx = this.accounts.findIndex(a => (a.id || identityOf(a)) === id);
    if (idx >= 0) {
      credential.createdAt = this.accounts[idx].createdAt || credential.createdAt;
      this.accounts[idx] = credential;
    } else {
      this.accounts.push(credential);
    }
    this.activeId = id;
    this.current = credential;
    this.persistAll();
    return redactCredential(credential);
  }

  selectAccount(id) {
    const target = this.accounts.find(a => (a.id || identityOf(a)) === id);
    if (!target) throw new Error('未找到指定的 CodeArts 账号');
    this.activeId = target.id || identityOf(target);
    this.current = target;
    this.persistAll();
    return redactCredential(target);
  }

  removeAccount(id) {
    const targetId = String(id || this.getActiveId() || '').trim();
    if (!targetId) return this.listAccounts();
    this.accounts = this.accounts.filter(a => (a.id || identityOf(a)) !== targetId);
    if (this.activeId === targetId || !this.accounts.some(a => (a.id || identityOf(a)) === this.activeId)) {
      this.current = this.accounts[0] || null;
      this.activeId = this.current ? (this.current.id || identityOf(this.current)) : '';
    } else {
      this.current = this.accounts.find(a => (a.id || identityOf(a)) === this.activeId) || null;
    }
    if (this.current) {
      atomicWrite(credentialPath(), this.current);
    } else {
      atomicWrite(credentialPath(), null);
    }
    atomicWrite(accountsPath(), { activeId: this.activeId, accounts: this.accounts });
    return this.listAccounts();
  }

  orderedAccounts(poolFailoverEnabled = false) {
    if (!this.accounts.length) return this.current ? [this.current] : [];
    const active = this.current || this.accounts[0];
    if (!poolFailoverEnabled) return active ? [active] : [];
    const activeId = active.id || identityOf(active);
    return [active, ...this.accounts.filter(a => (a.id || identityOf(a)) !== activeId)];
  }

  discoverDesktopCandidates() {
    const out = [];
    for (const file of desktopAuthCandidatePaths()) {
      if (!existsSync(file)) continue;
      const raw = readJson(file, null);
      if (!raw || typeof raw !== 'object') continue;
      if (!raw.accessKeyId || !raw.secretAccessKey) continue;
      try {
        const norm = normalizeCredential(raw, { source: 'desktop' });
        const id = norm.id || identityOf(norm);
        const alreadyAdded = this.accounts.some(a => (a.id || identityOf(a)) === id || a.accessKeyId === norm.accessKeyId);
        out.push({
          key: file,
          source: '~/.dsh/.codearts-auth.json',
          label: displayNameOf(norm),
          accessKeyTail: tokenTail(norm.accessKeyId),
          expiresAt: norm.expiresAt || undefined,
          expired: Boolean(norm.expiresAt && norm.expiresAt <= Date.now()),
          canRefresh: Boolean(norm.refreshToken && norm.oauthContext?.pkcePair?.codeVerifier),
          hasDpop: Boolean(norm.oauthContext?.dpopKeyPair),
          alreadyAdded,
        });
      } catch {
        // Ignore malformed local candidate file.
      }
    }
    return out;
  }

  importDesktopAuth(candidateKey) {
    const paths = candidateKey ? [candidateKey] : desktopAuthCandidatePaths();
    for (const file of paths) {
      if (!existsSync(file)) continue;
      const raw = readJson(file, null);
      if (!raw || typeof raw !== 'object') continue;
      if (!raw.accessKeyId || !raw.secretAccessKey) continue;
      return this.set(raw, { source: 'desktop' });
    }
    throw new Error('本机未检测到可用的 ~/.dsh/.codearts-auth.json 凭据');
  }

  canRefresh(credential = this.get()) {
    return Boolean(credential?.refreshToken && credential?.oauthContext?.pkcePair?.codeVerifier);
  }

  needsRefresh(leadMs = 15 * 60 * 1000, at = Date.now(), credential = this.get()) {
    if (!credential?.securityToken) return false;
    if (!credential.expiresAt) return false;
    if (!Number.isFinite(credential.expiresAt)) return true;
    return credential.expiresAt <= at + leadMs;
  }

  async ensure() {
    let credential = this.get();
    if (!credential?.accessKeyId || !credential?.secretAccessKey) {
      throw new Error('CodeArts 账号缺少可用的临时凭据，请重新登录');
    }
    if (credential.needsRelogin) throw new Error(credential.needsReloginReason || 'CodeArts 凭据需要重新登录');
    if (this.needsRefresh(15 * 60 * 1000, Date.now(), credential)) {
      await this.refresh();
      credential = this.get();
    }
    return credential;
  }

  async refresh() {
    const credential = this.get();
    if (!credential) throw new Error('CodeArts 账号缺少可用的临时凭据，请重新登录');
    const relogin = () => {
      credential.needsRelogin = true;
      credential.needsReloginReason = 'CodeArts 凭据缺少 refresh token 或 OAuth 上下文（PKCE/DPoP），无法续期，请重新登录';
      this.persistAll();
      throw new Error(credential.needsReloginReason);
    };
    if (!this.canRefresh(credential)) relogin();
    if (typeof globalThis.__codeartsHostCredentialRefresh !== 'function') relogin();
    const before = JSON.stringify(credential);
    let next;
    try { next = await globalThis.__codeartsHostCredentialRefresh({}); } catch { relogin(); }
    const token = typeof next === 'string' ? next : next?.accessKeyId || next?.securityToken;
    if (typeof token !== 'string' || token.length === 0) {
      throw new Error('CodeArts 换证没有返回新的 access key');
    }
    if (typeof next === 'object' && next !== null) {
      for (const key of ['accessKeyId', 'secretAccessKey', 'securityToken', 'expiresAt', 'domainId', 'userId', 'userName', 'refreshToken']) {
        if (next[key] !== undefined) credential[key] = next[key];
      }
    }
    credential.securityToken = token;
    if (!credential.expiresAt || credential.expiresAt < Date.now()) credential.expiresAt = Date.now() + 60 * 60 * 1000;
    credential.updatedAt = Date.now();
    credential.needsRelogin = false;
    credential.needsReloginReason = null;
    if (JSON.stringify(credential) === before && token === credential.accessKeyId) {
      // Host confirmed the same credential; keep it but refresh the timestamp.
    }
    const id = credential.id || identityOf(credential);
    const idx = this.accounts.findIndex(a => (a.id || identityOf(a)) === id);
    if (idx >= 0) this.accounts[idx] = credential;
    this.current = credential;
    this.persistAll();
    return redactCredential(credential);
  }

  view() {
    return redactCredential(this.get());
  }
}
