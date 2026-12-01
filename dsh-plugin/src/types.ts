export type CodeArtsTabKey = 'account' | 'models' | 'capabilities' | 'diag';

export interface CodeArtsPublicAccount {
  id: string;
  label: string;
  source: 'desktop' | 'manual' | 'host';
  accessKeyTail: string;
  domainId?: string;
  userId?: string;
  userName?: string;
  expiresAt?: number;
  expired?: boolean;
  canRefresh: boolean;
  loginType?: string;
  hasWebCookies?: boolean;
  cookieCount?: number;
  needsRelogin: boolean;
  needsReloginReason?: string | null;
  updatedAt?: number;
  current: boolean;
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

export interface CodeArtsCreditRow {
  name: string;
  remain: number;
  startAt: number | null;
  expireAt: number | null;
  total: number;
  used: number;
  unit: string;
}

export interface CodeArtsUsageSnapshot {
  available: number;
  availableView: string;
  planName: string;
  source: string;
  credits: CodeArtsCreditRow[];
  sources: Array<{ name: string; label: string; remain: number; total?: number; used?: number; expireAt?: number | null; unit?: string }>;
  wallets: Array<{ name: string; label: string; remain: number; total?: number; used?: number; expireAt?: number | null; unit?: string }>;
  subscription?: { planName?: string };
  expiring7dAmount?: number;
  nearestExpireAt?: number | null;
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
  baseUrl: string;
  apiBase: string;
  sessionOpenCapability: string;
  sessionCloseCapability: string;
  credentialRefreshCapability: string;
  shimTokenConfigured: boolean;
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
