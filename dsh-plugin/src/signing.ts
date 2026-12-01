import { createHash, createHmac } from 'node:crypto';
import { EMPTY_BODY_SHA256, SIGNING_ALGORITHM } from './constants.js';

const URI_UNRESERVED = /[A-Za-z0-9\-_.!~*'()]/;
const FORM_UNRESERVED = /[A-Za-z0-9\-_.~]/;

function pct(value, unreserved) {
  let out = '';
  for (const byte of Buffer.from(String(value), 'utf8')) {
    const ch = String.fromCharCode(byte);
    if (unreserved.test(ch)) out += ch;
    else out += '%' + byte.toString(16).toUpperCase().padStart(2, '0');
  }
  return out;
}

export function sha256Hex(value) {
  return createHash('sha256').update(value).digest('hex');
}

export function hmacHex(secret, value) {
  return createHmac('sha256', secret).update(value).digest('hex');
}

export function formEncode(value) {
  let out = '';
  for (const byte of Buffer.from(String(value), 'utf8')) {
    const ch = String.fromCharCode(byte);
    if (FORM_UNRESERVED.test(ch)) out += ch;
    else if (ch === ' ') out += '+';
    else out += '%' + byte.toString(16).toUpperCase().padStart(2, '0');
  }
  return out;
}

function decode(value) {
  try { return decodeURIComponent(String(value).replace(/\+/g, ' ')); }
  catch { return String(value).replace(/\+/g, ' '); }
}

export function canonicalUriOf(url) {
  const parsed = new URL(url);
  const path = parsed.pathname || '/';
  const segments = path.split('/').map(segment => pct(decode(segment), URI_UNRESERVED));
  let out = segments.join('/');
  if (!out.startsWith('/')) out = '/' + out;
  if (!out.endsWith('/')) out += '/';
  return out;
}

export function canonicalQueryOf(url) {
  const raw = new URL(url).search.replace(/^\?/, '');
  if (!raw) return '';
  const rows = [];
  for (const part of raw.split('&')) {
    if (!part || part.includes(';')) continue;
    const eq = part.indexOf('=');
    const key = eq < 0 ? part : part.slice(0, eq);
    const value = eq < 0 ? '' : part.slice(eq + 1);
    rows.push([pct(decode(key), URI_UNRESERVED), pct(decode(value), URI_UNRESERVED)]);
  }
  rows.sort((a, b) => a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : a[1] < b[1] ? -1 : a[1] > b[1] ? 1 : 0);
  return rows.map(([key, value]) => key + '=' + value).join('&');
}

function sdkDateOf(headers) {
  const found = headers.find(([k]) => k.toLowerCase() === 'x-sdk-date');
  if (found && found[1]) return found[1];
  return new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
}

export function signRequest(method, url, headers, body, credential, includeHost = false, options = {}) {
  const out = [];
  const upsert = (key, value) => {
    const kStr = String(key);
    const vStr = String(value);
    const i = out.findIndex(([k]) => k.toLowerCase() === kStr.toLowerCase());
    if (i >= 0) out[i] = [kStr, vStr];
    else out.push([kStr, vStr]);
  };
  for (const [k, v] of headers) upsert(k, v);
  if (!options.domainless && credential.securityToken) upsert('X-Security-Token', credential.securityToken);
  if (!options.domainless && credential.domainId) upsert('X-Domain-Id', credential.domainId);
  const date = sdkDateOf(out);
  upsert('X-Sdk-Date', date);
  if (includeHost) upsert('Host', new URL(url).host);
  const bodyBytes = Buffer.isBuffer(body)
    ? body
    : Buffer.from(typeof body === 'string' ? body : JSON.stringify(body ?? {}), 'utf8');
  const verb = String(method).toUpperCase();
  const override = out.find(([k]) => k.toLowerCase() === 'x-sdk-content-sha256')?.[1];
  const payloadHash = override && String(override).length > 0
    ? String(override)
    : (verb === 'POST' || verb === 'PUT' || verb === 'PATCH' ? sha256Hex(bodyBytes) : EMPTY_BODY_SHA256);
  upsert('X-Sdk-Content-Sha256', payloadHash);
  const signed = out.map(([k]) => k.toLowerCase()).sort().join(';');
  const canonicalHeaders = out
    .slice()
    .sort((a, b) => {
      const ak = a[0].toLowerCase();
      const bk = b[0].toLowerCase();
      return ak < bk ? -1 : ak > bk ? 1 : 0;
    })
    .map(([k, v]) => k.toLowerCase() + ':' + String(v).trim().replace(/\s+/g, ' ') + '\n')
    .join('');
  const canonicalRequest = [
    verb,
    canonicalUriOf(url),
    canonicalQueryOf(url),
    canonicalHeaders,
    signed,
    payloadHash,
  ].join('\n');
  const stringToSign = [SIGNING_ALGORITHM, date, sha256Hex(canonicalRequest)].join('\n');
  const signature = hmacHex(credential.secretAccessKey, stringToSign);
  upsert(
    'Authorization',
    SIGNING_ALGORITHM + ' Access=' + credential.accessKeyId + ', SignedHeaders=' + signed + ', Signature=' + signature,
  );
  return out;
}
