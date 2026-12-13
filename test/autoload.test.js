// Unit tests for live website auto-loaders in plugins/autoloaders/.
// Usage: node test/autoload.test.js
"use strict";

const assert = require("assert");
const fs = require("fs");
const vm = require("vm");
const { readPluginByName } = require("../server/metadata");

let passed = 0;
let failed = 0;

async function test(name, fn) {
  try {
    await fn();
    console.log(`PASS  ${name}`);
    passed++;
  } catch (err) {
    console.error(`FAIL  ${name}\n`, err);
    failed++;
  }
}

async function flush() {
  for (let i = 0; i < 15; i++) await new Promise(r => setImmediate(r));
}

(async () => {
  await test("questify-autoload falls back cleanly, caches, merges settings, and unloads", async () => {
    const pluginCode = fs.readFileSync(readPluginByName("questify-completer").filePath, "utf8");
    const loaderCode = fs.readFileSync(readPluginByName("questify-autoload").filePath, "utf8");
    const storage = new Map();
    const unloads = [];
    const fetchUrls = [];
    let latestSchema = null;

    const logs = [];
    const fakePhoenix = {
      platform: "ios",
      log: {
        debug: (...a) => logs.push(["debug", a.join(" ")]),
        info: (...a) => logs.push(["info", a.join(" ")]),
        warn: (...a) => logs.push(["warn", a.join(" ")]),
        error: (...a) => logs.push(["error", a.join(" ")]),
      },
      settings: {
        define(s) {
          latestSchema = s;
          const o = {};
          for (const k of Object.keys(s)) Object.defineProperty(o, k, { get: () => s[k].default, enumerable: true });
          return o;
        },
      },
      storage: {
        get: k => (storage.has(k) ? JSON.parse(storage.get(k)) : undefined),
        set: (k, v) => storage.set(k, JSON.stringify(v)),
        delete: k => storage.delete(k),
        keys: () => [...storage.keys()],
      },
      ui: { toast() {}, notify: () => () => {}, addHeaderButton: () => () => {} },
      commands: { register: () => () => {}, list: () => [] },
      sleep: ms => new Promise(resolve => { const t = setTimeout(resolve, Math.min(ms, 200)); t.unref?.(); }),
      onUnload: fn => unloads.push(fn),
      onAccountSwitch: () => {},
      fetch: async url => {
        fetchUrls.push(url);
        if (fetchUrls.length === 1) return { ok: false, status: 503, text: async () => "unavailable" };
        return { ok: true, status: 200, text: async () => pluginCode };
      },
      discord: {
        me: async () => ({ id: "1000", premium_type: 0 }),
        get: async (_p, init) => {
          if (!init || typeof init !== "object") throw new TypeError("Error converting from js 'undefined' into type 'object'");
          return { ok: true, json: async () => ({ quests: [] }) };
        },
        onResponse: () => () => {},
      },
    };

    const ctx = vm.createContext({ phoenix: fakePhoenix, console });
    vm.runInContext(loaderCode, ctx, { filename: "questify-autoload.js" });
    await flush();

    assert.ok(fetchUrls.length >= 2, "fell back to secondary URL when primary failed");
    assert.ok(fetchUrls.some(u => u.includes("screwgaze.github.io") || u.includes("/plugins/questify-completer.js")));
    assert.ok(!logs.some(([, m]) => m.includes("[questify-autoload]")), "no duplicate [questify-autoload] prefix in log messages");
    assert.ok(latestSchema && latestSchema.unlocked && latestSchema._autoloadReload, "merged remote settings with autoload controls");
    assert.ok(storage.has("autoload:questify:cache"), "cached remote script for offline startup");
    for (const fn of unloads) fn();
  });

  await test("larp-autoload fetches larp.js, hot-reloads without real-user flicker, wraps phoenix.hook, and unloads cleanly", async () => {
    const pluginCode = fs.readFileSync(readPluginByName("larp").filePath, "utf8");
    const loaderCode = fs.readFileSync(readPluginByName("larp-autoload").filePath, "utf8");
    const storage = new Map();
    const hooks = [];
    const unloads = [];
    const enqueued = [];
    let latestSchema = null;

    // Pre-seed cache with a slightly older marker + pre-seed persisted larp spoof for user 1000
    const cachedOldCode = pluginCode.replace(/const VERSION = "[^"]+";/, 'const VERSION = "1.1.0";').replace(/@version \S+/, "@version 1.1.0");
    storage.set("autoload:larp:cache", JSON.stringify({ code: cachedOldCode, source: "https://example.com/larp.js", version: "1.1.0", savedAt: Date.now() }));
    storage.set("larp_lastUserId", JSON.stringify("1000"));
    storage.set("larp_lastRealUsers", JSON.stringify({ "1000": { id: "1000", username: "realuser", global_name: "Real", discriminator: "0" } }));
    storage.set("larp_allData", JSON.stringify({ "1000": { username: "fake_name", globalName: "Fake Display" } }));
    storage.set("larp_allEnabled", JSON.stringify({ "1000": true }));

    const fakePhoenix = {
      platform: "ios",
      gateway: {
        ready: { __sig: "ready" },
        userUpdate: { __sig: "userUpdate" },
        enqueue(sig, payload) {
          enqueued.push({ sig: sig.__sig, payload });
        },
      },
      hook: (sig, h) => hooks.push({ sig, h }),
      log: { debug() {}, info() {}, warn() {}, error() {} },
      settings: {
        define(s) {
          latestSchema = s;
          const o = {};
          for (const k of Object.keys(s)) Object.defineProperty(o, k, { get: () => s[k].default, enumerable: true });
          return o;
        },
      },
      storage: {
        get: k => (storage.has(k) ? JSON.parse(storage.get(k)) : undefined),
        set: (k, v) => storage.set(k, JSON.stringify(v)),
        delete: k => storage.delete(k),
        keys: () => [...storage.keys()],
      },
      ui: { toast() {}, addHeaderButton: () => () => {}, showSheet: async () => -1 },
      commands: { register: () => () => {}, list: () => [] },
      onUnload: fn => unloads.push(fn),
      onAccountSwitch: () => {},
      fetch: async () => ({ ok: true, status: 200, text: async () => pluginCode }),
      discord: {
        me: async () => ({ id: "1000", username: "realuser" }),
        get: async (_p, init) => {
          if (!init || typeof init !== "object") throw new TypeError("Error converting from js 'undefined' into type 'object'");
          return { ok: false };
        },
        onResponse: () => () => {},
      },
    };

    vm.runInNewContext(loaderCode, { phoenix: fakePhoenix, console }, { filename: "larp-autoload.js" });
    await flush();

    assert.ok(latestSchema && latestSchema.enabled && latestSchema._autoloadReload, "merged Larp settings with autoload controls");
    assert.ok(hooks.length > 0, "registered gateway hooks from live loaded larp.js");
    assert.ok(storage.has("autoload:larp:cache"), "cached remote larp.js for offline startup");
    // During cached boot -> hot-reload to network v1.1.1, NEVER enqueue realuser back (zero flicker!)
    assert.ok(!enqueued.some(e => e.sig === "userUpdate" && e.payload.username === "realuser"), "hot-reload never flashed realusername");
    assert.ok(enqueued.some(e => e.sig === "userUpdate" && e.payload.username === "fake_name"), "kept spoofed username during boot and hot-reload");

    // First-gen hook wrappers were deactivated on hot-reload; only latest generation patches READY
    const oldReadyHook = hooks.find(h => h.sig.__sig === "ready");
    const newReadyHooks = hooks.filter(h => h.sig.__sig === "ready");
    assert.strictEqual(newReadyHooks.length, 2, "two hook generations registered across reload");
    assert.strictEqual(oldReadyHook.h.before({ user: { id: "1000", username: "realuser" } }), undefined, "old hook deactivated after hot-reload");
    assert.strictEqual(newReadyHooks[1].h.before({ user: { id: "1000", username: "realuser" } }).user.username, "fake_name", "active hook patches READY");

    // Genuine user unload DOES restore realuser
    for (const fn of unloads) fn();
    assert.ok(enqueued.some(e => e.sig === "userUpdate" && e.payload.username === "realuser"), "genuine unload restores realuser");
  });

  console.log(`\n${passed} passed, ${failed} failed`);
  process.exit(failed ? 1 : 0);
})();
