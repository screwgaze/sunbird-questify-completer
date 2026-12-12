"use strict";

const http = require("http");
const fs = require("fs");
const path = require("path");
const vm = require("vm");
const crypto = require("crypto");
const { execFile } = require("child_process");

const ROOT = __dirname;
const PORT = Number(process.env.PORT) || 3000;
const HOST = "0.0.0.0";
const PLUGIN_PATH = path.join(ROOT, "questify-completer.js");
const LARP_PATH = path.join(ROOT, "larp.js");
const QUESTIFY_AUTOLOAD_PATH = path.join(ROOT, "questify-autoload.js");
const LARP_AUTOLOAD_PATH = path.join(ROOT, "larp-autoload.js");
const DIST_INDEX_PATH = path.join(ROOT, "dist", "external.json");

const HOSTED_FILES = {
  "/questify-completer.js": PLUGIN_PATH,
  "/dist/questify-completer.js": PLUGIN_PATH,
  "/larp.js": LARP_PATH,
  "/dist/larp.js": LARP_PATH,
  "/questify-autoload.js": QUESTIFY_AUTOLOAD_PATH,
  "/dist/questify-autoload.js": QUESTIFY_AUTOLOAD_PATH,
  "/larp-autoload.js": LARP_AUTOLOAD_PATH,
  "/dist/larp-autoload.js": LARP_AUTOLOAD_PATH,
};

function readMetaFromFile(filePath) {
  const source = fs.readFileSync(filePath, "utf8");
  const header = {};
  for (const raw of source.split("\n")) {
    const line = raw.trim();
    if (!line) continue;
    if (!line.startsWith("//")) break;
    const tag = line.slice(2).trim();
    if (!tag.startsWith("@")) continue;
    const body = tag.slice(1);
    const i = body.indexOf(" ");
    header[i < 0 ? body : body.slice(0, i)] = i < 0 ? "" : body.slice(i + 1).trim();
  }
  const sha256 = crypto.createHash("sha256").update(Buffer.from(source, "utf8")).digest("hex");
  return { header, sha256, bytes: Buffer.byteLength(source, "utf8"), source };
}

function readPluginMeta() {
  return readMetaFromFile(PLUGIN_PATH);
}

function ensureIndex() {
  const questify = readMetaFromFile(PLUGIN_PATH);
  const larp = readMetaFromFile(LARP_PATH);
  const questifyAuto = readMetaFromFile(QUESTIFY_AUTOLOAD_PATH);
  const larpAuto = readMetaFromFile(LARP_AUTOLOAD_PATH);
  const index = [
    {
      name: "questify-completer",
      description: questify.header.description || "",
      warning: "Vibecoded and unofficial. Completing quests with a plugin can get your Discord account warned or banned.",
      sha256: questify.sha256,
    },
    {
      name: "larp",
      description: larp.header.description || "",
      sha256: larp.sha256,
    },
    {
      name: "questify-autoload",
      description: questifyAuto.header.description || "",
      warning: "Live auto-loader: executes the latest questify-completer.js fetched from the configured website/GitHub URL.",
      sha256: questifyAuto.sha256,
    },
    {
      name: "larp-autoload",
      description: larpAuto.header.description || "",
      warning: "Live auto-loader: executes the latest larp.js fetched from the configured website/GitHub URL.",
      sha256: larpAuto.sha256,
    },
  ];
  fs.mkdirSync(path.dirname(DIST_INDEX_PATH), { recursive: true });
  fs.writeFileSync(DIST_INDEX_PATH, JSON.stringify(index, null, 2) + "\n");
  return fs.readFileSync(DIST_INDEX_PATH, "utf8");
}

// ---------------------------------------------------------------------------
// Interactive Mock Sunbird Sandbox (mirrors test/harness.js)
// ---------------------------------------------------------------------------

const T0 = Date.parse("2026-12-11T12:00:00Z");
const iso = ms => new Date(ms).toISOString();

function createSampleQuests() {
  return [
    {
      id: "q_video_1",
      config: {
        expires_at: iso(T0 + 86400e3),
        application: { id: "90001", name: "Video Quest A" },
        messages: { quest_name: "Watch Trailer (Mobile & Desktop)" },
        rewards_config: { platforms: [0], rewards: [{ type: 4, orb_quantity: 500, premium_orb_quantity: 600, messages: { name: "500 Orbs" } }] },
        task_config_v2: {
          tasks: {
            WATCH_VIDEO: { type: "WATCH_VIDEO", target: 60 },
            WATCH_VIDEO_ON_MOBILE: { type: "WATCH_VIDEO_ON_MOBILE", target: 60 },
          },
        },
      },
      user_status: { enrolled_at: iso(T0), progress: {} },
    },
    {
      id: "q_activity_1",
      config: {
        expires_at: iso(T0 + 2 * 86400e3),
        application: { id: "70002", name: "Activity Quest" },
        messages: { quest_name: "Play Activity Quest" },
        rewards_config: { platforms: [0], rewards: [{ type: 4, orb_quantity: 450, premium_orb_quantity: 540, messages: { name: "450 Orbs" } }] },
        task_config_v2: { tasks: { PLAY_ACTIVITY: { type: "PLAY_ACTIVITY", target: 60, applications: [{ id: "70002" }] } } },
      },
      user_status: { enrolled_at: iso(T0), progress: {} },
    },
    {
      id: "q_ach_1",
      config: {
        expires_at: iso(T0 + 2.5 * 86400e3),
        application: { id: "70001", name: "Activity Achievement" },
        messages: { quest_name: "Activity Achievement Quest" },
        rewards_config: { platforms: [0], rewards: [{ type: 4, orb_quantity: 600, premium_orb_quantity: 720, messages: { name: "600 Orbs" } }] },
        task_config_v2: { tasks: { ACHIEVEMENT_IN_ACTIVITY: { type: "ACHIEVEMENT_IN_ACTIVITY", target: 1, applications: [{ id: "70001" }] } } },
      },
      user_status: { enrolled_at: iso(T0), progress: {} },
    },
    {
      id: "q_done_1",
      config: {
        expires_at: iso(T0 + 3 * 86400e3),
        application: { id: "90003", name: "Completed Quest" },
        messages: { quest_name: "Finished Quest" },
        rewards_config: { platforms: [0], rewards: [{ type: 4, orb_quantity: 300, premium_orb_quantity: 360, messages: { name: "300 Orbs" } }] },
        task_config_v2: { tasks: { WATCH_VIDEO: { type: "WATCH_VIDEO", target: 60 } } },
      },
      user_status: { enrolled_at: iso(T0 - 300e3), completed_at: iso(T0 - 10e3), progress: { WATCH_VIDEO: { value: 60 } } },
    },
    {
      id: "q_game_1",
      config: {
        expires_at: iso(T0 + 4 * 86400e3),
        application: { id: "90004", name: "Game Quest" },
        messages: { quest_name: "Play Featured Game" },
        rewards_config: { platforms: [0], rewards: [{ type: 4, orb_quantity: 700, premium_orb_quantity: 840, messages: { name: "700 Orbs" } }] },
        task_config_v2: { tasks: { PLAY_ON_DESKTOP: { type: "PLAY_ON_DESKTOP", target: 120, applications: [{ id: "90004" }] } } },
      },
      user_status: { enrolled_at: iso(T0), progress: {} },
    },
    {
      id: "q_stream_1",
      config: {
        expires_at: iso(T0 + 5 * 86400e3),
        application: { id: "90005", name: "Stream Quest" },
        messages: { quest_name: "Stream With Friends" },
        rewards_config: { platforms: [0], rewards: [{ type: 4, orb_quantity: 400, premium_orb_quantity: 480, messages: { name: "400 Orbs" } }] },
        task_config_v2: { tasks: { STREAM_ON_DESKTOP: { type: "STREAM_ON_DESKTOP", target: 60 } } },
      },
      user_status: { enrolled_at: iso(T0), progress: {} },
    },
    {
      id: "q_partial_1",
      config: {
        expires_at: iso(T0 + 6 * 86400e3),
        application: { id: "90006", name: "Partial Video" },
        messages: { quest_name: "Uncompleted Trailer (80%)" },
        rewards_config: { platforms: [0], rewards: [{ type: 4, orb_quantity: 700, premium_orb_quantity: 840, messages: { name: "700 Orbs" } }] },
        task_config_v2: { tasks: { WATCH_VIDEO_ON_MOBILE: { type: "WATCH_VIDEO_ON_MOBILE", target: 60 } } },
      },
      user_status: { enrolled_at: iso(T0 - 120e3), progress: { WATCH_VIDEO_ON_MOBILE: { value: 48 } } },
    },
  ];
}

function createSandbox(platform = "android") {
  const { source } = readPluginMeta();
  let now = T0;
  const timers = [];
  const logs = [];
  const requests = [];
  const notes = [];
  const storage = new Map();
  const buttons = { header: [], panels: [] };
  const grantList = [];
  let grantSeq = 0;
  let page = null;
  let responseHook = null;
  let command = null;
  let schema = null;
  let currentUser = "1000";
  const overrides = {};
  const server = new Map(createSampleQuests().map(q => [q.id, q]));
  const reply = (status, body) => ({ status, ok: status >= 200 && status < 300, text: () => JSON.stringify(body), json: () => body });
  const taskOf = q => Object.keys(q.config.task_config_v2.tasks)[0];
  let activeSheet = null;

  function handle(method, reqPath, body, init) {
    const reqHeaders = init?.headers ?? {};
    requests.push({ at: iso(now), method, path: reqPath, body: body ?? null, user: currentUser });
    if (requests.length > 80) requests.shift();
    if (method === "GET" && reqPath === "/quests/@me") {
      return reply(200, { quests: [...server.values()].map(q => JSON.parse(JSON.stringify(q))), quest_enrollment_blocked_until: null });
    }
    if (method === "GET" && reqPath.startsWith("/applications/public?")) {
      return reply(200, [{ id: "90004", name: "Game Quest", executables: [{ os: "win32", name: "game.exe" }] }]);
    }
    if (method === "GET" && reqPath === "/users/@me/channels") return reply(200, [{ id: "555", type: 1 }]);
    if (method === "GET" && reqPath === "/users/@me/guilds") return reply(200, [{ id: "888" }]);
    if (method === "GET" && reqPath === "/guilds/888/channels") return reply(200, [{ id: "999", type: 2 }]);
    if (method === "GET" && reqPath === "/oauth2/tokens") return reply(200, grantList.map(g => ({ ...g })));
    if (method === "DELETE" && reqPath.startsWith("/oauth2/tokens/")) {
      const id = reqPath.split("/").pop();
      const idx = grantList.findIndex(g => g.id === id);
      if (idx >= 0) grantList.splice(idx, 1);
      return reply(204, null);
    }
    if (method === "POST" && reqPath.startsWith("/oauth2/authorize?")) {
      const app = /client_id=(\d+)/.exec(reqPath)?.[1];
      if (!app || body?.authorize !== true) return reply(400, {});
      if (!grantList.some(g => g.application.id === app)) grantList.push({ id: `g${++grantSeq}`, application: { id: app } });
      return reply(200, { location: `https://discord.com/oauth2/authorized?code=CODE${app}` });
    }
    const pt = /^\/applications\/(\d+)\/proxy-tickets$/.exec(reqPath);
    if (method === "POST" && pt) return reply(200, { ticket: "abc=.def=" });

    const m = reqPath.match(/^\/quests\/(\w+)\/([\w-]+)$/);
    if (!m) return reply(404, {});
    const [, id, action] = m;
    const q = server.get(id);
    if (!q) return reply(404, {});
    const s = (q.user_status ??= {});
    const task = taskOf(q);
    const t = q.config.task_config_v2.tasks[task];
    s.progress ??= {};
    switch (action) {
      case "enroll":
        s.enrolled_at = iso(now);
        return reply(200, s);
      case "video-progress": {
        if (!s.enrolled_at) return reply(400, { message: "not enrolled" });
        const allowed = (now - Date.parse(s.enrolled_at)) / 1000 + 15;
        if (body.timestamp > allowed) return reply(400, { message: "too fast" });
        const activeTask = q.config.task_config_v2.tasks.WATCH_VIDEO_ON_MOBILE && (platform === "android" || platform === "ios") ? "WATCH_VIDEO_ON_MOBILE" : task;
        const v = Math.max(s.progress[activeTask]?.value ?? 0, body.timestamp);
        s.progress[activeTask] = { value: v };
        if (v >= q.config.task_config_v2.tasks[activeTask].target && !s.completed_at) s.completed_at = iso(now);
        return reply(200, s);
      }
      case "heartbeat": {
        if (!s.enrolled_at) return reply(400, { message: "not enrolled" });
        const ua = reqHeaders["User-Agent"] ?? reqHeaders["user-agent"] ?? "";
        if ((platform === "android" || platform === "ios") && !/Electron\//.test(ua)) {
          return reply(401, { message: "Unauthorized" });
        }
        if (s._last) {
          const v = Math.min(t.target, (s.progress[task]?.value ?? 0) + Math.min((now - s._last) / 1000, 30));
          s.progress[task] = { value: v };
          if (v >= t.target && !s.completed_at) s.completed_at = iso(now);
        }
        s._last = now;
        return reply(200, s);
      }
      case "claim-reward":
        if (!s.completed_at) return reply(400, { message: "not complete" });
        s.claimed_at = iso(now);
        return reply(200, s);
    }
    return reply(404, {});
  }

  function handleActivityFetch(url, init) {
    requests.push({ at: iso(now), method: "FETCH", path: url, body: null, user: currentUser });
    if (requests.length > 80) requests.shift();
    const u = /^https:\/\/(\d+)\.discordsays\.com(\/[^?#]*)$/.exec(url);
    if (!u) return reply(404, {});
    const [, app, reqPath] = u;
    const h = init?.headers ?? {};
    const body = JSON.parse(init?.body ?? "{}");
    if (reqPath === "/.proxy/acf/authorize") {
      if (body.code !== `CODE${app}` || !h["X-Discord-Quest-ID"]) return reply(401, { message: "bad code" });
      return reply(200, { token: `aa.bb.${app}` });
    }
    if (reqPath === "/.proxy/acf/quest/progress") {
      const q = server.get(body.quest_id);
      if (q) {
        const task = taskOf(q);
        q.user_status.progress ??= {};
        q.user_status.progress[task] = { value: body.progress };
        q.user_status.completed_at = iso(now);
      }
      return reply(200, { status: "ok" });
    }
    return reply(404, {});
  }

  const phoenix = {
    platform,
    log: Object.fromEntries(["debug", "info", "warn", "error"].map(l => [l, (...a) => {
      logs.push({ level: l, message: a.join(" "), at: iso(now) });
      if (logs.length > 80) logs.shift();
    }])),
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
      toast: t => { notes.push({ at: iso(now), toast: t }); if (notes.length > 40) notes.shift(); },
      notify: o => { notes.push({ at: iso(now), title: o.title, body: o.body }); if (notes.length > 40) notes.shift(); return () => {}; },
      addServerListButton: () => () => {},
      addHeaderButton: opts => {
        const b = { label: opts.label, tint: opts.tint ?? null, removed: false, onPress: opts.onPress };
        buttons.header.push(b);
        const remover = () => { b.removed = true; };
        remover.update = patch => Object.assign(b, patch);
        return remover;
      },
      addUserPanel: platform === "android" || platform === "ios" ? undefined : (panel => {
        const h = { current: panel, removed: false };
        buttons.panels.push(h);
        const handleObj = () => { h.removed = true; h.current = null; };
        handleObj.update = p => { h.current = p; };
        return handleObj;
      }),
      openPage: o => {
        activeSheet = null;
        page = { ...o, open: true };
        const p = page;
        return {
          close: () => { p.open = false; },
          update: next => { Object.assign(p, next); },
        };
      },
      showSheet: opts => new Promise(resolve => {
        activeSheet = { opts, resolve };
      }),
      choose: opts => new Promise(resolve => {
        activeSheet = { opts: { title: opts.title, text: opts.message || "", options: opts.options || [] }, resolve };
      }),
    },
    commands: { register: c => { command = c; return () => {}; }, list: () => [] },
    sleep: ms => new Promise(resolve => timers.push({ at: now + ms, resolve })),
    onUnload: () => {},
    onAccountSwitch: () => {},
    fetch: async (url, init) => handleActivityFetch(url, init),
    discord: {
      me: async () => ({ id: currentUser, premium_type: 0 }),
      get: async (p, init) => handle("GET", p, undefined, init),
      delete: async (p, init) => handle("DELETE", p, undefined, init),
      post: async (p, b, init) => handle("POST", p, b, init),
      onResponse: (filter, h) => { responseHook = { filter, h }; return () => {}; },
    },
  };

  const ctx = vm.createContext({ phoenix, console, Date: class extends Date { static now() { return now; } } });
  vm.runInContext(source, ctx, { filename: "questify-completer.js" });

  const flush = async () => {
    for (let i = 0; i < 20; i++) await new Promise(r => setImmediate(r));
  };

  let lastCommandReply = "";

  return {
    async init() {
      await flush();
      schema.board.onPress();
      await flush();
    },
    async clientFetch() {
      const r = handle("GET", "/quests/@me");
      await responseHook.h({ method: "GET", path: "/quests/@me", status: r.status, body: r.text(), json: r.json });
      await flush();
      if (page?.open) { schema.board.onPress(); await flush(); }
    },
    async advance(ms) {
      const end = now + ms;
      await flush();
      while (now < end) {
        timers.sort((a, b) => a.at - b.at);
        const t = timers[0];
        if (!t || t.at > end) break;
        timers.shift();
        now = Math.max(now, t.at);
        t.resolve();
        await flush();
      }
      now = Math.max(now, end);
      await flush();
      if (page?.open) { schema.board.onPress(); await flush(); }
    },
    async updateSetting(key, value) {
      overrides[key] = value;
      schema[key]?.onChange?.(value);
      await flush();
      if (page?.open) { schema.board.onPress(); await flush(); }
    },
    async pressBoardButton(sectionIndex, buttonIndex) {
      if (activeSheet && !page?.open) {
        const res = activeSheet.resolve;
        activeSheet = null;
        res(buttonIndex);
        await flush();
        if (!activeSheet && !page?.open) { schema.board.onPress(); await flush(); }
        return;
      }
      if (!page?.open) { schema.board.onPress(); await flush(); }
      const sec = page.sections[sectionIndex];
      const btn = sec?.buttons?.[buttonIndex];
      if (btn?.onPress) {
        btn.onPress();
        await flush();
      }
    },
    async runCommand(sub, questArg) {
      let out = null;
      await command.execute(sub, {
        subcommand: [sub],
        options: questArg ? { quest: questArg } : {},
        channelId: "1",
        currentUserId: currentUser,
        reply: t => { out = t; return "x"; },
      });
      await flush();
      lastCommandReply = out ?? "(command executed)";
      if (page?.open || activeSheet) { schema.board.onPress(); await flush(); }
    },
    snapshot() {
      const activeHeader = [...buttons.header].reverse().find(b => !b.removed) ?? null;
      const activePanel = [...buttons.panels].reverse().find(p => !p.removed && p.current)?.current ?? null;
      const settingsState = {};
      for (const [k, def] of Object.entries(schema)) {
        if (def.type === "notice" || def.type === "button") continue;
        settingsState[k] = k in overrides ? overrides[k] : def.default;
      }
      const serializedSections = page?.open
        ? (page.sections ?? []).map((sec, idx) => {
            if (sec.type === "buttons") {
              return {
                index: idx,
                type: "buttons",
                buttons: sec.buttons.map((b, bIdx) => ({ index: bIdx, label: b.label, danger: !!b.danger })),
              };
            }
            return { index: idx, type: "text", title: sec.title || "", text: sec.text || "" };
          })
        : activeSheet
          ? [
              { index: 0, type: "text", title: activeSheet.opts.title || "Quests (Mobile Sheet)", text: activeSheet.opts.text || "" },
              {
                index: 1,
                type: "buttons",
                buttons: (activeSheet.opts.options || []).map((opt, idx) => ({
                  index: idx,
                  label: typeof opt === "string" ? opt : opt.label,
                  danger: typeof opt === "object" && !!opt.danger,
                })),
              },
            ]
          : [];
      return {
        platform,
        now: iso(now),
        settings: settingsState,
        headerButton: activeHeader ? { label: activeHeader.label, tint: activeHeader.tint } : null,
        nowPlaying: activePanel ? { title: activePanel.title, subtitle: activePanel.subtitle, progress: activePanel.progress } : null,
        boardOpen: !!page?.open || !!activeSheet,
        boardSections: serializedSections,
        lastCommandReply,
        notes: notes.slice(-10).reverse(),
        logs: logs.slice(-20).reverse(),
        requests: requests.slice(-20).reverse(),
      };
    },
  };
}

let sandbox = null;
async function getSandbox() {
  if (!sandbox) {
    sandbox = createSandbox();
    await sandbox.init();
  }
  return sandbox;
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    let raw = "";
    req.on("data", chunk => {
      raw += chunk;
      if (raw.length > 1e6) reject(new Error("Payload too large"));
    });
    req.on("end", () => {
      if (!raw) return resolve({});
      try { resolve(JSON.parse(raw)); }
      catch (err) { reject(err); }
    });
    req.on("error", reject);
  });
}

function sendJson(res, status, data) {
  const body = JSON.stringify(data);
  res.writeHead(status, { "Content-Type": "application/json; charset=utf-8" });
  res.end(body);
}

const INDEX_HTML = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Sunbird Questify Completer</title>
  <style>
    :root { color-scheme: dark; --bg: #111318; --panel: #191c24; --border: #2a2f3c; --text: #e6e9ef; --muted: #9aa3b2; --accent: #5865f2; --green: #23a55a; --gold: #f0b232; --red: #da373c; }
    * { box-sizing: border-box; }
    body { margin: 0; font-family: ui-sans-serif, system-ui, -apple-system, sans-serif; background: var(--bg); color: var(--text); line-height: 1.45; }
    header { padding: 18px 24px; border-bottom: 1px solid var(--border); background: var(--panel); display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 12px; }
    h1 { margin: 0; font-size: 1.15rem; }
    .sub { color: var(--muted); font-size: 0.85rem; margin-top: 2px; }
    .links { display: flex; gap: 10px; flex-wrap: wrap; }
    .links a, button { background: #262b36; color: var(--text); border: 1px solid var(--border); border-radius: 6px; padding: 7px 12px; font-size: 0.85rem; cursor: pointer; text-decoration: none; }
    button.primary { background: var(--accent); border-color: var(--accent); color: #fff; }
    button.danger { background: #3b1d22; border-color: #6b2a31; color: #ff8e91; }
    button:disabled { opacity: 0.5; cursor: wait; }
    main { max-width: 1200px; margin: 0 auto; padding: 20px; display: grid; grid-template-columns: 360px 1fr; gap: 18px; }
    @media (max-width: 900px) { main { grid-template-columns: 1fr; } }
    .card { background: var(--panel); border: 1px solid var(--border); border-radius: 8px; padding: 16px; margin-bottom: 16px; }
    .card h2 { margin: 0 0 10px; font-size: 0.95rem; text-transform: uppercase; letter-spacing: 0.04em; color: var(--muted); }
    .row { display: flex; align-items: center; justify-content: space-between; gap: 8px; margin: 8px 0; font-size: 0.9rem; }
    .pill { display: inline-block; padding: 3px 8px; border-radius: 5px; font-size: 0.8rem; background: #262b36; border: 1px solid var(--border); }
    pre { background: #0c0e12; border: 1px solid var(--border); border-radius: 6px; padding: 12px; overflow: auto; font-size: 0.8rem; max-height: 360px; white-space: pre-wrap; margin: 8px 0 0; }
    .board-text { background: #0c0e12; border: 1px solid var(--border); border-radius: 6px; padding: 10px 12px; margin-bottom: 8px; }
    .board-text h3 { margin: 0 0 4px; font-size: 0.95rem; }
    .board-text p { margin: 0; white-space: pre-wrap; color: var(--muted); font-size: 0.85rem; }
    .board-btns { display: flex; flex-wrap: wrap; gap: 8px; margin: -2px 0 12px; }
    .bar { height: 8px; background: #262b36; border-radius: 4px; overflow: hidden; margin: 6px 0; }
    .bar > div { height: 100%; background: var(--green); }
    .controls { display: flex; flex-wrap: wrap; gap: 8px; margin-bottom: 12px; }
    select { background: #262b36; color: var(--text); border: 1px solid var(--border); border-radius: 6px; padding: 5px 8px; }
    .warn { border-left: 3px solid var(--gold); padding-left: 10px; font-size: 0.85rem; color: var(--muted); margin-bottom: 12px; }
    code { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 0.82em; }
  </style>
</head>
<body>
  <header>
    <div>
      <h1>Questify Completer for Sunbird <span id="ver" class="pill"></span></h1>
      <div class="sub" id="desc"></div>
    </div>
    <div class="links">
      <a href="/questify-completer.js" target="_blank">questify-completer.js</a>
      <a href="/larp.js" target="_blank">larp.js</a>
      <a href="/questify-autoload.js" target="_blank">questify-autoload.js</a>
      <a href="/larp-autoload.js" target="_blank">larp-autoload.js</a>
      <a href="/external.json" target="_blank">external.json</a>
      <button id="btn-test" class="primary">Run All Tests</button>
    </div>
  </header>

  <main>
    <div>
      <div class="card">
        <h2>Zero-Reupload Auto-Load</h2>
        <div class="sub" style="margin-bottom:10px">Install once in Sunbird — scripts load live from this website automatically on every launch.</div>
        <div class="row"><span>Questify Auto-Loader</span><button class="copy-btn" data-copy-path="/questify-autoload.js">Copy URL</button></div>
        <div class="row"><span>Larp Auto-Loader</span><button class="copy-btn" data-copy-path="/larp-autoload.js">Copy URL</button></div>
        <div class="row"><span>Sunbird Plugin Repo</span><button class="copy-btn" data-copy-path="/external.json">Copy Repo URL</button></div>
        <div class="row"><span>GitHub Repo</span><code>screwgaze/sunbird-questify-completer</code></div>
      </div>

      <div class="card">
        <h2>Plugin Info</h2>
        <div class="warn">Mock Sunbird sandbox below runs the real <code>questify-completer.js</code> plugin against an in-memory Discord quest server.</div>
        <div class="row"><span>Questify</span><code id="ver-q">—</code></div>
        <div class="row"><span>Larp</span><code id="ver-l">—</code></div>
        <div class="row"><span>Permissions</span><code id="perms"></code></div>
        <div class="row"><span>SHA-256</span><code id="sha" style="word-break:break-all;font-size:0.75rem"></code></div>
        <div class="row"><span>Header Button</span><span id="hdr-btn" class="pill">—</span></div>
        <div class="row"><span>Clock</span><code id="sim-now">—</code></div>
      </div>

      <div class="card">
        <h2>Settings</h2>
        <label class="row">
          <span>Platform</span>
          <select id="s-platform">
            <option value="android">Android (Mobile)</option>
            <option value="ios">iOS (Mobile)</option>
            <option value="linux">Linux (Desktop)</option>
          </select>
        </label>
        <label class="row"><span>I understand the risk</span><input type="checkbox" id="s-unlocked" /></label>
        <label class="row"><span>Auto-complete</span><input type="checkbox" id="s-autoComplete" /></label>
        <label class="row"><span>Auto-accept quests</span><input type="checkbox" id="s-autoEnroll" /></label>
        <label class="row"><span>Claim automatically</span><input type="checkbox" id="s-claim" /></label>
        <label class="row"><span>Enable Activities</span><input type="checkbox" id="s-activity" /></label>
        <label class="row"><span>Enable Games</span><input type="checkbox" id="s-play" /></label>
        <label class="row">
          <span>Video pace</span>
          <select id="s-videoPace">
            <option value="real">Real-time</option>
            <option value="catchup">Catch up</option>
          </select>
        </label>
      </div>

      <div class="card" id="now-playing-card" style="display:none">
        <h2>Now Playing</h2>
        <div id="np-title" style="font-weight:600"></div>
        <div id="np-sub" class="sub"></div>
        <div class="bar"><div id="np-fill" style="width:0%"></div></div>
        <div class="row" style="font-size:0.8rem;color:var(--muted)"><span id="np-start"></span><span id="np-end"></span></div>
      </div>
    </div>

    <div>
      <div class="card">
        <h2>Sandbox Controls &amp; Quests Board</h2>
        <div class="controls">
          <button id="btn-fetch" class="primary">Fetch /quests/@me</button>
          <button data-adv="15000">+15s</button>
          <button data-adv="60000">+60s</button>
          <button data-adv="300000">+5m</button>
          <button data-cmd="status">/quests status</button>
          <button data-cmd="run">/quests run</button>
          <button data-cmd="stop">/quests stop</button>
          <button data-cmd="claim">/quests claim</button>
          <button id="btn-reset" class="danger">Reset Sandbox</button>
        </div>
        <div id="board"></div>
        <pre id="cmd-out" style="display:none"></pre>
      </div>

      <div class="card">
        <h2>Test Harness Output</h2>
        <div class="sub" id="test-summary">Click "Run All Tests" to execute <code>node test/harness.js questify-completer.js</code>.</div>
        <pre id="test-out" style="display:none"></pre>
      </div>

      <div class="card">
        <h2>Sandbox Requests &amp; Logs</h2>
        <pre id="logs-out"></pre>
      </div>
    </div>
  </main>

  <script>
    const $ = id => document.getElementById(id);

    async function req(url, method = "GET", body) {
      const res = await fetch(url, {
        method,
        headers: body ? { "Content-Type": "application/json" } : {},
        body: body ? JSON.stringify(body) : undefined,
      });
      return res.json();
    }

    function render(state) {
      $("sim-now").textContent = state.now;
      const hb = state.headerButton;
      const hbEl = $("hdr-btn");
      hbEl.textContent = hb ? hb.label : "Hidden";
      hbEl.style.borderColor = hb?.tint === 0xff23a55a ? "var(--green)" : hb?.tint === 0xfff0b232 ? "var(--gold)" : "var(--border)";

      $("s-platform").value = state.platform || "android";
      $("s-unlocked").checked = !!state.settings.unlocked;
      $("s-autoComplete").checked = !!state.settings.autoComplete;
      $("s-autoEnroll").checked = !!state.settings.autoEnroll;
      $("s-claim").checked = !!state.settings.claim;
      $("s-activity").checked = (state.settings.types || []).includes("activity");
      $("s-play").checked = (state.settings.types || []).includes("play");
      $("s-videoPace").value = state.settings.videoPace || "real";

      const np = state.nowPlaying;
      $("now-playing-card").style.display = np ? "block" : "none";
      if (np) {
        $("np-title").textContent = np.title;
        $("np-sub").textContent = np.subtitle;
        $("np-fill").style.width = Math.round((np.progress?.value || 0) * 100) + "%";
        $("np-start").textContent = np.progress?.start || "";
        $("np-end").textContent = np.progress?.end || "";
      }

      const board = $("board");
      board.innerHTML = "";
      for (const sec of state.boardSections || []) {
        if (sec.type === "text") {
          const div = document.createElement("div");
          div.className = "board-text";
          const h3 = document.createElement("h3");
          h3.textContent = sec.title;
          const p = document.createElement("p");
          p.textContent = sec.text;
          div.append(h3, p);
          board.appendChild(div);
        } else if (sec.type === "buttons") {
          const wrap = document.createElement("div");
          wrap.className = "board-btns";
          for (const b of sec.buttons) {
            const btn = document.createElement("button");
            btn.textContent = b.label;
            if (b.danger) btn.className = "danger";
            btn.onclick = async () => render(await req("/api/sandbox/board-press", "POST", { sectionIndex: sec.index, buttonIndex: b.index }));
            wrap.appendChild(btn);
          }
          board.appendChild(wrap);
        }
      }

      if (state.lastCommandReply) {
        $("cmd-out").style.display = "block";
        $("cmd-out").textContent = state.lastCommandReply;
      }

      const lines = [];
      for (const r of state.requests || []) lines.push(r.at + "  " + r.method + " " + r.path);
      for (const l of state.logs || []) lines.push(l.at + "  [" + l.level + "] " + l.message);
      $("logs-out").textContent = lines.join("\\n") || "No requests yet.";
    }

    async function boot() {
      const info = await req("/api/info");
      $("ver").textContent = "v" + (info.header.version || "");
      $("ver-q").textContent = "v" + (info.header.version || "");
      $("ver-l").textContent = "v" + (info.plugins?.larp?.header?.version || "");
      $("desc").textContent = info.header.description || "";
      $("perms").textContent = info.header.permissions || "";
      $("sha").textContent = info.sha256;
      document.querySelectorAll(".copy-btn").forEach(btn => {
        btn.onclick = async () => {
          const full = window.location.origin + btn.dataset.copyPath;
          try { await navigator.clipboard.writeText(full); btn.textContent = "Copied!"; setTimeout(() => { btn.textContent = "Copy URL"; }, 1200); }
          catch { btn.textContent = full; }
        };
      });
      render(await req("/api/sandbox/state"));
    }

    $("btn-fetch").onclick = async () => render(await req("/api/sandbox/fetch", "POST"));
    $("btn-reset").onclick = async () => render(await req("/api/sandbox/reset", "POST"));
    document.querySelectorAll("button[data-adv]").forEach(b => {
      b.onclick = async () => render(await req("/api/sandbox/advance", "POST", { ms: Number(b.dataset.adv) }));
    });
    document.querySelectorAll("button[data-cmd]").forEach(b => {
      b.onclick = async () => render(await req("/api/sandbox/command", "POST", { sub: b.dataset.cmd }));
    });

    function syncTypes() {
      const types = ["video"];
      if ($("s-activity").checked) types.push("activity");
      if ($("s-play").checked) types.push("play");
      return types;
    }

    $("s-platform").onchange = async e => render(await req("/api/sandbox/reset", "POST", { platform: e.target.value }));
    $("s-unlocked").onchange = async e => render(await req("/api/sandbox/setting", "POST", { key: "unlocked", value: e.target.checked }));
    $("s-autoComplete").onchange = async e => render(await req("/api/sandbox/setting", "POST", { key: "autoComplete", value: e.target.checked }));
    $("s-autoEnroll").onchange = async e => render(await req("/api/sandbox/setting", "POST", { key: "autoEnroll", value: e.target.checked }));
    $("s-claim").onchange = async e => render(await req("/api/sandbox/setting", "POST", { key: "claim", value: e.target.checked }));
    $("s-activity").onchange = async () => render(await req("/api/sandbox/setting", "POST", { key: "types", value: syncTypes() }));
    $("s-play").onchange = async () => render(await req("/api/sandbox/setting", "POST", { key: "types", value: syncTypes() }));
    $("s-videoPace").onchange = async e => render(await req("/api/sandbox/setting", "POST", { key: "videoPace", value: e.target.value }));

    $("btn-test").onclick = async () => {
      const btn = $("btn-test");
      btn.disabled = true;
      $("test-summary").textContent = "Running test suite...";
      try {
        const res = await req("/api/test", "POST");
        $("test-summary").textContent = res.ok ? "All tests passed (exit 0)." : "Tests exited with code " + res.code;
        $("test-out").style.display = "block";
        $("test-out").textContent = res.output;
      } finally {
        btn.disabled = false;
      }
    };

    boot();
  </script>
</body>
</html>`;

const server = http.createServer(async (req, res) => {
  const urlPath = (req.url || "/").split("?")[0];
  const isHeadOrGet = req.method === "GET" || req.method === "HEAD";

  try {
    if (req.method === "OPTIONS") {
      res.writeHead(204, {
        "Access-Control-Allow-Origin": "*",
        "Access-Control-Allow-Methods": "GET, HEAD, POST, OPTIONS",
        "Access-Control-Allow-Headers": "Content-Type",
      });
      return res.end();
    }
    if (isHeadOrGet && urlPath === "/") {
      res.writeHead(200, { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" });
      return res.end(req.method === "HEAD" ? undefined : INDEX_HTML);
    }
    if (isHeadOrGet && urlPath === "/health") {
      return sendJson(res, 200, { ok: true });
    }
    if (isHeadOrGet && HOSTED_FILES[urlPath]) {
      const body = fs.readFileSync(HOSTED_FILES[urlPath], "utf8");
      res.writeHead(200, {
        "Content-Type": "application/javascript; charset=utf-8",
        "Access-Control-Allow-Origin": "*",
        "Cache-Control": "no-store",
      });
      return res.end(req.method === "HEAD" ? undefined : body);
    }
    if (isHeadOrGet && (urlPath === "/external.json" || urlPath === "/dist/external.json")) {
      const body = ensureIndex();
      res.writeHead(200, {
        "Content-Type": "application/json; charset=utf-8",
        "Access-Control-Allow-Origin": "*",
        "Cache-Control": "no-store",
      });
      return res.end(req.method === "HEAD" ? undefined : body);
    }
    if (req.method === "GET" && urlPath === "/api/info") {
      const { header, sha256, bytes } = readPluginMeta();
      const larp = readMetaFromFile(LARP_PATH);
      const qAuto = readMetaFromFile(QUESTIFY_AUTOLOAD_PATH);
      const lAuto = readMetaFromFile(LARP_AUTOLOAD_PATH);
      return sendJson(res, 200, {
        header,
        sha256,
        bytes,
        plugins: {
          "questify-completer": { header, sha256, bytes },
          larp: { header: larp.header, sha256: larp.sha256, bytes: larp.bytes },
          "questify-autoload": { header: qAuto.header, sha256: qAuto.sha256, bytes: qAuto.bytes },
          "larp-autoload": { header: lAuto.header, sha256: lAuto.sha256, bytes: lAuto.bytes },
        },
      });
    }
    if (req.method === "POST" && urlPath === "/api/test") {
      return execFile(process.execPath, [path.join(ROOT, "test", "harness.js"), path.join(ROOT, "questify-completer.js")], { cwd: ROOT, timeout: 15000 }, (err1, stdout1, stderr1) => {
        execFile(process.execPath, [path.join(ROOT, "test", "larp.test.js"), path.join(ROOT, "larp.js")], { cwd: ROOT, timeout: 15000 }, (err2, stdout2, stderr2) => {
          const output = [stdout1, stderr1, stdout2, stderr2].filter(Boolean).join("\n");
          const err = err1 || err2;
          sendJson(res, 200, { ok: !err, code: err ? err.code ?? 1 : 0, output });
        });
      });
    }
    if (req.method === "GET" && urlPath === "/api/sandbox/state") {
      const sb = await getSandbox();
      return sendJson(res, 200, sb.snapshot());
    }
    if (req.method === "POST" && urlPath === "/api/sandbox/reset") {
      const body = await readJsonBody(req);
      const platform = ["android", "ios", "linux"].includes(body.platform) ? body.platform : "android";
      sandbox = createSandbox(platform);
      await sandbox.init();
      return sendJson(res, 200, sandbox.snapshot());
    }
    if (req.method === "POST" && urlPath === "/api/sandbox/fetch") {
      const sb = await getSandbox();
      await sb.clientFetch();
      return sendJson(res, 200, sb.snapshot());
    }
    if (req.method === "POST" && urlPath === "/api/sandbox/advance") {
      const body = await readJsonBody(req);
      const sb = await getSandbox();
      await sb.advance(Math.min(Math.max(0, Number(body.ms) || 0), 3600e3));
      return sendJson(res, 200, sb.snapshot());
    }
    if (req.method === "POST" && urlPath === "/api/sandbox/setting") {
      const body = await readJsonBody(req);
      const sb = await getSandbox();
      await sb.updateSetting(String(body.key || ""), body.value);
      return sendJson(res, 200, sb.snapshot());
    }
    if (req.method === "POST" && urlPath === "/api/sandbox/board-press") {
      const body = await readJsonBody(req);
      const sb = await getSandbox();
      await sb.pressBoardButton(Number(body.sectionIndex), Number(body.buttonIndex));
      return sendJson(res, 200, sb.snapshot());
    }
    if (req.method === "POST" && urlPath === "/api/sandbox/command") {
      const body = await readJsonBody(req);
      const sb = await getSandbox();
      await sb.runCommand(String(body.sub || "status"), body.quest);
      return sendJson(res, 200, sb.snapshot());
    }

    sendJson(res, 404, { error: "Not found" });
  } catch (err) {
    sendJson(res, 500, { error: err?.message || String(err) });
  }
});

server.listen(PORT, HOST, () => {
  console.log(`Questify Completer server listening on http://${HOST}:${PORT}`);
});
