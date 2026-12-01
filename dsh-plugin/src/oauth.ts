import { createHash, createPrivateKey, createPublicKey, generateKeyPairSync, randomBytes, sign as cryptoSign } from 'node:crypto';
import {
  OAUTH_CLIENT_ID,
  OAUTH_PLUGIN_NAME,
  OAUTH_PLUGIN_VERSION,
  OAUTH_REDIRECT_PATH,
  OAUTH_TOKEN_PATH,
  PORTAL_HOST,
  STS_HOST,
} from './constants.js';

const P256_ORDER = 0xffffffff00000000ffffffffffffffffbce6faada7179e84f3b9cac2fc632551n;
const P256_HALF = P256_ORDER >> 1n;

function base64url(input) {
  return Buffer.from(input).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function tryParseJson(value) {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  if (!trimmed.startsWith('{')) return null;
  try {
    const parsed = JSON.parse(trimmed);
    return parsed && typeof parsed === 'object' ? parsed : null;
  } catch {
    return null;
  }
}

function toPublicJwkFields(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const kty = String(raw.kty ?? '');
  const crv = String(raw.crv ?? '');
  const x = String(raw.x ?? '');
  const y = String(raw.y ?? '');
  if (kty !== 'EC' || !x || !y) return null;
  return { kty, crv: crv || 'P-256', x, y };
}

function isUsablePrivateJwk(raw) {
  return Boolean(raw && typeof raw === 'object' && raw.kty === 'EC' && typeof raw.d === 'string' && raw.d.length > 0);
}

/**
 * 把多种来源的 DPoP 密钥材料（PEM、JWK 对象、JWK JSON 字符串、privateKeyJwk）
 * 解析成 node:crypto 可签名的 KeyObject + 公钥 JWK。
 */
export function resolveDpopMaterial(input) {
  if (!input) return null;

  let rawPriv = null;
  let rawPub = null;

  if (typeof input === 'string') {
    const asJson = tryParseJson(input);
    if (asJson) {
      if (asJson.privateKey || asJson.privateKeyJwk || asJson.dpopPrivateKey) {
        return resolveDpopMaterial(asJson);
      }
      rawPriv = asJson;
    } else {
      rawPriv = input;
    }
  } else if (typeof input === 'object') {
    if (input.privateKey !== undefined || input.privateKeyJwk !== undefined || input.dpopPrivateKey !== undefined) {
      rawPriv = input.privateKey ?? input.privateKeyJwk ?? input.dpopPrivateKey;
      rawPub = input.publicKey ?? input.publicKeyJwk ?? null;
    } else if (isUsablePrivateJwk(input)) {
      rawPriv = input;
    }
  }

  if (!rawPriv) return null;

  if (typeof rawPriv === 'string') {
    const parsed = tryParseJson(rawPriv);
    if (parsed) rawPriv = parsed;
  }
  if (typeof rawPub === 'string') {
    const parsed = tryParseJson(rawPub);
    if (parsed) rawPub = parsed;
  }

  let privateKeyObj;
  if (typeof rawPriv === 'string') {
    if (!rawPriv.includes('PRIVATE KEY')) return null;
    privateKeyObj = createPrivateKey(rawPriv);
  } else if (isUsablePrivateJwk(rawPriv)) {
    privateKeyObj = createPrivateKey({ key: rawPriv, format: 'jwk' });
  } else {
    return null;
  }

  let publicJwk = toPublicJwkFields(rawPub);
  if (!publicJwk && isUsablePrivateJwk(rawPriv)) {
    publicJwk = toPublicJwkFields(rawPriv);
  }
  if (!publicJwk) {
    const exported = createPublicKey(privateKeyObj).export({ format: 'jwk' });
    publicJwk = toPublicJwkFields(exported);
  }
  if (!publicJwk) return null;

  return { privateKey: privateKeyObj, publicJwk };
}

/** 判断凭据或 dpopKeyPair 是否真的拥有可签名的 DPoP 私钥（PEM 或 JWK）。 */
export function hasDpopPrivateKey(credentialOrPair) {
  if (!credentialOrPair) return false;
  const candidate = credentialOrPair.oauthContext?.dpopKeyPair
    ?? credentialOrPair.dpopPrivateKey
    ?? credentialOrPair.dpop_key_pair
    ?? credentialOrPair;
  try {
    return resolveDpopMaterial(candidate) !== null;
  } catch {
    return false;
  }
}

/** 将输入里的 DPoP 密钥对尽量展开（JSON 字符串转为对象，保留 PEM 或原始 JWK 结构）。 */
export function normalizeDpopKeyPair(input) {
  if (!input) return null;
  if (typeof input === 'string') {
    const parsed = tryParseJson(input);
    return parsed ? normalizeDpopKeyPair(parsed) : input;
  }
  if (typeof input !== 'object') return null;
  if (input.kty === 'EC') {
    const copy = { ...input };
    return copy;
  }
  const privRaw = input.privateKey ?? input.privateKeyJwk ?? input.dpopPrivateKey;
  const pubRaw = input.publicKey ?? input.publicKeyJwk;
  const privParsed = typeof privRaw === 'string' ? (tryParseJson(privRaw) ?? privRaw) : privRaw;
  const pubParsed = typeof pubRaw === 'string' ? (tryParseJson(pubRaw) ?? pubRaw) : pubRaw;
  if (!privParsed && !pubParsed) return { ...input };
  const out = {};
  if (privParsed !== undefined) out.privateKey = privParsed;
  if (pubParsed !== undefined) out.publicKey = pubParsed;
  if (!out.publicKey && out.privateKey && typeof out.privateKey === 'object') {
    const pub = toPublicJwkFields(out.privateKey);
    if (pub) out.publicKey = pub;
  }
  return out;
}

function normalizeLowS(sig) {
  if (sig.length !== 64) return sig;
  const sBuf = sig.subarray(32, 64);
  const s = BigInt('0x' + sBuf.toString('hex'));
  if (s <= P256_HALF) return sig;
  const lowS = (P256_ORDER - s).toString(16).padStart(64, '0');
  return Buffer.concat([sig.subarray(0, 32), Buffer.from(lowS, 'hex')]);
}

/** PKCE S256 凭证对。 */
export function generatePkcePair() {
  const codeVerifier = base64url(randomBytes(32));
  const codeChallenge = base64url(createHash('sha256').update(codeVerifier).digest());
  return { codeVerifier, codeChallenge, codeChallengeMethod: 'S256' };
}

/** DPoP 需要的 ES256 P-256 密钥对（私钥 PEM + 公钥 JWK）。 */
export function generateDpopKeyPair() {
  const { privateKey, publicKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' });
  return {
    privateKey: privateKey.export({ format: 'pem', type: 'pkcs8' }).toString(),
    publicKey: publicKey.export({ format: 'jwk' }),
  };
}

/** 生成 DPoP proof（typ=dpop+jwt，header 内嵌公钥 JWK，兼容 PEM 与 JWK 私钥）。 */
export function createDpopProof(dpopKeyPair, method, url) {
  const material = resolveDpopMaterial(dpopKeyPair);
  if (!material) {
    throw new Error('CodeArts DPoP 私钥格式无效（需要 PEM 或 EC P-256 JWK）');
  }
  const header = { alg: 'ES256', typ: 'dpop+jwt', jwk: material.publicJwk };
  const payload = {
    htm: method.toUpperCase(),
    htu: url,
    iat: Math.floor(Date.now() / 1000),
    jti: randomBytes(16).toString('hex'),
  };
  const signingInput = base64url(JSON.stringify(header)) + '.' + base64url(JSON.stringify(payload));
  const rawSig = cryptoSign('sha256', Buffer.from(signingInput), {
    key: material.privateKey,
    dsaEncoding: 'ieee-p1363',
  });
  return signingInput + '.' + base64url(normalizeLowS(rawSig));
}

/** 授权页 URL（与 CodeArts 桌面端同构，回调由本插件接收或手工粘贴）。 */
export function buildAuthorizeUrl(options = {}) {
  const clientId = options.clientId || OAUTH_CLIENT_ID;
  const params = new URLSearchParams({
    theme: '2',
    locale: 'zh-cn',
    uri_scheme: clientId,
    client_id: clientId,
    port: String(options.port ?? 43123),
    code_challenge: options.codeChallenge,
    code_challenge_method: 'SHA-256',
    ticket_id: options.ticketId,
    'plugin-name': options.pluginName || OAUTH_PLUGIN_NAME,
    'plugin-version': options.pluginVersion || OAUTH_PLUGIN_VERSION,
  });
  return (options.portalHost || PORTAL_HOST) + '/authorize?' + params.toString();
}

function parseExpiryMs(value) {
  if (!value) return 0;
  const parsed = Date.parse(String(value));
  return Number.isFinite(parsed) ? parsed : 0;
}

/** 把 STS 令牌响应转成插件凭据字段。 */
export function tokenToCredential(json, context = {}) {
  const cred = json?.credentials ?? {};
  const accessKeyId = String(cred.access_key_id ?? cred.AccessKeyID ?? '').trim();
  const secretAccessKey = String(cred.secret_access_key ?? cred.SecretAccessKey ?? '').trim();
  const securityToken = String(cred.security_token ?? cred.SecurityToken ?? '').trim();
  if (!accessKeyId || !secretAccessKey) {
    throw new Error('CodeArts 令牌响应缺少 AK/SK：' + JSON.stringify(Object.keys(cred || {})));
  }
  return {
    accessKeyId,
    secretAccessKey,
    securityToken,
    expiresAt: parseExpiryMs(cred.expiration) || Date.now() + 2 * 60 * 60 * 1000,
    refreshToken: String(json?.refresh_token ?? json?.RefreshToken ?? context.refreshToken ?? ''),
    userId: String(json?.user_id ?? context.userId ?? ''),
    userName: String(json?.user_name ?? context.userName ?? ''),
    domainId: String(json?.domain_id ?? context.domainId ?? ''),
    clientId: context.clientId || OAUTH_CLIENT_ID,
    loginType: 'oauth-web',
  };
}

function classifyStsError(status, text) {
  let errorCode = '';
  try {
    const parsed = JSON.parse(text);
    errorCode = String(parsed?.error_code ?? parsed?.error ?? '');
  } catch {}
  const tokenUsed = errorCode === 'STS5.1806'
    || /STS5\.1806/i.test(text)
    || /refresh[_ ]?token.*(?:already|used|consumed|rotated)/i.test(text);
  const permanent = !tokenUsed && status >= 400 && status < 500 && status !== 408 && status !== 429;
  const err = new Error('CodeArts 令牌接口返回 HTTP ' + status + '：' + text.slice(0, 300));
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
        method: 'POST',
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/x-www-form-urlencoded',
          DPoP: createDpopProof(params.dpopKeyPair, 'POST', url),
          'plugin-name': OAUTH_PLUGIN_NAME,
          'plugin-version': OAUTH_PLUGIN_VERSION,
        },
        body: new URLSearchParams(params.body).toString(),
        signal: params.signal ?? AbortSignal.timeout(15000),
      });
      const text = await response.text();
      if (!response.ok) {
        const err = classifyStsError(response.status, text);
        lastError = err;
        if (err.permanent || err.tokenUsed) throw err;
        if (attempt < 2) {
          await new Promise(resolve => setTimeout(resolve, 250 * (attempt + 1)));
          continue;
        }
        throw err;
      }
      try {
        return JSON.parse(text);
      } catch {
        throw new Error('CodeArts 令牌接口返回非 JSON：' + text.slice(0, 200));
      }
    } catch (error) {
      lastError = error;
      if (error?.permanent || error?.tokenUsed) throw error;
      if (attempt === 2) break;
      await new Promise(resolve => setTimeout(resolve, 250 * (attempt + 1)));
    }
  }
  throw lastError || new Error('CodeArts 令牌接口请求失败');
}

/** 授权码换令牌（authorization_code + PKCE + DPoP）。 */
export async function exchangeAuthorizationCode(options) {
  const json = await postToken({
    dpopKeyPair: options.dpopKeyPair,
    fetchImpl: options.fetchImpl,
    signal: options.signal,
    body: {
      client_id: options.clientId || OAUTH_CLIENT_ID,
      code: options.code,
      code_verifier: options.codeVerifier,
      grant_type: 'authorization_code',
      redirect_uri: options.redirectUri || ('http://127.0.0.1:' + (options.port ?? 43123) + OAUTH_REDIRECT_PATH),
    },
  });
  return tokenToCredential(json, {
    clientId: options.clientId || OAUTH_CLIENT_ID,
    refreshToken: '',
  });
}

/** 用 refresh_token 续期（无需宿主能力，直接走 STS；codeVerifier 可选以兼容 .codearts-auth.json）。 */
export async function refreshWithDpop(options) {
  const body = {
    client_id: options.clientId || OAUTH_CLIENT_ID,
    grant_type: 'refresh_token',
    refresh_token: options.refreshToken,
  };
  if (options.codeVerifier) {
    body.code_verifier = options.codeVerifier;
  }
  const json = await postToken({
    dpopKeyPair: options.dpopKeyPair,
    fetchImpl: options.fetchImpl,
    signal: options.signal,
    body,
  });
  return tokenToCredential(json, {
    clientId: options.clientId || OAUTH_CLIENT_ID,
    refreshToken: options.refreshToken,
    userId: options.userId,
    userName: options.userName,
    domainId: options.domainId,
  });
}

/** 从回调地址（完整 URL 或裸 code）里取出授权码。 */
export function extractCodeFromCallback(input) {
  const raw = String(input ?? '').trim();
  if (!raw) throw new Error('回调地址为空');
  if (!/^https?:\/\//i.test(raw) && !raw.includes('code=')) {
    if (/^[A-Za-z0-9._~-]{8,}$/.test(raw)) return raw;
    throw new Error('未识别到授权码：请粘贴浏览器地址栏里的完整回调地址');
  }
  let url;
  try {
    url = new URL(raw);
  } catch {
    throw new Error('回调地址不是合法 URL');
  }
  const code = url.searchParams.get('code');
  if (!code) {
    const error = url.searchParams.get('error');
    if (error) throw new Error('CodeArts 授权被拒绝：' + error + ' ' + (url.searchParams.get('error_description') ?? ''));
    throw new Error('回调地址里没有 code 参数');
  }
  return code;
}

function cookieHeaderOf(cookies) {
  return cookies.map(cookie => cookie.name + '=' + cookie.value).join('; ');
}

/**
 * 用浏览器 Cookie 直接走授权链换 code（无需浏览器留在本机）。
 * 只跟随 302，不真正落到 127.0.0.1，因此不需要监听端口。
 */
export async function authorizeWithCookies(options) {
  const authorizeUrl = buildAuthorizeUrl({
    codeChallenge: options.codeChallenge,
    ticketId: options.ticketId,
    port: options.port ?? 43123,
    clientId: options.clientId,
    portalHost: options.portalHost,
    pluginName: options.pluginName,
    pluginVersion: options.pluginVersion,
  });
  const cookieHeader = cookieHeaderOf(options.cookies);
  let current = authorizeUrl;
  for (let hop = 0; hop < 10; hop += 1) {
    const response = await fetch(current, {
      method: 'GET',
      redirect: 'manual',
      headers: {
        Cookie: cookieHeader,
        Accept: 'text/html,application/json;q=0.9',
        'User-Agent': 'CodeArts-DSH-OAuth/1.0',
      },
    });
    const location = response.headers.get('location');
    if (!location) {
      const body = (await response.text().catch(() => '')).slice(0, 200);
      throw new Error('CodeArts 授权页未跳转（HTTP ' + response.status + '）：Cookie 可能已失效' + (body ? '：' + body : ''));
    }
    const next = new URL(location, current).toString();
    if (next.includes('code=') || next.includes('error=')) {
      return { authorizeUrl, callbackUrl: next, code: extractCodeFromCallback(next) };
    }
    current = next;
  }
  throw new Error('CodeArts 授权链跳转次数过多，Cookie 可能已失效');
}
