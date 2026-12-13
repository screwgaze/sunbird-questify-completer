// @description Live website auto-loader for Larp (install once; always loads latest larp.js from website/GitHub with offline cache)
// @version 1.1.0
// @author screwgaze
// @permissions gateway discord http
// @enabled true

"use strict";

const LOADER_VERSION = "1.1.0";
const PLUGIN_NAME = "larp.js";
const CACHE_KEY = "autoload:larp:cache";
const URL_KEY = "autoload:larp:url";

const DEFAULT_URLS = [
  "https://screwgaze.github.io/sunbird-questify-completer/larp.js",
  "https://raw.githubusercontent.com/screwgaze/sunbird-questify-completer/main/plugins/larp.js",
  "https://github.com/screwgaze/sunbird-questify-completer/releases/latest/download/larp.js",
  "https://raw.githubusercontent.com/screwgaze/sunbird-questify-completer/main/dist/larp.js",
  "https://ais-pre-e6tjt6d3is5egjyj2nx6m3-421276747280.asia-east1.run.app/larp.js",
  "https://ais-dev-e6tjt6d3is5egjyj2nx6m3-421276747280.asia-east1.run.app/larp.js",
];

let customUrl = "";
try {
  customUrl = String(phoenix.storage.get(URL_KEY) || "").trim();
} catch {}

let loaderUnloaded = false;
let hotReloading = false;
let currentVersion = "loading…";
let currentSource = "";
let lastError = "";
let remoteCleanups = [];
let lastRemoteSchema = null;

function readCache() {
  try {
    const v = phoenix.storage.get(CACHE_KEY);
    return v && typeof v.code === "string" && v.code.length > 100 ? v : null;
  } catch {
    return null;
  }
}

function writeCache(code, source, version) {
  try {
    phoenix.storage.set(CACHE_KEY, { code, source, version, savedAt: Date.now() });
  } catch {}
}

function extractVersion(code) {
  return /^\/\/\s*@version\s+([^\s]+)/m.exec(String(code || ""))?.[1]?.trim() || "unknown";
}

function looksLikePlugin(code) {
  if (typeof code !== "string" || code.length < 200) return false;
  const trimmed = code.trimStart();
  if (trimmed.startsWith("<")) return false;
  return /phoenix\./.test(code) && /@version\s+\d+\.\d+\.\d+/.test(code);
}

function teardownRemote() {
  while (remoteCleanups.length) {
    const fn = remoteCleanups.pop();
    try {
      if (typeof fn === "function") fn();
    } catch {}
  }
}

function defineMergedSettings(remoteSchema) {
  if (remoteSchema) lastRemoteSchema = remoteSchema;
  const base = lastRemoteSchema || {};
  const statusDesc = lastError && !currentSource
    ? `Auto-load failed (${lastError}). Check Source URL or tap Reload below.`
    : currentSource
      ? `Running ${PLUGIN_NAME} v${currentVersion} from ${currentSource}${lastError ? ` (latest check failed: ${lastError})` : ""}.`
      : `Loading latest ${PLUGIN_NAME} from website…`;

  return phoenix.settings.define({
    ...base,
    _autoloadStatus: {
      type: "notice",
      title: `Live Auto-Loader (v${LOADER_VERSION})`,
      description: statusDesc,
    },
    _autoloadUrl: {
      type: "text",
      title: "Auto-load script URL",
      description: "Optional custom https:// URL for larp.js (blank = default website + GitHub fallback).",
      default: customUrl,
      onChange(v) {
        customUrl = String(v || "").trim();
        try { phoenix.storage.set(URL_KEY, customUrl); } catch {}
      },
    },
    _autoloadReload: {
      type: "button",
      title: "Reload latest from website",
      description: "Fetch and hot-reload larp.js now without re-uploading any plugin.",
      onPress() {
        void loadFromNetwork({ forceReload: true, notify: true });
      },
    },
  });
}

function createScopedPhoenix() {
  const track = fn => {
    if (typeof fn === "function") remoteCleanups.push(fn);
    return fn;
  };
  const wrapUiAdd = name => {
    const orig = phoenix.ui?.[name];
    if (typeof orig !== "function") return undefined;
    return opts => {
      const handle = orig.call(phoenix.ui, opts);
      return track(handle);
    };
  };

  return {
    ...phoenix,
    settings: {
      define(schema) {
        return defineMergedSettings(schema);
      },
    },
    commands: phoenix.commands
      ? {
          ...phoenix.commands,
          register(def) {
            return track(phoenix.commands.register(def));
          },
        }
      : undefined,
    discord: phoenix.discord
      ? {
          ...phoenix.discord,
          onResponse(filter, handler) {
            return track(phoenix.discord.onResponse(filter, handler));
          },
        }
      : undefined,
    ui: phoenix.ui
      ? {
          ...phoenix.ui,
          addHeaderButton: wrapUiAdd("addHeaderButton"),
          addAccountButton: wrapUiAdd("addAccountButton"),
          addServerListButton: wrapUiAdd("addServerListButton"),
          addUserPanel: wrapUiAdd("addUserPanel"),
          addProfileTab: wrapUiAdd("addProfileTab"),
          addProfileSection: wrapUiAdd("addProfileSection"),
          addMenuAction: wrapUiAdd("addMenuAction"),
          addMessageAction: wrapUiAdd("addMessageAction"),
        }
      : undefined,
    __isAutoloadSwap() {
      return hotReloading;
    },
    hook: typeof phoenix.hook === "function"
      ? (sig, handlers) => {
          let active = true;
          remoteCleanups.push(() => { active = false; });
          return phoenix.hook(sig, {
            before: typeof handlers?.before === "function"
              ? payload => (active && !loaderUnloaded ? handlers.before(payload) : undefined)
              : undefined,
            after: typeof handlers?.after === "function"
              ? (payload, ok) => { if (active && !loaderUnloaded) return handlers.after(payload, ok); }
              : undefined,
          });
        }
      : undefined,
    onUnload(fn) {
      if (typeof fn === "function") remoteCleanups.push(fn);
    },
    onAccountSwitch: typeof phoenix.onAccountSwitch === "function"
      ? fn => {
          let active = true;
          remoteCleanups.push(() => { active = false; });
          return phoenix.onAccountSwitch((...args) => {
            if (active && !loaderUnloaded) return fn(...args);
          });
        }
      : undefined,
  };
}

function executeRemote(code, source) {
  if (loaderUnloaded) return false;
  hotReloading = true;
  try {
    teardownRemote();
  } finally {
    hotReloading = false;
  }
  const ver = extractVersion(code);
  currentVersion = ver;
  currentSource = source;
  lastError = "";
  const runner = new Function("phoenix", code);
  runner(createScopedPhoenix());
  phoenix.log.info(`loaded ${PLUGIN_NAME} v${ver} from ${source}`);
  return true;
}

async function fetchLatestCode() {
  const candidates = [
    ...(customUrl && /^https?:\/\//i.test(customUrl) ? [customUrl] : []),
    ...DEFAULT_URLS,
  ];
  let errMsg = "fetch failed";
  for (const base of [...new Set(candidates)]) {
    const sep = base.includes("?") ? "&" : "?";
    const bustUrl = `${base}${sep}_t=${Date.now()}`;
    try {
      const res = await phoenix.fetch(bustUrl, { method: "GET" });
      if (!res?.ok) {
        errMsg = `HTTP ${res?.status ?? "?"} from ${base}`;
        continue;
      }
      const text = typeof res.text === "function" ? await res.text() : "";
      if (!looksLikePlugin(text)) {
        errMsg = `invalid plugin response from ${base}`;
        continue;
      }
      return { code: text, source: base, version: extractVersion(text) };
    } catch (err) {
      errMsg = err?.message || String(err);
    }
  }
  throw new Error(errMsg);
}

async function loadFromNetwork({ forceReload = false, notify = false } = {}) {
  if (loaderUnloaded) return false;
  const cached = readCache();
  try {
    const latest = await fetchLatestCode();
    if (loaderUnloaded) return false;
    const changed = !cached || cached.code !== latest.code || !currentSource;
    writeCache(latest.code, latest.source, latest.version);
    if (forceReload || changed) {
      executeRemote(latest.code, latest.source);
      if (notify) {
        try { phoenix.ui?.toast?.(`Loaded ${PLUGIN_NAME} v${latest.version}`); } catch {}
      }
    } else {
      currentSource = latest.source;
      currentVersion = latest.version;
      lastError = "";
      defineMergedSettings(null);
      if (notify) {
        try { phoenix.ui?.toast?.(`${PLUGIN_NAME} v${latest.version} is already up to date`); } catch {}
      }
    }
    return true;
  } catch (err) {
    lastError = err?.message || String(err);
    phoenix.log.warn(`fetch failed: ${lastError}`);
    defineMergedSettings(null);
    if (notify) {
      try { phoenix.ui?.toast?.(`Auto-load failed: ${lastError}`); } catch {}
    }
    return false;
  }
}

phoenix.onUnload(() => {
  loaderUnloaded = true;
  teardownRemote();
});

const cached = readCache();
let cachedBooted = false;
if (cached && looksLikePlugin(cached.code)) {
  try {
    cachedBooted = executeRemote(cached.code, `${cached.source} (cached)`);
  } catch (err) {
    phoenix.log.warn(`cached boot failed: ${err?.message || err}`);
  }
}

if (!cachedBooted) {
  defineMergedSettings({
    _loadingNotice: {
      type: "notice",
      title: "Larp Auto-Loader",
      description: "Downloading latest larp.js from your website…",
    },
  });
}

void loadFromNetwork({ forceReload: !cachedBooted, notify: false });
