window.__ModuleLoader__.load({ id: "dsh-connect-codearts", factory: (require) => { var module = { exports: {} }; var exports = module.exports;
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __export = (target, all) => {
  for (var name2 in all)
    __defProp(target, name2, { get: all[name2], enumerable: true });
};
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

// src/client/index.tsx
var index_exports = {};
__export(index_exports, {
  apply: () => apply,
  inject: () => inject,
  name: () => name
});
module.exports = __toCommonJS(index_exports);

// src/constants.ts
var PROVIDER = "codearts";
var ROUTE_PREFIX = "/plugins/dsh-connect-codearts";
var LOCALE_NS = "settings.codearts";
var SETTINGS_SECTION_ID = "dsh-connect-codearts";
var REASONING_EFFORTS = [
  { id: "none", name: "\u5173\u95ED" },
  { id: "minimal", name: "\u6700\u4F4E" },
  { id: "low", name: "\u4F4E" },
  { id: "medium", name: "\u4E2D" },
  { id: "high", name: "\u9AD8" },
  { id: "xhigh", name: "\u6781\u9AD8" },
  { id: "max", name: "\u6700\u9AD8" }
];
var REASONING_EFFORT_IDS = REASONING_EFFORTS.map((effort) => effort.id);
var REASONING_EFFORT_LABELS = Object.fromEntries(REASONING_EFFORTS.map((effort) => [effort.id, effort.name]));
var CREDIT_WINDOW_MS = 7 * 24 * 60 * 60 * 1e3;
var ESTIMATE_GUARD_MS = 60 * 1e3;
var MAX_REQUEST_BYTES = 6 * 1024 * 1024;
var MAX_RESPONSE_BYTES = 4 * 1024 * 1024;
var MAX_CATALOG_BYTES = 16 * 1024 * 1024;
var CATALOG_TTL_MS = 5 * 60 * 1e3;
var CREDIT_CACHE_TTL_MS = 10 * 60 * 1e3;
var WELFARE_CACHE_TTL_MS = 5 * 60 * 1e3;
var REFRESH_SKEW_MS = 30 * 60 * 1e3;
var KEEP_ALIVE_INTERVAL_MS = 15 * 60 * 1e3;
var KEEPER_INTERVAL_MS = 20 * 60 * 1e3;
var REFRESH_TRANSIENT_COOLDOWN_MS = 60 * 1e3;
var REFRESH_LOCK_STALE_MS = 90 * 1e3;
var DESKTOP_SYNC_TTL_MS = 10 * 1e3;
var USAGE_LEDGER_RETENTION_MS = 30 * 24 * 60 * 60 * 1e3;
var WELFARE_DAY_OFFSET_MS = 8 * 60 * 60 * 1e3;
var WELFARE_MIN_GAP_MS = 10 * 60 * 1e3;
var OAUTH_STATE_TTL_MS = 10 * 60 * 1e3;
var POOL_AUTH_SUSPECT_COOLDOWN_MS = 10 * 1e3;
var POOL_CONCURRENCY_COOLDOWN_MS = 15 * 1e3;
var POOL_CONCURRENCY_MAX_MS = 120 * 1e3;
var POOL_RATE_LIMIT_BASE_MS = 30 * 1e3;
var POOL_RATE_LIMIT_MAX_MS = 300 * 1e3;
var POOL_OUT_OF_CREDIT_COOLDOWN_MS = 15 * 60 * 1e3;
var POOL_MODEL_BUSY_COOLDOWN_MS = 45 * 1e3;
var POOL_ERROR_BASE_MS = 3 * 1e3;
var POOL_ERROR_MAX_MS = 24 * 1e3;
function sortModelsByOrder(models, order) {
  const list = Array.isArray(models) ? [...models] : [];
  if (!Array.isArray(order) || order.length === 0) return list;
  const rank = /* @__PURE__ */ new Map();
  for (let i = 0; i < order.length; i += 1) {
    const key = String(order[i] ?? "").trim();
    if (key && !rank.has(key)) rank.set(key, i);
  }
  if (rank.size === 0) return list;
  return list.map((item, idx) => ({
    item,
    idx,
    rank: rank.has(item?.id) ? rank.get(item.id) : Number.MAX_SAFE_INTEGER
  })).sort((a, b) => a.rank !== b.rank ? a.rank - b.rank : a.idx - b.idx).map((entry) => entry.item);
}

// src/client/CodeArtsCard.tsx
var import_react4 = require("react");
var import_react_dom2 = require("react-dom");

// src/client/AccountPanel.tsx
var import_react = require("react");
var import_react_dom = require("react-dom");
var import_jsx_runtime = require("react/jsx-runtime");
function formatExpire(ms) {
  if (!ms || !Number.isFinite(ms)) return "\u968F\u8BA2\u9605\u5468\u671F";
  try {
    const d = new Date(ms);
    const mm = String(d.getMonth() + 1).padStart(2, "0");
    const dd = String(d.getDate()).padStart(2, "0");
    const hh = String(d.getHours()).padStart(2, "0");
    const mi = String(d.getMinutes()).padStart(2, "0");
    return mm + "/" + dd + " " + hh + ":" + mi;
  } catch {
    return String(ms);
  }
}
function formatNum(n) {
  if (typeof n !== "number" || !Number.isFinite(n)) return "0";
  const rounded = Math.round(n * 100) / 100;
  return rounded.toLocaleString();
}
function formatCountdown(ms) {
  if (!ms || !Number.isFinite(ms)) return "";
  const diffMs = ms - Date.now();
  if (diffMs <= 0) return "\u5DF2\u8FC7\u671F";
  const mins = Math.round(diffMs / 6e4);
  if (mins < 60) return mins + " \u5206\u949F\u540E";
  const hours = diffMs / 36e5;
  if (hours < 24) return Math.round(hours * 10) / 10 + " \u5C0F\u65F6\u540E";
  const days = Math.round(hours / 24);
  return days + " \u5929\u540E";
}
function buildExpiringQueue(accounts) {
  const items = [];
  for (const acc of accounts) {
    const batches = acc.batches?.length ? acc.batches : acc.credits?.batches;
    if (batches && batches.length > 0) {
      for (let i = 0; i < batches.length; i += 1) {
        const b = batches[i];
        if (!b.expireAt || !Number.isFinite(b.expireAt) || b.remain <= 0) continue;
        items.push({
          key: acc.id + ":" + b.name + ":" + b.expireAt + ":" + i,
          accountId: acc.id,
          accountLabel: acc.label,
          accessKeyTail: acc.accessKeyTail,
          current: acc.current,
          batchName: b.name || "\u79EF\u5206\u6279\u6B21",
          remain: b.remain,
          expireAt: b.expireAt,
          within7d: Boolean(b.within7d),
          estimated: Boolean(b.estimated)
        });
      }
      continue;
    }
    const exp = acc.credits?.scheduleExpireAt ?? acc.nearestExpireAt;
    const amt = acc.nearestBatchAmount ?? acc.credits?.nearestBatchAmount ?? acc.credits?.available ?? 0;
    if (exp && Number.isFinite(exp) && amt > 0) {
      items.push({
        key: acc.id + ":fallback:" + exp,
        accountId: acc.id,
        accountLabel: acc.label,
        accessKeyTail: acc.accessKeyTail,
        current: acc.current,
        batchName: acc.credits?.planName || "\u8D26\u53F7\u79EF\u5206",
        remain: amt,
        expireAt: exp,
        within7d: Boolean(acc.expiringSoonAmount && acc.expiringSoonAmount > 0),
        estimated: false
      });
    }
  }
  items.sort((a, b) => a.expireAt - b.expireAt || b.remain - a.remain || a.accountId.localeCompare(b.accountId));
  return items;
}
function formatRelativeTtl(expiresAt) {
  if (!expiresAt || !Number.isFinite(expiresAt)) return "\u672A\u77E5";
  const diffMs = expiresAt - Date.now();
  if (diffMs <= 0) return "\u5DF2\u8FC7\u671F";
  const mins = Math.round(diffMs / 6e4);
  if (mins < 60) return mins + " \u5206\u949F\u540E";
  const hours = diffMs / 36e5;
  if (hours < 24) return Math.round(hours * 10) / 10 + " \u5C0F\u65F6\u540E";
  const days = Math.round(hours / 24);
  return days + " \u5929\u540E";
}
function buildWalletBars(credits) {
  const walletMap = new Map(credits.wallets.map((w) => [w.name, w]));
  const rowMap = new Map(credits.credits.map((r) => [r.name, r]));
  const pkg = walletMap.get("usageTotalPackageCredit");
  const basic = walletMap.get("usageBasicPackageCredit");
  const onDemand = walletMap.get("usageOnDemandPackageCredit");
  const bonus = walletMap.get("usageBonusPackageCredit");
  const basicRow = rowMap.get("\u57FA\u7840\u5305\u79EF\u5206");
  const bonusRow = rowMap.get("\u8D60\u9001\u79EF\u5206");
  const pkgRemain = pkg?.remain ?? Math.max(0, (credits.totalCredit ?? 0) - (credits.usedCredit ?? 0));
  const pkgTotal = pkg?.total ?? credits.totalCredit;
  return [
    {
      key: "usageTotalPackageCredit",
      label: "\u5957\u9910\u79EF\u5206",
      remain: pkgRemain,
      total: pkgTotal
    },
    {
      key: "usageBasicPackageCredit",
      label: "\u57FA\u7840\u5305\u79EF\u5206",
      remain: basic?.remain ?? basicRow?.remain ?? 0,
      total: basic?.total ?? basicRow?.total
    },
    {
      key: "usageOnDemandPackageCredit",
      label: "\u6309\u9700\u4ED8\u8D39\u79EF\u5206",
      remain: onDemand?.remain ?? 0,
      total: onDemand?.total
    },
    {
      key: "usageBonusPackageCredit",
      label: "\u8D60\u9001\u79EF\u5206",
      remain: bonus?.remain ?? bonusRow?.remain ?? 0,
      total: bonus?.total ?? bonusRow?.total
    }
  ];
}
function accountStatusBadge(acc) {
  if (acc.needsRelogin) {
    return {
      cls: "dsm-codearts-badge dsm-codearts-badge-red",
      text: "\u25CF \u9700\u91CD\u767B",
      title: acc.needsReloginReason || acc.lastRefreshError || void 0
    };
  }
  if (acc.refreshCooldownUntil && acc.refreshCooldownUntil > Date.now()) {
    return {
      cls: "dsm-codearts-badge dsm-codearts-badge-amber",
      text: "\u25CF \u51B7\u5374\u4E2D",
      title: acc.lastRefreshError || void 0
    };
  }
  if (acc.expired) {
    return {
      cls: "dsm-codearts-badge dsm-codearts-badge-amber",
      text: "\u25CF \u5DF2\u8FC7\u671F",
      title: acc.lastRefreshError || void 0
    };
  }
  return {
    cls: "dsm-codearts-badge dsm-codearts-badge-green",
    text: "\u25CF \u6B63\u5E38"
  };
}
function poolStateBadge(acc) {
  if (acc.poolIncluded === false) {
    return { cls: "dsm-codearts-badge dsm-codearts-badge-gray", text: "\u5DF2\u79FB\u51FA\u6C60", title: "\u4E0D\u53C2\u4E0E\u81EA\u52A8\u6545\u969C\u8F6C\u79FB\u6216\u8F6E\u6362" };
  }
  if (!acc.poolState) return null;
  if (acc.poolState === "healthy") {
    return { cls: "dsm-codearts-badge dsm-codearts-badge-green", text: "\u6C60:\u53EF\u7528", title: acc.poolSuccesses ? "\u6210\u529F " + acc.poolSuccesses + " \u6B21" : void 0 };
  }
  if (acc.poolState === "cooling") {
    const leftSec = acc.poolCooldownUntil ? Math.max(1, Math.ceil((acc.poolCooldownUntil - Date.now()) / 1e3)) : 0;
    return {
      cls: "dsm-codearts-badge dsm-codearts-badge-amber",
      text: "\u6C60:\u51B7\u5374" + (leftSec > 0 ? " " + leftSec + "s" : ""),
      title: acc.poolReason || acc.poolLastError || void 0
    };
  }
  if (acc.poolState === "out-of-credit") {
    return { cls: "dsm-codearts-badge dsm-codearts-badge-amber", text: "\u6C60:\u79EF\u5206\u8017\u5C3D", title: acc.poolReason || void 0 };
  }
  return { cls: "dsm-codearts-badge dsm-codearts-badge-red", text: "\u6C60:\u5DF2\u6392\u9664", title: acc.poolReason || acc.poolLastError || void 0 };
}
function AccountPanel(props) {
  const { snapshot, apiFetch: apiFetch2, onUpdate, onNotify } = props;
  const [busy, setBusy] = (0, import_react.useState)();
  const [openCreditsId, setOpenCreditsId] = (0, import_react.useState)(null);
  const [showAllQueue, setShowAllQueue] = (0, import_react.useState)(false);
  const [popoverPos, setPopoverPos] = (0, import_react.useState)(null);
  const triggerRefs = (0, import_react.useRef)(/* @__PURE__ */ new Map());
  const popoverRef = (0, import_react.useRef)(null);
  const [rawPaste, setRawPaste] = (0, import_react.useState)("");
  const [cookiePaste, setCookiePaste] = (0, import_react.useState)("");
  const [oauthState, setOauthState] = (0, import_react.useState)("");
  const [authorizeUrl, setAuthorizeUrl] = (0, import_react.useState)("");
  const [callbackPaste, setCallbackPaste] = (0, import_react.useState)("");
  const [ak, setAk] = (0, import_react.useState)("");
  const [sk, setSk] = (0, import_react.useState)("");
  const [sts, setSts] = (0, import_react.useState)("");
  const [domainId, setDomainId] = (0, import_react.useState)("");
  const [userId, setUserId] = (0, import_react.useState)("");
  const [userName, setUserName] = (0, import_react.useState)("");
  const runAction = async (tag, fn) => {
    setBusy(tag);
    try {
      const msg = await fn();
      if (msg) onNotify?.("ok", msg);
    } catch (e) {
      onNotify?.("error", e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(void 0);
    }
  };
  const activeAccount = snapshot.accounts.find((a) => a.current) ?? snapshot.accounts[0];
  const campaigns = snapshot.welfare?.campaigns ?? [];
  const summary = snapshot.creditsSummary;
  const keeper = snapshot.keeper;
  const popoverAccount = openCreditsId ? snapshot.accounts.find((a) => a.id === openCreditsId) : void 0;
  (0, import_react.useEffect)(() => {
    if (openCreditsId && !popoverAccount) setOpenCreditsId(null);
  }, [openCreditsId, popoverAccount]);
  (0, import_react.useEffect)(() => {
    if (!keeper?.alive && keeper?.enabled && !keeper?.error) {
      apiFetch2("/keeper/toggle", {
        method: "POST",
        body: JSON.stringify({ enabled: true })
      }).then((snap) => onUpdate(snap)).catch(() => {
      });
    }
  }, [keeper?.enabled, keeper?.alive]);
  (0, import_react.useEffect)(() => {
    if (!openCreditsId) return;
    const onDown = (e) => {
      const target = e.target;
      if (!(target instanceof Node)) return;
      if (popoverRef.current?.contains(target)) return;
      for (const btn of triggerRefs.current.values()) {
        if (btn.contains(target)) return;
      }
      setOpenCreditsId(null);
    };
    const onKey = (e) => {
      if (e.key === "Escape") setOpenCreditsId(null);
    };
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [openCreditsId]);
  (0, import_react.useLayoutEffect)(() => {
    if (!openCreditsId) {
      setPopoverPos(null);
      return;
    }
    const place = () => {
      const anchor = triggerRefs.current.get(openCreditsId);
      const pop = popoverRef.current;
      if (!anchor) return;
      const r = anchor.getBoundingClientRect();
      const w = pop?.offsetWidth ?? 312;
      const h = pop?.offsetHeight ?? 260;
      const left = Math.min(Math.max(r.right - w, 12), window.innerWidth - w - 12);
      const fitsBelow = r.bottom + 6 + h <= window.innerHeight - 12;
      const top = fitsBelow ? r.bottom + 6 : Math.max(12, r.top - 6 - h);
      setPopoverPos({ left, top });
    };
    place();
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, true);
    return () => {
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place, true);
    };
  }, [openCreditsId, popoverAccount?.credits?.available]);
  const claimAll = async () => {
    await runAction("claimAll", async () => {
      const res = await apiFetch2("/welfare/claim-all", {
        method: "POST",
        body: JSON.stringify({})
      });
      onUpdate(res.snapshot);
      const ok = (res.outcomes || []).filter((o) => o.outcome === "Confirmed" || o.outcome === "AlreadyClaimed").length;
      return "\u6279\u91CF\u9886\u53D6\u5B8C\u6210\uFF1A" + ok + "/" + (res.outcomes || []).length + " \u6210\u529F";
    });
  };
  const pool = snapshot.pool;
  const poolEnabled = snapshot.capabilities.poolFailoverEnabled;
  const poolStrategy = snapshot.capabilities.poolRotationStrategy ?? "priority";
  const poolPrioritizeExpiring = Boolean(snapshot.capabilities.poolPrioritizeExpiring ?? pool?.prioritizeExpiring);
  const signableAccounts = snapshot.accounts.filter((a) => a.loginType !== "web-cookie");
  const savePoolPatch = async (patch, msg) => {
    await runAction("poolSave", async () => {
      const res = await apiFetch2("/pool/save", {
        method: "POST",
        body: JSON.stringify(patch)
      });
      onUpdate(res.snapshot);
      return msg;
    });
  };
  const movePoolAccount = async (accountId, delta) => {
    const currentOrder = signableAccounts.map((a) => a.id);
    const idx = currentOrder.indexOf(accountId);
    const target = idx + delta;
    if (idx < 0 || target < 0 || target >= currentOrder.length) return;
    const nextOrder = [...currentOrder];
    const [moved] = nextOrder.splice(idx, 1);
    nextOrder.splice(target, 0, moved);
    await savePoolPatch({ poolOrder: nextOrder }, "\u5DF2\u66F4\u65B0\u8D26\u53F7\u6C60\u4F18\u5148\u7EA7\u987A\u5E8F");
  };
  const togglePoolMember = async (acc) => {
    const currentExcluded = new Set(snapshot.capabilities.poolExcludedIds ?? []);
    const willInclude = acc.poolIncluded === false;
    if (willInclude) currentExcluded.delete(acc.id);
    else currentExcluded.add(acc.id);
    await savePoolPatch(
      { poolExcludedIds: Array.from(currentExcluded) },
      (willInclude ? "\u5DF2\u91CD\u65B0\u52A0\u5165\u8D26\u53F7\u6C60\uFF1A" : "\u5DF2\u79FB\u51FA\u8D26\u53F7\u6C60\uFF1A") + acc.label
    );
  };
  const totalAvailable = summary ? summary.totalAvailable : snapshot.accounts.reduce((acc, a) => acc + (a.credits?.available ?? 0), 0);
  const totalExpiring7d = summary ? summary.totalExpiring7d : snapshot.accounts.reduce((acc, a) => acc + (a.credits?.expiring7dAmount ?? 0), 0);
  const nearestExpMs = summary?.scheduleNearestExpireAt ?? summary?.nearestExpireAt ?? pool?.nearestExpireAt ?? null;
  const nearestAccId = summary?.scheduleNearestAccountId ?? summary?.nearestAccountId ?? pool?.nearestAccountId;
  const nearestAccName = summary?.scheduleNearestAccountName ?? summary?.nearestAccountName;
  const nearestBatchAmt = summary?.scheduleNearestBatchAmount ?? summary?.nearestBatchAmount;
  const expiringQueue = buildExpiringQueue(snapshot.accounts);
  const visibleQueue = showAllQueue ? expiringQueue : expiringQueue.slice(0, 4);
  const sortPoolByExpiry = async () => {
    const ordered = [...signableAccounts].sort((a, b) => {
      const aAvail = a.credits?.available ?? 0;
      const bAvail = b.credits?.available ?? 0;
      const aHas = aAvail > 0 ? 0 : 1;
      const bHas = bAvail > 0 ? 0 : 1;
      if (aHas !== bHas) return aHas - bHas;
      const aExp = a.credits?.scheduleExpireAt ?? a.nearestExpireAt ?? Number.POSITIVE_INFINITY;
      const bExp = b.credits?.scheduleExpireAt ?? b.nearestExpireAt ?? Number.POSITIVE_INFINITY;
      if (aExp !== bExp) return aExp - bExp;
      return bAvail - aAvail;
    }).map((a) => a.id);
    await savePoolPatch(
      { poolFailoverEnabled: true, poolPrioritizeExpiring: true, poolOrder: ordered },
      "\u5DF2\u6309\u79EF\u5206\u5230\u671F\u5148\u540E\u91CD\u6392\u8D26\u53F7\u6C60\u4F18\u5148\u7EA7"
    );
  };
  return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "dsm-codearts-panel-stack", children: [
    /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("section", { className: "dsm-codearts-section", children: [
      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "dsm-codearts-section-head", children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "dsm-codearts-acc-summary", children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("h4", { className: "dsm-codearts-section-title", children: "\u8D26\u53F7\u4E0E\u79EF\u5206" }),
          snapshot.accounts.length > 0 ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_jsx_runtime.Fragment, { children: [
            /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { children: [
              snapshot.accounts.length,
              " \u4E2A\u8D26\u53F7"
            ] }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { children: [
              "\u53EF\u7528\u5408\u8BA1 ",
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "dsm-codearts-acc-total", children: formatNum(totalAvailable) })
            ] }),
            totalExpiring7d > 0 ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { className: "dsm-codearts-badge dsm-codearts-badge-amber", children: [
              "\u5373\u5C06\u8FC7\u671F ",
              formatNum(totalExpiring7d)
            ] }) : null,
            nearestExpMs ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { className: "dsm-codearts-badge dsm-codearts-badge-amber", title: "\u6700\u5148\u5230\u671F\u65F6\u523B\uFF1A" + formatExpire(nearestExpMs), children: [
              "\u6700\u8FD1\u5230\u671F\uFF1A",
              nearestAccName ? nearestAccName + " \xB7 " : "",
              formatCountdown(nearestExpMs),
              " (",
              formatExpire(nearestExpMs),
              ")",
              nearestBatchAmt ? " \xB7 " + formatNum(nearestBatchAmt) : ""
            ] }) : null
          ] }) : null
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "dsm-codearts-row", children: [
          keeper ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_jsx_runtime.Fragment, { children: [
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: keeper.enabled ? keeper.alive ? "dsm-codearts-badge dsm-codearts-badge-green" : "dsm-codearts-badge dsm-codearts-badge-amber" : "dsm-codearts-badge dsm-codearts-badge-gray", children: keeper.enabled ? keeper.alive ? "\u5B88\u62A4\u4E2D" : "\u5B88\u62A4\u672A\u8FD0\u884C" : "\u5B88\u62A4\u672A\u5F00" }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
              "button",
              {
                type: "button",
                className: "dsm-codearts-btn dsm-codearts-btn-outline dsm-codearts-btn-sm",
                disabled: !!busy,
                onClick: () => runAction("keeperToggle", async () => {
                  const res = await apiFetch2("/keeper/toggle", {
                    method: "POST",
                    body: JSON.stringify({ enabled: !(keeper.enabled === true) })
                  });
                  onUpdate(res.snapshot);
                  return "\u5B88\u62A4\u8FDB\u7A0B\u5DF2" + (keeper.enabled ? "\u505C\u6B62" : "\u542F\u52A8");
                }),
                children: keeper.enabled ? "\u505C\u6B62\u5B88\u62A4" : "\u542F\u52A8\u5B88\u62A4"
              }
            )
          ] }) : null,
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
            "button",
            {
              type: "button",
              className: "dsm-codearts-btn dsm-codearts-btn-outline dsm-codearts-btn-sm",
              disabled: !!busy,
              onClick: () => runAction("refresh", async () => {
                const snap = await apiFetch2("/snapshot?detail=1&refresh=1");
                onUpdate(snap);
                return "\u5DF2\u5237\u65B0 CodeArts \u72B6\u6001\u4E0E\u79EF\u5206";
              }),
              children: busy === "refresh" ? "\u5237\u65B0\u4E2D\u2026" : "\u5237\u65B0\u72B6\u6001"
            }
          )
        ] })
      ] }),
      snapshot.accounts.length > 0 ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "dsm-codearts-pool-bar", children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "dsm-codearts-pool-left", children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", { className: "dsm-codearts-row", style: { gap: 6, cursor: "pointer" }, children: [
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
              "input",
              {
                type: "checkbox",
                checked: poolEnabled,
                disabled: !!busy,
                onChange: (e) => {
                  void savePoolPatch({ poolFailoverEnabled: e.target.checked }, e.target.checked ? "\u5DF2\u5F00\u542F\u591A\u8D26\u53F7\u6545\u969C\u8F6C\u79FB\u6C60" : "\u5DF2\u5173\u95ED\u591A\u8D26\u53F7\u6545\u969C\u8F6C\u79FB\u6C60");
                }
              }
            ),
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { style: { fontWeight: 600 }, children: "\u591A\u8D26\u53F7\u6545\u969C\u8F6C\u79FB\u6C60" })
          ] }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "dsm-codearts-seg", role: "group", "aria-label": "\u8F6E\u6362\u7B56\u7565", children: [
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
              "button",
              {
                type: "button",
                disabled: !!busy,
                className: "dsm-codearts-seg-btn" + (poolStrategy === "priority" ? " dsm-codearts-seg-btn-active" : ""),
                onClick: () => {
                  void savePoolPatch({ poolFailoverEnabled: true, poolRotationStrategy: "priority" }, "\u5DF2\u5207\u6362\u4E3A\uFF1A\u6309\u4F18\u5148\u7EA7\u987A\u5E8F\u6545\u969C\u8F6C\u79FB");
                },
                children: "\u4F18\u5148\u7EA7"
              }
            ),
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
              "button",
              {
                type: "button",
                disabled: !!busy,
                className: "dsm-codearts-seg-btn" + (poolStrategy === "round-robin" ? " dsm-codearts-seg-btn-active" : ""),
                onClick: () => {
                  void savePoolPatch({ poolFailoverEnabled: true, poolRotationStrategy: "round-robin" }, "\u5DF2\u5207\u6362\u4E3A\uFF1A\u5065\u5EB7\u8D26\u53F7\u8F6E\u6362 (Round-Robin)");
                },
                children: "\u8F6E\u6362"
              }
            )
          ] }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", { className: "dsm-codearts-row", style: { gap: 6, cursor: "pointer" }, children: [
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
              "input",
              {
                type: "checkbox",
                checked: poolPrioritizeExpiring,
                disabled: !!busy,
                onChange: (e) => {
                  void savePoolPatch(
                    { poolFailoverEnabled: true, poolPrioritizeExpiring: e.target.checked },
                    e.target.checked ? "\u5DF2\u542F\u7528\uFF1A\u4F18\u5148\u6D88\u8017\u6700\u5148\u5230\u671F\u79EF\u5206\u7684\u8D26\u53F7" : "\u5DF2\u5173\u95ED\u4F18\u5148\u6D88\u8017\u6700\u5148\u5230\u671F\u79EF\u5206"
                  );
                }
              }
            ),
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "\u4F18\u5148\u6D88\u8017\u6700\u5148\u5230\u671F\u79EF\u5206\u7684\u8D26\u53F7" })
          ] }),
          pool ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { className: "dsm-codearts-sub", children: [
            "\u53EF\u7528 ",
            pool.healthyCount,
            "/",
            pool.totalMembers,
            pool.coolingCount > 0 ? " \xB7 \u51B7\u5374 " + pool.coolingCount : "",
            pool.outOfCreditCount > 0 ? " \xB7 \u8017\u5C3D " + pool.outOfCreditCount : "",
            pool.rejectedCount > 0 ? " \xB7 \u6392\u9664 " + pool.rejectedCount : "",
            pool.failoverCount > 0 || pool.rotationCount > 0 ? " \xB7 \u5207\u6362 " + pool.failoverCount + " / \u8F6E\u6362 " + pool.rotationCount : ""
          ] }) : null
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "dsm-codearts-pool-right", children: [
          signableAccounts.length > 1 ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
            "button",
            {
              type: "button",
              className: "dsm-codearts-btn dsm-codearts-btn-outline dsm-codearts-btn-sm",
              disabled: !!busy,
              onClick: () => {
                void sortPoolByExpiry();
              },
              children: "\u6309\u5230\u671F\u987A\u5E8F\u6392"
            }
          ) : null,
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
            "button",
            {
              type: "button",
              className: "dsm-codearts-btn dsm-codearts-btn-outline dsm-codearts-btn-sm",
              disabled: !!busy,
              onClick: () => runAction("poolSweep", async () => {
                const res = await apiFetch2("/pool/sweep", {
                  method: "POST",
                  body: JSON.stringify({ resetTransient: false })
                });
                onUpdate(res.snapshot);
                return "\u8D26\u53F7\u6C60\u5DE1\u68C0\u5B8C\u6210\uFF1A\u53EF\u7528 " + (res.summary?.healthyCount ?? 0) + "/" + (res.summary?.totalMembers ?? 0);
              }),
              children: busy === "poolSweep" ? "\u5DE1\u68C0\u4E2D\u2026" : "\u5DE1\u68C0\u6C60"
            }
          ),
          pool && (pool.coolingCount > 0 || pool.rejectedCount > 0 || pool.outOfCreditCount > 0) ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
            "button",
            {
              type: "button",
              className: "dsm-codearts-btn dsm-codearts-btn-outline dsm-codearts-btn-sm",
              disabled: !!busy,
              onClick: () => runAction("poolReset", async () => {
                const res = await apiFetch2("/pool/reset", {
                  method: "POST",
                  body: JSON.stringify({})
                });
                onUpdate(res.snapshot);
                return "\u5DF2\u91CD\u7F6E\u8D26\u53F7\u6C60\u51B7\u5374\u4E0E\u6392\u9664\u72B6\u6001";
              }),
              children: "\u91CD\u7F6E\u51B7\u5374"
            }
          ) : null
        ] })
      ] }) : null,
      snapshot.accounts.length > 0 ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "dsm-codearts-acc-list", children: snapshot.accounts.map((acc, idx) => {
        const st = accountStatusBadge(acc);
        const pBadge = poolStateBadge(acc);
        const signIdx = signableAccounts.findIndex((a) => a.id === acc.id);
        const accCredits = acc.credits ?? (acc.current ? snapshot.credits : void 0);
        const accCreditsErr = acc.creditsError ?? (acc.current ? snapshot.creditsError : void 0);
        const accExpMs = accCredits?.scheduleExpireAt ?? acc.nearestExpireAt ?? null;
        const isFirstExpiry = Boolean(nearestAccId && acc.id === nearestAccId && accExpMs);
        const isPopOpen = openCreditsId === acc.id;
        return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(
          "div",
          {
            className: acc.current ? "dsm-codearts-acc-row dsm-codearts-acc-row-active" : "dsm-codearts-acc-row",
            children: [
              /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "dsm-codearts-acc-left", children: [
                /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { className: "dsm-codearts-acc-idx", children: [
                  "#",
                  idx + 1
                ] }),
                /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(
                  "button",
                  {
                    type: "button",
                    className: "dsm-codearts-acc-pick",
                    disabled: !!busy || acc.current,
                    title: acc.current ? "\u5F53\u524D\u4E3B\u7528\u8D26\u53F7" : "\u70B9\u51FB\u8BBE\u4E3A\u4E3B\u7528\u8D26\u53F7",
                    onClick: () => runAction("select-" + acc.id, async () => {
                      const res = await apiFetch2("/accounts/select", {
                        method: "POST",
                        body: JSON.stringify({ id: acc.id })
                      });
                      onUpdate(res.snapshot);
                      return "\u5DF2\u8BBE\u4E3A\u4E3B\u7528\u8D26\u53F7\uFF1A" + acc.label;
                    }),
                    children: [
                      /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
                        "span",
                        {
                          className: "dsm-codearts-dot",
                          style: { background: acc.current ? "var(--dsw-alias-state-success-primary,#22a06b)" : "var(--dsw-alias-label-dimmed,#71717a)" }
                        }
                      ),
                      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: acc.label })
                    ]
                  }
                ),
                /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { className: "dsm-codearts-code", children: [
                  "AK \xB7\xB7\xB7",
                  acc.accessKeyTail
                ] }),
                acc.current ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "dsm-codearts-badge dsm-codearts-badge-blue", children: "\u5F53\u524D" }) : null,
                /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: st.cls, title: st.title, children: st.text }),
                poolEnabled && pBadge ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: pBadge.cls, title: pBadge.title, children: pBadge.text }) : null,
                isFirstExpiry ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "dsm-codearts-badge dsm-codearts-badge-amber", children: "\u6700\u5148\u5230\u671F" }) : null,
                accExpMs ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { className: "dsm-codearts-acc-ttl", title: "\u6700\u65E9\u79EF\u5206\u5230\u671F\uFF1A" + formatExpire(accExpMs), children: [
                  acc.expiringSoonAmount ? "7\u65E5 " + formatNum(acc.expiringSoonAmount) + " \xB7 " : "\u79EF\u5206\u5230\u671F ",
                  formatCountdown(accExpMs),
                  " (",
                  formatExpire(accExpMs),
                  ")"
                ] }) : null,
                /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { className: "dsm-codearts-acc-ttl", title: acc.expiresAt ? "Access \u8FC7\u671F\u65F6\u95F4\uFF1A" + formatExpire(acc.expiresAt) : void 0, children: [
                  "Access ",
                  formatRelativeTtl(acc.expiresAt)
                ] })
              ] }),
              /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "dsm-codearts-acc-right", children: [
                accCredits?.planName ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "dsm-codearts-badge dsm-codearts-badge-gray", children: accCredits.planName }) : null,
                accCredits?.planStatus && accCredits.planStatus !== "active" && accCredits.planStatus !== "unknown" ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "dsm-codearts-badge " + (accCredits.planStatus === "frozen" ? "dsm-codearts-badge-amber" : "dsm-codearts-badge-red"), children: accCredits.planStatus === "frozen" ? "\u5DF2\u51BB\u7ED3" : "\u5DF2\u5931\u6548" }) : null,
                accCredits?.resetDate ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { className: "dsm-codearts-acc-ttl", children: [
                  "\u91CD\u7F6E ",
                  accCredits.resetDate
                ] }) : null,
                accCredits ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(
                  "button",
                  {
                    type: "button",
                    ref: (el) => {
                      if (el) triggerRefs.current.set(acc.id, el);
                      else triggerRefs.current.delete(acc.id);
                    },
                    className: "dsm-codearts-credits-trigger",
                    "aria-haspopup": "dialog",
                    "aria-expanded": isPopOpen,
                    onClick: () => setOpenCreditsId(isPopOpen ? null : acc.id),
                    children: [
                      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { children: [
                        "\u53EF\u7528 ",
                        formatNum(accCredits.available),
                        " \u79EF\u5206"
                      ] }),
                      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { "aria-hidden": "true", children: isPopOpen ? "\u25B4" : "\u25BE" })
                    ]
                  }
                ) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "dsm-codearts-acc-ttl", title: accCreditsErr || void 0, children: accCreditsErr ? "\u79EF\u5206\u8BFB\u53D6\u5931\u8D25" : "\u6682\u65E0\u79EF\u5206" }),
                acc.loginType !== "web-cookie" && signableAccounts.length > 1 ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_jsx_runtime.Fragment, { children: [
                  /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
                    "button",
                    {
                      type: "button",
                      className: "dsm-codearts-icon-btn",
                      title: "\u4E0A\u79FB\u4F18\u5148\u7EA7",
                      disabled: !!busy || signIdx <= 0,
                      onClick: () => {
                        void movePoolAccount(acc.id, -1);
                      },
                      children: "\u2191"
                    }
                  ),
                  /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
                    "button",
                    {
                      type: "button",
                      className: "dsm-codearts-icon-btn",
                      title: "\u4E0B\u79FB\u4F18\u5148\u7EA7",
                      disabled: !!busy || signIdx < 0 || signIdx >= signableAccounts.length - 1,
                      onClick: () => {
                        void movePoolAccount(acc.id, 1);
                      },
                      children: "\u2193"
                    }
                  ),
                  /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
                    "button",
                    {
                      type: "button",
                      className: "dsm-codearts-btn dsm-codearts-btn-outline dsm-codearts-btn-sm",
                      title: acc.poolIncluded === false ? "\u91CD\u65B0\u52A0\u5165\u6545\u969C\u8F6C\u79FB\u6C60" : "\u6682\u65F6\u79FB\u51FA\u6545\u969C\u8F6C\u79FB\u6C60",
                      disabled: !!busy,
                      onClick: () => {
                        void togglePoolMember(acc);
                      },
                      children: acc.poolIncluded === false ? "\u5165\u6C60" : "\u51FA\u6C60"
                    }
                  )
                ] }) : null,
                /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
                  "button",
                  {
                    type: "button",
                    className: "dsm-codearts-btn dsm-codearts-btn-outline dsm-codearts-btn-sm",
                    disabled: !!busy,
                    onClick: () => runAction("credRefresh-" + acc.id, async () => {
                      const res = await apiFetch2("/credential/refresh", {
                        method: "POST",
                        body: JSON.stringify({ accountId: acc.id })
                      });
                      onUpdate(res.snapshot);
                      return "\u5DF2\u7EED\u671F\u8D26\u53F7\uFF1A" + acc.label;
                    }),
                    children: busy === "credRefresh-" + acc.id ? "\u7EED\u671F\u4E2D\u2026" : "\u7EED\u671F"
                  }
                ),
                /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
                  "button",
                  {
                    type: "button",
                    className: "dsm-codearts-btn dsm-codearts-btn-danger dsm-codearts-btn-sm",
                    disabled: !!busy,
                    onClick: () => runAction("remove-" + acc.id, async () => {
                      const res = await apiFetch2("/accounts/remove", {
                        method: "POST",
                        body: JSON.stringify({ id: acc.id })
                      });
                      onUpdate(res.snapshot);
                      return "\u5DF2\u79FB\u9664\u8D26\u53F7\uFF1A" + acc.label;
                    }),
                    children: "\u79FB\u9664"
                  }
                )
              ] })
            ]
          },
          acc.id
        );
      }) }) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", { className: "dsm-codearts-sub", children: snapshot.creditsError || "\u6682\u65E0\u8D26\u53F7\u4E0E\u79EF\u5206\u8BFB\u6570\uFF0C\u8BF7\u5148\u5728\u4E0B\u65B9\u5BFC\u5165\u6216\u6DFB\u52A0 CodeArts \u8D26\u53F7" }),
      popoverAccount && (popoverAccount.credits || popoverAccount.current && snapshot.credits) && (0, import_react_dom.createPortal)(
        (() => {
          const popCredits = popoverAccount.credits ?? snapshot.credits;
          const bars = buildWalletBars(popCredits);
          return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(
            "div",
            {
              ref: popoverRef,
              className: "dsm-codearts-credits-popover",
              style: popoverPos ?? { visibility: "hidden", left: 0, top: 0 },
              role: "dialog",
              "aria-label": popoverAccount.label + " \u79EF\u5206\u8BE6\u60C5",
              children: [
                /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "dsm-codearts-pop-total", children: [
                  /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "dsm-codearts-pop-total-label", children: "\u603B\u79EF\u5206" }),
                  /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { className: "dsm-codearts-pop-total-val", children: [
                    formatNum(popCredits.available),
                    " \u79EF\u5206"
                  ] })
                ] }),
                /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "dsm-codearts-pop-sec", children: "\u79EF\u5206" }),
                /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "dsm-codearts-pop-rows", children: bars.map((item) => {
                  const hasTotal = typeof item.total === "number" && item.total > 0;
                  const pct = hasTotal ? Math.min(100, Math.max(0, item.remain / item.total * 100)) : 0;
                  const barColor = pct <= 5 && hasTotal ? "#e5484d" : pct <= 20 && hasTotal ? "#f5a623" : "#22a06b";
                  return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "dsm-codearts-pop-row", children: [
                    /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "dsm-codearts-pop-row-head", children: [
                      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "dsm-codearts-pop-row-name", children: item.label }),
                      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { className: item.remain > 0 ? "dsm-codearts-pop-row-val" : "dsm-codearts-pop-row-zero", children: [
                        "\u5269 ",
                        formatNum(item.remain),
                        hasTotal ? " / " + formatNum(item.total) : ""
                      ] })
                    ] }),
                    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "dsm-codearts-pop-bar", children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
                      "div",
                      {
                        className: "dsm-codearts-pop-bar-fill",
                        style: { width: pct + "%", background: barColor }
                      }
                    ) })
                  ] }, item.key);
                }) }),
                popCredits.batches && popCredits.batches.length > 0 ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "dsm-codearts-pop-batches", children: [
                  /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "dsm-codearts-pop-sec", style: { marginBottom: 2 }, children: "\u5230\u671F\u6392\u671F" }),
                  popCredits.batches.slice(0, 4).map((b, i) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "dsm-codearts-pop-batch-row", children: [
                    /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { children: [
                      b.name,
                      b.estimated ? " (\u4F30\u7B97)" : ""
                    ] }),
                    /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { children: [
                      formatNum(b.remain),
                      " \xB7 ",
                      formatCountdown(b.expireAt),
                      " (",
                      formatExpire(b.expireAt),
                      ")"
                    ] })
                  ] }, b.name + ":" + b.expireAt + ":" + i))
                ] }) : null,
                popCredits.expiring7dAmount || popCredits.resetDate || popCredits.planName ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "dsm-codearts-pop-foot", children: [
                  /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { children: [
                    popCredits.planName || "\u8D26\u53F7\u79EF\u5206",
                    popCredits.resetDate ? " \xB7 \u91CD\u7F6E " + popCredits.resetDate : ""
                  ] }),
                  popCredits.expiring7dAmount ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { style: { color: "var(--dsw-alias-state-warn-primary,#f59e0b)" }, children: [
                    "7\u65E5\u5230\u671F ",
                    formatNum(popCredits.expiring7dAmount),
                    "\uFF08",
                    formatExpire(popCredits.nearestExpireAt),
                    "\uFF09"
                  ] }) : null
                ] }) : null
              ]
            }
          );
        })(),
        document.body
      ),
      expiringQueue.length > 0 ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "dsm-codearts-exp-queue", children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "dsm-codearts-exp-queue-head", children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { className: "dsm-codearts-exp-queue-title", children: [
            "\u5230\u671F\u6392\u671F\u961F\u5217\uFF08\u6309\u5230\u671F\u5148\u540E \xB7 ",
            expiringQueue.length,
            " \u6279\uFF09"
          ] }),
          expiringQueue.length > 4 ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
            "button",
            {
              type: "button",
              className: "dsm-codearts-exp-toggle",
              onClick: () => setShowAllQueue(!showAllQueue),
              children: showAllQueue ? "\u6536\u8D77" : "\u5C55\u5F00\u5168\u90E8 (" + expiringQueue.length + ")"
            }
          ) : null
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "dsm-codearts-exp-queue-list", children: visibleQueue.map((item, qIdx) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "dsm-codearts-exp-queue-item", children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "dsm-codearts-exp-queue-main", children: [
            /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { className: "dsm-codearts-acc-idx", children: [
              "#",
              qIdx + 1
            ] }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { style: { fontWeight: 600 }, children: item.accountLabel }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { className: "dsm-codearts-code", children: [
              "(",
              item.accessKeyTail,
              ")"
            ] }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { children: [
              "\xB7 ",
              item.batchName
            ] }),
            qIdx === 0 ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "dsm-codearts-badge dsm-codearts-badge-amber", children: "\u6700\u5148\u5230\u671F" }) : null,
            item.within7d ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "dsm-codearts-badge dsm-codearts-badge-red", children: "7\u65E5\u5185" }) : null,
            item.estimated ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "dsm-codearts-badge dsm-codearts-badge-gray", children: "\u4F30\u7B97" }) : null
          ] }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "dsm-codearts-exp-queue-meta", children: [
            /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { style: { fontWeight: 600, color: "var(--dsw-alias-label-primary,#e6e6e6)" }, children: [
              "\u5269 ",
              formatNum(item.remain)
            ] }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { children: [
              formatCountdown(item.expireAt),
              " (",
              formatExpire(item.expireAt),
              ")"
            ] }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
              "button",
              {
                type: "button",
                className: "dsm-codearts-btn dsm-codearts-btn-outline dsm-codearts-btn-sm",
                disabled: !!busy || item.current,
                onClick: () => runAction("queue-select-" + item.accountId, async () => {
                  const res = await apiFetch2("/accounts/select", {
                    method: "POST",
                    body: JSON.stringify({ id: item.accountId })
                  });
                  onUpdate(res.snapshot);
                  return "\u5DF2\u8BBE\u4E3A\u4E3B\u7528\u8D26\u53F7\uFF1A" + item.accountLabel;
                }),
                children: item.current ? "\u5F53\u524D\u4E3B\u53F7" : "\u8BBE\u4E3A\u4E3B\u53F7"
              }
            )
          ] })
        ] }, item.key)) })
      ] }) : null
    ] }),
    /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("section", { className: "dsm-codearts-section", children: [
      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "dsm-codearts-section-head", children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("h4", { className: "dsm-codearts-section-title", children: "\u6BCF\u65E5\u798F\u5229\u4E0E\u6D3B\u52A8\u9886\u53D6" }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "dsm-codearts-row", children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
            "button",
            {
              type: "button",
              className: "dsm-codearts-btn dsm-codearts-btn-outline dsm-codearts-btn-sm",
              disabled: !!busy || !activeAccount,
              onClick: () => runAction("welfareRefresh", async () => {
                const snap = await apiFetch2("/snapshot?detail=1");
                onUpdate(snap);
                return "\u5DF2\u5237\u65B0\u53EF\u9886\u798F\u5229\u5217\u8868";
              }),
              children: "\u5237\u65B0\u798F\u5229"
            }
          ),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
            "button",
            {
              type: "button",
              className: "dsm-codearts-btn dsm-codearts-btn-primary dsm-codearts-btn-sm",
              disabled: !!busy || !activeAccount,
              onClick: () => runAction("welfareClaim", async () => {
                const res = await apiFetch2("/welfare/claim", {
                  method: "POST",
                  body: JSON.stringify({})
                });
                onUpdate(res.snapshot);
                return "\u798F\u5229\u9886\u53D6\u7ED3\u679C\uFF1A" + res.outcome;
              }),
              children: busy === "welfareClaim" ? "\u9886\u53D6\u4E2D\u2026" : "\u9886\u53D6\u4ECA\u65E5\u798F\u5229"
            }
          ),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
            "button",
            {
              type: "button",
              className: "dsm-codearts-btn dsm-codearts-btn-outline dsm-codearts-btn-sm",
              disabled: !!busy,
              onClick: () => {
                void claimAll();
              },
              children: busy === "claimAll" ? "\u6279\u91CF\u9886\u53D6\u4E2D\u2026" : "\u4E00\u952E\u9886\u53D6\u5168\u90E8"
            }
          )
        ] })
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "dsm-codearts-row", children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { className: "dsm-codearts-sub", children: [
          "\u4ECA\u65E5\u53F0\u8D26\u6B21\u6570\uFF1A",
          snapshot.welfare.todayAttempts,
          " / ",
          snapshot.welfare.maxAttempts,
          "\uFF08\u6700\u5C0F\u95F4\u9694 10 \u5206\u949F\uFF0C\u5E42\u7B49\u952E\u5148\u843D\u76D8\u540E\u56DE\u8BFB\u786E\u8BA4\uFF09"
        ] }),
        snapshot.welfare.lastOutcome ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { className: "dsm-codearts-badge dsm-codearts-badge-blue", children: [
          "\u6700\u8FD1\u7ED3\u679C\uFF1A",
          snapshot.welfare.lastOutcome
        ] }) : null
      ] }),
      snapshot.welfare.campaignsError ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", { className: "dsm-codearts-sub", children: snapshot.welfare.campaignsError }) : null,
      campaigns.length > 0 ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "dsm-codearts-pool-cards", children: campaigns.map((item) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "dsm-codearts-candidate", children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "dsm-codearts-candidate-meta", children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "dsm-codearts-candidate-title", children: [
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: item.title || item.type || item.campaignId }),
            item.benefitAmount ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { className: "dsm-codearts-badge dsm-codearts-badge-green", children: [
              "+",
              item.benefitAmount,
              " ",
              item.benefitUnit || "\u79EF\u5206"
            ] }) : null,
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: item.claimable ? "dsm-codearts-badge dsm-codearts-badge-blue" : "dsm-codearts-badge dsm-codearts-badge-gray", children: item.status || (item.claimable ? "\u53EF\u9886\u53D6" : "\u4E0D\u53EF\u9886\u53D6") })
          ] }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "dsm-codearts-code", children: item.campaignId })
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
          "button",
          {
            type: "button",
            className: "dsm-codearts-btn dsm-codearts-btn-outline dsm-codearts-btn-sm",
            disabled: !!busy || !item.claimable,
            onClick: () => runAction("claim-" + item.campaignId, async () => {
              const res = await apiFetch2("/welfare/claim", {
                method: "POST",
                body: JSON.stringify({ campaignId: item.campaignId })
              });
              onUpdate(res.snapshot);
              return "\u6D3B\u52A8 " + (item.title || item.campaignId) + " \u7ED3\u679C\uFF1A" + res.outcome;
            }),
            children: "\u9886\u53D6"
          }
        )
      ] }, item.campaignId)) }) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", { className: "dsm-codearts-sub", children: activeAccount ? "\u6682\u65E0\u53EF\u5C55\u793A\u7684\u6D3B\u52A8\u6761\u76EE\uFF0C\u53EF\u70B9\u51FB\u300C\u5237\u65B0\u798F\u5229\u300D\u6216\u300C\u9886\u53D6\u4ECA\u65E5\u798F\u5229\u300D" : "\u5BFC\u5165\u8D26\u53F7\u540E\u53EF\u62C9\u53D6\u4E0E\u9886\u53D6 CodeArts \u798F\u5229\u6D3B\u52A8" })
    ] }),
    /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("section", { className: "dsm-codearts-section", children: [
      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "dsm-codearts-section-head", children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("h4", { className: "dsm-codearts-section-title", children: "\u672C\u673A CodeArts \u5BA2\u6237\u7AEF\u51ED\u636E" }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", { className: "dsm-codearts-sub", children: "\u626B\u63CF\u4F4D\u7F6E\uFF1ACodeArts \u684C\u9762\u7AEF (%APPDATA%/codearts/secretStorage) \u4E0E ~/.dsh/.codearts-auth.json" })
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
          "button",
          {
            type: "button",
            className: "dsm-codearts-btn dsm-codearts-btn-outline dsm-codearts-btn-sm",
            disabled: !!busy,
            onClick: () => runAction("rescan", async () => {
              const snap = await apiFetch2("/snapshot?detail=1");
              onUpdate(snap);
              return "\u5DF2\u91CD\u65B0\u626B\u63CF\u672C\u673A\u51ED\u636E\u6587\u4EF6";
            }),
            children: "\u91CD\u65B0\u626B\u63CF\u672C\u673A"
          }
        )
      ] }),
      snapshot.desktopCandidates.length > 0 ? snapshot.desktopCandidates.map((cand) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "dsm-codearts-candidate", children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "dsm-codearts-candidate-meta", children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "dsm-codearts-candidate-title", children: [
            /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { children: [
              cand.label,
              " (AK \xB7\xB7\xB7",
              cand.accessKeyTail,
              ")"
            ] }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: cand.expired ? "dsm-codearts-badge dsm-codearts-badge-amber" : "dsm-codearts-badge dsm-codearts-badge-green", children: cand.expired ? "STS \u5DF2\u8FC7\u671F" : "\u6709\u6548" }),
            cand.canRefresh ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "dsm-codearts-badge dsm-codearts-badge-blue", children: "PKCE" }) : null,
            cand.hasDpop ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "dsm-codearts-badge dsm-codearts-badge-blue", children: "DPoP" }) : null,
            cand.alreadyAdded ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "dsm-codearts-badge dsm-codearts-badge-gray", children: "\u5DF2\u5BFC\u5165" }) : null
          ] }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { className: "dsm-codearts-sub", children: [
            "\u6765\u6E90\uFF1A",
            cand.source,
            cand.expiresAt ? " \xB7 \u5230\u671F " + formatExpire(cand.expiresAt) : ""
          ] })
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
          "button",
          {
            type: "button",
            className: "dsm-codearts-btn dsm-codearts-btn-primary dsm-codearts-btn-sm",
            disabled: !!busy,
            onClick: () => runAction("desktop-" + cand.key, async () => {
              const res = await apiFetch2("/accounts/desktop", {
                method: "POST",
                body: JSON.stringify({ key: cand.key })
              });
              onUpdate(res.snapshot);
              return "\u5DF2\u5BFC\u5165\u672C\u673A CodeArts \u51ED\u636E";
            }),
            children: cand.alreadyAdded ? "\u91CD\u65B0\u540C\u6B65" : "\u4E00\u952E\u5BFC\u5165"
          }
        )
      ] }, cand.key)) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", { className: "dsm-codearts-sub", children: "\u672A\u5728\u672C\u673A\u68C0\u6D4B\u5230 CodeArts \u684C\u9762\u7AEF\u6216 ~/.dsh/.codearts-auth.json \u7684\u6709\u6548\u51ED\u636E\u6587\u4EF6\u3002" })
    ] }),
    /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("section", { className: "dsm-codearts-section", children: [
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("h4", { className: "dsm-codearts-section-title", children: "\u7F51\u9875\u767B\u5F55\uFF08OAuth + PKCE + DPoP\uFF09" }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", { className: "dsm-codearts-sub", children: "\u4E0E CodeArts \u684C\u9762\u7AEF\u540C\u4E00\u5957\u6388\u6743\uFF1A\u751F\u6210\u6388\u6743\u94FE\u63A5 \u2192 \u6D4F\u89C8\u5668\u5B8C\u6210\u534E\u4E3A\u4E91\u767B\u5F55 \u2192 \u628A\u5730\u5740\u680F\u91CC\u7684\u5B8C\u6574\u56DE\u8C03\u5730\u5740\u7C98\u56DE\u6765\u6362 AK/SK\u3002 \u6362\u5230\u7684\u51ED\u636E\u81EA\u5E26 PKCE/DPoP\uFF0C\u53EF\u5728\u8FC7\u671F\u524D\u76F4\u8FDE STS \u81EA\u52A8\u7EED\u671F\uFF0C\u65E0\u9700\u5BBF\u4E3B\u80FD\u529B\u3002" }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "dsm-codearts-row", children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
          "button",
          {
            type: "button",
            className: "dsm-codearts-btn dsm-codearts-btn-outline dsm-codearts-btn-sm",
            disabled: !!busy,
            onClick: () => runAction("oauthStart", async () => {
              const res = await apiFetch2("/oauth/start", {
                method: "POST",
                body: JSON.stringify({})
              });
              setOauthState(res.state);
              setAuthorizeUrl(res.authorizeUrl);
              return "\u6388\u6743\u94FE\u63A5\u5DF2\u751F\u6210\uFF0C\u8BF7\u5728\u6D4F\u89C8\u5668\u6253\u5F00\u5E76\u5B8C\u6210\u767B\u5F55";
            }),
            children: busy === "oauthStart" ? "\u751F\u6210\u4E2D\u2026" : "\u751F\u6210\u6388\u6743\u94FE\u63A5"
          }
        ),
        authorizeUrl ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_jsx_runtime.Fragment, { children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
            "button",
            {
              type: "button",
              className: "dsm-codearts-btn dsm-codearts-btn-outline dsm-codearts-btn-sm",
              onClick: () => {
                try {
                  navigator.clipboard?.writeText(authorizeUrl);
                } catch {
                }
              },
              children: "\u590D\u5236\u94FE\u63A5"
            }
          ),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
            "button",
            {
              type: "button",
              className: "dsm-codearts-btn dsm-codearts-btn-outline dsm-codearts-btn-sm",
              onClick: () => {
                try {
                  window.open(authorizeUrl, "_blank", "noopener");
                } catch {
                }
              },
              children: "\u5728\u6D4F\u89C8\u5668\u6253\u5F00"
            }
          )
        ] }) : null
      ] }),
      authorizeUrl ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
        "input",
        {
          className: "dsm-codearts-input dsm-codearts-code",
          readOnly: true,
          value: authorizeUrl,
          onFocus: (e) => e.currentTarget.select()
        }
      ) : null,
      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "dsm-codearts-field", children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "dsm-codearts-field-label", children: "\u7C98\u8D34\u56DE\u8C03\u5730\u5740\uFF08\u542B code=\u2026\uFF09\u6216\u6388\u6743\u7801" }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
          "textarea",
          {
            className: "dsm-codearts-textarea",
            placeholder: "http://127.0.0.1:43123/oauth/callback?code=\u2026",
            value: callbackPaste,
            onChange: (e) => setCallbackPaste(e.target.value)
          }
        ),
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "dsm-codearts-row", children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
          "button",
          {
            type: "button",
            className: "dsm-codearts-btn dsm-codearts-btn-primary dsm-codearts-btn-sm",
            disabled: !!busy || !oauthState || !callbackPaste.trim(),
            onClick: () => runAction("oauthFinish", async () => {
              const res = await apiFetch2("/oauth/finish", {
                method: "POST",
                body: JSON.stringify({ state: oauthState, callbackUrl: callbackPaste.trim() })
              });
              onUpdate(res.snapshot);
              setCallbackPaste("");
              setAuthorizeUrl("");
              setOauthState("");
              return "\u7F51\u9875\u767B\u5F55\u6210\u529F\uFF0C\u51ED\u636E\u5DF2\u4FDD\u5B58\u5E76\u53EF\u81EA\u52A8\u7EED\u671F";
            }),
            children: busy === "oauthFinish" ? "\u6362\u53D6\u4E2D\u2026" : "\u5B8C\u6210\u767B\u5F55"
          }
        ) })
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "dsm-codearts-field", children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "dsm-codearts-field-label", children: "\u6216\u8005\uFF1A\u7C98\u8D34\u6D4F\u89C8\u5668 Cookie\uFF0C\u7531\u63D2\u4EF6\u76F4\u63A5\u8D70\u6388\u6743\u94FE\u6362\u53D6\u51ED\u636E" }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
          "textarea",
          {
            className: "dsm-codearts-textarea",
            placeholder: '\u652F\u6301 Cookie-Editor / EditThisCookie \u5BFC\u51FA\u7684 JSON \u6570\u7EC4\u3001{"cookies":[\u2026]} \u6216 Netscape cookies.txt',
            value: cookiePaste,
            onChange: (e) => setCookiePaste(e.target.value)
          }
        ),
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "dsm-codearts-row", children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
          "button",
          {
            type: "button",
            className: "dsm-codearts-btn dsm-codearts-btn-outline dsm-codearts-btn-sm",
            disabled: !!busy || !cookiePaste.trim(),
            onClick: () => runAction("oauthCookies", async () => {
              const res = await apiFetch2("/oauth/cookies", {
                method: "POST",
                body: JSON.stringify({ raw: cookiePaste.trim() })
              });
              onUpdate(res.snapshot);
              setCookiePaste("");
              return "\u5DF2\u7528 Cookie \u6362\u53D6 AK/SK \u51ED\u636E\u5E76\u4FDD\u5B58";
            }),
            children: busy === "oauthCookies" ? "\u6362\u53D6\u4E2D\u2026" : "\u7528 Cookie \u6362\u53D6\u51ED\u636E"
          }
        ) })
      ] })
    ] }),
    /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("section", { className: "dsm-codearts-section", children: [
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("h4", { className: "dsm-codearts-section-title", children: "\u624B\u52A8\u5BFC\u5165 / \u6DFB\u52A0\u8D26\u53F7\u51ED\u636E" }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "dsm-codearts-field", children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "dsm-codearts-field-label", children: "\u5FEB\u901F\u7C98\u8D34 JSON \u6216 AK / SK \u6587\u672C\uFF08\u53EF\u9009\uFF09" }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
          "textarea",
          {
            className: "dsm-codearts-textarea",
            placeholder: '\u652F\u6301\u76F4\u63A5\u7C98\u8D34 {"accessKeyId":"...","secretAccessKey":"...","securityToken":"..."} \u6216 AK=xxx / SK=xxx',
            value: rawPaste,
            onChange: (e) => setRawPaste(e.target.value)
          }
        ),
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "dsm-codearts-row", children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
          "button",
          {
            type: "button",
            className: "dsm-codearts-btn dsm-codearts-btn-outline dsm-codearts-btn-sm",
            disabled: !!busy || !rawPaste.trim(),
            onClick: () => runAction("importRaw", async () => {
              const res = await apiFetch2("/accounts/import", {
                method: "POST",
                body: JSON.stringify({ raw: rawPaste.trim() })
              });
              onUpdate(res.snapshot);
              setRawPaste("");
              return "\u5DF2\u89E3\u6790\u5E76\u4FDD\u5B58 CodeArts \u8D26\u53F7\u51ED\u636E";
            }),
            children: "\u89E3\u6790\u5E76\u5BFC\u5165"
          }
        ) })
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "dsm-codearts-field-grid", children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", { className: "dsm-codearts-field", children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "dsm-codearts-field-label", children: "Access Key ID *" }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
            "input",
            {
              className: "dsm-codearts-input",
              type: "text",
              placeholder: "\u8F93\u5165 AK",
              value: ak,
              onChange: (e) => setAk(e.target.value)
            }
          )
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", { className: "dsm-codearts-field", children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "dsm-codearts-field-label", children: "Secret Access Key *" }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
            "input",
            {
              className: "dsm-codearts-input",
              type: "password",
              placeholder: "\u8F93\u5165 SK",
              value: sk,
              onChange: (e) => setSk(e.target.value)
            }
          )
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", { className: "dsm-codearts-field", children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "dsm-codearts-field-label", children: "Security Token\uFF08\u53EF\u9009\uFF09" }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
            "input",
            {
              className: "dsm-codearts-input",
              type: "password",
              placeholder: "\u4E34\u65F6 STS Token",
              value: sts,
              onChange: (e) => setSts(e.target.value)
            }
          )
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", { className: "dsm-codearts-field", children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "dsm-codearts-field-label", children: "Domain ID\uFF08\u53EF\u9009\uFF09" }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
            "input",
            {
              className: "dsm-codearts-input",
              type: "text",
              placeholder: "\u534E\u4E3A\u4E91 Domain ID",
              value: domainId,
              onChange: (e) => setDomainId(e.target.value)
            }
          )
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", { className: "dsm-codearts-field", children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "dsm-codearts-field-label", children: "User ID\uFF08\u53EF\u9009\uFF09" }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
            "input",
            {
              className: "dsm-codearts-input",
              type: "text",
              placeholder: "\u534E\u4E3A\u4E91 User ID",
              value: userId,
              onChange: (e) => setUserId(e.target.value)
            }
          )
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", { className: "dsm-codearts-field", children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "dsm-codearts-field-label", children: "\u663E\u793A\u540D\u79F0\uFF08\u53EF\u9009\uFF09" }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
            "input",
            {
              className: "dsm-codearts-input",
              type: "text",
              placeholder: "\u4F8B\u5982\uFF1A\u4E3B\u8D26\u53F7 / Trial",
              value: userName,
              onChange: (e) => setUserName(e.target.value)
            }
          )
        ] })
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "dsm-codearts-row", children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
        "button",
        {
          type: "button",
          className: "dsm-codearts-btn dsm-codearts-btn-primary",
          disabled: !!busy || !ak.trim() || !sk.trim(),
          onClick: () => runAction("saveManual", async () => {
            const res = await apiFetch2("/accounts/import", {
              method: "POST",
              body: JSON.stringify({
                accessKeyId: ak.trim(),
                secretAccessKey: sk.trim(),
                securityToken: sts.trim() || void 0,
                domainId: domainId.trim() || void 0,
                userId: userId.trim() || void 0,
                userName: userName.trim() || void 0
              })
            });
            onUpdate(res.snapshot);
            setAk("");
            setSk("");
            setSts("");
            return "\u8D26\u53F7\u51ED\u636E\u5DF2\u52A0\u5BC6\u6743\u9650\u843D\u76D8";
          }),
          children: "\u4FDD\u5B58\u8D26\u53F7"
        }
      ) })
    ] })
  ] });
}

// src/client/CapabilitiesPanel.tsx
var import_react2 = require("react");
var import_jsx_runtime2 = require("react/jsx-runtime");
function CapabilitiesPanel(props) {
  const { snapshot, apiFetch: apiFetch2, onUpdate, onSidebarPanelChanged, onNotify } = props;
  const caps = snapshot.capabilities;
  const [showComposerCredits, setShowComposerCredits] = (0, import_react2.useState)(caps.showComposerCredits);
  const [composerDockPosition, setComposerDockPosition] = (0, import_react2.useState)(caps.composerDockPosition);
  const [iconStyle, setIconStyle] = (0, import_react2.useState)(caps.iconStyle);
  const [pollIntervalSec, setPollIntervalSec] = (0, import_react2.useState)(caps.pollIntervalSec);
  const [sidebarEnabled, setSidebarEnabled] = (0, import_react2.useState)(caps.sidebarPanelEnabled);
  const [stripHarnessIdentity, setStripHarnessIdentity] = (0, import_react2.useState)(caps.stripHarnessIdentity);
  const [poolFailoverEnabled, setPoolFailoverEnabled] = (0, import_react2.useState)(caps.poolFailoverEnabled);
  const [poolRotationStrategy, setPoolRotationStrategy] = (0, import_react2.useState)(caps.poolRotationStrategy ?? "priority");
  const [poolPrioritizeExpiring, setPoolPrioritizeExpiring] = (0, import_react2.useState)(Boolean(caps.poolPrioritizeExpiring));
  const [autoClaim, setAutoClaim] = (0, import_react2.useState)(caps.autoClaim);
  const [keepAliveDaemon, setKeepAliveDaemon] = (0, import_react2.useState)(caps.keepAliveDaemon);
  const [baseUrl, setBaseUrl] = (0, import_react2.useState)(caps.baseUrl);
  const [apiBase, setApiBase] = (0, import_react2.useState)(caps.apiBase);
  const [sessionOpenCapability, setSessionOpenCapability] = (0, import_react2.useState)(caps.sessionOpenCapability);
  const [sessionCloseCapability, setSessionCloseCapability] = (0, import_react2.useState)(caps.sessionCloseCapability);
  const [credentialRefreshCapability, setCredentialRefreshCapability] = (0, import_react2.useState)(caps.credentialRefreshCapability);
  const [busy, setBusy] = (0, import_react2.useState)(false);
  const [sidebarBusy, setSidebarBusy] = (0, import_react2.useState)(false);
  (0, import_react2.useEffect)(() => {
    setShowComposerCredits(caps.showComposerCredits);
    setComposerDockPosition(caps.composerDockPosition);
    setIconStyle(caps.iconStyle);
    setPollIntervalSec(caps.pollIntervalSec);
    setSidebarEnabled(caps.sidebarPanelEnabled);
    setStripHarnessIdentity(caps.stripHarnessIdentity);
    setPoolFailoverEnabled(caps.poolFailoverEnabled);
    setPoolRotationStrategy(caps.poolRotationStrategy ?? "priority");
    setPoolPrioritizeExpiring(Boolean(caps.poolPrioritizeExpiring));
    setAutoClaim(caps.autoClaim);
    setKeepAliveDaemon(caps.keepAliveDaemon);
    setBaseUrl(caps.baseUrl);
    setApiBase(caps.apiBase);
    setSessionOpenCapability(caps.sessionOpenCapability);
    setSessionCloseCapability(caps.sessionCloseCapability);
    setCredentialRefreshCapability(caps.credentialRefreshCapability);
  }, [JSON.stringify(caps)]);
  const toggleSidebar = async (enabled) => {
    const prev = sidebarEnabled;
    setSidebarBusy(true);
    setSidebarEnabled(enabled);
    try {
      const snap = await apiFetch2("/capabilities/save", {
        method: "POST",
        body: JSON.stringify({ sidebarPanelEnabled: enabled })
      });
      onUpdate(snap);
      onSidebarPanelChanged?.(snap.capabilities.sidebarPanelEnabled);
      onNotify?.("ok", snap.capabilities.sidebarPanelEnabled ? "\u5DF2\u542F\u7528\u5DE6\u4FA7\u8FB9\u680F\u72EC\u7ACB\u5165\u53E3" : "\u5DF2\u5173\u95ED\u5DE6\u4FA7\u8FB9\u680F\u72EC\u7ACB\u5165\u53E3");
    } catch (e) {
      setSidebarEnabled(prev);
      onNotify?.("error", e instanceof Error ? e.message : String(e));
    } finally {
      setSidebarBusy(false);
    }
  };
  const saveAll = async () => {
    setBusy(true);
    try {
      const snap = await apiFetch2("/capabilities/save", {
        method: "POST",
        body: JSON.stringify({
          showComposerCredits,
          composerDockPosition,
          iconStyle,
          pollIntervalSec: Number(pollIntervalSec) || 300,
          stripHarnessIdentity,
          poolFailoverEnabled,
          poolRotationStrategy,
          poolPrioritizeExpiring,
          autoClaim,
          keepAliveDaemon,
          baseUrl,
          apiBase,
          sessionOpenCapability,
          sessionCloseCapability,
          credentialRefreshCapability
        })
      });
      onUpdate(snap);
      onNotify?.("ok", "\u754C\u9762\u4E0E\u80FD\u529B\u914D\u7F6E\u5DF2\u4FDD\u5B58");
    } catch (e) {
      onNotify?.("error", e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };
  return /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { className: "dsm-codearts-panel-stack", children: [
    /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { className: "dsm-codearts-pref-group", children: [
      /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("h4", { className: "dsm-codearts-section-title", children: "\u754C\u9762\u663E\u793A\u4E0E\u79EF\u5206\u80F6\u56CA" }),
      /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { className: "dsm-codearts-prefs", children: [
        /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("label", { className: "dsm-codearts-pref", children: [
          /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(
            "input",
            {
              type: "checkbox",
              checked: showComposerCredits,
              onChange: (e) => setShowComposerCredits(e.target.checked)
            }
          ),
          /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("span", { className: "dsm-codearts-pref-copy", children: [
            /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { className: "dsm-codearts-pref-label", children: "\u5728\u5BF9\u8BDD\u6846\u663E\u793A CodeArts \u5269\u4F59\u79EF\u5206\u8BFB\u6570" }),
            /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { className: "dsm-codearts-pref-hint", children: "\u9009\u62E9 CodeArts \u6A21\u578B\u65F6\u5728\u5BF9\u8BDD\u8F93\u5165\u6846\u9644\u8FD1\u663E\u793A\u79EF\u5206\u80F6\u56CA\uFF0C\u70B9\u51FB\u53EF\u5207\u53F7\u4E0E\u5237\u65B0\u3002" })
          ] })
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { className: "dsm-codearts-row", children: [
          /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { className: "dsm-codearts-sub", children: "\u79EF\u5206\u663E\u793A\u4F4D\u7F6E\uFF1A" }),
          /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)(
            "select",
            {
              className: "dsm-codearts-select",
              value: composerDockPosition,
              onChange: (e) => setComposerDockPosition(e.target.value === "dock" ? "dock" : "composer"),
              children: [
                /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("option", { value: "composer", children: "\u8F93\u5165\u6846\u53F3\u4FA7\u5DE5\u5177\u680F" }),
                /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("option", { value: "dock", children: "\u8F93\u5165\u6846\u5E95\u90E8\u72B6\u6001\u680F" })
              ]
            }
          ),
          /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { className: "dsm-codearts-sub", children: "\u56FE\u6807\u98CE\u683C\uFF1A" }),
          /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)(
            "select",
            {
              className: "dsm-codearts-select",
              value: iconStyle,
              onChange: (e) => setIconStyle(e.target.value === "mono" ? "mono" : "color"),
              children: [
                /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("option", { value: "color", children: "\u5F69\u8272\u54C1\u724C\u56FE\u6807" }),
                /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("option", { value: "mono", children: "\u5355\u8272\u6781\u7B80\u56FE\u6807" })
              ]
            }
          )
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { className: "dsm-codearts-row", children: [
          /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { className: "dsm-codearts-sub", children: "\u79EF\u5206\u8F6E\u8BE2\u95F4\u9694\uFF1A" }),
          /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)(
            "select",
            {
              className: "dsm-codearts-select",
              value: String(pollIntervalSec),
              onChange: (e) => setPollIntervalSec(Number(e.target.value) || 300),
              children: [
                /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("option", { value: "60", children: "1 \u5206\u949F" }),
                /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("option", { value: "300", children: "5 \u5206\u949F" }),
                /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("option", { value: "600", children: "10 \u5206\u949F" }),
                /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("option", { value: "1800", children: "30 \u5206\u949F" })
              ]
            }
          )
        ] })
      ] })
    ] }),
    /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { className: "dsm-codearts-pref-group", children: [
      /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("h4", { className: "dsm-codearts-section-title", children: "\u72EC\u7ACB\u5168\u5C4F\u9875\u9762" }),
      /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("label", { className: "dsm-codearts-pref", children: [
        /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(
          "input",
          {
            type: "checkbox",
            checked: sidebarEnabled,
            disabled: sidebarBusy,
            onChange: (e) => {
              void toggleSidebar(e.target.checked);
            }
          }
        ),
        /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("span", { className: "dsm-codearts-pref-copy", children: [
          /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { className: "dsm-codearts-pref-label", children: "\u5728\u5DE6\u4FA7\u8FB9\u680F\u663E\u793A CodeArts \u72EC\u7ACB\u5165\u53E3" }),
          /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { className: "dsm-codearts-pref-hint", children: "\u5F00\u542F\u540E\u53EF\u5728\u4E3B\u754C\u9762\u4FA7\u8FB9\u680F\u76F4\u63A5\u6253\u5F00\u5B8C\u6574\u7BA1\u7406\u9875\u9762\uFF0C\u65E0\u9700\u53CD\u590D\u8FDB\u5165\u8BBE\u7F6E\u5F39\u7A97\u3002" })
        ] })
      ] })
    ] }),
    /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { className: "dsm-codearts-pref-group", children: [
      /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("h4", { className: "dsm-codearts-section-title", children: "\u4E0A\u6E38\u7F51\u5173\u3001\u8D26\u53F7\u6C60\u4E0E\u5BBF\u4E3B\u80FD\u529B" }),
      /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { className: "dsm-codearts-prefs", children: [
        /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("label", { className: "dsm-codearts-pref", children: [
          /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(
            "input",
            {
              type: "checkbox",
              checked: stripHarnessIdentity,
              onChange: (e) => setStripHarnessIdentity(e.target.checked)
            }
          ),
          /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("span", { className: "dsm-codearts-pref-copy", children: [
            /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { className: "dsm-codearts-pref-label", children: "\u5265\u79BB\u5916\u90E8 Agent \u8EAB\u4EFD\u5934\uFF08stripHarnessIdentity\uFF09" }),
            /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { className: "dsm-codearts-pref-hint", children: "\u4EC5\u5411 CodeArts \u53D1\u9001\u63D2\u4EF6\u7EA6\u5B9A\u7684 plugin-name / user-agent\uFF0C\u907F\u514D\u6CC4\u9732\u5176\u5B83\u5BA2\u6237\u7AEF\u7279\u5F81\u3002" })
          ] })
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("label", { className: "dsm-codearts-pref", children: [
          /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(
            "input",
            {
              type: "checkbox",
              checked: poolFailoverEnabled,
              onChange: (e) => setPoolFailoverEnabled(e.target.checked)
            }
          ),
          /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("span", { className: "dsm-codearts-pref-copy", children: [
            /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { className: "dsm-codearts-pref-label", children: "\u542F\u7528\u591A\u8D26\u53F7\u6545\u969C\u8F6C\u79FB\u6C60\uFF08\u4E0D\u8DE8\u8D26\u53F7\u590D\u7528\u4F1A\u8BDD ID\uFF09" }),
            /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { className: "dsm-codearts-pref-hint", children: "\u6309\u5065\u5EB7 / \u51B7\u5374 / \u79EF\u5206\u72B6\u6001\u81EA\u52A8\u5207\u53F7\uFF0C\u652F\u6301 429 \u5E76\u53D1\u69FD\u9000\u907F\u4E0E\u6A21\u578B\u7EA7\u907F\u8BA9\uFF1B\u6BCF\u4E2A\u8D26\u53F7\u72EC\u7ACB\u4F7F\u7528 User-Session-Id\uFF0C\u7EDD\u4E0D\u8DE8\u8D26\u53F7\u5171\u4EAB\u69FD\u4F4D\u3002" })
          ] })
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { className: "dsm-codearts-row", children: [
          /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { className: "dsm-codearts-sub", children: "\u8D26\u53F7\u6C60\u8C03\u5EA6\u7B56\u7565\uFF1A" }),
          /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)(
            "select",
            {
              className: "dsm-codearts-select",
              value: poolRotationStrategy,
              onChange: (e) => setPoolRotationStrategy(e.target.value === "round-robin" ? "round-robin" : "priority"),
              children: [
                /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("option", { value: "priority", children: "\u6309\u4F18\u5148\u7EA7\u987A\u5E8F\uFF08\u4E3B\u53F7\u5F02\u5E38\u624D\u5207\u6362\uFF09" }),
                /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("option", { value: "round-robin", children: "\u5065\u5EB7\u8D26\u53F7\u8F6E\u6362\uFF08Round-Robin\uFF09" })
              ]
            }
          )
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("label", { className: "dsm-codearts-pref", children: [
          /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(
            "input",
            {
              type: "checkbox",
              checked: poolPrioritizeExpiring,
              onChange: (e) => setPoolPrioritizeExpiring(e.target.checked)
            }
          ),
          /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("span", { className: "dsm-codearts-pref-copy", children: [
            /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { className: "dsm-codearts-pref-label", children: "\u4F18\u5148\u6D88\u8017\u6700\u5148\u5230\u671F\u79EF\u5206\u7684\u8D26\u53F7\uFF08poolPrioritizeExpiring\uFF09" }),
            /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { className: "dsm-codearts-pref-hint", children: "\u542F\u7528\u540E\u6309\u5404\u8D26\u53F7\u6700\u65E9\u79EF\u5206\u5230\u671F\u65F6\u95F4\u5347\u5E8F\u8C03\u5EA6\uFF0C\u907F\u514D\u5373\u5C06\u5230\u671F\u7684 7 \u65E5\u6216\u5468\u671F\u79EF\u5206\u8FC7\u671F\u6D6A\u8D39\u3002" })
          ] })
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("label", { className: "dsm-codearts-pref", children: [
          /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(
            "input",
            {
              type: "checkbox",
              checked: autoClaim,
              onChange: (e) => setAutoClaim(e.target.checked)
            }
          ),
          /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("span", { className: "dsm-codearts-pref-copy", children: [
            /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { className: "dsm-codearts-pref-label", children: "\u81EA\u52A8\u9886\u53D6\u6BCF\u65E5\u798F\u5229\uFF08autoClaim\uFF09" }),
            /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { className: "dsm-codearts-pref-hint", children: "\u4FDD\u6D3B\u5DE1\u68C0\u65F6\u81EA\u52A8\u9886\u53D6\u9996\u4E2A\u53EF\u9886\u798F\u5229\uFF1A\u6BCF\u5929\u6700\u591A 6 \u6B21\u3001\u6700\u5C0F\u95F4\u9694 10 \u5206\u949F\uFF0C\u5E42\u7B49\u952E\u5148\u843D\u76D8\u518D\u56DE\u8BFB\u786E\u8BA4\uFF0C\u4E0D\u5192\u5145\u6210\u529F\u3002" })
          ] })
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("label", { className: "dsm-codearts-pref", children: [
          /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(
            "input",
            {
              type: "checkbox",
              checked: keepAliveDaemon,
              onChange: (e) => setKeepAliveDaemon(e.target.checked)
            }
          ),
          /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("span", { className: "dsm-codearts-pref-copy", children: [
            /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { className: "dsm-codearts-pref-label", children: "\u72EC\u7ACB\u7EED\u671F\u5B88\u62A4\u8FDB\u7A0B\uFF08keepAliveDaemon\uFF09" }),
            /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { className: "dsm-codearts-pref-hint", children: "\u5BBF\u4E3B\u9000\u51FA\u540E\u4ECD\u7531\u540E\u53F0\u8FDB\u7A0B\u6BCF 20 \u5206\u949F\u5DE1\u68C0\u5E76\u7EED\u671F\u51ED\u636E\uFF08\u907F\u514D STS \u8FC7\u671F\u540E\u5BF9\u8BDD\u4E2D\u65AD\uFF09\u3002\u5173\u95ED\u5219\u4EC5\u5728\u5BBF\u4E3B\u8FD0\u884C\u65F6\u6BCF 15 \u5206\u949F\u5DE1\u68C0\u3002" })
          ] })
        ] })
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { className: "dsm-codearts-field-grid", children: [
        /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("label", { className: "dsm-codearts-field", children: [
          /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { className: "dsm-codearts-field-label", children: "\u533A\u57DF\u7F51\u5173 Base URL" }),
          /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("input", { className: "dsm-codearts-input", value: baseUrl, onChange: (e) => setBaseUrl(e.target.value) })
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("label", { className: "dsm-codearts-field", children: [
          /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { className: "dsm-codearts-field-label", children: "\u798F\u5229\u7F51\u5173 API Base" }),
          /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("input", { className: "dsm-codearts-input", value: apiBase, onChange: (e) => setApiBase(e.target.value) })
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("label", { className: "dsm-codearts-field", children: [
          /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { className: "dsm-codearts-field-label", children: "\u5BBF\u4E3B Session Open \u80FD\u529B\u540D" }),
          /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("input", { className: "dsm-codearts-input", placeholder: "\u4F8B\u5982 codearts.session.open", value: sessionOpenCapability, onChange: (e) => setSessionOpenCapability(e.target.value) })
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("label", { className: "dsm-codearts-field", children: [
          /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { className: "dsm-codearts-field-label", children: "\u5BBF\u4E3B Session Close \u80FD\u529B\u540D" }),
          /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("input", { className: "dsm-codearts-input", placeholder: "\u4F8B\u5982 codearts.session.close", value: sessionCloseCapability, onChange: (e) => setSessionCloseCapability(e.target.value) })
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("label", { className: "dsm-codearts-field", children: [
          /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { className: "dsm-codearts-field-label", children: "\u5BBF\u4E3B Credential Refresh \u80FD\u529B\u540D" }),
          /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("input", { className: "dsm-codearts-input", placeholder: "\u4F8B\u5982 credential.codearts.refresh", value: credentialRefreshCapability, onChange: (e) => setCredentialRefreshCapability(e.target.value) })
        ] })
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("div", { className: "dsm-codearts-save-bar", children: /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(
        "button",
        {
          type: "button",
          className: "dsm-codearts-btn dsm-codearts-btn-primary",
          disabled: busy,
          onClick: () => {
            void saveAll();
          },
          children: busy ? "\u4FDD\u5B58\u4E2D\u2026" : "\u4FDD\u5B58\u754C\u9762\u4E0E\u80FD\u529B\u914D\u7F6E"
        }
      ) })
    ] }),
    /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { className: "dsm-codearts-pref-group", children: [
      /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("h4", { className: "dsm-codearts-section-title", children: "\u4E0A\u6E38\u534F\u8BAE\u4FDD\u62A4\uFF08\u5DF2\u5185\u7F6E\u542F\u7528\uFF09" }),
      /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("ul", { className: "dsm-codearts-sub", children: [
        /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("li", { children: "\u53CC\u4E3B\u673A\u7B7E\u540D\u5206\u79BB\uFF1Asnap-access \u533A\u57DF API \u4E0D\u7B7E Host\uFF1Bopengw \u798F\u5229\u63A5\u53E3\u7B7E Host \u4E14 domainless\u3002" }),
        /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("li", { children: "\u4F1A\u8BDD\u9694\u79BB\uFF1AUser-Session-Id \u4E25\u683C\u6765\u81EA\u5BBF\u4E3B sessionOpen\uFF0C\u7F3A\u5931\u65F6\u4E0D\u4F2A\u9020\u3001\u4E0D\u8DE8\u8D26\u53F7\u590D\u7528\u3002" }),
        /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("li", { children: "\u6A21\u578B\u7EAA\u5F8B\uFF1Aid \u5927\u5C0F\u5199\u654F\u611F\u67E5\u627E\u5E76\u900F\u4F20\u4E0A\u6E38\u771F\u540D\uFF1B\u798F\u5229\u6E90\u81EA\u52A8\u9644\u5E26 maas_type=benefit\uFF1B\u7A7A\u76EE\u5F55\u4E0D\u786C\u7F16\u7801\u515C\u5E95\u3002" }),
        /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("li", { children: "\u79EF\u5206\u4E0E\u798F\u5229\uFF1AexpireAt \u4FDD\u6301 now..now+7d \u7EDD\u5BF9\u6BEB\u79D2\uFF1B\u603B\u8BA1\u4E0E\u5206\u9879\u5BB9\u5DEE\u53BB\u91CD\uFF1B\u798F\u5229\u5E42\u7B49\u952E\u5148\u843D\u76D8\u518D\u56DE\u8BFB\u786E\u8BA4\u3002" })
      ] })
    ] })
  ] });
}

// src/client/DiagPanel.tsx
var import_jsx_runtime3 = require("react/jsx-runtime");
function DiagPanel(props) {
  const { snapshot } = props;
  const active = snapshot.accounts.find((a) => a.current) ?? snapshot.accounts[0];
  const hostCaps = snapshot.hostCapabilities;
  return /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "dsm-codearts-panel-stack", children: [
    /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "dsm-codearts-diag-grid", children: [
      /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "dsm-codearts-diag-row", children: [
        /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { className: "dsm-codearts-diag-label", children: "\u63D2\u4EF6\u6807\u8BC6 / \u7248\u672C" }),
        /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("span", { className: "dsm-codearts-diag-mono", children: [
          snapshot.plugin,
          " \xB7 v",
          snapshot.version
        ] })
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "dsm-codearts-diag-row", children: [
        /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { className: "dsm-codearts-diag-label", children: "\u4F9B\u5E94\u5546 ID / \u533A\u57DF\u7F51\u5173" }),
        /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("span", { className: "dsm-codearts-diag-mono", children: [
          snapshot.providerId,
          " \xB7 ",
          snapshot.origin
        ] })
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "dsm-codearts-diag-row", children: [
        /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { className: "dsm-codearts-diag-label", children: "\u798F\u5229\u7F51\u5173" }),
        /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { className: "dsm-codearts-diag-mono", children: snapshot.apiBase })
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "dsm-codearts-diag-row", children: [
        /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { className: "dsm-codearts-diag-label", children: "\u5F53\u524D\u8D26\u53F7" }),
        /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { children: active ? active.label + " (AK \xB7\xB7\xB7" + active.accessKeyTail + ")" + (active.expired ? " \xB7 STS \u5DF2\u8FC7\u671F" : "") : "\u672A\u914D\u7F6E" })
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "dsm-codearts-diag-row", children: [
        /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { className: "dsm-codearts-diag-label", children: "\u7EED\u671F\u80FD\u529B\u5C31\u7EEA\u5EA6" }),
        /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { children: active ? active.canRefresh && hostCaps.credentialRefreshConfigured ? "PKCE/Refresh \u5C31\u7EEA + \u5BBF\u4E3B\u80FD\u529B\u5DF2\u914D\u7F6E" : "\u9700\u5BBF\u4E3B\u914D\u7F6E credentialRefreshCapability \u4E14\u51ED\u636E\u542B PKCE \u4E0A\u4E0B\u6587" : "\u672A\u767B\u5F55" })
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "dsm-codearts-diag-row", children: [
        /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { className: "dsm-codearts-diag-label", children: "\u5BBF\u4E3B\u4F1A\u8BDD\u80FD\u529B" }),
        /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("span", { children: [
          "sessionOpen: ",
          hostCaps.sessionOpenConfigured ? "\u5DF2\u914D\u7F6E" : "\u672A\u914D\u7F6E",
          " \xB7 sessionClose: ",
          hostCaps.sessionCloseConfigured ? "\u5DF2\u914D\u7F6E" : "\u672A\u914D\u7F6E"
        ] })
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "dsm-codearts-diag-row", children: [
        /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { className: "dsm-codearts-diag-label", children: "\u76EE\u5F55\u540C\u6B65\u4E0E\u544A\u8B66" }),
        /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("span", { children: [
          snapshot.models.length,
          " \u4E2A\u6A21\u578B",
          snapshot.catalogRefreshedAtMs ? " (" + new Date(snapshot.catalogRefreshedAtMs).toLocaleTimeString() + ")" : "",
          snapshot.catalogWarnings.length > 0 ? " \xB7 " + snapshot.catalogWarnings[0] : ""
        ] })
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "dsm-codearts-diag-row", children: [
        /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { className: "dsm-codearts-diag-label", children: "\u5DF2\u542F\u7528\u6A21\u578B" }),
        /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("span", { children: [
          snapshot.visibleModelIds.length,
          " / ",
          snapshot.models.length
        ] })
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "dsm-codearts-diag-row", children: [
        /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { className: "dsm-codearts-diag-label", children: "\u591A\u8D26\u53F7\u6545\u969C\u8F6C\u79FB\u6C60" }),
        /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { className: "dsm-codearts-diag-mono", children: snapshot.pool ? (snapshot.pool.enabled ? "\u5DF2\u542F\u7528" : "\u672A\u542F\u7528") + " \xB7 \u7B56\u7565 " + (snapshot.pool.strategy === "round-robin" ? "Round-Robin \u8F6E\u6362" : "\u4F18\u5148\u7EA7\u987A\u5E8F") + (snapshot.pool.prioritizeExpiring ? "\uFF08\u5230\u671F\u4F18\u5148\uFF09" : "") + " \xB7 \u5065\u5EB7 " + snapshot.pool.healthyCount + "/" + snapshot.pool.totalMembers + " \xB7 \u51B7\u5374 " + snapshot.pool.coolingCount + " \xB7 \u8017\u5C3D " + snapshot.pool.outOfCreditCount + " \xB7 \u6392\u9664 " + snapshot.pool.rejectedCount + " \xB7 \u5207\u6362 " + snapshot.pool.failoverCount + " \u6B21 / \u8F6E\u6362 " + snapshot.pool.rotationCount + " \u6B21" + (snapshot.pool.lastSweepAtMs ? " \xB7 \u5DE1\u68C0 " + new Date(snapshot.pool.lastSweepAtMs).toLocaleTimeString() : "") : "\u672A\u77E5" })
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "dsm-codearts-diag-row", children: [
        /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { className: "dsm-codearts-diag-label", children: "\u7EED\u671F\u5B88\u62A4\u8FDB\u7A0B" }),
        /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { children: snapshot.keeper ? snapshot.keeper.enabled ? snapshot.keeper.alive ? "\u8FD0\u884C\u4E2D (pid " + (snapshot.keeper.pid ?? "?") + ")" + (snapshot.keeper.lastBeatAt ? " \xB7 \u5FC3\u8DF3 " + new Date(snapshot.keeper.lastBeatAt).toLocaleTimeString() : "") : "\u5DF2\u542F\u7528\u4F46\u672A\u8FD0\u884C" + (snapshot.keeper.error ? " \xB7 " + snapshot.keeper.error : "") : "\u672A\u542F\u7528\uFF08\u5BBF\u4E3B\u5185 15 \u5206\u949F\u5DE1\u68C0\u515C\u5E95\uFF09" : "\u672A\u77E5" })
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "dsm-codearts-diag-row", children: [
        /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { className: "dsm-codearts-diag-label", children: "\u6700\u8FD1\u4E00\u6B21\u7EED\u671F\uFF08\u5F53\u524D\u8D26\u53F7\uFF09" }),
        /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("span", { className: "dsm-codearts-diag-mono", children: [
          active ? active.lastRefreshAt ? new Date(active.lastRefreshAt).toLocaleString() + (active.lastRefreshError ? " \xB7 \u4E0A\u6B21\u9519\u8BEF\uFF1A" + active.lastRefreshError : " \xB7 \u6210\u529F") : active.lastRefreshError ? "\u4ECE\u672A\u6210\u529F \xB7 " + active.lastRefreshError : "\u6682\u65E0\u8BB0\u5F55" : "\u672A\u767B\u5F55",
          active?.refreshCooldownUntil && active.refreshCooldownUntil > Date.now() ? " \xB7 \u51B7\u5374\u81F3 " + new Date(active.refreshCooldownUntil).toLocaleTimeString() : "",
          typeof active?.usedStreak === "number" && active.usedStreak > 0 ? " \xB7 token-used \u8FDE\u51FB " + active.usedStreak : ""
        ] })
      ] }),
      snapshot.usageLedger ? /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)(import_jsx_runtime3.Fragment, { children: [
        /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "dsm-codearts-diag-row", children: [
          /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { className: "dsm-codearts-diag-label", children: "\u4ECA\u65E5\u8C03\u7528\uFF0830 \u5929\u53F0\u8D26\uFF09" }),
          /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("span", { className: "dsm-codearts-diag-mono", children: [
            snapshot.usageLedger.today.requests,
            " \u6B21 \xB7 tokens ",
            snapshot.usageLedger.today.totalTokens.toLocaleString(),
            "\uFF08\u7F13\u5B58 ",
            snapshot.usageLedger.today.cachedTokens.toLocaleString(),
            " \xB7 \u63A8\u7406 ",
            snapshot.usageLedger.today.reasoningTokens.toLocaleString(),
            "\uFF09 \xB7 \u547D\u4E2D\u7387 ",
            Math.round((snapshot.usageLedger.today.cacheHitRate || 0) * 100),
            "%"
          ] })
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "dsm-codearts-diag-row", children: [
          /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { className: "dsm-codearts-diag-label", children: "30 \u5929\u7D2F\u8BA1" }),
          /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("span", { className: "dsm-codearts-diag-mono", children: [
            snapshot.usageLedger.total30d.requests,
            " \u6B21\uFF08\u5931\u8D25 ",
            snapshot.usageLedger.total30d.errors,
            "\uFF09\xB7 tokens ",
            snapshot.usageLedger.total30d.totalTokens.toLocaleString(),
            snapshot.usageLedger.byModel.length > 0 ? " \xB7 \u6700\u5E38\u7528\uFF1A" + snapshot.usageLedger.byModel[0].model + " (" + snapshot.usageLedger.byModel[0].requests + ")" : ""
          ] })
        ] })
      ] }) : null,
      /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "dsm-codearts-diag-row", children: [
        /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { className: "dsm-codearts-diag-label", children: "\u6700\u8FD1\u5931\u8D25\u8BB0\u5F55" }),
        /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { className: "dsm-codearts-diag-mono", children: snapshot.recentFailures.length > 0 ? snapshot.recentFailures.join(" | ") : "\u65E0\u5F02\u5E38" })
      ] })
    ] }),
    /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("section", { className: "dsm-codearts-section", children: [
      /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("h4", { className: "dsm-codearts-section-title", children: "\u8FD0\u884C\u65E5\u5FD7\uFF08\u5DF2\u8131\u654F\uFF09" }),
      /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("div", { className: "dsm-codearts-log-list", children: snapshot.logs.length > 0 ? snapshot.logs.map((line, i) => /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("div", { children: line }, i)) : /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("div", { children: "\u6682\u65E0\u65E5\u5FD7" }) })
    ] })
  ] });
}

// src/client/ModelsPanel.tsx
var import_react3 = require("react");
var import_jsx_runtime4 = require("react/jsx-runtime");
var BUDGET_PRESETS = [
  { label: "\u9ED8\u8BA4", value: 0 },
  { label: "64K", value: 65536 },
  { label: "128K", value: 131072 },
  { label: "200K", value: 2e5 },
  { label: "256K", value: 262144 },
  { label: "512K", value: 524288 },
  { label: "1M", value: 1e6 }
];
var EFFORT_LABELS = Object.fromEntries(
  REASONING_EFFORTS.map((effort) => [effort.id, effort.name])
);
function fmtK(tokens) {
  if (!tokens || tokens <= 0) return "\u2014";
  if (tokens >= 1e6) return (tokens / 1e6).toFixed(1).replace(/\.0$/, "") + "M";
  if (tokens >= 1e3) return Math.round(tokens / 1e3) + "K";
  return String(tokens);
}
function sameArr(a, b) {
  if (a.length !== b.length) return false;
  const sa = [...a].sort();
  const sb = [...b].sort();
  return sa.every((v, i) => v === sb[i]);
}
function sameOrder(a, b) {
  if (a.length !== b.length) return false;
  return a.every((v, i) => v === b[i]);
}
function normalizeEffortDict(d) {
  const out = {};
  for (const [k, v] of Object.entries(d || {})) {
    const clean = String(v || "").trim().toLowerCase();
    if (clean) out[k] = clean === "off" ? "none" : clean;
  }
  return out;
}
function sameDict(a, b) {
  const ka = Object.keys(a).filter((k) => a[k] !== void 0 && a[k] !== "" && a[k] !== 0).sort();
  const kb = Object.keys(b).filter((k) => b[k] !== void 0 && b[k] !== "" && b[k] !== 0).sort();
  if (ka.length !== kb.length) return false;
  return ka.every((k, i) => k === kb[i] && a[k] === b[k]);
}
function formatProbe(probe) {
  if (!probe) return null;
  if (!probe.ok) return "\u2715 " + (probe.error || "\u6D4B\u8BD5\u5931\u8D25") + " \xB7 " + probe.latencyMs + " ms";
  const parts = ["\u2713 \u53EF\u7528", probe.latencyMs + " ms"];
  if (probe.ttftMs !== void 0) parts.push("\u9996\u5B57 " + probe.ttftMs + " ms");
  if (probe.tokensPerSec !== void 0) parts.push(probe.tokensPerSec + " tok/s");
  return parts.join(" \xB7 ");
}
function moveModelId(ids, sourceId, targetId, pos) {
  const clean = ids.filter((id) => id !== sourceId);
  const idx = clean.indexOf(targetId);
  if (idx < 0) return ids;
  const insertAt = pos === "after" ? idx + 1 : idx;
  clean.splice(insertAt, 0, sourceId);
  return clean;
}
function ModelsPanel(props) {
  const { snapshot, apiFetch: apiFetch2, onUpdate, onNotify } = props;
  const [busy, setBusy] = (0, import_react3.useState)();
  const defaultImgIds = snapshot.imageSelectionExplicit ? snapshot.capabilities.imageModelIds : snapshot.models.filter((m) => m.vision).map((m) => m.id);
  const serverOrderIds = snapshot.models.map((m) => m.id);
  const [orderedIds, setOrderedIds] = (0, import_react3.useState)(serverOrderIds);
  const [visibleIds, setVisibleIds] = (0, import_react3.useState)(snapshot.visibleModelIds);
  const [imageIds, setImageIds] = (0, import_react3.useState)(defaultImgIds);
  const normalizedServerEfforts = normalizeEffortDict(snapshot.capabilities.defaultEfforts);
  const [defaultEfforts, setDefaultEfforts] = (0, import_react3.useState)(normalizedServerEfforts);
  const [contextOverrides, setContextOverrides] = (0, import_react3.useState)(snapshot.capabilities.contextOverrides);
  const dragIdRef = (0, import_react3.useRef)(null);
  const [dragId, setDragId] = (0, import_react3.useState)(null);
  const [dropTarget, setDropTarget] = (0, import_react3.useState)(null);
  (0, import_react3.useEffect)(() => {
    setOrderedIds(snapshot.models.map((m) => m.id));
  }, [snapshot.models.map((m) => m.id).join(",")]);
  (0, import_react3.useEffect)(() => {
    setVisibleIds(snapshot.visibleModelIds);
  }, [snapshot.visibleModelIds.join(",")]);
  (0, import_react3.useEffect)(() => {
    setImageIds(
      snapshot.imageSelectionExplicit ? snapshot.capabilities.imageModelIds : snapshot.models.filter((m) => m.vision).map((m) => m.id)
    );
  }, [snapshot.imageSelectionExplicit, snapshot.capabilities.imageModelIds.join(","), snapshot.models.length]);
  (0, import_react3.useEffect)(() => {
    setDefaultEfforts(normalizeEffortDict(snapshot.capabilities.defaultEfforts));
  }, [JSON.stringify(snapshot.capabilities.defaultEfforts)]);
  (0, import_react3.useEffect)(() => {
    setContextOverrides(snapshot.capabilities.contextOverrides);
  }, [JSON.stringify(snapshot.capabilities.contextOverrides)]);
  const orderedModels = (0, import_react3.useMemo)(
    () => sortModelsByOrder(snapshot.models, orderedIds),
    [snapshot.models, orderedIds]
  );
  const dirty = !sameArr(visibleIds, snapshot.visibleModelIds) || !sameArr(imageIds, defaultImgIds) || !sameDict(defaultEfforts, normalizedServerEfforts) || !sameDict(contextOverrides, snapshot.capabilities.contextOverrides) || !sameOrder(orderedIds, serverOrderIds);
  const runAction = async (tag, fn) => {
    setBusy(tag);
    try {
      const msg = await fn();
      if (msg) onNotify?.("ok", msg);
    } catch (e) {
      onNotify?.("error", e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(void 0);
    }
  };
  const toggleVisible = (id) => {
    setVisibleIds((prev) => prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]);
  };
  const toggleImage = (id) => {
    setImageIds((prev) => prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]);
  };
  const persistOrder = async (nextOrder) => {
    setOrderedIds(nextOrder);
    await runAction("saveOrder", async () => {
      const res = await apiFetch2("/models/save", {
        method: "POST",
        body: JSON.stringify({ modelOrder: nextOrder })
      });
      onUpdate(res.snapshot);
      return "\u6A21\u578B\u6392\u5E8F\u5DF2\u4FDD\u5B58\u5E76\u540C\u6B65\u81F3 DSH";
    });
  };
  const clearDrag = () => {
    dragIdRef.current = null;
    setDragId(null);
    setDropTarget(null);
  };
  return /* @__PURE__ */ (0, import_jsx_runtime4.jsxs)("section", { className: "dsm-codearts-models", "aria-label": "\u6A21\u578B", children: [
    /* @__PURE__ */ (0, import_jsx_runtime4.jsxs)("div", { className: "dsm-codearts-models-head", children: [
      /* @__PURE__ */ (0, import_jsx_runtime4.jsxs)("div", { className: "dsm-codearts-models-title-wrap", children: [
        /* @__PURE__ */ (0, import_jsx_runtime4.jsxs)("h4", { className: "dsm-codearts-models-title", children: [
          /* @__PURE__ */ (0, import_jsx_runtime4.jsxs)("span", { children: [
            "\u6A21\u578B\u76EE\u5F55 (",
            snapshot.models.length,
            ")"
          ] }),
          dirty ? /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("span", { className: "dsm-codearts-models-dirty", children: "\u6709\u672A\u4FDD\u5B58\u4FEE\u6539" }) : null
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime4.jsxs)("p", { className: "dsm-codearts-sub", children: [
          "\u4E09\u6E90\u5408\u5E76\uFF08agent \u2192 builtin \u2192 benefit\uFF09\uFF0Cid \u5927\u5C0F\u5199\u654F\u611F \xB7 \u62D6\u62FD\u884C\u53EF\u6392\u5E8F \xB7 \u5DF2\u542F\u7528 ",
          visibleIds.length,
          " \u4E2A\u6A21\u578B"
        ] })
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime4.jsxs)("div", { className: "dsm-codearts-models-head-actions", children: [
        /* @__PURE__ */ (0, import_jsx_runtime4.jsx)(
          "button",
          {
            type: "button",
            className: "dsm-codearts-btn dsm-codearts-btn-outline dsm-codearts-btn-sm",
            disabled: !!busy,
            onClick: () => runAction("refreshModels", async () => {
              const res = await apiFetch2("/models/refresh", {
                method: "POST",
                body: JSON.stringify({})
              });
              onUpdate(res.snapshot);
              return "\u5DF2\u4ECE CodeArts \u5237\u65B0\u6A21\u578B\u76EE\u5F55";
            }),
            children: busy === "refreshModels" ? "\u5237\u65B0\u4E2D\u2026" : "\u4ECE CodeArts \u5237\u65B0"
          }
        ),
        /* @__PURE__ */ (0, import_jsx_runtime4.jsx)(
          "button",
          {
            type: "button",
            className: "dsm-codearts-btn dsm-codearts-btn-outline dsm-codearts-btn-sm",
            disabled: !!busy || snapshot.models.length === 0,
            onClick: () => runAction("probeEnabled", async () => {
              const res = await apiFetch2("/models/probe-batch", {
                method: "POST",
                body: JSON.stringify({ mode: "enabled" })
              });
              onUpdate(res.snapshot);
              return "\u5DF2\u5B8C\u6210\u542F\u7528\u6A21\u578B\u8FDE\u901A\u6027\u6D4B\u8BD5";
            }),
            children: busy === "probeEnabled" ? "\u6D4B\u8BD5\u4E2D\u2026" : "\u4E00\u952E\u6D4B\u8BD5\u542F\u7528\u6A21\u578B"
          }
        ),
        /* @__PURE__ */ (0, import_jsx_runtime4.jsx)(
          "button",
          {
            type: "button",
            className: "dsm-codearts-btn dsm-codearts-btn-outline dsm-codearts-btn-sm",
            disabled: !!busy || snapshot.models.length === 0,
            onClick: () => runAction("speedEnabled", async () => {
              const res = await apiFetch2("/models/probe-batch", {
                method: "POST",
                body: JSON.stringify({ mode: "speedtest" })
              });
              onUpdate(res.snapshot);
              return "\u5DF2\u5B8C\u6210\u542F\u7528\u6A21\u578B\u6D4B\u901F";
            }),
            children: busy === "speedEnabled" ? "\u6D4B\u901F\u4E2D\u2026" : "\u4E00\u952E\u6D4B\u901F\u542F\u7528\u6A21\u578B"
          }
        )
      ] })
    ] }),
    snapshot.models.length === 0 ? /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("p", { className: "dsm-codearts-off-notice", children: snapshot.catalogWarnings.length > 0 ? snapshot.catalogWarnings[0] : "\u8BE5\u8D26\u53F7\u6CA1\u6709\u8FD4\u56DE\u4EFB\u4F55\u53EF\u7528\u6A21\u578B\uFF08\u5BFC\u5165\u5E76\u914D\u7F6E\u51ED\u636E\u540E\u53EF\u4ECE CodeArts \u5237\u65B0\u771F\u5B9E\u6A21\u578B\u76EE\u5F55\uFF09" }) : /* @__PURE__ */ (0, import_jsx_runtime4.jsx)(
      "div",
      {
        className: "dsm-codearts-model-list",
        onDragOver: (e) => {
          e.preventDefault();
        },
        children: orderedModels.map((model) => {
          const enabled = visibleIds.includes(model.id);
          const imgOn = imageIds.includes(model.id);
          const probe = snapshot.probes[model.id];
          const probeText = formatProbe(probe);
          const budget = contextOverrides[model.id] ?? 0;
          const effort = defaultEfforts[model.id] ?? "";
          const isDragging = dragId === model.id;
          const dropClass = dropTarget?.id === model.id ? dropTarget.pos === "before" ? " dsm-codearts-model-row-drop-before" : " dsm-codearts-model-row-drop-after" : "";
          return /* @__PURE__ */ (0, import_jsx_runtime4.jsxs)(
            "div",
            {
              draggable: !busy,
              onDragStart: (e) => {
                const target = e.target;
                if (target && /^(INPUT|SELECT|OPTION|TEXTAREA|BUTTON)$/.test(target.tagName)) {
                  e.preventDefault();
                  return;
                }
                dragIdRef.current = model.id;
                setDragId(model.id);
                e.dataTransfer.effectAllowed = "move";
                e.dataTransfer.setData("text/plain", model.id);
              },
              onDragOver: (e) => {
                e.preventDefault();
                const sourceId = dragIdRef.current;
                if (!sourceId || sourceId === model.id) {
                  if (dropTarget) setDropTarget(null);
                  return;
                }
                e.dataTransfer.dropEffect = "move";
                const rect = e.currentTarget.getBoundingClientRect();
                const pos = e.clientY < rect.top + rect.height / 2 ? "before" : "after";
                if (dropTarget?.id !== model.id || dropTarget.pos !== pos) {
                  setDropTarget({ id: model.id, pos });
                }
              },
              onDrop: (e) => {
                e.preventDefault();
                const sourceId = dragIdRef.current || e.dataTransfer.getData("text/plain");
                const rect = e.currentTarget.getBoundingClientRect();
                const pos = dropTarget?.id === model.id ? dropTarget.pos : e.clientY < rect.top + rect.height / 2 ? "before" : "after";
                clearDrag();
                if (!sourceId || sourceId === model.id) return;
                const nextOrder = moveModelId(orderedModels.map((m) => m.id), sourceId, model.id, pos);
                if (!sameOrder(nextOrder, orderedModels.map((m) => m.id))) {
                  void persistOrder(nextOrder);
                }
              },
              onDragEnd: clearDrag,
              className: "dsm-codearts-model-row" + (enabled ? "" : " dsm-codearts-model-row-disabled") + (isDragging ? " dsm-codearts-model-row-dragging" : "") + dropClass,
              children: [
                /* @__PURE__ */ (0, import_jsx_runtime4.jsxs)("div", { className: "dsm-codearts-model-head", children: [
                  /* @__PURE__ */ (0, import_jsx_runtime4.jsxs)("div", { style: { display: "flex", alignItems: "center", gap: 4, flex: 1, minWidth: 0 }, children: [
                    /* @__PURE__ */ (0, import_jsx_runtime4.jsx)(
                      "span",
                      {
                        className: "dsm-codearts-drag-handle",
                        title: "\u62D6\u62FD\u8C03\u6574\u6A21\u578B\u987A\u5E8F",
                        "aria-label": "\u62D6\u62FD\u6392\u5E8F " + model.name,
                        children: "\u22EE\u22EE"
                      }
                    ),
                    /* @__PURE__ */ (0, import_jsx_runtime4.jsxs)("label", { className: "dsm-codearts-model-enabled", children: [
                      /* @__PURE__ */ (0, import_jsx_runtime4.jsx)(
                        "input",
                        {
                          type: "checkbox",
                          checked: enabled,
                          onChange: () => toggleVisible(model.id)
                        }
                      ),
                      /* @__PURE__ */ (0, import_jsx_runtime4.jsxs)("span", { className: "dsm-codearts-model-copy", children: [
                        /* @__PURE__ */ (0, import_jsx_runtime4.jsxs)("span", { className: "dsm-codearts-model-name", children: [
                          /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("span", { children: model.name }),
                          model.name !== model.id ? /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("span", { className: "dsm-codearts-code", children: model.id }) : null
                        ] }),
                        model.benefit ? /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("span", { className: "dsm-codearts-badge dsm-codearts-badge-amber", children: "\u798F\u5229 \xB7 maas_type" }) : /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("span", { className: "dsm-codearts-badge dsm-codearts-badge-gray", children: model.source })
                      ] })
                    ] })
                  ] }),
                  /* @__PURE__ */ (0, import_jsx_runtime4.jsxs)("div", { className: "dsm-codearts-model-controls", children: [
                    /* @__PURE__ */ (0, import_jsx_runtime4.jsxs)("label", { className: "dsm-codearts-inline-check", children: [
                      /* @__PURE__ */ (0, import_jsx_runtime4.jsx)(
                        "input",
                        {
                          type: "checkbox",
                          checked: imgOn,
                          onChange: () => toggleImage(model.id)
                        }
                      ),
                      /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("span", { children: "\u56FE\u7247" })
                    ] }),
                    /* @__PURE__ */ (0, import_jsx_runtime4.jsx)(
                      "select",
                      {
                        className: "dsm-codearts-context-budget",
                        value: budget,
                        "aria-label": model.id + " \u4E0A\u4E0B\u6587\u9884\u7B97",
                        onChange: (e) => {
                          const val = Number(e.target.value);
                          setContextOverrides((prev) => {
                            const next = { ...prev };
                            if (val > 0) next[model.id] = val;
                            else delete next[model.id];
                            return next;
                          });
                        },
                        children: BUDGET_PRESETS.map((p) => /* @__PURE__ */ (0, import_jsx_runtime4.jsxs)("option", { value: p.value, children: [
                          "\u4E0A\u4E0B\u6587: ",
                          p.label
                        ] }, p.value))
                      }
                    ),
                    /* @__PURE__ */ (0, import_jsx_runtime4.jsxs)(
                      "select",
                      {
                        className: "dsm-codearts-effort-select",
                        value: effort,
                        "aria-label": model.id + " \u9ED8\u8BA4\u63A8\u7406\u5F3A\u5EA6",
                        onChange: (e) => {
                          const val = e.target.value;
                          setDefaultEfforts((prev) => {
                            const next = { ...prev };
                            if (val) next[model.id] = val;
                            else delete next[model.id];
                            return next;
                          });
                        },
                        children: [
                          /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("option", { value: "", children: "\u63A8\u7406: \u9ED8\u8BA4" }),
                          (model.efforts?.length ? model.efforts : REASONING_EFFORTS.map((effort2) => effort2.id)).map((ef) => /* @__PURE__ */ (0, import_jsx_runtime4.jsxs)("option", { value: ef, children: [
                            "\u63A8\u7406: ",
                            EFFORT_LABELS[ef] || ef
                          ] }, ef))
                        ]
                      }
                    ),
                    /* @__PURE__ */ (0, import_jsx_runtime4.jsx)(
                      "button",
                      {
                        type: "button",
                        className: "dsm-codearts-btn dsm-codearts-btn-outline dsm-codearts-btn-sm",
                        disabled: !!busy,
                        onClick: () => runAction("probe-" + model.id, async () => {
                          const res = await apiFetch2("/models/probe", {
                            method: "POST",
                            body: JSON.stringify({ modelId: model.id, speedtest: false })
                          });
                          onUpdate(res.snapshot);
                          const p = res.snapshot?.probes?.[model.id];
                          if (p && !p.ok) throw new Error((model.name || model.id) + " \u6D4B\u8BD5\u5931\u8D25\uFF1A" + (p.error || "\u672A\u77E5\u9519\u8BEF"));
                          return (model.name || model.id) + (p ? " \u6D4B\u8BD5\u901A\u8FC7\uFF08" + p.latencyMs + " ms\uFF09" : " \u6D4B\u8BD5\u5B8C\u6210");
                        }),
                        children: "\u6D4B\u8BD5"
                      }
                    ),
                    /* @__PURE__ */ (0, import_jsx_runtime4.jsx)(
                      "button",
                      {
                        type: "button",
                        className: "dsm-codearts-btn dsm-codearts-btn-outline dsm-codearts-btn-sm",
                        disabled: !!busy,
                        onClick: () => runAction("speed-" + model.id, async () => {
                          const res = await apiFetch2("/models/probe", {
                            method: "POST",
                            body: JSON.stringify({ modelId: model.id, speedtest: true })
                          });
                          onUpdate(res.snapshot);
                          const p = res.snapshot?.probes?.[model.id];
                          if (p && !p.ok) throw new Error((model.name || model.id) + " \u6D4B\u901F\u5931\u8D25\uFF1A" + (p.error || "\u672A\u77E5\u9519\u8BEF"));
                          return (model.name || model.id) + (p ? " \u6D4B\u901F\u5B8C\u6210\uFF08" + p.latencyMs + " ms\uFF09" : " \u6D4B\u901F\u5B8C\u6210");
                        }),
                        children: "\u6D4B\u901F"
                      }
                    )
                  ] })
                ] }),
                /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("div", { className: "dsm-codearts-model-details", children: /* @__PURE__ */ (0, import_jsx_runtime4.jsxs)("div", { className: "dsm-codearts-model-meta", children: [
                  /* @__PURE__ */ (0, import_jsx_runtime4.jsxs)("span", { children: [
                    "\u4E0A\u4E0B\u6587 ",
                    fmtK(model.contextWindow)
                  ] }),
                  /* @__PURE__ */ (0, import_jsx_runtime4.jsxs)("span", { children: [
                    "\u6700\u5927\u8F93\u51FA ",
                    fmtK(model.maxTokens)
                  ] }),
                  model.description ? /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("span", { children: model.description }) : null
                ] }) }),
                probeText ? /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("p", { className: probe?.ok ? "dsm-codearts-probe-line dsm-codearts-probe-ok" : "dsm-codearts-probe-line dsm-codearts-probe-bad", children: probeText }) : null
              ]
            },
            model.id
          );
        })
      }
    ),
    dirty ? /* @__PURE__ */ (0, import_jsx_runtime4.jsxs)("div", { className: "dsm-codearts-save-bar", children: [
      /* @__PURE__ */ (0, import_jsx_runtime4.jsx)(
        "button",
        {
          type: "button",
          className: "dsm-codearts-btn dsm-codearts-btn-outline",
          disabled: !!busy,
          onClick: () => {
            setOrderedIds(serverOrderIds);
            setVisibleIds(snapshot.visibleModelIds);
            setImageIds(defaultImgIds);
            setDefaultEfforts(normalizedServerEfforts);
            setContextOverrides(snapshot.capabilities.contextOverrides);
          },
          children: "\u653E\u5F03\u4FEE\u6539"
        }
      ),
      /* @__PURE__ */ (0, import_jsx_runtime4.jsx)(
        "button",
        {
          type: "button",
          className: "dsm-codearts-btn dsm-codearts-btn-primary",
          disabled: !!busy,
          onClick: () => runAction("saveModels", async () => {
            const res = await apiFetch2("/models/save", {
              method: "POST",
              body: JSON.stringify({
                modelOrder: orderedIds,
                visibleModelIds: visibleIds,
                imageModelIds: imageIds,
                defaultEfforts,
                contextOverrides
              })
            });
            onUpdate(res.snapshot);
            return "\u6A21\u578B\u914D\u7F6E\u5DF2\u4FDD\u5B58\u5E76\u901A\u77E5 DSH \u5237\u65B0\u6A21\u578B\u5217\u8868";
          }),
          children: busy === "saveModels" ? "\u4FDD\u5B58\u4E2D\u2026" : "\u4FDD\u5B58\u6A21\u578B\u914D\u7F6E"
        }
      )
    ] }) : null
  ] });
}

// src/icon.mjs
var ICON = "data:image/png;base64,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";

// src/client/PluginIcon.tsx
var import_jsx_runtime5 = require("react/jsx-runtime");
function PluginIcon(props) {
  const { size = 40, className, mono = false, style } = props;
  return /* @__PURE__ */ (0, import_jsx_runtime5.jsx)(
    "img",
    {
      src: ICON,
      width: size,
      height: size,
      alt: "",
      "aria-hidden": "true",
      draggable: false,
      className,
      style: {
        borderRadius: size >= 28 ? 9 : 5,
        objectFit: "cover",
        flexShrink: 0,
        filter: mono ? "grayscale(1)" : void 0,
        ...style
      }
    }
  );
}

// src/client/styles.ts
var CODEARTS_CARD_CSS = [
  ".dsm-codearts-btn{appearance:none;font:inherit;cursor:pointer;border:1px solid transparent;border-radius:8px;padding:5px 14px;font-size:13px;line-height:1.5;display:inline-flex;align-items:center;justify-content:center;gap:6px;white-space:nowrap}",
  ".dsm-codearts-btn:focus-visible{outline:2px solid var(--dsw-alias-brand-primary,#5686fe);outline-offset:1px}",
  ".dsm-codearts-btn:disabled{opacity:.45;cursor:default}",
  ".dsm-codearts-btn-outline{border-color:var(--dsw-alias-border-l2,#3a3d45);color:var(--dsw-alias-label-secondary,#c6c9d0);background:transparent;font-weight:500}",
  ".dsm-codearts-btn-outline:hover:not(:disabled){color:var(--dsw-alias-label-primary,#e6e6e6);border-color:var(--dsw-alias-label-dimmed,#777);background:rgba(127,127,127,.08)}",
  ".dsm-codearts-btn-primary{background:var(--dsw-alias-label-primary,#e6e6e6);color:var(--dsw-alias-bg-layer-3,#202126);border-color:transparent;font-weight:600}",
  ".dsm-codearts-btn-primary:hover:not(:disabled){opacity:.9}",
  ".dsm-codearts-btn-danger{border-color:rgba(239,68,68,.4);color:var(--dsw-alias-state-error-primary,#ef4444);background:transparent;font-weight:500}",
  ".dsm-codearts-btn-danger:hover:not(:disabled){background:rgba(239,68,68,.08)}",
  ".dsm-codearts-btn-sm{padding:3px 10px;font-size:11px;line-height:16px}",
  ".dsm-codearts-page{box-sizing:border-box;height:100%;display:flex;flex-direction:column;align-items:center;gap:20px;padding:28px clamp(24px,4vw,48px) 48px;overflow:auto;color:var(--dsw-alias-label-primary,#e6e6e6);font-family:inherit}",
  ".dsm-codearts-page>*{width:100%;max-width:1120px}",
  ".dsm-codearts-page-head{display:flex;flex-direction:column;gap:6px;background:var(--dsw-alias-bg-layer-1,#17181b);border-radius:12px;padding:10px 12px}",
  ".dsm-codearts-page-back{appearance:none;font:inherit;cursor:pointer;border:1px solid var(--dsw-alias-border-l2,#36373b);background:var(--dsw-alias-bg-layer-1,#17181b);color:var(--dsw-alias-label-secondary,#c7c7c7);border-radius:8px;padding:5px 12px;display:inline-flex;align-items:center;gap:6px;align-self:flex-start;font-size:13px;line-height:20px}",
  ".dsm-codearts-page-back:hover{color:var(--dsw-alias-label-primary,#e6e6e6);border-color:var(--dsw-alias-label-dimmed,#777)}",
  ".dsm-codearts-page-icon{width:40px;height:40px;border-radius:9px;align-self:flex-start;margin-top:8px;flex:none}",
  ".dsm-codearts-page-title{margin:0;font-size:20px;font-weight:600;line-height:1.4}",
  ".dsm-codearts-page-desc{margin:0;font-size:13px;line-height:1.5;color:var(--dsw-alias-label-tertiary,#999)}",
  ".dsm-codearts-settings{height:auto;min-height:0;padding:0;gap:14px;overflow:visible}",
  ".dsm-codearts-settings>*{max-width:none}",
  ".dsm-codearts-settings .dsm-codearts-settings-head{display:grid;grid-template-columns:auto minmax(0,1fr);column-gap:10px;row-gap:2px;align-items:center;background:var(--dsw-alias-bg-layer-1,#17181b);border-radius:12px;padding:10px 12px}",
  ".dsm-codearts-settings .dsm-codearts-page-icon{width:28px;height:28px;border-radius:6px;margin-top:0;grid-row:1}",
  ".dsm-codearts-settings .dsm-codearts-page-title{font-size:15px;line-height:22px;grid-row:1;min-width:0}",
  ".dsm-codearts-settings .dsm-codearts-page-desc{grid-column:1/-1;font-size:12px;line-height:18px}",
  ".dsm-codearts-usage{--dsm-codearts-surface:var(--dsw-alias-bg-layer-1,#17181b);display:flex;flex-direction:column;gap:16px;margin:0;padding:0;background:var(--dsm-codearts-surface);border-radius:12px}",
  ".dsm-codearts-page:not(.dsm-codearts-settings) .dsm-codearts-page-body .dsm-codearts-usage{--dsm-codearts-surface:var(--dsw-alias-bg-layer-3,#202126);padding:20px;border:1px solid var(--dsw-alias-border-l2,#36373b)}",
  ".dsm-codearts-status-bar{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:10px 12px;border:1px solid var(--dsw-alias-border-l2,#3a3d45);border-radius:10px;background:var(--dsw-alias-bg-layer-2,#232529)}",
  ".dsm-codearts-status-left{display:flex;align-items:center;gap:8px;min-width:0;font-size:13px;font-weight:600;flex-wrap:wrap}",
  ".dsm-codearts-dot{display:inline-block;width:8px;height:8px;border-radius:50%;flex:none}",
  ".dsm-codearts-switch{display:inline-flex;align-items:center;gap:8px;cursor:pointer;font-size:12px;color:var(--dsw-alias-label-secondary,#c6c9d0);flex:none}",
  ".dsm-codearts-switch input{margin:0;cursor:pointer;accent-color:var(--dsw-alias-brand-primary,#5686fe)}",
  ".dsm-codearts-panels{position:sticky;top:-1px;z-index:2;display:flex;align-items:stretch;gap:2px;margin:0;border-bottom:1px solid var(--dsw-alias-border-l1,rgba(127,127,127,.24));background:var(--dsm-codearts-surface)}",
  ".dsm-codearts-panel-tab{appearance:none;font:inherit;cursor:pointer;border:0;background:transparent;padding:7px 11px;margin-bottom:-1px;border-bottom:2px solid transparent;color:var(--dsw-alias-label-tertiary,#999);font-size:13px;font-weight:600;line-height:20px;white-space:nowrap;transition:color .15s,border-color .15s}",
  '.dsm-codearts-panel-tab:hover:not([aria-selected="true"]){color:var(--dsw-alias-label-primary,#e6e6e6)}',
  ".dsm-codearts-panel-tab:focus-visible{outline:2px solid var(--dsw-alias-brand-primary,#5686fe);outline-offset:1px}",
  '.dsm-codearts-panel-tab[aria-selected="true"]{color:var(--dsw-alias-label-primary,#e6e6e6);border-bottom-color:var(--dsw-alias-brand-primary,#5686fe)}',
  ".dsm-codearts-panel{margin:0;display:flex;flex-direction:column;gap:16px}",
  ".dsm-codearts-panel[hidden]{display:none!important}",
  ".dsm-codearts-panel-stack{display:flex;flex-direction:column;gap:18px}",
  ".dsm-codearts-off-notice{margin:0;padding:8px 10px;border-radius:8px;background:var(--dsw-alias-bg-layer-3,#2a2c33);border:1px solid var(--dsw-alias-border-l2,#36373b);font-size:12px;line-height:18px;color:var(--dsw-alias-label-tertiary,#999)}",
  ".dsm-codearts-error{margin:0;padding:8px 10px;border-radius:8px;background:rgba(239,68,68,.1);border:1px solid rgba(239,68,68,.35);font-size:12px;line-height:18px;color:var(--dsw-alias-state-error-primary,#ef4444)}",
  ".dsm-codearts-ok-banner{margin:0;padding:8px 10px;border-radius:8px;background:rgba(34,160,107,.1);border:1px solid rgba(34,160,107,.35);font-size:12px;line-height:18px;color:var(--dsw-alias-state-success-primary,#22a06b)}",
  ".dsm-codearts-section{display:flex;flex-direction:column;gap:10px;padding:0;border:0;background:transparent}",
  ".dsm-codearts-section+.dsm-codearts-section{border-top:1px solid var(--dsw-alias-border-l2,#36373b);padding-top:14px}",
  ".dsm-codearts-section-head{display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:8px}",
  ".dsm-codearts-section-title{margin:0;font-size:14px;font-weight:600;line-height:20px;color:var(--dsw-alias-label-primary,#e6e6e6)}",
  ".dsm-codearts-credits-hero{display:flex;align-items:baseline;flex-wrap:wrap;gap:10px 12px}",
  ".dsm-codearts-credits-num{font-size:24px;font-weight:700;font-variant-numeric:tabular-nums;line-height:1.1}",
  ".dsm-codearts-pool-cards{display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:8px}",
  ".dsm-codearts-pool-card{padding:10px 12px;border:1px solid var(--dsw-alias-border-l2,#36373b);border-radius:10px;background:var(--dsw-alias-bg-layer-2,#232529);display:flex;flex-direction:column;gap:4px}",
  ".dsm-codearts-pool-card-head{display:flex;align-items:baseline;justify-content:space-between;gap:8px;font-size:12px}",
  ".dsm-codearts-pool-card-name{font-weight:600;color:var(--dsw-alias-label-primary,#e6e6e6)}",
  ".dsm-codearts-pool-card-val{font-weight:600;font-variant-numeric:tabular-nums;color:var(--dsw-alias-label-primary,#e6e6e6)}",
  ".dsm-codearts-pool-card-sub{font-size:11px;line-height:16px;color:var(--dsw-alias-label-tertiary,#999)}",
  ".dsm-codearts-row{display:flex;align-items:center;flex-wrap:wrap;gap:8px}",
  ".dsm-codearts-field-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:8px 12px}",
  ".dsm-codearts-field{display:flex;flex-direction:column;gap:4px;min-width:0}",
  ".dsm-codearts-field-label{font-size:12px;color:var(--dsw-alias-label-secondary,#c6c9d0);font-weight:500}",
  ".dsm-codearts-input{font:inherit;font-size:12px;padding:6px 9px;border-radius:7px;border:1px solid var(--dsw-alias-border-l2,#3a3d45);background:var(--dsw-alias-bg-layer-3,#2a2c33);color:var(--dsw-alias-label-primary,#e6e6e6);min-width:140px;width:100%;box-sizing:border-box}",
  ".dsm-codearts-textarea{font:inherit;font-size:12px;padding:7px 9px;border-radius:7px;border:1px solid var(--dsw-alias-border-l2,#3a3d45);background:var(--dsw-alias-bg-layer-3,#2a2c33);color:var(--dsw-alias-label-primary,#e6e6e6);width:100%;min-height:66px;resize:vertical;box-sizing:border-box;font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace}",
  ".dsm-codearts-select{font:inherit;font-size:12px;padding:6px 9px;border-radius:7px;border:1px solid var(--dsw-alias-border-l2,#3a3d45);background:var(--dsw-alias-bg-layer-3,#2a2c33);color:var(--dsw-alias-label-primary,#e6e6e6)}",
  ".dsm-codearts-sub{margin:0;color:var(--dsw-alias-label-tertiary,#999);font-size:12px;line-height:18px}",
  ".dsm-codearts-code{font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:11px;color:var(--dsw-alias-label-tertiary,#999)}",
  ".dsm-codearts-badge{flex:none;display:inline-flex;align-items:center;padding:0 7px;border-radius:999px;font-size:10px;line-height:16px;font-weight:600;white-space:nowrap;color:var(--dsm-codearts-promo,var(--dsw-alias-brand-primary,#5686fe));background:rgba(255,255,255,.08);background:color-mix(in srgb,var(--dsm-codearts-promo,var(--dsw-alias-brand-primary,#5686fe)) 16%,transparent);border:1px solid color-mix(in srgb,var(--dsm-codearts-promo,var(--dsw-alias-brand-primary,#5686fe)) 40%,transparent)}",
  ".dsm-codearts-badge-green{--dsm-codearts-promo:var(--dsw-alias-state-success-primary,#22a06b)}",
  ".dsm-codearts-badge-blue{--dsm-codearts-promo:var(--dsw-alias-brand-primary,#5686fe)}",
  ".dsm-codearts-badge-amber{--dsm-codearts-promo:var(--dsw-alias-state-warn-primary,#f59e0b)}",
  ".dsm-codearts-badge-red{--dsm-codearts-promo:var(--dsw-alias-state-error-primary,#ef4444)}",
  ".dsm-codearts-badge-gray{--dsm-codearts-promo:var(--dsw-alias-label-tertiary,#888)}",
  ".dsm-codearts-candidate{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:8px 10px;border-radius:8px;border:1px solid var(--dsw-alias-border-l2,#36373b);background:var(--dsw-alias-bg-layer-2,#232529)}",
  ".dsm-codearts-candidate-meta{display:flex;flex-direction:column;gap:2px;min-width:0}",
  ".dsm-codearts-candidate-title{display:flex;align-items:center;flex-wrap:wrap;gap:6px;font-size:13px;font-weight:500}",
  ".dsm-codearts-models{display:flex;flex-direction:column;gap:10px}",
  ".dsm-codearts-models-head{display:flex;align-items:flex-start;justify-content:space-between;gap:8px 12px;flex-wrap:wrap}",
  ".dsm-codearts-models-title-wrap{min-width:0}",
  ".dsm-codearts-models-title{margin:0;color:var(--dsw-alias-label-primary,#e6e6e6);font-size:14px;font-weight:600;line-height:20px;display:flex;align-items:center;gap:8px}",
  ".dsm-codearts-models-dirty{padding:1px 6px;border-radius:6px;background:var(--dsw-alias-state-warn-primary,#f59e0b);color:#1b1d22;font-size:11px;font-weight:600;line-height:16px}",
  ".dsm-codearts-models-head-actions{display:flex;align-items:center;gap:8px;flex-wrap:wrap;justify-content:flex-end}",
  ".dsm-codearts-model-list{display:flex;flex-direction:column;border:1px solid var(--dsw-alias-border-l2,#36373b);border-radius:10px;overflow:hidden}",
  ".dsm-codearts-model-row{display:grid;grid-template-columns:minmax(0,1fr);gap:7px;padding:10px 12px;background:var(--dsw-alias-bg-layer-2,#232529);transition:opacity .16s}",
  ".dsm-codearts-model-row+.dsm-codearts-model-row{border-top:1px solid var(--dsw-alias-border-l2,#36373b)}",
  ".dsm-codearts-model-row-disabled{opacity:.55}",
  ".dsm-codearts-model-head{display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:12px;row-gap:8px;min-width:0}",
  ".dsm-codearts-model-enabled{display:flex;align-items:center;gap:8px;min-width:0;cursor:pointer;flex:1}",
  ".dsm-codearts-model-enabled input{margin:0;accent-color:var(--dsw-alias-brand-primary,#5686fe);flex:none}",
  ".dsm-codearts-model-copy{display:flex;align-items:baseline;flex-wrap:wrap;gap:4px 8px;min-width:0}",
  ".dsm-codearts-model-name{display:inline-flex;align-items:baseline;gap:7px;color:var(--dsw-alias-label-primary,#e6e6e6);font-size:13px;font-weight:500;line-height:19px}",
  ".dsm-codearts-model-rate{color:var(--dsw-alias-label-tertiary,#999);font-size:11px;font-weight:400;line-height:16px;font-variant-numeric:tabular-nums}",
  ".dsm-codearts-model-controls{display:flex;align-items:center;flex-wrap:wrap;gap:10px;row-gap:8px;flex:none}",
  ".dsm-codearts-inline-check{display:inline-flex;align-items:center;gap:5px;cursor:pointer;color:var(--dsw-alias-label-secondary,#c6c9d0);font-size:11px;line-height:16px;white-space:nowrap}",
  ".dsm-codearts-inline-check input{margin:0;accent-color:var(--dsw-alias-brand-primary,#5686fe)}",
  ".dsm-codearts-context-budget{margin:0;min-inline-size:58px;padding:2px 4px;border:1px solid var(--dsw-alias-border-l2,#3a3d45);border-radius:6px;background:var(--dsw-alias-bg-layer-3,#2a2c33);color:var(--dsw-alias-label-secondary,#c6c9d0);font-family:inherit;font-size:11px;line-height:16px;cursor:pointer}",
  ".dsm-codearts-model-details{display:flex;align-items:center;justify-content:space-between;gap:12px;min-width:0;padding-inline-start:22px}",
  ".dsm-codearts-model-meta{display:flex;align-items:center;gap:7px 12px;flex-wrap:wrap;color:var(--dsw-alias-label-tertiary,#999);font-size:11px;line-height:16px}",
  ".dsm-codearts-effort-select{font:inherit;font-size:11px;line-height:15px;color:var(--dsw-alias-label-secondary,#c6c9d0);background:rgba(174,179,187,.11);border:1px solid transparent;border-radius:999px;padding:1px 6px;cursor:pointer}",
  ".dsm-codearts-probe-line{margin:0;padding-inline-start:22px;font-size:11px;line-height:16px;font-variant-numeric:tabular-nums;word-break:break-word}",
  ".dsm-codearts-probe-ok{color:var(--dsw-alias-state-success-primary,#22a06b)}",
  ".dsm-codearts-probe-bad{color:var(--dsw-alias-state-error-primary,#ef4444)}",
  ".dsm-codearts-save-bar{display:flex;align-items:center;justify-content:flex-end;gap:8px;padding-top:12px;border-top:1px solid var(--dsw-alias-border-l2,#36373b)}",
  ".dsm-codearts-prefs{display:flex;flex-direction:column;gap:12px;padding:0}",
  ".dsm-codearts-pref{display:flex;align-items:flex-start;gap:10px;cursor:pointer;font-size:13px;line-height:18px;color:var(--dsw-alias-label-secondary,#c6c9d0)}",
  ".dsm-codearts-pref input{margin:3px 0 0;flex:none;accent-color:var(--dsw-alias-brand-primary,#5686fe)}",
  ".dsm-codearts-pref-copy{display:flex;flex-direction:column;gap:3px;min-width:0}",
  ".dsm-codearts-pref-label{font-weight:500;color:var(--dsw-alias-label-primary,#e6e6e6)}",
  ".dsm-codearts-pref-hint{margin:0;font-size:12px;line-height:17px;color:var(--dsw-alias-label-tertiary,#999)}",
  ".dsm-codearts-pref-group{display:flex;flex-direction:column;gap:10px;border-top:1px solid var(--dsw-alias-border-l2,#36373b);padding-top:14px}",
  ".dsm-codearts-panel-stack>.dsm-codearts-pref-group:first-child{border-top:0;padding-top:0}",
  ".dsm-codearts-diag-grid{display:flex;flex-direction:column;border:1px solid var(--dsw-alias-border-l2,#36373b);border-radius:10px;overflow:hidden}",
  ".dsm-codearts-diag-row{display:flex;align-items:baseline;justify-content:space-between;gap:16px;padding:8px 12px;font-size:12px}",
  ".dsm-codearts-diag-row+.dsm-codearts-diag-row{border-top:1px solid var(--dsw-alias-border-l1,rgba(127,127,127,.24))}",
  ".dsm-codearts-diag-label{flex:none;color:var(--dsw-alias-label-tertiary,#999);font-size:12px;line-height:18px}",
  ".dsm-codearts-diag-mono{font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;word-break:break-all;text-align:right}",
  ".dsm-codearts-log-list{max-height:180px;overflow:auto;display:flex;flex-direction:column;gap:4px;padding:8px 10px;border:1px solid var(--dsw-alias-border-l2,#36373b);border-radius:8px;font-size:11px;font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;color:var(--dsw-alias-label-tertiary,#9ca3af)}",
  ".dsm-codearts-composer-credits{display:inline-flex;align-items:center;min-width:0}",
  ".dsm-codearts-composer-trigger{appearance:none;display:inline-flex;align-items:center;padding:2px 6px;border:0;border-radius:6px;background:transparent;font-size:12px;line-height:18px;color:var(--dsw-alias-label-tertiary,#999);white-space:nowrap;cursor:pointer;font-variant-numeric:tabular-nums}",
  ".dsm-codearts-composer-trigger:hover{background:var(--dsw-alias-interactive-bg-hover,rgba(127,127,127,.14))}",
  ".dsm-codearts-composer-panel{position:fixed;z-index:1100;box-sizing:border-box;width:min(276px,calc(100vw - 24px));padding:12px;border:1px solid var(--dsw-alias-border-l1,rgba(127,127,127,.28));border-radius:var(--dsw-radius-lg,14px);background:var(--dsw-specific-menu,Canvas);box-shadow:var(--dsw-elevation-prominent,0 8px 32px rgba(0,0,0,.22));backdrop-filter:var(--dsw-menu-backdrop-filter,none);font-size:12px;line-height:18px;color:var(--dsw-alias-label-secondary,#444)}",
  ".dsm-codearts-composer-head{display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:8px}",
  ".dsm-codearts-composer-title{font-size:13px;font-weight:600;color:var(--dsw-alias-label-primary,CanvasText)}",
  ".dsm-codearts-composer-table{width:100%;border-collapse:collapse;font-size:12px}",
  ".dsm-codearts-composer-table th,.dsm-codearts-composer-table td{padding:4px 2px;text-align:left}",
  ".dsm-codearts-composer-num{text-align:right!important;font-variant-numeric:tabular-nums}",
  ".dsm-codearts-composer-switch{appearance:none;border:0;background:transparent;padding:2px 0;margin:0;font:inherit;color:inherit;display:inline-flex;align-items:center;gap:6px;cursor:pointer;text-align:left}",
  ".dsm-codearts-composer-switch:hover:not(:disabled){color:var(--dsw-alias-brand-primary,#5686fe)}",
  ".dsm-codearts-model-tag{display:inline-flex;align-items:center;padding:0 6px;border-radius:999px;font-size:10px;line-height:16px;background:rgba(217,45,32,.12);color:#e11d48;margin-left:6px}",
  ".dsm-codearts-acc-summary{display:flex;align-items:center;flex-wrap:wrap;gap:6px 10px;font-size:12px;color:var(--dsw-alias-label-secondary,#c6c9d0)}",
  ".dsm-codearts-acc-total{font-weight:700;font-variant-numeric:tabular-nums;color:var(--dsw-alias-state-success-primary,#22a06b)}",
  ".dsm-codearts-acc-list{display:flex;flex-direction:column;border:1px solid var(--dsw-alias-border-l2,#36373b);border-radius:10px;overflow:hidden;background:var(--dsw-alias-bg-layer-2,#232529)}",
  ".dsm-codearts-acc-row{display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:8px 12px;padding:9px 12px;transition:background .15s}",
  ".dsm-codearts-acc-row+.dsm-codearts-acc-row{border-top:1px solid var(--dsw-alias-border-l2,#36373b)}",
  ".dsm-codearts-acc-row-active{background:color-mix(in srgb,var(--dsw-alias-brand-primary,#5686fe) 7%,var(--dsw-alias-bg-layer-2,#232529))}",
  ".dsm-codearts-acc-left{display:flex;align-items:center;flex-wrap:wrap;gap:6px 8px;min-width:0;flex:1 1 240px}",
  ".dsm-codearts-acc-idx{font-size:11px;font-variant-numeric:tabular-nums;color:var(--dsw-alias-label-tertiary,#888);min-width:20px}",
  ".dsm-codearts-acc-pick{appearance:none;border:0;background:transparent;padding:0;margin:0;font:inherit;color:var(--dsw-alias-label-primary,#e6e6e6);font-size:13px;font-weight:600;display:inline-flex;align-items:center;gap:6px;cursor:pointer;text-align:left}",
  ".dsm-codearts-acc-pick:hover:not(:disabled){color:var(--dsw-alias-brand-primary,#5686fe)}",
  ".dsm-codearts-acc-pick:disabled{cursor:default}",
  ".dsm-codearts-acc-ttl{font-size:11px;line-height:16px;color:var(--dsw-alias-label-tertiary,#999);font-variant-numeric:tabular-nums}",
  ".dsm-codearts-acc-right{display:flex;align-items:center;flex-wrap:wrap;gap:6px 8px;justify-content:flex-end}",
  ".dsm-codearts-credits-trigger{appearance:none;font:inherit;cursor:pointer;display:inline-flex;align-items:center;gap:5px;padding:4px 10px;border-radius:8px;border:1px solid color-mix(in srgb,var(--dsw-alias-brand-primary,#5686fe) 42%,transparent);background:color-mix(in srgb,var(--dsw-alias-brand-primary,#5686fe) 12%,transparent);color:var(--dsw-alias-brand-primary,#5686fe);font-size:12px;font-weight:600;line-height:16px;font-variant-numeric:tabular-nums;white-space:nowrap}",
  ".dsm-codearts-credits-trigger:hover{background:color-mix(in srgb,var(--dsw-alias-brand-primary,#5686fe) 20%,transparent)}",
  '.dsm-codearts-credits-trigger[aria-expanded="true"]{border-color:var(--dsw-alias-brand-primary,#5686fe);background:color-mix(in srgb,var(--dsw-alias-brand-primary,#5686fe) 22%,transparent)}',
  ".dsm-codearts-credits-popover{position:fixed;z-index:1200;box-sizing:border-box;width:min(312px,calc(100vw - 24px));padding:12px;border:1px solid var(--dsw-alias-border-l1,rgba(127,127,127,.28));border-radius:12px;background:var(--dsw-specific-menu,var(--dsw-alias-bg-layer-3,#232529));box-shadow:var(--dsw-elevation-prominent,0 10px 32px rgba(0,0,0,.32));backdrop-filter:var(--dsw-menu-backdrop-filter,none);font-size:12px;line-height:18px;color:var(--dsw-alias-label-primary,#e6e6e6)}",
  ".dsm-codearts-pop-total{display:flex;align-items:baseline;justify-content:space-between;gap:8px;padding:8px 10px;border-radius:8px;background:var(--dsw-alias-bg-layer-2,rgba(127,127,127,.1));margin-bottom:10px}",
  ".dsm-codearts-pop-total-label{font-size:12px;font-weight:600;color:var(--dsw-alias-label-secondary,#c6c9d0)}",
  ".dsm-codearts-pop-total-val{font-size:15px;font-weight:700;font-variant-numeric:tabular-nums;color:var(--dsw-alias-state-success-primary,#22a06b)}",
  ".dsm-codearts-pop-sec{font-size:11px;font-weight:600;color:var(--dsw-alias-label-tertiary,#999);margin-bottom:8px}",
  ".dsm-codearts-pop-rows{display:flex;flex-direction:column;gap:8px}",
  ".dsm-codearts-pop-row{display:flex;flex-direction:column;gap:4px}",
  ".dsm-codearts-pop-row-head{display:flex;align-items:baseline;justify-content:space-between;gap:8px;font-size:12px}",
  ".dsm-codearts-pop-row-name{color:var(--dsw-alias-label-secondary,#c6c9d0);font-weight:500}",
  ".dsm-codearts-pop-row-val{font-variant-numeric:tabular-nums;font-weight:600;color:var(--dsw-alias-state-success-primary,#22a06b)}",
  ".dsm-codearts-pop-row-zero{color:var(--dsw-alias-label-tertiary,#888);font-weight:500}",
  ".dsm-codearts-pop-bar{height:4px;border-radius:999px;background:rgba(127,127,127,.22);overflow:hidden}",
  ".dsm-codearts-pop-bar-fill{height:100%;border-radius:999px;transition:width .2s}",
  ".dsm-codearts-pop-foot{margin-top:10px;padding-top:8px;border-top:1px solid var(--dsw-alias-border-l1,rgba(127,127,127,.2));display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:4px 8px;font-size:11px;color:var(--dsw-alias-label-tertiary,#999)}",
  ".dsm-codearts-model-row-dragging{opacity:.45}",
  ".dsm-codearts-model-row-drop-before{box-shadow:inset 0 2px 0 var(--dsw-alias-brand-primary,#5686fe)}",
  ".dsm-codearts-model-row-drop-after{box-shadow:inset 0 -2px 0 var(--dsw-alias-brand-primary,#5686fe)}",
  ".dsm-codearts-drag-handle{display:inline-flex;align-items:center;justify-content:center;width:18px;height:22px;flex:none;cursor:grab;user-select:none;color:var(--dsw-alias-label-tertiary,#888);font-size:13px;line-height:1;letter-spacing:-1px;border-radius:4px}",
  ".dsm-codearts-drag-handle:hover{color:var(--dsw-alias-label-primary,#e6e6e6);background:rgba(127,127,127,.14)}",
  ".dsm-codearts-drag-handle:active{cursor:grabbing}",
  ".dsm-codearts-pool-bar{display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:8px;padding:7px 10px;border-radius:8px;background:var(--dsw-alias-bg-layer-2,rgba(127,127,127,.07));border:1px solid var(--dsw-alias-border-l1,rgba(127,127,127,.18));margin-bottom:8px;font-size:12px}",
  ".dsm-codearts-pool-left{display:flex;align-items:center;flex-wrap:wrap;gap:8px}",
  ".dsm-codearts-pool-right{display:flex;align-items:center;flex-wrap:wrap;gap:6px}",
  ".dsm-codearts-seg{display:inline-flex;align-items:center;border:1px solid var(--dsw-alias-border-l1,rgba(127,127,127,.26));border-radius:6px;overflow:hidden}",
  ".dsm-codearts-seg-btn{padding:2px 8px;border:0;background:transparent;color:var(--dsw-alias-label-secondary,#a1a1aa);font-size:11px;cursor:pointer;line-height:18px}",
  ".dsm-codearts-seg-btn:hover{color:var(--dsw-alias-label-primary,#e6e6e6);background:rgba(127,127,127,.1)}",
  ".dsm-codearts-seg-btn-active{background:var(--dsw-alias-brand-primary,#5686fe);color:#fff !important}",
  ".dsm-codearts-icon-btn{padding:2px 6px;border-radius:5px;border:1px solid var(--dsw-alias-border-l1,rgba(127,127,127,.24));background:transparent;color:var(--dsw-alias-label-secondary,#a1a1aa);font-size:11px;line-height:16px;cursor:pointer}",
  ".dsm-codearts-icon-btn:hover:not(:disabled){color:var(--dsw-alias-label-primary,#e6e6e6);background:rgba(127,127,127,.12)}",
  ".dsm-codearts-icon-btn:disabled{opacity:.38;cursor:not-allowed}",
  ".dsm-codearts-exp-queue{display:flex;flex-direction:column;gap:8px;padding:10px 12px;border:1px solid var(--dsw-alias-border-l2,#36373b);border-radius:10px;background:var(--dsw-alias-bg-layer-2,#232529)}",
  ".dsm-codearts-exp-queue-head{display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:8px}",
  ".dsm-codearts-exp-queue-title{margin:0;font-size:12px;font-weight:600;color:var(--dsw-alias-label-secondary,#c6c9d0)}",
  ".dsm-codearts-exp-queue-list{display:flex;flex-direction:column;gap:6px}",
  ".dsm-codearts-exp-queue-item{display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:6px 10px;padding:6px 8px;border-radius:7px;background:var(--dsw-alias-bg-layer-3,#2a2c33);border:1px solid var(--dsw-alias-border-l1,rgba(127,127,127,.18));font-size:12px}",
  ".dsm-codearts-exp-queue-main{display:flex;align-items:center;flex-wrap:wrap;gap:6px;min-width:0}",
  ".dsm-codearts-exp-queue-meta{display:flex;align-items:center;flex-wrap:wrap;gap:8px;font-size:11px;color:var(--dsw-alias-label-tertiary,#999);font-variant-numeric:tabular-nums}",
  ".dsm-codearts-exp-toggle{appearance:none;border:0;background:transparent;padding:2px 4px;font:inherit;font-size:11px;color:var(--dsw-alias-brand-primary,#5686fe);cursor:pointer}",
  ".dsm-codearts-exp-toggle:hover{text-decoration:underline}",
  ".dsm-codearts-pop-batches{margin-top:8px;padding-top:8px;border-top:1px solid var(--dsw-alias-border-l1,rgba(127,127,127,.2));display:flex;flex-direction:column;gap:4px}",
  ".dsm-codearts-pop-batch-row{display:flex;align-items:baseline;justify-content:space-between;gap:8px;font-size:11px;color:var(--dsw-alias-label-tertiary,#999);font-variant-numeric:tabular-nums}",
  ".dsm-codearts-composer-exp{margin-bottom:6px;padding:4px 7px;border-radius:6px;background:rgba(245,158,11,.12);border:1px solid rgba(245,158,11,.3);font-size:11px;line-height:16px;color:var(--dsw-alias-state-warn-primary,#f59e0b)}",
  ".dsm-codearts-composer-sub{display:block;font-size:10px;line-height:14px;color:var(--dsw-alias-label-tertiary,#888);font-variant-numeric:tabular-nums}",
  ".dsm-codearts-toast-host{position:fixed;top:16px;right:20px;z-index:2147483000;pointer-events:none;display:flex;flex-direction:column;gap:8px;max-width:min(380px,calc(100vw - 32px))}",
  ".dsm-codearts-toast{pointer-events:auto;display:flex;align-items:flex-start;gap:10px;padding:10px 12px;border-radius:10px;border:1px solid var(--dsw-alias-border-l2,rgba(127,127,127,.28));background:var(--dsw-alias-bg-layer-1,#1e2025);color:var(--dsw-alias-label-primary,#f3f4f6);box-shadow:0 10px 28px rgba(0,0,0,.32);font-size:12px;line-height:18px;animation:dsm-codearts-toast-in .16s ease-out}",
  ".dsm-codearts-toast-ok{border-color:rgba(34,160,107,.55);background:linear-gradient(180deg,rgba(34,160,107,.16),rgba(34,160,107,.08)),var(--dsw-alias-bg-layer-1,#1e2025)}",
  ".dsm-codearts-toast-error{border-color:rgba(239,68,68,.55);background:linear-gradient(180deg,rgba(239,68,68,.18),rgba(239,68,68,.09)),var(--dsw-alias-bg-layer-1,#1e2025)}",
  ".dsm-codearts-toast-icon{flex:none;display:inline-flex;align-items:center;justify-content:center;width:18px;height:18px;margin-top:1px;border-radius:999px;font-size:11px;font-weight:700}",
  ".dsm-codearts-toast-ok .dsm-codearts-toast-icon{background:rgba(34,160,107,.2);color:var(--dsw-alias-state-success-primary,#22a06b)}",
  ".dsm-codearts-toast-error .dsm-codearts-toast-icon{background:rgba(239,68,68,.2);color:var(--dsw-alias-state-error-primary,#ef4444)}",
  ".dsm-codearts-toast-text{flex:1;min-width:0;word-break:break-word}",
  ".dsm-codearts-toast-close{flex:none;appearance:none;border:0;background:transparent;color:var(--dsw-alias-label-tertiary,#9ca3af);cursor:pointer;padding:0 2px;font-size:15px;line-height:18px}",
  ".dsm-codearts-toast-close:hover{color:var(--dsw-alias-label-primary,#f3f4f6)}",
  "@keyframes dsm-codearts-toast-in{from{opacity:0;transform:translateY(-6px)}to{opacity:1;transform:translateY(0)}}"
].join("\n");

// src/client/CodeArtsCard.tsx
var import_jsx_runtime6 = require("react/jsx-runtime");
function resolveRequestUrl(logical) {
  const base = typeof document !== "undefined" ? document.baseURI : void 0;
  if (!base) return logical;
  try {
    const u = new URL(logical.replace(/^\//, ""), base);
    return u.pathname + u.search;
  } catch {
    return logical;
  }
}
async function apiFetch(subPath, init) {
  const res = await fetch(resolveRequestUrl(ROUTE_PREFIX + subPath), {
    credentials: "same-origin",
    ...init,
    headers: {
      accept: "application/json",
      ...init?.body ? { "content-type": "application/json" } : {},
      ...init?.headers ?? {}
    }
  });
  const text = await res.text();
  let data;
  try {
    data = text ? JSON.parse(text) : {};
  } catch {
    throw new Error("Invalid response (" + res.status + ")");
  }
  const errMsg = typeof data?.error === "string" ? data.error : data?.error?.message;
  if (!res.ok || errMsg) throw new Error(errMsg || "Request failed (" + res.status + ")");
  return data;
}
var SNAPSHOT_CACHE_KEY = "dsh-connect-codearts/snapshot-cache/v1";
var SNAPSHOT_CACHE_MAX_CHARS = 512 * 1024;
function readCachedSnapshot() {
  try {
    if (typeof window === "undefined" || !window.localStorage) return void 0;
    const raw = window.localStorage.getItem(SNAPSHOT_CACHE_KEY);
    if (!raw) return void 0;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") return void 0;
    if (!Array.isArray(parsed.accounts) || !parsed.capabilities) return void 0;
    return parsed;
  } catch {
    return void 0;
  }
}
function writeCachedSnapshot(snap) {
  try {
    if (typeof window === "undefined" || !window.localStorage) return;
    const text = JSON.stringify({ ...snap, logs: [], recentFailures: [] });
    if (text.length > SNAPSHOT_CACHE_MAX_CHARS) return;
    window.localStorage.setItem(SNAPSHOT_CACHE_KEY, text);
  } catch {
  }
}
function mergeSnapshots(prev, next) {
  if (!prev) return next;
  const merged = { ...next };
  if (!next.models?.length && prev.models?.length) merged.models = prev.models;
  if (!next.visibleModelIds?.length && prev.visibleModelIds?.length) merged.visibleModelIds = prev.visibleModelIds;
  if (!next.credits && prev.credits) merged.credits = prev.credits;
  if (!next.creditsSummary && prev.creditsSummary) merged.creditsSummary = prev.creditsSummary;
  if (Array.isArray(next.accounts) && Array.isArray(prev.accounts)) {
    const prevById = new Map(prev.accounts.map((a) => [a.id, a]));
    merged.accounts = next.accounts.map((acc) => {
      const old = prevById.get(acc.id);
      if (!old) return acc;
      if (acc.credits) {
        return {
          ...acc,
          expiringSoonAmount: acc.expiringSoonAmount ?? old.expiringSoonAmount,
          nearestExpireAt: acc.nearestExpireAt ?? old.nearestExpireAt,
          nearestBatchAmount: acc.nearestBatchAmount ?? old.nearestBatchAmount,
          batches: acc.batches?.length ? acc.batches : old.batches
        };
      }
      return old.credits ? {
        ...acc,
        credits: old.credits,
        expiringSoonAmount: acc.expiringSoonAmount ?? old.expiringSoonAmount,
        nearestExpireAt: acc.nearestExpireAt ?? old.nearestExpireAt,
        nearestBatchAmount: acc.nearestBatchAmount ?? old.nearestBatchAmount,
        batches: acc.batches?.length ? acc.batches : old.batches
      } : acc;
    });
  }
  const nextCampaigns = next.welfare?.campaigns ?? [];
  if (!nextCampaigns.length && (prev.welfare?.campaigns?.length ?? 0) > 0) {
    merged.welfare = { ...next.welfare, campaigns: prev.welfare.campaigns };
  }
  return merged;
}
function dotColor(status, enabled = true) {
  if (!enabled) return "var(--dsw-alias-label-dimmed, #71717a)";
  if (status === "signed-in") return "var(--dsw-alias-state-success-primary, #22a06b)";
  if (status === "error") return "var(--dsw-alias-state-error-primary, #d92d20)";
  return "var(--dsw-alias-label-dimmed, #71717a)";
}
function CodeArtsCard(props) {
  const [panel, setPanel] = (0, import_react4.useState)("account");
  const [snapshot, setSnapshot] = (0, import_react4.useState)(() => readCachedSnapshot());
  const [loadErr, setLoadErr] = (0, import_react4.useState)();
  const [toggling, setToggling] = (0, import_react4.useState)(false);
  const [toast, setToast] = (0, import_react4.useState)(null);
  const mounted = (0, import_react4.useRef)(true);
  const painted = (0, import_react4.useRef)(snapshot !== void 0);
  const snapshotRef = (0, import_react4.useRef)(snapshot);
  const toastTimerRef = (0, import_react4.useRef)(null);
  const toastSeqRef = (0, import_react4.useRef)(0);
  (0, import_react4.useEffect)(() => {
    mounted.current = true;
    if (typeof document !== "undefined") {
      const cssId = "dsh-connect-codearts/client.css";
      let tag = document.querySelector('style[data-plugin-css="' + cssId + '"]');
      if (!tag) {
        tag = document.createElement("style");
        tag.dataset.plugin = "dsh-connect-codearts";
        tag.dataset.pluginCss = cssId;
        document.head.appendChild(tag);
      }
      tag.textContent = CODEARTS_CARD_CSS;
    }
    return () => {
      mounted.current = false;
      if (toastTimerRef.current !== null && typeof window !== "undefined") {
        window.clearTimeout(toastTimerRef.current);
        toastTimerRef.current = null;
      }
    };
  }, []);
  const dismissToast = (0, import_react4.useCallback)(() => {
    if (toastTimerRef.current !== null && typeof window !== "undefined") {
      window.clearTimeout(toastTimerRef.current);
      toastTimerRef.current = null;
    }
    setToast(null);
  }, []);
  const notify = (0, import_react4.useCallback)((kind, text) => {
    if (!mounted.current || !text) return;
    if (toastTimerRef.current !== null && typeof window !== "undefined") {
      window.clearTimeout(toastTimerRef.current);
      toastTimerRef.current = null;
    }
    const id = ++toastSeqRef.current;
    setToast({ id, kind, text });
    const ms = kind === "error" ? 5500 : 3e3;
    if (typeof window !== "undefined") {
      toastTimerRef.current = window.setTimeout(() => {
        toastTimerRef.current = null;
        if (mounted.current) setToast((prev) => prev?.id === id ? null : prev);
      }, ms);
    }
  }, []);
  const syncSnapshot = (0, import_react4.useCallback)((snap) => {
    if (!mounted.current) return;
    const merged = mergeSnapshots(snapshotRef.current, snap);
    painted.current = true;
    snapshotRef.current = merged;
    writeCachedSnapshot(merged);
    setSnapshot(merged);
    props.onSidebarPanelChanged?.(snap.capabilities.sidebarPanelEnabled);
    props.onIconStyleChanged?.(snap.capabilities.iconStyle === "mono");
  }, [props.onSidebarPanelChanged, props.onIconStyleChanged]);
  const loadSnapshot = (0, import_react4.useCallback)(async () => {
    try {
      const fast = await apiFetch("/snapshot");
      if (!mounted.current) return;
      setLoadErr(void 0);
      syncSnapshot(fast);
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      if (mounted.current) {
        if (!painted.current) setLoadErr(msg);
        else notify("error", msg);
      }
      return;
    }
    try {
      const data = await apiFetch("/snapshot?detail=1");
      if (!mounted.current) return;
      syncSnapshot(data);
    } catch {
    }
  }, [syncSnapshot, notify]);
  (0, import_react4.useEffect)(() => {
    void loadSnapshot();
  }, [loadSnapshot]);
  const enabled = snapshot?.enabled !== false;
  const activeAccount = snapshot?.accounts.find((a) => a.current) ?? snapshot?.accounts[0];
  const iconMono = snapshot?.capabilities.iconStyle === "mono";
  const onToggleEnabled = async (next) => {
    setToggling(true);
    try {
      const snap = await apiFetch("/toggle", {
        method: "POST",
        body: JSON.stringify({ enabled: next })
      });
      syncSnapshot(snap);
      notify("ok", next ? "CodeArts \u4F9B\u5E94\u5546\u5DF2\u542F\u7528" : "CodeArts \u4F9B\u5E94\u5546\u5DF2\u505C\u7528");
    } catch (e) {
      if (mounted.current) notify("error", e instanceof Error ? e.message : String(e));
    } finally {
      if (mounted.current) setToggling(false);
    }
  };
  const innerBody = /* @__PURE__ */ (0, import_jsx_runtime6.jsxs)("div", { className: "dsm-codearts-usage", children: [
    loadErr && !snapshot ? /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("p", { className: "dsm-codearts-error", role: "alert", children: loadErr }) : null,
    snapshot ? /* @__PURE__ */ (0, import_jsx_runtime6.jsxs)("div", { className: "dsm-codearts-status-bar", children: [
      /* @__PURE__ */ (0, import_jsx_runtime6.jsxs)("div", { className: "dsm-codearts-status-left", children: [
        /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("span", { className: "dsm-codearts-dot", style: { background: dotColor(snapshot.status, enabled) } }),
        /* @__PURE__ */ (0, import_jsx_runtime6.jsxs)("span", { children: [
          "CodeArts \xB7 \u534E\u4E3A\u4E91",
          activeAccount ? " \xB7 " + activeAccount.label : " \xB7 \u5C1A\u672A\u914D\u7F6E\u8D26\u53F7"
        ] }),
        snapshot.credits && snapshot.credits.available > 0 ? /* @__PURE__ */ (0, import_jsx_runtime6.jsxs)("span", { className: "dsm-codearts-badge dsm-codearts-badge-gray", children: [
          snapshot.credits.available.toLocaleString(),
          " \u79EF\u5206"
        ] }) : /* @__PURE__ */ (0, import_jsx_runtime6.jsxs)("span", { className: "dsm-codearts-badge dsm-codearts-badge-gray", children: [
          "v",
          snapshot.version,
          " \xB7 ",
          snapshot.models.length,
          " \u6A21\u578B"
        ] })
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime6.jsxs)("label", { className: "dsm-codearts-switch", children: [
        /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(
          "input",
          {
            type: "checkbox",
            checked: enabled,
            disabled: toggling,
            onChange: (e) => {
              void onToggleEnabled(e.target.checked);
            }
          }
        ),
        /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("span", { children: enabled ? "\u5DF2\u542F\u7528" : "\u5DF2\u505C\u7528" })
      ] })
    ] }) : null,
    snapshot && !enabled ? /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("p", { className: "dsm-codearts-off-notice", children: "CodeArts \u4F9B\u5E94\u5546\u5DF2\u505C\u7528\uFF0C\u5F00\u542F\u4E0A\u65B9\u5F00\u5173\u540E\u53EF\u5728 DSH \u6A21\u578B\u9009\u62E9\u5668\u4E2D\u4F7F\u7528 CodeArts \u6A21\u578B\u3002" }) : null,
    snapshot ? /* @__PURE__ */ (0, import_jsx_runtime6.jsxs)(import_jsx_runtime6.Fragment, { children: [
      /* @__PURE__ */ (0, import_jsx_runtime6.jsxs)("div", { className: "dsm-codearts-panels", role: "tablist", "aria-label": "CodeArts \u7BA1\u7406\u5206\u9875", children: [
        /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(
          "button",
          {
            type: "button",
            role: "tab",
            id: "dsm-codearts-tab-account",
            "aria-selected": panel === "account",
            "aria-controls": "dsm-codearts-panel-account",
            className: "dsm-codearts-panel-tab",
            onClick: () => setPanel("account"),
            children: "\u8D26\u53F7\u4E0E\u79EF\u5206"
          }
        ),
        /* @__PURE__ */ (0, import_jsx_runtime6.jsxs)(
          "button",
          {
            type: "button",
            role: "tab",
            id: "dsm-codearts-tab-models",
            "aria-selected": panel === "models",
            "aria-controls": "dsm-codearts-panel-models",
            className: "dsm-codearts-panel-tab",
            onClick: () => setPanel("models"),
            children: [
              "\u6A21\u578B (",
              snapshot.models.length,
              ")"
            ]
          }
        ),
        /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(
          "button",
          {
            type: "button",
            role: "tab",
            id: "dsm-codearts-tab-capabilities",
            "aria-selected": panel === "capabilities",
            "aria-controls": "dsm-codearts-panel-capabilities",
            className: "dsm-codearts-panel-tab",
            onClick: () => setPanel("capabilities"),
            children: "\u754C\u9762\u4E0E\u80FD\u529B"
          }
        ),
        /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(
          "button",
          {
            type: "button",
            role: "tab",
            id: "dsm-codearts-tab-diag",
            "aria-selected": panel === "diag",
            "aria-controls": "dsm-codearts-panel-diag",
            className: "dsm-codearts-panel-tab",
            onClick: () => setPanel("diag"),
            children: "\u8BCA\u65AD"
          }
        )
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(
        "div",
        {
          className: "dsm-codearts-panel",
          role: "tabpanel",
          id: "dsm-codearts-panel-account",
          "aria-labelledby": "dsm-codearts-tab-account",
          hidden: panel !== "account",
          children: /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(AccountPanel, { snapshot, apiFetch, onUpdate: syncSnapshot, onNotify: notify })
        }
      ),
      /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(
        "div",
        {
          className: "dsm-codearts-panel",
          role: "tabpanel",
          id: "dsm-codearts-panel-models",
          "aria-labelledby": "dsm-codearts-tab-models",
          hidden: panel !== "models",
          children: /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(ModelsPanel, { snapshot, apiFetch, onUpdate: syncSnapshot, onNotify: notify })
        }
      ),
      /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(
        "div",
        {
          className: "dsm-codearts-panel",
          role: "tabpanel",
          id: "dsm-codearts-panel-capabilities",
          "aria-labelledby": "dsm-codearts-tab-capabilities",
          hidden: panel !== "capabilities",
          children: /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(
            CapabilitiesPanel,
            {
              snapshot,
              apiFetch,
              onUpdate: syncSnapshot,
              onSidebarPanelChanged: props.onSidebarPanelChanged,
              onNotify: notify
            }
          )
        }
      ),
      /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(
        "div",
        {
          className: "dsm-codearts-panel",
          role: "tabpanel",
          id: "dsm-codearts-panel-diag",
          "aria-labelledby": "dsm-codearts-tab-diag",
          hidden: panel !== "diag",
          children: /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(DiagPanel, { snapshot })
        }
      )
    ] }) : /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("p", { className: "dsm-codearts-sub", children: "\u6B63\u5728\u52A0\u8F7D CodeArts \u72B6\u6001\u2026" })
  ] });
  const pageHead = /* @__PURE__ */ (0, import_jsx_runtime6.jsxs)("div", { className: props.surface === "settings" ? "dsm-codearts-page-head dsm-codearts-settings-head" : "dsm-codearts-page-head", children: [
    props.surface === "main" && props.backToConversation !== void 0 ? /* @__PURE__ */ (0, import_jsx_runtime6.jsxs)("button", { type: "button", className: "dsm-codearts-page-back", onClick: props.backToConversation, children: [
      /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("svg", { width: "14", height: "14", viewBox: "0 0 16 16", fill: "none", "aria-hidden": "true", children: /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("path", { d: "M10 3.5 5.5 8l4.5 4.5", stroke: "currentColor", strokeWidth: "1.6", strokeLinecap: "round", strokeLinejoin: "round" }) }),
      /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("span", { children: "\u8FD4\u56DE\u4F1A\u8BDD" })
    ] }) : null,
    /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(PluginIcon, { className: "dsm-codearts-page-icon", mono: iconMono }),
    /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("span", { className: "dsm-codearts-page-title", children: "\u63A5\u5165\u4F7F\u7528 CodeArts \u79EF\u5206\u4E0E\u6A21\u578B\uFF08dsh-connect-codearts\uFF09" }),
    /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("span", { className: "dsm-codearts-page-desc", children: "\u5728 DSH \u4E2D\u4F7F\u7528\u534E\u4E3A\u4E91 CodeArts \u6A21\u578B\uFF1A\u652F\u6301\u672C\u673A\u5BA2\u6237\u7AEF\u51ED\u636E\u4E00\u952E\u5BFC\u5165\u4E0E AK/SK \u624B\u52A8\u914D\u7F6E\u3001\u591A\u8D26\u53F7\u5207\u6362\u4E0E\u5BBF\u4E3B\u7EED\u671F\u59D4\u6258\u3001\u4E09\u6E90\u6A21\u578B\u76EE\u5F55\u540C\u6B65\u4E0E\u9010\u6A21\u578B\u6D4B\u8BD5/\u63A8\u7406\u5F3A\u5EA6/\u4E0A\u4E0B\u6587\u9884\u7B97\u3001\u6BCF\u65E5\u798F\u5229\u9886\u53D6\u4E0E 7 \u5929\u5230\u671F\u79EF\u5206\u5012\u8BA1\u65F6\uFF0C\u4EE5\u53CA\u8F93\u5165\u6846\u80F6\u56CA\u79EF\u5206\u8BFB\u6570\u3002" })
  ] });
  const toastNode = toast && typeof document !== "undefined" ? (0, import_react_dom2.createPortal)(
    /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("div", { className: "dsm-codearts-toast-host", "aria-live": "polite", children: /* @__PURE__ */ (0, import_jsx_runtime6.jsxs)(
      "div",
      {
        className: `dsm-codearts-toast ${toast.kind === "error" ? "dsm-codearts-toast-error" : "dsm-codearts-toast-ok"}`,
        role: toast.kind === "error" ? "alert" : "status",
        children: [
          /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("span", { className: "dsm-codearts-toast-icon", "aria-hidden": "true", children: toast.kind === "error" ? "!" : "\u2713" }),
          /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("span", { className: "dsm-codearts-toast-text", children: toast.text }),
          /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(
            "button",
            {
              type: "button",
              className: "dsm-codearts-toast-close",
              "aria-label": "\u5173\u95ED\u63D0\u793A",
              onClick: dismissToast,
              children: "\xD7"
            }
          )
        ]
      },
      toast.id
    ) }),
    document.body
  ) : null;
  return /* @__PURE__ */ (0, import_jsx_runtime6.jsxs)("div", { className: props.surface === "settings" ? "dsm-codearts-page dsm-codearts-settings" : "dsm-codearts-page", children: [
    pageHead,
    /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("div", { className: "dsm-codearts-page-body", children: innerBody }),
    toastNode
  ] });
}

// src/client/ComposerCredits.tsx
var import_react5 = require("react");
var import_react_dom3 = require("react-dom");
var import_jsx_runtime7 = require("react/jsx-runtime");
function unwrapVolatile(value) {
  if (value !== null && typeof value === "object") {
    if (typeof value.get === "function") return unwrapVolatile(value.get());
    if (Array.isArray(value)) return value.map(unwrapVolatile);
    const out = {};
    for (const k of Object.keys(value)) out[k] = unwrapVolatile(value[k]);
    return out;
  }
  return value;
}
function selectedProviderOf(projection) {
  const view = projection;
  const sel = view?.next ?? view?.lastUsed;
  return typeof sel?.provider === "string" && sel.provider ? sel.provider : void 0;
}
function resolveRequestUrl2(logical) {
  const base = typeof document !== "undefined" ? document.baseURI : void 0;
  if (!base) return logical;
  try {
    const u = new URL(logical.replace(/^\//, ""), base);
    return u.pathname + u.search;
  } catch {
    return logical;
  }
}
function ComposerCreditsGate(props) {
  const { position, useProjection, settingsScope, onOpenSettings } = props;
  const [, setRev] = (0, import_react5.useState)(0);
  (0, import_react5.useEffect)(() => settingsScope?.subscribe?.(() => setRev((v) => v + 1)), [settingsScope]);
  const projection = useProjection ? useProjection("modelSelection") : void 0;
  const provider = selectedProviderOf(projection);
  if (provider !== PROVIDER) return null;
  const settings = settingsScope ? unwrapVolatile(settingsScope.getSnapshot()) : void 0;
  if (settings && settings.showComposerCredits === false) return null;
  const wanted = settings?.composerDockPosition === "dock" ? "dock" : "composer";
  if (wanted !== position) return null;
  return /* @__PURE__ */ (0, import_jsx_runtime7.jsx)(ComposerCredits, { position, onOpenSettings });
}
function formatCountdown2(ms) {
  if (!ms || !Number.isFinite(ms)) return "";
  const diff = ms - Date.now();
  if (diff <= 0) return "\u5DF2\u8FC7\u671F";
  const mins = Math.round(diff / 6e4);
  if (mins < 60) return mins + "m \u540E";
  const hours = diff / 36e5;
  if (hours < 24) return Math.round(hours * 10) / 10 + "h \u540E";
  return Math.max(1, Math.round(hours / 24)) + "d \u540E";
}
function formatShortDate(ms) {
  if (!ms || !Number.isFinite(ms)) return "";
  const d = new Date(ms);
  return String(d.getMonth() + 1).padStart(2, "0") + "/" + String(d.getDate()).padStart(2, "0");
}
function ComposerCredits(props) {
  const { position, onOpenSettings } = props;
  const [snap, setSnap] = (0, import_react5.useState)();
  const [open, setOpen] = (0, import_react5.useState)(false);
  const [busy, setBusy] = (0, import_react5.useState)(false);
  const rootRef = (0, import_react5.useRef)(null);
  const panelRef = (0, import_react5.useRef)(null);
  const [pos, setPos] = (0, import_react5.useState)(null);
  (0, import_react5.useEffect)(() => {
    if (typeof document !== "undefined") {
      const cssId = "dsh-connect-codearts/client.css";
      let tag = document.querySelector('style[data-plugin-css="' + cssId + '"]');
      if (!tag) {
        tag = document.createElement("style");
        tag.dataset.plugin = "dsh-connect-codearts";
        tag.dataset.pluginCss = cssId;
        document.head.appendChild(tag);
      }
      tag.textContent = CODEARTS_CARD_CSS;
    }
  }, []);
  const load = (0, import_react5.useCallback)(async (force = false) => {
    try {
      const res = await fetch(resolveRequestUrl2(ROUTE_PREFIX + "/snapshot" + (force ? "?refresh=1" : "")), {
        credentials: "same-origin",
        headers: { accept: "application/json" }
      });
      if (!res.ok) return;
      const data = await res.json();
      setSnap(data);
    } catch {
    }
  }, []);
  (0, import_react5.useEffect)(() => {
    void load(false);
    const ms = Math.max(30, snap?.capabilities?.pollIntervalSec ?? 300) * 1e3;
    const timer = window.setInterval(() => {
      void load(false);
    }, ms);
    return () => window.clearInterval(timer);
  }, [load, snap?.capabilities?.pollIntervalSec]);
  (0, import_react5.useEffect)(() => {
    if (!open) return;
    void load(true);
    const onDown = (e) => {
      if (e.target instanceof Node && !rootRef.current?.contains(e.target) && !panelRef.current?.contains(e.target)) {
        setOpen(false);
      }
    };
    const onKey = (e) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open, load]);
  (0, import_react5.useLayoutEffect)(() => {
    if (!open) {
      setPos(null);
      return;
    }
    const place = () => {
      const r = rootRef.current?.getBoundingClientRect();
      const p = panelRef.current;
      if (!r) return;
      const w = p?.offsetWidth ?? 264;
      const h = p?.offsetHeight ?? 150;
      const left = Math.min(Math.max(r.left, 12), window.innerWidth - w - 12);
      const top = Math.min(Math.max(r.top - 8 - h, 48), window.innerHeight - h - 12);
      setPos({ left, top });
    };
    place();
    window.addEventListener("resize", place);
    return () => window.removeEventListener("resize", place);
  }, [open, snap]);
  if (snap?.capabilities.showComposerCredits === false) return null;
  if (snap && snap.capabilities.composerDockPosition !== position) return null;
  const total = snap?.credits?.available;
  const summary = snap?.creditsSummary;
  const multi = summary && summary.loadedCount > 1 ? summary.totalAvailable : void 0;
  const shown = multi ?? total;
  const valueText = typeof shown === "number" && shown > 0 ? shown.toLocaleString() : "\u2014";
  const nearestExpMs = summary?.scheduleNearestExpireAt ?? summary?.nearestExpireAt ?? null;
  const nearestAccId = summary?.scheduleNearestAccountId ?? summary?.nearestAccountId;
  const nearestAccName = summary?.scheduleNearestAccountName ?? summary?.nearestAccountName;
  const nearestBatchAmt = summary?.scheduleNearestBatchAmount ?? summary?.nearestBatchAmount;
  const switchTo = async (id) => {
    setBusy(true);
    try {
      await fetch(resolveRequestUrl2(ROUTE_PREFIX + "/accounts/select"), {
        method: "POST",
        credentials: "same-origin",
        headers: { accept: "application/json", "content-type": "application/json" },
        body: JSON.stringify({ id })
      });
      await load(true);
    } finally {
      setBusy(false);
    }
  };
  return /* @__PURE__ */ (0, import_jsx_runtime7.jsxs)("span", { ref: rootRef, className: "dsm-codearts-composer-credits", children: [
    /* @__PURE__ */ (0, import_jsx_runtime7.jsxs)(
      "button",
      {
        type: "button",
        className: "dsm-codearts-composer-trigger",
        "aria-haspopup": "dialog",
        "aria-expanded": open,
        onClick: () => setOpen(!open),
        children: [
          "CodeArts \xB7 ",
          valueText
        ]
      }
    ),
    open && (0, import_react_dom3.createPortal)(
      /* @__PURE__ */ (0, import_jsx_runtime7.jsxs)(
        "div",
        {
          ref: panelRef,
          className: "dsm-codearts-composer-panel",
          style: pos ?? { visibility: "hidden", left: 0, top: 0 },
          role: "dialog",
          "aria-label": "CodeArts \u79EF\u5206",
          children: [
            /* @__PURE__ */ (0, import_jsx_runtime7.jsxs)("div", { className: "dsm-codearts-composer-head", children: [
              /* @__PURE__ */ (0, import_jsx_runtime7.jsx)("span", { className: "dsm-codearts-composer-title", children: "CodeArts \u79EF\u5206" }),
              /* @__PURE__ */ (0, import_jsx_runtime7.jsxs)("div", { className: "dsm-codearts-row", children: [
                /* @__PURE__ */ (0, import_jsx_runtime7.jsx)(
                  "button",
                  {
                    type: "button",
                    className: "dsm-codearts-btn dsm-codearts-btn-outline dsm-codearts-btn-sm",
                    disabled: busy,
                    onClick: () => {
                      setBusy(true);
                      void load(true).finally(() => setBusy(false));
                    },
                    children: busy ? "\u5237\u65B0\u4E2D" : "\u5237\u65B0"
                  }
                ),
                onOpenSettings ? /* @__PURE__ */ (0, import_jsx_runtime7.jsx)(
                  "button",
                  {
                    type: "button",
                    className: "dsm-codearts-btn dsm-codearts-btn-outline dsm-codearts-btn-sm",
                    onClick: () => {
                      onOpenSettings();
                      setOpen(false);
                    },
                    children: "\u8BBE\u7F6E"
                  }
                ) : null
              ] })
            ] }),
            nearestExpMs ? /* @__PURE__ */ (0, import_jsx_runtime7.jsxs)("div", { className: "dsm-codearts-composer-exp", children: [
              "\u6700\u5148\u5230\u671F\uFF1A",
              nearestAccName ? nearestAccName + " \xB7 " : "",
              formatCountdown2(nearestExpMs),
              " (",
              formatShortDate(nearestExpMs),
              ")",
              nearestBatchAmt ? " \xB7 \u7EA6 " + Math.round(nearestBatchAmt * 100) / 100 : ""
            ] }) : null,
            snap?.accounts.length ? /* @__PURE__ */ (0, import_jsx_runtime7.jsxs)("table", { className: "dsm-codearts-composer-table", children: [
              /* @__PURE__ */ (0, import_jsx_runtime7.jsx)("thead", { children: /* @__PURE__ */ (0, import_jsx_runtime7.jsxs)("tr", { children: [
                /* @__PURE__ */ (0, import_jsx_runtime7.jsx)("th", { children: "\u8D26\u53F7" }),
                /* @__PURE__ */ (0, import_jsx_runtime7.jsx)("th", { className: "dsm-codearts-composer-num", children: "\u79EF\u5206" })
              ] }) }),
              /* @__PURE__ */ (0, import_jsx_runtime7.jsx)("tbody", { children: snap.accounts.map((acc) => {
                const accExp = acc.credits?.scheduleExpireAt ?? acc.nearestExpireAt ?? null;
                const isFirstExp = Boolean(nearestAccId && acc.id === nearestAccId && accExp);
                return /* @__PURE__ */ (0, import_jsx_runtime7.jsxs)("tr", { children: [
                  /* @__PURE__ */ (0, import_jsx_runtime7.jsxs)("td", { children: [
                    /* @__PURE__ */ (0, import_jsx_runtime7.jsxs)(
                      "button",
                      {
                        type: "button",
                        className: "dsm-codearts-composer-switch",
                        disabled: busy || acc.current,
                        onClick: () => {
                          void switchTo(acc.id);
                        },
                        children: [
                          /* @__PURE__ */ (0, import_jsx_runtime7.jsx)(
                            "span",
                            {
                              className: "dsm-codearts-dot",
                              style: { background: acc.current ? "#22a06b" : "#71717a" }
                            }
                          ),
                          /* @__PURE__ */ (0, import_jsx_runtime7.jsxs)("span", { children: [
                            acc.label,
                            " (",
                            acc.accessKeyTail,
                            ")",
                            acc.current ? " \xB7 \u5F53\u524D" : "",
                            isFirstExp ? " \xB7 \u6700\u5148\u5230\u671F" : ""
                          ] })
                        ]
                      }
                    ),
                    accExp ? /* @__PURE__ */ (0, import_jsx_runtime7.jsxs)("span", { className: "dsm-codearts-composer-sub", children: [
                      "\u5230\u671F ",
                      formatCountdown2(accExp),
                      " (",
                      formatShortDate(accExp),
                      ")",
                      acc.expiringSoonAmount ? " \xB7 7\u65E5 " + Math.round(acc.expiringSoonAmount * 100) / 100 : ""
                    ] }) : null
                  ] }),
                  /* @__PURE__ */ (0, import_jsx_runtime7.jsx)("td", { className: "dsm-codearts-composer-num", children: acc.credits ? acc.credits.available.toLocaleString() : "\u2014" })
                ] }, acc.id);
              }) })
            ] }) : /* @__PURE__ */ (0, import_jsx_runtime7.jsx)("p", { className: "dsm-codearts-sub", children: "\u5C1A\u672A\u6DFB\u52A0 CodeArts \u8D26\u53F7" })
          ]
        }
      ),
      document.body
    )
  ] });
}

// locale/settings.codearts.json
var settings_codearts_default = {
  zh: {
    "nav.panel": "CodeArts",
    "nav.back": "\u8FD4\u56DE\u4F1A\u8BDD",
    title: "\u63A5\u5165\u4F7F\u7528 CodeArts \u79EF\u5206\u4E0E\u6A21\u578B\uFF08dsh-connect-codearts\uFF09",
    "status.title": "\u8FDE\u63A5\u72B6\u6001",
    "status.ready": "\u5DF2\u914D\u7F6E\uFF0C\u53EF\u8FDE\u63A5 CodeArts \u7F51\u5173",
    "status.needsCredential": "\u5C1A\u672A\u914D\u7F6E\u8D26\u53F7",
    "accounts.title": "\u8D26\u53F7\u4E0E\u79EF\u5206",
    "accounts.save": "\u4FDD\u5B58\u8D26\u53F7",
    "accounts.saved": "\u8D26\u53F7\u51ED\u636E\u5DF2\u4FDD\u5B58",
    "catalog.title": "\u6A21\u578B\u76EE\u5F55",
    "catalog.refresh": "\u4ECE CodeArts \u5237\u65B0",
    "welfare.title": "\u6BCF\u65E5\u798F\u5229\u4E0E\u6D3B\u52A8\u9886\u53D6",
    "welfare.claim": "\u9886\u53D6\u4ECA\u65E5\u798F\u5229",
    "diagnosis.title": "\u8BCA\u65AD"
  },
  en: {
    "nav.panel": "CodeArts",
    "nav.back": "Back to conversation",
    title: "CodeArts Credits & Models (dsh-connect-codearts)",
    "status.title": "Connection status",
    "status.ready": "Configured; ready to connect to the CodeArts gateway",
    "status.needsCredential": "No account configured",
    "accounts.title": "Accounts & Credits",
    "accounts.save": "Save account",
    "accounts.saved": "Account credential saved",
    "catalog.title": "Model catalog",
    "catalog.refresh": "Refresh from CodeArts",
    "welfare.title": "Daily Benefits & Campaigns",
    "welfare.claim": "Claim today's benefit",
    "diagnosis.title": "Diagnostics"
  }
};

// src/client/locale.ts
var LOCALE_MESSAGES = settings_codearts_default ?? { zh: {}, en: {} };
globalThis.__dshCodeArtsLocale = LOCALE_MESSAGES.zh ?? {};

// src/client/ModelLabel.tsx
var import_jsx_runtime8 = require("react/jsx-runtime");
function ModelLabel(props) {
  if (props.provider !== PROVIDER) return null;
  const tag = props.model?.badge ? "CodeArts \xB7 " + props.model.badge : "CodeArts";
  return /* @__PURE__ */ (0, import_jsx_runtime8.jsx)("span", { className: "dsm-codearts-model-tag", children: tag });
}

// src/client/settings-jump.ts
function tryClickSettingsNav(labelText) {
  if (typeof document === "undefined") return false;
  try {
    const nodes = Array.from(document.querySelectorAll('button, a, [role="tab"], [role="menuitem"], li'));
    for (const node of nodes) {
      const text = (node.textContent ?? "").trim();
      if (text === labelText || text.includes(labelText)) {
        if (node instanceof HTMLElement) {
          node.click();
          return true;
        }
      }
    }
  } catch {
  }
  return false;
}
function openCodeArtsSettingsSection(options) {
  const { sectionId, label, get, onGiveUp } = options;
  const settingsNav = get("settingsNavigation");
  if (settingsNav) {
    try {
      if (typeof settingsNav.open === "function") {
        settingsNav.open({ sectionId, section: sectionId });
        return true;
      }
      if (typeof settingsNav.openSettings === "function") {
        settingsNav.openSettings(sectionId);
        return true;
      }
      if (typeof settingsNav.navigate === "function") {
        settingsNav.navigate(sectionId);
        return true;
      }
    } catch {
    }
  }
  const settingsUi = get("settingsUi");
  if (settingsUi) {
    try {
      const fn = settingsUi.openSection ?? settingsUi.setActiveSection ?? settingsUi.selectSection;
      if (typeof fn === "function") {
        fn(sectionId);
        return true;
      }
    } catch {
    }
  }
  if (tryClickSettingsNav(label())) return true;
  if (onGiveUp) {
    try {
      onGiveUp();
      return true;
    } catch {
    }
  }
  return false;
}

// src/client/index.tsx
var import_jsx_runtime9 = require("react/jsx-runtime");
var name = "dsh-connect-codearts";
var inject = ["slots", "locale"];
var PANEL_ID = SETTINGS_SECTION_ID;
function defaultSchedule(run, ms) {
  try {
    window.setTimeout(run, ms);
  } catch {
    run();
  }
}
function apply(ctx) {
  try {
    const softGet = (serviceName) => {
      try {
        return ctx?.get?.(serviceName);
      } catch {
        return void 0;
      }
    };
    const locale = softGet("locale") ?? ctx?.locale;
    if (locale && typeof locale.register === "function") {
      try {
        ctx.effect?.(() => locale.register(LOCALE_NS, LOCALE_MESSAGES), "dsh-connect-codearts: settings copy");
      } catch {
        try {
          locale.register(LOCALE_NS, LOCALE_MESSAGES);
        } catch {
        }
      }
    }
    const t = typeof locale?.bind === "function" ? locale.bind(LOCALE_NS) : (key) => LOCALE_MESSAGES?.zh?.[key] ?? key;
    const slots = softGet("slots") ?? ctx?.slots;
    if (typeof slots?.inject !== "function" || typeof slots?.register !== "function") {
      console.warn("[dsh-connect-codearts] settings slot API unavailable; HTTP routes remain active");
      return;
    }
    const disposers = [];
    let panelDisposers = [];
    let sidebarEnabled = false;
    let iconMono = false;
    let settingsScope;
    const backToConversation = () => {
      try {
        const layout = softGet("layout");
        layout?.selectPanel?.(null);
      } catch {
      }
    };
    const openSettingsSection = () => openCodeArtsSettingsSection({
      sectionId: SETTINGS_SECTION_ID,
      label: () => t("nav.panel"),
      get: softGet,
      onGiveUp: () => {
        const navigation = softGet("pluginNavigation");
        if (navigation && typeof navigation.openBundle === "function") {
          try {
            navigation.openBundle(SETTINGS_SECTION_ID);
          } catch {
          }
        }
      }
    });
    const syncSidebarRow = () => {
      for (const d of panelDisposers) {
        try {
          d();
        } catch {
        }
      }
      panelDisposers = [];
      if (!sidebarEnabled) return;
      if (typeof slots?.inject !== "function") return;
      try {
        const dSide = slots.inject(
          "sidebar.panellist",
          () => slots.register(
            {
              name: "sidebar.panellist",
              id: PANEL_ID,
              order: 6,
              label: () => t("nav.panel")
            },
            (iconProps) => /* @__PURE__ */ (0, import_jsx_runtime9.jsx)(
              PluginIcon,
              {
                size: typeof iconProps?.size === "number" ? iconProps.size : 16,
                mono: iconMono,
                style: { opacity: iconProps?.active === false ? 0.78 : 1 }
              }
            )
          )
        );
        if (typeof dSide === "function") panelDisposers.push(dSide);
      } catch {
      }
    };
    const rebindSlots = () => {
      for (const d of disposers) {
        try {
          d();
        } catch {
        }
      }
      disposers.length = 0;
      const dSec = slots.inject("settings.section", () => {
        const inner = [];
        inner.push(slots.register(
          {
            name: "settings.section",
            id: SETTINGS_SECTION_ID,
            order: 37,
            locale: LOCALE_NS,
            label: () => t("nav.panel"),
            inject: () => ({
              surface: "settings",
              onSidebarPanelChanged: (v) => {
                if (sidebarEnabled !== v) {
                  sidebarEnabled = v;
                  syncSidebarRow();
                }
              },
              onIconStyleChanged: (m) => {
                if (iconMono !== m) {
                  iconMono = m;
                  rebindSlots();
                }
              }
            })
          },
          CodeArtsCard
        ));
        try {
          const dIcon = slots.inject(
            "settings.section.icon",
            () => slots.register(
              {
                name: "settings.section.icon",
                id: SETTINGS_SECTION_ID,
                locale: LOCALE_NS
              },
              (iconProps) => /* @__PURE__ */ (0, import_jsx_runtime9.jsx)(
                PluginIcon,
                {
                  size: typeof iconProps?.size === "number" ? iconProps.size : 16,
                  mono: iconMono,
                  style: { opacity: iconProps?.active === false ? 0.78 : 1 }
                }
              )
            )
          );
          if (typeof dIcon === "function") inner.push(dIcon);
        } catch {
        }
        return () => {
          for (const d of inner) {
            try {
              d();
            } catch {
            }
          }
        };
      });
      if (typeof dSec === "function") disposers.push(dSec);
      try {
        const dMain = slots.inject(
          "main",
          () => slots.register(
            {
              name: "main",
              key: PANEL_ID,
              id: PANEL_ID,
              locale: LOCALE_NS,
              inject: () => ({
                surface: "main",
                backToConversation,
                onSidebarPanelChanged: (v) => {
                  if (sidebarEnabled !== v) {
                    sidebarEnabled = v;
                    syncSidebarRow();
                  }
                  if (!v) backToConversation();
                },
                onIconStyleChanged: (m) => {
                  if (iconMono !== m) {
                    iconMono = m;
                    rebindSlots();
                  }
                }
              })
            },
            CodeArtsCard
          )
        );
        if (typeof dMain === "function") disposers.push(dMain);
      } catch {
      }
      try {
        const dRight = slots.inject(
          "conversation.input.right",
          () => slots.register(
            {
              name: "conversation.input.right",
              id: "dsh-connect-codearts-composer-credits",
              order: 7,
              locale: LOCALE_NS,
              inject: (injected) => ({
                position: "composer",
                useProjection: injected?.useProjection,
                ...settingsScope ? { settingsScope } : {},
                onOpenSettings: openSettingsSection
              })
            },
            ComposerCreditsGate
          )
        );
        if (typeof dRight === "function") disposers.push(dRight);
      } catch {
      }
      try {
        const dDock = slots.inject(
          "conversation.composer.dock",
          () => slots.register(
            {
              name: "conversation.composer.dock",
              id: "dsh-connect-codearts-composer-dock",
              order: 14,
              locale: LOCALE_NS,
              inject: (injected) => ({
                position: "dock",
                useProjection: injected?.useProjection,
                ...settingsScope ? { settingsScope } : {},
                onOpenSettings: openSettingsSection
              })
            },
            ComposerCreditsGate
          )
        );
        if (typeof dDock === "function") disposers.push(dDock);
      } catch {
      }
      try {
        const spec = slots?.spec?.("conversation.input.model.label");
        if (!spec || spec.kind === "keyed") {
          const dLabel = slots.inject(
            "conversation.input.model.label",
            () => slots.register(
              {
                name: "conversation.input.model.label",
                key: PROVIDER
              },
              ModelLabel
            )
          );
          if (typeof dLabel === "function") disposers.push(dLabel);
        }
      } catch {
      }
      syncSidebarRow();
    };
    const forms = softGet("configForms");
    if (typeof forms?.whileServed === "function") {
      ctx.effect?.(() => forms.whileServed?.([SETTINGS_SECTION_ID, PROVIDER, LOCALE_NS], (served) => {
        const ns = [SETTINGS_SECTION_ID, PROVIDER, LOCALE_NS].find((c) => served.has(c)) ?? [...served].find((c) => /codearts/i.test(c));
        settingsScope = ns === void 0 ? void 0 : forms.get?.(ns);
        rebindSlots();
        return () => {
          for (const d of disposers) {
            try {
              d();
            } catch {
            }
          }
          disposers.length = 0;
          for (const d of panelDisposers) {
            try {
              d();
            } catch {
            }
          }
          panelDisposers = [];
        };
      }), "dsh-connect-codearts: settings scope");
    }
    rebindSlots();
    ctx.effect?.(() => () => {
      for (const d of disposers) {
        try {
          d();
        } catch {
        }
      }
      disposers.length = 0;
      for (const d of panelDisposers) {
        try {
          d();
        } catch {
        }
      }
      panelDisposers = [];
    });
    defaultSchedule(() => {
      void (async () => {
        try {
          const snap = await apiFetch("/snapshot");
          const nextMono = snap.capabilities?.iconStyle === "mono";
          const nextSide = snap.capabilities?.sidebarPanelEnabled === true;
          let changed = false;
          if (iconMono !== nextMono) {
            iconMono = nextMono;
            changed = true;
          }
          if (sidebarEnabled !== nextSide) {
            sidebarEnabled = nextSide;
            changed = true;
          }
          if (changed) rebindSlots();
        } catch {
        }
      })();
    }, 50);
    console.info("[dsh-connect-codearts] client slots registered");
  } catch (error) {
    console.error("[dsh-connect-codearts] client apply failed", error);
  }
}

return module.exports; } });
