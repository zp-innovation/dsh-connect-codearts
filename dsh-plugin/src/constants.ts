export const name = 'dsh-connect-codearts';
export const PROVIDER = 'codearts';
export const PROVIDER_DISPLAY_NAME = 'CodeArts';
export const PLUGIN_VERSION = '0.1.0';
export const ROUTE_PREFIX = '/plugins/dsh-connect-codearts';
export const LOCALE_NS = 'settings.codearts';
export const SETTINGS_SECTION_ID = 'dsh-connect-codearts';

export const SIGNING_ALGORITHM = 'SDK-HMAC-SHA256';
export const BASE_URL = 'https://snap-access.cn-north-4.myhuaweicloud.com';
export const RESOURCE_URL = 'https://opengw.developer.huaweicloud.com';
export const EMPTY_BODY_SHA256 = 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855';

export const UPSTREAM_PLUGIN_NAME = 'snap_vscode';
export const UPSTREAM_PLUGIN_VERSION = '26.9.101';
export const UPSTREAM_LANGUAGE = 'en-us';
export const CHAT_PATH = '/api/v2/chat/completions';
export const STATISTICS_PATH = '/snap-manager/v1/statistics/plugin';
export const CURRENT_USER_PATH = '/snap-manager/v1/current/user';
export const WELFARE_DELIVERY_PATH = '/v1/ops/delivery?channel=IDE';
export const WELFARE_CLAIM_PATH = '/v1/ops/claim';
export const WELFARE_CONFIRM_PATH = '/v1/ops/confirm';
export const BENEFIT_CONFIG_PATH = '/api/v1/gateway/config';

/**
 * 推理档位：上游网关（chat/completions）只认这一组字面量，
 * 传别的值会 400（ModelArts.81001 reasoning_effort must be [none, minimal, low, medium, high, xhigh, max]）。
 * 宿主会把它原样放进对话窗口的档位菜单，因此顺序 = 菜单顺序。
 */
export const REASONING_EFFORTS = [
  { id: 'none', name: '关闭' },
  { id: 'minimal', name: '最低' },
  { id: 'low', name: '低' },
  { id: 'medium', name: '中' },
  { id: 'high', name: '高' },
  { id: 'xhigh', name: '极高' },
  { id: 'max', name: '最高' },
];
export const REASONING_EFFORT_IDS = REASONING_EFFORTS.map(effort => effort.id);
export const REASONING_EFFORT_LABELS = Object.fromEntries(REASONING_EFFORTS.map(effort => [effort.id, effort.name]));

/**
 * 归一化外部传进来的档位：'off'（旧配置/pi-ai 写法）等价于上游的 'none'，
 * 大小写与连字符宽松处理，未知值返回空串（调用方回退到默认档）。
 */
export function normalizeEffortId(value) {
  const raw = String(value ?? '').trim().toLowerCase().replace(/[\s_-]+/g, '');
  if (!raw) return '';
  if (raw === 'off' || raw === 'none' || raw === 'disabled') return 'none';
  if (raw === 'xhigh' || raw === 'extrahigh') return 'xhigh';
  if (REASONING_EFFORT_IDS.includes(raw)) return raw;
  return '';
}

export const STREAM_IDLE_TIMEOUT_MS = 300000;
export const CREDIT_WINDOW_MS = 7 * 24 * 60 * 60 * 1000;
export const ESTIMATE_GUARD_MS = 60 * 1000;
export const MAX_TOKEN_LENGTH = 8192;
export const MAX_OUTPUT_TOKENS = 65536;
export const MAX_REQUEST_BYTES = 6 * 1024 * 1024;
export const MAX_RESPONSE_BYTES = 4 * 1024 * 1024;
export const MAX_CATALOG_BYTES = 16 * 1024 * 1024;
export const THINKING_RESERVE = 1024;
export const MAX_TOOL_CALLS = 64;
export const CATALOG_TTL_MS = 5 * 60 * 1000;
export const CREDIT_CACHE_TTL_MS = 10 * 60 * 1000;
export const WELFARE_CACHE_TTL_MS = 5 * 60 * 1000;
export const SNAPSHOT_MEMO_TTL_MS = 1500;

export const REFRESH_SKEW_MS = 30 * 60 * 1000;
export const KEEP_ALIVE_INTERVAL_MS = 15 * 60 * 1000;
export const KEEPER_INTERVAL_MS = 20 * 60 * 1000;
export const REFRESH_TRANSIENT_COOLDOWN_MS = 60 * 1000;
export const REFRESH_USED_MAX_STREAK = 3;
export const REFRESH_LOCK_STALE_MS = 90 * 1000;
export const DESKTOP_SYNC_TTL_MS = 10 * 1000;
export const USAGE_LEDGER_RETENTION_MS = 30 * 24 * 60 * 60 * 1000;

export const WELFARE_DAY_OFFSET_MS = 8 * 60 * 60 * 1000;
export const WELFARE_MIN_GAP_MS = 10 * 60 * 1000;
export const WELFARE_MAX_ATTEMPTS = 6;
export const WELFARE_LEDGER_VERSION = 2;

export const STS_HOST = 'https://sts.cn-north-4.myhuaweicloud.com';
export const PORTAL_HOST = 'https://codearts.huaweicloud.com/portal';
export const OAUTH_CLIENT_ID = 'codearts';
export const OAUTH_PLUGIN_NAME = 'snap_AIIDE';
export const OAUTH_PLUGIN_VERSION = '5.2.0';
export const OAUTH_REDIRECT_PATH = '/oauth/callback';
export const OAUTH_TOKEN_PATH = '/v1/oauth2/tokens';
export const OAUTH_STATE_TTL_MS = 10 * 60 * 1000;
export const POOL_FAILOVER_GAP_MS = 250;
export const POOL_AUTH_SUSPECT_COOLDOWN_MS = 10 * 1000;
export const POOL_CONCURRENCY_COOLDOWN_MS = 15 * 1000;
export const POOL_CONCURRENCY_MAX_MS = 120 * 1000;
export const POOL_RATE_LIMIT_BASE_MS = 30 * 1000;
export const POOL_RATE_LIMIT_MAX_MS = 300 * 1000;
export const POOL_OUT_OF_CREDIT_COOLDOWN_MS = 15 * 60 * 1000;
export const POOL_MODEL_BUSY_COOLDOWN_MS = 45 * 1000;
export const POOL_ERROR_BASE_MS = 3 * 1000;
export const POOL_ERROR_MAX_MS = 24 * 1000;

export function sortModelsByOrder(models, order) {
  const list = Array.isArray(models) ? [...models] : [];
  if (!Array.isArray(order) || order.length === 0) return list;
  const rank = new Map();
  for (let i = 0; i < order.length; i += 1) {
    const key = String(order[i] ?? '').trim();
    if (key && !rank.has(key)) rank.set(key, i);
  }
  if (rank.size === 0) return list;
  return list
    .map((item, idx) => ({
      item,
      idx,
      rank: rank.has(item?.id) ? rank.get(item.id) : Number.MAX_SAFE_INTEGER,
    }))
    .sort((a, b) => (a.rank !== b.rank ? a.rank - b.rank : a.idx - b.idx))
    .map(entry => entry.item);
}
