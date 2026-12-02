import React, { useEffect, useMemo, useRef, useState } from 'react';
import { REASONING_EFFORTS, sortModelsByOrder } from '../constants.js';
import type { CodeArtsModelProbeResult, CodeArtsSnapshot } from '../types.js';

const BUDGET_PRESETS = [
  { label: '默认', value: 0 },
  { label: '64K', value: 65536 },
  { label: '128K', value: 131072 },
  { label: '200K', value: 200000 },
  { label: '256K', value: 262144 },
  { label: '512K', value: 524288 },
  { label: '1M', value: 1000000 },
];

const EFFORT_LABELS: Record<string, string> = Object.fromEntries(
  REASONING_EFFORTS.map(effort => [effort.id, effort.name]),
);

function fmtK(tokens?: number): string {
  if (!tokens || tokens <= 0) return '—';
  if (tokens >= 1000000) return (tokens / 1000000).toFixed(1).replace(/\.0$/, '') + 'M';
  if (tokens >= 1000) return Math.round(tokens / 1000) + 'K';
  return String(tokens);
}

function sameArr(a: string[], b: string[]): boolean {
  if (a.length !== b.length) return false;
  const sa = [...a].sort();
  const sb = [...b].sort();
  return sa.every((v, i) => v === sb[i]);
}

function sameOrder(a: string[], b: string[]): boolean {
  if (a.length !== b.length) return false;
  return a.every((v, i) => v === b[i]);
}

function normalizeEffortDict(d: Record<string, string>): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(d || {})) {
    const clean = String(v || '').trim().toLowerCase();
    if (clean) out[k] = clean === 'off' ? 'none' : clean;
  }
  return out;
}

function sameDict(a: Record<string, any>, b: Record<string, any>): boolean {
  const ka = Object.keys(a).filter(k => a[k] !== undefined && a[k] !== '' && a[k] !== 0).sort();
  const kb = Object.keys(b).filter(k => b[k] !== undefined && b[k] !== '' && b[k] !== 0).sort();
  if (ka.length !== kb.length) return false;
  return ka.every((k, i) => k === kb[i] && a[k] === b[k]);
}

function formatProbe(probe: CodeArtsModelProbeResult | undefined): string | null {
  if (!probe) return null;
  if (!probe.ok) return '✕ ' + (probe.error || '测试失败') + ' · ' + probe.latencyMs + ' ms';
  const parts = ['✓ 可用', probe.latencyMs + ' ms'];
  if (probe.ttftMs !== undefined) parts.push('首字 ' + probe.ttftMs + ' ms');
  if (probe.tokensPerSec !== undefined) parts.push(probe.tokensPerSec + ' tok/s');
  return parts.join(' · ');
}

function moveModelId(ids: string[], sourceId: string, targetId: string, pos: 'before' | 'after'): string[] {
  const clean = ids.filter(id => id !== sourceId);
  const idx = clean.indexOf(targetId);
  if (idx < 0) return ids;
  const insertAt = pos === 'after' ? idx + 1 : idx;
  clean.splice(insertAt, 0, sourceId);
  return clean;
}

export function ModelsPanel(props: {
  snapshot: CodeArtsSnapshot;
  apiFetch: <T = any>(path: string, init?: RequestInit) => Promise<T>;
  onUpdate: (snap: CodeArtsSnapshot) => void;
  onNotify?: (kind: 'ok' | 'error', text: string) => void;
}) {
  const { snapshot, apiFetch, onUpdate, onNotify } = props;
  const [busy, setBusy] = useState<string | undefined>();

  const defaultImgIds = snapshot.imageSelectionExplicit
    ? snapshot.capabilities.imageModelIds
    : snapshot.models.filter(m => m.vision).map(m => m.id);

  const serverOrderIds = snapshot.models.map(m => m.id);
  const [orderedIds, setOrderedIds] = useState<string[]>(serverOrderIds);
  const [visibleIds, setVisibleIds] = useState<string[]>(snapshot.visibleModelIds);
  const [imageIds, setImageIds] = useState<string[]>(defaultImgIds);
  const normalizedServerEfforts = normalizeEffortDict(snapshot.capabilities.defaultEfforts);
  const [defaultEfforts, setDefaultEfforts] = useState<Record<string, string>>(normalizedServerEfforts);
  const [contextOverrides, setContextOverrides] = useState<Record<string, number>>(snapshot.capabilities.contextOverrides);

  const dragIdRef = useRef<string | null>(null);
  const [dragId, setDragId] = useState<string | null>(null);
  const [dropTarget, setDropTarget] = useState<{ id: string; pos: 'before' | 'after' } | null>(null);

  useEffect(() => {
    setOrderedIds(snapshot.models.map(m => m.id));
  }, [snapshot.models.map(m => m.id).join(',')]);

  useEffect(() => {
    setVisibleIds(snapshot.visibleModelIds);
  }, [snapshot.visibleModelIds.join(',')]);

  useEffect(() => {
    setImageIds(
      snapshot.imageSelectionExplicit
        ? snapshot.capabilities.imageModelIds
        : snapshot.models.filter(m => m.vision).map(m => m.id),
    );
  }, [snapshot.imageSelectionExplicit, snapshot.capabilities.imageModelIds.join(','), snapshot.models.length]);

  useEffect(() => {
    setDefaultEfforts(normalizeEffortDict(snapshot.capabilities.defaultEfforts));
  }, [JSON.stringify(snapshot.capabilities.defaultEfforts)]);

  useEffect(() => {
    setContextOverrides(snapshot.capabilities.contextOverrides);
  }, [JSON.stringify(snapshot.capabilities.contextOverrides)]);

  const orderedModels = useMemo(
    () => sortModelsByOrder(snapshot.models, orderedIds),
    [snapshot.models, orderedIds],
  );

  const dirty = !sameArr(visibleIds, snapshot.visibleModelIds)
    || !sameArr(imageIds, defaultImgIds)
    || !sameDict(defaultEfforts, normalizedServerEfforts)
    || !sameDict(contextOverrides, snapshot.capabilities.contextOverrides)
    || !sameOrder(orderedIds, serverOrderIds);

  const runAction = async (tag: string, fn: () => Promise<string | void>) => {
    setBusy(tag);
    try {
      const msg = await fn();
      if (msg) onNotify?.('ok', msg);
    } catch (e) {
      onNotify?.('error', e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(undefined);
    }
  };

  const toggleVisible = (id: string) => {
    setVisibleIds(prev => (prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]));
  };

  const toggleImage = (id: string) => {
    setImageIds(prev => (prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]));
  };

  const persistOrder = async (nextOrder: string[]) => {
    setOrderedIds(nextOrder);
    await runAction('saveOrder', async () => {
      const res = await apiFetch<{ snapshot: CodeArtsSnapshot }>('/models/save', {
        method: 'POST',
        body: JSON.stringify({ modelOrder: nextOrder }),
      });
      onUpdate(res.snapshot);
      return '模型排序已保存并同步至 DSH';
    });
  };

  const clearDrag = () => {
    dragIdRef.current = null;
    setDragId(null);
    setDropTarget(null);
  };

  return (
    <section className="dsm-codearts-models" aria-label="模型">
      <div className="dsm-codearts-models-head">
        <div className="dsm-codearts-models-title-wrap">
          <h4 className="dsm-codearts-models-title">
            <span>模型目录 ({snapshot.models.length})</span>
            {dirty ? <span className="dsm-codearts-models-dirty">有未保存修改</span> : null}
          </h4>
          <p className="dsm-codearts-sub">
            三源合并（agent → builtin → benefit），id 大小写敏感 · 拖拽行可排序 · 已启用 {visibleIds.length} 个模型
          </p>
        </div>

        <div className="dsm-codearts-models-head-actions">
          <button
            type="button"
            className="dsm-codearts-btn dsm-codearts-btn-outline dsm-codearts-btn-sm"
            disabled={!!busy}
            onClick={() => runAction('refreshModels', async () => {
              const res = await apiFetch<{ snapshot: CodeArtsSnapshot }>('/models/refresh', {
                method: 'POST',
                body: JSON.stringify({}),
              });
              onUpdate(res.snapshot);
              return '已从 CodeArts 刷新模型目录';
            })}
          >
            {busy === 'refreshModels' ? '刷新中…' : '从 CodeArts 刷新'}
          </button>
          <button
            type="button"
            className="dsm-codearts-btn dsm-codearts-btn-outline dsm-codearts-btn-sm"
            disabled={!!busy || snapshot.models.length === 0}
            onClick={() => runAction('probeEnabled', async () => {
              const res = await apiFetch<{ snapshot: CodeArtsSnapshot }>('/models/probe-batch', {
                method: 'POST',
                body: JSON.stringify({ mode: 'enabled' }),
              });
              onUpdate(res.snapshot);
              return '已完成启用模型连通性测试';
            })}
          >
            {busy === 'probeEnabled' ? '测试中…' : '一键测试启用模型'}
          </button>
          <button
            type="button"
            className="dsm-codearts-btn dsm-codearts-btn-outline dsm-codearts-btn-sm"
            disabled={!!busy || snapshot.models.length === 0}
            onClick={() => runAction('speedEnabled', async () => {
              const res = await apiFetch<{ snapshot: CodeArtsSnapshot }>('/models/probe-batch', {
                method: 'POST',
                body: JSON.stringify({ mode: 'speedtest' }),
              });
              onUpdate(res.snapshot);
              return '已完成启用模型测速';
            })}
          >
            {busy === 'speedEnabled' ? '测速中…' : '一键测速启用模型'}
          </button>
        </div>
      </div>

      {snapshot.models.length === 0 ? (
        <p className="dsm-codearts-off-notice">
          {snapshot.catalogWarnings.length > 0
            ? snapshot.catalogWarnings[0]
            : '该账号没有返回任何可用模型（导入并配置凭据后可从 CodeArts 刷新真实模型目录）'}
        </p>
      ) : (
        <div
          className="dsm-codearts-model-list"
          onDragOver={e => { e.preventDefault(); }}
        >
          {orderedModels.map(model => {
            const enabled = visibleIds.includes(model.id);
            const imgOn = imageIds.includes(model.id);
            const probe = snapshot.probes[model.id];
            const probeText = formatProbe(probe);
            const budget = contextOverrides[model.id] ?? 0;
            const effort = defaultEfforts[model.id] ?? '';
            const isDragging = dragId === model.id;
            const dropClass = dropTarget?.id === model.id
              ? (dropTarget.pos === 'before' ? ' dsm-codearts-model-row-drop-before' : ' dsm-codearts-model-row-drop-after')
              : '';

            return (
              <div
                key={model.id}
                draggable={!busy}
                onDragStart={e => {
                  const target = e.target as HTMLElement | null;
                  if (target && /^(INPUT|SELECT|OPTION|TEXTAREA|BUTTON)$/.test(target.tagName)) {
                    e.preventDefault();
                    return;
                  }
                  dragIdRef.current = model.id;
                  setDragId(model.id);
                  e.dataTransfer.effectAllowed = 'move';
                  e.dataTransfer.setData('text/plain', model.id);
                }}
                onDragOver={e => {
                  e.preventDefault();
                  const sourceId = dragIdRef.current;
                  if (!sourceId || sourceId === model.id) {
                    if (dropTarget) setDropTarget(null);
                    return;
                  }
                  e.dataTransfer.dropEffect = 'move';
                  const rect = e.currentTarget.getBoundingClientRect();
                  const pos: 'before' | 'after' = e.clientY < rect.top + rect.height / 2 ? 'before' : 'after';
                  if (dropTarget?.id !== model.id || dropTarget.pos !== pos) {
                    setDropTarget({ id: model.id, pos });
                  }
                }}
                onDrop={e => {
                  e.preventDefault();
                  const sourceId = dragIdRef.current || e.dataTransfer.getData('text/plain');
                  const rect = e.currentTarget.getBoundingClientRect();
                  const pos: 'before' | 'after' = dropTarget?.id === model.id
                    ? dropTarget.pos
                    : (e.clientY < rect.top + rect.height / 2 ? 'before' : 'after');
                  clearDrag();
                  if (!sourceId || sourceId === model.id) return;
                  const nextOrder = moveModelId(orderedModels.map(m => m.id), sourceId, model.id, pos);
                  if (!sameOrder(nextOrder, orderedModels.map(m => m.id))) {
                    void persistOrder(nextOrder);
                  }
                }}
                onDragEnd={clearDrag}
                className={
                  'dsm-codearts-model-row'
                  + (enabled ? '' : ' dsm-codearts-model-row-disabled')
                  + (isDragging ? ' dsm-codearts-model-row-dragging' : '')
                  + dropClass
                }
              >
                <div className="dsm-codearts-model-head">
                  <div style={{ display: 'flex', alignItems: 'center', gap: 4, flex: 1, minWidth: 0 }}>
                    <span
                      className="dsm-codearts-drag-handle"
                      title="拖拽调整模型顺序"
                      aria-label={'拖拽排序 ' + model.name}
                    >
                      ⋮⋮
                    </span>
                    <label className="dsm-codearts-model-enabled">
                      <input
                        type="checkbox"
                        checked={enabled}
                        onChange={() => toggleVisible(model.id)}
                      />
                      <span className="dsm-codearts-model-copy">
                        <span className="dsm-codearts-model-name">
                          <span>{model.name}</span>
                          {model.name !== model.id ? (
                            <span className="dsm-codearts-code">{model.id}</span>
                          ) : null}
                        </span>
                        {model.benefit ? (
                          <span className="dsm-codearts-badge dsm-codearts-badge-amber">福利 · maas_type</span>
                        ) : (
                          <span className="dsm-codearts-badge dsm-codearts-badge-gray">{model.source}</span>
                        )}
                      </span>
                    </label>
                  </div>

                  <div className="dsm-codearts-model-controls">
                    <label className="dsm-codearts-inline-check">
                      <input
                        type="checkbox"
                        checked={imgOn}
                        onChange={() => toggleImage(model.id)}
                      />
                      <span>图片</span>
                    </label>

                    <select
                      className="dsm-codearts-context-budget"
                      value={budget}
                      aria-label={model.id + ' 上下文预算'}
                      onChange={e => {
                        const val = Number(e.target.value);
                        setContextOverrides(prev => {
                          const next = { ...prev };
                          if (val > 0) next[model.id] = val;
                          else delete next[model.id];
                          return next;
                        });
                      }}
                    >
                      {BUDGET_PRESETS.map(p => (
                        <option key={p.value} value={p.value}>上下文: {p.label}</option>
                      ))}
                    </select>

                    <select
                      className="dsm-codearts-effort-select"
                      value={effort}
                      aria-label={model.id + ' 默认推理强度'}
                      onChange={e => {
                        const val = e.target.value;
                        setDefaultEfforts(prev => {
                          const next = { ...prev };
                          if (val) next[model.id] = val;
                          else delete next[model.id];
                          return next;
                        });
                      }}
                    >
                      <option value="">推理: 默认</option>
                      {(model.efforts?.length ? model.efforts : REASONING_EFFORTS.map(effort => effort.id)).map(ef => (
                        <option key={ef} value={ef}>推理: {EFFORT_LABELS[ef] || ef}</option>
                      ))}
                    </select>

                    <button
                      type="button"
                      className="dsm-codearts-btn dsm-codearts-btn-outline dsm-codearts-btn-sm"
                      disabled={!!busy}
                      onClick={() => runAction('probe-' + model.id, async () => {
                        const res = await apiFetch<{ snapshot: CodeArtsSnapshot }>('/models/probe', {
                          method: 'POST',
                          body: JSON.stringify({ modelId: model.id, speedtest: false }),
                        });
                        onUpdate(res.snapshot);
                        const p = res.snapshot?.probes?.[model.id];
                        if (p && !p.ok) throw new Error((model.name || model.id) + ' 测试失败：' + (p.error || '未知错误'));
                        return (model.name || model.id) + (p ? ' 测试通过（' + p.latencyMs + ' ms）' : ' 测试完成');
                      })}
                    >
                      测试
                    </button>
                    <button
                      type="button"
                      className="dsm-codearts-btn dsm-codearts-btn-outline dsm-codearts-btn-sm"
                      disabled={!!busy}
                      onClick={() => runAction('speed-' + model.id, async () => {
                        const res = await apiFetch<{ snapshot: CodeArtsSnapshot }>('/models/probe', {
                          method: 'POST',
                          body: JSON.stringify({ modelId: model.id, speedtest: true }),
                        });
                        onUpdate(res.snapshot);
                        const p = res.snapshot?.probes?.[model.id];
                        if (p && !p.ok) throw new Error((model.name || model.id) + ' 测速失败：' + (p.error || '未知错误'));
                        return (model.name || model.id) + (p ? ' 测速完成（' + p.latencyMs + ' ms）' : ' 测速完成');
                      })}
                    >
                      测速
                    </button>
                  </div>
                </div>

                <div className="dsm-codearts-model-details">
                  <div className="dsm-codearts-model-meta">
                    <span>上下文 {fmtK(model.contextWindow)}</span>
                    <span>最大输出 {fmtK(model.maxTokens)}</span>
                    {model.description ? <span>{model.description}</span> : null}
                  </div>
                </div>

                {probeText ? (
                  <p className={probe?.ok ? 'dsm-codearts-probe-line dsm-codearts-probe-ok' : 'dsm-codearts-probe-line dsm-codearts-probe-bad'}>
                    {probeText}
                  </p>
                ) : null}
              </div>
            );
          })}
        </div>
      )}

      {dirty ? (
        <div className="dsm-codearts-save-bar">
          <button
            type="button"
            className="dsm-codearts-btn dsm-codearts-btn-outline"
            disabled={!!busy}
            onClick={() => {
              setOrderedIds(serverOrderIds);
              setVisibleIds(snapshot.visibleModelIds);
              setImageIds(defaultImgIds);
              setDefaultEfforts(normalizedServerEfforts);
              setContextOverrides(snapshot.capabilities.contextOverrides);
            }}
          >
            放弃修改
          </button>
          <button
            type="button"
            className="dsm-codearts-btn dsm-codearts-btn-primary"
            disabled={!!busy}
            onClick={() => runAction('saveModels', async () => {
              const res = await apiFetch<{ snapshot: CodeArtsSnapshot }>('/models/save', {
                method: 'POST',
                body: JSON.stringify({
                  modelOrder: orderedIds,
                  visibleModelIds: visibleIds,
                  imageModelIds: imageIds,
                  defaultEfforts,
                  contextOverrides,
                }),
              });
              onUpdate(res.snapshot);
              return '模型配置已保存并通知 DSH 刷新模型列表';
            })}
          >
            {busy === 'saveModels' ? '保存中…' : '保存模型配置'}
          </button>
        </div>
      ) : null}
    </section>
  );
}
