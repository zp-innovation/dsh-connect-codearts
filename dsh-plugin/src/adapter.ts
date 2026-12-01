import { randomUUID } from 'node:crypto';
import { request as httpRequest } from 'node:http';
import { request as httpsRequest } from 'node:https';
import {
  CHAT_PATH,
  MAX_OUTPUT_TOKENS,
  MAX_REQUEST_BYTES,
  MAX_TOOL_CALLS,
  PLUGIN_VERSION,
  POOL_FAILOVER_GAP_MS,
  REASONING_EFFORTS,
  normalizeEffortId,
  PROVIDER,
  PROVIDER_DISPLAY_NAME,
  ROUTE_PREFIX,
  STREAM_IDLE_TIMEOUT_MS,
  THINKING_RESERVE,
  UPSTREAM_LANGUAGE,
  UPSTREAM_PLUGIN_NAME,
  UPSTREAM_PLUGIN_VERSION,
  sortModelsByOrder,
} from './constants.js';
import { sha256Hex, signRequest } from './signing.js';
import { safeErrorMessage, sessionIdentityOf } from './store.js';

function stripThinking(messages, includeCurrent = false) {
  if (!Array.isArray(messages)) return [];
  return messages.map((message, index) => {
    const copy = { ...message };
    if (includeCurrent && index === messages.length - 1) return copy;
    delete copy.reasoning_content;
    delete copy.reasoning;
    delete copy.thinking;
    if (Array.isArray(copy.content)) {
      copy.content = copy.content.filter(part => !['thinking', 'redacted_thinking'].includes(part?.type));
    }
    return copy;
  });
}

/** 与 CodeArts 官方客户端 / dsh-codearts 一致：chat_id → sha256 前 16 字节十六进制。 */
export function deriveSessionId(chatId) {
  return sha256Hex('codearts-session:' + chatId).slice(0, 32);
}

function sleepWithSignal(ms, signal) {
  if (!ms || ms <= 0) return Promise.resolve();
  if (signal?.aborted) return Promise.resolve();
  return new Promise(resolve => {
    const timer = setTimeout(() => {
      signal?.removeEventListener?.('abort', onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      clearTimeout(timer);
      resolve();
    };
    signal?.addEventListener?.('abort', onAbort, { once: true });
  });
}

function shortenToolName(name) {
  const raw = String(name ?? 'tool');
  return raw.length > 64 ? 't_' + sha256Hex(raw).slice(0, 16) : raw;
}

const HOST_ONLY_KEYS = [
  'provider',
  'credential',
  'headers',
  'signal',
  'purpose',
  'toolHistory',
  'chatId',
  'chat_id',
  'sessionId',
  'conversationId',
  'apiKey',
  'api_key',
];

function firstDefinedValue(...values) {
  for (const value of values) if (value !== undefined && value !== null) return value;
  return undefined;
}

export function buildUpstreamPayload(request, modelInfo) {
  const body = { ...(request ?? {}) };
  if (!Array.isArray(body.messages) || body.messages.length === 0) {
    throw new Error('CodeArts chat requires messages');
  }
  body.model = String(body.model ?? '').trim();
  if (!body.model) throw new Error('CodeArts chat requires a model id');
  body.messages = stripThinking(body.messages);

  // 宿主的 GenerateOptions 用 camelCase reasoningEffort，pi-ai 用 reasoning，
  // 两者都不能直接进 wire（上游只认 reasoning_effort，多余字段虽被忽略但会误导排查）。
  const rawEffort = firstDefinedValue(body.reasoning_effort, body.reasoningEffort, body.effort, body.reasoning);
  delete body.reasoningEffort;
  delete body.effort;
  delete body.reasoning;
  const off = body.enable_thinking === false;
  if (off) {
    delete body.reasoning_effort;
    delete body.enable_thinking;
  } else {
    const effort = normalizeEffortId(rawEffort);
    if (effort) body.reasoning_effort = effort;
    else delete body.reasoning_effort;
  }
  delete body.thinking_off;

  // 宿主用 maxTokens（camelCase）；上游只认 max_tokens / max_completion_tokens。
  if (body.max_tokens === undefined && body.max_completion_tokens === undefined && body.maxTokens !== undefined) {
    body.max_tokens = body.maxTokens;
  }
  delete body.maxTokens;

  // 宿主调用上下文里的控制字段一律不上 wire。
  for (const key of HOST_ONLY_KEYS) delete body[key];

  if (Array.isArray(body.tools)) {
    body.tools = body.tools.map(tool => ({
      ...tool,
      function: { ...(tool?.function ?? {}), name: shortenToolName(tool?.function?.name) },
    }));
  }
  if (body.tool_choice === 'required') body.tool_choice = 'auto';
  if (body.tool_choice?.type === 'function' && body.tool_choice?.function?.name) body.tool_choice = 'required';

  const maxKey = body.max_tokens !== undefined ? 'max_tokens' : body.max_completion_tokens !== undefined ? 'max_completion_tokens' : null;
  const max = finiteNumber(body[maxKey ?? 'max_tokens'], 0);
  if (max < 0) delete body[maxKey ?? 'max_tokens'];
  else {
    const reserve = max > 0 && max < THINKING_RESERVE ? THINKING_RESERVE : 0;
    const ceiling = Number(modelInfo?.maxOutputTokens ?? MAX_OUTPUT_TOKENS);
    body[maxKey ?? 'max_tokens'] = Math.min(MAX_OUTPUT_TOKENS, ceiling, max + reserve);
    if (maxKey === 'max_completion_tokens') delete body.max_tokens;
  }

  body.stream = true;
  body.stream_options = { ...(body.stream_options ?? {}), include_usage: true };
  return body;
}

/**
 * 直连 HTTPS 发送签名请求。
 *
 * 宿主进程里的 billion-context（bili）会劫持全局 fetch，对 SDK-HMAC-SHA256 签名请求
 * 拒绝转发（它想压缩 body，压缩会让签名失效，于是返回 signed_request_requires_resign）。
 * CodeArts 的签名覆盖 body，任何重写都必须由签名方重算，因此这里绕过 fetch，
 * 直接用 node:https 出网；请求体与签名保持逐字节一致。
 */
function openUpstreamStream(targetUrl, headerRecord, body, signal) {
  return new Promise((resolve, reject) => {
    const url = new URL(targetUrl);
    const headers = { ...headerRecord, 'content-length': String(Buffer.byteLength(body, 'utf8')) };
    const transport = url.protocol === 'http:' ? httpRequest : httpsRequest;
    const req = transport(
      {
        method: 'POST',
        protocol: url.protocol,
        hostname: url.hostname,
        port: url.port || (url.protocol === 'http:' ? 80 : 443),
        path: url.pathname + url.search,
        headers,
        ...(signal ? { signal } : {}),
      },
      res => resolve(res),
    );
    req.on('error', reject);
    req.setTimeout(STREAM_IDLE_TIMEOUT_MS, () => {
      req.destroy(new Error('CodeArts 上游连接超时'));
    });
    req.end(body);
  });
}

function readStreamText(stream, limit = 8192) {
  return new Promise(resolve => {
    const chunks = [];
    let total = 0;
    stream.on('data', chunk => {
      if (total >= limit) return;
      chunks.push(chunk);
      total += chunk.length;
    });
    stream.on('end', () => resolve(Buffer.concat(chunks).toString('utf8').slice(0, limit)));
    stream.on('error', () => resolve(Buffer.concat(chunks).toString('utf8').slice(0, limit)));
  });
}

function finiteNumber(value, fallback = 0) {
  const parsed = typeof value === 'string' ? Number(value.trim()) : Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

export class CodeArtsAdapter {
  constructor(client, options = {}) {
    this.client = client;
    this.options = options;
    this.models = [];
    this.usageLedger = options.usageLedger;
    this.pool = options.pool;
  }

  recordLedger(entry) {
    try { this.usageLedger?.record?.(entry); } catch {}
  }

  setModels(models) {
    this.models = Array.isArray(models) ? models : [];
  }

  prefs() {
    if (typeof this.options.getPreferences === 'function') {
      try {
        return this.options.getPreferences() ?? {};
      } catch {}
    }
    return {};
  }

  decorateModel(model) {
    const prefs = this.prefs();
    const imageIds = Array.isArray(prefs.imageModelIds) ? prefs.imageModelIds : [];
    const supportsImages = prefs.imageSelectionExplicit
      ? imageIds.includes(model.id)
      : Boolean(model.supportsImages);
    const rawCtx = finiteNumber(model.contextWindow, 0);
    const overrideCtx = prefs.contextOverrides?.[model.id];
    const contextWindow = typeof overrideCtx === 'number' && overrideCtx > 0
      ? (rawCtx > 0 ? Math.min(rawCtx, overrideCtx) : overrideCtx)
      : (rawCtx > 0 ? rawCtx : undefined);
    const defaultEffort = normalizeEffortId(prefs.defaultEfforts?.[model.id]);
    const maxOutputTokens = finiteNumber(model.maxOutputTokens, 0);
    return {
      id: model.id,
      name: model.name,
      provider: PROVIDER,
      description: model.description,
      // 下面三项是旧宿主字段，留给自家快照/设置页用；宿主只认 context / defaultMaxTokens / inputModalities。
      contextWindow,
      maxOutputTokens,
      supportsImages,
      supportsToolCall: model.supportsToolCall,
      source: model.source,
      benefit: model.benefit,
      credits: model.credits,
      // 宿主 normalizeModelInfo 只保留这三组能力字段：少了 reasoning，对话窗口就不出档位控件。
      ...(contextWindow > 0 ? { context: { contextWindow } } : {}),
      ...(maxOutputTokens > 0 ? { defaultMaxTokens: Math.min(maxOutputTokens, MAX_OUTPUT_TOKENS) } : {}),
      inputModalities: supportsImages ? ['text', 'image'] : ['text'],
      reasoning: {
        efforts: REASONING_EFFORTS.map(effort => ({ id: effort.id, name: effort.name })),
        ...(defaultEffort ? { defaultEffort } : {}),
      },
      ...(defaultEffort ? { defaultEffort } : {}),
    };
  }

  providerInfo(provider) {
    return { id: provider, name: PROVIDER_DISPLAY_NAME };
  }

  providerRetryPolicy() { return undefined; }
  imageRequestPricing() { return undefined; }
  imageRequestTarget(provider, model, image) { return { width: image.width, height: image.height, maxBytes: image.bytes }; }

  async listModels() {
    const prefs = this.prefs();
    if (prefs.enabled === false) return [];
    const baseList = this.client.models.filter(model => model.display_enabled !== false);
    const filtered = prefs.visibleModelsExplicit && Array.isArray(prefs.visibleModelIds)
      ? baseList.filter(model => prefs.visibleModelIds.includes(model.id))
      : baseList;
    return sortModelsByOrder(filtered, prefs.modelOrder).map(model => this.decorateModel(model));
  }

  async resolveModel(provider, model) {
    if (typeof model !== 'string' || model === '') throw new Error('model_not_found');
    const exact = this.client.models.find(row => row.id === model);
    const found = exact ?? this.client.models.find(row => row.id.toLowerCase() === model.toLowerCase());
    if (!found) throw new Error('model_not_found');
    // 上游原始行在前，装饰结果在后：否则 context/reasoning/inputModalities 与图片开关都会被原始行盖掉。
    return { provider, ...found, ...this.decorateModel(found), id: found.id, name: found.name };
  }

  async prepareCall(provider, model, signal) {
    const resolved = await this.resolveModel(provider, model, signal);
    return { model: resolved, stream: options => this.stream({ ...options, model: resolved.id }) };
  }

  async *stream(options) {
    // 多账号故障转移与轮换（参考 autoclaw / loomy）：
    // - poolFailoverEnabled=true 时按 pool.selectCandidates() 排序（healthy -> cooling -> out-of-credit -> rejected）
    // - 仅当尚未向调用方输出任何可见内容（!emittedVisible）且未被外部 abort 时才允许换号重试
    const prefs = this.prefs();
    const explicitCredential = options.credential;
    const candidates = explicitCredential
      ? [explicitCredential]
      : (this.pool
        ? this.pool.selectCandidates({ modelId: options.model, advanceCursor: options.purpose !== 'probe' })
        : this.client.store.orderedAccounts(prefs.poolFailoverEnabled === true));
    const seenAccountIds = new Set();
    let lastError;
    let attemptIndex = 0;

    for (const candidate of candidates) {
      if (options.signal?.aborted) break;
      const candidateId = candidate?.id || sessionIdentityOf(candidate);
      if (!candidateId || seenAccountIds.has(candidateId)) continue;
      seenAccountIds.add(candidateId);

      if (attemptIndex > 0) {
        this.pool?.recordFailover();
        await sleepWithSignal(POOL_FAILOVER_GAP_MS, options.signal);
        if (options.signal?.aborted) break;
      }
      attemptIndex += 1;
      this.pool?.recordAttempt(candidateId);

      let emittedVisible = false;
      try {
        for await (const chunk of this.streamOnce(options, candidate, {
          onVisible: () => { emittedVisible = true; },
        })) {
          yield chunk;
        }
        this.pool?.recordSuccess(candidateId, options.model);
        return;
      } catch (error) {
        lastError = error;
        if (options.signal?.aborted || emittedVisible) {
          throw error;
        }
        const outcome = this.pool?.recordFailure(candidateId, options.model, error, error?.statusCode);
        const message = safeErrorMessage(error);
        const credentialFailure = outcome?.kind === 'rejected'
          || outcome?.kind === 'auth-suspect'
          || /needsRelogin|refresh|STS\d|APIG\.030|invalid_grant|DPoP|签名/i.test(message);
        const mayContinue = (prefs.poolFailoverEnabled === true || credentialFailure) && seenAccountIds.size < candidates.length;
        if (!mayContinue) break;
      }
    }
    throw lastError ?? new Error('CodeArts 无可用账号');
  }

  async *streamOnce(options, candidate, hooks = {}) {
    const resolved = await this.resolveModel(PROVIDER, options.model);
    const callOptions = { ...options };
    // 对话窗口选的档位由宿主以 reasoningEffort（camelCase）传下来；没有就落到设置页的默认档。
    const requestedEffort = normalizeEffortId(firstDefinedValue(
      callOptions.reasoningEffort,
      callOptions.reasoning_effort,
      callOptions.effort,
      callOptions.reasoning,
    )) || normalizeEffortId(callOptions.enable_thinking === false ? 'none' : resolved.reasoning?.defaultEffort);
    if (requestedEffort) callOptions.reasoning_effort = requestedEffort;
    const payload = buildUpstreamPayload(callOptions, resolved);
    // 即使 candidate 自带 accessKeyId，也必须走 store.ensure() 确保即将过期的备用号完成续期；
    // 只有调用方显式传入 options.credential 时才直接使用。
    let credential = options.credential
      ? candidate
      : await this.client.store.ensure(candidate?.id);
    const accountId = credential?.id || candidate?.id || sessionIdentityOf(credential);

    for (let authAttempt = 0; authAttempt < 2; authAttempt += 1) {
      const startedAtMs = Date.now();
      const ledgerPurpose = typeof options.purpose === 'string' && options.purpose ? options.purpose : undefined;
      let ttftMs;
      let usageInfo;
      let firstChunkSeen = false;
      let sawContent = false;
      let sawDone = false;
      let emittedThisAttempt = false;
      const sessionIdentity = sessionIdentityOf(credential);
      const endpoint = this.client.baseUrl + CHAT_PATH;
      const headers = [
        ['Content-Type', 'application/json'],
        ['Accept', 'text/event-stream'],
        ['client_version', 'Vscode_' + UPSTREAM_PLUGIN_VERSION],
        ['Agent-Type', 'ChatAgent'],
        ['X-Language', UPSTREAM_LANGUAGE],
        ['is_confidential', 'false'],
        ['plugin-name', UPSTREAM_PLUGIN_NAME],
        ['plugin-version', UPSTREAM_PLUGIN_VERSION],
        ['model-id', resolved.id],
        ['model-name', resolved.name],
        ['x-model-id', resolved.id],
      ];
      if (resolved.benefit || resolved.source === 'benefit') headers.push(['maas_type', 'benefit']);
      if (this.options.stripHarnessIdentity !== false) headers.push(['user-agent', 'CodeArts-DSH/' + PLUGIN_VERSION]);

      // 会话标识：宿主若发放 session id 就用宿主的（网关侧并发槽）；纯 DSH 宿主没有
      // codearts.session.open 时，按官方客户端规则用 chat_id 派生，保证 prompt cache 亲和。
      const chatId = String(callOptions.chatId ?? callOptions.chat_id ?? callOptions.sessionId ?? callOptions.conversationId ?? '') || ('dsh-' + randomUUID());
      const hostSessionId = await this.client.openSession({ identity: sessionIdentity, model: resolved.id, chatId });
      const sessionId = hostSessionId || deriveSessionId(chatId);
      headers.push(['User-Session-Id', sessionId]);
      headers.push(['Session-Id', sessionId]);
      headers.push(['Chat-Id', chatId]);

      const body = JSON.stringify(payload);
      if (Buffer.byteLength(body, 'utf8') > MAX_REQUEST_BYTES) {
        await this.client.closeSession({ sessionId, identity: sessionIdentity });
        throw new Error('CodeArts 对话请求超过 6 MiB');
      }
      const signingHeaders = headers.filter(([key]) => !['Chat-Id', 'Session-Id', 'User-Session-Id'].includes(key));
      const signed = signRequest('POST', endpoint, signingHeaders, body, credential, false);
      const outgoingHeaders = new Headers(Object.fromEntries(signed));
      outgoingHeaders.set('User-Session-Id', sessionId);
      outgoingHeaders.set('Session-Id', sessionId);
      outgoingHeaders.set('Chat-Id', chatId);
      if (this.options.stripHarnessIdentity === false) {
        outgoingHeaders.set('user-agent', (options.headers?.['user-agent'] ?? options.headers?.['User-Agent'] ?? 'CodeArts-DSH/' + PLUGIN_VERSION));
      }
      const controller = new AbortController();
      const onExternalAbort = () => controller.abort();
      options.signal?.addEventListener?.('abort', onExternalAbort, { once: true });
      const timer = setTimeout(() => controller.abort(), STREAM_IDLE_TIMEOUT_MS);
      let response;
      let shouldRetryAuth = false;
      try {
        response = await openUpstreamStream(endpoint, Object.fromEntries(outgoingHeaders), body, controller.signal);
        const status = Number(response.statusCode ?? 0);
        if (status < 200 || status >= 300) {
          const text = safeErrorMessage(new Error(await readStreamText(response))).slice(0, 8192);
          if (
            authAttempt === 0 &&
            (status === 401 || status === 403) &&
            !options.credential &&
            typeof this.client.store?.refresh === 'function' &&
            this.client.store?.canRefresh?.(credential)
          ) {
            shouldRetryAuth = true;
          } else {
            const err = new Error('CodeArts 对话接口返回 HTTP ' + status + '：' + text);
            err.statusCode = status;
            throw err;
          }
        }
        if (!shouldRetryAuth) {
          if (/text\/html/i.test(String(response.headers['content-type'] ?? ''))) {
            throw new Error('CodeArts 上游返回了 HTML 页面');
          }
          const decoder = new TextDecoder();
          let buffer = '';
          let metadataEvents = 0;
          let metadataBytes = 0;
          for await (const value of response) {
            buffer += decoder.decode(value, { stream: true });
            const lines = buffer.split(/\r?\n/);
            buffer = lines.pop() ?? '';
            for (const line of lines) {
              if (!line.startsWith('data:')) continue;
              const raw = line.slice(5).trim();
              if (!raw) continue;
              if (raw === '[DONE]') { sawDone = true; continue; }
              let event;
              try { event = JSON.parse(raw); } catch { continue; }
              if (!firstChunkSeen) {
                firstChunkSeen = true;
                ttftMs = Math.max(1, Date.now() - startedAtMs);
              }
              if (!sawContent) {
                metadataEvents += 1;
                metadataBytes += Buffer.byteLength(raw, 'utf8');
                if (metadataEvents > 128 || metadataBytes > 64 * 1024) {
                  throw new Error('CodeArts 上游在给出内容前已发送超过 64 KiB 的元数据');
                }
              }
              const delta = event?.choices?.[0]?.delta ?? {};
              if (typeof delta.content === 'string' && delta.content) {
                sawContent = true;
                if (!emittedThisAttempt) { emittedThisAttempt = true; hooks.onVisible?.(); }
                yield { type: 'text', text: delta.content };
              }
              if (typeof delta.reasoning_content === 'string' && delta.reasoning_content) {
                sawContent = true;
                if (!emittedThisAttempt) { emittedThisAttempt = true; hooks.onVisible?.(); }
                yield { type: 'reasoning', text: delta.reasoning_content };
              }
              if (Array.isArray(delta.tool_calls)) {
                for (const call of delta.tool_calls.slice(0, MAX_TOOL_CALLS)) {
                  const args = typeof call.function?.arguments === 'string' ? call.function.arguments : '';
                  if (call.function?.name || args) {
                    sawContent = true;
                    if (!emittedThisAttempt) { emittedThisAttempt = true; hooks.onVisible?.(); }
                    yield { type: 'tool-call', id: call.id || randomUUID(), name: call.function?.name ?? '', arguments: args };
                  }
                }
              }
              if (event?.usage) {
                usageInfo = event.usage;
                yield { type: 'usage', usage: event.usage };
              }
            }
          }
          if (!sawContent) throw new Error('CodeArts 上游流结束但未返回任何内容（空回答按失败处理，以便换账号重试）');
          if (!sawDone) throw new Error('CodeArts 上游流在 [DONE] 前中断');
          return;
        }
      } catch (error) {
        const wrapped = new Error(safeErrorMessage(error));
        if (error?.statusCode !== undefined) wrapped.statusCode = error.statusCode;
        throw wrapped;
      } finally {
        clearTimeout(timer);
        options.signal?.removeEventListener?.('abort', onExternalAbort);
        try { await this.client.closeSession({ sessionId, identity: sessionIdentity }); } catch {}
        if (!shouldRetryAuth) {
          const usage = usageInfo ?? {};
          this.recordLedger({
            atMs: startedAtMs,
            accountId,
            model: resolved.id,
            ...(ledgerPurpose ? { purpose: ledgerPurpose } : {}),
            ok: sawDone && (sawContent || usageInfo != null),
            promptTokens: finiteNumber(usage.prompt_tokens, 0),
            completionTokens: finiteNumber(usage.completion_tokens, 0),
            cachedTokens: finiteNumber(usage.prompt_tokens_details?.cached_tokens, 0),
            reasoningTokens: finiteNumber(usage.completion_tokens_details?.reasoning_tokens, 0),
            ttftMs,
          });
        }
      }

      // 401/403 原地强制换证再试一次
      await this.client.store.refresh(accountId, { force: true, seenToken: credential.securityToken });
      credential = await this.client.store.ensure(accountId);
    }
  }

  async probeModel(modelId, speedtest = false) {
    const startedAt = Date.now();
    let firstTokenAt;
    let outputChars = 0;
    let completionTokens = 0;
    try {
      for await (const chunk of this.stream({
        purpose: 'probe',
        model: modelId,
        messages: [
          {
            role: 'user',
            content: speedtest
              ? 'Write numbers 1 to 30 separated by spaces on one line.'
              : 'Reply with OK.',
          },
        ],
        max_tokens: speedtest ? 128 : 16,
      })) {
        if (chunk.type === 'text' || chunk.type === 'reasoning') {
          if (firstTokenAt === undefined) firstTokenAt = Date.now();
          outputChars += String(chunk.text ?? '').length;
        }
        if (chunk.type === 'usage' && typeof chunk.usage?.completion_tokens === 'number') {
          completionTokens = chunk.usage.completion_tokens;
        }
      }
      const endedAt = Date.now();
      const latencyMs = Math.max(1, endedAt - startedAt);
      const ttftMs = firstTokenAt ? Math.max(1, firstTokenAt - startedAt) : undefined;
      const genMs = firstTokenAt && endedAt > firstTokenAt ? endedAt - firstTokenAt : latencyMs;
      const estTokens = completionTokens > 0 ? completionTokens : Math.max(1, Math.round(outputChars / 4));
      const tokensPerSec = speedtest && genMs > 0 ? Number((estTokens / (genMs / 1000)).toFixed(1)) : undefined;
      return {
        modelId,
        ok: true,
        atMs: endedAt,
        latencyMs,
        ...(ttftMs !== undefined ? { ttftMs } : {}),
        ...(tokensPerSec !== undefined ? { tokensPerSec } : {}),
        outputChars,
      };
    } catch (error) {
      return {
        modelId,
        ok: false,
        atMs: Date.now(),
        latencyMs: Math.max(1, Date.now() - startedAt),
        error: safeErrorMessage(error),
      };
    }
  }
}

export function hostIsLoopback(host) {
  if (!host) return true;
  const value = String(host).split(':')[0].toLowerCase();
  return value === 'localhost' || value === '127.0.0.1' || value === '::1' || value === '[::1]';
}

export function originIsLoopback(origin) {
  if (!origin) return true;
  try {
    const url = new URL(origin);
    return url.protocol === 'http:' && hostIsLoopback(url.hostname);
  } catch { return false; }
}

function json(res, status, value) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.end(JSON.stringify(value));
}

export async function handleLoopbackRequest(req, res, deps) {
  if (!hostIsLoopback(req.headers.host)) return json(res, 403, { error: { message: 'host_not_allowed' } });
  if (!originIsLoopback(req.headers.origin)) return json(res, 403, { error: { message: 'origin_not_allowed' } });
  const bearer = String(req.headers.authorization ?? '').replace(/^Bearer\s+/i, '');
  if (!deps.bearerToken || bearer !== deps.bearerToken) return json(res, 401, { error: { message: 'unauthorized' } });
  const url = new URL(req.url ?? '/', 'http://127.0.0.1');
  const shimBase = ROUTE_PREFIX + '/shim';
  const pathname = url.pathname.startsWith(shimBase) ? url.pathname.slice(shimBase.length) : url.pathname;
  if (pathname === '/v1/models' && req.method === 'GET') {
    const models = await deps.adapter.listModels();
    return json(res, 200, { object: 'list', data: models.map(model => ({ id: model.id, object: 'model' })) });
  }
  if (pathname !== '/v1/chat/completions' || req.method !== 'POST') return json(res, 404, { error: { message: 'not_found' } });

  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  let payload;
  try { payload = JSON.parse(Buffer.concat(chunks).toString('utf8')); }
  catch { return json(res, 400, { error: { message: 'invalid_json' } }); }

  if (payload.stream === false) {
    let content = '';
    let reasoning = '';
    const toolCalls = [];
    for await (const chunk of deps.adapter.stream(payload)) {
      if (chunk.type === 'text') content += chunk.text;
      if (chunk.type === 'reasoning') reasoning += chunk.text;
      if (chunk.type === 'tool-call') toolCalls.push(chunk);
    }
    return json(res, 200, { choices: [{ message: { role: 'assistant', content, reasoning_content: reasoning, tool_calls: toolCalls }, finish_reason: toolCalls.length ? 'tool_calls' : 'stop' }] });
  }

  res.statusCode = 200;
  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache');
  try {
    for await (const chunk of deps.adapter.stream(payload)) {
      if (chunk.type !== 'text' && chunk.type !== 'reasoning' && chunk.type !== 'tool-call') continue;
      res.write('data: ' + JSON.stringify({ choices: [{ delta: chunk }] }) + '\n\n');
    }
    res.write('data: [DONE]\n\n');
  } catch (error) {
    res.write('data: ' + JSON.stringify({ error: { message: safeErrorMessage(error) } }) + '\n\n');
  }
  res.end();
}
