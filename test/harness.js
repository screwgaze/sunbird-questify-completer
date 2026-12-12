// Mock Sunbird `phoenix` runtime + fake Discord quest server + fake activity
// backend + fake clock. Usage: node test/harness.js questify-completer.js
"use strict";
const vm = require("vm");
const fs = require("fs");
const assert = require("assert");

const PLUGIN = fs.readFileSync(process.argv[2], "utf8");
const T0 = Date.parse("2026-12-11T12:00:00Z");
const iso = ms => new Date(ms).toISOString();

function makeWorld({ settings = {}, platform = "linux", quests, blockedUntil = null, suspendedUntil = null, inject = {}, grants = [], ageGated = [], acfCountsIt = true, dms = [{ id: "555", type: 1 }], guilds = [], guildChannels = {}, publicApps = {}, consoleOffline = false, consoleHints = [], requireElectronOnHeartbeat = false, requireSuperPropsOnHeartbeat = false, forceHeartbeat401 = false, premium = 0, stallHeartbeat = false, asyncJson = false, noOpenPage = false, silentNullOpenPage = false, failShowSheet = false, failViewTree = false, sheetChoice = -1 }) {
  let now = T0;
  const timers = [];
  const log = [];
  const requests = [];
  const fetches = [];
  const notes = [];
  const sheets = [];
  const chooses = [];
  const storage = new Map();
  const buttons = { serverList: [], header: [], panels: [] };
  let page = null;
  let openPageCalls = 0;
  let responseHook = null, unload = null, accountSwitch = null, command = null, schema = null;
  const overrides = { ...settings };
  let currentUser = "1000";
  const failOnce = { ...inject };
  let grantSeq = 0;
  const grantList = grants.map(g => ({ ...g }));

  const server = new Map(quests.map(q => [q.id, q]));
  const reply = (status, body) => ({
    status,
    ok: status >= 200 && status < 300,
    text: () => (asyncJson ? Promise.resolve(JSON.stringify(body)) : JSON.stringify(body)),
    json: () => (asyncJson ? Promise.resolve(body) : body),
  });
  const tasksOf = q => q.config.task_config_v2?.tasks ?? q.config.task_config?.tasks ?? {};
  const taskOf = q => Object.keys(tasksOf(q))[0];
  const headerGet = (headers, name) => {
    if (!headers) return undefined;
    const key = Object.keys(headers).find(k => k.toLowerCase() === name.toLowerCase());
    return key ? headers[key] : undefined;
  };

  function handle(method, path, body, init) {
    const reqHeaders = init?.headers ?? {};
    requests.push({ at: now, method, path, body, headers: reqHeaders, user: currentUser });
    if (method === "GET" && path === "/quests/@me") {
      if (currentUser !== "1000") return reply(200, { quests: [], quest_enrollment_blocked_until: null });
      return reply(200, {
        quests: [...server.values()].map(q => JSON.parse(JSON.stringify(q))),
        quest_enrollment_blocked_until: blockedUntil,
        quest_access_suspended_until: suspendedUntil,
      });
    }
    if (method === "GET" && path.startsWith("/applications/public?")) {
      const id = decodeURIComponent(path.split("application_ids=")[1] ?? "");
      return publicApps[id] ? reply(200, [publicApps[id]]) : reply(404, {});
    }
    if (method === "GET" && path === "/users/@me/channels") return reply(200, dms);
    if (method === "GET" && path === "/users/@me/guilds") return reply(200, guilds);
    const gc = /^\/guilds\/(\w+)\/channels$/.exec(path);
    if (method === "GET" && gc) return reply(200, guildChannels[gc[1]] ?? []);
    if (method === "GET" && path === "/oauth2/tokens") return reply(200, grantList.map(g => ({ ...g })));
    if (method === "DELETE" && path.startsWith("/oauth2/tokens/")) {
      const id = path.split("/").pop();
      const i = grantList.findIndex(g => g.id === id);
      if (i < 0) return reply(404, {});
      grantList.splice(i, 1);
      return reply(204, null);
    }
    if (method === "POST" && path.startsWith("/oauth2/authorize?")) {
      const app = /client_id=(\d+)/.exec(path)?.[1];
      if (!app || body?.authorize !== true) return reply(400, {});
      if (!grantList.some(g => g.application.id === app)) grantList.push({ id: `g${++grantSeq}`, application: { id: app } });
      return reply(200, { location: `https://discord.com/oauth2/authorized?code=CODE${app}` });
    }
    const pt = /^\/applications\/(\d+)\/proxy-tickets$/.exec(path);
    if (method === "POST" && pt) {
      if (ageGated.includes(pt[1])) return reply(403, { code: 50165, message: "age verification required" });
      return reply(200, { ticket: "abc=.def=" });
    }
    const m = path.match(/^\/quests\/(\w+)\/([\w-]+(?:\/[\w-]+)?)$/);
    if (!m) return reply(404, {});
    const [, id, action] = m;
    const q = server.get(id);
    if (!q) return reply(404, {});
    if (failOnce[action]) { const f = failOnce[action]; delete failOnce[action]; return reply(f.status, f.body); }
    const s = (q.user_status ??= {});
    const task = taskOf(q);
    const t = tasksOf(q)[task];
    s.progress ??= {};
    switch (action) {
      case "enroll":
        s.enrolled_at = iso(now);
        return reply(200, s);
      case "video-progress": {
        if (!s.enrolled_at) return reply(400, { message: "not enrolled" });
        const allowed = (now - Date.parse(s.enrolled_at)) / 1000 + 15; // simulated anti-cheat
        if (body.timestamp > allowed) { s.flagged = true; return reply(400, { message: "too fast" }); }
        const vTask = tasksOf(q).WATCH_VIDEO_ON_MOBILE ? "WATCH_VIDEO_ON_MOBILE" : task;
        const vt = tasksOf(q)[vTask] ?? t;
        const v = Math.max(s.progress[vTask]?.value ?? 0, body.timestamp);
        s.progress[vTask] = { value: v };
        if (v >= vt.target && !s.completed_at) s.completed_at = iso(now);
        return reply(200, s);
      }
      case "heartbeat": {
        if (!s.enrolled_at) return reply(400, { message: "not enrolled" });
        if (forceHeartbeat401) return reply(401, { message: "Unauthorized" });
        if (requireElectronOnHeartbeat && !/Electron\//.test(headerGet(reqHeaders, "User-Agent") ?? "")) {
          return reply(401, { message: "Unauthorized" });
        }
        if (requireSuperPropsOnHeartbeat && !headerGet(reqHeaders, "X-Super-Properties")) {
          return reply(401, { message: "Unauthorized" });
        }
        if (task === "PLAY_ACTIVITY") {
          const expectedDm = dms[0]?.id ? `call:${dms[0].id}:1` : null;
          const validGuild = /^guild:\w+:\w+:\w+$/.test(body.stream_key || "");
          if ((expectedDm && body.stream_key !== expectedDm) || (!expectedDm && !validGuild)) return reply(400, { message: "bad stream key" });
        }
        if (task.startsWith("PLAY_ON_") && body.application_id !== t.applications?.[0]?.id) return reply(400, { message: "wrong application" });
        if (task === "ACHIEVEMENT_IN_ACTIVITY") return reply(403, { message: "validated by the activity" });
        if (!stallHeartbeat && s._last) {
          const v = Math.min(t.target, (s.progress[task]?.value ?? 0) + Math.min((now - s._last) / 1000, 30));
          s.progress[task] = { value: v };
          if (v >= t.target && !s.completed_at) s.completed_at = iso(now);
        }
        s._last = now;
        return reply(200, s);
      }
      case "console/start": {
        if (!s.enrolled_at) return reply(400, { message: "not enrolled" });
        if (consoleOffline) {
          return reply(200, { started: false, quest_user_status: null, error_hints: consoleHints.length ? consoleHints : ["Xbox account seems to be offline."] });
        }
        s._consoleStarted = true;
        s.progress[task] = { value: t.target };
        s.completed_at = iso(now);
        return reply(200, { started: true, quest_user_status: s, error_hints: [] });
      }
      case "console/stop":
        s._consoleStopped = true;
        return reply(204, null);
      case "claim-reward":
        if (!s.completed_at) return reply(400, { message: "not complete" });
        s.claimed_at = iso(now);
        return reply(200, s);
    }
    return reply(404, {});
  }

  // The activity's own backend at <app>.discordsays.com.
  function activity(url, init) {
    fetches.push({ at: now, url, init });
    const u = /^https:\/\/(\d+)\.discordsays\.com(\/[^?#]*)$/.exec(url);
    if (!u) throw new Error(`plugin fetched an unexpected URL: ${url}`);
    const [, app, path] = u;
    const h = init.headers ?? {};
    const body = JSON.parse(init.body ?? "{}");
    if (path === "/.proxy/acf/authorize") {
      if (body.code !== `CODE${app}` || !h["X-Discord-Quest-ID"]) return reply(401, { message: "bad code" });
      if (!grantList.some(g => g.application.id === app)) return reply(401, { message: "app not authorized" });
      return reply(200, { token: `aa.bb.${app}` });
    }
    if (path === "/.proxy/acf/quest/progress") {
      if (h["X-Auth-Token"] !== `aa.bb.${app}`) return reply(401, { message: "bad token" });
      if (h["X-Discord-Quest-ID"] !== body.quest_id) return reply(400, { message: "quest id mismatch" });
      const q = server.get(body.quest_id);
      const task = taskOf(q);
      if (acfCountsIt && body.progress >= q.config.task_config_v2.tasks[task].target) {
        q.user_status.progress ??= {};
        q.user_status.progress[task] = { value: body.progress };
        q.user_status.completed_at = iso(now);
      }
      return reply(200, { status: "ok" });
    }
    return reply(404, {});
  }

  const button = kind => opts => {
    const b = { ...opts, removed: false };
    buttons[kind].push(b);
    const remover = () => { b.removed = true; };
    remover.update = patch => Object.assign(b, patch, { updates: (b.updates ?? 0) + 1 });
    return remover;
  };

  const phoenix = {
    platform,
    log: Object.fromEntries(["debug", "info", "warn", "error"].map(l => [l, (...a) => log.push([l, a.join(" ")])])),
    settings: {
      define(s) {
        schema = s;
        const o = {};
        for (const k of Object.keys(s)) {
          const writable = s[k].type === "switch" || s[k].type === "select";
          Object.defineProperty(o, k, {
            get: () => (k in overrides ? overrides[k] : s[k].default),
            ...(writable ? { set: v => { overrides[k] = v; } } : {}),
            enumerable: true,
          });
        }
        return o;
      },
    },
    storage: {
      get: k => (storage.has(k) ? JSON.parse(storage.get(k)) : undefined),
      set: (k, v) => storage.set(k, JSON.stringify(v)),
      delete: k => storage.delete(k),
      keys: () => [...storage.keys()],
    },
    ui: {
      toast: t => notes.push({ at: now, toast: t }),
      notify: o => { notes.push({ at: now, ...o }); return () => {}; },
      addServerListButton: button("serverList"),
      addHeaderButton: button("header"),
      addUserPanel: panel => {
        const h = { history: [panel], current: panel, removed: false };
        buttons.panels.push(h);
        const handle = () => { h.removed = true; h.current = null; };
        handle.update = p => { h.current = p; h.history.push(p); };
        return handle;
      },
      openPage: o => {
        openPageCalls++;
        if (noOpenPage) throw new Error("openPage not supported");
        if (silentNullOpenPage) return null;
        page = { ...o, open: true };
        const p = page;
        const handle = {
          close: () => { p.open = false; },
          update: next => { Object.assign(p, next); },
        };
        return handle;
      },
      showSheet: async opts => {
        if (failViewTree) throw new Error("Phoenix's view tree is not up yet");
        if (failShowSheet) throw new Error("this view isn't on screen yet");
        sheets.push(opts);
        return typeof sheetChoice === "function" ? sheetChoice(opts, sheets.length) : sheetChoice;
      },
      choose: async opts => {
        if (failViewTree) throw new Error("Phoenix's view tree is not up yet");
        chooses.push(opts);
        return typeof sheetChoice === "function" ? sheetChoice(opts, chooses.length) : sheetChoice;
      },
    },
    commands: { register: c => { command = c; return () => {}; }, list: () => [] },
    sleep: ms => new Promise(resolve => timers.push({ at: now + ms, resolve })),
    onUnload: f => { unload = f; },
    onAccountSwitch: f => { accountSwitch = f; },
    fetch: async (url, init) => activity(url, init),
    discord: {
      me: async () => ({ id: currentUser, premium_type: premium }),
      get: async (path, init) => handle("GET", path, undefined, init),
      delete: async (path, init) => handle("DELETE", path, undefined, init),
      post: async (path, body, init) => handle("POST", path, body, init),
      onResponse: (filter, h) => { responseHook = { filter, h }; return () => {}; },
    },
  };

  const ctx = vm.createContext({ phoenix, console, Date: class extends Date { static now() { return now; } } });
  vm.runInContext(PLUGIN, ctx, { filename: "questify-completer.js" });
  const flush = async () => { for (let i = 0; i < 20; i++) await new Promise(r => setImmediate(r)); };

  return {
    phoenix, server, requests, fetches, log, notes, sheets, chooses, storage, overrides, buttons, grantList,
    get now() { return now; },
    get page() { return page; },
    get schema() { return schema; },
    get openPageCalls() { return openPageCalls; },
    async advanceUntil(pred, maxMs) {
      const end = now + maxMs;
      await flush();
      while (!pred() && now < end) {
        timers.sort((a, b) => a.at - b.at);
        const t = timers.shift();
        if (!t) break;
        now = Math.max(now, t.at);
        t.resolve();
        await flush();
      }
      await flush();
    },
    async advance(ms) { await this.advanceUntil(() => false, ms); },
    async clientFetchesQuests() {
      const r = handle("GET", "/quests/@me");
      await responseHook.h({ method: "GET", path: "/quests/@me", status: r.status, body: r.text(), json: r.json });
      await flush();
    },
    async cmd(sub, options = {}) {
      let out = null;
      await command.execute(sub, { subcommand: [sub], options, channelId: "1", currentUserId: currentUser, reply: t => { out = t; return "x"; } });
      await flush();
      return out;
    },
    /** Presses a button on the open board: under the card titled with `quest`, or anywhere. */
    async pressPage(label, quest) {
      assert.ok(page?.open, "board is open");
      const s = page.sections;
      let b;
      if (quest) {
        const i = s.findIndex(x => x.type === "text" && x.title?.includes(quest));
        assert.ok(i >= 0, `card for ${quest} on the board`);
        const sec = s.slice(i + 1).find(x => x.type === "buttons");
        b = sec?.buttons.find(x => x.label === label);
        assert.ok(b, `button ${label} for ${quest}; have ${JSON.stringify(sec?.buttons.map(x => x.label))}`);
      } else {
        b = s.filter(x => x.type === "buttons").flatMap(x => x.buttons).find(x => x.label === label);
        assert.ok(b, `button ${label}; have ${JSON.stringify(s.filter(x => x.type === "buttons").flatMap(x => x.buttons.map(y => y.label)))}`);
      }
      b.onPress();
      await flush();
    },
    /** The board as plain text, top to bottom. */
    boardText() { return (page?.sections ?? []).map(x => x.type === "buttons" ? `[${x.buttons.map(b => b.label).join("] [")}]` : `${x.title ?? ""}\n${x.text ?? ""}`).join("\n"); },
    setting(k, v) { overrides[k] = v; schema[k].onChange?.(v); },
    pressSetting(k) { schema[k].onPress(); },
    async switchAccount(id) { currentUser = id; accountSwitch(id); await flush(); },
    async unload() { unload(); await flush(); },
  };
}

function quest(id, { task = "WATCH_VIDEO", target = 60, enrolledAgo = null, expiresIn = 86400e3, completed = false, claimed = false, reward = 4, name, app, orbs = 700 } = {}) {
  const user_status = enrolledAgo == null ? null : { enrolled_at: iso(T0 - enrolledAgo * 1000), progress: {} };
  if (completed) { user_status.completed_at = iso(T0 - 1000); user_status.progress[task] = { value: target }; }
  if (claimed) user_status.claimed_at = iso(T0 - 500);
  const taskConf = { type: task, target, ...(app ? { applications: [{ id: app }] } : {}) };
  return {
    id,
    config: {
      expires_at: iso(T0 + expiresIn),
      application: { id: "legacy" + id, name: "App " + id },
      messages: { quest_name: name ?? `Quest ${id}` },
      rewards_config: { platforms: [0], rewards: [reward === 4 ? { type: 4, orb_quantity: orbs, premium_orb_quantity: Math.round(orbs * 1.2), messages: { name: `${orbs} Orbs` } } : { type: reward, messages: { name: `Reward ${id}` } }] },
      task_config_v2: { tasks: { [task]: taskConf } },
    },
    user_status,
  };
}

let failures = 0;
async function test(name, fn) {
  try { await fn(); console.log(`PASS  ${name}`); }
  catch (e) { failures++; console.log(`FAIL  ${name}\n      ${e.stack.split("\n").slice(0, 4).join("\n      ")}`); }
}
const posts = (w, re) => w.requests.filter(r => r.method === "POST" && re.test(r.path));
const st = (w, id) => w.server.get(id).user_status ?? {};
const ON = { unlocked: true };

// Sunbird's own header reader (crates/runtime/src/lib.rs `banner` and
// permissions.rs): `// @key value` lines up to the first line of code, with
// @permissions split on whitespace and @platform on commas.
function sunbirdHeader(source) {
  const out = {};
  for (const raw of source.split("\n")) {
    const line = raw.trim();
    if (!line) continue;
    if (!line.startsWith("//")) break;
    const tag = line.slice(2).trim();
    if (!tag.startsWith("@")) continue;
    const body = tag.slice(1);
    const i = body.indexOf(" ");
    out[i < 0 ? body : body.slice(0, i)] = i < 0 ? "" : body.slice(i + 1).trim();
  }
  return out;
}
const SUNBIRD_PERMISSIONS = ["gateway", "rewrite", "gateway-send", "discord", "discord-read", "discord-write", "http", "messages", "hooks", "native"];

(async () => {
  await test("header parses the way Sunbird reads it", async () => {
    const h = sunbirdHeader(PLUGIN);
    const perms = (h.permissions ?? "").split(/\s+/).filter(Boolean);
    for (const p of perms) assert.ok(SUNBIRD_PERMISSIONS.includes(p), `@permissions: ${p} is not one Sunbird knows`);
    for (const needed of ["discord", "http"]) assert.ok(perms.includes(needed), `uses phoenix.${needed === "http" ? "fetch" : needed} but doesn't declare ${needed}`);
    assert.ok(/^\d+\.\d+\.\d+$/.test(h.version ?? ""), `@version ${h.version}`);
    assert.ok(PLUGIN.includes(`const VERSION = "${h.version}";`), "VERSION constant matches @version");
    const pkg = JSON.parse(fs.readFileSync(require("path").join(__dirname, "..", "package.json"), "utf8"));
    assert.strictEqual(pkg.version, h.version, "package.json version matches @version");
    assert.ok(h.description && h.author, "description and author present");
    assert.strictEqual(h.enabled, "false", "ships turned off");
  });

  await test("locked by default: watches, sends nothing", async () => {
    const w = makeWorld({ quests: [quest("1", { enrolledAgo: 0 })] });
    await w.clientFetchesQuests();
    await w.advance(10 * 60e3);
    assert.strictEqual(posts(w, /./).length, 0);
  });

  await test("full run: queue order, pacing, games, claim, filters", async () => {
    const w = makeWorld({
      quests: [
        quest("1", { enrolledAgo: 0, target: 60, expiresIn: 2 * 86400e3, name: "Video late" }),
        quest("2", { target: 30, expiresIn: 86400e3, name: "Video soon" }),
        quest("3", { task: "PLAY_ON_DESKTOP", target: 120, enrolledAgo: 0, expiresIn: 3 * 86400e3, name: "Game", app: "90003" }),
        quest("4", { task: "STREAM_ON_DESKTOP", target: 60, enrolledAgo: 0, name: "Stream" }),
        quest("5", { completed: true, enrolledAgo: 300, name: "Done unclaimed" }),
        quest("6", { enrolledAgo: 0, expiresIn: -1000, name: "Expired" }),
        quest("7", { enrolledAgo: 0, reward: 2, name: "In-game reward" }),
      ],
      settings: { ...ON, autoEnroll: true, types: ["video", "play"], claim: true, rewards: ["4"] },
      inject: { "video-progress": { status: 429, body: { retry_after: 3 } } },
    });
    await w.clientFetchesQuests();
    await w.advance(20e3);
    const mid = await w.cmd("status");
    await w.advanceUntil(() => ["1", "2", "3"].every(id => st(w, id).claimed_at), 3 * 3600e3);
    console.log("\n--- /quests status after 20s ---\n" + mid + "\n");

    for (const id of ["1", "2", "3", "5"]) assert.ok(st(w, id).claimed_at, `quest ${id} claimed`);
    assert.strictEqual(posts(w, /\/quests\/(4|6|7)\//).length, 0, "stream/expired/filtered untouched");
    assert.ok(/Go Live with someone watching/.test(mid), "stream quest explains itself");
    assert.ok(!["1", "2", "3"].some(id => st(w, id).flagged), "never tripped the too-fast check");
    const work = posts(w, /video-progress|heartbeat/).map(r => r.path.split("/")[2]);
    assert.deepStrictEqual(work.filter((id, i) => id !== work[i - 1]), ["2", "1", "3"], "soonest expiry first, no interleaving");
    assert.ok(w.log.some(([, m]) => /rate-limited/.test(m)), "429 retried");
    assert.ok(posts(w, /\/quests\/3\/heartbeat/).every(r => r.body.application_id === "90003"), "task-level app id, not the legacy one");
    assert.ok(posts(w, /\/quests\/3\/heartbeat/).some(r => r.body.terminal === true), "terminal heartbeat");
  });

  await test("catch-up pacing finishes old acceptances fast, still under the cap", async () => {
    const w = makeWorld({ quests: [quest("1", { enrolledAgo: 3600, target: 900 })], settings: { ...ON, videoPace: "catchup" } });
    await w.clientFetchesQuests();
    await w.advanceUntil(() => st(w, "1").completed_at, 3600e3);
    assert.ok(st(w, "1").completed_at && !st(w, "1").flagged);
    assert.ok(w.now - T0 < 120e3, `took ${(w.now - T0) / 1000}s`);
  });

  await test("real-time pacing on a fresh 300s video takes about 300s", async () => {
    const w = makeWorld({ quests: [quest("1", { enrolledAgo: 0, target: 300 })], settings: ON });
    await w.clientFetchesQuests();
    await w.advanceUntil(() => st(w, "1").completed_at, 3600e3);
    const took = (w.now - T0) / 1000;
    assert.ok(!st(w, "1").flagged && took >= 280 && took <= 420, `took ${took}s`);
  });

  await test("activity achievement: OAuth → discordsays → grant removed", async () => {
    const w = makeWorld({
      quests: [quest("1", { task: "ACHIEVEMENT_IN_ACTIVITY", target: 1, enrolledAgo: 0, app: "70001" })],
      settings: { ...ON, types: ["activity"] },
      grants: [{ id: "keep", application: { id: "123456" } }],
    });
    await w.clientFetchesQuests();
    await w.advanceUntil(() => st(w, "1").completed_at, 600e3);
    await w.advance(10e3);
    assert.ok(st(w, "1").completed_at, "completed");
    assert.deepStrictEqual(w.grantList.map(g => g.id), ["keep"], "only our temporary grant removed");
    assert.ok(w.fetches.every(f => /^https:\/\/70001\.discordsays\.com\/\.proxy\/acf\//.test(f.url)));
    const progress = w.fetches.find(f => /progress/.test(f.url));
    assert.ok(/discord_proxy_ticket=/.test(progress.init.headers.Referer), "proxy ticket in referer");
    assert.ok(w.notes.some(n => n.title === "Quest completed"));
  });

  await test("activity achievement: an authorization you already had is left alone", async () => {
    const w = makeWorld({
      quests: [quest("1", { task: "ACHIEVEMENT_IN_ACTIVITY", target: 1, enrolledAgo: 0, app: "70001" })],
      settings: { ...ON, types: ["activity"] },
      grants: [{ id: "yours", application: { id: "70001" } }],
    });
    await w.clientFetchesQuests();
    await w.advanceUntil(() => st(w, "1").completed_at, 600e3);
    await w.advance(10e3);
    assert.ok(st(w, "1").completed_at);
    assert.deepStrictEqual(w.grantList.map(g => g.id), ["yours"]);
    assert.strictEqual(w.requests.filter(r => r.method === "DELETE").length, 0);
  });

  await test("activity achievement: age-gated activity fails clearly and cleans up", async () => {
    const w = makeWorld({
      quests: [quest("1", { task: "ACHIEVEMENT_IN_ACTIVITY", target: 1, enrolledAgo: 0, app: "70001" })],
      settings: { ...ON, types: ["activity"] },
      ageGated: ["70001"],
    });
    await w.clientFetchesQuests();
    await w.advance(60e3);
    assert.ok(!st(w, "1").completed_at);
    assert.strictEqual(w.grantList.length, 0, "temporary grant removed after failure");
    assert.strictEqual(w.fetches.length, 0, "never contacted the activity");
    assert.ok(/age-gated/.test(await w.cmd("status")));
  });

  await test("activity achievement: refuses a non-numeric app id (no fetch)", async () => {
    const w = makeWorld({ quests: [quest("1", { task: "ACHIEVEMENT_IN_ACTIVITY", target: 1, enrolledAgo: 0, app: "evil.example.com/x" })], settings: { ...ON, types: ["activity"] } });
    await w.clientFetchesQuests();
    await w.advance(30e3);
    assert.strictEqual(w.fetches.length, 0);
    assert.strictEqual(posts(w, /oauth2/).length, 0);
  });

  await test("activities are off by default: no OAuth, a clear reason", async () => {
    const w = makeWorld({ quests: [quest("1", { task: "ACHIEVEMENT_IN_ACTIVITY", target: 1, enrolledAgo: 0, app: "70001" })], settings: ON });
    await w.clientFetchesQuests();
    await w.advance(60e3);
    assert.strictEqual(w.requests.filter(r => /oauth2/.test(r.path)).length, 0);
    assert.ok(/turn on Activities in Quest types/.test(await w.cmd("status")));
  });

  await test("PLAY_ACTIVITY heartbeats anchor to a real DM", async () => {
    const w = makeWorld({ quests: [quest("1", { task: "PLAY_ACTIVITY", target: 90, enrolledAgo: 0, app: "70002" })], settings: { ...ON, types: ["activity"] } });
    await w.clientFetchesQuests();
    await w.advanceUntil(() => st(w, "1").completed_at, 3600e3);
    assert.ok(st(w, "1").completed_at);
    assert.ok(posts(w, /heartbeat/).every(r => r.body.stream_key === "call:555:1"));
  });

  await test("Discord not counting a 'done' quest is reported, not looped", async () => {
    const w = makeWorld({ quests: [quest("1", { task: "ACHIEVEMENT_IN_ACTIVITY", target: 1, enrolledAgo: 0, app: "70001" })], settings: { ...ON, types: ["activity"] }, acfCountsIt: false });
    await w.clientFetchesQuests();
    await w.advance(30e3);
    await w.advance(90e3);
    await w.clientFetchesQuests();
    const n = w.fetches.length;
    await w.clientFetchesQuests();
    await w.advance(120e3);
    assert.strictEqual(w.fetches.length, n, "not re-run");
    assert.ok(/didn't count it/.test(await w.cmd("status")));
  });

  await test("board: Ready to claim → Queue → Needs you, with Orbs and ETA in the header", async () => {
    const w = makeWorld({
      quests: [
        quest("1", { task: "STREAM_ON_DESKTOP", target: 60, enrolledAgo: 0, name: "Stream it" }),
        quest("2", { enrolledAgo: 0, target: 120, orbs: 500, name: "Video A" }),
        quest("3", { completed: true, enrolledAgo: 100, orbs: 300, name: "Finished one" }),
        quest("4", { enrolledAgo: 0, target: 60, orbs: 200, name: "Video B", expiresIn: 2 * 86400e3 }),
        quest("5", { enrolledAgo: 0, expiresIn: -1000, name: "Old expired" }),
      ],
      settings: ON,
    });
    await w.clientFetchesQuests();
    await w.advance(5e3);
    w.pressSetting("board");
    const t = w.boardText();
    const claimAt = t.indexOf("READY TO CLAIM"), queueAt = t.indexOf("QUEUE"), needsAt = t.indexOf("NEEDS YOU");
    assert.ok(claimAt >= 0 && claimAt < queueAt && queueAt < needsAt, `column order:\n${t}`);
    assert.ok(/🔮 1,000 Orbs up for grabs/.test(t), `header orbs (300 + 500 + 200):\n${t}`);
    assert.ok(/1 to claim/.test(t) && /2 in the queue/.test(t) && /1 needs you/.test(t), t);
    assert.ok(/Everything queued is done in about \d/.test(t), "total ETA");
    assert.ok(/Up next/.test(t), "queue position shown");
    assert.ok(/Stream it\s+—\s+stream quest: Go Live/.test(t), "needs-you reason");
    assert.ok(!/Old expired/.test(t), "expired quests hidden");
    assert.ok(/▰/.test(t), "progress bar on the running card");
    console.log("\n--- the board ---\n" + t + "\n");
  });

  await test("board: Nitro accounts see the boosted Orb payout", async () => {
    const w = makeWorld({ quests: [quest("1", { enrolledAgo: 0, target: 60, orbs: 700 })], settings: ON, premium: 2 });
    await w.clientFetchesQuests();
    await w.advance(1e3);
    w.pressSetting("board");
    assert.ok(/🔮 840 Orbs up for grabs/.test(w.boardText()), w.boardText());
  });

  await test("board: manual mode, Start, Stop, and the header button tooltip", async () => {
    const w = makeWorld({ quests: [quest("1", { enrolledAgo: 0, target: 120, name: "Manual video" })], settings: { ...ON, autoComplete: false } });
    await w.clientFetchesQuests();
    await w.advance(30e3);
    assert.strictEqual(posts(w, /./).length, 0, "manual mode waits");
    w.pressSetting("board");
    assert.ok(/Ready to start/.test(w.boardText()) && /Manual mode/.test(w.boardText()));
    await w.pressPage("Start", "Manual video");
    await w.advance(40e3);
    const hb = w.buttons.header[0];
    assert.ok(/^Quests · \d+%$/.test(hb.label), `tooltip while running: ${hb.label}`);
    assert.strictEqual(hb.tint, 0xff23a55a, "green while running");
    assert.ok(w.page.open, "board redrawn and still open");
    await w.pressPage("Stop", "Manual video");
    const n = posts(w, /./).length;
    await w.advance(60e3);
    assert.strictEqual(posts(w, /./).length, n, "Stop from the board works");
    await w.pressPage("Start", "Manual video");
    await w.advanceUntil(() => st(w, "1").completed_at, 3600e3);
    await w.advance(5e3);
    assert.strictEqual(hb.label, "Quests · 1 to claim");
    assert.strictEqual(hb.tint, 0xfff0b232, "gold when there's something to claim");
    assert.strictEqual(w.buttons.serverList.length, 0, "no server-list pill any more");
  });

  await test("board: Claim closes the board, claims, and reopens it", async () => {
    const w = makeWorld({ quests: [quest("1", { completed: true, enrolledAgo: 100, orbs: 700, name: "Claim me" })], settings: ON });
    await w.clientFetchesQuests();
    w.pressSetting("board");
    await w.pressPage("Claim", "Claim me");
    await w.advance(5e3);
    assert.ok(st(w, "1").claimed_at, "claimed");
    assert.ok(w.notes.some(n => n.toast === "Claimed 700 Orbs"));
    assert.ok(w.page.open, "board back after a successful claim");
    assert.ok(!/READY TO CLAIM/.test(w.boardText()), "claimed quest left the board");
    assert.ok(/700 Orbs claimed with this plugin/.test(w.boardText()));
  });

  await test("board: a captcha leaves the board closed and says where to claim", async () => {
    const w = makeWorld({
      quests: [quest("1", { completed: true, enrolledAgo: 100, name: "Captcha one" })],
      settings: ON,
      inject: { "claim-reward": { status: 400, body: { captcha_key: ["captcha-required"], captcha_sitekey: "site", captcha_service: "hcaptcha" } } },
    });
    await w.clientFetchesQuests();
    w.pressSetting("board");
    await w.pressPage("Claim", "Captcha one");
    await w.advance(5e3);
    assert.ok(!st(w, "1").claimed_at);
    assert.ok(!w.page.open, "board stays closed so nothing covers Discord's captcha");
    assert.ok(w.notes.some(n => /Claim on Discord's Quests page/.test(n.title ?? "")), JSON.stringify(w.notes));
    assert.strictEqual(posts(w, /claim-reward/).length, 1, "no retry loop against a captcha");
    w.pressSetting("board");
    assert.ok(/Discord asked for a captcha/.test(w.boardText()), "reason stays on the card");
    await w.clientFetchesQuests();
    w.pressSetting("board");
    assert.ok(/Discord asked for a captcha/.test(w.boardText()), "reason survives a refresh");
    await w.pressPage("Try again", "Captcha one");
    await w.advance(5e3);
    assert.ok(st(w, "1").claimed_at, "a later try can go through");
  });

  await test("board: Claim all claims every finished quest", async () => {
    const w = makeWorld({ quests: [quest("1", { completed: true, enrolledAgo: 100, orbs: 100 }), quest("2", { completed: true, enrolledAgo: 100, orbs: 250 })], settings: ON });
    await w.clientFetchesQuests();
    w.pressSetting("board");
    await w.pressPage("Claim all (2)");
    await w.advance(10e3);
    assert.ok(st(w, "1").claimed_at && st(w, "2").claimed_at);
    assert.ok(w.notes.some(n => n.toast === "Claimed 350 Orbs"));
  });

  await test("board: Skip moves a quest to Needs you, Unskip brings it back", async () => {
    const w = makeWorld({ quests: [quest("1", { enrolledAgo: 0, target: 600, name: "Skip me" })], settings: ON });
    await w.clientFetchesQuests();
    await w.advance(10e3);
    w.pressSetting("board");
    await w.pressPage("Skip", "Skip me");
    const n = posts(w, /video-progress/).length;
    await w.advance(60e3);
    assert.strictEqual(posts(w, /video-progress/).length, n);
    assert.ok(/NEEDS YOU[\s\S]*Skip me\s+—\s+skipped by you/.test(w.boardText()), w.boardText());
    await w.pressPage("Unskip Skip me");
    await w.advanceUntil(() => st(w, "1").completed_at, 3600e3);
    assert.ok(st(w, "1").completed_at);
  });

  await test("now-playing panel: shows the running quest with progress, then goes away", async () => {
    const w = makeWorld({ quests: [quest("1", { enrolledAgo: 0, target: 120, orbs: 700, name: "Playing now" }), quest("2", { enrolledAgo: 0, target: 60, expiresIn: 9 * 86400e3 })], settings: ON });
    await w.clientFetchesQuests();
    await w.advance(45e3);
    const p = w.buttons.panels[0];
    assert.ok(p && p.current, "panel shown while running");
    assert.strictEqual(p.current.title, "Playing now");
    assert.ok(/700 Orbs/.test(p.current.subtitle) && /\+1 queued/.test(p.current.subtitle), p.current.subtitle);
    assert.ok(p.current.progress.value > 0 && p.current.progress.value < 1);
    assert.ok(/^\d+:\d\d$/.test(p.current.progress.start) && /^-\d+:\d\d$/.test(p.current.progress.end), JSON.stringify(p.current.progress));
    await w.advanceUntil(() => st(w, "1").completed_at && st(w, "2").completed_at, 3600e3);
    await w.advance(5e3);
    assert.strictEqual(p.current, null, "hidden once nothing runs");
  });

  await test("now-playing panel and header button can both be turned off", async () => {
    const w = makeWorld({ quests: [quest("1", { enrolledAgo: 0, target: 120 })], settings: { ...ON, nowPlaying: false, headerButton: false } });
    await w.clientFetchesQuests();
    await w.advance(30e3);
    assert.ok(w.buttons.panels.every(p => !p.current), "no panel");
    assert.strictEqual(w.buttons.header.filter(b => !b.removed).length, 0, "no header button");
    w.setting("headerButton", true);
    assert.strictEqual(w.buttons.header.filter(b => !b.removed).length, 1, "button comes back when turned on");
  });

  await test("mobile: header button with running tint, mobile task and location", async () => {
    const q = quest("1", { target: 30 });
    q.config.task_config_v2.tasks.WATCH_VIDEO_ON_MOBILE = { type: "WATCH_VIDEO_ON_MOBILE", target: 30 };
    const w = makeWorld({ platform: "android", quests: [q], settings: { ...ON, autoEnroll: true } });
    assert.strictEqual(w.buttons.serverList.length, 0);
    assert.strictEqual(w.buttons.header.length, 1);
    await w.clientFetchesQuests();
    await w.advance(5e3);
    assert.strictEqual(posts(w, /enroll/)[0].body.location, 12);
    assert.strictEqual(w.buttons.header[0].tint, 0xff23a55a);
  });

  await test("/quests stop halts within a few seconds", async () => {
    const w = makeWorld({ quests: [quest("1", { enrolledAgo: 0, target: 600 })], settings: ON });
    await w.clientFetchesQuests();
    await w.advance(60e3);
    await w.cmd("stop");
    const n = posts(w, /./).length;
    await w.advance(5 * 60e3);
    assert.strictEqual(posts(w, /./).length, n);
  });

  await test("account switch: nothing more goes out for the old account", async () => {
    const w = makeWorld({ quests: [quest("1", { enrolledAgo: 0, target: 600 })], settings: ON });
    await w.clientFetchesQuests();
    await w.advance(30e3);
    await w.switchAccount("2000");
    const before = w.requests.length;
    await w.advance(120e3);
    const after = w.requests.slice(before);
    assert.strictEqual(after.filter(r => r.method === "POST").length, 0, JSON.stringify(after.map(r => r.path)));
    assert.ok(after.some(r => r.method === "GET"), "rescanned as the new account");
  });

  await test("unload stops everything and removes buttons", async () => {
    const w = makeWorld({ quests: [quest("1", { enrolledAgo: 0, target: 600 })], settings: { ...ON, scanEvery: 1 } });
    await w.clientFetchesQuests();
    await w.advance(30e3);
    await w.unload();
    const n = w.requests.length;
    await w.advance(30 * 60e3);
    assert.strictEqual(w.requests.length, n);
    assert.ok(w.buttons.header.every(b => b.removed), "header button removed");
  });

  await test("background check picks up quests without opening the page", async () => {
    const w = makeWorld({ quests: [quest("1", { enrolledAgo: 0, target: 30 })], settings: { ...ON, scanEvery: 5 } });
    await w.advanceUntil(() => st(w, "1").completed_at, 3600e3);
    assert.ok(st(w, "1").completed_at);
  });

  await test("accept lockout from Discord is respected and remembered", async () => {
    const w = makeWorld({ quests: [quest("1", { target: 30 })], settings: { ...ON, autoEnroll: true }, blockedUntil: iso(T0 + 45 * 60e3) });
    await w.clientFetchesQuests();
    await w.advance(60e3);
    assert.strictEqual(posts(w, /enroll/).length, 0);
    assert.ok(/locked for/.test(await w.cmd("status")));
    assert.ok([...w.storage.keys()].some(k => k.startsWith("blockedUntil")));
  });

  await test("/quests skip, unskip and start by name", async () => {
    const w = makeWorld({ quests: [quest("1", { enrolledAgo: 0, target: 600, name: "Fortnite Video" })], settings: ON });
    await w.clientFetchesQuests();
    await w.advance(20e3);
    assert.ok(/Skipping/.test(await w.cmd("skip", { quest: "fortnite" })));
    const n = posts(w, /./).length;
    await w.clientFetchesQuests();
    await w.advance(120e3);
    assert.strictEqual(posts(w, /./).length, n);
    assert.ok(/can run again/.test(await w.cmd("unskip", { quest: "1" })));
    await w.advanceUntil(() => st(w, "1").completed_at, 3600e3);
    assert.ok(st(w, "1").completed_at);
  });

  await test("a hard failure is reported, not hammered", async () => {
    const w = makeWorld({ quests: [quest("1", { enrolledAgo: 0, target: 60 })], settings: ON, inject: { "video-progress": { status: 403, body: { message: "nope" } } } });
    await w.clientFetchesQuests();
    await w.advance(10e3);
    await w.clientFetchesQuests();
    await w.advance(10e3);
    assert.strictEqual(posts(w, /./).length, 1);
    assert.ok(w.notes.some(x => x.title === "Quest failed"));
  });

  await test("turning a type on picks up quests already seen", async () => {
    const w = makeWorld({ quests: [quest("1", { task: "PLAY_ON_DESKTOP", target: 60, enrolledAgo: 0, app: "90001" })], settings: ON });
    await w.clientFetchesQuests();
    await w.advance(10e3);
    assert.strictEqual(posts(w, /./).length, 0);
    w.setting("types", ["video", "play"]);
    await w.advanceUntil(() => st(w, "1").completed_at, 3600e3);
    assert.ok(st(w, "1").completed_at);
  });

  await test("mobile PLAY_ACTIVITY falls back to a guild voice channel when user has no DMs", async () => {
    const w = makeWorld({
      platform: "android",
      quests: [quest("1", { task: "PLAY_ACTIVITY", target: 60, enrolledAgo: 0, app: "70002" })],
      settings: { ...ON, types: ["activity"] },
      dms: [],
      guilds: [{ id: "888" }],
      guildChannels: { "888": [{ id: "999", type: 2 }] },
    });
    await w.clientFetchesQuests();
    await w.advanceUntil(() => st(w, "1").completed_at, 3600e3);
    assert.ok(st(w, "1").completed_at);
    const hb = posts(w, /heartbeat/);
    assert.ok(hb.length > 0 && hb.every(r => r.body.stream_key === "guild:888:999:1000" && r.body.application_id === "70002"));
  });

  await test("mobile ACHIEVEMENT_IN_ACTIVITY uses integration_type=1 OAuth and async JSON", async () => {
    const w = makeWorld({
      platform: "ios",
      quests: [quest("1", { task: "ACHIEVEMENT_IN_ACTIVITY", target: 1, enrolledAgo: 0, app: "70001" })],
      settings: { ...ON, types: ["activity"] },
      asyncJson: true,
    });
    await w.clientFetchesQuests();
    await w.advanceUntil(() => st(w, "1").completed_at, 600e3);
    await w.advance(10e3);
    assert.ok(st(w, "1").completed_at);
    const authPost = posts(w, /\/oauth2\/authorize/)[0];
    assert.strictEqual(authPost.body.integration_type, 1);
    assert.ok(/applications\.commands/.test(authPost.path));
    assert.ok(/platform=mobile/.test(w.fetches[0].init.headers.Referer));
    assert.strictEqual(w.grantList.length, 0);
  });

  await test("stalled game heartbeats fail cleanly instead of looping forever", async () => {
    const w = makeWorld({
      platform: "android",
      quests: [quest("1", { task: "PLAY_ON_DESKTOP", target: 120, enrolledAgo: 0, app: "90001" })],
      settings: { ...ON, types: ["play"] },
      stallHeartbeat: true,
    });
    await w.clientFetchesQuests();
    await w.advance(10 * 60e3);
    const beats = posts(w, /heartbeat/).length;
    assert.ok(beats >= 6 && beats <= 8, `stopped after ${beats} beats`);
    assert.ok(/credited no progress/.test(await w.cmd("status")));
  });

  await test("quest access suspension halts runs and reports clearly", async () => {
    const w = makeWorld({
      platform: "android",
      quests: [quest("1", { enrolledAgo: 0, target: 60 })],
      settings: ON,
      suspendedUntil: iso(T0 + 3600e3),
    });
    await w.clientFetchesQuests();
    await w.advance(60e3);
    assert.strictEqual(posts(w, /./).length, 0);
    assert.ok(/suspended/.test(await w.cmd("status")));
  });

  await test("mobile board: chat header openPage + one-tap Enable Activities & Settings showSheet", async () => {
    const q = quest("1", { task: "PLAY_ACTIVITY", target: 60, enrolledAgo: 0, app: "70002", name: "Activity Mob" });
    const w = makeWorld({ platform: "android", quests: [q], settings: ON });
    await w.clientFetchesQuests();
    await w.advance(5e3);
    w.buttons.header[0].onPress();
    assert.ok(/Enable Activities/.test(w.boardText()));
    await w.pressPage("Enable Activities");
    await w.advanceUntil(() => st(w, "1").completed_at, 3600e3);
    assert.ok(st(w, "1").completed_at);

    // Pressing Open Quests board in Settings on Android/iOS opens interactive showSheet directly (no openPage navigator error)
    const w2 = makeWorld({
      platform: "android",
      quests: [quest("2", { task: "PLAY_ACTIVITY", target: 60, enrolledAgo: 0, app: "70002" })],
      settings: ON,
      sheetChoice: opts => opts.options.indexOf("Enable Activities"),
    });
    await w2.clientFetchesQuests();
    w2.pressSetting("board");
    await w2.advanceUntil(() => st(w2, "2").completed_at, 3600e3);
    assert.strictEqual(w2.openPageCalls, 0, "Settings button on mobile uses showSheet directly");
    assert.ok(w2.sheets.length >= 1 && st(w2, "2").completed_at);

    // Silent null openPage handle in chat also falls back cleanly to showSheet
    const w3 = makeWorld({
      platform: "android",
      quests: [quest("3", { task: "PLAY_ACTIVITY", target: 60, enrolledAgo: 0, app: "70002" })],
      settings: ON,
      silentNullOpenPage: true,
      sheetChoice: opts => opts.options.indexOf("Enable Activities"),
    });
    await w3.clientFetchesQuests();
    w3.buttons.header[0].onPress();
    await w3.advanceUntil(() => st(w3, "3").completed_at, 3600e3);
    assert.ok(w3.sheets.length >= 1 && st(w3, "3").completed_at);
  });

  await test("iOS game quests (PLAY_ON_DESKTOP & PLAY_ON_DESKTOP_V2) pass Electron UA + executable_path and avoid 401", async () => {
    const q1 = quest("1", { task: "PLAY_ON_DESKTOP", target: 60, enrolledAgo: 0, app: "90010", name: "Exodus Demo" });
    const q2 = quest("2", { task: "PLAY_ON_DESKTOP_V2", target: 60, enrolledAgo: 0, app: "90011", name: "Capcom Holiday" });
    const w = makeWorld({
      platform: "ios",
      quests: [q1, q2],
      settings: { ...ON, types: ["video", "play"] },
      requireElectronOnHeartbeat: true,
      publicApps: {
        "90010": { id: "90010", name: "Exodus Demo", executables: [{ os: "win32", name: "exodus.exe" }] },
      },
    });
    await w.clientFetchesQuests();
    await w.advanceUntil(() => st(w, "1").completed_at && st(w, "2").completed_at, 3600e3);
    assert.ok(st(w, "1").completed_at && st(w, "2").completed_at, "both PLAY_ON_DESKTOP and PLAY_ON_DESKTOP_V2 completed on iOS");
    const hb1 = posts(w, /\/quests\/1\/heartbeat/);
    assert.ok(hb1.every(r => /Electron\//.test(r.headers["User-Agent"] ?? "")), "sent desktop Electron User-Agent");
    assert.ok(hb1.every(r => r.body.executable_path === "C:\\Program Files\\Exodus Demo\\exodus.exe"), `sent executable_path: ${JSON.stringify(hb1[0]?.body)}`);
  });

  await test("adaptive 401 retry adds X-Super-Properties automatically", async () => {
    const w = makeWorld({
      platform: "ios",
      quests: [quest("1", { task: "PLAY_ON_DESKTOP", target: 60, enrolledAgo: 0, app: "90012" })],
      settings: { ...ON, types: ["play"] },
      requireElectronOnHeartbeat: true,
      requireSuperPropsOnHeartbeat: true,
    });
    await w.clientFetchesQuests();
    await w.advanceUntil(() => st(w, "1").completed_at, 3600e3);
    assert.ok(st(w, "1").completed_at, "retried with X-Super-Properties and completed");
    const hb = posts(w, /\/quests\/1\/heartbeat/);
    assert.ok(hb.some(r => typeof r.headers["X-Super-Properties"] === "string" && r.headers["X-Super-Properties"].length > 20));
  });

  await test("console quests (PLAY_ON_XBOX) use /console/start and surface offline hint clearly", async () => {
    const wOk = makeWorld({
      platform: "ios",
      quests: [quest("1", { task: "PLAY_ON_XBOX", target: 60, enrolledAgo: 0, name: "Xbox Game" })],
      settings: { ...ON, types: ["play"] },
    });
    await wOk.clientFetchesQuests();
    await wOk.advanceUntil(() => st(wOk, "1").completed_at, 600e3);
    assert.ok(st(wOk, "1").completed_at && posts(wOk, /console\/start/).length === 1);

    const wOff = makeWorld({
      platform: "ios",
      quests: [quest("2", { task: "PLAY_ON_XBOX", target: 60, enrolledAgo: 0, name: "Xbox Offline" })],
      settings: { ...ON, types: ["play"] },
      consoleOffline: true,
      consoleHints: ["Xbox account Player1 seems to be offline."],
    });
    await wOff.clientFetchesQuests();
    await wOff.advance(30e3);
    assert.ok(/offline/.test(await wOff.cmd("status")));
    assert.strictEqual(posts(wOff, /heartbeat/).length, 0, "console quests never spam desktop heartbeat");
  });

  await test("multi-task fallback switches to WATCH_VIDEO_ON_MOBILE if PLAY_ON_DESKTOP rejects 401", async () => {
    const q = quest("1", { task: "PLAY_ON_DESKTOP", target: 60, enrolledAgo: 0, app: "90013", name: "Multi Task" });
    q.user_status.progress = { PLAY_ON_DESKTOP: { value: 10 } }; // initially picks in-progress PLAY_ON_DESKTOP
    q.config.task_config_v2.tasks.WATCH_VIDEO_ON_MOBILE = { type: "WATCH_VIDEO_ON_MOBILE", target: 30 };
    const w = makeWorld({
      platform: "ios",
      quests: [q],
      settings: { ...ON, types: ["video", "play"] },
      forceHeartbeat401: true,
    });
    await w.clientFetchesQuests();
    await w.advanceUntil(() => st(w, "1").completed_at, 3600e3);
    assert.ok(st(w, "1").completed_at, "fell back from rejected PLAY_ON_DESKTOP to WATCH_VIDEO_ON_MOBILE");
    assert.ok(posts(w, /video-progress/).length > 0);
  });

  await test("iOS interactive quest sheet opens on header/settings, inspects quest, and unlocks", async () => {
    const q = quest("1", { task: "WATCH_VIDEO_ON_MOBILE", target: 30, name: "iOS Video" });
    let step = 0;
    const w = makeWorld({
      platform: "ios",
      quests: [q],
      settings: { unlocked: false },
      sheetChoice: opts => {
        step++;
        if (step === 1) return opts.options.indexOf("Unlock plugin (I understand the risk)");
        if (step === 2) return opts.options.findIndex(o => o.includes("iOS Video"));
        if (step === 3) return opts.options.indexOf("Accept & start");
        return -1;
      },
    });
    await w.clientFetchesQuests();
    w.pressSetting("board");
    await w.advanceUntil(() => st(w, "1").completed_at, 3600e3);
    assert.strictEqual(w.openPageCalls, 0, "iOS never triggers open_page: no active navigator");
    assert.ok(w.sheets.length >= 3, `opened multi-step interactive sheet (${w.sheets.length} sheets)`);
    assert.ok(st(w, "1").completed_at, "unlocked, inspected, accepted, and completed quest via mobile sheet");
  });

  await test("legacy task_config fallback and ACHIEVEMENT_IN_GAME explanation", async () => {
    const legacyQ = quest("1", { enrolledAgo: 0, target: 30 });
    legacyQ.config.task_config = legacyQ.config.task_config_v2;
    delete legacyQ.config.task_config_v2;
    const gameAchQ = quest("2", { task: "ACHIEVEMENT_IN_GAME", target: 1, enrolledAgo: 0, name: "Retail Ach" });
    const w = makeWorld({ platform: "android", quests: [legacyQ, gameAchQ], settings: ON });
    await w.clientFetchesQuests();
    await w.advanceUntil(() => st(w, "1").completed_at, 3600e3);
    assert.ok(st(w, "1").completed_at);
    assert.ok(/retail game/.test(await w.cmd("status")));
  });

  await test("uncompleted partial-progress quests are prioritized ahead of fresh earlier-expiring quests", async () => {
    const freshSoon = quest("1", { enrolledAgo: 0, target: 60, expiresIn: 3600e3, name: "Fresh Soon" });
    const partialLater = quest("2", { task: "PLAY_ON_DESKTOP", enrolledAgo: 0, target: 900, expiresIn: 5 * 86400e3, name: "Capcom Partial", app: "90090" });
    partialLater.user_status.progress = { PLAY_ON_DESKTOP: { value: 822 } };
    const w = makeWorld({
      platform: "ios",
      quests: [freshSoon, partialLater],
      settings: { ...ON, types: ["video", "play"] },
      requireElectronOnHeartbeat: true,
    });
    await w.clientFetchesQuests();
    await w.advanceUntil(() => st(w, "1").completed_at && st(w, "2").completed_at, 3600e3);
    const work = posts(w, /video-progress|heartbeat/).map(r => r.path.split("/")[2]);
    assert.strictEqual(work[0], "2", "partially completed quest ran first before fresh quest");
    assert.ok(st(w, "1").completed_at && st(w, "2").completed_at);
  });

  await test("iOS sheet fallback (showSheet -> choose), non-blocking re-open, pagination, and runUncompleted button", async () => {
    const many = Array.from({ length: 10 }, (_, i) =>
      quest(String(i + 1), {
        task: i === 0 ? "PLAY_ON_DESKTOP" : "WATCH_VIDEO_ON_MOBILE",
        target: 60,
        enrolledAgo: 0,
        app: i === 0 ? "90091" : undefined,
        name: `Mobile Quest ${i + 1}`,
      })
    );
    many[0].user_status.progress = { PLAY_ON_DESKTOP: { value: 45 } };
    let taps = 0;
    const w = makeWorld({
      platform: "ios",
      quests: many,
      settings: { unlocked: false, autoComplete: false },
      failShowSheet: true,
      requireElectronOnHeartbeat: true,
      sheetChoice: opts => {
        taps++;
        if (taps === 1) return opts.options.findIndex(o => o.startsWith("Next quests"));
        if (taps === 2) return opts.options.indexOf("← Previous quests");
        return -1;
      },
    });
    await w.clientFetchesQuests();
    w.pressSetting("board");
    await w.advance(100);
    assert.ok(w.chooses.length >= 3, "fell back to ui.choose and paginated cleanly");

    // Pressing Complete uncompleted quests now unlocks, scans, enables/completes uncompleted quests
    w.setting("autoComplete", true);
    w.pressSetting("runUncompleted");
    await w.advanceUntil(() => st(w, "2").completed_at, 3600e3);
    assert.ok(st(w, "2").completed_at, "runUncompleted completed uncompleted video quests");
  });

  await test("iOS view-tree-not-up fallback updates inline Settings board, replies to /quests board, and claims via claimReady", async () => {
    const partial = quest("1", { task: "WATCH_VIDEO_ON_MOBILE", target: 60, enrolledAgo: 0, name: "Partial Mobile" });
    partial.user_status.progress = { WATCH_VIDEO_ON_MOBILE: { value: 42 } };
    const ready = quest("2", { task: "WATCH_VIDEO_ON_MOBILE", target: 30, enrolledAgo: 10, completed: true, name: "Ready To Claim" });
    const w = makeWorld({
      platform: "ios",
      quests: [partial, ready],
      settings: ON,
      failViewTree: true,
    });
    w.pressSetting("board");
    await w.advance(100);
    assert.ok(/Partial Mobile/.test(w.schema.boardPreview.description), "inline Settings boardPreview updated with live quests");
    assert.ok(!w.log.some(([lvl, msg]) => lvl === "warn" && /choose failed|choose with message failed/.test(msg)), "no redundant choose warnings");
    const cmdReply = await w.cmd("board");
    assert.ok(cmdReply && /Partial Mobile/.test(cmdReply), "/quests board fell back to chat status reply when view tree is not up");
    w.pressSetting("claimReady");
    await w.advanceUntil(() => st(w, "2").claimed_at, 5000);
    assert.ok(st(w, "2").claimed_at, "claimReady button claimed finished quest from Settings");
  });

  await test("iOS game quests send desktop User-Agent, X-Super-Properties, and fallback exe path on first heartbeat (zero 401s)", async () => {
    const q = quest("1", { task: "PLAY_ON_DESKTOP", target: 60, enrolledAgo: 0, app: "90055", name: "Capcom Holiday" });
    const w = makeWorld({
      platform: "ios",
      quests: [q],
      settings: { ...ON, types: ["play"] },
      requireElectronOnHeartbeat: true,
      requireSuperPropsOnHeartbeat: true,
    });
    await w.clientFetchesQuests();
    await w.advanceUntil(() => st(w, "1").completed_at, 3600e3);
    assert.ok(st(w, "1").completed_at, "completed without hitting 401");
    const hb = posts(w, /\/quests\/1\/heartbeat/);
    assert.ok(hb.length > 0 && hb.every(r => /Electron\//.test(r.headers["User-Agent"] ?? "") && typeof r.headers["X-Super-Properties"] === "string"));
    assert.strictEqual(hb[0].body.executable_path, "C:\\Program Files\\Capcom Holiday\\capcom_holiday.exe");
    assert.ok(!w.notes.some(n => n.title === "Quest failed"), "no failed quest notification on first heartbeat");
  });

  await test("pressing Complete uncompleted quests now enables paused Game/Activity types and prioritizes them", async () => {
    const game = quest("1", { task: "PLAY_ON_DESKTOP", target: 60, enrolledAgo: 0, app: "90077", name: "Uncompleted Game" });
    game.user_status.progress = { PLAY_ON_DESKTOP: { value: 30 } };
    const w = makeWorld({
      platform: "ios",
      quests: [game],
      settings: { unlocked: false }, // types defaults to ["video"] only
      requireElectronOnHeartbeat: true,
      requireSuperPropsOnHeartbeat: true,
    });
    w.pressSetting("runUncompleted");
    await w.advanceUntil(() => st(w, "1").completed_at, 3600e3);
    assert.ok(st(w, "1").completed_at, "manual runUncompleted enabled Games and completed the uncompleted quest");
  });

  await test("questify-autoload fetches questify-completer.js from website, caches it, executes & reloads cleanly", async () => {
    const path = require("path");
    const loaderCode = fs.readFileSync(path.join(path.dirname(process.argv[2]), "questify-autoload.js"), "utf8");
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
        return { ok: true, status: 200, text: async () => PLUGIN };
      },
      discord: { me: async () => ({ id: "1000", premium_type: 0 }), get: async () => ({ ok: true, json: async () => ({ quests: [] }) }), onResponse: () => () => {} },
    };
    const ctx = vm.createContext({ phoenix: fakePhoenix, console });
    vm.runInContext(loaderCode, ctx, { filename: "questify-autoload.js" });
    for (let i = 0; i < 15; i++) await new Promise(r => setImmediate(r));
    assert.ok(fetchUrls.some(u => u.includes("questify-completer.js")), "fetched questify-completer.js from website");
    assert.ok(latestSchema && latestSchema.unlocked && latestSchema._autoloadReload, "merged remote settings with autoload controls");
    assert.ok(storage.has("autoload:questify:cache"), "cached remote script for offline startup");
    for (const fn of unloads) fn();
  });

  console.log(failures ? `\n${failures} FAILED` : "\nall passed");
  process.exit(failures ? 1 : 0);
})();
