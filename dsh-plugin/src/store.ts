import { createDecipheriv, createHash, randomUUID } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { homedir } from 'node:os';
import {
  DESKTOP_SYNC_TTL_MS,
  MAX_TOKEN_LENGTH,
  REFRESH_SKEW_MS,
  REFRESH_TRANSIENT_COOLDOWN_MS,
  REFRESH_USED_MAX_STREAK,
} from './constants.js';
import { hasDpopPrivateKey, normalizeDpopKeyPair, refreshWithDpop } from './oauth.js';
import { withRefreshLock } from './refresh-lock.js';

export function safeErrorMessage(error) {
  const raw = error instanceof Error ? error.message : String(error ?? 'unknown error');
  return raw
    .replace(/\beyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\b/g, '[redacted-jwt]')
    .replace(/(\b(?:token|access_token|refresh_token|accessToken|refreshToken|secretAccessKey|secretKey|authorization)\s*[:=]\s*)["']?[^\s"',}]+["']?/gi, '$1[redacted]');
}

export function dshRootDir() {
  return process.env.DSH_STATE_DIR || process.env.XDG_STATE_HOME || join(homedir(), '.dsh');
}

export function stateDir() {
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
  if (row.id && typeof row.id === 'string' && row.id.startsWith('codearts-web-')) return row.id;
  const domain = String(row.domainId ?? row.domain_id ?? '').trim();
  const user = String(row.userId ?? row.user_id ?? '').trim();
  if (domain || user) {
    return 'codearts-' + domain + '-' + user;
  }
  return 'codearts-ak-' + tokenTail(row.accessKeyId ?? row.access_key_id ?? row.accessKey);
}

export function sessionIdentityOf(credential) {
  const row = credential ?? {};
  const domain = String(row.domainId ?? row.domain_id ?? '').trim();
  const user = String(row.userId ?? row.user_id ?? '').trim();
  if (domain || user) return domain + ':' + user;
  const name = String(row.userName ?? row.user_name ?? '').trim();
  if (name) return name;
  return String(row.accessKeyId ?? row.access_key_id ?? row.accessKey ?? '').trim();
}

export function displayNameOf(credential) {
  if (!credential) return '';
  const name = String(credential.userName ?? credential.label ?? '').trim();
  if (name) return name;
  const tail = tokenTail(credential.accessKeyId);
  return tail ? 'AK ···' + tail : identityOf(credential);
}

export function credentialCanRefresh(credential) {
  if (!credential?.refreshToken) return false;
  if (hasDpopPrivateKey(credential)) return true;
  return typeof globalThis.__codeartsHostCredentialRefresh === 'function';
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
    hasDpop: hasDpopPrivateKey(credential),
    hasPkce: Boolean(credential.oauthContext?.pkcePair?.codeVerifier),
    hasWebCookies: Array.isArray(credential.webCookies) && credential.webCookies.length > 0,
    cookieCount: Array.isArray(credential.webCookies) ? credential.webCookies.length : 0,
    canRefresh: credentialCanRefresh(credential),
    needsRelogin: Boolean(credential.needsRelogin),
    needsReloginReason: credential.needsReloginReason ?? null,
    lastRefreshAt: credential.lastRefreshAt ?? null,
    lastRefreshError: credential.lastRefreshError ?? null,
    updatedAt: credential.updatedAt ?? null,
  };
}

const COOKIE_IDENTITY_NAMES = {
  maskedUser: ['masked_user', 'maskeduser'],
  maskedPhone: ['masked_phone', 'maskedphone'],
  sessionId: ['SessionID', 'sessionid', 'session_id', 'cftk', 'hwssosec'],
  userName: ['user_name', 'username', 'login_name', 'loginname'],
  userId: ['user_id', 'userid', 'hw_user_id'],
  domainId: ['domain_id', 'domainid', 'hw_domain_id'],
};

function isCookieRow(value) {
  return Boolean(
    value && typeof value === 'object' &&
    typeof value.name === 'string' && value.name.trim() !== '' &&
    typeof value.value === 'string' &&
    (typeof value.domain === 'string' || typeof value.hostOnly === 'boolean' || typeof value.path === 'string' || typeof value.expirationDate === 'number'),
  );
}

/**
 * 解析浏览器 Cookie 导出（Cookie-Editor / EditThisCookie / Playwright storageState）。
 * 支持：数组、{ cookies: [...] }、{ name: value } 纯对象、Netscape cookies.txt 文本。
 */
export function parseCookieExport(input) {
  let payload = input;
  if (typeof payload === 'string') {
    const text = payload.trim();
    if (!text) throw new Error('Cookie 导入内容为空');
    try {
      payload = JSON.parse(text);
    } catch {
      payload = parseNetscapeCookies(text);
      if (!payload.length) throw new Error('Cookie JSON 解析失败：既不是合法 JSON，也不是 Netscape cookies.txt');
    }
  }
  let rows = [];
  if (Array.isArray(payload)) rows = payload;
  else if (payload && Array.isArray(payload.cookies)) rows = payload.cookies;
  else if (payload && typeof payload === 'object') {
    const flat = payload.name && payload.value ? [payload] : Object.entries(payload).map(([name, value]) => ({ name, value }));
    rows = flat;
  }
  const cookies = rows.filter(isCookieRow).map(row => {
    const out = {
      name: String(row.name),
      value: String(row.value ?? ''),
      domain: String(row.domain ?? ''),
      path: String(row.path ?? '/'),
    };
    if (row.secure === true) out.secure = true;
    if (row.httpOnly === true) out.httpOnly = true;
    if (typeof row.expirationDate === 'number' && Number.isFinite(row.expirationDate)) out.expirationDate = row.expirationDate;
    return out;
  });
  if (cookies.length === 0) {
    throw new Error('未识别到 Cookie：请粘贴 Cookie-Editor / EditThisCookie 导出的 JSON 数组');
  }
  return cookies;
}

function parseNetscapeCookies(text) {
  const out = [];
  for (const line of text.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const parts = trimmed.split(/\t/);
    if (parts.length < 7) continue;
    const [domain, , cookiePath, secure, expiry, name, value] = parts;
    out.push({
      domain: String(domain).replace(/^#HttpOnly_/, ''),
      path: cookiePath || '/',
      secure: String(secure).toUpperCase() === 'TRUE',
      expirationDate: Number(expiry) > 0 ? Number(expiry) : undefined,
      name,
      value,
    });
  }
  return out;
}

function cookieValueOf(cookies, names) {
  for (const name of names) {
    const hit = cookies.find(c => c.name.toLowerCase() === String(name).toLowerCase() && c.value !== '');
    if (hit) return hit.value;
  }
  return '';
}

function cookieIdentityOf(cookies) {
  return {
    maskedUser: cookieValueOf(cookies, COOKIE_IDENTITY_NAMES.maskedUser),
    maskedPhone: cookieValueOf(cookies, COOKIE_IDENTITY_NAMES.maskedPhone),
    sessionId: cookieValueOf(cookies, COOKIE_IDENTITY_NAMES.sessionId),
    userName: cookieValueOf(cookies, COOKIE_IDENTITY_NAMES.userName),
    userId: cookieValueOf(cookies, COOKIE_IDENTITY_NAMES.userId),
    domainId: cookieValueOf(cookies, COOKIE_IDENTITY_NAMES.domainId),
  };
}

/**
 * 把浏览器 Cookie 导出转换成账号记录。
 * 明确边界：Cookie 只能证明「网页已登录」，不能生成 SDK-HMAC-SHA256 签名所需的 AK/SK，
 * 因此该记录只用于网页侧查询与身份识别，对话仍必须走桌面端 secretStorage 或 AK/SK。
 */
export function normalizeCookieSession(input, meta = {}) {
  const cookies = parseCookieExport(input);
  const identity = cookieIdentityOf(cookies);
  const label = identity.maskedUser || identity.userName || identity.maskedPhone || '网页会话';
  const seed = identity.sessionId || identity.userId || identity.domainId || JSON.stringify(cookies.map(c => c.name));
  const id = 'codearts-web-' + createHash('sha256').update(seed).digest('hex').slice(0, 12);
  return {
    id,
    accessKeyId: '',
    secretAccessKey: '',
    securityToken: '',
    refreshToken: '',
    expiresAt: 0,
    domainId: identity.domainId,
    userId: identity.userId,
    userName: label,
    loginType: 'web-cookie',
    clientId: '',
    oauthContext: null,
    webCookies: cookies,
    source: meta.source || 'cookie',
    needsRelogin: false,
    needsReloginReason: null,
    createdAt: Date.now(),
    updatedAt: Date.now(),
  };
}

const ALIASES = {
  accessKeyId: ['access_key_id', 'accesskeyid', 'accesskey', 'ak', 'access key id', 'access'],
  secretAccessKey: ['secret_access_key', 'secretaccesskey', 'secretkey', 'sk', 'secret key', 'secret'],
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
  if (source && typeof source === 'object' && source.session && typeof source.session === 'object') {
    source = {
      ...source.session,
      oauthContext: source.loginContext ?? source.oauthContext ?? source.oauth_context ?? null,
    };
  }
  const clientId = String(source.clientId ?? source.client_id ?? source.oauthContext?.clientId ?? '').trim();
  const rawOauth = source.oauthContext ?? source.oauth_context ?? null;
  let oauthContext = rawOauth && typeof rawOauth === 'object' ? { ...rawOauth } : null;
  const topLevelDpop = source.dpopPrivateKey ?? source.dpop_key_pair ?? source.dpopKeyPair;
  if (!oauthContext && topLevelDpop) {
    oauthContext = { dpopKeyPair: normalizeDpopKeyPair(topLevelDpop) };
  } else if (oauthContext) {
    const dpopSrc = oauthContext.dpopKeyPair ?? oauthContext.dpopPrivateKey ?? topLevelDpop;
    if (dpopSrc) {
      oauthContext.dpopKeyPair = normalizeDpopKeyPair(dpopSrc);
    }
    if (clientId && !oauthContext.clientId) {
      oauthContext.clientId = clientId;
    }
  }
  if (oauthContext && clientId && !oauthContext.clientId) {
    oauthContext.clientId = clientId;
  }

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
    clientId: clientId || (oauthContext?.clientId ? String(oauthContext.clientId) : ''),
    oauthContext,
    source: meta.source || source.source || 'manual',
    needsRelogin: false,
    needsReloginReason: null,
    createdAt: Number(source.createdAt) || Date.now(),
    updatedAt: Date.now(),
  };
  credential.id = identityOf(credential);
  for (const key of ['accessKeyId', 'secretAccessKey', 'securityToken']) {
    if (credential[key].length > MAX_TOKEN_LENGTH) throw new Error('CodeArts 凭据字段超过 ' + MAX_TOKEN_LENGTH + ' 字符');
  }
  if (!credential.accessKeyId || !credential.secretAccessKey) {
    throw new Error('Access Key ID and Secret Access Key are required');
  }
  return credential;
}

const dpapiMasterKeyCache = new Map();

function windowsDpapiUnprotectBase64(blobB64) {
  if (process.platform !== 'win32' || !blobB64) return null;
  if (!/^[A-Za-z0-9+/=]+$/.test(blobB64)) return null;
  const ps = [
    'Add-Type -AssemblyName System.Security;',
    '$blob=[Convert]::FromBase64String("' + blobB64 + '");',
    '$plain=[System.Security.Cryptography.ProtectedData]::Unprotect($blob,$null,[System.Security.Cryptography.DataProtectionScope]::CurrentUser);',
    '[Convert]::ToBase64String($plain)',
  ].join(' ');
  const out = execFileSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', ps], {
    encoding: 'utf8',
    windowsHide: true,
    timeout: 8000,
  }).trim();
  return out ? Buffer.from(out, 'base64') : null;
}

function getElectronMasterKey(userDataDir) {
  const localStatePath = join(userDataDir, 'Local State');
  if (!existsSync(localStatePath)) return null;
  const ls = readJson(localStatePath, null);
  const encKeyB64 = ls?.os_crypt?.encrypted_key;
  if (typeof encKeyB64 !== 'string' || !encKeyB64) return null;
  const cached = dpapiMasterKeyCache.get(localStatePath);
  if (cached && cached.encKeyB64 === encKeyB64) return cached.key;
  const raw = Buffer.from(encKeyB64, 'base64');
  if (raw.subarray(0, 5).toString('ascii') !== 'DPAPI') return null;
  const key = windowsDpapiUnprotectBase64(raw.subarray(5).toString('base64'));
  if (key && key.length === 32) {
    dpapiMasterKeyCache.set(localStatePath, { encKeyB64, key });
    return key;
  }
  return null;
}

function decryptCodeArtsSecretFile(encPath, userDataDir) {
  const b64 = readFileSync(encPath, 'utf8').trim();
  if (!b64) return null;
  const buf = Buffer.from(b64, 'base64');
  if (buf.length < 20) return null;
  const magic = buf.subarray(0, 3).toString('ascii');
  if (magic === 'v10' || magic === 'v11') {
    const masterKey = getElectronMasterKey(userDataDir);
    if (!masterKey) return null;
    const nonce = buf.subarray(3, 15);
    const ct = buf.subarray(15, buf.length - 16);
    const tag = buf.subarray(buf.length - 16);
    const decipher = createDecipheriv('aes-256-gcm', masterKey, nonce);
    decipher.setAuthTag(tag);
    const plain = Buffer.concat([decipher.update(ct), decipher.final()]).toString('utf8');
    return JSON.parse(plain);
  }
  const plainBuf = windowsDpapiUnprotectBase64(buf.toString('base64'));
  return plainBuf ? JSON.parse(plainBuf.toString('utf8')) : null;
}

function codeArtsDesktopUserDataDirs() {
  const dirs = [];
  if (process.platform === 'win32') {
    const appData = process.env.APPDATA || join(homedir(), 'AppData', 'Roaming');
    dirs.push(join(appData, 'codearts'));
  } else if (process.platform === 'darwin') {
    dirs.push(join(homedir(), 'Library', 'Application Support', 'codearts'));
  } else {
    dirs.push(join(process.env.XDG_CONFIG_HOME || join(homedir(), '.config'), 'codearts'));
  }
  return dirs.filter((d, i) => dirs.indexOf(d) === i);
}

function desktopEncCandidatePaths() {
  const knownKeys = ['authSession:cn-north-4', 'authSession:default'];
  const preferredHashes = knownKeys.map(k => createHash('sha256').update(k).digest('hex') + '.enc');
  const results = [];
  for (const userDataDir of codeArtsDesktopUserDataDirs()) {
    const secretDir = join(userDataDir, 'secretStorage');
    if (!existsSync(secretDir)) continue;
    let names = [];
    try {
      names = readdirSync(secretDir).filter(n => n.endsWith('.enc'));
    } catch {
      continue;
    }
    names.sort((a, b) => {
      const ia = preferredHashes.indexOf(a);
      const ib = preferredHashes.indexOf(b);
      if (ia !== -1 || ib !== -1) return (ia === -1 ? 999 : ia) - (ib === -1 ? 999 : ib);
      return a.localeCompare(b);
    });
    for (const file of names) {
      const full = join(secretDir, file);
      try {
        if (statSync(full).size > 65536) continue;
      } catch {
        continue;
      }
      results.push({ file: full, userDataDir });
    }
  }
  return results;
}

function desktopJsonCandidatePaths() {
  const list = [join(dshRootDir(), '.codearts-auth.json')];
  const homeAuth = join(homedir(), '.dsh', '.codearts-auth.json');
  if (!list.includes(homeAuth)) list.push(homeAuth);
  return list;
}

function isLegacyDpopBugReason(reason) {
  return /OPENSSL_internal|NO_START_LINE|PKCE|DPoP|PEM routines/i.test(String(reason || ''));
}

export class CodeArtsCredentialStore {
  constructor(options = {}) {
    this.accounts = [];
    this.activeId = '';
    this.current = null;
    this.inflightRefresh = new Map();
    this.cooldownUntil = new Map();
    this.usedStreak = new Map();
    this.lastDesktopSyncAttempt = 0;
    this.refreshFn = options.refreshFn ?? refreshWithDpop;
    this.onAfterRefresh = options.onAfterRefresh;
    this.onRefreshWarning = options.onRefreshWarning;
    this.reloadFromDisk({ healLegacyStale: true });
  }

  reloadFromDisk(options = {}) {
    const legacy = readJson(credentialPath(), null);
    const vault = readJson(accountsPath(), null);
    if (vault && Array.isArray(vault.accounts)) {
      this.accounts = vault.accounts.filter(item => item && (item.accessKeyId || item.loginType === 'web-cookie'));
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

    let healed = false;
    for (const acc of this.accounts) {
      if (acc.oauthContext?.dpopKeyPair) {
        acc.oauthContext.dpopKeyPair = normalizeDpopKeyPair(acc.oauthContext.dpopKeyPair);
      }
      if (options.healLegacyStale && acc.needsRelogin && isLegacyDpopBugReason(acc.needsReloginReason) && this.canRefresh(acc)) {
        acc.needsRelogin = false;
        acc.needsReloginReason = null;
        acc.lastRefreshError = null;
        healed = true;
      }
    }
    this.current = this.accounts.find(a => (a.id || identityOf(a)) === this.activeId) || this.accounts[0] || legacy || null;
    if (this.current && !this.activeId) this.activeId = this.current.id || identityOf(this.current);
    if (healed) this.persistAll();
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

  findAccount(accountId) {
    if (!accountId) return this.get();
    return this.accounts.find(a => (a.id || identityOf(a)) === accountId) || null;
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
        canRefresh: this.canRefresh(acc),
        hasDpop: hasDpopPrivateKey(acc),
        hasPkce: Boolean(acc.oauthContext?.pkcePair?.codeVerifier),
        loginType: acc.loginType || undefined,
        hasWebCookies: Array.isArray(acc.webCookies) && acc.webCookies.length > 0,
        cookieCount: Array.isArray(acc.webCookies) ? acc.webCookies.length : 0,
        needsRelogin: Boolean(acc.needsRelogin),
        needsReloginReason: acc.needsReloginReason ?? null,
        lastRefreshAt: acc.lastRefreshAt ?? null,
        lastRefreshError: acc.lastRefreshError ?? null,
        refreshCooldownUntil: this.cooldownUntil.get(id) ?? null,
        usedStreak: this.usedStreak.get(id) ?? 0,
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
      const prev = this.accounts[idx];
      credential.createdAt = prev.createdAt || credential.createdAt;
      if (credential.refreshToken && !hasDpopPrivateKey(credential) && hasDpopPrivateKey(prev)) {
        credential.oauthContext = prev.oauthContext;
        if (!credential.clientId && prev.clientId) credential.clientId = prev.clientId;
      }
      this.accounts[idx] = credential;
    } else {
      this.accounts.push(credential);
    }
    this.usedStreak.delete(id);
    this.cooldownUntil.delete(id);
    this.activeId = id;
    this.current = credential;
    this.persistAll();
    return redactCredential(credential);
  }

  updateAccountIdentity(accountId, info = {}) {
    const acc = this.findAccount(accountId);
    if (!acc) return null;
    const prevId = acc.id || identityOf(acc);
    if (info.domainId && !acc.domainId) acc.domainId = String(info.domainId).trim();
    if (info.userId && !acc.userId) acc.userId = String(info.userId).trim();
    if (info.userName && (!acc.userName || acc.userName.startsWith('AK '))) acc.userName = String(info.userName).trim();
    const nextId = identityOf(acc);
    if (nextId !== prevId) {
      const dupIdx = this.accounts.findIndex(a => (a.id || identityOf(a)) === nextId && a !== acc);
      if (dupIdx >= 0) {
        const dup = this.accounts[dupIdx];
        if (!acc.oauthContext && dup.oauthContext) acc.oauthContext = dup.oauthContext;
        acc.createdAt = dup.createdAt || acc.createdAt;
        this.accounts.splice(dupIdx, 1);
      }
      acc.id = nextId;
      if (this.activeId === prevId) this.activeId = nextId;
    }
    acc.updatedAt = Date.now();
    this.current = this.accounts.find(a => (a.id || identityOf(a)) === this.activeId) || this.current;
    this.persistAll();
    return redactCredential(acc);
  }

  /**
   * 保存浏览器 Cookie 网页会话。与 AK/SK 账号分开存放，绝不冒充可签名账号。
   */
  setCookies(input, meta = {}) {
    const cookieSession = normalizeCookieSession(input, meta);
    const existing = this.accounts.findIndex(a => (a.id || identityOf(a)) === cookieSession.id);
    if (existing >= 0) {
      cookieSession.createdAt = this.accounts[existing].createdAt || cookieSession.createdAt;
      this.accounts[existing] = cookieSession;
    } else {
      this.accounts.push(cookieSession);
    }
    this.persistAll();
    return {
      ok: true,
      kind: 'web-cookie',
      identity: cookieSession.id,
      label: cookieSession.userName,
      cookieCount: cookieSession.webCookies.length,
      cookieNames: cookieSession.webCookies.map(c => c.name),
      signingReady: false,
      message: '已保存网页 Cookie 会话（仅用于身份与网页侧查询；对话仍需 AK/SK 或桌面端凭据）',
    };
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
    this.usedStreak.delete(targetId);
    this.cooldownUntil.delete(targetId);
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
    const usable = this.accounts.filter(a => a && a.accessKeyId && a.secretAccessKey && a.loginType !== 'web-cookie');
    if (!usable.length) return this.current?.accessKeyId ? [this.current] : [];
    const active = (this.current && this.current.accessKeyId ? this.current : null) || usable[0];
    if (!poolFailoverEnabled) return active ? [active] : [];
    const activeId = active.id || identityOf(active);
    return [active, ...usable.filter(a => (a.id || identityOf(a)) !== activeId)];
  }

  readDesktopRawCandidates() {
    const out = [];
    for (const item of desktopEncCandidatePaths()) {
      try {
        const raw = decryptCodeArtsSecretFile(item.file, item.userDataDir);
        if (raw && typeof raw === 'object') {
          out.push({ raw, key: item.file, source: 'CodeArts 桌面端 (secretStorage)' });
        }
      } catch {}
    }
    for (const file of desktopJsonCandidatePaths()) {
      if (!existsSync(file)) continue;
      const raw = readJson(file, null);
      if (raw && typeof raw === 'object') {
        out.push({ raw, key: file, source: '~/.dsh/.codearts-auth.json' });
      }
    }
    return out;
  }

  discoverDesktopCandidates() {
    const out = [];
    for (const item of this.readDesktopRawCandidates()) {
      try {
        const norm = normalizeCredential(item.raw, { source: 'desktop' });
        const id = norm.id || identityOf(norm);
        const alreadyAdded = this.accounts.some(a => (a.id || identityOf(a)) === id && a.accessKeyId === norm.accessKeyId);
        out.push({
          key: item.key,
          source: item.source,
          label: displayNameOf(norm),
          accessKeyTail: tokenTail(norm.accessKeyId),
          expiresAt: norm.expiresAt || undefined,
          expired: Boolean(norm.expiresAt && norm.expiresAt <= Date.now()),
          canRefresh: this.canRefresh(norm),
          hasDpop: hasDpopPrivateKey(norm),
          alreadyAdded,
        });
      } catch {}
    }
    out.sort((a, b) => Number(a.expired) - Number(b.expired));
    return out;
  }

  /** 若本机桌面端或 .codearts-auth.json 出现了比当前更新的有效凭据，则热同步接管。 */
  trySyncDesktopForAccount(accountId, minExpiresAt = 0) {
    const now = Date.now();
    if (now - this.lastDesktopSyncAttempt < DESKTOP_SYNC_TTL_MS) return null;
    this.lastDesktopSyncAttempt = now;
    const currentAcc = this.findAccount(accountId);
    const floor = Math.max(now + 60_000, minExpiresAt || currentAcc?.expiresAt || 0);
    for (const item of this.readDesktopRawCandidates()) {
      try {
        const norm = normalizeCredential(item.raw, { source: currentAcc?.source || 'desktop' });
        const normId = norm.id || identityOf(norm);
        const sameId = normId === accountId;
        const sameUser = Boolean(currentAcc?.userId && norm.userId && currentAcc.userId === norm.userId);
        if (!sameId && !sameUser) continue;
        if (!(norm.expiresAt > floor)) continue;
        const idx = this.accounts.findIndex(a => (a.id || identityOf(a)) === accountId);
        if (idx >= 0) {
          norm.createdAt = this.accounts[idx].createdAt || norm.createdAt;
          norm.id = accountId;
          norm.lastRefreshAt = now;
          norm.lastRefreshError = null;
          this.accounts[idx] = norm;
          if (this.activeId === accountId) this.current = norm;
          this.usedStreak.delete(accountId);
          this.cooldownUntil.delete(accountId);
          this.persistAll();
          return norm;
        }
      } catch {}
    }
    return null;
  }

  importDesktopAuth(candidateKey) {
    if (candidateKey) {
      if (!existsSync(candidateKey)) {
        throw new Error('选中的本机凭据文件不存在：' + candidateKey);
      }
      if (candidateKey.endsWith('.enc')) {
        const userDataDir = dirname(dirname(candidateKey));
        const raw = decryptCodeArtsSecretFile(candidateKey, userDataDir);
        if (!raw) throw new Error('未能解密 CodeArts 桌面端凭据文件');
        return this.set(raw, { source: 'desktop' });
      }
      const raw = readJson(candidateKey, null);
      if (!raw || typeof raw !== 'object') throw new Error('本机 JSON 凭据文件格式无效');
      return this.set(raw, { source: 'desktop' });
    }

    for (const item of desktopEncCandidatePaths()) {
      try {
        const raw = decryptCodeArtsSecretFile(item.file, item.userDataDir);
        if (raw) return this.set(raw, { source: 'desktop' });
      } catch {}
    }
    for (const file of desktopJsonCandidatePaths()) {
      if (!existsSync(file)) continue;
      const raw = readJson(file, null);
      if (raw && typeof raw === 'object') return this.set(raw, { source: 'desktop' });
    }
    throw new Error('本机未检测到可用的 CodeArts 客户端凭据（已扫描 CodeArts 桌面端 secretStorage 与 ~/.dsh/.codearts-auth.json）');
  }

  canRefresh(credential = this.get()) {
    return credentialCanRefresh(credential);
  }

  needsRefresh(leadMs = REFRESH_SKEW_MS, at = Date.now(), credential = this.get()) {
    if (!credential?.securityToken) return false;
    if (!credential.expiresAt) return false;
    if (!Number.isFinite(credential.expiresAt)) return true;
    return credential.expiresAt <= at + leadMs;
  }

  async ensure(accountId) {
    const targetId = accountId || this.getActiveId();
    let credential = targetId ? this.findAccount(targetId) : this.get();
    if (!credential?.accessKeyId || !credential?.secretAccessKey) {
      throw new Error('CodeArts 账号缺少可用的临时凭据，请重新登录');
    }
    const id = credential.id || identityOf(credential);
    if (credential.needsRelogin) {
      const synced = this.trySyncDesktopForAccount(id, credential.expiresAt || 0);
      if (synced) return synced;
      throw new Error(credential.needsReloginReason || 'CodeArts 凭据需要重新登录');
    }

    const now = Date.now();
    if (this.needsRefresh(REFRESH_SKEW_MS, now, credential)) {
      const cooldown = this.cooldownUntil.get(id) ?? 0;
      const stillUsable = Boolean(credential.expiresAt && credential.expiresAt > now + 30_000);
      if (cooldown > now && stillUsable) {
        return credential;
      }
      if (!this.canRefresh(credential)) {
        const synced = this.trySyncDesktopForAccount(id, credential.expiresAt || 0);
        if (synced) return synced;
        if (stillUsable) return credential;
        await this.refresh(id);
        return this.findAccount(id) || this.get();
      }
      try {
        await this.refresh(id);
        credential = this.findAccount(id) || this.get();
      } catch (err) {
        const refreshedCred = this.findAccount(id);
        if (refreshedCred && !refreshedCred.needsRelogin && refreshedCred.expiresAt > Date.now() + 30_000) {
          this.onRefreshWarning?.(id, err);
          return refreshedCred;
        }
        const synced = this.trySyncDesktopForAccount(id, credential.expiresAt || 0);
        if (synced) return synced;
        throw err;
      }
    }
    return credential;
  }

  async forceRefresh(accountId, seenToken) {
    return this.refresh(accountId, { force: true, seenToken });
  }

  async refresh(accountId, options = {}) {
    const targetId = accountId || this.getActiveId();
    if (!targetId) throw new Error('CodeArts 账号缺少可用的临时凭据，请重新登录');

    const existingInflight = this.inflightRefresh.get(targetId);
    if (existingInflight) return existingInflight;

    const task = withRefreshLock(stateDir(), targetId, async () => {
      // 拿锁后先重读磁盘，可能另一进程或请求刚刚换证完成。
      this.reloadFromDisk();
      let credential = this.findAccount(targetId);
      if (!credential) throw new Error('CodeArts 账号缺少可用的临时凭据，请重新登录');

      if (options.seenToken && credential.securityToken && credential.securityToken !== options.seenToken
        && credential.expiresAt > Date.now() + 5 * 60 * 1000 && !credential.needsRelogin) {
        return redactCredential(credential);
      }
      if (!options.force && !this.needsRefresh(REFRESH_SKEW_MS, Date.now(), credential) && !credential.needsRelogin) {
        return redactCredential(credential);
      }

      const relogin = (reason) => {
        credential.needsRelogin = true;
        credential.needsReloginReason = reason
          || 'CodeArts 凭据缺少 refresh_token 或 DPoP 私钥，无法续期，请重新登录';
        credential.lastRefreshError = credential.needsReloginReason;
        this.persistAll();
        throw new Error(credential.needsReloginReason);
      };

      if (!this.canRefresh(credential)) {
        const synced = this.trySyncDesktopForAccount(targetId, credential.expiresAt || 0);
        if (synced) return redactCredential(synced);
        relogin();
      }

      const hostRefresh = globalThis.__codeartsHostCredentialRefresh;
      const directReady = Boolean(credential.refreshToken && hasDpopPrivateKey(credential));
      const dpopPair = credential.oauthContext?.dpopKeyPair ?? credential.dpopPrivateKey;

      let next;
      if (!options.skipHost && typeof hostRefresh === 'function') {
        try {
          next = await hostRefresh({ accountId: targetId });
        } catch {
          if (!directReady) relogin();
        }
      }
      if (next === undefined && directReady) {
        try {
          next = await this.refreshFn({
            clientId: credential.clientId || credential.oauthContext?.clientId,
            refreshToken: credential.refreshToken,
            codeVerifier: credential.oauthContext?.pkcePair?.codeVerifier || undefined,
            dpopKeyPair: dpopPair,
            userId: credential.userId,
            userName: credential.userName,
            domainId: credential.domainId,
          });
        } catch (err) {
          if (err?.tokenUsed) {
            // 一次性 refresh_token 已被使用（STS5.1806）：先重读磁盘/桌面端看是否外部已完成轮换。
            this.reloadFromDisk();
            const reloaded = this.findAccount(targetId);
            if (reloaded && reloaded.refreshToken !== credential.refreshToken && reloaded.expiresAt > Date.now() + 60_000) {
              this.usedStreak.delete(targetId);
              this.cooldownUntil.delete(targetId);
              return redactCredential(reloaded);
            }
            const synced = this.trySyncDesktopForAccount(targetId, credential.expiresAt || 0);
            if (synced) return redactCredential(synced);

            const streak = (this.usedStreak.get(targetId) ?? 0) + 1;
            this.usedStreak.set(targetId, streak);
            this.cooldownUntil.set(targetId, Date.now() + REFRESH_TRANSIENT_COOLDOWN_MS);
            if (streak >= REFRESH_USED_MAX_STREAK) {
              relogin('refresh_token 已被多次消费（STS5.1806，可能与桌面端或其它实例并发冲突），请重新登录或重新同步桌面端');
            }
            credential.lastRefreshError = 'refresh_token 已被消费（第 ' + streak + '/' + REFRESH_USED_MAX_STREAK + ' 次 STS5.1806），已进入 60 秒冷却';
            this.persistAll();
            throw new Error(credential.lastRefreshError);
          }

          if (err?.permanent) {
            const synced = this.trySyncDesktopForAccount(targetId, credential.expiresAt || 0);
            if (synced) return redactCredential(synced);
            relogin(safeErrorMessage(err));
          }

          // 网络超时 / 5xx / 429：瞬时故障设冷却，绝不误标 needsRelogin。
          this.cooldownUntil.set(targetId, Date.now() + REFRESH_TRANSIENT_COOLDOWN_MS);
          credential.lastRefreshError = safeErrorMessage(err);
          this.persistAll();
          throw err;
        }
      }
      if (next === undefined) relogin();

      if (typeof next === 'string') {
        if (!next) throw new Error('CodeArts 换证没有返回新的 access key');
        credential.securityToken = next;
        if (!credential.expiresAt || credential.expiresAt < Date.now()) {
          credential.expiresAt = Date.now() + 2 * 60 * 60 * 1000;
        }
      } else if (next && typeof next === 'object') {
        for (const key of ['accessKeyId', 'secretAccessKey', 'securityToken', 'expiresAt', 'domainId', 'userId', 'userName', 'refreshToken']) {
          if (next[key] !== undefined && next[key] !== '') credential[key] = next[key];
        }
        if ('accessKeyId' in next && next.accessKeyId) {
          if (!credential.expiresAt || credential.expiresAt < Date.now()) {
            credential.expiresAt = Date.now() + 2 * 60 * 60 * 1000;
          }
        }
      } else {
        throw new Error('CodeArts 换证没有返回新的 access key');
      }

      const now = Date.now();
      credential.updatedAt = now;
      credential.lastRefreshAt = now;
      credential.lastRefreshError = null;
      credential.needsRelogin = false;
      credential.needsReloginReason = null;
      this.usedStreak.delete(targetId);
      this.cooldownUntil.delete(targetId);

      const id = credential.id || identityOf(credential);
      const idx = this.accounts.findIndex(a => (a.id || identityOf(a)) === id);
      if (idx >= 0) this.accounts[idx] = credential;
      if (this.activeId === id || !this.current) this.current = credential;
      this.persistAll();

      if (typeof this.onAfterRefresh === 'function') {
        try { await this.onAfterRefresh(credential); } catch {}
      }

      return redactCredential(credential);
    }).finally(() => {
      this.inflightRefresh.delete(targetId);
    });

    this.inflightRefresh.set(targetId, task);
    return task;
  }

  /**
   * 后台巡检全部账号：
   * - 若守护进程正在外部续期（skipStsRefresh=true），只重读磁盘并同步桌面端；
   * - 否则刷新所有可续期且即将过期/刚过期账号，并尝试复验未彻底失效的账号。
   */
  async reviveAndMaintainAll(options = {}) {
    this.reloadFromDisk({ healLegacyStale: true });
    const results = [];
    for (const acc of [...this.accounts]) {
      const id = acc.id || identityOf(acc);
      if (!acc.accessKeyId || acc.loginType === 'web-cookie') continue;
      if (options.skipStsRefresh) {
        if (acc.needsRelogin || this.needsRefresh(REFRESH_SKEW_MS, Date.now(), acc)) {
          const synced = this.trySyncDesktopForAccount(id, acc.expiresAt || 0);
          if (synced) results.push({ id, ok: true, action: 'desktop-sync' });
        }
        continue;
      }
      if (!this.canRefresh(acc)) {
        if (acc.needsRelogin || this.needsRefresh(REFRESH_SKEW_MS, Date.now(), acc)) {
          const synced = this.trySyncDesktopForAccount(id, acc.expiresAt || 0);
          if (synced) results.push({ id, ok: true, action: 'desktop-sync' });
        }
        continue;
      }
      const hardDead = acc.needsRelogin && /invalid_grant|STS5\.1804|多次消费/i.test(String(acc.needsReloginReason || ''));
      if (hardDead) {
        const synced = this.trySyncDesktopForAccount(id, acc.expiresAt || 0);
        if (synced) results.push({ id, ok: true, action: 'desktop-sync' });
        continue;
      }
      const cooldown = this.cooldownUntil.get(id) ?? 0;
      if (cooldown > Date.now()) continue;

      if (acc.needsRelogin || this.needsRefresh(REFRESH_SKEW_MS, Date.now(), acc)) {
        try {
          await this.refresh(id, { force: Boolean(acc.needsRelogin) });
          results.push({ id, ok: true, action: 'refreshed' });
        } catch (err) {
          results.push({ id, ok: false, error: safeErrorMessage(err) });
        }
      }
    }
    return results;
  }

  view() {
    return redactCredential(this.get());
  }
}
