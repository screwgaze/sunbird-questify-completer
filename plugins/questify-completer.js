// @description Completes Discord quests on desktop and mobile (video, games, activities) with a Quests board, Orb totals and ETAs
// @version 3.5.1
// @author port of Equicord's Questify by Etorix, adapted and extended for Sunbird
// @permissions discord http
// @enabled false

// ---------------------------------------------------------------------------
// Questify Completer for Sunbird
//
// Sunbird's bundled `questify` notifies you about quests and hides them. This
// plugin finishes them, the way Equicord's Questify does, and runs on phones
// too. It reports progress to Discord's quest API as your account.
//
// Permissions:
//   discord  quest API calls, made through the client's own session.
//   http     only for activity-achievement quests, whose progress goes to the
//            activity's own server at <app id>.discordsays.com. Nothing else
//            is fetched, and the host is checked before every request.
//
// RISK: Discord has warned and actioned accounts that complete quests with
// plugins or scripts. Nothing runs until you turn on "I understand the risk".
// ---------------------------------------------------------------------------

"use strict";

const VERSION = "3.5.1";
const TAG = "[questify-completer]";
const log = phoenix.log;
const ui = phoenix.ui;
const MOBILE = phoenix.platform === "android" || phoenix.platform === "ios";
const LOCATION = MOBILE ? 12 /* QUEST_HOME_MOBILE */ : 11 /* QUEST_HOME_DESKTOP */;
const ICON = "res://ic_mana_quests_missions";
const TINT_RUNNING = 0xff23a55a; // green
const TINT_CLAIM = 0xfff0b232;   // gold

let S;

function settingsBoardNotice() {
  if (!entries.size) {
    const title = isUnlocked() ? "Quests board (tap Open Quests board)" : "Quests board (locked)";
    const lines = [
      isUnlocked()
        ? "No quests loaded yet — tap “Open Quests board” or “Complete uncompleted quests now” to scan."
        : "Turn on “I understand the risk” above, or tap “Complete uncompleted quests now” to unlock and scan.",
    ];
    if (settingsNote) lines.push(settingsNote);
    if (viewTreeUnavailable) lines.push("Overlay sheet isn't up on this screen yet; status shows here directly.");
    return { title, description: lines.join("\n") };
  }
  const { claim: toClaim, todo, needs } = byColumn();
  const grabs = [...toClaim, ...todo].reduce((s, e) => s + orbsOf(latest.get(e.id)), 0);
  const eta = etaAll(todo);
  const titleParts = ["Quests board"];
  if (grabs) titleParts.push(`${num(grabs)} Orbs`);
  if (toClaim.length) titleParts.push(`${toClaim.length} to claim`);
  else if (todo.length) titleParts.push(`${todo.length} queued`);
  const lines = [];
  if (settingsNote) lines.push(settingsNote);
  lines.push(`🎁 ${toClaim.length} to claim · ⚡ ${todo.length} queued · ✋ ${needs.length} need you${eta ? ` · ~${fmt(eta)} left` : ""}`);
  if (!isUnlocked()) lines.push("🔒 Locked: turn on “I understand the risk” above.");
  else if (isSuspended()) lines.push(suspendedUntil > Date.now() ? `⛔ Quest access suspended (${fmt((suspendedUntil - Date.now()) / 1000)})` : "⛔ Quest access suspended");
  else if (Date.now() < blockedUntil) lines.push(`⏳ Accepting locked for ${fmt((blockedUntil - Date.now()) / 1000)}`);
  for (const e of toClaim.slice(0, 2)) {
    lines.push(`✅ ${e.name}${rewardLine(latest.get(e.id)) ? ` (${rewardLine(latest.get(e.id))})` : ""}`);
  }
  for (const e of todo.slice(0, 4)) {
    const detail = e.state === "running"
      ? `${bar(e, 8)} ${pct(e)}%${e.eta != null ? `, ${fmt(e.eta)} left` : ""}`
      : e.done > 0 ? `${pct(e)}% (${fmt(estimate(e))} left)`
      : e.state === "failed" ? `failed: ${e.error}`
      : `~${fmt(estimate(e))}`;
    lines.push(`${CARD_ICON[e.state] ?? "•"} ${e.name} — ${detail}`);
  }
  if (todo.length > 4) lines.push(`…and ${todo.length - 4} more in queue`);
  if (needs.length && todo.length < 3) {
    for (const e of needs.slice(0, 2)) lines.push(`✋ ${e.name} (${e.error ?? "manual"})`);
  }
  if (viewTreeUnavailable) lines.push("Tip: popup sheet needs a chat screen open; live status updates right here (or run /quests board in chat).");
  return { title: titleParts.join(" · "), description: lines.join("\n") };
}

function buildSettingsSchema() {
  const boardInfo = settingsBoardNotice();
  return {
    risk: {
      type: "notice",
      variant: "danger",
      title: "Account risk",
      description:
        "Completing quests with a plugin can get your account warned or actioned. " +
        "Nothing runs until you turn on the switch below, and it is at your own risk.",
    },
    unlocked: {
      type: "switch",
      title: "I understand the risk",
      description: "While this is off the plugin only watches.",
      default: false,
      onChange(on) { runtimeUnlocked = !!on; if (on) scan("settings"); else stopAll("locked"); syncSettingsBoard(true); },
    },
    boardPreview: {
      type: "notice",
      title: boardInfo.title,
      description: boardInfo.description,
    },
    board: { type: "button", title: "Open Quests board", onPress() { openBoard("settings"); } },
    runUncompleted: { type: "button", title: "Complete uncompleted quests now", onPress() { runUncompletedNow(); } },
    claimReady: { type: "button", title: "Claim finished quests", onPress() { claimReadyNow(); } },
    autoComplete: {
      type: "switch",
      title: "Auto-complete",
      description: "Start quests as soon as they're seen. Off: only when you press Start on the Quests board.",
      default: true,
      onChange() { reingest(); },
    },
    autoEnroll: {
      type: "switch",
      title: "Auto-accept quests",
      description: "Also accept quests you haven't. Discord locks accepting for a while after a few; the plugin waits it out.",
      default: false,
      onChange() { reingest(); },
    },
    types: {
      type: "multiselect",
      title: "Quest types",
      description:
        "Video is the most reliable. Games send desktop-compatible heartbeats on mobile/PC and start linked console quests. " +
        "Activity achievements briefly authorize the activity's app on your account and remove that again afterwards. " +
        "Stream quests need a real Go Live with a viewer, so they are left to you.",
      options: [
        { value: "video", label: "Video" },
        { value: "play", label: "Games (PC & console)" },
        { value: "activity", label: "Activities" },
      ],
      default: ["video"],
      onChange() { reingest(); },
    },
    rewards: {
      type: "multiselect",
      title: "Rewards",
      description: "Only auto-complete quests that give one of these. Pick none to allow all.",
      options: [
        { value: "4", label: "Orbs" },
        { value: "3", label: "Collectibles" },
        { value: "2", label: "In-game items" },
        { value: "1", label: "Codes" },
        { value: "5", label: "Nitro trials" },
      ],
      default: ["4", "3", "2", "1", "5"],
      onChange() { reingest(); },
    },
    videoPace: {
      type: "select",
      title: "Video pace",
      description: "Progress never passes the real time since you accepted. Catch up only speeds up quests you accepted a while ago.",
      options: [
        { value: "real", label: "Real-time" },
        { value: "catchup", label: "Catch up" },
      ],
      default: "real",
    },
    claim: {
      type: "switch",
      title: "Claim rewards automatically",
      description: "Claim when a quest completes. If Discord wants a captcha you're told to claim it yourself.",
      default: false,
    },
    scanEvery: {
      type: "number",
      title: "Check for new quests every (minutes)",
      description: "0 only checks when you open Discord's Quests page.",
      default: 30,
    },
    headerButton: {
      type: "switch",
      title: "Quests button in the chat header",
      description: "Opens the Quests board. Green while a quest runs, gold when there's something to claim.",
      default: true,
      onChange() { mountButton(); },
    },
    nowPlaying: {
      type: "switch",
      title: "Now-playing panel (desktop)",
      description: "While a quest runs, shows it with a progress bar above your account. Gone when nothing runs.",
      default: true,
      onChange() { paintNowPlaying(true); },
    },
    notifications: {
      type: "switch",
      title: "Notifications",
      description: "When a quest finishes or fails. Tapping one opens the Quests board.",
      default: true,
    },
    ...(MOBILE ? {
      mobileTip: {
        type: "notice",
        title: "Mobile Quests board tip",
        description: "If Settings covers the sheet on iOS, tap the Quests icon in the chat header or run /quests board.",
      },
    } : {}),
  };
}

// --- Task types -----------------------------------------------------------

const KINDS = {
  WATCH_VIDEO: "video",
  WATCH_VIDEO_ON_MOBILE: "video",
  PLAY_ACTIVITY: "activity",
  ACHIEVEMENT_IN_ACTIVITY: "activity",
  PLAY_ON_DESKTOP: "play",
  PLAY_ON_DESKTOP_V2: "play",
  PLAY_ON_XBOX: "play",
  PLAY_ON_PLAYSTATION: "play",
  STREAM_ON_DESKTOP: "stream",
};
const ORDER = [
  ...(MOBILE ? ["WATCH_VIDEO_ON_MOBILE", "WATCH_VIDEO"] : ["WATCH_VIDEO", "WATCH_VIDEO_ON_MOBILE"]),
  "PLAY_ACTIVITY", "ACHIEVEMENT_IN_ACTIVITY", "PLAY_ON_DESKTOP", "PLAY_ON_DESKTOP_V2", "PLAY_ON_XBOX", "PLAY_ON_PLAYSTATION", "STREAM_ON_DESKTOP",
];
const KIND_LABEL = { video: "🎬 Video", play: "🎮 Game", activity: "🕹️ Activity", stream: "📡 Stream", unsupported: "❓ Other" };
const TYPE_SETTING = { video: "Video", play: "Games", activity: "Activities" };

// Discord's /quests/{id}/heartbeat endpoint rejects non-Electron User-Agents
// (including mobile clients) with HTTP 401 Unauthorized. Sunbird lets plugins
// override request headers per call via init.headers while keeping session auth.
const DESKTOP_UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) discord/1.0.9255 Chrome/134.0.6998.205 Electron/35.3.0 Safari/537.36";

function toBase64(str) {
  if (typeof btoa === "function") {
    try { return btoa(unescape(encodeURIComponent(str))); } catch {}
  }
  const chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
  const bytes = [];
  for (let i = 0; i < str.length; i++) {
    let code = str.charCodeAt(i);
    if (code < 0x80) bytes.push(code);
    else if (code < 0x800) bytes.push(0xc0 | (code >> 6), 0x80 | (code & 0x3f));
    else bytes.push(0xe0 | (code >> 12), 0x80 | ((code >> 6) & 0x3f), 0x80 | (code & 0x3f));
  }
  let out = "";
  for (let i = 0; i < bytes.length; i += 3) {
    const a = bytes[i], b = i + 1 < bytes.length ? bytes[i + 1] : 0, c = i + 2 < bytes.length ? bytes[i + 2] : 0;
    const n = (a << 16) | (b << 8) | c;
    out += chars[(n >> 18) & 63] + chars[(n >> 12) & 63] + (i + 1 < bytes.length ? chars[(n >> 6) & 63] : "=") + (i + 2 < bytes.length ? chars[n & 63] : "=");
  }
  return out;
}

const DESKTOP_SUPER_PROPS = toBase64(JSON.stringify({
  os: "Windows",
  browser: "Discord Client",
  release_channel: "stable",
  client_version: "1.0.9255",
  os_version: "10.0.22631",
  os_arch: "x64",
  app_arch: "x64",
  system_locale: "en-US",
  has_client_mods: false,
  client_build_number: 515241,
  native_build_number: 59482,
}));

// --- State ----------------------------------------------------------------

let generation = 0;   // bumped on unload / account switch; old loops see it and stop
let uid = null;       // the account requests go out as
let boosted = false;  // Nitro accounts get Discord's premium Orb payout
let blockedUntil = 0; // quest-accept lockout, ms since epoch
let suspendedUntil = 0; // quest-access suspension, ms since epoch
let suspendedFlag = false;
let globalRateLimitUntil = 0;
let forceDesktopUA = MOBILE;
let useDesktopSuperProps = MOBILE;
let runtimeUnlocked = false;
let viewTreeUnavailable = false;
let settingsNote = "";
let syncingSettings = false;
let lastSettingsRefresh = 0;
const appExeCache = new Map(); // appId -> executable_path | null
const entries = new Map(); // quest id -> what we know and are doing
const latest = new Map();  // quest id -> newest quest object from Discord
let queue = [];
let busy = false;          // one quest at a time

// --- Helpers --------------------------------------------------------------

const rand = (lo, hi) => lo + Math.random() * (hi - lo);
const nameOf = q => q?.config?.messages?.quest_name || q?.id || "quest";
function rawTasksOf(q) {
  const v2 = q?.config?.task_config_v2?.tasks;
  if (v2 instanceof Map ? v2.size > 0 : v2 && Object.keys(v2).length > 0) return v2;
  const legacy = q?.config?.task_config?.tasks;
  if (legacy instanceof Map ? legacy.size > 0 : legacy && Object.keys(legacy).length > 0) return legacy;
  return v2 ?? legacy ?? {};
}
function tasksOf(q) {
  const raw = rawTasksOf(q);
  return raw instanceof Map ? Object.fromEntries(raw.entries()) : raw;
}
const status = q => q?.user_status ?? null;
const expiry = q => Date.parse(q?.config?.expires_at ?? "") || Infinity;
const rewardList = q => q?.config?.rewards_config?.rewards ?? [];
const key = k => `${k}:${uid ?? "anon"}`;
const isUnlocked = () => !!(S?.unlocked || runtimeUnlocked);
function extraTypes() {
  try {
    const saved = phoenix.storage.get(key("extraTypes"));
    return Array.isArray(saved) ? saved : [];
  } catch { return []; }
}
const enabled = kind => (S.types ?? []).includes(kind) || extraTypes().includes(kind);
const isActive = e => e?.state === "running" || e?.state === "queued";
const num = n => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
const isSuspended = () => suspendedFlag || Date.now() < suspendedUntil;

function unlockPlugin() {
  runtimeUnlocked = true;
  try { S.unlocked = true; } catch {}
  if (latest.size) reingest();
  scan("unlock");
}

function syncSettingsBoard(triggerRefresh = false) {
  if (syncingSettings || typeof phoenix.settings?.define !== "function") return;
  syncingSettings = true;
  try {
    S = phoenix.settings.define(buildSettingsSchema());
    if (triggerRefresh) {
      lastSettingsRefresh = Date.now();
      try {
        const vp = S.videoPace;
        if (vp === "real" || vp === "catchup") S.videoPace = vp;
      } catch {}
    }
  } finally {
    syncingSettings = false;
  }
}

/** Orbs a quest pays this account: summed over every reward entry, the boosted figure for Nitro. */
function orbsOf(q) {
  let total = 0;
  for (const r of rewardList(q)) {
    const base = Number(r?.orb_quantity) || 0;
    const premium = Number(r?.premium_orb_quantity) || 0;
    let n = boosted && premium ? premium : base;
    if (!n && Number(r?.type) === 4) n = Number(/([\d][\d,]*)\s*orbs?/i.exec(r?.messages?.name ?? "")?.[1]?.replace(/,/g, "")) || 0;
    total += n;
  }
  return total;
}

/** "🔮 700 Orbs", or the first non-Orb reward's name. */
function rewardLine(q) {
  const orbs = orbsOf(q);
  if (orbs) return `🔮 ${num(orbs)} Orbs`;
  const other = rewardList(q).map(r => r?.messages?.name).find(Boolean);
  return other ? `🎁 ${other}` : "";
}

/** The task to drive: the first one we're allowed to (skipping failedTasks), else the first one at all. */
function pickTask(q, skipTasks = null) {
  const tasks = tasksOf(q);
  const blocked = skipTasks instanceof Set ? skipTasks : new Set(skipTasks ?? []);
  const present = ORDER.filter(n => !blocked.has(n) && tasks[n] && typeof tasks[n].target === "number" && tasks[n].target > 0);
  const us = status(q);
  const enabledTasks = present.filter(n => enabled(KINDS[n]));
  const inProgress = enabledTasks.find(n => progressOf(us, n) > 0);
  const name = inProgress ?? enabledTasks[0] ?? present[0];
  if (name) return { name, kind: KINDS[name], target: tasks[name].target };
  const any = Object.keys(tasks).find(k => !blocked.has(k));
  return any ? { name: any, kind: "unsupported", target: tasks[any]?.target ?? 0 } : null;
}

/** Discord moved app ids from config.application to each task. Read the task first. */
function appIdFor(q, taskName) {
  const id = tasksOf(q)[taskName]?.applications?.[0]?.id ?? q?.config?.application?.id;
  return id != null ? String(id) : null;
}

function progressOf(us, taskName) {
  const p = us?.progress;
  const entry = p instanceof Map ? p.get(taskName) : p?.[taskName];
  const v = entry?.value ?? us?.streamProgressSeconds;
  return typeof v === "number" ? v : 0;
}

function fmt(sec) {
  sec = Math.max(0, Math.round(sec));
  if (sec < 60) return `${sec}s`;
  const m = Math.floor(sec / 60), s = sec % 60;
  if (m < 60) return s && m < 2 ? `${m}m ${s}s` : `${m}m`;
  const h = Math.floor(m / 60);
  if (h < 24) return m % 60 ? `${h}h ${m % 60}m` : `${h}h`;
  return h % 24 && h < 72 ? `${Math.floor(h / 24)}d ${h % 24}h` : `${Math.floor(h / 24)}d`;
}
const clock = sec => `${Math.floor(Math.max(0, sec) / 60)}:${String(Math.floor(Math.max(0, sec) % 60)).padStart(2, "0")}`;
const pct = e => (e.target > 0 ? Math.min(100, Math.floor((e.done / e.target) * 100)) : 0);
const bar = (e, width = 12) => { const n = Math.round((pct(e) / 100) * width); return "▰".repeat(n) + "▱".repeat(width - n); };

function ignored() { return phoenix.storage.get(key("ignored")) ?? []; }
function setIgnored(list) { phoenix.storage.set(key("ignored"), list); }
function stats() { return phoenix.storage.get(key("stats")) ?? { completed: 0, claimed: 0, orbs: 0 }; }
function bump(field, by = 1) { const s = stats(); s[field] = (s[field] ?? 0) + by; phoenix.storage.set(key("stats"), s); }

function say(title, body) {
  if (!S.notifications) return;
  try { ui.notify({ title, body, durationMs: 6000, onPress: () => openBoard("notify") }); }
  catch { ui.toast(body ? `${title}: ${body}` : title); }
}

// --- Cancellation-aware sleep and requests ----------------------------------

class Stopped extends Error {}
/** A failure retrying won't fix. */
class Permanent extends Error {}

function live(e) {
  return !e.cancelled && e.gen === generation && e.uid === uid && isUnlocked();
}

async function nap(ms, e) {
  const end = Date.now() + ms;
  while (true) {
    if (e && !live(e)) throw new Stopped();
    const left = end - Date.now();
    if (left <= 0) break;
    await phoenix.sleep(Math.min(left, 2000));
  }
  if (e && !live(e)) throw new Stopped();
}

async function readJson(res) {
  if (!res) return null;
  try {
    if (typeof res.json === "function") return await Promise.resolve(res.json());
  } catch { /* fall through to text */ }
  try {
    if (typeof res.text === "function") {
      const txt = await Promise.resolve(res.text());
      return txt ? JSON.parse(txt) : null;
    }
  } catch { /* empty or non-json body */ }
  return null;
}

class HttpError extends Error {
  constructor(status, body, where) {
    super(body?.message ? `${body.message} (HTTP ${status})` : `HTTP ${status}${where ? ` from ${where}` : ""}`);
    this.status = status;
    this.body = body;
  }
}

/**
 * A Discord API call with retries. 429s wait out `retry_after`; 5xx and network
 * errors back off; other 4xx fail at once (retrying a 400 only looks worse).
 */
async function api(method, path, body, e, { attempts = 5, onRateLimit, headers } = {}) {
  let delay = 2000;
  for (let i = 1; ; i++) {
    if (e && !live(e)) throw new Stopped();
    const globalWait = globalRateLimitUntil - Date.now();
    if (globalWait > 0) await nap(Math.min(globalWait, 600000), e);
    const init = headers ? { headers } : {};
    let res;
    try {
      res = method === "GET" ? await phoenix.discord.get(path, init)
        : method === "DELETE" ? await phoenix.discord.delete(path, init)
        : await phoenix.discord.post(path, body ?? {}, init);
    } catch (err) {
      if (i >= attempts) throw err;
      log.warn(TAG, `network error on ${path}, retry ${i}/${attempts - 1}`, String(err));
      await nap(delay + rand(0, 1000), e);
      delay = Math.min(delay * 2, 60000);
      continue;
    }
    const json = await readJson(res);
    if (res.ok) return json ?? {};
    if (res.status === 429) {
      const wait = Math.max(1, Number(json?.retry_after) || 5);
      const waitMs = wait * 1000 + rand(250, 1500);
      if (json?.global === true) globalRateLimitUntil = Math.max(globalRateLimitUntil, Date.now() + waitMs);
      onRateLimit?.(wait);
      if (i >= attempts || wait > 600) throw new HttpError(429, json);
      log.warn(TAG, `rate-limited on ${path}, waiting ${fmt(wait)}`);
      await nap(waitMs, e);
      continue;
    }
    if (res.status >= 500 && i < attempts) {
      await nap(delay + rand(0, 1000), e);
      delay = Math.min(delay * 2, 60000);
      continue;
    }
    throw new HttpError(res.status, json);
  }
}
const post = (path, body, e, opts) => api("POST", path, body, e, opts);

// --- Quest endpoints --------------------------------------------------------

const traffic = q => ({
  traffic_metadata_raw: q.traffic_metadata_raw ?? null,
  traffic_metadata_sealed: q.traffic_metadata_sealed ?? null,
});

async function enroll(q, e) {
  const us = await post(`/quests/${q.id}/enroll`, { location: LOCATION, is_targeted: false, metadata_sealed: null, ...traffic(q) }, e, {
    attempts: 1,
    onRateLimit: wait => setBlocked(Date.now() + wait * 1000),
  });
  return us?.enrolled_at ? us : (us?.user_status ?? us);
}

const CAPTCHA_HINT = "Discord asked for a captcha. Claim this one on Discord's own Quests page, where Discord can show it.";

/**
 * Claims a finished quest. Resolves to "ok", "captcha" or "error", and leaves
 * the reason on the quest's card. A captcha is never answered here: that is
 * Discord's own Claim button's job.
 */
async function claim(q, e, { quiet = false } = {}) {
  const platform = q?.config?.rewards_config?.platforms?.[0] ?? 0;
  const card = entries.get(q.id);
  try {
    const body = { platform, location: LOCATION, is_targeted: false, metadata_raw: null, metadata_sealed: null, ...traffic(q) };
    const us = await post(`/quests/${q.id}/claim-reward`, body, e, { attempts: 2 });
    latest.set(q.id, { ...q, user_status: { ...(status(q) ?? {}), ...(us?.claimed_at ? us : {}), claimed_at: us?.claimed_at ?? new Date(Date.now()).toISOString() } });
    if (card) card.claimError = null;
    bump("claimed");
    bump("orbs", orbsOf(q));
    log.info(TAG, `claimed "${nameOf(q)}"`);
    return "ok";
  } catch (err) {
    if (err instanceof Stopped) throw err;
    const captcha = !!(err?.body?.captcha_key || err?.body?.captcha_sitekey);
    const why = captcha ? CAPTCHA_HINT : `Couldn't claim: ${err?.message ?? String(err)}`;
    if (card) card.claimError = why;
    log.warn(TAG, `couldn't claim "${nameOf(q)}":`, captcha ? "captcha required" : err?.message, JSON.stringify(err?.body ?? null).slice(0, 300));
    if (!quiet) say(captcha ? "Claim it on Discord's Quests page" : "Couldn't claim", `${nameOf(q)}${captcha ? ": Discord wants a captcha" : `: ${err?.message ?? ""}`}`);
    return captcha ? "captcha" : "error";
  } finally {
    refreshButtons(true);
  }
}

/**
 * A Claim press on the board. Closes the board first and keeps it closed until
 * the claims settle, so nothing covers a captcha Discord might show; reopens it
 * only if every claim went through.
 */
async function claimFromBoard(quests) {
  try { page?.close(); } catch {}
  page = null;
  if (!quests.length) return;
  ui.toast(quests.length > 1 ? `Claiming ${quests.length} quests…` : `Claiming ${nameOf(quests[0])}…`);
  const results = [];
  for (const [i, q] of quests.entries()) {
    if (i) await phoenix.sleep(rand(1500, 3000));
    results.push(await claim(q, { gen: generation, uid, cancelled: false }, { quiet: true }));
  }
  const ok = results.filter(r => r === "ok").length;
  const captcha = results.filter(r => r === "captcha").length;
  const orbs = quests.filter((q, i) => results[i] === "ok").reduce((s, q) => s + orbsOf(q), 0);
  if (ok === quests.length) {
    ui.toast(orbs ? `Claimed ${num(orbs)} Orbs` : ok > 1 ? `Claimed ${ok} quests` : "Claimed");
    openBoard("claim");
  } else if (captcha) {
    say("Claim on Discord's Quests page", `${captcha === 1 ? "Discord wants a captcha for this one" : `Discord wants a captcha for ${captcha} of them`}${ok ? `. Claimed ${ok}` : ""}. Open Quests in the DM list and press Claim there.`);
  } else {
    say("Couldn't claim", `${quests.length - ok} failed${ok ? `, ${ok} claimed` : ""}. The reason is on each card in the Quests board.`);
  }
}

function setBlocked(at) {
  blockedUntil = Math.max(blockedUntil, at);
  phoenix.storage.set(key("blockedUntil"), blockedUntil);
  log.warn(TAG, `quest accepting locked for ${fmt((blockedUntil - Date.now()) / 1000)}`);
}

// --- Runners ----------------------------------------------------------------

// Video: the reported position never passes the real time since you accepted,
// plus a few seconds, which is what Discord can check.
async function runVideo(q, e) {
  const enrolledAt = Date.parse(status(q)?.enrolled_at ?? "") || Date.now();
  const LOOKAHEAD = 8;
  const maxMs = Math.max(25 * 60 * 1000, (e.target + 300) * 1000);
  const started = Date.now();
  let done = e.done;
  let completed = false;

  while (!completed && done < e.target) {
    if (Date.now() - started > maxMs) throw new Error("video quest timed out");
    const cap = (Date.now() - enrolledAt) / 1000 + LOOKAHEAD;
    const catchup = S.videoPace === "catchup";
    const step = catchup ? Math.min(45, Math.max(7, cap - done)) : 7;
    const next = Math.min(e.target, done + step, cap);
    if (next - done >= 1 || next >= e.target) {
      const rawTs = next + (next < e.target ? Math.random() * 0.5 : 0);
      const timestamp = Number(Math.min(e.target, rawTs).toFixed(6));
      const us = await post(`/quests/${q.id}/video-progress`, { timestamp }, e);
      const serverVal = Math.max(progressOf(us, e.task), progressOf(us, "WATCH_VIDEO"), progressOf(us, "WATCH_VIDEO_ON_MOBILE"));
      done = Math.max(next, Math.min(e.target, serverVal));
      e.done = done;
      completed = !!us?.completed_at;
      if (completed) break;
    }
    const fast = catchup && cap - done > 7;
    e.eta = fast ? (e.target - done) / 10 : (e.target - done) * 1.05;
    refreshButtons();
    await nap(fast ? rand(2500, 4500) : rand(6000, 8500), e);
  }
  if (!completed) await post(`/quests/${q.id}/video-progress`, { timestamp: e.target }, e);
  e.done = e.target;
}

function pickExecutablePath(executables, appName) {
  const cleanName = String(appName || "Game").replace(/[^\w\s-]/g, "").trim() || "Game";
  const loose = v => String(v || "").replace(/[^a-z0-9]/gi, "").toLowerCase();
  const win32 = (Array.isArray(executables) ? executables : [])
    .filter(x => x?.os === "win32" && typeof x.name === "string" && x.name.length > 0)
    .map(x => x.name.replace(">", "").replace(/\\/g, "/"));
  if (!win32.length) return null;
  const rank = n => [
    /(^|[-_./ ])test([-_. ]|\.exe$)/i.test(n) ? "1" : "0",
    /launcher/i.test(n) ? "1" : "0",
    n.includes("/") ? "1" : "0",
    n,
  ].join("");
  const chosen = win32.slice().sort((a, b) => (rank(a) < rank(b) ? -1 : rank(a) > rank(b) ? 1 : 0))[0];
  const parts = chosen.split("/").filter(Boolean);
  const dirs = parts.slice(0, -1);
  const alreadyRooted = dirs.length > 0 && loose(dirs[0]) === loose(cleanName);
  const rel = (alreadyRooted ? parts : [cleanName, ...parts]).join("\\");
  return `C:\\Program Files\\${rel}`;
}

function fallbackExecutablePath(appName) {
  const cleanName = String(appName || "").replace(/[^\w\s-]/g, "").trim();
  if (!cleanName) return null;
  const exe = cleanName.toLowerCase().replace(/\s+/g, "_") + ".exe";
  return `C:\\Program Files\\${cleanName}\\${exe}`;
}

async function resolveExecutablePath(appId, fallbackName, e) {
  if (!appId) return null;
  if (appExeCache.has(appId)) return appExeCache.get(appId);
  try {
    const apps = await api("GET", `/applications/public?application_ids=${encodeURIComponent(appId)}`, null, e, { attempts: 1 });
    const app = Array.isArray(apps) ? apps[0] : null;
    const exePath = pickExecutablePath(app?.executables, app?.name ?? fallbackName) || fallbackExecutablePath(app?.name ?? fallbackName);
    appExeCache.set(appId, exePath);
    return exePath;
  } catch (err) {
    if (err instanceof Stopped) throw err;
    const fallback = fallbackExecutablePath(fallbackName);
    appExeCache.set(appId, fallback);
    return fallback;
  }
}

function heartbeatHeaders() {
  if (!forceDesktopUA && !useDesktopSuperProps) return undefined;
  return {
    ...(forceDesktopUA ? { "User-Agent": DESKTOP_UA, "X-Discord-Locale": "en-US" } : {}),
    ...(useDesktopSuperProps ? { "X-Super-Properties": DESKTOP_SUPER_PROPS } : {}),
  };
}

async function sendHeartbeat(questId, payload, e) {
  try {
    return await post(`/quests/${questId}/heartbeat`, payload, e, { headers: heartbeatHeaders() });
  } catch (err) {
    if (err instanceof Stopped) throw err;
    if (err?.status === 401) {
      if (!forceDesktopUA || !useDesktopSuperProps) {
        forceDesktopUA = true;
        useDesktopSuperProps = true;
        log.info(TAG, "retrying quest heartbeat with desktop Electron headers after HTTP 401");
      } else {
        // Fallback once without overriding X-Super-Properties in case session properties work better
        useDesktopSuperProps = false;
        log.info(TAG, "retrying quest heartbeat with desktop User-Agent after HTTP 401");
      }
      try {
        return await post(`/quests/${questId}/heartbeat`, payload, e, { headers: heartbeatHeaders() });
      } catch (err2) {
        if (err2 instanceof Stopped) throw err2;
        if (err2?.status === 401) {
          throw new Permanent("Discord rejected game heartbeat (HTTP 401): desktop headers rejected on this build");
        }
        throw err2;
      }
    }
    throw err;
  }
}

// Games and PLAY_ACTIVITY: Discord adds up the time between heartbeats, so keep
// a steady ~20s rhythm, then send a terminal heartbeat.
async function runHeartbeat(q, e, extra) {
  let us = status(q);
  let beats = 0;
  let stalledBeats = 0;
  const maxMs = Math.max(25 * 60 * 1000, (e.target - e.done + 300) * 1000);
  const started = Date.now();

  while (!us?.completed_at) {
    if (Date.now() - started > maxMs) throw new Error("quest heartbeat timed out");
    const r = await sendHeartbeat(q.id, { ...extra, terminal: false }, e);
    us = r?.user_status ?? r ?? us;
    beats++;
    const nextDone = Math.max(e.done, progressOf(us, e.task));
    if (nextDone > e.done) {
      stalledBeats = 0;
      e.done = nextDone;
    } else if (beats >= 2 && !us?.completed_at) {
      stalledBeats++;
      if (stalledBeats >= 6) {
        throw new Permanent(
          e.kind === "play"
            ? "Discord credited no progress (this game quest may require the official desktop client)"
            : "Discord credited no progress for this activity"
        );
      }
    }
    e.eta = Math.max(0, e.target - e.done);
    refreshButtons();
    if (us?.completed_at || e.done >= e.target) break;
    await nap(rand(18000, 24000), e);
  }
  await sendHeartbeat(q.id, { ...extra, terminal: true }, e);
  e.done = e.target;
}

// Console quests (PLAY_ON_XBOX / PLAY_ON_PLAYSTATION): Discord starts tracking
// on the user's linked console via /console/start instead of /heartbeat.
async function runConsole(q, e) {
  const res = await post(`/quests/${q.id}/console/start`, {}, e, { attempts: 2 });
  if (res?.started === false) {
    const hint = res?.error_hints?.[0] ?? res?.error_hints_v2?.[0]?.message;
    throw new Permanent(hint || `linked ${e.task === "PLAY_ON_XBOX" ? "Xbox" : "PlayStation"} account is not playing this game`);
  }
  let us = res?.quest_user_status ?? status(q);
  let polls = 0;
  let stalled = 0;
  const maxMs = Math.max(25 * 60 * 1000, (e.target - e.done + 300) * 1000);
  const started = Date.now();
  try {
    while (!us?.completed_at && e.done < e.target) {
      if (Date.now() - started > maxMs) throw new Error("console quest timed out");
      await nap(rand(18000, 24000), e);
      const data = await api("GET", "/quests/@me", null, e, { attempts: 3 });
      const fresh = Array.isArray(data?.quests) ? data.quests.find(x => x?.id === q.id) : null;
      if (fresh) {
        latest.set(q.id, fresh);
        us = status(fresh) ?? us;
      }
      polls++;
      const nextDone = Math.max(e.done, progressOf(us, e.task));
      if (nextDone > e.done) {
        stalled = 0;
        e.done = nextDone;
      } else if (polls >= 2 && !us?.completed_at) {
        stalled++;
        if (stalled >= 6) throw new Permanent("Console account credited no progress (ensure game is running on linked console)");
      }
      e.eta = Math.max(0, e.target - e.done);
      refreshButtons();
    }
  } finally {
    if (!us?.completed_at && e.cancelled) {
      api("POST", `/quests/${q.id}/console/stop`, {}, null, { attempts: 1 }).catch(() => {});
    }
  }
  e.done = e.target;
}

// PLAY_ACTIVITY heartbeats are anchored to a channel you're really in: one of
// your DMs, or a guild voice channel if you have no DMs.
async function activityStreamKey(e) {
  const channels = await api("GET", "/users/@me/channels", null, e, { attempts: 3 });
  const dm = Array.isArray(channels) ? channels.find(c => c?.id && (c.type === 1 || c.type === 3)) : null;
  if (dm) return `call:${dm.id}:1`;

  try {
    const guilds = await api("GET", "/users/@me/guilds", null, e, { attempts: 2 });
    if (Array.isArray(guilds)) {
      for (const g of guilds.slice(0, 10)) {
        if (!g?.id) continue;
        const gChans = await api("GET", `/guilds/${g.id}/channels`, null, e, { attempts: 2 });
        const vc = Array.isArray(gChans) ? gChans.find(c => c?.id && (c.type === 2 || c.type === 13)) : null;
        if (vc) return `guild:${g.id}:${vc.id}:${uid ?? "1"}`;
      }
    }
  } catch { /* fall through */ }
  throw new Permanent("needs at least one DM or voice channel to anchor the activity");
}

const SNOWFLAKE = /^[1-9]\d{4,19}$/;

/** POST to the activity's own server. Only <numeric id>.discordsays.com/.proxy/acf/*. */
async function discordSays(appId, path, body, headers) {
  if (!SNOWFLAKE.test(appId) || !/^\/\.proxy\/acf\/[a-z/]+$/.test(path)) throw new Permanent("refusing an unexpected activity URL");
  const url = `https://${appId}.discordsays.com${path}`;
  const res = await phoenix.fetch(url, { method: "POST", headers: { "Content-Type": "application/json", ...headers }, body: JSON.stringify(body) });
  const json = await readJson(res);
  if (res.status >= 300) throw new HttpError(res.status, json, "the activity");
  return json ?? {};
}

async function listGrants() {
  const grants = await api("GET", "/oauth2/tokens", null, null, { attempts: 3 });
  if (!Array.isArray(grants)) throw new Error("couldn't read your authorized apps");
  return grants;
}

// ACHIEVEMENT_IN_ACTIVITY: Discord lets the activity's own server report the
// progress, so authorize as the activity would, report the target there, then
// remove the authorization again unless you'd already authorized that app.
async function runAchievement(q, e) {
  const appId = appIdFor(q, e.task);
  if (!appId || !SNOWFLAKE.test(appId)) throw new Permanent("quest has no activity app id");

  // Snapshot first: without it we couldn't tell our grant from yours, so don't start.
  const owner = uid;
  const before = new Set((await listGrants()).filter(g => String(g?.application?.id) === appId).map(g => g.id));
  if (!live(e) || uid !== owner) throw new Stopped();

  try {
    const scope = encodeURIComponent("identify applications.commands applications.entitlements");
    const auth = await post(
      `/oauth2/authorize?client_id=${appId}&response_type=code&scope=${scope}&state=`,
      {
        permissions: "0",
        authorize: true,
        integration_type: 1,
        location_context: { guild_id: "10000", channel_id: "10000", channel_type: 10000 },
      },
      e,
      { attempts: 2 }
    );
    const code = /[?&]code=([^&#]+)/.exec(String(auth?.location ?? ""))?.[1];
    if (!code) throw new Error("Discord didn't hand out an authorization code");
    e.done = Math.max(e.done, e.target * 0.25);
    refreshButtons();

    let ticket = null;
    try {
      const t = await post(`/applications/${appId}/proxy-tickets`, {}, e, { attempts: 2 });
      ticket = typeof t?.ticket === "string" ? t.ticket : null;
    } catch (err) {
      if (err instanceof Stopped) throw err;
      if (err?.status === 403 && err?.body?.code === 50165) throw new Permanent("the activity is age-gated or delisted");
      log.warn(TAG, `no proxy ticket for ${appId}, trying without`, err?.message);
    }

    const referer = ticket
      ? `https://${appId}.discordsays.com/?instance_id=example-cl-instance&platform=${MOBILE ? "mobile" : "desktop"}&discord_proxy_ticket=${encodeURIComponent(ticket)}`
      : null;
    const headers = token => ({ "X-Auth-Token": token, "X-Discord-Quest-ID": q.id, ...(referer ? { Referer: referer } : {}) });

    if (!live(e)) throw new Stopped();
    const session = await discordSays(appId, "/.proxy/acf/authorize", { code: decodeURIComponent(code) }, headers(""));
    if (typeof session?.token !== "string") throw new Error("the activity didn't accept the authorization");
    e.done = Math.max(e.done, e.target * 0.6);
    refreshButtons();

    if (!live(e)) throw new Stopped();
    const result = await discordSays(appId, "/.proxy/acf/quest/progress", { progress: e.target, quest_id: q.id }, headers(session.token));
    if (result?.status !== "ok") throw new Error(`the activity said ${JSON.stringify(result).slice(0, 80)}`);
    e.done = e.target;
  } finally {
    // Still runs after Stop, but never once another account is in front.
    if (uid === owner) {
      try {
        const grants = await listGrants();
        if (uid === owner) {
          const ours = grants.filter(g => String(g?.application?.id) === appId && !before.has(g.id));
          for (const g of ours) {
            if (uid !== owner) break;
            await api("DELETE", `/oauth2/tokens/${g.id}`, null, null, { attempts: 3 });
            log.info(TAG, `removed the temporary authorization for app ${appId}`);
          }
        }
      } catch (err) {
        log.error(TAG, `couldn't remove the authorization for app ${appId}; remove it in Settings → Authorized Apps`, err?.message);
        say("Remove an authorized app", `Couldn't clean up after ${nameOf(q)}. Check Settings → Authorized Apps.`);
      }
    }
  }
}

async function run(e) {
  let q = latest.get(e.id);
  busy = true;
  e.state = "running";
  e.error = null;
  e.startedAt = Date.now();
  e.eta = estimate(e);
  refreshButtons(true);
  try {
    if (isSuspended()) {
      e.state = "waiting";
      e.error = suspendedUntil > Date.now()
        ? `quest access suspended for ${fmt((suspendedUntil - Date.now()) / 1000)}`
        : "quest access is suspended on this account";
      return;
    }
    if (!status(q)?.enrolled_at) {
      if (Date.now() < blockedUntil) {
        e.state = "waiting";
        e.error = `accepting quests is locked for ${fmt((blockedUntil - Date.now()) / 1000)}`;
        return;
      }
      log.info(TAG, `accepting "${e.name}"`);
      const us = await enroll(q, e);
      if (!us?.enrolled_at) throw new Error("accepting didn't stick");
      q = { ...q, user_status: us };
      latest.set(q.id, q);
    }

    log.info(TAG, `starting "${e.name}" via ${e.task}, ${e.done}/${e.target}`);
    const appId = appIdFor(q, e.task);
    if (e.kind === "video") await runVideo(q, e);
    else if (e.task === "PLAY_ON_XBOX" || e.task === "PLAY_ON_PLAYSTATION") await runConsole(q, e);
    else if (e.kind === "play") {
      const exePath = await resolveExecutablePath(appId, e.name, e);
      await runHeartbeat(q, e, { ...(appId ? { application_id: appId } : {}), ...(exePath ? { executable_path: exePath } : {}) });
    }
    else if (e.task === "ACHIEVEMENT_IN_ACTIVITY") await runAchievement(q, e);
    else await runHeartbeat(q, e, { stream_key: await activityStreamKey(e), ...(appId ? { application_id: appId } : {}) });

    e.state = "done";
    e.finishedAt = Date.now();
    latest.set(q.id, { ...q, user_status: { ...(status(q) ?? {}), completed_at: new Date(Date.now()).toISOString() } });
    bump("completed");
    log.info(TAG, `finished "${e.name}"`);
    const reward = rewardLine(q);
    say("Quest completed", reward ? `${e.name} → ${reward}` : e.name);
    if (S.claim) await claim(latest.get(q.id), e);
  } catch (err) {
    if (err instanceof Stopped) {
      if (e.state === "running") e.state = "stopped";
    } else {
      e.failedTasks ??= new Set();
      e.failedTasks.add(e.task);
      const isHard = err instanceof Permanent || (err?.status >= 400 && err?.status < 500 && err?.status !== 429);
      const alt = isHard ? pickTask(q, e.failedTasks) : null;
      if (alt && alt.kind !== "unsupported" && alt.kind !== "stream" && enabled(alt.kind)) {
        log.warn(TAG, `"${e.name}" failed on ${e.task} (${err?.message}), switching to ${alt.name}`);
        e.task = alt.name;
        e.kind = alt.kind;
        e.target = alt.target;
        e.done = progressOf(status(q), alt.name);
        e.state = "queued";
        e.error = null;
        e.permanent = false;
        queue.unshift(e.id);
      } else {
        e.state = "failed";
        e.permanent = err instanceof Permanent;
        e.failedAt = Date.now();
        e.error = err?.message ?? String(err);
        log.error(TAG, `"${e.name}" failed:`, e.error);
        say("Quest failed", `${e.name}: ${e.error}`);
      }
    }
  } finally {
    busy = false;
    refreshButtons(true);
    pump();
  }
}

// --- Queue ------------------------------------------------------------------

function completionRatio(e) {
  return e?.target > 0 ? Math.min(1, Math.max(0, (e.done || 0) / e.target)) : 0;
}

function compareQueuePriority(aId, bId) {
  const a = entries.get(aId), b = entries.get(bId);
  const aPartial = (a?.done ?? 0) > 0 ? 1 : 0;
  const bPartial = (b?.done ?? 0) > 0 ? 1 : 0;
  if (aPartial !== bPartial) return bPartial - aPartial;
  if (aPartial && bPartial) {
    const pctDiff = completionRatio(b) - completionRatio(a);
    if (Math.abs(pctDiff) > 1e-6) return pctDiff;
    const etaDiff = (a ? estimate(a) : Infinity) - (b ? estimate(b) : Infinity);
    if (Math.abs(etaDiff) > 1) return etaDiff;
  }
  return expiry(latest.get(aId)) - expiry(latest.get(bId));
}

function pump() {
  if (!isUnlocked() || busy || isSuspended()) return;
  queue = queue.filter(id => entries.get(id)?.state === "queued");
  queue.sort(compareQueuePriority);
  const id = queue.shift();
  if (id) run(entries.get(id));
}

function rewardAllowed(q) {
  const allow = S.rewards;
  if (!allow?.length) return true;
  const types = rewardList(q).map(r => String(r?.type));
  return types.length === 0 || types.some(t => allow.includes(t));
}

/**
 * Why a quest won't run, as `{ code, text }`, or null. `manual` is a Start
 * press: it may accept the quest and ignores the reward filter.
 */
function skipReason(q, picked, manual) {
  const us = status(q);
  const r = (code, text) => ({ code, text });
  if (us?.claimed_at) return r("claimed", "claimed");
  if (us?.completed_at) return r("completed", "ready to claim");
  if (expiry(q) < Date.now()) return r("expired", "expired");
  if (ignored().includes(q.id)) return r("ignored", "skipped by you");
  if (picked?.name === "ACHIEVEMENT_IN_GAME") return r("unsupported", "achievement in retail game: link the game and earn it in-game");
  if (!picked || picked.kind === "unsupported") return r("unsupported", `not supported (${picked?.name ?? "no task"})`);
  if (picked.kind === "stream") return r("stream", "stream quest: Go Live with someone watching");
  if (!enabled(picked.kind)) return r("typeOff", `turn on ${TYPE_SETTING[picked.kind]} in Quest types`);
  if (!manual && !rewardAllowed(q)) return r("filtered", "reward type filtered out in settings");
  if (!us?.enrolled_at && !S.autoEnroll && !manual) return r("notAccepted", "not accepted yet");
  return null;
}

const RETRY_FAILED_AFTER = 10 * 60 * 1000;

/** Takes quests from Discord and queues what should run. */
function ingest(quests, { manual = false } = {}) {
  if (!Array.isArray(quests)) return;
  for (const q of quests) {
    if (!q?.id) continue;
    latest.set(q.id, q);
    const prev = entries.get(q.id);
    if (isActive(prev)) continue;

    // We finished it but Discord still doesn't count it: say so instead of looping.
    if (prev?.state === "done" && !status(q)?.completed_at && !manual) {
      if (Date.now() - (prev.finishedAt ?? 0) > 60000) {
        prev.state = "failed"; prev.permanent = true; prev.failedAt = Date.now(); prev.error = "Discord didn't count it";
      }
      continue;
    }
    if (prev?.state === "failed" && !manual && (prev.permanent || Date.now() - (prev.failedAt ?? 0) < RETRY_FAILED_AFTER)) {
      prev.done = Math.max(prev.done, progressOf(status(q), prev.task));
      continue;
    }

    const failedTasks = manual ? new Set() : (prev?.failedTasks ?? new Set());
    const picked = pickTask(q, failedTasks);
    const reason = skipReason(q, picked, manual);
    const finished = reason?.code === "completed" || reason?.code === "claimed";
    const e = {
      id: q.id,
      name: nameOf(q),
      kind: picked?.kind ?? "unsupported",
      task: picked?.name ?? "?",
      target: picked?.target ?? 0,
      done: finished ? picked?.target ?? 0 : progressOf(status(q), picked?.name),
      eta: null,
      gen: generation,
      uid,
      cancelled: false,
      state: finished ? "completed" : reason ? "skipped" : "queued",
      reason: reason?.code ?? null,
      error: finished ? null : reason?.text ?? null,
      failedTasks,
      claimTried: prev?.claimTried ?? false,
      claimError: status(q)?.claimed_at ? null : prev?.claimError ?? null,
    };
    entries.set(q.id, e);

    if (reason?.code === "completed" && isUnlocked() && S.claim && !e.claimTried) {
      e.claimTried = true;
      claim(q, e).catch(() => {});
      continue;
    }
    if (!reason && isUnlocked() && (S.autoComplete || manual)) queue.push(q.id);
    else if (!reason) { e.state = "skipped"; e.reason = "start"; e.error = isUnlocked() ? "ready to start" : "locked"; }
  }
  pump();
  refreshButtons(true);
}

function reingest() { if (latest.size) ingest([...latest.values()]); }

async function scan(source, manual = false) {
  if (!isUnlocked()) return false;
  try {
    const res = await phoenix.discord.get("/quests/@me", {});
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await readJson(res);
    readBlock(data);
    ingest(data?.quests, { manual });
    log.info(TAG, `scan (${source}): ${data?.quests?.length ?? 0} quests`);
    return true;
  } catch (err) {
    log.warn(TAG, `scan (${source}) failed:`, err?.message ?? String(err));
    return false;
  }
}

function readBlock(data) {
  const until = Date.parse(data?.quest_enrollment_blocked_until ?? "");
  if (until && until > Date.now()) setBlocked(until);
  const susp = Date.parse(data?.quest_access_suspended_until ?? "");
  if (susp && susp > Date.now()) {
    suspendedUntil = Math.max(suspendedUntil, susp);
    suspendedFlag = true;
    stopAll("quest access suspended");
  } else if (data?.quest_access_suspended === true) {
    suspendedFlag = true;
    stopAll("quest access suspended");
  } else {
    suspendedUntil = 0;
    suspendedFlag = false;
  }
}

/** Marks it stopped right away (so the board shows it); its loop exits at the next check. */
function stop(e, why) {
  if (!isActive(e)) return;
  e.cancelled = true;
  e.state = "stopped";
  if (why) e.error = why;
}

function stopAll(why) {
  for (const e of entries.values()) stop(e);
  queue = [];
  log.info(TAG, `stopped everything (${why})`);
  refreshButtons(true);
}

/** A Start press: run this quest now even with auto-complete off. */
function start(id) {
  if (!isUnlocked()) { ui.toast("Turn on “I understand the risk” first"); return; }
  const q = latest.get(id);
  if (!q) return;
  if (ignored().includes(id)) setIgnored(ignored().filter(x => x !== id));
  ingest([q], { manual: true });
  const e = entries.get(id);
  if (e?.state === "skipped") ui.toast(`${e.name}: ${e.error}`);
}

function resumableUncompleted({ includeUnaccepted = false } = {}) {
  const { todo, needs } = byColumn();
  const list = [
    ...todo.filter(e => !isActive(e)),
    ...(includeUnaccepted ? needs.filter(e => e.reason === "notAccepted") : []),
  ];
  list.sort((a, b) => compareQueuePriority(a.id, b.id));
  return list;
}

function completeAll({ includeUnaccepted = false } = {}) {
  if (!isUnlocked()) { ui.toast("Turn on “I understand the risk” first"); return 0; }
  const targets = resumableUncompleted({ includeUnaccepted });
  if (!targets.length) return 0;
  for (const e of targets) {
    const q = latest.get(e.id);
    if (!q) continue;
    if (ignored().includes(e.id)) setIgnored(ignored().filter(x => x !== e.id));
    ingest([q], { manual: true });
  }
  return targets.length;
}

async function runUncompletedNow() {
  if (!isUnlocked()) {
    unlockPlugin();
    settingsNote = "Unlocked — scanning for uncompleted quests…";
    ui.toast("Unlocked — checking for uncompleted quests…");
    syncSettingsBoard(true);
  }
  await ensureAccountId();
  await scan("settings", true);
  // Explicit manual press: enable any disabled quest categories (Games / Activities) that have waiting quests
  const disabledKinds = [...new Set(byColumn().needs.filter(e => e.reason === "typeOff" && TYPE_SETTING[e.kind]).map(e => e.kind))];
  for (const kind of disabledKinds) enableType(kind);

  const { todo, needs } = byColumn();
  const unacceptedCount = needs.filter(e => e.reason === "notAccepted").length;
  const queued = completeAll({ includeUnaccepted: false });
  if (queued > 0 || todo.some(isActive)) {
    const alsoAccepted = unacceptedCount > 0 ? completeAll({ includeUnaccepted: true }) : 0;
    const top = current() ?? byColumn().todo[0];
    settingsNote = top
      ? `Prioritizing ${top.name} (${pct(top)}%)${alsoAccepted ? ` (+${alsoAccepted} accepted)` : ""}`
      : `Queued ${queued + alsoAccepted} uncompleted quest${queued + alsoAccepted === 1 ? "" : "s"}`;
    ui.toast(settingsNote);
  } else if (unacceptedCount > 0) {
    const accepted = completeAll({ includeUnaccepted: true });
    settingsNote = accepted ? `Accepted & queued ${accepted} quest${accepted === 1 ? "" : "s"}` : "No eligible quests to run";
    ui.toast(settingsNote);
  } else {
    settingsNote = "No uncompleted quests ready to run right now";
    ui.toast(settingsNote);
  }
  syncSettingsBoard(true);
}

async function claimReadyNow() {
  const ready = readyToClaim();
  if (!ready.length) {
    settingsNote = "No finished quests ready to claim right now";
    ui.toast(settingsNote);
    syncSettingsBoard(true);
    return;
  }
  const results = [];
  for (const [i, q] of ready.entries()) {
    if (i) await phoenix.sleep(rand(1500, 3000));
    results.push(await claim(q, { gen: generation, uid, cancelled: false }, { quiet: true }));
  }
  const ok = results.filter(r => r === "ok").length;
  const captcha = results.filter(r => r === "captcha").length;
  settingsNote = ok === ready.length
    ? `Claimed ${ok} finished quest${ok === 1 ? "" : "s"}`
    : captcha
      ? `Discord wants a captcha for ${captcha} quest${captcha === 1 ? "" : "s"} — claim in Discord's Quests tab`
      : `Claimed ${ok}/${ready.length} quests`;
  ui.toast(settingsNote);
  syncSettingsBoard(true);
}

function skip(id) {
  const list = ignored();
  if (!list.includes(id)) setIgnored([...list, id]);
  const e = entries.get(id);
  if (e) { stop(e); e.state = "skipped"; e.reason = "ignored"; e.error = "skipped by you"; }
  refreshButtons(true);
}

function unskip(id) {
  setIgnored(ignored().filter(x => x !== id));
  if (latest.has(id)) ingest([latest.get(id)]);
}

function readyToClaim() { return byColumn().claim.map(e => latest.get(e.id)).filter(Boolean); }

// --- Estimates and grouping -------------------------------------------------

/** Seconds a quest still needs, from where it is now. */
function estimate(e) {
  if (e.state === "running" && e.eta != null) return e.eta;
  const remaining = Math.max(0, e.target - e.done);
  if (e.task === "ACHIEVEMENT_IN_ACTIVITY") return 15;
  if (e.kind !== "video") return remaining + 20;
  const enrolledAt = Date.parse(status(latest.get(e.id))?.enrolled_at ?? "");
  if (S.videoPace === "catchup" && enrolledAt) {
    const ahead = Math.max(0, Math.min(remaining, (Date.now() - enrolledAt) / 1000 + 8 - e.done));
    return ahead / 10 + (remaining - ahead) * 1.05;
  }
  return remaining * 1.05;
}

/** Entries sorted into the board's three columns (plus what isn't shown). */
function byColumn() {
  const claim = [], todo = [], needs = [];
  for (const e of entries.values()) {
    const q = latest.get(e.id);
    if (e.reason === "expired" || status(q)?.claimed_at) continue;
    if (e.state === "completed" || e.state === "done" || (status(q)?.completed_at && !isActive(e))) claim.push(e);
    else if (e.state === "failed" ? !e.permanent : !(e.state === "skipped" && !["start", "notAccepted"].includes(e.reason))) todo.push(e);
    else needs.push(e);
  }
  const rank = { running: 0, queued: 1, waiting: 2, stopped: 3, skipped: 4, failed: 5 };
  todo.sort((a, b) => (rank[a.state] ?? 9) - (rank[b.state] ?? 9) || compareQueuePriority(a.id, b.id));
  claim.sort((a, b) => orbsOf(latest.get(b.id)) - orbsOf(latest.get(a.id)));
  return { claim, todo, needs };
}

/** Seconds until everything running or queued is done. */
function etaAll(list) {
  return list.filter(isActive).reduce((sum, e) => sum + estimate(e) + 5, 0);
}

// --- Chat header button + now-playing panel -----------------------------------

let headerHandle = null;
let panelHandle = null;
let lastPaint = 0;

function current() { return [...entries.values()].find(e => e.state === "running"); }

function mountButton() {
  try { headerHandle?.(); } catch {}
  headerHandle = null;
  if (!S.headerButton) return;
  try {
    headerHandle = ui.addHeaderButton({ icon: ICON, label: "Quests", onPress: () => openBoard("header") });
  } catch (err) { log.warn(TAG, "no header button on this build", String(err)); }
  refreshButtons(true);
}

/** Repaints the button's tooltip and tint and the now-playing panel, at most every 2s unless forced. */
function refreshButtons(force = false) {
  const now = Date.now();
  if (!force && now - lastPaint < 2000) return;
  lastPaint = now;
  const r = current();
  const toClaim = byColumn().claim.length;
  // The label is a tooltip on desktop and unseen on phones, so it can say a little more.
  const label = r ? `Quests · ${pct(r)}%` : toClaim ? `Quests · ${toClaim} to claim` : "Quests";
  try { headerHandle?.update({ label, tint: r ? TINT_RUNNING : toClaim ? TINT_CLAIM : null }); } catch { /* gone */ }
  paintNowPlaying();
  if (page && typeof page.update === "function") {
    try { page.update({ title: "Quests", sections: boardSections() }); } catch { /* gone */ }
  }
  const shouldRefreshSettings = (MOBILE || viewTreeUnavailable) && (force || now - lastSettingsRefresh >= 4000);
  syncSettingsBoard(shouldRefreshSettings);
}

function paintNowPlaying(force = false) {
  if (!ui.addUserPanel) return;
  const r = S.nowPlaying ? current() : null;
  if (!r) { try { panelHandle?.update(null); } catch {} if (force && panelHandle && !S.nowPlaying) { try { panelHandle(); } catch {} panelHandle = null; } return; }
  const q = latest.get(r.id);
  const queued = [...entries.values()].filter(e => e.state === "queued").length;
  const timed = r.task !== "ACHIEVEMENT_IN_ACTIVITY";
  const panel = {
    title: r.name,
    subtitle: [rewardLine(q), KIND_LABEL[r.kind], queued ? `+${queued} queued` : ""].filter(Boolean).join("  ·  "),
    progress: {
      value: pct(r) / 100,
      start: timed ? clock(r.done) : `${pct(r)}%`,
      end: r.eta != null ? `-${clock(r.eta)}` : timed ? clock(r.target) : "",
    },
    buttons: [
      { label: "Board", onPress: () => openBoard("panel") },
      { label: "Stop", onPress: () => { stop(r, "stopped"); refreshButtons(true); } },
    ],
  };
  try {
    if (panelHandle) panelHandle.update(panel);
    else panelHandle = ui.addUserPanel(panel);
  } catch (err) { log.warn(TAG, "no now-playing panel on this build", String(err)); }
}

// --- Quests board -----------------------------------------------------------

function deadline(q) {
  const left = (expiry(q) - Date.now()) / 1000;
  if (!Number.isFinite(left)) return "";
  return left < 86400 ? `⏰ ends in ${fmt(left)}` : `ends in ${fmt(left)}`;
}

function cardText(e, position) {
  const q = latest.get(e.id);
  const top = [rewardLine(q), KIND_LABEL[e.kind], deadline(q)].filter(Boolean).join("  ·  ");
  let line;
  switch (e.state) {
    case "running": line = `${bar(e)}  ${pct(e)}%${e.eta != null ? `  ·  ${fmt(e.eta)} left` : ""}`; break;
    case "queued": line = `${position === 1 ? "Up next" : `#${position} in line`}  ·  ~${fmt(estimate(e))}`; break;
    case "waiting": line = `Waiting: ${e.error}`; break;
    case "stopped": line = `Stopped at ${pct(e)}%  ·  ~${fmt(estimate(e))} to go`; break;
    case "failed": line = `Failed: ${e.error}`; break;
    default: line = e.reason === "notAccepted" ? `Not accepted yet  ·  ~${fmt(estimate(e))}` : `Ready to start  ·  ~${fmt(estimate(e))}`;
  }
  return `${top}\n${line}`;
}

const CARD_ICON = { running: "▶️", queued: "⏳", waiting: "⏸️", stopped: "⏹️", failed: "⚠️", skipped: "▫️" };

let page = null;
const act = fn => () => { const r = fn(); if (r?.then) r.then(redraw); else redraw(); };

function enableType(kind) {
  const cur = Array.isArray(S.types) ? S.types : [];
  if (!cur.includes(kind)) {
    try { S.types = [...cur, kind]; } catch {}
  }
  const extra = extraTypes();
  if (!extra.includes(kind)) {
    try { phoenix.storage.set(key("extraTypes"), [...extra, kind]); } catch {}
  }
  reingest();
}

function boardSections() {
  const { claim: toClaim, todo, needs } = byColumn();
  const st = stats();
  const claimOrbs = toClaim.reduce((s, e) => s + orbsOf(latest.get(e.id)), 0);
  const todoOrbs = todo.reduce((s, e) => s + orbsOf(latest.get(e.id)), 0);
  const eta = etaAll(todo);
  const out = [];

  // Header: what's in it for you, and when it's done.
  const lines = [];
  const counts = [`🎁 ${toClaim.length} to claim`, `⚡ ${todo.length} in the queue`, `✋ ${needs.length} need${needs.length === 1 ? "s" : ""} you`];
  lines.push(counts.join("   ·   "));
  if (!isUnlocked()) lines.push("🔒 Locked: turn on “I understand the risk” in the plugin's settings");
  else if (isSuspended()) lines.push(suspendedUntil > Date.now() ? `⛔ Quest access suspended for ${fmt((suspendedUntil - Date.now()) / 1000)}` : "⛔ Quest access is suspended on this account");
  else if (!S.autoComplete) lines.push("✋ Manual mode: press Start on a quest");
  else if (eta) lines.push(`⏱️ Everything queued is done in about ${fmt(eta)}`);
  if (Date.now() < blockedUntil) lines.push(`⏳ Discord locked accepting quests for ${fmt((blockedUntil - Date.now()) / 1000)}`);
  if (st.orbs) lines.push(`🏆 ${num(st.orbs)} Orbs claimed with this plugin so far`);
  const grabs = claimOrbs + todoOrbs;
  const resumable = todo.filter(e => !isActive(e));
  out.push({ type: "text", title: grabs ? `🔮 ${num(grabs)} Orbs up for grabs` : "Your quests", text: lines.join("\n") });
  out.push({
    type: "buttons",
    buttons: [
      ...(toClaim.length > 1 ? [{ label: `Claim all (${toClaim.length})`, onPress: () => claimFromBoard(readyToClaim()) }] : []),
      { label: "Refresh", onPress: act(() => scan("board")) },
      ...(isUnlocked() && resumable.length ? [{ label: `Complete uncompleted (${resumable.length})`, onPress: act(() => completeAll()) }] : []),
      ...(todo.some(isActive) ? [{ label: "Stop all", danger: true, onPress: act(() => stopAll("board")) }] : []),
    ],
  });

  if (!entries.size) {
    out.push({ type: "text", title: "Nothing here yet", text: isUnlocked() ? "Open Discord's Quests page, or press Refresh." : "Turn on “I understand the risk”, then press Refresh." });
    return out;
  }

  // 1. Ready to claim
  if (toClaim.length) {
    out.push({ type: "text", title: `🎁  READY TO CLAIM  ·  ${toClaim.length}`, text: claimOrbs ? `${num(claimOrbs)} Orbs waiting for you` : "Rewards waiting for you" });
    for (const e of toClaim) {
      const q = latest.get(e.id);
      out.push({ type: "text", title: `✅ ${e.name}`, text: [rewardLine(q) || "Reward", e.claimError ? `⚠️ ${e.claimError}` : ""].filter(Boolean).join("\n") });
      out.push({ type: "buttons", buttons: [{ label: e.claimError ? "Try again" : "Claim", onPress: () => claimFromBoard([q]) }] });
    }
  }

  // 2. Queue
  out.push({
    type: "text",
    title: `⚡  QUEUE  ·  ${todo.length}`,
    text: todo.length ? (todoOrbs ? `${num(todoOrbs)} Orbs on the way` : "Rewards on the way") : "Nothing to do right now",
  });
  let position = 0;
  for (const e of todo) {
    if (e.state === "queued") position++;
    out.push({ type: "text", title: `${CARD_ICON[e.state] ?? ""} ${e.name}`, text: cardText(e, position) });
    const b = [];
    if (isActive(e)) b.push({ label: "Stop", onPress: act(() => stop(e, "stopped")) });
    else b.push({ label: e.state === "failed" ? "Retry" : e.reason === "notAccepted" ? "Accept & start" : "Start", onPress: act(() => start(e.id)) });
    b.push({ label: "Skip", danger: true, onPress: act(() => skip(e.id)) });
    out.push({ type: "buttons", buttons: b });
  }

  // 3. Needs you: one compact list, with Unskip and quick type toggles for mobile.
  if (needs.length) {
    out.push({
      type: "text",
      title: `✋  NEEDS YOU  ·  ${needs.length}`,
      text: needs.map(e => `• ${e.name}  —  ${e.error ?? "can't auto-complete"}`).join("\n"),
    });
    const unskips = needs.filter(e => e.reason === "ignored");
    if (unskips.length) {
      out.push({ type: "buttons", buttons: unskips.map(e => ({ label: `Unskip ${e.name.length > 22 ? e.name.slice(0, 21) + "…" : e.name}`, onPress: act(() => unskip(e.id)) })) });
    }
    if (isUnlocked()) {
      const offKinds = [...new Set(needs.filter(e => e.reason === "typeOff").map(e => e.kind))].filter(k => TYPE_SETTING[k]);
      if (offKinds.length) {
        out.push({
          type: "buttons",
          buttons: offKinds.map(k => ({ label: `Enable ${TYPE_SETTING[k]}`, onPress: act(() => enableType(k)) })),
        });
      }
    }
  }
  return out;
}

let sheetSeq = 0;

function shortLabel(s, max = 38) {
  return s.length > max ? `${s.slice(0, max - 1)}…` : s;
}

function mobileSheetText() {
  const { claim: toClaim, todo, needs } = byColumn();
  const eta = etaAll(todo);
  const grabs = [...toClaim, ...todo].reduce((s, e) => s + orbsOf(latest.get(e.id)), 0);
  const lines = [
    grabs ? `🔮 ${num(grabs)} Orbs up for grabs${eta ? ` · ~${fmt(eta)} left` : ""}` : "Quests Board",
    `🎁 ${toClaim.length} to claim · ⚡ ${todo.length} queued · ✋ ${needs.length} need you`,
  ];
  if (!isUnlocked()) lines.push("🔒 Locked: tap Unlock below to start completing quests.");
  if (isSuspended()) lines.push(suspendedUntil > Date.now() ? `⛔ Quest access suspended (${fmt((suspendedUntil - Date.now()) / 1000)})` : "⛔ Quest access is suspended");
  if (Date.now() < blockedUntil) lines.push(`⏳ Accepting quests locked (${fmt((blockedUntil - Date.now()) / 1000)})`);

  if (toClaim.length) {
    lines.push("");
    lines.push(`🎁 Ready to claim (${toClaim.length}):`);
    for (const e of toClaim.slice(0, 3)) lines.push(`• ${e.name} ${rewardLine(latest.get(e.id))}`);
    if (toClaim.length > 3) lines.push(`…and ${toClaim.length - 3} more`);
  }
  if (todo.length) {
    lines.push("");
    lines.push(`⚡ Queue (${todo.length}):`);
    for (const e of todo.slice(0, 4)) {
      const extra = e.state === "running"
        ? `${bar(e, 10)} ${pct(e)}%${e.eta != null ? `, ${fmt(e.eta)} left` : ""}`
        : e.done > 0 ? `${pct(e)}% (${fmt(estimate(e))} left)`
        : e.state === "failed" ? `failed: ${e.error}`
        : e.state === "queued" ? `~${fmt(estimate(e))}`
        : e.error ?? e.state;
      lines.push(`${CARD_ICON[e.state] ?? "•"} ${e.name} — ${extra}`);
    }
    if (todo.length > 4) lines.push(`…and ${todo.length - 4} more`);
  }
  if (needs.length) {
    lines.push("");
    lines.push(`✋ Needs you (${needs.length}):`);
    for (const e of needs.slice(0, 3)) lines.push(`• ${e.name} (${e.error ?? "manual"})`);
    if (needs.length > 3) lines.push(`…and ${needs.length - 3} more`);
  }
  if (!entries.size) {
    lines.push("");
    lines.push(isUnlocked() ? "No quests cached yet — tap Refresh or open Discord's Quests tab." : "Tap Unlock below, then Refresh.");
  }
  return lines.join("\n");
}

function isViewTreeDown(err) {
  return /view tree is not up|not_drawn/i.test(String(err?.message ?? err ?? ""));
}

async function presentSheet({ title, text, options }) {
  if (typeof ui.showSheet === "function") {
    try {
      const res = await ui.showSheet({ title, text, options });
      viewTreeUnavailable = false;
      return res;
    } catch (err) {
      if (isViewTreeDown(err)) {
        viewTreeUnavailable = true;
        err.viewTreeDown = true;
        throw err;
      }
      log.warn(TAG, "showSheet failed, trying choose", String(err));
    }
  }
  if (typeof ui.choose === "function") {
    try {
      const res = await ui.choose({ title, message: text, options });
      viewTreeUnavailable = false;
      return res;
    } catch (err) {
      if (isViewTreeDown(err)) {
        viewTreeUnavailable = true;
        err.viewTreeDown = true;
        throw err;
      }
      log.warn(TAG, "choose with message failed, trying compact choose", String(err));
      try {
        const res = await ui.choose({ title, options });
        viewTreeUnavailable = false;
        return res;
      } catch (err2) {
        if (isViewTreeDown(err2)) {
          viewTreeUnavailable = true;
          err2.viewTreeDown = true;
          throw err2;
        }
        log.warn(TAG, "choose failed", String(err2));
      }
    }
  }
  throw new Error("no sheet UI available on this screen");
}

async function openQuestSheet(id, depth = 0, offset = 0, seq = sheetSeq) {
  const e = entries.get(id);
  const q = latest.get(id);
  if (!e || !q) return false;
  const us = status(q);
  const claimable = e.state === "completed" || e.state === "done" || (!!us?.completed_at && !us?.claimed_at && !isActive(e));
  const detail = [
    [rewardLine(q), KIND_LABEL[e.kind], deadline(q)].filter(Boolean).join("  ·  "),
    `Task: ${e.task} (${e.done}/${e.target}, ${pct(e)}%)`,
    e.state === "running" && e.eta != null ? `Running — ~${fmt(e.eta)} left`
      : claimable ? (e.claimError ? `Ready to claim · ⚠️ ${e.claimError}` : "Ready to claim")
      : e.error ? `Status: ${e.error}`
      : `State: ${e.state}`,
  ].filter(Boolean).join("\n");

  const actions = [];
  if (claimable) actions.push({ label: "Claim reward", run: () => claimFromBoard([q]) });
  else if (isActive(e)) actions.push({ label: "Stop", run: () => { stop(e, "stopped"); ui.toast(`Stopped ${e.name}`); } });
  else if (e.reason !== "claimed" && e.reason !== "expired") {
    actions.push({ label: e.state === "failed" ? "Retry" : e.reason === "notAccepted" ? "Accept & start" : "Start", run: () => { start(e.id); ui.toast(`Queued ${e.name}`); } });
  }
  if (e.reason === "ignored") actions.push({ label: "Unskip", run: () => { unskip(e.id); ui.toast(`Unskipped ${e.name}`); } });
  else if (!claimable && e.reason !== "claimed" && e.reason !== "expired") actions.push({ label: "Skip", run: () => { skip(e.id); ui.toast(`Skipped ${e.name}`); } });
  actions.push({ label: "← Back to Quests", back: true });

  const choice = await presentSheet({
    title: shortLabel(e.name, 42),
    text: detail,
    options: actions.map(a => a.label),
  });
  if (seq !== sheetSeq) return false;
  if (typeof choice !== "number" || choice < 0 || !actions[choice]) return false;
  if (actions[choice].back) return depth < 6 ? openMobileSheet(depth + 1, offset, seq) : false;
  await actions[choice].run();
  return true;
}

const SHEET_PAGE_SIZE = 8;

async function openMobileSheet(depth = 0, offset = 0, seq = null) {
  if (depth === 0) {
    seq = ++sheetSeq;
    await ensureAccountId();
    if (isUnlocked() && !entries.size) {
      await Promise.race([scan("sheet").catch(() => false), phoenix.sleep(1500)]);
    }
  }
  const { claim: toClaim, todo, needs } = byColumn();
  const actions = [];
  if (!isUnlocked()) {
    actions.push({
      label: "Unlock plugin (I understand the risk)",
      reopen: true,
      run: () => { unlockPlugin(); ui.toast("Questify unlocked"); },
    });
  }
  if (toClaim.length > 1) actions.push({ label: `Claim all (${toClaim.length})`, run: () => claimFromBoard(readyToClaim()) });
  else if (toClaim.length === 1) actions.push({ label: `Claim ${shortLabel(toClaim[0].name, 26)}`, run: () => claimFromBoard(readyToClaim()) });
  actions.push({ label: "Refresh", reopen: true, run: () => scan("sheet") });
  const resumable = todo.filter(e => !isActive(e));
  if (isUnlocked() && resumable.length > 1) {
    actions.push({ label: `Complete uncompleted (${resumable.length})`, run: () => { const n = completeAll(); ui.toast(`Queued ${n} quests`); } });
  }
  if (todo.some(isActive)) actions.push({ label: "Stop all", run: () => { stopAll("sheet"); ui.toast("Stopped all quests"); } });
  else if (isUnlocked() && todo.length) actions.push({ label: "Start next quest", run: () => start(todo[0].id) });
  if (isUnlocked()) {
    for (const k of [...new Set(needs.filter(e => e.reason === "typeOff").map(e => e.kind))]) {
      if (TYPE_SETTING[k]) actions.push({ label: `Enable ${TYPE_SETTING[k]}`, reopen: true, run: () => { enableType(k); ui.toast(`Enabled ${TYPE_SETTING[k]}`); } });
    }
    const unaccepted = needs.filter(e => e.reason === "notAccepted");
    if (unaccepted.length) {
      actions.push({ label: `Accept & complete all (${unaccepted.length})`, run: () => { const n = completeAll({ includeUnaccepted: true }); ui.toast(`Queued ${n} quests`); } });
    }
  }

  const allInspectable = [...toClaim, ...todo, ...needs.filter(e => ["notAccepted", "start", "ignored"].includes(e.reason))];
  const safeOffset = offset >= allInspectable.length ? 0 : Math.max(0, offset);
  const pageItems = allInspectable.slice(safeOffset, safeOffset + SHEET_PAGE_SIZE);
  for (const e of pageItems) {
    const prefix = CARD_ICON[e.state] ?? (toClaim.includes(e) ? "✅" : "•");
    const tail = e.state === "running" || e.done > 0 ? `${pct(e)}%` : toClaim.includes(e) ? "claim" : e.reason === "notAccepted" ? "accept" : e.reason === "ignored" ? "skipped" : e.state;
    actions.push({ label: `${prefix} ${shortLabel(e.name, 28)} (${tail})`, inspect: e.id });
  }
  if (safeOffset > 0) actions.push({ label: "← Previous quests", nextOffset: Math.max(0, safeOffset - SHEET_PAGE_SIZE) });
  if (safeOffset + SHEET_PAGE_SIZE < allInspectable.length) actions.push({ label: `Next quests (${allInspectable.length - safeOffset - SHEET_PAGE_SIZE} more) →`, nextOffset: safeOffset + SHEET_PAGE_SIZE });

  const choice = await presentSheet({
    title: "Quests",
    text: mobileSheetText(),
    options: actions.map(a => a.label),
  });
  if (seq !== sheetSeq) return;
  if (typeof choice !== "number" || choice < 0 || !actions[choice]) return;
  const picked = actions[choice];
  if (picked.nextOffset != null) {
    if (depth < 8) await openMobileSheet(depth + 1, picked.nextOffset, seq);
    return;
  }
  if (picked.inspect) {
    await openQuestSheet(picked.inspect, depth + 1, safeOffset, seq);
    return;
  }
  await picked.run();
  if (picked.reopen && depth < 6 && seq === sheetSeq) {
    await openMobileSheet(depth + 1, safeOffset, seq);
  }
}

async function openBoardAsync(from = "board", replyFn = null) {
  try { page?.close(); } catch {}
  page = null;
  // On iOS and inside mobile Settings (rendered inside a modal/sheet), Sunbird
  // has no active root navigator and ui.openPage logs "no active navigator".
  // Open the native sheet immediately without blocking or deadlocking.
  if (phoenix.platform === "ios" || (MOBILE && from === "settings")) {
    try {
      await openMobileSheet();
      return true;
    } catch (err) {
      const treeDown = !!(err?.viewTreeDown || isViewTreeDown(err));
      if (treeDown) viewTreeUnavailable = true;
      if (from === "settings" && treeDown) {
        log.info(TAG, "sheet overlay unavailable from Settings (view tree not up); refreshing inline Quests board");
        settingsNote = entries.size
          ? "Board updated above (popup sheet needs a chat screen open)."
          : isUnlocked()
            ? "Scanning Discord quests into the inline board…"
            : "Turn on “I understand the risk” or tap “Complete uncompleted quests now” above.";
        syncSettingsBoard(true);
        if (isUnlocked()) {
          await ensureAccountId();
          await scan("settings");
          settingsNote = entries.size
            ? `Refreshed ${entries.size} quests into the inline board.`
            : "No active quests returned yet — open Discord's Quests tab once, then tap again.";
          syncSettingsBoard(true);
        }
        return false;
      }
      log.warn(TAG, "openMobileSheet failed", String(err));
      if (typeof replyFn === "function") {
        replyFn(statusText());
        return false;
      }
      if (from !== "settings" && phoenix.platform !== "ios" && !treeDown && typeof ui.openPage === "function") {
        try {
          page = ui.openPage({ title: "Quests", sections: boardSections() });
          if (page) return true;
        } catch {}
      }
      syncSettingsBoard(true);
      ui.toast("Couldn't open Quests sheet here — tap Quests in chat or run /quests status");
      return false;
    }
  }
  try {
    page = ui.openPage({ title: "Quests", sections: boardSections() });
    if (!page) throw new Error("openPage returned empty handle");
    return true;
  } catch (err) {
    log.warn(TAG, "openPage unavailable, showing a sheet", String(err));
    page = null;
    try {
      await openMobileSheet();
      return true;
    } catch (err2) {
      log.warn(TAG, "openMobileSheet fallback failed", String(err2));
      if (typeof replyFn === "function") {
        replyFn(statusText());
        return false;
      }
      syncSettingsBoard(true);
      ui.toast("Couldn't open Quests board — try /quests status");
      return false;
    }
  }
}
function openBoard(from = "board", replyFn = null) { openBoardAsync(from, replyFn); }
function redraw() { if (page) openBoard("redraw"); }

// --- /quests ----------------------------------------------------------------

function statusText() {
  const { claim: toClaim, todo, needs } = byColumn();
  const eta = etaAll(todo);
  const grabs = [...toClaim, ...todo].reduce((s, e) => s + orbsOf(latest.get(e.id)), 0);
  const lines = [`**Quests**${grabs ? ` — 🔮 ${num(grabs)} Orbs up for grabs` : ""}${eta ? `, done in ~${fmt(eta)}` : ""}`];
  if (!isUnlocked()) lines.push("-# Locked: turn on “I understand the risk” in the plugin's settings");
  if (isSuspended()) lines.push(suspendedUntil > Date.now() ? `-# Quest access suspended for ${fmt((suspendedUntil - Date.now()) / 1000)}` : "-# Quest access is suspended on this account");
  if (Date.now() < blockedUntil) lines.push(`-# Accepting quests locked for ${fmt((blockedUntil - Date.now()) / 1000)}`);
  if (toClaim.length) {
    lines.push(`\n🎁 **Ready to claim** (${toClaim.length})`);
    for (const e of toClaim) lines.push(`• ${e.name}  ${rewardLine(latest.get(e.id))}`);
  }
  if (todo.length) {
    lines.push(`\n⚡ **Queue** (${todo.length})`);
    for (const e of todo) {
      const extra = e.state === "running" ? `\`${bar(e, 10)}\` ${pct(e)}%${e.eta != null ? `, ${fmt(e.eta)} left` : ""}` : e.state === "failed" ? `failed: ${e.error}` : e.state === "queued" ? `~${fmt(estimate(e))}` : e.error ?? e.state;
      lines.push(`${CARD_ICON[e.state] ?? "•"} ${e.name}  ${rewardLine(latest.get(e.id))}\n-# ${extra}`);
    }
  }
  if (needs.length) {
    lines.push(`\n✋ **Needs you** (${needs.length})`);
    for (const e of needs) lines.push(`• ${e.name}\n-# ${e.error ?? "can't auto-complete"}`);
  }
  if (!entries.size) lines.push("No quests seen yet. Open the Quests page or run `/quests run`.");
  return lines.join("\n");
}

function findQuest(text, pool) {
  const t = String(text ?? "").trim().toLowerCase();
  if (!t) return null;
  return pool.find(q => q.id === t) ?? pool.find(q => nameOf(q).toLowerCase() === t) ?? pool.find(q => nameOf(q).toLowerCase().includes(t)) ?? null;
}

const suggest = pool => typed => {
  const t = String(typed ?? "").toLowerCase();
  return pool().filter(q => nameOf(q).toLowerCase().includes(t)).slice(0, 25).map(q => ({ name: nameOf(q).slice(0, 100), value: q.id }));
};
const questOption = pool => [{ name: "quest", description: "Quest name", required: true, autocomplete: suggest(pool) }];

phoenix.commands.register({
  name: "quests",
  description: "Questify Completer",
  icon: ICON,
  subcommands: [
    { name: "board", description: "Open the Quests board" },
    { name: "status", description: "Show your quests here" },
    { name: "run", description: "Check for quests and start now" },
    { name: "stop", description: "Stop everything" },
    { name: "claim", description: "Claim every finished quest" },
    { name: "start", description: "Start one quest now", options: questOption(() => [...latest.values()]) },
    { name: "skip", description: "Never auto-complete this quest", options: questOption(() => [...latest.values()]) },
    { name: "unskip", description: "Allow a skipped quest again", options: questOption(() => ignored().map(id => latest.get(id) ?? { id })) },
  ],
  async execute(args, ctx) {
    const words = String(args ?? "").trim().split(/\s+/);
    const sub = (ctx.subcommand?.[0] || words[0] || "status").toLowerCase();
    const arg = ctx.options?.quest ?? words.slice(1).join(" ");
    const all = [...latest.values()];
    switch (sub) {
      case "board": case "panel": await openBoardAsync("command", t => ctx.reply(t)); return;
      case "run": {
        if (!isUnlocked()) return void ctx.reply("Locked. Turn on “I understand the risk” in the plugin's settings first.");
        const ok = await scan("command", true);
        return void ctx.reply(ok ? statusText() : "Couldn't reach Discord's quest list. Open the Quests page once, then try again.");
      }
      case "stop": stopAll("command"); return void ctx.reply("Stopped. `/quests run` starts again.");
      case "claim": {
        const ready = readyToClaim();
        if (!ready.length) return void ctx.reply("Nothing to claim right now.");
        const results = [];
        for (const [i, q] of ready.entries()) {
          if (i) await phoenix.sleep(rand(1500, 3000));
          results.push(await claim(q, { gen: generation, uid, cancelled: false }, { quiet: true }));
        }
        const lines = ready.map((q, i) => `${results[i] === "ok" ? "✅" : "⚠️"} ${nameOf(q)}${results[i] === "ok" ? `  ${rewardLine(q)}` : `\n-# ${entries.get(q.id)?.claimError ?? "couldn't claim"}`}`);
        return void ctx.reply(lines.join("\n"));
      }
      case "start": {
        const q = findQuest(arg, all);
        if (!q) return void ctx.reply(`No quest matches “${arg}”.`);
        start(q.id);
        const e = entries.get(q.id);
        return void ctx.reply(isActive(e) ? `Starting **${nameOf(q)}**.` : `**${nameOf(q)}**: ${e?.error ?? "can't start"}`);
      }
      case "skip": {
        const q = findQuest(arg, all);
        if (!q) return void ctx.reply(`No quest matches “${arg}”.`);
        skip(q.id);
        return void ctx.reply(`Skipping **${nameOf(q)}**.`);
      }
      case "unskip": {
        const q = findQuest(arg, ignored().map(id => latest.get(id) ?? { id }));
        if (!q) return void ctx.reply(`No skipped quest matches “${arg}”.`);
        unskip(q.id);
        return void ctx.reply(`**${nameOf(q)}** can run again.`);
      }
      default: return void ctx.reply(statusText());
    }
  },
});

// --- Wiring -----------------------------------------------------------------

phoenix.discord.onResponse({ method: "GET", pathPrefix: "/quests/@me" }, async res => {
  if (res.status < 200 || res.status >= 300) return;
  const data = await readJson(res);
  if (!data) return;
  readBlock(data);
  if (Array.isArray(data.quests)) ingest(data.quests);
});

async function learnAccount() {
  try {
    const me = await phoenix.discord.me();
    if (me?.id) {
      boosted = Number(me.premium_type) > 0;
      return String(me.id);
    }
  } catch { /* fall through */ }
  try {
    const res = await phoenix.discord.get("/users/@me", {});
    if (res?.ok) {
      const me = await readJson(res);
      if (me?.id) {
        boosted = Number(me.premium_type) > 0;
        return String(me.id);
      }
    }
  } catch { /* wait for session */ }
  return null;
}

async function ensureAccountId() {
  if (uid) return uid;
  const id = await learnAccount();
  if (id && uid === null) {
    uid = id;
    for (const e of entries.values()) e.uid = id;
    blockedUntil = Math.max(blockedUntil, Number(phoenix.storage.get(key("blockedUntil"))) || 0);
  }
  return uid;
}

function resetForAccount(newUid) {
  generation++;
  stopAll("account switch");
  entries.clear();
  latest.clear();
  appExeCache.clear();
  forceDesktopUA = MOBILE;
  useDesktopSuperProps = MOBILE;
  runtimeUnlocked = false;
  busy = false;
  uid = newUid;
  blockedUntil = Number(phoenix.storage.get(key("blockedUntil"))) || 0;
  suspendedUntil = 0;
  suspendedFlag = false;
  refreshButtons(true);
}

try {
  phoenix.onAccountSwitch(async id => {
    if (String(id) === uid) return;
    resetForAccount(String(id));
    await learnAccount();
    background(generation);
    scan("account switch");
  });
} catch { /* mobile: one account at a time */ }

phoenix.onUnload(() => {
  generation++;
  sheetSeq++;
  stopAll("unload");
  try { headerHandle?.(); } catch {}
  try { panelHandle?.(); } catch {}
  try { page?.close(); } catch {}
});

async function background(gen) {
  await phoenix.sleep(20000); // let the client make its own first request
  while (gen === generation) {
    const mins = Number(S.scanEvery) || 0;
    if (mins > 0 && isUnlocked()) await scan("background");
    let wait = Math.max(1, mins > 0 ? mins : 5) * 60000;
    while (wait > 0 && gen === generation) {
      const slice = Math.min(wait, 60000);
      await phoenix.sleep(slice);
      wait -= slice;
    }
  }
}

S = phoenix.settings.define(buildSettingsSchema());

mountButton();

(async () => {
  const id = await learnAccount();
  if (id && uid === null) {
    uid = id;
    for (const e of entries.values()) e.uid = id;
  } else if (id && id !== uid) {
    resetForAccount(id);
  }
  blockedUntil = Math.max(blockedUntil, Number(phoenix.storage.get(key("blockedUntil"))) || 0);
  log.info(TAG, `loaded v${VERSION} on ${phoenix.platform}`);
  background(generation);
})();
