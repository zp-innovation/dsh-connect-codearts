import { createHash, generateKeyPairSync, randomBytes, sign as cryptoSign } from 'node:crypto';
import {
  OAUTH_CLIENT_ID,
  OAUTH_PLUGIN_NAME,
  OAUTH_PLUGIN_VERSION,
  OAUTH_REDIRECT_PATH,
  OAUTH_TOKEN_PATH,
  PORTAL_HOST,
  STS_HOST,
} from './constants.js';

function base64url(input) {
  return Buffer.from(input).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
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

/** 生成 DPoP proof（typ=dpop+jwt，header 内嵌公钥 JWK）。 */
export function createDpopProof(dpopKeyPair, method, url) {
  const header = { alg: 'ES256', typ: 'dpop+jwt', jwk: dpopKeyPair.publicKey };
  const payload = {
    htm: method.toUpperCase(),
    htu: url,
    iat: Math.floor(Date.now() / 1000),
    jti: randomBytes(16).toString('hex'),
  };
  const signingInput = base64url(JSON.stringify(header)) + '.' + base64url(JSON.stringify(payload));
  const signature = cryptoSign('sha256', Buffer.from(signingInput), {
    key: dpopKeyPair.privateKey,
    dsaEncoding: 'ieee-p1363',
  });
  return signingInput + '.' + base64url(signature);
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

async function postToken(params) {
  const url = STS_HOST + OAUTH_TOKEN_PATH;
  let lastError;
  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      const response = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
          DPoP: createDpopProof(params.dpopKeyPair, 'POST', url),
        },
        body: new URLSearchParams(params.body).toString(),
      });
      const text = await response.text();
      if (!response.ok) {
        const permanent = response.status === 400 || response.status === 401 || response.status === 403;
        lastError = new Error('CodeArts 令牌接口返回 HTTP ' + response.status + '：' + text.slice(0, 300));
        lastError.permanent = permanent;
        if (permanent) throw lastError;
        continue;
      }
      try {
        return JSON.parse(text);
      } catch {
        throw new Error('CodeArts 令牌接口返回非 JSON：' + text.slice(0, 200));
      }
    } catch (error) {
      lastError = error;
      if (error?.permanent) throw error;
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

/** 用 refresh_token 续期（无需宿主能力，直接走 STS）。 */
export async function refreshWithDpop(options) {
  const json = await postToken({
    dpopKeyPair: options.dpopKeyPair,
    body: {
      client_id: options.clientId || OAUTH_CLIENT_ID,
      code_verifier: options.codeVerifier,
      grant_type: 'refresh_token',
      refresh_token: options.refreshToken,
    },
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
