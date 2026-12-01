// src/keeper-main.ts
import { appendFileSync, mkdirSync as mkdirSync3 } from "node:fs";
import { dirname as dirname4 } from "node:path";

// src/constants.ts
var REASONING_EFFORTS = [
  { id: "none", name: "\u5173\u95ED" },
  { id: "minimal", name: "\u6700\u4F4E" },
  { id: "low", name: "\u4F4E" },
  { id: "medium", name: "\u4E2D" },
  { id: "high", name: "\u9AD8" },
  { id: "xhigh", name: "\u6781\u9AD8" },
  { id: "max", name: "\u6700\u9AD8" }
];
var REASONING_EFFORT_IDS = REASONING_EFFORTS.map((effort) => effort.id);
var REASONING_EFFORT_LABELS = Object.fromEntries(REASONING_EFFORTS.map((effort) => [effort.id, effort.name]));
var CREDIT_WINDOW_MS = 7 * 24 * 60 * 60 * 1e3;
var ESTIMATE_GUARD_MS = 60 * 1e3;
var MAX_TOKEN_LENGTH = 8192;
var MAX_REQUEST_BYTES = 6 * 1024 * 1024;
var MAX_RESPONSE_BYTES = 4 * 1024 * 1024;
var MAX_CATALOG_BYTES = 16 * 1024 * 1024;
var CATALOG_TTL_MS = 5 * 60 * 1e3;
var CREDIT_CACHE_TTL_MS = 10 * 60 * 1e3;
var WELFARE_CACHE_TTL_MS = 5 * 60 * 1e3;
var REFRESH_SKEW_MS = 30 * 60 * 1e3;
var KEEP_ALIVE_INTERVAL_MS = 15 * 60 * 1e3;
var KEEPER_INTERVAL_MS = 20 * 60 * 1e3;
var REFRESH_TRANSIENT_COOLDOWN_MS = 60 * 1e3;
var REFRESH_USED_MAX_STREAK = 3;
var REFRESH_LOCK_STALE_MS = 90 * 1e3;
var DESKTOP_SYNC_TTL_MS = 10 * 1e3;
var USAGE_LEDGER_RETENTION_MS = 30 * 24 * 60 * 60 * 1e3;
var WELFARE_DAY_OFFSET_MS = 8 * 60 * 60 * 1e3;
var WELFARE_MIN_GAP_MS = 10 * 60 * 1e3;
var STS_HOST = "https://sts.cn-north-4.myhuaweicloud.com";
var OAUTH_CLIENT_ID = "codearts";
var OAUTH_PLUGIN_NAME = "snap_AIIDE";
var OAUTH_PLUGIN_VERSION = "5.2.0";
var OAUTH_TOKEN_PATH = "/v1/oauth2/tokens";
var OAUTH_STATE_TTL_MS = 10 * 60 * 1e3;
var POOL_AUTH_SUSPECT_COOLDOWN_MS = 10 * 1e3;
var POOL_CONCURRENCY_COOLDOWN_MS = 15 * 1e3;
var POOL_CONCURRENCY_MAX_MS = 120 * 1e3;
var POOL_RATE_LIMIT_BASE_MS = 30 * 1e3;
var POOL_RATE_LIMIT_MAX_MS = 300 * 1e3;
var POOL_OUT_OF_CREDIT_COOLDOWN_MS = 15 * 60 * 1e3;
var POOL_MODEL_BUSY_COOLDOWN_MS = 45 * 1e3;
var POOL_ERROR_BASE_MS = 3 * 1e3;
var POOL_ERROR_MAX_MS = 24 * 1e3;

// src/keeper.ts
import { dirname as dirname3, join as join3 } from "node:path";

// src/refresh-lock.ts
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { closeSync, mkdirSync, openSync, readFileSync, statSync, unlinkSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
function pidAlive(pid) {
  if (!Number.isInteger(pid) || pid <= 0) return false;
  if (pid === process.pid) return true;
  if (process.platform === "win32") {
    try {
      const out = execFileSync("tasklist", ["/FI", "PID eq " + pid, "/NH", "/FO", "CSV"], {
        encoding: "utf8",
        windowsHide: true,
        timeout: 3e3
      });
      return out.includes('"' + pid + '"') || new RegExp("\\b" + pid + "\\b").test(out);
    } catch {
      return true;
    }
  }
  try {
    process.kill(pid, 0);
    return true;
  } catch (err) {
    return err?.code === "EPERM";
  }
}
function lockPathOf(baseDir, accountId) {
  const hash = createHash("sha256").update(String(accountId || "default")).digest("hex").slice(0, 12);
  return join(baseDir, "refresh-" + hash + ".lock");
}
function readLockHolder(file) {
  try {
    const parsed = JSON.parse(readFileSync(file, "utf8"));
    if (parsed && typeof parsed === "object") {
      return { pid: Number(parsed.pid) || 0, at: Number(parsed.at) || 0 };
    }
  } catch {
  }
  try {
    const st = statSync(file);
    return { pid: 0, at: st.mtimeMs || 0 };
  } catch {
    return null;
  }
}
function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
async function withRefreshLock(baseDir, accountId, fn, options = {}) {
  const file = lockPathOf(baseDir, accountId);
  const waitMs = options.waitMs ?? 15e3;
  const staleMs = options.staleMs ?? REFRESH_LOCK_STALE_MS;
  const deadline = Date.now() + waitMs;
  mkdirSync(dirname(file), { recursive: true });
  let acquired = false;
  let waited = false;
  while (Date.now() < deadline) {
    try {
      const fd = openSync(file, "wx", 384);
      try {
        writeFileSync(fd, JSON.stringify({ pid: process.pid, at: Date.now() }), "utf8");
      } finally {
        closeSync(fd);
      }
      acquired = true;
      break;
    } catch (err) {
      if (err?.code !== "EEXIST") throw err;
      const holder = readLockHolder(file);
      const isStale = !holder || holder.at > 0 && Date.now() - holder.at > staleMs || holder.pid > 0 && !pidAlive(holder.pid);
      if (isStale) {
        try {
          unlinkSync(file);
        } catch {
        }
        continue;
      }
      waited = true;
      await sleep(120 + Math.floor(Math.random() * 180));
    }
  }
  try {
    return await fn({ acquired, waited });
  } finally {
    if (acquired) {
      try {
        unlinkSync(file);
      } catch {
      }
    }
  }
}

// src/store.ts
import { createDecipheriv, createHash as createHash3, randomUUID } from "node:crypto";
import { execFileSync as execFileSync2 } from "node:child_process";
import { existsSync, mkdirSync as mkdirSync2, readdirSync, readFileSync as readFileSync2, renameSync, statSync as statSync2, writeFileSync as writeFileSync2 } from "node:fs";
import { dirname as dirname2, join as join2 } from "node:path";
import { homedir } from "node:os";

// src/oauth.ts
import { createHash as createHash2, createPrivateKey, createPublicKey, generateKeyPairSync, randomBytes, sign as cryptoSign } from "node:crypto";
var P256_ORDER = 0xffffffff00000000ffffffffffffffffbce6faada7179e84f3b9cac2fc632551n;
var P256_HALF = P256_ORDER >> 1n;
function base64url(input) {
  return Buffer.from(input).toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
function tryParseJson(value) {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (!trimmed.startsWith("{")) return null;
  try {
    const parsed = JSON.parse(trimmed);
    return parsed && typeof parsed === "object" ? parsed : null;
  } catch {
    return null;
  }
}
function toPublicJwkFields(raw) {
  if (!raw || typeof raw !== "object") return null;
  const kty = String(raw.kty ?? "");
  const crv = String(raw.crv ?? "");
  const x = String(raw.x ?? "");
  const y = String(raw.y ?? "");
  if (kty !== "EC" || !x || !y) return null;
  return { kty, crv: crv || "P-256", x, y };
}
function isUsablePrivateJwk(raw) {
  return Boolean(raw && typeof raw === "object" && raw.kty === "EC" && typeof raw.d === "string" && raw.d.length > 0);
}
function resolveDpopMaterial(input) {
  if (!input) return null;
  let rawPriv = null;
  let rawPub = null;
  if (typeof input === "string") {
    const asJson = tryParseJson(input);
    if (asJson) {
      if (asJson.privateKey || asJson.privateKeyJwk || asJson.dpopPrivateKey) {
        return resolveDpopMaterial(asJson);
      }
      rawPriv = asJson;
    } else {
      rawPriv = input;
    }
  } else if (typeof input === "object") {
    if (input.privateKey !== void 0 || input.privateKeyJwk !== void 0 || input.dpopPrivateKey !== void 0) {
      rawPriv = input.privateKey ?? input.privateKeyJwk ?? input.dpopPrivateKey;
      rawPub = input.publicKey ?? input.publicKeyJwk ?? null;
    } else if (isUsablePrivateJwk(input)) {
      rawPriv = input;
    }
  }
  if (!rawPriv) return null;
  if (typeof rawPriv === "string") {
    const parsed = tryParseJson(rawPriv);
    if (parsed) rawPriv = parsed;
  }
  if (typeof rawPub === "string") {
    const parsed = tryParseJson(rawPub);
    if (parsed) rawPub = parsed;
  }
  let privateKeyObj;
  if (typeof rawPriv === "string") {
    if (!rawPriv.includes("PRIVATE KEY")) return null;
    privateKeyObj = createPrivateKey(rawPriv);
  } else if (isUsablePrivateJwk(rawPriv)) {
    privateKeyObj = createPrivateKey({ key: rawPriv, format: "jwk" });
  } else {
    return null;
  }
  let publicJwk = toPublicJwkFields(rawPub);
  if (!publicJwk && isUsablePrivateJwk(rawPriv)) {
    publicJwk = toPublicJwkFields(rawPriv);
  }
  if (!publicJwk) {
    const exported = createPublicKey(privateKeyObj).export({ format: "jwk" });
    publicJwk = toPublicJwkFields(exported);
  }
  if (!publicJwk) return null;
  return { privateKey: privateKeyObj, publicJwk };
}
function hasDpopPrivateKey(credentialOrPair) {
  if (!credentialOrPair) return false;
  const candidate = credentialOrPair.oauthContext?.dpopKeyPair ?? credentialOrPair.dpopPrivateKey ?? credentialOrPair.dpop_key_pair ?? credentialOrPair;
  try {
    return resolveDpopMaterial(candidate) !== null;
  } catch {
    return false;
  }
}
function normalizeDpopKeyPair(input) {
  if (!input) return null;
  if (typeof input === "string") {
    const parsed = tryParseJson(input);
    return parsed ? normalizeDpopKeyPair(parsed) : input;
  }
  if (typeof input !== "object") return null;
  if (input.kty === "EC") {
    const copy = { ...input };
    return copy;
  }
  const privRaw = input.privateKey ?? input.privateKeyJwk ?? input.dpopPrivateKey;
  const pubRaw = input.publicKey ?? input.publicKeyJwk;
  const privParsed = typeof privRaw === "string" ? tryParseJson(privRaw) ?? privRaw : privRaw;
  const pubParsed = typeof pubRaw === "string" ? tryParseJson(pubRaw) ?? pubRaw : pubRaw;
  if (!privParsed && !pubParsed) return { ...input };
  const out = {};
  if (privParsed !== void 0) out.privateKey = privParsed;
  if (pubParsed !== void 0) out.publicKey = pubParsed;
  if (!out.publicKey && out.privateKey && typeof out.privateKey === "object") {
    const pub = toPublicJwkFields(out.privateKey);
    if (pub) out.publicKey = pub;
  }
  return out;
}
function normalizeLowS(sig) {
  if (sig.length !== 64) return sig;
  const sBuf = sig.subarray(32, 64);
  const s = BigInt("0x" + sBuf.toString("hex"));
  if (s <= P256_HALF) return sig;
  const lowS = (P256_ORDER - s).toString(16).padStart(64, "0");
  return Buffer.concat([sig.subarray(0, 32), Buffer.from(lowS, "hex")]);
}
function createDpopProof(dpopKeyPair, method, url) {
  const material = resolveDpopMaterial(dpopKeyPair);
  if (!material) {
    throw new Error("CodeArts DPoP \u79C1\u94A5\u683C\u5F0F\u65E0\u6548\uFF08\u9700\u8981 PEM \u6216 EC P-256 JWK\uFF09");
  }
  const header = { alg: "ES256", typ: "dpop+jwt", jwk: material.publicJwk };
  const payload = {
    htm: method.toUpperCase(),
    htu: url,
    iat: Math.floor(Date.now() / 1e3),
    jti: randomBytes(16).toString("hex")
  };
  const signingInput = base64url(JSON.stringify(header)) + "." + base64url(JSON.stringify(payload));
  const rawSig = cryptoSign("sha256", Buffer.from(signingInput), {
    key: material.privateKey,
    dsaEncoding: "ieee-p1363"
  });
  return signingInput + "." + base64url(normalizeLowS(rawSig));
}
function parseExpiryMs(value) {
  if (!value) return 0;
  const parsed = Date.parse(String(value));
  return Number.isFinite(parsed) ? parsed : 0;
}
function tokenToCredential(json, context = {}) {
  const cred = json?.credentials ?? {};
  const accessKeyId = String(cred.access_key_id ?? cred.AccessKeyID ?? "").trim();
  const secretAccessKey = String(cred.secret_access_key ?? cred.SecretAccessKey ?? "").trim();
  const securityToken = String(cred.security_token ?? cred.SecurityToken ?? "").trim();
  if (!accessKeyId || !secretAccessKey) {
    throw new Error("CodeArts \u4EE4\u724C\u54CD\u5E94\u7F3A\u5C11 AK/SK\uFF1A" + JSON.stringify(Object.keys(cred || {})));
  }
  return {
    accessKeyId,
    secretAccessKey,
    securityToken,
    expiresAt: parseExpiryMs(cred.expiration) || Date.now() + 2 * 60 * 60 * 1e3,
    refreshToken: String(json?.refresh_token ?? json?.RefreshToken ?? context.refreshToken ?? ""),
    userId: String(json?.user_id ?? context.userId ?? ""),
    userName: String(json?.user_name ?? context.userName ?? ""),
    domainId: String(json?.domain_id ?? context.domainId ?? ""),
    clientId: context.clientId || OAUTH_CLIENT_ID,
    loginType: "oauth-web"
  };
}
function classifyStsError(status, text) {
  let errorCode = "";
  try {
    const parsed = JSON.parse(text);
    errorCode = String(parsed?.error_code ?? parsed?.error ?? "");
  } catch {
  }
  const tokenUsed = errorCode === "STS5.1806" || /STS5\.1806/i.test(text) || /refresh[_ ]?token.*(?:already|used|consumed|rotated)/i.test(text);
  const permanent = !tokenUsed && status >= 400 && status < 500 && status !== 408 && status !== 429;
  const err = new Error("CodeArts \u4EE4\u724C\u63A5\u53E3\u8FD4\u56DE HTTP " + status + "\uFF1A" + text.slice(0, 300));
  err.status = status;
  err.errorCode = errorCode;
  err.tokenUsed = tokenUsed;
  err.permanent = permanent;
  return err;
}
async function postToken(params) {
  const url = STS_HOST + OAUTH_TOKEN_PATH;
  const fetchImpl = params.fetchImpl ?? fetch;
  let lastError;
  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      const response = await fetchImpl(url, {
        method: "POST",
        headers: {
          Accept: "application/json",
          "Content-Type": "application/x-www-form-urlencoded",
          DPoP: createDpopProof(params.dpopKeyPair, "POST", url),
          "plugin-name": OAUTH_PLUGIN_NAME,
          "plugin-version": OAUTH_PLUGIN_VERSION
        },
        body: new URLSearchParams(params.body).toString(),
        signal: params.signal ?? AbortSignal.timeout(15e3)
      });
      const text = await response.text();
      if (!response.ok) {
        const err = classifyStsError(response.status, text);
        lastError = err;
        if (err.permanent || err.tokenUsed) throw err;
        if (attempt < 2) {
          await new Promise((resolve) => setTimeout(resolve, 250 * (attempt + 1)));
          continue;
        }
        throw err;
      }
      try {
        return JSON.parse(text);
      } catch {
        throw new Error("CodeArts \u4EE4\u724C\u63A5\u53E3\u8FD4\u56DE\u975E JSON\uFF1A" + text.slice(0, 200));
      }
    } catch (error) {
      lastError = error;
      if (error?.permanent || error?.tokenUsed) throw error;
      if (attempt === 2) break;
      await new Promise((resolve) => setTimeout(resolve, 250 * (attempt + 1)));
    }
  }
  throw lastError || new Error("CodeArts \u4EE4\u724C\u63A5\u53E3\u8BF7\u6C42\u5931\u8D25");
}
async function refreshWithDpop(options) {
  const body = {
    client_id: options.clientId || OAUTH_CLIENT_ID,
    grant_type: "refresh_token",
    refresh_token: options.refreshToken
  };
  if (options.codeVerifier) {
    body.code_verifier = options.codeVerifier;
  }
  const json = await postToken({
    dpopKeyPair: options.dpopKeyPair,
    fetchImpl: options.fetchImpl,
    signal: options.signal,
    body
  });
  return tokenToCredential(json, {
    clientId: options.clientId || OAUTH_CLIENT_ID,
    refreshToken: options.refreshToken,
    userId: options.userId,
    userName: options.userName,
    domainId: options.domainId
  });
}

// src/store.ts
function safeErrorMessage(error) {
  const raw = error instanceof Error ? error.message : String(error ?? "unknown error");
  return raw.replace(/\beyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\b/g, "[redacted-jwt]").replace(/(\b(?:token|access_token|refresh_token|accessToken|refreshToken|secretAccessKey|secretKey|authorization)\s*[:=]\s*)["']?[^\s"',}]+["']?/gi, "$1[redacted]");
}
function dshRootDir() {
  return process.env.DSH_STATE_DIR || process.env.XDG_STATE_HOME || join2(homedir(), ".dsh");
}
function stateDir() {
  return join2(dshRootDir(), "dsh-connect-codearts");
}
function credentialPath() {
  return join2(stateDir(), "credential.json");
}
function accountsPath() {
  return join2(stateDir(), "accounts.json");
}
function atomicWrite(file, value, mode = 384) {
  mkdirSync2(dirname2(file), { recursive: true });
  const tmp = file + ".tmp-" + process.pid + "-" + randomUUID();
  writeFileSync2(tmp, JSON.stringify(value, null, 2), { encoding: "utf8", mode });
  renameSync(tmp, file);
}
function readJson(file, fallback) {
  try {
    return JSON.parse(readFileSync2(file, "utf8"));
  } catch {
    return fallback;
  }
}
function tokenTail(value) {
  const raw = String(value ?? "").trim();
  return raw.length > 8 ? raw.slice(-4) : raw.slice(-6);
}
function identityOf(credential) {
  const row = credential ?? {};
  if (row.id && typeof row.id === "string" && row.id.startsWith("codearts-web-")) return row.id;
  const domain = String(row.domainId ?? row.domain_id ?? "").trim();
  const user = String(row.userId ?? row.user_id ?? "").trim();
  if (domain || user) {
    return "codearts-" + domain + "-" + user;
  }
  return "codearts-ak-" + tokenTail(row.accessKeyId ?? row.access_key_id ?? row.accessKey);
}
function displayNameOf(credential) {
  if (!credential) return "";
  const name = String(credential.userName ?? credential.label ?? "").trim();
  if (name) return name;
  const tail = tokenTail(credential.accessKeyId);
  return tail ? "AK \xB7\xB7\xB7" + tail : identityOf(credential);
}
function credentialCanRefresh(credential) {
  if (!credential?.refreshToken) return false;
  if (hasDpopPrivateKey(credential)) return true;
  return typeof globalThis.__codeartsHostCredentialRefresh === "function";
}
function redactCredential(credential) {
  if (!credential) return { configured: false };
  const expiresAt = credential.expiresAt || null;
  return {
    configured: true,
    identity: identityOf(credential),
    name: displayNameOf(credential),
    source: credential.source || "manual",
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
    updatedAt: credential.updatedAt ?? null
  };
}
var COOKIE_IDENTITY_NAMES = {
  maskedUser: ["masked_user", "maskeduser"],
  maskedPhone: ["masked_phone", "maskedphone"],
  sessionId: ["SessionID", "sessionid", "session_id", "cftk", "hwssosec"],
  userName: ["user_name", "username", "login_name", "loginname"],
  userId: ["user_id", "userid", "hw_user_id"],
  domainId: ["domain_id", "domainid", "hw_domain_id"]
};
function isCookieRow(value) {
  return Boolean(
    value && typeof value === "object" && typeof value.name === "string" && value.name.trim() !== "" && typeof value.value === "string" && (typeof value.domain === "string" || typeof value.hostOnly === "boolean" || typeof value.path === "string" || typeof value.expirationDate === "number")
  );
}
function parseCookieExport(input) {
  let payload = input;
  if (typeof payload === "string") {
    const text = payload.trim();
    if (!text) throw new Error("Cookie \u5BFC\u5165\u5185\u5BB9\u4E3A\u7A7A");
    try {
      payload = JSON.parse(text);
    } catch {
      payload = parseNetscapeCookies(text);
      if (!payload.length) throw new Error("Cookie JSON \u89E3\u6790\u5931\u8D25\uFF1A\u65E2\u4E0D\u662F\u5408\u6CD5 JSON\uFF0C\u4E5F\u4E0D\u662F Netscape cookies.txt");
    }
  }
  let rows = [];
  if (Array.isArray(payload)) rows = payload;
  else if (payload && Array.isArray(payload.cookies)) rows = payload.cookies;
  else if (payload && typeof payload === "object") {
    const flat = payload.name && payload.value ? [payload] : Object.entries(payload).map(([name, value]) => ({ name, value }));
    rows = flat;
  }
  const cookies = rows.filter(isCookieRow).map((row) => {
    const out = {
      name: String(row.name),
      value: String(row.value ?? ""),
      domain: String(row.domain ?? ""),
      path: String(row.path ?? "/")
    };
    if (row.secure === true) out.secure = true;
    if (row.httpOnly === true) out.httpOnly = true;
    if (typeof row.expirationDate === "number" && Number.isFinite(row.expirationDate)) out.expirationDate = row.expirationDate;
    return out;
  });
  if (cookies.length === 0) {
    throw new Error("\u672A\u8BC6\u522B\u5230 Cookie\uFF1A\u8BF7\u7C98\u8D34 Cookie-Editor / EditThisCookie \u5BFC\u51FA\u7684 JSON \u6570\u7EC4");
  }
  return cookies;
}
function parseNetscapeCookies(text) {
  const out = [];
  for (const line of text.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const parts = trimmed.split(/\t/);
    if (parts.length < 7) continue;
    const [domain, , cookiePath, secure, expiry, name, value] = parts;
    out.push({
      domain: String(domain).replace(/^#HttpOnly_/, ""),
      path: cookiePath || "/",
      secure: String(secure).toUpperCase() === "TRUE",
      expirationDate: Number(expiry) > 0 ? Number(expiry) : void 0,
      name,
      value
    });
  }
  return out;
}
function cookieValueOf(cookies, names) {
  for (const name of names) {
    const hit = cookies.find((c) => c.name.toLowerCase() === String(name).toLowerCase() && c.value !== "");
    if (hit) return hit.value;
  }
  return "";
}
function cookieIdentityOf(cookies) {
  return {
    maskedUser: cookieValueOf(cookies, COOKIE_IDENTITY_NAMES.maskedUser),
    maskedPhone: cookieValueOf(cookies, COOKIE_IDENTITY_NAMES.maskedPhone),
    sessionId: cookieValueOf(cookies, COOKIE_IDENTITY_NAMES.sessionId),
    userName: cookieValueOf(cookies, COOKIE_IDENTITY_NAMES.userName),
    userId: cookieValueOf(cookies, COOKIE_IDENTITY_NAMES.userId),
    domainId: cookieValueOf(cookies, COOKIE_IDENTITY_NAMES.domainId)
  };
}
function normalizeCookieSession(input, meta = {}) {
  const cookies = parseCookieExport(input);
  const identity = cookieIdentityOf(cookies);
  const label = identity.maskedUser || identity.userName || identity.maskedPhone || "\u7F51\u9875\u4F1A\u8BDD";
  const seed = identity.sessionId || identity.userId || identity.domainId || JSON.stringify(cookies.map((c) => c.name));
  const id = "codearts-web-" + createHash3("sha256").update(seed).digest("hex").slice(0, 12);
  return {
    id,
    accessKeyId: "",
    secretAccessKey: "",
    securityToken: "",
    refreshToken: "",
    expiresAt: 0,
    domainId: identity.domainId,
    userId: identity.userId,
    userName: label,
    loginType: "web-cookie",
    clientId: "",
    oauthContext: null,
    webCookies: cookies,
    source: meta.source || "cookie",
    needsRelogin: false,
    needsReloginReason: null,
    createdAt: Date.now(),
    updatedAt: Date.now()
  };
}
var ALIASES = {
  accessKeyId: ["access_key_id", "accesskeyid", "accesskey", "ak", "access key id", "access"],
  secretAccessKey: ["secret_access_key", "secretaccesskey", "secretkey", "sk", "secret key", "secret"],
  securityToken: ["security_token", "securitytoken", "sts", "token"],
  refreshToken: ["refresh_token", "refreshtoken"],
  expiresAt: ["expires_at", "expiration", "expiresat"],
  domainId: ["domain_id", "domainid", "domain"],
  userId: ["user_id", "userid"],
  userName: ["user_name", "username", "label"]
};
function normalizedKey(key) {
  return String(key ?? "").toLowerCase().replace(/[\s_-]/g, "");
}
function findAlias(input, aliases) {
  for (const alias of aliases) {
    const normalized = normalizedKey(alias);
    if (input[alias] !== void 0 && input[alias] !== "") return input[alias];
    const found = Object.keys(input).find((key) => normalizedKey(key) === normalized && input[key] !== "");
    if (found) return input[found];
  }
  return void 0;
}
function parseExpiry(value) {
  if (value === void 0 || value === null || value === "") return 0;
  if (typeof value === "number" && Number.isFinite(value)) return value < 1e12 ? value * 1e3 : value;
  const numeric = Number(value);
  if (Number.isFinite(numeric)) return numeric < 1e12 ? numeric * 1e3 : numeric;
  const parsed = Date.parse(String(value));
  return Number.isFinite(parsed) ? parsed : 0;
}
function normalizeCredential(input, meta = {}) {
  const row = input && typeof input === "object" ? input : String(input ?? "");
  let source = row;
  if (typeof row === "string") {
    const text = row.trim();
    if (text.startsWith("{")) {
      try {
        const parsed = JSON.parse(text);
        if (parsed && typeof parsed === "object") source = parsed;
      } catch {
      }
    }
    if (typeof source === "string") {
      const lines = text.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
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
  if (source && typeof source === "object" && source.session && typeof source.session === "object") {
    source = {
      ...source.session,
      oauthContext: source.loginContext ?? source.oauthContext ?? source.oauth_context ?? null
    };
  }
  const clientId = String(source.clientId ?? source.client_id ?? source.oauthContext?.clientId ?? "").trim();
  const rawOauth = source.oauthContext ?? source.oauth_context ?? null;
  let oauthContext = rawOauth && typeof rawOauth === "object" ? { ...rawOauth } : null;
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
    id: String(source.id || "").trim() || void 0,
    accessKeyId: String(findAlias(source, ALIASES.accessKeyId) ?? "").trim(),
    secretAccessKey: String(findAlias(source, ALIASES.secretAccessKey) ?? "").trim(),
    securityToken: String(findAlias(source, ALIASES.securityToken) ?? "").trim(),
    refreshToken: String(findAlias(source, ALIASES.refreshToken) ?? "").trim(),
    expiresAt: parseExpiry(findAlias(source, ALIASES.expiresAt)),
    domainId: String(findAlias(source, ALIASES.domainId) ?? "").trim(),
    userId: String(findAlias(source, ALIASES.userId) ?? "").trim(),
    userName: String(findAlias(source, ALIASES.userName) ?? "").trim(),
    loginType: String(source.loginType ?? source.login_type ?? ""),
    clientId: clientId || (oauthContext?.clientId ? String(oauthContext.clientId) : ""),
    oauthContext,
    source: meta.source || source.source || "manual",
    needsRelogin: false,
    needsReloginReason: null,
    createdAt: Number(source.createdAt) || Date.now(),
    updatedAt: Date.now()
  };
  credential.id = identityOf(credential);
  for (const key of ["accessKeyId", "secretAccessKey", "securityToken"]) {
    if (credential[key].length > MAX_TOKEN_LENGTH) throw new Error("CodeArts \u51ED\u636E\u5B57\u6BB5\u8D85\u8FC7 " + MAX_TOKEN_LENGTH + " \u5B57\u7B26");
  }
  if (!credential.accessKeyId || !credential.secretAccessKey) {
    throw new Error("Access Key ID and Secret Access Key are required");
  }
  return credential;
}
var dpapiMasterKeyCache = /* @__PURE__ */ new Map();
function windowsDpapiUnprotectBase64(blobB64) {
  if (process.platform !== "win32" || !blobB64) return null;
  if (!/^[A-Za-z0-9+/=]+$/.test(blobB64)) return null;
  const ps = [
    "Add-Type -AssemblyName System.Security;",
    '$blob=[Convert]::FromBase64String("' + blobB64 + '");',
    "$plain=[System.Security.Cryptography.ProtectedData]::Unprotect($blob,$null,[System.Security.Cryptography.DataProtectionScope]::CurrentUser);",
    "[Convert]::ToBase64String($plain)"
  ].join(" ");
  const out = execFileSync2("powershell.exe", ["-NoProfile", "-NonInteractive", "-Command", ps], {
    encoding: "utf8",
    windowsHide: true,
    timeout: 8e3
  }).trim();
  return out ? Buffer.from(out, "base64") : null;
}
function getElectronMasterKey(userDataDir) {
  const localStatePath = join2(userDataDir, "Local State");
  if (!existsSync(localStatePath)) return null;
  const ls = readJson(localStatePath, null);
  const encKeyB64 = ls?.os_crypt?.encrypted_key;
  if (typeof encKeyB64 !== "string" || !encKeyB64) return null;
  const cached = dpapiMasterKeyCache.get(localStatePath);
  if (cached && cached.encKeyB64 === encKeyB64) return cached.key;
  const raw = Buffer.from(encKeyB64, "base64");
  if (raw.subarray(0, 5).toString("ascii") !== "DPAPI") return null;
  const key = windowsDpapiUnprotectBase64(raw.subarray(5).toString("base64"));
  if (key && key.length === 32) {
    dpapiMasterKeyCache.set(localStatePath, { encKeyB64, key });
    return key;
  }
  return null;
}
function decryptCodeArtsSecretFile(encPath, userDataDir) {
  const b64 = readFileSync2(encPath, "utf8").trim();
  if (!b64) return null;
  const buf = Buffer.from(b64, "base64");
  if (buf.length < 20) return null;
  const magic = buf.subarray(0, 3).toString("ascii");
  if (magic === "v10" || magic === "v11") {
    const masterKey = getElectronMasterKey(userDataDir);
    if (!masterKey) return null;
    const nonce = buf.subarray(3, 15);
    const ct = buf.subarray(15, buf.length - 16);
    const tag = buf.subarray(buf.length - 16);
    const decipher = createDecipheriv("aes-256-gcm", masterKey, nonce);
    decipher.setAuthTag(tag);
    const plain = Buffer.concat([decipher.update(ct), decipher.final()]).toString("utf8");
    return JSON.parse(plain);
  }
  const plainBuf = windowsDpapiUnprotectBase64(buf.toString("base64"));
  return plainBuf ? JSON.parse(plainBuf.toString("utf8")) : null;
}
function codeArtsDesktopUserDataDirs() {
  const dirs = [];
  if (process.platform === "win32") {
    const appData = process.env.APPDATA || join2(homedir(), "AppData", "Roaming");
    dirs.push(join2(appData, "codearts"));
  } else if (process.platform === "darwin") {
    dirs.push(join2(homedir(), "Library", "Application Support", "codearts"));
  } else {
    dirs.push(join2(process.env.XDG_CONFIG_HOME || join2(homedir(), ".config"), "codearts"));
  }
  return dirs.filter((d, i) => dirs.indexOf(d) === i);
}
function desktopEncCandidatePaths() {
  const knownKeys = ["authSession:cn-north-4", "authSession:default"];
  const preferredHashes = knownKeys.map((k) => createHash3("sha256").update(k).digest("hex") + ".enc");
  const results = [];
  for (const userDataDir of codeArtsDesktopUserDataDirs()) {
    const secretDir = join2(userDataDir, "secretStorage");
    if (!existsSync(secretDir)) continue;
    let names = [];
    try {
      names = readdirSync(secretDir).filter((n) => n.endsWith(".enc"));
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
      const full = join2(secretDir, file);
      try {
        if (statSync2(full).size > 65536) continue;
      } catch {
        continue;
      }
      results.push({ file: full, userDataDir });
    }
  }
  return results;
}
function desktopJsonCandidatePaths() {
  const list = [join2(dshRootDir(), ".codearts-auth.json")];
  const homeAuth = join2(homedir(), ".dsh", ".codearts-auth.json");
  if (!list.includes(homeAuth)) list.push(homeAuth);
  return list;
}
function isLegacyDpopBugReason(reason) {
  return /OPENSSL_internal|NO_START_LINE|PKCE|DPoP|PEM routines/i.test(String(reason || ""));
}
var CodeArtsCredentialStore = class {
  constructor(options = {}) {
    this.accounts = [];
    this.activeId = "";
    this.current = null;
    this.inflightRefresh = /* @__PURE__ */ new Map();
    this.cooldownUntil = /* @__PURE__ */ new Map();
    this.usedStreak = /* @__PURE__ */ new Map();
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
      this.accounts = vault.accounts.filter((item) => item && (item.accessKeyId || item.loginType === "web-cookie"));
      this.activeId = typeof vault.activeId === "string" ? vault.activeId : "";
    } else if (legacy && legacy.accessKeyId && legacy.secretAccessKey) {
      const normalized = { ...legacy, id: legacy.id || identityOf(legacy), source: legacy.source || "manual" };
      this.accounts = [normalized];
      this.activeId = normalized.id;
      atomicWrite(accountsPath(), { activeId: this.activeId, accounts: this.accounts });
    } else {
      this.accounts = [];
      this.activeId = "";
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
    this.current = this.accounts.find((a) => (a.id || identityOf(a)) === this.activeId) || this.accounts[0] || legacy || null;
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
    return this.accounts.find((a) => (a.id || identityOf(a)) === accountId) || null;
  }
  getActiveId() {
    return this.activeId || (this.current ? identityOf(this.current) : "");
  }
  listAccounts() {
    const active = this.getActiveId();
    return this.accounts.map((acc) => {
      const id = acc.id || identityOf(acc);
      const expiresAt = acc.expiresAt || null;
      return {
        id,
        label: displayNameOf(acc),
        source: acc.source || "manual",
        accessKeyTail: tokenTail(acc.accessKeyId),
        domainId: acc.domainId || "",
        userId: acc.userId || "",
        userName: acc.userName || "",
        expiresAt: expiresAt || void 0,
        expired: Boolean(expiresAt && expiresAt <= Date.now()),
        canRefresh: this.canRefresh(acc),
        hasDpop: hasDpopPrivateKey(acc),
        hasPkce: Boolean(acc.oauthContext?.pkcePair?.codeVerifier),
        loginType: acc.loginType || void 0,
        hasWebCookies: Array.isArray(acc.webCookies) && acc.webCookies.length > 0,
        cookieCount: Array.isArray(acc.webCookies) ? acc.webCookies.length : 0,
        needsRelogin: Boolean(acc.needsRelogin),
        needsReloginReason: acc.needsReloginReason ?? null,
        lastRefreshAt: acc.lastRefreshAt ?? null,
        lastRefreshError: acc.lastRefreshError ?? null,
        refreshCooldownUntil: this.cooldownUntil.get(id) ?? null,
        usedStreak: this.usedStreak.get(id) ?? 0,
        updatedAt: acc.updatedAt || void 0,
        current: id === active
      };
    });
  }
  set(input, meta = {}) {
    const credential = normalizeCredential(input, meta);
    const id = credential.id || identityOf(credential);
    credential.id = id;
    const idx = this.accounts.findIndex((a) => (a.id || identityOf(a)) === id);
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
    if (info.userName && (!acc.userName || acc.userName.startsWith("AK "))) acc.userName = String(info.userName).trim();
    const nextId = identityOf(acc);
    if (nextId !== prevId) {
      const dupIdx = this.accounts.findIndex((a) => (a.id || identityOf(a)) === nextId && a !== acc);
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
    this.current = this.accounts.find((a) => (a.id || identityOf(a)) === this.activeId) || this.current;
    this.persistAll();
    return redactCredential(acc);
  }
  /**
   * 保存浏览器 Cookie 网页会话。与 AK/SK 账号分开存放，绝不冒充可签名账号。
   */
  setCookies(input, meta = {}) {
    const cookieSession = normalizeCookieSession(input, meta);
    const existing = this.accounts.findIndex((a) => (a.id || identityOf(a)) === cookieSession.id);
    if (existing >= 0) {
      cookieSession.createdAt = this.accounts[existing].createdAt || cookieSession.createdAt;
      this.accounts[existing] = cookieSession;
    } else {
      this.accounts.push(cookieSession);
    }
    this.persistAll();
    return {
      ok: true,
      kind: "web-cookie",
      identity: cookieSession.id,
      label: cookieSession.userName,
      cookieCount: cookieSession.webCookies.length,
      cookieNames: cookieSession.webCookies.map((c) => c.name),
      signingReady: false,
      message: "\u5DF2\u4FDD\u5B58\u7F51\u9875 Cookie \u4F1A\u8BDD\uFF08\u4EC5\u7528\u4E8E\u8EAB\u4EFD\u4E0E\u7F51\u9875\u4FA7\u67E5\u8BE2\uFF1B\u5BF9\u8BDD\u4ECD\u9700 AK/SK \u6216\u684C\u9762\u7AEF\u51ED\u636E\uFF09"
    };
  }
  selectAccount(id) {
    const target = this.accounts.find((a) => (a.id || identityOf(a)) === id);
    if (!target) throw new Error("\u672A\u627E\u5230\u6307\u5B9A\u7684 CodeArts \u8D26\u53F7");
    this.activeId = target.id || identityOf(target);
    this.current = target;
    this.persistAll();
    return redactCredential(target);
  }
  removeAccount(id) {
    const targetId = String(id || this.getActiveId() || "").trim();
    if (!targetId) return this.listAccounts();
    this.accounts = this.accounts.filter((a) => (a.id || identityOf(a)) !== targetId);
    this.usedStreak.delete(targetId);
    this.cooldownUntil.delete(targetId);
    if (this.activeId === targetId || !this.accounts.some((a) => (a.id || identityOf(a)) === this.activeId)) {
      this.current = this.accounts[0] || null;
      this.activeId = this.current ? this.current.id || identityOf(this.current) : "";
    } else {
      this.current = this.accounts.find((a) => (a.id || identityOf(a)) === this.activeId) || null;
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
    const usable = this.accounts.filter((a) => a && a.accessKeyId && a.secretAccessKey && a.loginType !== "web-cookie");
    if (!usable.length) return this.current?.accessKeyId ? [this.current] : [];
    const active = (this.current && this.current.accessKeyId ? this.current : null) || usable[0];
    if (!poolFailoverEnabled) return active ? [active] : [];
    const activeId = active.id || identityOf(active);
    return [active, ...usable.filter((a) => (a.id || identityOf(a)) !== activeId)];
  }
  readDesktopRawCandidates() {
    const out = [];
    for (const item of desktopEncCandidatePaths()) {
      try {
        const raw = decryptCodeArtsSecretFile(item.file, item.userDataDir);
        if (raw && typeof raw === "object") {
          out.push({ raw, key: item.file, source: "CodeArts \u684C\u9762\u7AEF (secretStorage)" });
        }
      } catch {
      }
    }
    for (const file of desktopJsonCandidatePaths()) {
      if (!existsSync(file)) continue;
      const raw = readJson(file, null);
      if (raw && typeof raw === "object") {
        out.push({ raw, key: file, source: "~/.dsh/.codearts-auth.json" });
      }
    }
    return out;
  }
  discoverDesktopCandidates() {
    const out = [];
    for (const item of this.readDesktopRawCandidates()) {
      try {
        const norm = normalizeCredential(item.raw, { source: "desktop" });
        const id = norm.id || identityOf(norm);
        const alreadyAdded = this.accounts.some((a) => (a.id || identityOf(a)) === id && a.accessKeyId === norm.accessKeyId);
        out.push({
          key: item.key,
          source: item.source,
          label: displayNameOf(norm),
          accessKeyTail: tokenTail(norm.accessKeyId),
          expiresAt: norm.expiresAt || void 0,
          expired: Boolean(norm.expiresAt && norm.expiresAt <= Date.now()),
          canRefresh: this.canRefresh(norm),
          hasDpop: hasDpopPrivateKey(norm),
          alreadyAdded
        });
      } catch {
      }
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
    const floor = Math.max(now + 6e4, minExpiresAt || currentAcc?.expiresAt || 0);
    for (const item of this.readDesktopRawCandidates()) {
      try {
        const norm = normalizeCredential(item.raw, { source: currentAcc?.source || "desktop" });
        const normId = norm.id || identityOf(norm);
        const sameId = normId === accountId;
        const sameUser = Boolean(currentAcc?.userId && norm.userId && currentAcc.userId === norm.userId);
        if (!sameId && !sameUser) continue;
        if (!(norm.expiresAt > floor)) continue;
        const idx = this.accounts.findIndex((a) => (a.id || identityOf(a)) === accountId);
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
      } catch {
      }
    }
    return null;
  }
  importDesktopAuth(candidateKey) {
    if (candidateKey) {
      if (!existsSync(candidateKey)) {
        throw new Error("\u9009\u4E2D\u7684\u672C\u673A\u51ED\u636E\u6587\u4EF6\u4E0D\u5B58\u5728\uFF1A" + candidateKey);
      }
      if (candidateKey.endsWith(".enc")) {
        const userDataDir = dirname2(dirname2(candidateKey));
        const raw2 = decryptCodeArtsSecretFile(candidateKey, userDataDir);
        if (!raw2) throw new Error("\u672A\u80FD\u89E3\u5BC6 CodeArts \u684C\u9762\u7AEF\u51ED\u636E\u6587\u4EF6");
        return this.set(raw2, { source: "desktop" });
      }
      const raw = readJson(candidateKey, null);
      if (!raw || typeof raw !== "object") throw new Error("\u672C\u673A JSON \u51ED\u636E\u6587\u4EF6\u683C\u5F0F\u65E0\u6548");
      return this.set(raw, { source: "desktop" });
    }
    for (const item of desktopEncCandidatePaths()) {
      try {
        const raw = decryptCodeArtsSecretFile(item.file, item.userDataDir);
        if (raw) return this.set(raw, { source: "desktop" });
      } catch {
      }
    }
    for (const file of desktopJsonCandidatePaths()) {
      if (!existsSync(file)) continue;
      const raw = readJson(file, null);
      if (raw && typeof raw === "object") return this.set(raw, { source: "desktop" });
    }
    throw new Error("\u672C\u673A\u672A\u68C0\u6D4B\u5230\u53EF\u7528\u7684 CodeArts \u5BA2\u6237\u7AEF\u51ED\u636E\uFF08\u5DF2\u626B\u63CF CodeArts \u684C\u9762\u7AEF secretStorage \u4E0E ~/.dsh/.codearts-auth.json\uFF09");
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
      throw new Error("CodeArts \u8D26\u53F7\u7F3A\u5C11\u53EF\u7528\u7684\u4E34\u65F6\u51ED\u636E\uFF0C\u8BF7\u91CD\u65B0\u767B\u5F55");
    }
    const id = credential.id || identityOf(credential);
    if (credential.needsRelogin) {
      const synced = this.trySyncDesktopForAccount(id, credential.expiresAt || 0);
      if (synced) return synced;
      throw new Error(credential.needsReloginReason || "CodeArts \u51ED\u636E\u9700\u8981\u91CD\u65B0\u767B\u5F55");
    }
    const now = Date.now();
    if (this.needsRefresh(REFRESH_SKEW_MS, now, credential)) {
      const cooldown = this.cooldownUntil.get(id) ?? 0;
      const stillUsable = Boolean(credential.expiresAt && credential.expiresAt > now + 3e4);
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
        if (refreshedCred && !refreshedCred.needsRelogin && refreshedCred.expiresAt > Date.now() + 3e4) {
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
    if (!targetId) throw new Error("CodeArts \u8D26\u53F7\u7F3A\u5C11\u53EF\u7528\u7684\u4E34\u65F6\u51ED\u636E\uFF0C\u8BF7\u91CD\u65B0\u767B\u5F55");
    const existingInflight = this.inflightRefresh.get(targetId);
    if (existingInflight) return existingInflight;
    const task = withRefreshLock(stateDir(), targetId, async () => {
      this.reloadFromDisk();
      let credential = this.findAccount(targetId);
      if (!credential) throw new Error("CodeArts \u8D26\u53F7\u7F3A\u5C11\u53EF\u7528\u7684\u4E34\u65F6\u51ED\u636E\uFF0C\u8BF7\u91CD\u65B0\u767B\u5F55");
      if (options.seenToken && credential.securityToken && credential.securityToken !== options.seenToken && credential.expiresAt > Date.now() + 5 * 60 * 1e3 && !credential.needsRelogin) {
        return redactCredential(credential);
      }
      if (!options.force && !this.needsRefresh(REFRESH_SKEW_MS, Date.now(), credential) && !credential.needsRelogin) {
        return redactCredential(credential);
      }
      const relogin = (reason) => {
        credential.needsRelogin = true;
        credential.needsReloginReason = reason || "CodeArts \u51ED\u636E\u7F3A\u5C11 refresh_token \u6216 DPoP \u79C1\u94A5\uFF0C\u65E0\u6CD5\u7EED\u671F\uFF0C\u8BF7\u91CD\u65B0\u767B\u5F55";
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
      if (!options.skipHost && typeof hostRefresh === "function") {
        try {
          next = await hostRefresh({ accountId: targetId });
        } catch {
          if (!directReady) relogin();
        }
      }
      if (next === void 0 && directReady) {
        try {
          next = await this.refreshFn({
            clientId: credential.clientId || credential.oauthContext?.clientId,
            refreshToken: credential.refreshToken,
            codeVerifier: credential.oauthContext?.pkcePair?.codeVerifier || void 0,
            dpopKeyPair: dpopPair,
            userId: credential.userId,
            userName: credential.userName,
            domainId: credential.domainId
          });
        } catch (err) {
          if (err?.tokenUsed) {
            this.reloadFromDisk();
            const reloaded = this.findAccount(targetId);
            if (reloaded && reloaded.refreshToken !== credential.refreshToken && reloaded.expiresAt > Date.now() + 6e4) {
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
              relogin("refresh_token \u5DF2\u88AB\u591A\u6B21\u6D88\u8D39\uFF08STS5.1806\uFF0C\u53EF\u80FD\u4E0E\u684C\u9762\u7AEF\u6216\u5176\u5B83\u5B9E\u4F8B\u5E76\u53D1\u51B2\u7A81\uFF09\uFF0C\u8BF7\u91CD\u65B0\u767B\u5F55\u6216\u91CD\u65B0\u540C\u6B65\u684C\u9762\u7AEF");
            }
            credential.lastRefreshError = "refresh_token \u5DF2\u88AB\u6D88\u8D39\uFF08\u7B2C " + streak + "/" + REFRESH_USED_MAX_STREAK + " \u6B21 STS5.1806\uFF09\uFF0C\u5DF2\u8FDB\u5165 60 \u79D2\u51B7\u5374";
            this.persistAll();
            throw new Error(credential.lastRefreshError);
          }
          if (err?.permanent) {
            const synced = this.trySyncDesktopForAccount(targetId, credential.expiresAt || 0);
            if (synced) return redactCredential(synced);
            relogin(safeErrorMessage(err));
          }
          this.cooldownUntil.set(targetId, Date.now() + REFRESH_TRANSIENT_COOLDOWN_MS);
          credential.lastRefreshError = safeErrorMessage(err);
          this.persistAll();
          throw err;
        }
      }
      if (next === void 0) relogin();
      if (typeof next === "string") {
        if (!next) throw new Error("CodeArts \u6362\u8BC1\u6CA1\u6709\u8FD4\u56DE\u65B0\u7684 access key");
        credential.securityToken = next;
        if (!credential.expiresAt || credential.expiresAt < Date.now()) {
          credential.expiresAt = Date.now() + 2 * 60 * 60 * 1e3;
        }
      } else if (next && typeof next === "object") {
        for (const key of ["accessKeyId", "secretAccessKey", "securityToken", "expiresAt", "domainId", "userId", "userName", "refreshToken"]) {
          if (next[key] !== void 0 && next[key] !== "") credential[key] = next[key];
        }
        if ("accessKeyId" in next && next.accessKeyId) {
          if (!credential.expiresAt || credential.expiresAt < Date.now()) {
            credential.expiresAt = Date.now() + 2 * 60 * 60 * 1e3;
          }
        }
      } else {
        throw new Error("CodeArts \u6362\u8BC1\u6CA1\u6709\u8FD4\u56DE\u65B0\u7684 access key");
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
      const idx = this.accounts.findIndex((a) => (a.id || identityOf(a)) === id);
      if (idx >= 0) this.accounts[idx] = credential;
      if (this.activeId === id || !this.current) this.current = credential;
      this.persistAll();
      if (typeof this.onAfterRefresh === "function") {
        try {
          await this.onAfterRefresh(credential);
        } catch {
        }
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
      if (!acc.accessKeyId || acc.loginType === "web-cookie") continue;
      if (options.skipStsRefresh) {
        if (acc.needsRelogin || this.needsRefresh(REFRESH_SKEW_MS, Date.now(), acc)) {
          const synced = this.trySyncDesktopForAccount(id, acc.expiresAt || 0);
          if (synced) results.push({ id, ok: true, action: "desktop-sync" });
        }
        continue;
      }
      if (!this.canRefresh(acc)) {
        if (acc.needsRelogin || this.needsRefresh(REFRESH_SKEW_MS, Date.now(), acc)) {
          const synced = this.trySyncDesktopForAccount(id, acc.expiresAt || 0);
          if (synced) results.push({ id, ok: true, action: "desktop-sync" });
        }
        continue;
      }
      const hardDead = acc.needsRelogin && /invalid_grant|STS5\.1804|多次消费/i.test(String(acc.needsReloginReason || ""));
      if (hardDead) {
        const synced = this.trySyncDesktopForAccount(id, acc.expiresAt || 0);
        if (synced) results.push({ id, ok: true, action: "desktop-sync" });
        continue;
      }
      const cooldown = this.cooldownUntil.get(id) ?? 0;
      if (cooldown > Date.now()) continue;
      if (acc.needsRelogin || this.needsRefresh(REFRESH_SKEW_MS, Date.now(), acc)) {
        try {
          await this.refresh(id, { force: Boolean(acc.needsRelogin) });
          results.push({ id, ok: true, action: "refreshed" });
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
};

// src/keeper.ts
function keeperStatePath() {
  return join3(stateDir(), "keeper.json");
}
function keeperLogPath() {
  return join3(stateDir(), "keeper.log");
}

// src/keeper-main.ts
function appendLog(line) {
  try {
    const file = keeperLogPath();
    mkdirSync3(dirname4(file), { recursive: true });
    appendFileSync(file, (/* @__PURE__ */ new Date()).toISOString() + " " + line + "\n", "utf8");
  } catch {
  }
}
async function runOnce(store2) {
  const beat = { pid: process.pid, lastBeatAt: Date.now(), lastError: void 0 };
  try {
    const res = await store2.reviveAndMaintainAll({ skipStsRefresh: false });
    const refreshed = res.filter((r) => r.ok && r.action === "refreshed").length;
    const failed = res.filter((r) => !r.ok);
    if (refreshed > 0 || failed.length > 0) {
      appendLog("sweep refreshed=" + refreshed + " failed=" + failed.length + (failed[0]?.error ? " err=" + failed[0].error : ""));
    }
    if (failed.length > 0 && refreshed === 0) beat.lastError = failed[0].error;
  } catch (err) {
    const msg = safeErrorMessage(err);
    beat.lastError = msg;
    appendLog("sweep error: " + msg);
  }
  try {
    atomicWrite(keeperStatePath(), beat);
  } catch {
  }
}
var store = new CodeArtsCredentialStore();
appendLog("keeper started pid=" + process.pid);
await runOnce(store);
var timer = setInterval(() => {
  void runOnce(store);
}, KEEPER_INTERVAL_MS);
process.on("SIGTERM", () => {
  clearInterval(timer);
  appendLog("keeper stopped");
  process.exit(0);
});
