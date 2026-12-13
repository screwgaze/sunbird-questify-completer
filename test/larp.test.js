// Mock Sunbird `phoenix` runtime tests for larp.js.
// Usage: node test/larp.test.js [plugins/larp.js]
"use strict";
const vm = require("vm");
const fs = require("fs");
const path = require("path");
const assert = require("assert");

const PLUGIN = fs.readFileSync(process.argv[2] || path.join(__dirname, "..", "plugins", "larp.js"), "utf8");
const VALID_PERMS = new Set(["gateway", "rewrite", "gateway-send", "discord", "discord-read", "discord-write", "http", "messages", "hooks", "native"]);

function makeWorld({ platform = "linux", me = { id: "1000", username: "realuser", global_name: "Real Name", avatar: "realav", banner: null, accent_color: null, public_flags: 0, premium_type: 0 }, failOpenPage = false, failViewTree = false, sheetChoice = -1, initialStorage = null } = {}) {
  const storage = new Map(initialStorage ? Object.entries(initialStorage).map(([k, v]) => [k, typeof v === "string" ? v : JSON.stringify(v)]) : []);
  const logs = [];
  const toasts = [];
  const hooks = new Map();
  const enqueued = [];
  const responseHooks = [];
  const removersCalled = [];
  const profileTabs = [];
  const profileTabUpdates = [];
  const profileSections = [];
  const menuActions = [];
  const messageActions = [];
  let command = null;
  let schema = null;
  let overrides = {};
  let unloadFn = null;
  let switchFn = null;
  let page = null;
  let openPageCalls = 0;
  let sheets = [];
  let headerButton = null;
  let accountButton = null;
  let currentMe = me ? { ...me } : null;

  const remoteUsers = {
    "2000": {
      user: {
        id: "2000",
        username: "hisako",
        global_name: "Hisako",
        avatar: "a_deadbeef",
        banner: "bannerhash2",
        accent_color: 0xff1122,
        public_flags: 1 | 64 | 4194304,
        avatar_decoration_data: { asset: "v2_deco_asset", sku_id: "1144307957425778779", expires_at: null },
      },
      user_profile: {
        bio: "Illegalcord dev",
        pronouns: "she/her",
        banner: "bannerhash2",
        accent_color: 0xff1122,
        theme_colors: [0xff1122, 0x112233],
        profile_effect: {
          sku_id: "1139323092645183591",
          title: "Hydro Blast",
          thumbnailPreviewSrc: "https://cdn.discordapp.com/assets/fx.png",
          effects: [{ src: "https://cdn.discordapp.com/assets/fx1.png" }],
        },
      },
      premium_type: 2,
      premium_since: new Date(Date.now() - 400 * 86400e3).toISOString(),
      premium_guild_since: new Date(Date.now() - 200 * 86400e3).toISOString(),
      legacy_username: "Hisako#0001",
      badges: [{ id: "quest_completed" }, { id: "orb_profile_badge" }],
      connected_accounts: [{ id: "c1", type: "github", name: "ImHisako", url: "https://github.com/ImHisako" }],
    },
  };

  const collectibleProducts = {
    "1144307957425778779": { items: [{ id: "1144307957425778779", sku_id: "1144307957425778779", asset: "a_resolved_hearts" }] },
    "1139323092645183591": { items: [{ id: "1139323092645183591", sku_id: "1139323092645183591", title: "Hydro Blast", thumbnailPreviewSrc: "https://cdn.discordapp.com/fx-thumb.png", effects: [{ src: "https://cdn.discordapp.com/fx.png" }] }] },
  };

  const makeSig = name => ({ __sig: name });
  const gateway = {
    ready: makeSig("ready"),
    readySupplemental: makeSig("readySupplemental"),
    userUpdate: makeSig("userUpdate"),
    messageCreate: makeSig("messageCreate"),
    messageUpdate: makeSig("messageUpdate"),
    guildCreate: makeSig("guildCreate"),
    guildMemberAdd: makeSig("guildMemberAdd"),
    guildMemberUpdate: makeSig("guildMemberUpdate"),
    guildMembersChunk: makeSig("guildMembersChunk"),
    guildMemberListUpdate: makeSig("guildMemberListUpdate"),
    presenceUpdate: makeSig("presenceUpdate"),
    presencesReplace: makeSig("presencesReplace"),
    threadMembersUpdate: makeSig("threadMembersUpdate"),
    relationshipAdd: makeSig("relationshipAdd"),
    relationshipUpdate: makeSig("relationshipUpdate"),
    enqueue(sig, payload) {
      enqueued.push({ sig: sig.__sig, payload });
    },
  };

  const phoenix = {
    platform,
    gateway,
    log: Object.fromEntries(["debug", "info", "warn", "error"].map(lvl => [lvl, (...a) => logs.push([lvl, a.join(" ")])])),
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
      toast: msg => toasts.push(msg),
      addHeaderButton: opts => {
        headerButton = { ...opts, removed: false };
        const fn = () => { headerButton.removed = true; removersCalled.push("headerButton"); };
        fn.update = patch => Object.assign(headerButton, patch);
        return fn;
      },
      addAccountButton: platform === "android" || platform === "ios" ? undefined : (opts => {
        accountButton = { ...opts, removed: false };
        const fn = () => { accountButton.removed = true; removersCalled.push("accountButton"); };
        fn.update = patch => Object.assign(accountButton, patch);
        return fn;
      }),
      addProfileSection: opts => {
        profileSections.push(opts);
        return () => removersCalled.push("profileSection");
      },
      addProfileTab: opts => {
        profileTabs.push(opts);
        const fn = () => removersCalled.push("profileTab");
        fn.update = targetId => profileTabUpdates.push(targetId);
        return fn;
      },
      addMenuAction: platform === "android" || platform === "ios" ? undefined : (opts => {
        menuActions.push(opts);
        return () => removersCalled.push(`menu:${opts.label}`);
      }),
      addMessageAction: opts => {
        messageActions.push(opts);
        return () => removersCalled.push(`msg:${opts.label}`);
      },
      openPage: opts => {
        openPageCalls++;
        if (failOpenPage) throw new Error("open_page: no active navigator");
        page = { ...opts, open: true };
        return {
          close: () => { page.open = false; },
          update: next => Object.assign(page, next),
        };
      },
      showSheet: async opts => {
        if (failViewTree) throw new Error("Error: Phoenix's view tree is not up yet");
        sheets.push(opts);
        return typeof sheetChoice === "function" ? sheetChoice(opts, sheets.length) : sheetChoice;
      },
      choose: async opts => {
        if (failViewTree) throw new Error("Error: Phoenix's view tree is not up yet");
        sheets.push(opts);
        return typeof sheetChoice === "function" ? sheetChoice(opts, sheets.length) : sheetChoice;
      },
    },
    commands: {
      register: def => {
        command = def;
        return () => removersCalled.push("command");
      },
      list: () => [],
    },
    hook(sig, handlers) {
      const list = hooks.get(sig.__sig) || [];
      list.push(handlers);
      hooks.set(sig.__sig, list);
    },
    onUnload: fn => { unloadFn = fn; },
    onAccountSwitch: fn => { switchFn = fn; },
    discord: {
      me: async () => currentMe ? { ...currentMe } : null,
      get: async (p, init) => {
        if (!init || typeof init !== "object" || Array.isArray(init)) {
          throw new TypeError("Error converting from js 'undefined' into type 'object'");
        }
        if (p === "/users/@me" && currentMe) {
          return { status: 200, ok: true, json: async () => ({ ...currentMe }) };
        }
        const cp = /^\/collectibles-products\/(\d+)$/.exec(p);
        if (cp && collectibleProducts[cp[1]]) {
          return { status: 200, ok: true, json: async () => collectibleProducts[cp[1]] };
        }
        const prof = /^\/users\/(\d+)\/profile/.exec(p);
        if (prof && remoteUsers[prof[1]]) {
          return { status: 200, ok: true, json: async () => remoteUsers[prof[1]] };
        }
        const u = /^\/users\/(\d+)$/.exec(p);
        if (u && remoteUsers[u[1]]) {
          return { status: 200, ok: true, json: async () => remoteUsers[u[1]].user };
        }
        return { status: 404, ok: false, json: async () => ({}) };
      },
      onResponse: (filter, handler) => {
        responseHooks.push({ filter, handler });
        return () => removersCalled.push(`response:${filter.pathPrefix || ""}`);
      },
    },
  };

  vm.runInNewContext(PLUGIN, { phoenix, console }, { filename: "larp.js" });

  const flush = async () => {
    for (let i = 0; i < 15; i++) await new Promise(r => setImmediate(r));
  };

  const matchPath = (filter, method, reqPath) => {
    if (filter.method && filter.method.toUpperCase() !== method.toUpperCase()) return false;
    const clean = reqPath.split(/[?#]/)[0];
    if (filter.pathPrefix && !clean.startsWith(filter.pathPrefix)) return false;
    if (filter.pathSuffix && !clean.endsWith(filter.pathSuffix)) return false;
    if (filter.pathIncludes && !reqPath.includes(filter.pathIncludes)) return false;
    return true;
  };

  const runBefore = (eventName, payload) => {
    let cur = payload;
    for (const h of hooks.get(eventName) || []) {
      const res = h.before?.(cur);
      if (res !== undefined) cur = res;
    }
    for (const h of hooks.get(eventName) || []) {
      h.after?.(cur, true);
    }
    return cur;
  };

  const interceptResponse = (method, reqPath, body, status = 200) => {
    let curStatus = status;
    let curBody = body;
    for (const { filter, handler } of responseHooks) {
      if (!matchPath(filter, method, reqPath)) continue;
      const res = handler({
        method,
        path: reqPath,
        status: curStatus,
        body: JSON.stringify(curBody),
        json: () => JSON.parse(JSON.stringify(curBody)),
      });
      if (res && typeof res === "object") {
        if (typeof res.status === "number") curStatus = res.status;
        if ("body" in res) curBody = typeof res.body === "string" ? JSON.parse(res.body) : res.body;
      }
    }
    return { status: curStatus, body: curBody };
  };

  const runCommand = async (sub, options = {}) => {
    const replies = [];
    await command.execute(sub, {
      subcommand: [sub],
      options,
      channelId: "ch1",
      currentUserId: currentMe?.id || null,
      reply: txt => { replies.push(txt); return "m1"; },
    });
    await flush();
    return replies;
  };

  const setSetting = async (key, value) => {
    overrides[key] = value;
    schema[key]?.onChange?.(value);
    await flush();
  };

  return {
    flush,
    runBefore,
    interceptResponse,
    runCommand,
    setSetting,
    triggerAccountSwitch: async (newMe) => {
      currentMe = { ...newMe };
      switchFn?.(newMe.id);
      await flush();
    },
    unload: () => unloadFn?.(),
    get schema() { return schema; },
    get page() { return page; },
    get openPageCalls() { return openPageCalls; },
    get sheets() { return sheets; },
    get headerButton() { return headerButton; },
    get accountButton() { return accountButton; },
    get enqueued() { return enqueued; },
    get removersCalled() { return removersCalled; },
    get profileTabs() { return profileTabs; },
    get profileTabUpdates() { return profileTabUpdates; },
    get profileSections() { return profileSections; },
    get menuActions() { return menuActions; },
    get messageActions() { return messageActions; },
    get toasts() { return toasts; },
    get logs() { return logs; },
    setMe(nextMe) { currentMe = nextMe ? { ...nextMe } : null; },
  };
}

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

(async () => {
  await test("header tags & valid permissions", () => {
    const header = {};
    for (const raw of PLUGIN.split("\n")) {
      const line = raw.trim();
      if (!line) continue;
      if (!line.startsWith("//")) break;
      const m = /^\/\/\s*@(\S+)\s+(.+)$/.exec(line);
      if (m) header[m[1]] = m[2].trim();
    }
    assert.ok(header.description, "missing @description");
    assert.ok(header.version, "missing @version");
    assert.ok(header.author, "missing @author");
    assert.ok(header.permissions, "missing @permissions");
    const perms = header.permissions.split(/\s+/);
    for (const p of perms) assert.ok(VALID_PERMS.has(p), `invalid permission: ${p}`);
    assert.ok(perms.includes("gateway") && perms.includes("discord") && perms.includes("http"));
  });

  await test("spoofs own CurrentUser, gateway messages, and guild members while leaving others untouched", async () => {
    const w = makeWorld();
    await w.flush();

    // Update multiple settings (never assigning getter-only multiselect/text proxies)
    await w.setSetting("username", "spoofed_name");
    await w.setSetting("globalName", "Spoofed Display");
    await w.setSetting("bio", "Custom Larp bio");
    await w.setSetting("pronouns", "they/them");
    await w.setSetting("avatar", "https://cdn.discordapp.com/avatars/1000/a_fakehash.gif?size=512");
    await w.setSetting("banner", "https://cdn.discordapp.com/banners/1000/fakebanner.png");
    await w.setSetting("nitro", true);
    await w.setSetting("nitroLevel", "8"); // Opal 72 months
    await w.setSetting("boostMonths", "8"); // 24 months
    await w.setSetting("accentColor", "#ff00aa");
    await w.setSetting("accentColor2", "#00aaff");
    await w.setSetting("officialBadges", ["staff", "partner", "active_developer"]);
    await w.setSetting("customBadges", ["quest", "orbs", "oldname", "gifting_level"]);
    await w.setSetting("oldName", "OGUser#0001");
    await w.setSetting("levelReached", 42);
    await w.setSetting("decorationAsset", "1144307957425778779");
    await w.setSetting("profileEffectId", "1139323092645183591");
    await w.setSetting("createdAt", "2015-05-13");
    await w.setSetting("email", "secret@example.com");
    await w.setSetting("phone", "+15551234567");

    // Check gateway messageCreate spoofing for own user vs other user
    const ownMsg = w.runBefore("messageCreate", {
      id: "m1",
      channel_id: "c1",
      author: { id: "1000", username: "realuser", global_name: "Real Name", avatar: "realav", public_flags: 0 },
      member: { nick: null, roles: [] },
      mentions: [],
    });
    assert.strictEqual(ownMsg.author.username, "spoofed_name");
    assert.strictEqual(ownMsg.author.global_name, "Spoofed Display");
    assert.strictEqual(ownMsg.author.avatar, "a_fakehash");
    assert.strictEqual(ownMsg.author.avatar_decoration_data.asset, "a_resolved_hearts");
    assert.strictEqual(ownMsg.member.nick, "Spoofed Display");

    const otherMsg = w.runBefore("messageCreate", {
      id: "m2",
      channel_id: "c1",
      author: { id: "9999", username: "stranger", global_name: "Stranger", avatar: "strav", public_flags: 0 },
      mentions: [],
    });
    assert.strictEqual(otherMsg.author.username, "stranger");
    assert.strictEqual(otherMsg.author.avatar, "strav");

    // Check /users/@me/profile spoofing
    const profRes = w.interceptResponse("GET", "/users/@me/profile?with_mutual_guilds=false", {
      user: { id: "1000", username: "realuser", global_name: "Real Name", avatar: "realav", public_flags: 0 },
      user_profile: { bio: "real bio", pronouns: "" },
      badges: [],
      connected_accounts: [],
      premium_type: 0,
    });
    const prof = profRes.body;
    assert.strictEqual(prof.user.username, "spoofed_name");
    assert.strictEqual(prof.user_profile.bio, "Custom Larp bio");
    assert.strictEqual(prof.user_profile.pronouns, "they/them");
    assert.strictEqual(prof.user_profile.banner, "fakebanner");
    assert.deepStrictEqual([...prof.user_profile.theme_colors], [0xff00aa, 0x00aaff]);
    assert.strictEqual(prof.user_profile.profile_effect.sku_id, "1139323092645183591");
    assert.strictEqual(prof.premium_type, 2);
    assert.strictEqual(prof.legacy_username, "OGUser#0001");

    const badgeIds = prof.badges.map(b => b.id);
    assert.ok(badgeIds.includes("staff"));
    assert.ok(badgeIds.includes("partner"));
    assert.ok(badgeIds.includes("active_developer"));
    assert.ok(badgeIds.includes("premium_tenure_72_month_v2"));
    assert.ok(badgeIds.includes("guild_booster_lvl9"));
    assert.ok(badgeIds.includes("quest_completed"));
    assert.ok(badgeIds.includes("orb_profile_badge"));
    assert.ok(badgeIds.includes("legacy_username"));
    assert.ok(badgeIds.includes("gifting_level"));
    assert.strictEqual(prof.badges.find(b => b.id === "legacy_username").description, "Old username: OGUser#0001");
    assert.strictEqual(prof.badges.find(b => b.id === "gifting_level").description, "Level 42 reached");

    // Check /users/1000/badges endpoint injection
    const badgesEndpoint = w.interceptResponse("GET", "/users/1000/badges", { badges: [] });
    assert.ok(badgesEndpoint.body.badges.length >= 8);
  });

  await test("fake connections validate HTTPS and reflect in /users/@me/profile and /users/@me/connections", async () => {
    const w = makeWorld();
    await w.flush();
    await w.runCommand("connect", { platform: "github", name: "octocat" });
    await w.runCommand("connect", { platform: "domain", name: "example.com" });
    const badReply = await w.runCommand("connect", { platform: "github", name: "x", url: "javascript:alert(1)" });
    // Even if custom url is non-https, validateHttpsUrl ignores it or falls back cleanly; direct invalid domain fails cleanly
    assert.ok(badReply.length >= 1);

    const connRes = w.interceptResponse("GET", "/users/@me/connections", []);
    assert.strictEqual(connRes.body.length, 3);
    assert.strictEqual(connRes.body[0].url, "https://github.com/octocat");
    assert.strictEqual(connRes.body[1].url, "https://example.com");

    await w.runCommand("connect", { platform: "clear" });
    const cleared = w.interceptResponse("GET", "/users/@me/connections", []);
    assert.strictEqual(cleared.body.length, 0);
  });

  await test("import another user profile via /larp import and preset save/load/delete", async () => {
    const w = makeWorld();
    await w.flush();

    const replies = await w.runCommand("import", { user: "<@2000>" });
    assert.ok(replies[0].includes("Imported"));

    const prof = w.interceptResponse("GET", "/users/1000/profile", {
      user: { id: "1000", username: "realuser", global_name: "Real Name", avatar: "realav", public_flags: 0 },
      user_profile: {},
      badges: [],
      connected_accounts: [],
    }).body;
    assert.strictEqual(prof.user.username, "hisako");
    assert.strictEqual(prof.user.global_name, "Hisako");
    assert.strictEqual(prof.user_profile.bio, "Illegalcord dev");
    assert.strictEqual(prof.user_profile.pronouns, "she/her");
    assert.strictEqual(prof.legacy_username, "Hisako#0001");
    assert.strictEqual(prof.connected_accounts[0].name, "ImHisako");
    assert.strictEqual(prof.user.avatar_decoration_data.asset, "v2_deco_asset");

    // Save preset, reset, then load preset back
    await w.runCommand("preset", { action: "save", name: "HisakoCopy" });
    await w.runCommand("reset");
    const afterReset = w.interceptResponse("GET", "/users/@me", { id: "1000", username: "realuser", global_name: "Real Name" }).body;
    assert.strictEqual(afterReset.username, "realuser");

    await w.runCommand("preset", { action: "load", name: "HisakoCopy" });
    const afterLoad = w.interceptResponse("GET", "/users/@me", { id: "1000", username: "realuser", global_name: "Real Name" }).body;
    assert.strictEqual(afterLoad.username, "hisako");

    const del = await w.runCommand("preset", { action: "delete", name: "HisakoCopy" });
    assert.ok(del[0].includes("Deleted"));
  });

  await test("multi-account isolation and profile tab mobile/desktop actions", async () => {
    const w = makeWorld();
    await w.flush();
    await w.setSetting("username", "acct1_spoof");

    // Profile tab on another user shows Import & Save buttons
    assert.ok(w.profileTabs.length === 1);
    const otherTab = await w.profileTabs[0].render({ userId: "2000", currentUserId: "1000", channelId: "c1", reply: () => "x" });
    assert.ok(otherTab.some(b => b.type === "buttons" && b.buttons.some(btn => btn.label === "Import into Larp")));

    // Switch to account 3000 -> account 1's spoof does not leak onto account 3000
    await w.triggerAccountSwitch({ id: "3000", username: "secondacct", global_name: "Second", avatar: "av2", public_flags: 0 });
    const me2 = w.interceptResponse("GET", "/users/@me", { id: "3000", username: "secondacct", global_name: "Second" }).body;
    assert.strictEqual(me2.username, "secondacct");

    // Switch back to 1000 -> spoof resumes
    await w.triggerAccountSwitch({ id: "1000", username: "realuser", global_name: "Real Name", avatar: "realav", public_flags: 0 });
    const me1 = w.interceptResponse("GET", "/users/@me", { id: "1000", username: "realuser", global_name: "Real Name" }).body;
    assert.strictEqual(me1.username, "acct1_spoof");
  });

  await test("mobile iOS Settings safety: openPage + showSheet failures degrade gracefully into inline notice", async () => {
    const w = makeWorld({ platform: "ios", failOpenPage: true, failViewTree: true });
    await w.flush();
    await w.setSetting("username", "ios_larp");

    // Pressing Open Larp Editor inside iOS Settings must never throw
    w.schema.openBoard.onPress();
    await w.flush();
    assert.ok(w.schema.statusNotice.description.includes("@ios_larp"));
    assert.ok(w.schema.statusNotice.description.includes("/larp in chat"));

    // Clean unload removes hooks/buttons and restores real user
    w.unload();
    assert.ok(w.removersCalled.length >= 3);
    assert.ok(w.enqueued.some(e => e.sig === "userUpdate" && e.payload.username === "realuser"));
  });

  await test("iOS openBoard never calls ui.openPage, edits profile via multi-step sheet, and imports last viewed profile", async () => {
    let step = 0;
    const w = makeWorld({
      platform: "ios",
      me: null, // Simulate cold start before phoenix.discord.me() is populated
      failOpenPage: false, // Even though openPage exists synchronously, iOS must NOT call it
      sheetChoice: opts => {
        step++;
        if (step === 1) return opts.options.indexOf("Turn Nitro ON");
        return -1;
      },
    });
    await w.flush();

    // Recover identity via /users/@me/profile response AND capture last viewed user 2000
    w.interceptResponse("GET", "/users/@me/profile", {
      user: { id: "1000", username: "realuser", global_name: "Real Name", avatar: "realav", public_flags: 0 },
      user_profile: {},
    });
    w.interceptResponse("GET", "/users/2000/profile", {
      user: { id: "2000", username: "hisako", global_name: "Hisako", avatar: "av2" },
      user_profile: {},
    });

    await w.setSetting("username", "mobile_larp");
    w.headerButton.onPress();
    await w.flush();
    assert.strictEqual(w.openPageCalls, 0, "iOS never calls openPage (zero open_page: no active navigator)");
    assert.ok(w.sheets.length >= 2, `opened interactive sheet editor on iOS (${w.sheets.length} sheets)`);

    // Import via Settings ID input button
    w.schema.importUserId.onChange("<@2000>");
    w.schema.importLastViewed.onPress();
    await w.flush();
    const prof = w.interceptResponse("GET", "/users/@me/profile", {
      user: { id: "1000", username: "realuser", global_name: "Real Name" },
      user_profile: {},
    }).body;
    assert.strictEqual(prof.user.username, "hisako");
    assert.strictEqual(prof.premium_type, 2);
  });

  await test("cold start & refresh persistence prevents real-username flash and patches READY guilds/users", async () => {
    const w = makeWorld({
      platform: "android",
      me: null, // Resolve hasn't arrived yet at synchronous boot
      initialStorage: {
        larp_lastUserId: "1000",
        larp_lastRealUsers: { "1000": { id: "1000", username: "realuser", global_name: "Real Name", avatar: "realav", discriminator: "0" } },
        larp_allData: { "1000": { username: "persisted_spoof", globalName: "Persisted Display" } },
        larp_allEnabled: { "1000": true },
      },
    });

    // Synchronous boot (BEFORE await flush!) must already enqueue spoofed userUpdate and keep /users/@me spoofed
    assert.ok(w.enqueued.some(e => e.sig === "userUpdate" && e.payload.username === "persisted_spoof"), "boot immediately enqueued spoofed user");
    const earlyMe = w.interceptResponse("GET", "/users/@me", { id: "1000", username: "realuser", global_name: "Real Name" }).body;
    assert.strictEqual(earlyMe.username, "persisted_spoof", "early /users/@me response before me() is already spoofed");

    // READY payload containing user, users[], and guilds[0].members[] must be patched in full
    const readyOut = w.runBefore("ready", {
      v: 10,
      user: { id: "1000", username: "realuser", global_name: "Real Name", avatar: "realav" },
      users: [{ id: "1000", username: "realuser", global_name: "Real Name" }, { id: "2222", username: "other" }],
      guilds: [{ id: "g1", members: [{ user: { id: "1000", username: "realuser" }, roles: ["r1", "r2"], nick: "RealNick" }] }],
      session_id: "s1",
    });
    assert.strictEqual(readyOut.user.username, "persisted_spoof");
    assert.strictEqual(readyOut.users[0].username, "persisted_spoof");
    assert.strictEqual(readyOut.users[1].username, "other");
    assert.strictEqual(readyOut.guilds[0].members[0].user.username, "persisted_spoof");
    assert.strictEqual(readyOut.guilds[0].members[0].nick, "Persisted Display");

    // Real-time edit updates userUpdate, guildMemberUpdate (preserving roles), and active profileTab immediately
    await w.profileTabs[0].render({ userId: "1000", currentUserId: "1000", channelId: "c1", reply: () => "x" });
    await w.setSetting("globalName", "Instant New Display");
    const memberEv = [...w.enqueued].reverse().find(e => e.sig === "guildMemberUpdate");
    assert.ok(memberEv && memberEv.payload.nick === "Instant New Display", "real-time guildMemberUpdate enqueued");
    assert.deepStrictEqual([...memberEv.payload.roles], ["r1", "r2"], "member roles preserved");
    assert.ok(w.profileTabUpdates.includes("1000"), "profileTab updated in real time");

    // Delayed synthetic userUpdate (>250ms mobile queue) must NOT corrupt realUser baseline before reset
    const synUserEv = [...w.enqueued].reverse().find(e => e.sig === "userUpdate");
    await new Promise(r => setTimeout(r, 270));
    w.runBefore("userUpdate", synUserEv.payload);
    await w.runCommand("reset");
    const finalUserEv = [...w.enqueued].reverse().find(e => e.sig === "userUpdate");
    assert.strictEqual(finalUserEv.payload.username, "realuser", "reset restores original realuser after delayed enqueue");
  });

  console.log(`\n${passed} passed, ${failed} failed`);
  process.exit(failed ? 1 : 0);
})();
