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
export const WELFARE_DELIVERY_PATH = '/v1/ops/delivery?channel=IDE';
export const WELFARE_CLAIM_PATH = '/v1/ops/claim';
export const WELFARE_CONFIRM_PATH = '/v1/ops/confirm';
export const BENEFIT_CONFIG_PATH = '/api/v1/gateway/config';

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

export const WELFARE_DAY_OFFSET_MS = 8 * 60 * 60 * 1000;
export const WELFARE_MIN_GAP_MS = 10 * 60 * 1000;
export const WELFARE_MAX_ATTEMPTS = 6;
export const WELFARE_LEDGER_VERSION = 2;

export const STS_HOST = 'https://sts.cn-north-4.myhuaweicloud.com';
export const PORTAL_HOST = 'https://codearts.huaweicloud.com/portal';
export const OAUTH_CLIENT_ID = 'codearts';
export const OAUTH_PLUGIN_NAME = 'snap_AIIDE';
export const OAUTH_PLUGIN_VERSION = '5.1.0';
export const OAUTH_REDIRECT_PATH = '/oauth/callback';
export const OAUTH_TOKEN_PATH = '/v1/oauth2/tokens';
export const OAUTH_STATE_TTL_MS = 10 * 60 * 1000;
