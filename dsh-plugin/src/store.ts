import { randomUUID } from 'node:crypto';
import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { homedir } from 'node:os';
import { MAX_TOKEN_LENGTH } from './constants.js';

export function safeErrorMessage(error) {
  const raw = error instanceof Error ? error.message : String(error ?? 'unknown error');
  return raw
    .replace(/\beyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\b/g, '[redacted-jwt]')
    .replace(/(\b(?:token|access_token|refresh_token|accessToken|refreshToken|secretAccessKey|authorization)\s*[:=]\s*)["']?[^\s"',}]+["']?/gi, '$1[redacted]');
}

function stateDir() {
  const base = process.env.DSH_STATE_DIR || process.env.XDG_STATE_HOME || join(homedir(), '.dsh');
  return join(base, 'dsh-connect-codearts');
}

export function credentialPath() {
  return join(stateDir(), 'credential.json');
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
  if (row.domainId || row.userId || row.domain_id || row.user_id) {
    return 'codearts-' + String(row.domainId ?? row.domain_id ?? '') + '-' + String(row.userId ?? row.user_id ?? '');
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

export function redactCredential(credential) {
  if (!credential) return { configured: false };
  return {
    configured: true,
    identity: identityOf(credential),
    name: credential.userName || '',
    tokenTail: tokenTail(credential.accessKeyId),
    expiresAt: credential.expiresAt ?? null,
    hasSecurityToken: Boolean(credential.securityToken),
    hasRefreshToken: Boolean(credential.refreshToken),
    canRefresh: Boolean(credential.refreshToken && credential.oauthContext?.pkcePair?.codeVerifier),
    needsRelogin: Boolean(credential.needsRelogin),
    needsReloginReason: credential.needsReloginReason ?? null,
  };
}

const ALIASES = {
  accessKeyId: ['access_key_id', 'accesskeyid', 'ak', 'access key id', 'access', 'accesskeyid'],
  secretAccessKey: ['secret_access_key', 'secretaccesskey', 'sk', 'secret key', 'secret'],
  securityToken: ['security_token', 'securitytoken', 'sts', 'token'],
  refreshToken: ['refresh_token', 'refreshtoken'],
  expiresAt: ['expires_at', 'expiration', 'expiresat'],
  domainId: ['domain_id', 'domainid', 'domain'],
  userId: ['user_id', 'userid'],
  userName: ['user_name', 'username'],
};

function normalizedKey(key) {
  return String(key ?? '').toLowerCase().replace(/[\s_-]/g, '');
}

function findAlias(input, aliases) {
  for (const alias of aliases) {
    const normalized = normalizedKey(alias);
    if (input[alias] !== undefined) return input[alias];
    const found = Object.keys(input).find(key => normalizedKey(key) === normalized);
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

export function normalizeCredential(input) {
  const row = input && typeof input === 'object' ? input : String(input ?? '');
  let source = row;
  if (typeof row === 'string') {
    const text = row.trim();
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
  const credential = {
    accessKeyId: String(findAlias(source, ALIASES.accessKeyId) ?? '').trim(),
    secretAccessKey: String(findAlias(source, ALIASES.secretAccessKey) ?? '').trim(),
    securityToken: String(findAlias(source, ALIASES.securityToken) ?? '').trim(),
    refreshToken: String(findAlias(source, ALIASES.refreshToken) ?? '').trim(),
    expiresAt: parseExpiry(findAlias(source, ALIASES.expiresAt)),
    domainId: String(findAlias(source, ALIASES.domainId) ?? '').trim(),
    userId: String(findAlias(source, ALIASES.userId) ?? '').trim(),
    userName: String(findAlias(source, ALIASES.userName) ?? '').trim(),
    loginType: String(source.loginType ?? source.login_type ?? ''),
    oauthContext: source.oauthContext ?? source.oauth_context ?? null,
    needsRelogin: false,
    needsReloginReason: null,
    updatedAt: Date.now(),
  };
  for (const key of ['accessKeyId', 'secretAccessKey', 'securityToken']) {
    if (credential[key].length > MAX_TOKEN_LENGTH) throw new Error('CodeArts 凭据字段超过 ' + MAX_TOKEN_LENGTH + ' 字符');
  }
  if (!credential.accessKeyId || !credential.secretAccessKey) {
    throw new Error('Access Key ID and Secret Access Key are required');
  }
  return credential;
}

export class CodeArtsCredentialStore {
  constructor() {
    this.current = readJson(credentialPath(), null);
  }

  get() {
    return this.current;
  }

  set(input) {
    const credential = normalizeCredential(input);
    atomicWrite(credentialPath(), credential);
    this.current = credential;
    return redactCredential(credential);
  }

  canRefresh() {
    const credential = this.get();
    return Boolean(credential?.refreshToken && credential?.oauthContext?.pkcePair?.codeVerifier);
  }

  needsRefresh(leadMs = 15 * 60 * 1000, at = Date.now()) {
    const credential = this.get();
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
    if (this.needsRefresh()) {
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
      atomicWrite(credentialPath(), credential);
      this.current = credential;
      throw new Error(credential.needsReloginReason);
    };
    if (!this.canRefresh()) relogin();
    if (typeof globalThis.__codeartsHostCredentialRefresh !== 'function') relogin();
    const before = JSON.stringify(credential);
    let next;
    try { next = await globalThis.__codeartsHostCredentialRefresh({}); } catch { relogin(); }
    const token = typeof next === 'string' ? next : next?.accessKeyId || next?.securityToken;
    if (typeof token !== 'string' || token.length === 0) {
      throw new Error('CodeArts 换证没有返回新的 access key');
    }
    if (typeof next === 'object' && next !== null) {
      merged: {
        for (const key of ['accessKeyId', 'secretAccessKey', 'securityToken', 'expiresAt', 'domainId', 'userId', 'userName', 'refreshToken']) {
          if (next[key] !== undefined) credential[key] = next[key];
        }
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
    atomicWrite(credentialPath(), credential);
    this.current = credential;
    return redactCredential(credential);
  }

  view() {
    return redactCredential(this.get());
  }
}
