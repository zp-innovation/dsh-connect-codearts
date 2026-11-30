import z from '@deepseek-ai/schemastery';
import { handleLoopbackRequest } from './adapter.js';
import { CodeArtsAdapter } from './adapter.js';
import {
  name,
  PLUGIN_VERSION,
  PROVIDER,
  PROVIDER_DISPLAY_NAME,
  ROUTE_PREFIX,
} from './constants.js';
import { CodeArtsCredentialStore, redactCredential, safeErrorMessage } from './store.js';
import { CodeArtsUpstreamClient } from './upstream.js';

export const Config = z.object({
  enabled: z.boolean().default(true).description('Enable the CodeArts provider route').volatile(),
  baseUrl: z.string().default('https://snap-access.cn-north-4.myhuaweicloud.com').description('CodeArts gateway base URL').volatile(),
  apiBase: z.string().default('https://opengw.developer.huaweicloud.com').description('CodeArts resource API base URL').volatile(),
  showComposerCredits: z.boolean().default(true).description('Show a compact credit pill when credits are available').volatile(),
  pollIntervalSec: z.number().default(300).description('Credit status poll interval in seconds').volatile(),
  stripHarnessIdentity: z.boolean().default(true).description('Avoid sending foreign agent identities to CodeArts').volatile(),
  sessionOpenCapability: z.string().default('').description('Optional host capability name used to open a CodeArts session').volatile(),
  sessionCloseCapability: z.string().default('').description('Optional host capability name used to close a CodeArts session').volatile(),
  credentialRefreshCapability: z.string().default('').description('Optional host capability name used to refresh CodeArts credentials').volatile(),
  shimToken: z.string().default('').description('Bearer token required by the loopback OpenAI-compatible shim').volatile(),
}).description('CodeArts connection settings');

export const inject = ['llm', 'settings'];
export { name };

function settingsNamespaceOf(ctx) {
  const id = ctx?.fiber?.entry?.options?.id;
  if (typeof id === 'string' && id !== '') return id;
  try {
    const row = ctx?.settings?.describe?.()?.find?.(item => String(item?.ns ?? '').includes('codearts'));
    if (row?.ns) return String(row.ns);
  } catch {}
  return name;
}

function unwrap(value) {
  if (value && typeof value === 'object' && typeof value.get === 'function') return unwrap(value.get());
  if (Array.isArray(value)) return value.map(unwrap);
  if (value && typeof value === 'object') {
    const out = {};
    for (const [key, item] of Object.entries(value)) out[key] = unwrap(item);
    return out;
  }
  return value;
}

function json(res, status, value) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.end(JSON.stringify(value));
}

async function readBody(req) {
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  if (chunks.length === 0) return {};
  return JSON.parse(Buffer.concat(chunks).toString('utf8'));
}

export async function apply(ctx, initialConfig) {
  let config = unwrap(initialConfig ?? {});
  const settingsNs = settingsNamespaceOf(ctx);
  const store = new CodeArtsCredentialStore();

  const hostCall = async (capability, params) => {
    if (typeof capability !== 'string' || capability === '') return undefined;
    const host = ctx?.host ?? ctx?.runtime ?? globalThis;
    const invoke = host?.[capability] ?? host?.call?.(capability);
    if (typeof invoke !== 'function') return undefined;
    return invoke(params ?? {});
  };
  if (config.credentialRefreshCapability) {
    globalThis.__codeartsHostCredentialRefresh = params => hostCall(config.credentialRefreshCapability, params);
  }

  const client = new CodeArtsUpstreamClient(store, {
    baseUrl: config.baseUrl,
    apiBase: config.apiBase,
    clockNow: () => Date.now(),
    sessionOpen: () => hostCall(config.sessionOpenCapability, {}),
    sessionClose: () => hostCall(config.sessionCloseCapability, {}),
  });
  const adapter = new CodeArtsAdapter(client, {
    stripHarnessIdentity: config.stripHarnessIdentity,
  });
  const disposers = [];

  try {
    await client.refreshModels();
    adapter.setModels(client.models);
  } catch {}

  const disposeHandle = handle => {
    try {
      if (typeof handle === 'function') handle();
      else handle?.dispose?.();
    } catch {}
  };

  let adapterHandle;
  if (config.enabled !== false && typeof ctx.llm?.registerAdapter === 'function') {
    adapterHandle = ctx.llm.registerAdapter([PROVIDER], adapter);
  } else if (config.enabled !== false && typeof ctx.llm?.register === 'function') {
    const dispose = ctx.llm.register(PROVIDER, adapter);
    if (typeof dispose === 'function') disposers.push(dispose);
  }
  disposers.push(() => disposeHandle(adapterHandle));

  let directoryHandle;
  if (typeof ctx.llm?.registerConfigurableProviders === 'function') {
    directoryHandle = ctx.llm.registerConfigurableProviders([{
      provider: PROVIDER,
      displayName: PROVIDER_DISPLAY_NAME,
      settingsNs,
      settingsPath: [],
      declared: false,
    }]);
  }
  disposers.push(() => disposeHandle(directoryHandle));

  let discoveryHandle;
  if (typeof ctx.llm?.registerModelDiscovery === 'function') {
    discoveryHandle = ctx.llm.registerModelDiscovery(settingsNs, async request => {
      if (config.enabled === false) return [];
      if (request?.provider && request.provider !== PROVIDER) return [];
      await client.listModels();
      return client.models.map(model => ({
        id: model.id,
        name: model.name,
        provider: PROVIDER,
        badge: model.benefit ? '福利' : undefined,
      }));
    });
  }
  disposers.push(() => disposeHandle(discoveryHandle));

  const status = () => ({
    plugin: name,
    version: PLUGIN_VERSION,
    provider: PROVIDER,
    enabled: config.enabled !== false,
    configured: Boolean(store.get()),
    credential: store.view(),
    models: client.models.map(model => model.id),
  });

  if (typeof ctx.inject === 'function') {
    const disposeWeb = ctx.inject(['webServer'], injected => {
      const server = injected.webServer;
      const register = (routePath, handler) => {
        if (typeof server?.register !== 'function') return () => {};
        try {
          return server.register({ kind: 'exact', path: routePath, handler });
        } catch (error) {
          // HMR can leave a stale exact route mounted on the old fiber. The
          // replacement registration owns the path now; keep the new handler.
          if (!/duplicate exact route/i.test(String(error?.message ?? error))) throw error;
          return () => {};
        }
      };
      const jsonHandler = fn => async (req, res) => {
        try { json(res, 200, await fn(req, res)); }
        catch (error) { json(res, 500, { error: { message: safeErrorMessage(error) } }); }
      };
      const routes = [
        [ROUTE_PREFIX + '/status', jsonHandler(() => status())],
        [ROUTE_PREFIX + '/credential', jsonHandler(async req => {
          if (req.method === 'GET') return store.view();
          return store.set(await readBody(req));
        })],
        [ROUTE_PREFIX + '/credential/refresh', jsonHandler(() => store.refresh())],
        [ROUTE_PREFIX + '/models', jsonHandler(async req => {
          const body = await readBody(req);
          client.models = await client.listModels(Boolean(body.force));
          adapter.setModels(client.models);
          return client.models;
        })],
        [ROUTE_PREFIX + '/usage', jsonHandler(() => client.usage())],
        [ROUTE_PREFIX + '/welfare', jsonHandler(async req => {
          if (req.method === 'GET') return client.welfareCampaigns();
          const body = await readBody(req);
          return client.claim(body.id);
        })],
        [ROUTE_PREFIX + '/shim/v1/models', (req, res) => handleLoopbackRequest(req, res, { adapter, bearerToken: config.shimToken || process.env.DSH_CODEARTS_SHIM_TOKEN })],
        [ROUTE_PREFIX + '/shim/v1/chat/completions', (req, res) => handleLoopbackRequest(req, res, { adapter, bearerToken: config.shimToken || process.env.DSH_CODEARTS_SHIM_TOKEN })],
      ];
      for (const [routePath, handler] of routes) disposers.push(register(routePath, handler));
      return () => {};
    });
    if (typeof disposeWeb === 'function') disposers.push(disposeWeb);
  }

  const persistPath = async ops => {
    if (typeof ctx.settings?.mutate === 'function') await ctx.settings.mutate(settingsNs, ops, undefined);
    else if (typeof ctx.settings?.set === 'function') await ctx.settings.set(settingsNs, config);
  };

  if (typeof ctx.on === 'function') {
    ctx.on('loader/volatile-update', () => {
      try {
        const live = ctx.config?.get?.(settingsNs) ?? initialConfig;
        config = { ...config, ...unwrap(live ?? {}) };
        client.setBases(config.baseUrl, config.apiBase);
        if (config.credentialRefreshCapability) {
          globalThis.__codeartsHostCredentialRefresh = params => hostCall(config.credentialRefreshCapability, params);
        }
      } catch {}
    });
    ctx.on('dispose', () => {
      for (const dispose of disposers) dispose();
      if (globalThis.__codeartsHostCredentialRefresh) delete globalThis.__codeartsHostCredentialRefresh;
    });
  }

  return;
}
