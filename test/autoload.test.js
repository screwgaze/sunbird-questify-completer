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

    const fakePhoenix = {
      platform: "ios",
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
      discord: { me: async () => ({ id: "1000", premium_type: 0 }), get: async () => ({ ok: true, json: async () => ({ quests: [] }) }), onResponse: () => () => {} },
    };

    const ctx = vm.createContext({ phoenix: fakePhoenix, console });
    vm.runInContext(loaderCode, ctx, { filename: "questify-autoload.js" });
    await flush();

    assert.ok(fetchUrls.length >= 2, "fell back to secondary URL when primary failed");
    assert.ok(fetchUrls.some(u => u.includes("releases/latest/download/questify-completer.js") || u.includes("questify-completer.js")));
    assert.ok(latestSchema && latestSchema.unlocked && latestSchema._autoloadReload, "merged remote settings with autoload controls");
    assert.ok(storage.has("autoload:questify:cache"), "cached remote script for offline startup");
    for (const fn of unloads) fn();
  });

  await test("larp-autoload fetches larp.js, caches it, registers gateway hooks, and unloads cleanly", async () => {
    const pluginCode = fs.readFileSync(readPluginByName("larp").filePath, "utf8");
    const loaderCode = fs.readFileSync(readPluginByName("larp-autoload").filePath, "utf8");
    const storage = new Map();
    const hooks = [];
    const unloads = [];
    let latestSchema = null;

    const fakePhoenix = {
      platform: "ios",
      gateway: { ready: { __sig: "ready" }, userUpdate: { __sig: "userUpdate" }, enqueue() {} },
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
      discord: { me: async () => ({ id: "1000", username: "real" }), get: async () => ({ ok: false }), onResponse: () => () => {} },
    };

    vm.runInNewContext(loaderCode, { phoenix: fakePhoenix, console }, { filename: "larp-autoload.js" });
    await flush();

    assert.ok(latestSchema && latestSchema.enabled && latestSchema._autoloadReload, "merged Larp settings with autoload controls");
    assert.ok(hooks.length > 0, "registered gateway hooks from live loaded larp.js");
    assert.ok(storage.has("autoload:larp:cache"), "cached remote larp.js for offline startup");
    for (const fn of unloads) fn();
  });

  console.log(`\n${passed} passed, ${failed} failed`);
  process.exit(failed ? 1 : 0);
})();
