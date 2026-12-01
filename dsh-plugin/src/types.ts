export type CodeArtsTabKey = 'account' | 'models' | 'capabilities' | 'diag';
export type CodeArtsPoolStrategy = 'priority' | 'round-robin';
export type CodeArtsPoolAccountState = 'healthy' | 'cooling' | 'out-of-credit' | 'rejected';

export interface CodeArtsPublicAccount {
  id: string;
  label: string;
  source: 'desktop' | 'manual' | 'host' | 'oauth-web' | 'cookie';
  accessKeyTail: string;
  domainId?: string;
  userId?: string;
  userName?: string;
  expiresAt?: number;
  expired?: boolean;
  canRefresh: boolean;
  hasDpop?: boolean;
  hasPkce?: boolean;
  loginType?: string;
  hasWebCookies?: boolean;
  cookieCount?: number;
  needsRelogin: boolean;
  needsReloginReason?: string | null;
  lastRefreshAt?: number | null;
  lastRefreshError?: string | null;
  refreshCooldownUntil?: number | null;
  usedStreak?: number;
  updatedAt?: number;
  current: boolean;
  poolIncluded?: boolean;
  poolPriority?: number;
  poolState?: CodeArtsPoolAccountState;
  poolReason?: string | null;
  poolCooldownUntil?: number | null;
  poolFailures?: number;
  poolSuccesses?: number;
  poolLastUsedAt?: number | null;
  poolLastError?: string | null;
  expiringSoonAmount?: number;
  nearestExpireAt?: number | null;
  nearestBatchAmount?: number;
  batches?: CodeArtsCreditBatch[];
  credits?: CodeArtsUsageSnapshot;
  creditsError?: string;
}

export interface CodeArtsDesktopCandidate {
  key: string;
  source: string;
  label: string;
  accessKeyTail: string;
  expiresAt?: number;
  expired: boolean;
  canRefresh: boolean;
  hasDpop: boolean;
  alreadyAdded: boolean;
}

export interface CodeArtsCreditBatch {
  name: string;
  remain: number;
  expireAt: number;
  within7d?: boolean;
  estimated?: boolean;
  unit?: string;
}

export interface CodeArtsCreditRow {
  name: string;
  remain: number;
  startAt: number | null;
  expireAt: number | null;
  total: number;
  used: number;
  percent?: number;
  unit: string;
}

export interface CodeArtsUsageSnapshot {
  available: number;
  availableView: string;
  planName: string;
  planStatus?: 'active' | 'expired' | 'frozen' | 'unknown';
  isCreditPackage?: boolean;
  isTokenPackage?: boolean;
  totalCredit?: number;
  usedCredit?: number;
  usagePercent?: number;
  resetDate?: string;
  packageUrl?: string;
  fetchedAt?: number;
  source: string;
  credits: CodeArtsCreditRow[];
  sources: Array<{ name: string; label: string; remain: number; total?: number; used?: number; expireAt?: number | null; unit?: string }>;
  wallets: Array<{ name: string; label: string; remain: number; total?: number; used?: number; expireAt?: number | null; unit?: string }>;
  tokenQuota?: {
    usedTokens: number;
    totalTokens: number;
    remainTokens: number;
  };
  subscription?: { planName?: string; planCode?: string; resetDate?: string; status?: string };
  expiring7dAmount?: number;
  nearestExpireAt?: number | null;
  scheduleExpireAt?: number | null;
  nearestBatchAmount?: number;
  resetExpireAt?: number | null;
  batches?: CodeArtsCreditBatch[];
}

export interface CodeArtsCreditsSummary {
  totalAvailable: number;
  totalQuota: number;
  totalUsed: number;
  totalExpiring7d: number;
  nearestExpireAt: number | null;
  nearestAccountId?: string;
  nearestAccountName?: string;
  nearestBatchAmount?: number;
  scheduleNearestExpireAt?: number | null;
  scheduleNearestAccountId?: string;
  scheduleNearestAccountName?: string;
  scheduleNearestBatchAmount?: number;
  accountCount: number;
  loadedCount: number;
}

export interface CodeArtsUsageLedgerBucket {
  requests: number;
  ok: number;
  errors: number;
  promptTokens: number;
  completionTokens: number;
  cachedTokens: number;
  reasoningTokens: number;
  totalTokens: number;
  cacheHitRate: number;
}

export interface CodeArtsUsageLedgerSummary {
  today: CodeArtsUsageLedgerBucket;
  total30d: CodeArtsUsageLedgerBucket;
  byAccount: Record<string, { requests: number; totalTokens: number; cachedTokens: number; reasoningTokens: number; lastUsedAtMs: number }>;
  byModel: Array<{ model: string; requests: number; totalTokens: number; avgTtftMs?: number }>;
}

export interface CodeArtsPoolSummary {
  enabled: boolean;
  strategy: CodeArtsPoolStrategy;
  prioritizeExpiring?: boolean;
  nearestExpireAt?: number | null;
  nearestAccountId?: string;
  totalMembers: number;
  healthyCount: number;
  coolingCount: number;
  outOfCreditCount: number;
  rejectedCount: number;
  excludedCount: number;
  nextAccountId?: string;
  lastSweepAtMs?: number;
  failoverCount: number;
  rotationCount: number;
}

export interface CodeArtsKeeperStatus {
  enabled: boolean;
  alive: boolean;
  pid?: number;
  lastBeatAt?: number;
  logPath?: string;
  error?: string;
}

export interface CodeArtsPublicModel {
  id: string;
  name: string;
  source: string;
  benefit: boolean;
  contextWindow: number;
  maxTokens: number;
  vision: boolean;
  toolCall: boolean;
  reasoning: boolean;
  efforts: string[];
  defaultEffort?: string;
  description?: string;
}

export interface CodeArtsModelProbeResult {
  modelId: string;
  ok: boolean;
  atMs: number;
  latencyMs: number;
  ttftMs?: number;
  tokensPerSec?: number;
  outputChars?: number;
  error?: string;
}

export interface CodeArtsWelfareCampaign {
  campaignId: string;
  type: string;
  title: string;
  claimable: boolean;
  status: string;
  benefitAmount?: number;
  benefitUnit?: string;
}

export interface CodeArtsWelfareStatus {
  campaigns: CodeArtsWelfareCampaign[];
  campaignsError?: string;
  todayAttempts: number;
  maxAttempts: number;
  nextEligibleAtMs?: number;
  day?: string;
  lastOutcome?: string;
}

export interface CodeArtsCapabilities {
  showComposerCredits: boolean;
  composerDockPosition: 'composer' | 'dock';
  pollIntervalSec: number;
  sidebarPanelEnabled: boolean;
  iconStyle: 'color' | 'mono';
  stripHarnessIdentity: boolean;
  poolFailoverEnabled: boolean;
  poolRotationStrategy: CodeArtsPoolStrategy;
  poolPrioritizeExpiring: boolean;
  poolOrder: string[];
  poolExcludedIds: string[];
  autoClaim: boolean;
  keepAliveDaemon: boolean;
  baseUrl: string;
  apiBase: string;
  sessionOpenCapability: string;
  sessionCloseCapability: string;
  credentialRefreshCapability: string;
  shimTokenConfigured: boolean;
  modelOrder: string[];
  imageModelIds: string[];
  defaultEfforts: Record<string, string>;
  contextOverrides: Record<string, number>;
}

export interface CodeArtsSnapshot {
  plugin: string;
  version: string;
  providerId: string;
  origin: string;
  apiBase: string;
  enabled: boolean;
  status: 'signed-in' | 'signed-out' | 'error';
  activeAccountId?: string;
  activeAccountName?: string;
  accounts: CodeArtsPublicAccount[];
  desktopCandidates: CodeArtsDesktopCandidate[];
  credits?: CodeArtsUsageSnapshot;
  creditsError?: string;
  creditsSummary?: CodeArtsCreditsSummary;
  usageLedger?: CodeArtsUsageLedgerSummary;
  keeper?: CodeArtsKeeperStatus;
  pool?: CodeArtsPoolSummary;
  models: CodeArtsPublicModel[];
  visibleModelIds: string[];
  visibleModelsExplicit: boolean;
  imageSelectionExplicit: boolean;
  catalogRefreshedAtMs?: number;
  catalogWarnings: string[];
  probes: Record<string, CodeArtsModelProbeResult>;
  welfare: CodeArtsWelfareStatus;
  capabilities: CodeArtsCapabilities;
  hostCapabilities: {
    sessionOpenConfigured: boolean;
    sessionCloseConfigured: boolean;
    credentialRefreshConfigured: boolean;
  };
  recentFailures: string[];
  logs: string[];
  /** 服务端构建耗时（毫秒），仅用于验证首开速度 */
  snapshotMs?: number;
}
