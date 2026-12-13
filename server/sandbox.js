"use strict";

const vm = require("vm");
const { readPluginByName } = require("./metadata");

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
  const { source } = readPluginByName("questify-completer");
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
      let done = false;
      const execPromise = Promise.resolve(command.execute(sub, {
        subcommand: [sub],
        options: questArg ? { quest: questArg } : {},
        channelId: "1",
        currentUserId: currentUser,
        reply: t => { out = t; return "x"; },
      })).finally(() => { done = true; });
      await flush();
      let safety = 0;
      while (!done && sub === "claim" && timers.length && safety < 20) {
        timers.sort((a, b) => a.at - b.at);
        const nextTimer = timers[0];
        if (!nextTimer || nextTimer.at - now > 5000) break;
        timers.shift();
        now = Math.max(now, nextTimer.at);
        nextTimer.resolve();
        await flush();
        safety++;
      }
      if (!done && sub !== "board" && sub !== "panel") {
        await Promise.race([execPromise, flush()]);
      }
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

let activeSandbox = null;

async function getSandbox() {
  if (!activeSandbox) {
    activeSandbox = createSandbox();
    await activeSandbox.init();
  }
  return activeSandbox;
}

async function resetSandbox(platform = "android") {
  const validPlatform = ["android", "ios", "linux"].includes(platform) ? platform : "android";
  activeSandbox = createSandbox(validPlatform);
  await activeSandbox.init();
  return activeSandbox;
}

module.exports = {
  createSandbox,
  getSandbox,
  resetSandbox,
};
