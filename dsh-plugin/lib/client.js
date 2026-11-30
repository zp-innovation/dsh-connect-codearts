window.__ModuleLoader__.load({ id: "dsh-connect-codearts", factory: (require) => { var module = { exports: {} }; var exports = module.exports;
var __create = Object.create;
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __getProtoOf = Object.getPrototypeOf;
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
var __toESM = (mod, isNodeMode, target) => (target = mod != null ? __create(__getProtoOf(mod)) : {}, __copyProps(
  // If the importer is in node compatibility mode or this is not an ESM
  // file that has been converted to a CommonJS file using a Babel-
  // compatible transform (i.e. "__esModule" has not been set), then set
  // "default" to the CommonJS "module.exports" for node compatibility.
  isNodeMode || !mod || !mod.__esModule ? __defProp(target, "default", { value: mod, enumerable: true }) : target,
  mod
));
var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

// src/client/index.tsx
var index_exports = {};
__export(index_exports, {
  apply: () => apply,
  inject: () => inject,
  name: () => name
});
module.exports = __toCommonJS(index_exports);
var import_react = __toESM(require("react"), 1);

// src/constants.ts
var PROVIDER = "codearts";
var PLUGIN_VERSION = "0.1.0";
var ROUTE_PREFIX = "/plugins/dsh-connect-codearts";
var LOCALE_NS = "settings.codearts";
var SETTINGS_SECTION_ID = "dsh-connect-codearts";
var CREDIT_WINDOW_MS = 7 * 24 * 60 * 60 * 1e3;
var ESTIMATE_GUARD_MS = 60 * 1e3;
var MAX_REQUEST_BYTES = 6 * 1024 * 1024;
var MAX_RESPONSE_BYTES = 4 * 1024 * 1024;
var MAX_CATALOG_BYTES = 16 * 1024 * 1024;
var CATALOG_TTL_MS = 5 * 60 * 1e3;
var CREDIT_CACHE_TTL_MS = 10 * 60 * 1e3;
var WELFARE_DAY_OFFSET_MS = 8 * 60 * 60 * 1e3;
var WELFARE_MIN_GAP_MS = 10 * 60 * 1e3;

// locale/settings.codearts.json
var settings_codearts_default = {
  zh: {
    "nav.panel": "CodeArts \u8FDE\u63A5",
    title: "CodeArts \u8FDE\u63A5\u8BBE\u7F6E",
    "status.title": "\u8FDE\u63A5\u72B6\u6001",
    "status.ready": "\u5DF2\u914D\u7F6E\uFF0C\u53EF\u8FDE\u63A5 CodeArts \u7F51\u5173",
    "status.needsCredential": "\u5C1A\u672A\u4FDD\u5B58\u51ED\u636E\uFF0C\u8BF7\u5148\u586B\u5199 AK/SK",
    "accounts.title": "\u8D26\u53F7\u51ED\u636E",
    "accounts.accessKeyId": "Access Key ID",
    "accounts.secretAccessKey": "Secret Access Key",
    "accounts.securityToken": "Security Token\uFF08\u53EF\u9009\uFF09",
    "accounts.domainId": "Domain ID\uFF08\u53EF\u9009\uFF09",
    "accounts.userId": "User ID\uFF08\u53EF\u9009\uFF09",
    "accounts.userName": "\u663E\u793A\u540D\u79F0\uFF08\u53EF\u9009\uFF09",
    "accounts.save": "\u4FDD\u5B58\u8D26\u53F7",
    "accounts.saved": "\u8D26\u53F7\u5DF2\u4FDD\u5B58\u5230\u672C\u673A\u51ED\u636E\u5E93",
    "catalog.title": "\u6A21\u578B\u76EE\u5F55",
    "catalog.refresh": "\u5237\u65B0\u6A21\u578B",
    "catalog.source": "\u6765\u81EA CodeArts /snap-manager/v1/systemInfo/plugin \u4E0E\u9759\u6001\u5185\u7F6E\u76EE\u5F55\u5408\u5E76",
    "welfare.title": "\u798F\u5229\u4E0E\u79EF\u5206",
    "welfare.claim": "\u9886\u53D6\u4ECA\u65E5\u798F\u5229",
    "welfare.claimed": "\u5DF2\u63D0\u4EA4\u9886\u53D6\u8BF7\u6C42",
    "diagnosis.title": "\u8BCA\u65AD",
    "diagnosis.hint": "\u6B64\u9875\u53EA\u663E\u793A\u8131\u654F\u4FE1\u606F\uFF1B\u4EE4\u724C\u4E0D\u4F1A\u5199\u5165\u6587\u4EF6\u6216\u53D1\u9001\u5230\u975E CodeArts \u7AEF\u70B9\u3002"
  },
  en: {
    "nav.panel": "CodeArts Connection",
    title: "CodeArts Connection Settings",
    "status.title": "Connection status",
    "status.ready": "Configured; ready to connect to the CodeArts gateway",
    "status.needsCredential": "No credential saved; enter AK/SK first",
    "accounts.title": "Account credential",
    "accounts.accessKeyId": "Access Key ID",
    "accounts.secretAccessKey": "Secret Access Key",
    "accounts.securityToken": "Security token (optional)",
    "accounts.domainId": "Domain ID (optional)",
    "accounts.userId": "User ID (optional)",
    "accounts.userName": "Display name (optional)",
    "accounts.save": "Save account",
    "accounts.saved": "Account saved to the local credential store",
    "catalog.title": "Model catalog",
    "catalog.refresh": "Refresh models",
    "catalog.source": "Merged from /snap-manager/v1/systemInfo/plugin and a static built-in catalog",
    "welfare.title": "Benefits and credits",
    "welfare.claim": "Claim today's benefit",
    "welfare.claimed": "Claim request submitted",
    "diagnosis.title": "Diagnostics",
    "diagnosis.hint": "Only redacted information is shown; tokens are never written to files or sent to non-CodeArts endpoints."
  }
};

// src/client/locale.ts
var LOCALE_MESSAGES = settings_codearts_default ?? { zh: {}, en: {} };
globalThis.__dshCodeArtsLocale = LOCALE_MESSAGES.zh ?? {};

// src/client/index.tsx
var import_jsx_runtime = require("react/jsx-runtime");
var name = "dsh-connect-codearts";
var inject = ["slots", "locale"];
var STYLE_ID = "dsh-codearts-client-css";
var CSS = [
  ".dsm-codearts-page { display: flex; flex-direction: column; gap: 16px; padding: 16px; }",
  ".dsm-codearts-card { border: 1px solid var(--dsh-border, #30363d); border-radius: 10px; padding: 14px; background: var(--dsh-panel, transparent); }",
  ".dsm-codearts-card h3 { margin: 0 0 10px; font-size: 14px; }",
  ".dsm-codearts-row { display: flex; gap: 8px; align-items: center; margin: 8px 0; }",
  ".dsm-codearts-label { width: 152px; flex: 0 0 152px; opacity: 0.8; font-size: 12px; }",
  ".dsm-codearts-input { flex: 1; min-width: 0; padding: 7px 9px; border-radius: 7px; border: 1px solid var(--dsh-border, #30363d); background: var(--dsh-input, #161b22); color: inherit; }",
  ".dsm-codearts-button { padding: 7px 12px; border: 0; border-radius: 7px; cursor: pointer; background: #2f81f7; color: #fff; }",
  ".dsm-codearts-button--secondary { background: #3d444d; }",
  ".dsm-codearts-button:disabled { opacity: 0.55; cursor: not-allowed; }",
  ".dsm-codearts-list { margin: 0; padding-left: 18px; font-size: 12px; }",
  ".dsm-codearts-hint { font-size: 12px; opacity: 0.7; line-height: 1.5; }",
  ".dsm-codearts-badge { display: inline-block; padding: 2px 7px; border-radius: 999px; background: rgba(47,129,247,0.16); color: #58a6ff; font-size: 11px; margin-right: 6px; }",
  ".dsm-codearts-error { color: #f85149; font-size: 12px; }"
].join("\n");
async function request(path, init) {
  const response = await fetch(ROUTE_PREFIX + path, init);
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data?.error?.message ?? "HTTP " + response.status);
  return data;
}
function ensureStyle() {
  if (typeof document === "undefined" || document.getElementById(STYLE_ID)) return;
  const style = document.createElement("style");
  style.id = STYLE_ID;
  style.textContent = CSS;
  document.head.appendChild(style);
}
function CodeArtsSettingsCard() {
  const t = (0, import_react.useMemo)(() => (key) => {
    const value = globalThis.__dshCodeArtsLocale?.[key];
    return value ?? key;
  }, []);
  const [status, setStatus] = (0, import_react.useState)(null);
  const [models, setModels] = (0, import_react.useState)([]);
  const [welfare, setWelfare] = (0, import_react.useState)([]);
  const [usage, setUsage] = (0, import_react.useState)(null);
  const [credential, setCredential] = (0, import_react.useState)({ accessKeyId: "", secretAccessKey: "", securityToken: "", domainId: "", userId: "", userName: "" });
  const [message, setMessage] = (0, import_react.useState)("");
  const [error, setError] = (0, import_react.useState)("");
  const load = async () => {
    setError("");
    try {
      const [s, m, w, u] = await Promise.all([
        request("/status"),
        request("/models"),
        request("/welfare"),
        request("/usage").catch(() => null)
      ]);
      setStatus(s);
      setModels(Array.isArray(m) ? m : []);
      setWelfare(Array.isArray(w) ? w : []);
      setUsage(u);
    } catch (e) {
      setError(String(e?.message ?? e));
    }
  };
  (0, import_react.useEffect)(() => {
    ensureStyle();
    load();
  }, []);
  const setField = (key) => (event) => setCredential((current) => ({ ...current, [key]: event.target.value }));
  const save = async () => {
    try {
      await request("/credential", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(credential) });
      setMessage(t("accounts.saved"));
      setCredential((current) => ({ ...current, secretAccessKey: "" }));
      load();
    } catch (e) {
      setError(String(e?.message ?? e));
    }
  };
  const refresh = async () => {
    try {
      await request("/models", { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" });
      load();
    } catch (e) {
      setError(String(e?.message ?? e));
    }
  };
  const claim = async (id) => {
    try {
      await request("/welfare", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id }) });
      setMessage(t("welfare.claimed"));
      load();
    } catch (e) {
      setError(String(e?.message ?? e));
    }
  };
  return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("section", { className: "dsm-codearts-page", children: [
    /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("article", { className: "dsm-codearts-card", children: [
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("h3", { children: t("status.title") }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "dsm-codearts-badge", children: PROVIDER }),
        status?.configured ? t("status.ready") : t("status.needsCredential")
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "dsm-codearts-hint", children: [
        "v",
        PLUGIN_VERSION,
        " \xB7 ",
        status?.models?.length ?? 0,
        " models"
      ] }),
      usage?.availableView ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "dsm-codearts-hint", children: usage.availableView }) : null
    ] }),
    /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("article", { className: "dsm-codearts-card", children: [
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("h3", { children: t("accounts.title") }),
      ["accessKeyId", "secretAccessKey", "securityToken", "domainId", "userId", "userName"].map((key) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "dsm-codearts-row", children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "dsm-codearts-label", children: t("accounts." + key) }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", { className: "dsm-codearts-input", type: key === "secretAccessKey" ? "password" : "text", value: credential[key], onChange: setField(key) })
      ] }, key)),
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", { className: "dsm-codearts-button", onClick: save, children: t("accounts.save") })
    ] }),
    /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("article", { className: "dsm-codearts-card", children: [
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("h3", { children: t("catalog.title") }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", { className: "dsm-codearts-button dsm-codearts-button--secondary", onClick: refresh, children: t("catalog.refresh") }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("ul", { className: "dsm-codearts-list", children: models.map((model) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("li", { children: [
        model.name || model.id,
        " ",
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { className: "dsm-codearts-hint", children: [
          "(",
          model.id,
          ")"
        ] })
      ] }, model.id)) })
    ] }),
    /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("article", { className: "dsm-codearts-card", children: [
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("h3", { children: t("welfare.title") }),
      welfare.map((item) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "dsm-codearts-row", children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "dsm-codearts-label", children: item.title || item.id }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", { className: "dsm-codearts-button dsm-codearts-button--secondary", disabled: !item.claimable, onClick: () => claim(item.id), children: t("welfare.claim") })
      ] }, item.id))
    ] }),
    /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("article", { className: "dsm-codearts-card", children: [
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("h3", { children: t("diagnosis.title") }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "dsm-codearts-hint", children: t("diagnosis.hint") }),
      message ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "dsm-codearts-hint", children: message }) : null,
      error ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "dsm-codearts-error", children: error }) : null
    ] })
  ] });
}
function apply(ctx) {
  const disposers = [];
  if (typeof ctx.locale?.register === "function") {
    ctx.effect?.(() => ctx.locale.register(LOCALE_NS, LOCALE_MESSAGES), "dsh-connect-codearts: settings copy");
    ctx.locale.bind?.(LOCALE_NS);
  }
  const label = (locale) => locale?.t?.("nav.panel", LOCALE_NS) ?? locale?.t?.(LOCALE_NS + ".nav.panel") ?? "CodeArts";
  const icon = () => import_react.default.createElement("span", { className: "dsm-codearts-badge" }, "C");
  if (typeof ctx.slots?.inject === "function") {
    disposers.push(ctx.slots.inject("settings.section", () => ctx.slots.register({
      name: "settings.section",
      id: SETTINGS_SECTION_ID,
      order: 36,
      locale: LOCALE_NS,
      label
    }, CodeArtsSettingsCard)));
    disposers.push(ctx.slots.inject("settings.section.icon", () => ctx.slots.register({
      name: "settings.section.icon",
      id: SETTINGS_SECTION_ID,
      order: 36
    }, icon)));
  }
  ctx.effect?.(() => () => {
    for (const dispose of disposers) {
      try {
        dispose?.();
      } catch {
      }
    }
    if (typeof document !== "undefined") document.getElementById(STYLE_ID)?.remove();
  });
}

return module.exports; } });
