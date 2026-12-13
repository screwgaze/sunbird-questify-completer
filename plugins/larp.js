// @description Visually customize your local Discord profile preview (names, avatar, banner, bio, pronouns, colors, badges, Nitro/Boost tenure, decorations, effects, connections) and import other users' profiles
// @version 1.1.1
// @author port of Illegalcord's LarpCord, adapted for Sunbird
// @permissions gateway discord http

// ---------------------------------------------------------------------------
// Larp for Sunbird
//
// Client-side local profile customization and profile importer inspired by
// Illegalcord's LarpCord, built natively on Sunbird's `phoenix` runtime API
// for both desktop and mobile (iOS / Android).
//
// All profile changes (username, display name, avatar/banner overrides, bio,
// pronouns, theme colors, official/custom badges, Nitro & Boost tenure,
// avatar decorations, profile effects, fake connections, created date, and
// local email/phone preview) stay strictly on this client and never modify
// your real Discord account on Discord's servers.
// ---------------------------------------------------------------------------

"use strict";

const VERSION = "1.1.1";
const TAG = "[larp]";
const log = phoenix.log;
const ui = phoenix.ui;
const MOBILE = phoenix.platform === "android" || phoenix.platform === "ios";
const ICON = "res://ic_mana_edit";
const TINT_ACTIVE = 0xff23a55a;

// ---------------------------------------------------------------------------
// LarpCord Constants (Badges, Nitro/Boost tiers, Decorations, Effects, Links)
// ---------------------------------------------------------------------------

const FLAG = {
  STAFF: 1,
  PARTNER: 2,
  HYPESQUAD: 4,
  BUG_HUNTER_1: 8,
  BRAVERY: 64,
  BRILLIANCE: 128,
  BALANCE: 256,
  EARLY_SUPPORTER: 512,
  BUG_HUNTER_2: 16384,
  DEV_VERIFIED: 131072,
  MOD_ALUMNI: 262144,
  ACTIVE_DEVELOPER: 4194304,
};

const BADGES = [
  { id: "staff", label: "Discord Staff", flag: FLAG.STAFF, icon: "5e74e9b61934fc1f67c65515d1f7e60d", link: "https://discord.com/company" },
  { id: "partner", label: "Partnered Server Owner", flag: FLAG.PARTNER, icon: "3f9748e53446a137a052f3454e2de41e", link: "https://discord.com/partners" },
  { id: "hypesquad", label: "HypeSquad Events", flag: FLAG.HYPESQUAD, icon: "bf01d1073931f921909045f3a39fd264", link: "https://discord.com/hypesquad" },
  { id: "bug_hunter_level_1", label: "Discord Bug Hunter", flag: FLAG.BUG_HUNTER_1, icon: "2717692c7dca7289b35297368a940dd0", link: "https://support.discord.com/hc/articles/360046057772" },
  { id: "hypesquad_house_1", label: "HypeSquad Bravery", flag: FLAG.BRAVERY, icon: "8a88d63823d8a71cd5e390baa45efa02", link: "https://discord.com/settings/hypesquad-online" },
  { id: "hypesquad_house_2", label: "HypeSquad Brilliance", flag: FLAG.BRILLIANCE, icon: "011940fd013da3f7fb926e4a1cd2e618", link: "https://discord.com/settings/hypesquad-online" },
  { id: "hypesquad_house_3", label: "HypeSquad Balance", flag: FLAG.BALANCE, icon: "3aa41de486fa12454c3761e8e223442e", link: "https://discord.com/settings/hypesquad-online" },
  { id: "early_supporter", label: "Early Supporter", flag: FLAG.EARLY_SUPPORTER, icon: "7060786766c9c840eb3019e725d2b358", link: "https://discord.com/settings/premium" },
  { id: "certified_moderator", label: "Moderator Programs Alumni", flag: FLAG.MOD_ALUMNI, icon: "fee1624003e2fee35cb398e125dc479b", link: "https://discord.com/safety" },
  { id: "bug_hunter_level_2", label: "Discord Bug Hunter Gold", flag: FLAG.BUG_HUNTER_2, icon: "848f79194d4be5ff5f81505cbd0ce1e6", link: "https://support.discord.com/hc/articles/360046057772" },
  { id: "verified_developer", label: "Early Verified Bot Developer", flag: FLAG.DEV_VERIFIED, icon: "6df5892e0f35b051f8b61eace34f4967", link: "https://discord.com/developers" },
  { id: "active_developer", label: "Active Developer", flag: FLAG.ACTIVE_DEVELOPER, icon: "6bdc42827a38498929a4920da12695d9", link: "https://support-dev.discord.com/hc/articles/10113997751447" },
];

const NITRO_LEVELS = [
  { label: "Nitro (0 months)", months: 0, icon: "2ba85e8026a8614b640c2837bcdfe21b" },
  { label: "Bronze (1 month)", months: 1, icon: "4f33c4a9c64ce221936bd256c356f91f" },
  { label: "Silver (2 months)", months: 2, icon: "4514fab914bdbfb4ad2fa23df76121a6" },
  { label: "Gold (3 months)", months: 3, icon: "2895086c18d5531d499862e41d1155a6" },
  { label: "Platinum (6 months)", months: 6, icon: "0334688279c8359120922938dcb1d6f8" },
  { label: "Diamond (12 months)", months: 12, icon: "0d61871f72bb9a33a7ae568c1fb4f20a" },
  { label: "Emerald (24 months)", months: 24, icon: "11e2d339068b55d3a506cff34d3780f3" },
  { label: "Ruby (36 months)", months: 36, icon: "cd5e2cfd9d7f27a8cdcd3e8a8d5dc9f4" },
  { label: "Opal (72 months)", months: 72, icon: "5b154df19c53dce2af92c9b61e6be5e2" },
];

const BOOST_LEVELS = [
  { label: "1 Month", months: 1, icon: "51040c70d4f20a921ad6674ff86fc95c" },
  { label: "2 Months", months: 2, icon: "0e4080d1d333bc7ad29ef6528b6f2fb7" },
  { label: "3 Months", months: 3, icon: "72bed924410c304dbe3d00a6e593ff59" },
  { label: "6 Months", months: 6, icon: "df199d2050d3ed4ebf84d64ae83989f8" },
  { label: "9 Months", months: 9, icon: "996b3e870e8a22ce519b3a50e6bdd52f" },
  { label: "12 Months", months: 12, icon: "991c9f39ee33d7537d9f408c3e53141e" },
  { label: "15 Months", months: 15, icon: "cb3ae83c15e970e8f3d410bc62cb8b99" },
  { label: "18 Months", months: 18, icon: "7142225d31238f6387d9f09efaa02759" },
  { label: "24 Months", months: 24, icon: "ec92202290b48d0879b7413d2dde3bab" },
];

const CUSTOM_BADGES = [
  { id: "quest", apiId: "quest_completed", label: "Completed a quest", icon: "7d9ae358c8c5e118768335dbe68b4fb8", link: "https://discord.com/settings/inventory" },
  { id: "orbs", apiId: "orb_profile_badge", label: "Orbs — Apprentice", icon: "83d8a1eb09a8d64e59233eec5d4d5c2d", link: "https://discord.com" },
  { id: "oldname", apiId: "legacy_username", label: "Old username", icon: "6de6d34650760ba5551a79732e98ed60", link: "https://discord.com" },
  { id: "gifting_level", apiId: "gifting_level", label: "Level reached", icon: "ca105ad9cfc8580c765101d17bbb2323", link: "https://discord.com" },
  { id: "gifting_icon", apiId: "gifting_icon", label: "Gifting Icon", icon: "64f2413c9b9803661322aaad25826b62", link: "https://discord.com" },
  { id: "gifting_patron", apiId: "gifting_patron", label: "Gifting Patron", icon: "ac305d1b9481f312ce4419e7f8296558", link: "https://discord.com" },
  { id: "gifting_champion", apiId: "gifting_champion", label: "Gifting Champion", icon: "8b7792c4f65953d3ff564f23429cb79e", link: "https://discord.com" },
  { id: "gifting_luminary", apiId: "gifting_luminary", label: "Gifting Luminary", icon: "3119f5504b2cd09576a323908c7c3517", link: "https://discord.com" },
  { id: "gifting_hero", apiId: "gifting_hero", label: "Gifting Hero", icon: "77d65b1f210014a11eb1582ee06ab684", link: "https://discord.com" },
  { id: "gifting_legend", apiId: "gifting_legend", label: "Gifting Legend", icon: "7fe346cfc5da1340087d8759a9e7a395", link: "https://discord.com" },
];

const AVATAR_DECORATIONS = [
  { id: "1144307957425778779", label: "Hearts" },
  { id: "1144308196723408958", label: "Hearts Animated" },
  { id: "1212569433839636530", label: "Lofi Cafe" },
  { id: "1481387347642810480", label: "Winter" },
  { id: "1343751617362661526", label: "Magic Orb" },
  { id: "1373015260465987705", label: "Dragon" },
  { id: "1333866045303423026", label: "Ghost" },
  { id: "1144308439720394944", label: "Sakura Drift" },
  { id: "1432550258126229565", label: "Neon" },
  { id: "1462116613632426014", label: "Cyber City" },
  { id: "1462116613682757888", label: "Retro" },
  { id: "1144307629225672846", label: "Fire" },
  { id: "1341506443718688768", label: "Void" },
  { id: "1447654090640330763", label: "Celestial" },
  { id: "1483857762890022923", label: "Snowy" },
  { id: "1479561706672885811", label: "Ice" },
  { id: "1212569856189407352", label: "Cozy" },
  { id: "1485784028710830242", label: "New Year" },
  { id: "1341506444150702080", label: "Abyss" },
  { id: "1232071712695386162", label: "Spring" },
  { id: "1220514048068812901", label: "Summer" },
  { id: "1427463138634109026", label: "Autumn" },
  { id: "1341506443865489408", label: "Darkness" },
  { id: "1144003752978829455", label: "Flaming Sword" },
  { id: "1144006094134456352", label: "Magical Potion" },
  { id: "1144046002110738634", label: "Fairy Sprites" },
  { id: "1144048390594908212", label: "Wizard's Staff" },
  { id: "1144048977138946230", label: "Glowing Runes" },
  { id: "1144049316009353338", label: "Defensive Shield" },
  { id: "1144049603109470370", label: "Skull Medallion" },
  { id: "1144049924397334651", label: "Treasure and Key" },
  { id: "1207047014769234001", label: "Fire Element" },
  { id: "1207047597294886923", label: "Water" },
  { id: "1207047808838799410", label: "Air" },
  { id: "1207048049571139584", label: "Earth" },
  { id: "1207048289610899526", label: "Lightning" },
  { id: "1207048656289534022", label: "Balance" },
  { id: "1232070870093008937", label: "Stardust" },
  { id: "1232071157746765906", label: "Black Hole" },
  { id: "1232072121950146560", label: "Solar Orbit" },
  { id: "1232072520249643028", label: "UFO" },
  { id: "1232072859485208687", label: "Astronaut Helmet" },
  { id: "1197344326133502032", label: "Glitch" },
  { id: "1197344396983664670", label: "Cybernetic" },
  { id: "1197344575832981605", label: "Digital Sunrise" },
  { id: "1197344636558114986", label: "Implant" },
];

const PROFILE_EFFECTS = [
  { id: "1139323092645183591", label: "Hydro Blast" },
  { id: "1139323093991575696", label: "Sakura Dreams" },
  { id: "1139323099251232828", label: "Mystic Vines" },
  { id: "1139323099687436419", label: "Pixie Dust" },
  { id: "1212582298893946880", label: "Dreamy" },
  { id: "1212582372877541427", label: "Ki Detonate" },
  { id: "1212582452640350238", label: "Sushi Mania" },
  { id: "1139323100568244355", label: "Magic Hearts" },
  { id: "1139323093551165533", label: "Shatter" },
  { id: "1139323101008642101", label: "Shuriken Strike" },
  { id: "1139323101881061466", label: "Power Surge" },
  { id: "1158572178179108968", label: "Ghoulish Graffiti" },
  { id: "1158572275507937342", label: "Dark Omens" },
  { id: "1197344693630009424", label: "Nightrunner" },
  { id: "1197344764174008452", label: "Uplink Error" },
  { id: "1217626509737459852", label: "Petal Serenade" },
  { id: "1217627051217911848", label: "Fellowship of the Spring" },
  { id: "1217627230818009171", label: "Spring Bloom" },
  { id: "1228233390260486164", label: "Study Spot" },
  { id: "1228234634379132958", label: "All Nighter" },
  { id: "1237654783209508904", label: "Jolly Roger" },
  { id: "1237654867330469949", label: "Forgotten Treasure" },
  { id: "1237654942202990602", label: "Haunted Man O' War" },
  { id: "1232073286582538261", label: "Shooting Stars" },
  { id: "1232073608168472638", label: "Twilight" },
  { id: "1207049115339591681", label: "Rock Slide" },
  { id: "1207049364464345158", label: "Vortex" },
  { id: "1207049498065375343", label: "Mastery" },
  { id: "1245088205330710539", label: "Turbo Drive" },
  { id: "1245088254647205991", label: "Twinkle Trails" },
];

const CONNECTION_PLATFORMS = [
  { value: "domain", label: "Website", buildUrl: name => `https://${name}` },
  { value: "twitter", label: "X (Twitter)", buildUrl: name => `https://x.com/${name.replace(/^@/, "")}` },
  { value: "github", label: "GitHub", buildUrl: name => `https://github.com/${name}` },
  { value: "youtube", label: "YouTube", buildUrl: name => `https://youtube.com/@${name.replace(/^@/, "")}` },
  { value: "twitch", label: "Twitch", buildUrl: name => `https://twitch.tv/${name}` },
  { value: "spotify", label: "Spotify", buildUrl: name => `https://open.spotify.com/user/${name}` },
  { value: "tiktok", label: "TikTok", buildUrl: name => `https://tiktok.com/@${name.replace(/^@/, "")}` },
  { value: "reddit", label: "Reddit", buildUrl: name => `https://reddit.com/user/${name}` },
  { value: "steam", label: "Steam", buildUrl: name => `https://steamcommunity.com/id/${name}` },
  { value: "bluesky", label: "Bluesky", buildUrl: name => `https://bsky.app/profile/${name}` },
  { value: "paypal", label: "PayPal", buildUrl: name => `https://paypal.me/${name}` },
];

const BADGE_KEY = {
  staff: "staff",
  partner: "partner",
  hypesquad: "hypesquad",
  bughunter1: "bug_hunter_level_1",
  bug_hunter_level_1: "bug_hunter_level_1",
  bravery: "hypesquad_house_1",
  hypesquad_house_1: "hypesquad_house_1",
  brilliance: "hypesquad_house_2",
  hypesquad_house_2: "hypesquad_house_2",
  balance: "hypesquad_house_3",
  hypesquad_house_3: "hypesquad_house_3",
  earlysupporter: "early_supporter",
  early_supporter: "early_supporter",
  modalumni: "certified_moderator",
  certified_moderator: "certified_moderator",
  bughunter2: "bug_hunter_level_2",
  bug_hunter_level_2: "bug_hunter_level_2",
  verifieddev: "verified_developer",
  verified_developer: "verified_developer",
  activedev: "active_developer",
  active_developer: "active_developer",
};

const EDIT_SVG = `<svg viewBox="0 0 24 24" fill="currentColor"><path d="m13.96 5.46 4.58 4.58a1 1 0 0 0 1.42 0l1.38-1.38a2 2 0 0 0 0-2.82l-3.18-3.18a2 2 0 0 0-2.82 0l-1.38 1.38a1 1 0 0 0 0 1.42ZM2.11 20.16l.73-4.22a3 3 0 0 1 .83-1.61l7.87-7.87a1 1 0 0 1 1.42 0l4.58 4.58a1 1 0 0 1 0 1.42l-7.87 7.87a3 3 0 0 1-1.6.83l-4.23.73a1.5 1.5 0 0 1-1.73-1.73Z"/></svg>`;

// ---------------------------------------------------------------------------
// Storage & Account State
// ---------------------------------------------------------------------------

const STORE_ALL_DATA = "larp_allData";
const STORE_ALL_ENABLED = "larp_allEnabled";
const STORE_SAVED_PROFILES = "larp_savedProfiles";
const STORE_COLLECTIBLES = "larp_collectiblesCache";
const STORE_LAST_UID = "larp_lastUserId";
const STORE_LAST_REAL_USERS = "larp_lastRealUsers";

function loadStoreString(key) {
  try {
    const val = phoenix.storage.get(key);
    return typeof val === "string" && val.trim() ? val.trim() : null;
  } catch {
    return null;
  }
}

function saveStoreValue(key, value) {
  try {
    phoenix.storage.set(key, value);
  } catch (err) {
    log.warn(`${TAG} storage.set(${key}) failed: ${err?.message || err}`);
  }
}

let allAccountsData = loadStoreObject(STORE_ALL_DATA);
let allAccountsEnabled = loadStoreObject(STORE_ALL_ENABLED);
let savedProfiles = loadStoreObject(STORE_SAVED_PROFILES);
let collectiblesCache = loadStoreObject(STORE_COLLECTIBLES);
let lastRealUsers = loadStoreObject(STORE_LAST_REAL_USERS);

let myId = loadStoreString(STORE_LAST_UID);
if (!myId) {
  const knownIds = Object.keys(allAccountsData).filter(k => k && k !== "_default" && hasAnyCustomField(allAccountsData[k]));
  if (knownIds.length === 1) myId = knownIds[0];
}
let realUser = myId && lastRealUsers[myId] ? deepClone(lastRealUsers[myId]) : null;

let storedData = {};
let isEnabled = true;
let settingsNote = "";
let importTargetId = "";
let lastViewedUser = null;
let viewTreeUnavailable = false;
let boardPage = null;
let boardOpen = false;
let headerButton = null;
let accountButton = null;
let profileTabHandle = null;
let lastProfileTabTargetId = null;
let S = null;
let sheetSeq = 0;
const myMembersByGuild = {};
const removers = [];
let unloaded = false;

function loadStoreObject(key) {
  try {
    const val = phoenix.storage.get(key);
    return val && typeof val === "object" && !Array.isArray(val) ? val : {};
  } catch {
    return {};
  }
}

function saveStoreObject(key, value) {
  saveStoreValue(key, value);
}

function persistData() {
  if (myId) {
    allAccountsData[myId] = storedData;
    allAccountsEnabled[myId] = isEnabled;
  }
  saveStoreObject(STORE_ALL_DATA, allAccountsData);
  saveStoreObject(STORE_ALL_ENABLED, allAccountsEnabled);
}

function persistSavedProfiles() {
  saveStoreObject(STORE_SAVED_PROFILES, savedProfiles);
}

function persistCollectibles() {
  saveStoreObject(STORE_COLLECTIBLES, collectiblesCache);
}

function persistLastIdentity() {
  if (myId) saveStoreValue(STORE_LAST_UID, myId);
  saveStoreObject(STORE_LAST_REAL_USERS, lastRealUsers);
}

function activeAccountKey() {
  return myId || "_default";
}

function loadActiveAccountState() {
  const key = activeAccountKey();
  storedData = allAccountsData[key] && typeof allAccountsData[key] === "object"
    ? { ...allAccountsData[key] }
    : {};
  if (key in allAccountsEnabled) {
    isEnabled = allAccountsEnabled[key] === true;
  } else {
    isEnabled = S ? !!S.enabled : true;
  }
}

// ---------------------------------------------------------------------------
// Utility Helpers
// ---------------------------------------------------------------------------

function str(v) {
  return typeof v === "string" ? v : "";
}

function deepClone(obj) {
  if (obj == null || typeof obj !== "object") return obj;
  try {
    return JSON.parse(JSON.stringify(obj));
  } catch {
    return Array.isArray(obj) ? [...obj] : { ...obj };
  }
}

function parseHexColor(input) {
  if (typeof input === "number" && Number.isFinite(input) && input >= 0 && input <= 0xffffff) {
    return Math.floor(input);
  }
  const clean = str(input).trim().replace(/^#/, "");
  if (!/^[0-9a-fA-F]{6}$/.test(clean)) return undefined;
  const num = parseInt(clean, 16);
  return Number.isNaN(num) ? undefined : num;
}

function formatHexColor(num) {
  if (typeof num !== "number" || !Number.isFinite(num)) return "";
  return "#" + Math.max(0, Math.min(0xffffff, Math.floor(num))).toString(16).padStart(6, "0");
}

function badgeIconUrl(iconHash) {
  return `https://cdn.discordapp.com/badge-icons/${iconHash}.png`;
}

function badgeHashFromIcon(icon) {
  const clean = str(icon).trim();
  if (!clean) return "";
  if (!clean.includes("/")) return clean.replace(/\.png$/i, "");
  return clean.split("/").pop().split("?")[0].replace(/\.png$/i, "");
}

function getMonthsAgoDate(months) {
  const d = new Date();
  d.setMonth(d.getMonth() - months);
  return d;
}

function snowflakeCreatedDate(userId) {
  try {
    const ms = Number(BigInt(userId) >> 22n) + 1420070400000;
    if (!Number.isFinite(ms)) return "";
    return new Date(ms).toISOString().slice(0, 10);
  } catch {
    return "";
  }
}

function validateHttpsUrl(raw) {
  const input = str(raw).trim();
  if (!input) return undefined;
  if (!/^https:\/\/[^\s/$.?#].[^\s]*$/i.test(input)) return undefined;
  return input;
}

function getConnectionUrl(conn) {
  if (!conn || typeof conn !== "object") return undefined;
  const name = str(conn.name).trim();
  if (!name) return undefined;
  const custom = validateHttpsUrl(conn.url);
  if (custom) return custom;
  const platform = CONNECTION_PLATFORMS.find(p => p.value === conn.platform);
  if (!platform) return undefined;
  if (conn.platform === "domain" && /^https?:\/\//i.test(name)) {
    return validateHttpsUrl(name.replace(/^http:\/\//i, "https://"));
  }
  return validateHttpsUrl(platform.buildUrl(name));
}

function formatFakeConnections(connections) {
  if (!Array.isArray(connections)) return [];
  const out = [];
  for (let i = 0; i < connections.length; i++) {
    const conn = connections[i];
    if (!conn || typeof conn !== "object") continue;
    const name = str(conn.name).trim();
    const url = getConnectionUrl(conn);
    if (!name || !url) continue;
    out.push({
      type: str(conn.platform) || "domain",
      id: str(conn.id) || `larp-${conn.platform || "domain"}-${i}`,
      name,
      url,
      verified: true,
      visibility: 1,
      show_activity: false,
      friend_sync: false,
      metadata_visibility: 0,
      two_way_link: false,
      metadata: {},
    });
  }
  return out;
}

function getCustomBadgeDescription(id, data = storedData) {
  if (id === "oldname") return data.oldName ? `Old username: ${data.oldName}` : "Old username";
  if (id === "gifting_level") return `Level ${Math.max(1, Number(data.levelReached) || 1)} reached`;
  return CUSTOM_BADGES.find(b => b.id === id)?.label ?? id;
}

function getDecorationUrl(assetId, animated = false) {
  if (!assetId) return "";
  if (!/^\d+$/.test(assetId)) {
    return `https://cdn.discordapp.com/avatar-decoration-presets/${assetId}.png?size=240&passthrough=${animated}`;
  }
  return `https://cdn.discordapp.com/media/v1/collectibles-shop/${assetId}/${animated ? "animated" : "static"}`;
}

function resolveAvatarField(input, ownerId) {
  const val = str(input).trim();
  if (!val) return null;
  if (/^(a_)?[0-9a-f]{16,64}$/i.test(val)) return val;
  const cdn = /^https?:\/\/(?:cdn|media)\.discordapp\.(?:com|net)\/avatars\/(\d+)\/([^/?#]+?)(?:\.(?:png|jpg|jpeg|webp|gif))?(?:[?#].*)?$/i.exec(val);
  if (cdn && (!ownerId || cdn[1] === ownerId)) {
    return cdn[2];
  }
  return null;
}

function resolveBannerField(input, ownerId) {
  const val = str(input).trim();
  if (!val) return null;
  if (/^(a_)?[0-9a-f]{16,64}$/i.test(val)) return val;
  const cdn = /^https?:\/\/(?:cdn|media)\.discordapp\.(?:com|net)\/banners\/(\d+)\/([^/?#]+?)(?:\.(?:png|jpg|jpeg|webp|gif))?(?:[?#].*)?$/i.exec(val);
  if (cdn && (!ownerId || cdn[1] === ownerId)) {
    return cdn[2];
  }
  return null;
}

function displayAvatarUrl(data, user) {
  const raw = str(data?.avatar).trim();
  if (/^https?:\/\//i.test(raw)) return raw;
  const uid = user?.id || myId;
  if (raw && uid) {
    return `https://cdn.discordapp.com/avatars/${uid}/${raw}.${raw.startsWith("a_") ? "gif" : "png"}?size=256`;
  }
  if (user?.avatar && uid) {
    return `https://cdn.discordapp.com/avatars/${uid}/${user.avatar}.${String(user.avatar).startsWith("a_") ? "gif" : "png"}?size=256`;
  }
  return uid ? `https://cdn.discordapp.com/embed/avatars/${Number(BigInt(uid) >> 22n) % 6}.png` : "";
}

function displayBannerUrl(data, user) {
  const raw = str(data?.banner).trim();
  if (/^https?:\/\//i.test(raw)) return raw;
  const uid = user?.id || myId;
  if (raw && uid) {
    return `https://cdn.discordapp.com/banners/${uid}/${raw}.${raw.startsWith("a_") ? "gif" : "png"}?size=512`;
  }
  if (user?.banner && uid) {
    return `https://cdn.discordapp.com/banners/${uid}/${user.banner}.${String(user.banner).startsWith("a_") ? "gif" : "png"}?size=512`;
  }
  return "";
}

function maskEmail(email) {
  const clean = str(email).trim();
  if (!clean) return "";
  const at = clean.indexOf("@");
  if (at <= 1) return clean;
  return clean[0] + "***" + clean.slice(at - 1);
}

function maskPhone(phone) {
  const clean = str(phone).trim();
  if (!clean) return "";
  if (clean.length < 4) return clean;
  return "***-***-" + clean.slice(-4);
}

function hasAnyCustomField(data = storedData) {
  if (!data || typeof data !== "object") return false;
  return !!(
    data.username ||
    data.globalName ||
    data.avatar ||
    data.banner ||
    data.bio ||
    data.pronouns ||
    data.accentColor != null ||
    data.accentColor2 != null ||
    data.nitro != null ||
    (data.nitroLevel != null && data.nitroLevel >= 0) ||
    (data.boostMonths != null && data.boostMonths >= 0) ||
    (data.badgeFlags != null && data.badgeFlags > 0) ||
    (Array.isArray(data.customBadgeIds) && data.customBadgeIds.length > 0) ||
    data.decorationAsset ||
    data.profileEffectId ||
    data.profileEffect ||
    (Array.isArray(data.fakeConnections) && data.fakeConnections.length > 0) ||
    data.createdAt ||
    data.email ||
    data.phone ||
    data.oldName ||
    data.copiedUserId
  );
}

function isSpoofingActive() {
  return !unloaded && isEnabled && hasAnyCustomField(storedData);
}

function isMe(userId) {
  return !!myId && !!userId && String(userId) === String(myId);
}

// ---------------------------------------------------------------------------
// Collectibles Resolution (Decorations & Profile Effects via Discord API)
// ---------------------------------------------------------------------------

function cloneProfileEffect(effect) {
  if (!effect || typeof effect !== "object") return null;
  const skuId = str(effect.skuId || effect.sku_id || effect.id);
  if (!skuId) return null;
  const effects = Array.isArray(effect.effects)
    ? effect.effects.map(item => ({ ...item, src: str(item?.src) })).filter(item => item.src)
    : [];
  const reducedMotionSrc = str(effect.reducedMotionSrc || effect.reduced_motion_src);
  const thumbnailPreviewSrc = str(effect.thumbnailPreviewSrc || effect.thumbnail_preview_src);
  const staticFrameSrc = str(effect.staticFrameSrc || effect.static_frame_src);
  const out = {
    id: skuId,
    sku_id: skuId,
    skuId,
    title: str(effect.title),
    description: str(effect.description),
    accessibilityLabel: str(effect.accessibilityLabel || effect.accessibility_label),
    reducedMotionSrc,
    reduced_motion_src: reducedMotionSrc,
    thumbnailPreviewSrc,
    thumbnail_preview_src: thumbnailPreviewSrc,
    staticFrameSrc,
    static_frame_src: staticFrameSrc,
    effects,
    animationType: effect.animationType ?? effect.animation_type,
    type: effect.type || 1,
    expires_at: null,
  };
  return out;
}

function getDecorationPayload(data = storedData) {
  const rawAsset = str(data?.decorationAsset).trim();
  if (!rawAsset) return null;
  const skuId = str(data?.decorationSkuId).trim() || rawAsset;
  const cached = collectiblesCache[`dec:${rawAsset}`] || collectiblesCache[`dec:${skuId}`];
  if (cached && cached.asset) {
    return {
      asset: cached.asset,
      sku_id: cached.sku_id || skuId,
      expires_at: null,
    };
  }
  return {
    asset: rawAsset,
    sku_id: skuId,
    expires_at: null,
  };
}

function getProfileEffectPayload(data = storedData) {
  const id = str(data?.profileEffectId).trim();
  if (id) {
    const cached = collectiblesCache[`fx:${id}`];
    if (cached) return deepClone(cached);
    return { id, sku_id: id, expires_at: null };
  }
  if (data?.profileEffect) {
    return cloneProfileEffect(data.profileEffect);
  }
  return null;
}

async function resolveCollectibleProduct(skuId, kind) {
  if (!skuId || !/^\d+$/.test(skuId) || !phoenix.discord?.get) return null;
  const cacheKey = `${kind}:${skuId}`;
  if (collectiblesCache[cacheKey]) return collectiblesCache[cacheKey];
  try {
    const res = await phoenix.discord.get(`/collectibles-products/${skuId}`, {});
    if (!res?.ok) return null;
    const body = typeof res.json === "function" ? await res.json() : null;
    const items = Array.isArray(body?.items) ? body.items : (body ? [body] : []);
    const item = items[0];
    if (!item) return null;
    if (kind === "dec") {
      const asset = str(item.asset || item.avatar_decoration_data?.asset);
      if (asset) {
        const entry = { asset, sku_id: str(item.sku_id || item.id || skuId) };
        collectiblesCache[cacheKey] = entry;
        persistCollectibles();
        return entry;
      }
    } else if (kind === "fx") {
      const cloned = cloneProfileEffect({ ...item, sku_id: str(item.sku_id || item.id || skuId) });
      if (cloned) {
        collectiblesCache[cacheKey] = cloned;
        persistCollectibles();
        return cloned;
      }
    }
  } catch {
    // Best-effort lookup only
  }
  return null;
}

// ---------------------------------------------------------------------------
// Badge Builder
// ---------------------------------------------------------------------------

function buildBadges(data = storedData, existingBadges = []) {
  const replacesBadges = data.badgeFlags != null || data.nitro === true;
  const badges = replacesBadges ? [] : deepClone(Array.isArray(existingBadges) ? existingBadges : []);
  const seen = new Set(badges.map(b => b?.id).filter(Boolean));

  const flags = Number(data.badgeFlags) || 0;
  for (const badge of BADGES) {
    if ((flags & badge.flag) && !seen.has(badge.id)) {
      badges.push({
        id: badge.id,
        description: badge.label,
        icon: badge.icon,
        link: badge.link,
      });
      seen.add(badge.id);
    }
  }

  const nitroLevel = Number.isInteger(data.nitroLevel) ? data.nitroLevel : -1;
  if (data.nitro && nitroLevel >= 0 && nitroLevel < NITRO_LEVELS.length) {
    const tier = NITRO_LEVELS[nitroLevel];
    const id = tier.months === 0 ? "premium" : `premium_tenure_${tier.months}_month_v2`;
    if (!seen.has(id)) {
      badges.push({
        id,
        description: `Subscriber since ${getMonthsAgoDate(tier.months).toLocaleDateString()}`,
        icon: tier.icon,
        link: "https://discord.com/nitro",
      });
      seen.add(id);
    }
  }

  const boostLevel = Number.isInteger(data.boostMonths) ? data.boostMonths : -1;
  if (boostLevel >= 0 && boostLevel < BOOST_LEVELS.length) {
    const tier = BOOST_LEVELS[boostLevel];
    const id = `guild_booster_lvl${boostLevel + 1}`;
    if (!seen.has(id)) {
      badges.push({
        id,
        description: `Server boosting since ${getMonthsAgoDate(tier.months).toLocaleDateString()}`,
        icon: tier.icon,
        link: "https://discord.com/settings/premium",
      });
      seen.add(id);
    }
  }

  const customIds = Array.isArray(data.customBadgeIds) ? data.customBadgeIds : [];
  for (const customId of customIds) {
    const def = CUSTOM_BADGES.find(b => b.id === customId);
    if (!def || seen.has(def.apiId)) continue;
    badges.push({
      id: def.apiId,
      description: getCustomBadgeDescription(def.id, data),
      icon: def.icon,
      link: def.link,
    });
    seen.add(def.apiId);
  }

  return badges;
}

// ---------------------------------------------------------------------------
// Gateway & API Payload Patchers
// ---------------------------------------------------------------------------

function patchUserObject(user, isCurrentUser = false) {
  if (!user || typeof user !== "object" || !isSpoofingActive()) return user;
  if (!isMe(user.id)) return user;
  const out = { ...user };
  const data = storedData;

  if (data.username) out.username = data.username;
  if (data.globalName) {
    out.global_name = data.globalName;
    if ("globalName" in out) out.globalName = data.globalName;
  }

  const avatarHash = resolveAvatarField(data.avatar, out.id);
  if (avatarHash) {
    out.avatar = avatarHash;
  } else if (data.forceRawUrls && validateHttpsUrl(data.avatar)) {
    out.avatar = data.avatar;
  }

  const bannerHash = resolveBannerField(data.banner, out.id);
  if (bannerHash) {
    out.banner = bannerHash;
  } else if (data.forceRawUrls && validateHttpsUrl(data.banner)) {
    out.banner = data.banner;
  }

  if (data.accentColor != null) out.accent_color = data.accentColor;

  if (data.badgeFlags != null) {
    out.public_flags = data.badgeFlags;
    if ("flags" in out || isCurrentUser) out.flags = data.badgeFlags;
  }

  const deco = getDecorationPayload(data);
  if (deco) {
    out.avatar_decoration_data = deco;
  } else if (data.copiedUserId) {
    out.avatar_decoration_data = null;
  }

  if (isCurrentUser) {
    if (data.email) out.email = data.email;
    if (data.phone) out.phone = data.phone;
    if (data.nitro === true) out.premium_type = 2;
    else if (data.nitro === false) out.premium_type = 0;
  }

  return out;
}

function patchMemberObject(member, fallbackUserId) {
  if (!member || typeof member !== "object" || !isSpoofingActive()) return member;
  const uid = member.user?.id || member.user_id || fallbackUserId;
  if (!isMe(uid)) return member;
  const out = { ...member };
  if (out.user) out.user = patchUserObject(out.user, false);
  const overrideNick = S ? S.overrideServerNick !== false : true;
  if (overrideNick && (storedData.globalName || storedData.username)) {
    out.nick = storedData.globalName || storedData.username;
  }
  const deco = getDecorationPayload(storedData);
  if (deco) out.avatar_decoration_data = deco;
  return out;
}

function patchMessageObject(msg) {
  if (!msg || typeof msg !== "object" || !isSpoofingActive()) return msg;
  let changed = false;
  let out = msg;
  const ensureCopy = () => {
    if (!changed) {
      out = { ...msg };
      changed = true;
    }
  };

  if (msg.author && isMe(msg.author.id)) {
    ensureCopy();
    out.author = patchUserObject(msg.author, false);
    if (msg.member) out.member = patchMemberObject(msg.member, msg.author.id);
  }
  if (Array.isArray(msg.mentions) && msg.mentions.some(m => m && isMe(m.id))) {
    ensureCopy();
    out.mentions = msg.mentions.map(m => (m && isMe(m.id) ? patchUserObject(m, false) : m));
  }
  if (msg.referenced_message && isMe(msg.referenced_message.author?.id)) {
    ensureCopy();
    out.referenced_message = patchMessageObject(msg.referenced_message);
  }
  return out;
}

function patchProfileResponse(profile, pathUserId) {
  if (!profile || typeof profile !== "object" || !isSpoofingActive()) return profile;
  const targetId = profile.user?.id || (pathUserId === "@me" ? myId : pathUserId);
  if (!isMe(targetId)) return profile;

  const out = deepClone(profile);
  const data = storedData;
  if (out.user) out.user = patchUserObject(out.user, false);

  const up = (out.user_profile && typeof out.user_profile === "object")
    ? { ...out.user_profile }
    : {};
  if (data.bio !== undefined && data.bio !== "") up.bio = data.bio;
  if (data.pronouns !== undefined && data.pronouns !== "") up.pronouns = data.pronouns;
  const bannerHash = resolveBannerField(data.banner, targetId);
  if (bannerHash) up.banner = bannerHash;
  else if (data.forceRawUrls && validateHttpsUrl(data.banner)) up.banner = data.banner;

  if (data.accentColor != null) {
    up.accent_color = data.accentColor;
    if (data.nitro) {
      up.theme_colors = [data.accentColor, data.accentColor2 ?? data.accentColor];
    }
  }
  const fx = getProfileEffectPayload(data);
  if (fx) {
    up.profile_effect = fx;
  } else if (data.copiedUserId) {
    delete up.profile_effect;
  }
  out.user_profile = up;

  if (out.guild_member) {
    out.guild_member = patchMemberObject(out.guild_member, targetId);
  }
  if (out.guild_member_profile && typeof out.guild_member_profile === "object") {
    const gmp = { ...out.guild_member_profile };
    if (data.bio) gmp.bio = data.bio;
    if (data.accentColor != null) {
      gmp.accent_color = data.accentColor;
      if (data.nitro) gmp.theme_colors = [data.accentColor, data.accentColor2 ?? data.accentColor];
    }
    out.guild_member_profile = gmp;
  }

  if (data.nitro || data.badgeFlags != null) {
    out.premium_type = data.nitro ? 2 : 0;
    if (data.nitro) {
      const nl = Number.isInteger(data.nitroLevel) && data.nitroLevel >= 0 ? data.nitroLevel : 0;
      const months = NITRO_LEVELS[nl]?.months ?? 0;
      out.premium_since = getMonthsAgoDate(months).toISOString();
      const bl = Number.isInteger(data.boostMonths) ? data.boostMonths : -1;
      if (bl >= 0 && bl < BOOST_LEVELS.length) {
        out.premium_guild_since = getMonthsAgoDate(BOOST_LEVELS[bl].months).toISOString();
      } else {
        out.premium_guild_since = null;
      }
    } else {
      out.premium_since = null;
      out.premium_guild_since = null;
    }
  }

  if (data.oldName) {
    out.legacy_username = data.oldName;
  }

  const hasBadgeOverrides =
    data.badgeFlags != null ||
    data.nitro === true ||
    (Array.isArray(data.customBadgeIds) && data.customBadgeIds.length > 0) ||
    (Number.isInteger(data.boostMonths) && data.boostMonths >= 0);
  if (hasBadgeOverrides) {
    out.badges = buildBadges(data, out.badges);
  }

  if (Array.isArray(data.fakeConnections)) {
    out.connected_accounts = formatFakeConnections(data.fakeConnections);
  }

  return out;
}

function patchBadgesEndpointResponse(payload, pathUserId) {
  if (!isSpoofingActive() || !isMe(pathUserId)) return payload;
  const badges = buildBadges(storedData, []);
  if (!badges.length) return payload;
  const out = payload && typeof payload === "object" ? { ...payload } : {};
  const existing = Array.isArray(out.badges) ? out.badges : [];
  const mapped = badges.map((b, i) => ({
    badge_id: 950000 + i,
    name: b.description || b.id,
    description: b.description || b.id,
    rarity: 5,
    simple_icon_url: badgeIconUrl(badgeHashFromIcon(b.icon)),
    simple_icon_raster_url: badgeIconUrl(badgeHashFromIcon(b.icon)),
    complex_icon_static_url: badgeIconUrl(badgeHashFromIcon(b.icon)),
    is_earnable: true,
    owned: true,
    hidden: false,
  }));
  out.badges = [...mapped, ...existing];
  return out;
}

function patchGenericGatewayPayload(payload) {
  if (!payload || typeof payload !== "object" || !isSpoofingActive()) return payload;
  let changed = false;
  const out = Array.isArray(payload) ? [...payload] : { ...payload };

  const patchUserInProp = (key, isCurrent = false) => {
    if (out[key] && typeof out[key] === "object" && isMe(out[key].id)) {
      out[key] = patchUserObject(out[key], isCurrent);
      changed = true;
    }
  };
  patchUserInProp("user", true);
  patchUserInProp("author", false);

  if (Array.isArray(out.users)) {
    out.users = out.users.map(u => {
      if (u && isMe(u.id)) {
        changed = true;
        return patchUserObject(u, false);
      }
      return u;
    });
  }
  if (Array.isArray(out.members)) {
    out.members = out.members.map(m => {
      const uid = m?.user?.id || m?.user_id;
      if (uid && isMe(uid)) {
        changed = true;
        return patchMemberObject(m, uid);
      }
      return m;
    });
  }
  if (out.member && isMe(out.member.user?.id || out.user_id)) {
    out.member = patchMemberObject(out.member, out.user_id);
    changed = true;
  }
  if (Array.isArray(out.guilds)) {
    out.guilds = out.guilds.map(g => {
      if (!g || typeof g !== "object") return g;
      let guildChanged = false;
      const gOut = { ...g };
      if (Array.isArray(g.members)) {
        gOut.members = g.members.map(m => {
          const uid = m?.user?.id || m?.user_id;
          if (uid && isMe(uid)) {
            guildChanged = true;
            return patchMemberObject(m, uid);
          }
          return m;
        });
      }
      if (Array.isArray(g.presences)) {
        gOut.presences = g.presences.map(p => {
          if (p?.user && isMe(p.user.id)) {
            guildChanged = true;
            return { ...p, user: patchUserObject(p.user, false) };
          }
          return p;
        });
      }
      if (guildChanged) changed = true;
      return guildChanged ? gOut : g;
    });
  }
  if (Array.isArray(out.relationships)) {
    out.relationships = out.relationships.map(r => {
      if (r?.user && isMe(r.user.id)) {
        changed = true;
        return { ...r, user: patchUserObject(r.user, false) };
      }
      return r;
    });
  }
  if (Array.isArray(out.sessions)) {
    out.sessions = out.sessions.map(s => {
      if (s?.user && isMe(s.user.id)) {
        changed = true;
        return { ...s, user: patchUserObject(s.user, true) };
      }
      return s;
    });
  }
  if (Array.isArray(out.merged_members)) {
    out.merged_members = out.merged_members.map(group => {
      if (!Array.isArray(group)) return group;
      return group.map(m => {
        if (m && isMe(m.user_id || m.user?.id)) {
          changed = true;
          return patchMemberObject(m, m.user_id);
        }
        return m;
      });
    });
  }
  return changed ? out : payload;
}

let lastEnqueuedAt = 0;
let pendingSyntheticUserUpdates = 0;
let pendingSyntheticMemberUpdates = 0;

function looksLikeOurSpoofedUser(u) {
  if (!u || typeof u !== "object" || !isSpoofingActive()) return false;
  if (storedData.username && u.username !== storedData.username) return false;
  if (storedData.globalName && u.global_name !== storedData.globalName) return false;
  return !!(storedData.username || storedData.globalName);
}

function captureMemberRecord(guildId, member) {
  const gid = str(guildId);
  const uid = member?.user?.id || member?.user_id;
  if (!gid || !uid || !isMe(uid)) return;
  if (myMembersByGuild[gid] && isSpoofingActive()) return;
  myMembersByGuild[gid] = deepClone({ ...member, guild_id: gid });
}

function captureRealMembersFromPayload(payload) {
  if (!payload || typeof payload !== "object" || !myId) return;
  if (Array.isArray(payload.guilds)) {
    for (let i = 0; i < payload.guilds.length; i++) {
      const g = payload.guilds[i];
      if (!g?.id) continue;
      if (Array.isArray(g.members)) {
        for (const m of g.members) captureMemberRecord(g.id, m);
      }
      const mergedGroup = Array.isArray(payload.merged_members?.[i]) ? payload.merged_members[i] : null;
      if (mergedGroup) {
        for (const m of mergedGroup) captureMemberRecord(g.id, m);
      }
    }
  }
  if (payload.guild_id && Array.isArray(payload.members)) {
    for (const m of payload.members) captureMemberRecord(payload.guild_id, m);
  }
  if (payload.guild_id && (payload.user || payload.user_id)) {
    captureMemberRecord(payload.guild_id, payload);
  }
  if (payload.guild_id && payload.member) {
    captureMemberRecord(payload.guild_id, payload.member);
  }
}

function buildBaselineUser() {
  if (realUser && typeof realUser === "object" && realUser.id) return realUser;
  if (!myId) return null;
  return {
    id: myId,
    username: storedData.username || "",
    discriminator: "0",
    global_name: storedData.globalName || null,
    avatar: null,
    public_flags: 0,
  };
}

function enqueueUserRefresh() {
  if (unloaded || !phoenix.gateway?.userUpdate) return;
  const base = buildBaselineUser();
  if (!base) return;
  try {
    const next = isSpoofingActive() ? patchUserObject(base, true) : deepClone(base);
    lastEnqueuedAt = Date.now();
    pendingSyntheticUserUpdates++;
    phoenix.gateway.enqueue(phoenix.gateway.userUpdate, next);
  } catch (err) {
    pendingSyntheticUserUpdates = Math.max(0, pendingSyntheticUserUpdates - 1);
    log.debug(`${TAG} enqueue userUpdate skipped: ${err?.message || err}`);
  }
}

function enqueueMemberRefresh() {
  if (unloaded || !myId || !phoenix.gateway?.guildMemberUpdate) return;
  const baseUser = buildBaselineUser();
  if (!baseUser) return;
  for (const [gid, baseMember] of Object.entries(myMembersByGuild)) {
    try {
      const cloned = deepClone(baseMember);
      cloned.guild_id = gid;
      cloned.user = cloned.user ? { ...baseUser, ...cloned.user } : { ...baseUser };
      const next = isSpoofingActive()
        ? patchMemberObject(cloned, myId)
        : { ...cloned, user: deepClone(baseUser) };
      pendingSyntheticMemberUpdates++;
      phoenix.gateway.enqueue(phoenix.gateway.guildMemberUpdate, next);
    } catch (err) {
      pendingSyntheticMemberUpdates = Math.max(0, pendingSyntheticMemberUpdates - 1);
      log.debug(`${TAG} enqueue guildMemberUpdate skipped: ${err?.message || err}`);
    }
  }
}

function captureRealUser(u) {
  if (!u || typeof u !== "object" || !u.id) return;
  const uid = String(u.id);
  const switched = myId !== uid;
  if (!switched && realUser && realUser.id === uid && isSpoofingActive() && looksLikeOurSpoofedUser(u)) {
    return;
  }
  if (switched && !allAccountsData[uid] && allAccountsData._default && hasAnyCustomField(allAccountsData._default)) {
    allAccountsData[uid] = { ...allAccountsData._default };
    if ("_default" in allAccountsEnabled) allAccountsEnabled[uid] = allAccountsEnabled._default;
    delete allAccountsData._default;
    delete allAccountsEnabled._default;
    saveStoreObject(STORE_ALL_DATA, allAccountsData);
    saveStoreObject(STORE_ALL_ENABLED, allAccountsEnabled);
  }
  myId = uid;
  realUser = deepClone(u);
  lastRealUsers[uid] = deepClone(u);
  persistLastIdentity();
  if (switched) {
    loadActiveAccountState();
    syncSettingsFromState();
  }
}

// ---------------------------------------------------------------------------
// Profile Import & Preset Management
// ---------------------------------------------------------------------------

function extractGuildSinceTier(isoDate, tiers) {
  if (!isoDate) return -1;
  const ms = Date.parse(isoDate);
  if (!Number.isFinite(ms)) return -1;
  const months = Math.floor((Date.now() - ms) / (1000 * 60 * 60 * 24 * 30));
  let matched = 0;
  for (let i = 0; i < tiers.length; i++) {
    if (months >= tiers[i].months) matched = i;
  }
  return matched;
}

async function readUserProfile(userId) {
  const uid = str(userId).trim();
  if (!uid) return null;
  let profile = null;
  let user = null;
  try {
    const res = await phoenix.discord.get(`/users/${uid}/profile?with_mutual_guilds=false&with_mutual_friends_count=false`, {});
    if (res?.ok && typeof res.json === "function") {
      profile = await res.json();
      user = profile?.user ?? null;
    }
  } catch {
    // Fallback below
  }
  if (!user) {
    try {
      const res = await phoenix.discord.get(`/users/${uid}`, {});
      if (res?.ok && typeof res.json === "function") {
        user = await res.json();
      }
    } catch {
      return null;
    }
  }
  if (!user && !profile) return null;
  const src = user || profile.user || {};
  const up = profile?.user_profile || {};

  const out = {
    username: str(src.username),
    globalName: str(src.global_name || src.globalName),
    bio: str(up.bio || src.bio),
    pronouns: str(up.pronouns),
    avatar: str(src.avatar) ? `https://cdn.discordapp.com/avatars/${uid}/${src.avatar}.${String(src.avatar).startsWith("a_") ? "gif" : "png"}?size=512` : "",
    banner: str(up.banner || src.banner) ? `https://cdn.discordapp.com/banners/${uid}/${up.banner || src.banner}.${String(up.banner || src.banner).startsWith("a_") ? "gif" : "png"}?size=512` : "",
    accentColor: typeof up.accent_color === "number" ? up.accent_color : (typeof src.accent_color === "number" ? src.accent_color : undefined),
    accentColor2: Array.isArray(up.theme_colors) && typeof up.theme_colors[1] === "number" ? up.theme_colors[1] : undefined,
    nitro: (profile?.premium_type ?? src.premium_type ?? 0) > 0,
    nitroLevel: -1,
    boostMonths: -1,
    badgeFlags: 0,
    customBadgeIds: [],
    levelReached: 1,
    oldName: str(profile?.legacy_username) || undefined,
    decorationAsset: str(src.avatar_decoration_data?.asset) || undefined,
    decorationSkuId: str(src.avatar_decoration_data?.sku_id) || undefined,
    profileEffect: cloneProfileEffect(up.profile_effect) || null,
    profileEffectId: str(up.profile_effect?.sku_id || up.profile_effect?.id) || undefined,
    fakeConnections: [],
    createdAt: snowflakeCreatedDate(uid) || undefined,
    copiedUserId: uid,
  };

  if (Array.isArray(up.theme_colors) && typeof up.theme_colors[0] === "number") {
    out.accentColor = up.theme_colors[0];
  }

  if (out.nitro) {
    out.nitroLevel = profile?.premium_since ? extractGuildSinceTier(profile.premium_since, NITRO_LEVELS) : 0;
  }
  if (profile?.premium_guild_since) {
    out.boostMonths = extractGuildSinceTier(profile.premium_guild_since, BOOST_LEVELS);
  }

  const publicFlags = Number(src.public_flags) || 0;
  let badgeFlags = 0;
  for (const b of BADGES) {
    if (publicFlags & b.flag) badgeFlags |= b.flag;
  }
  out.badgeFlags = badgeFlags;

  if (Array.isArray(profile?.badges)) {
    const ids = new Set(profile.badges.map(b => str(b?.id)));
    out.customBadgeIds = [
      ...(ids.has("quest_completed") ? ["quest"] : []),
      ...(ids.has("orb_profile_badge") ? ["orbs"] : []),
      ...(ids.has("legacy_username") ? ["oldname"] : []),
    ];
  }

  if (Array.isArray(profile?.connected_accounts)) {
    out.fakeConnections = profile.connected_accounts
      .filter(c => c && str(c.name) && str(c.type))
      .map((c, idx) => ({
        id: str(c.id) || `${c.type}-${idx}`,
        platform: str(c.type),
        name: str(c.name),
        ...(validateHttpsUrl(c.url) ? { url: c.url } : {}),
      }));
  }

  return out;
}

async function importUserProfile(userId) {
  const imported = await readUserProfile(userId);
  if (!imported) {
    ui.toast("Larp: could not read that user's profile.");
    return false;
  }
  storedData = imported;
  isEnabled = true;
  persistData();
  syncSettingsFromState();
  refreshAllUi(`Imported @${imported.username || userId} into Larp.`);
  return true;
}

async function saveUserProfilePreset(userId) {
  const imported = await readUserProfile(userId);
  if (!imported) {
    ui.toast("Larp: could not read that user's profile.");
    return false;
  }
  const name = imported.globalName || imported.username || userId;
  savedProfiles[userId] = {
    userId,
    name,
    savedAt: Date.now(),
    data: imported,
  };
  persistSavedProfiles();
  syncSettingsNotice();
  ui.toast(`Saved "${name}" in Larp presets.`);
  return true;
}

function saveCurrentAsPreset(nameInput) {
  const name = str(nameInput).trim()
    || storedData.globalName
    || storedData.username
    || realUser?.global_name
    || realUser?.username
    || `Preset ${Object.keys(savedProfiles).length + 1}`;
  const key = `preset_${Date.now()}`;
  savedProfiles[key] = {
    userId: key,
    name,
    savedAt: Date.now(),
    data: deepClone(storedData),
  };
  persistSavedProfiles();
  syncSettingsNotice();
  return name;
}

function loadPreset(presetKeyOrName) {
  const list = Object.entries(savedProfiles);
  const needle = str(presetKeyOrName).trim().toLowerCase();
  const found = list.find(([k, v]) => k === presetKeyOrName || str(v?.name).toLowerCase() === needle);
  if (!found) return null;
  storedData = deepClone(found[1].data || {});
  isEnabled = true;
  persistData();
  syncSettingsFromState();
  refreshAllUi(`Loaded preset "${found[1].name}".`);
  return found[1];
}

function resetProfile() {
  storedData = {};
  isEnabled = false;
  persistData();
  syncSettingsFromState();
  refreshAllUi("Larp profile reset to your real Discord profile.");
}

// ---------------------------------------------------------------------------
// Settings UI (Desktop + Mobile iOS/Android safe)
// ---------------------------------------------------------------------------

function buildSummaryLines(data = storedData) {
  const lines = [];
  const stateLabel = isEnabled ? (hasAnyCustomField(data) ? "ACTIVE (client-side)" : "ON (no fields customized yet)") : "PAUSED";
  lines.push(`Status: ${stateLabel}${myId ? ` · Account ${myId}` : ""}`);
  if (settingsNote) lines.push(settingsNote);
  if (data.copiedUserId) lines.push(`Imported from user ID: ${data.copiedUserId}`);
  const identity = [
    data.globalName ? `Display: ${data.globalName}` : null,
    data.username ? `@${data.username}` : null,
    data.pronouns ? `(${data.pronouns})` : null,
  ].filter(Boolean).join(" ");
  if (identity) lines.push(identity);
  if (data.bio) lines.push(`Bio: ${data.bio.length > 70 ? data.bio.slice(0, 67) + "..." : data.bio}`);
  const badges = buildBadges(data, []);
  const extras = [
    data.nitro ? `Nitro (${NITRO_LEVELS[data.nitroLevel >= 0 ? data.nitroLevel : 0]?.label || "0m"})` : null,
    data.boostMonths >= 0 ? `Boost (${BOOST_LEVELS[data.boostMonths]?.label || ""})` : null,
    badges.length ? `${badges.length} badge(s)` : null,
    data.decorationAsset ? `Deco: ${AVATAR_DECORATIONS.find(d => d.id === data.decorationAsset)?.label || data.decorationAsset}` : null,
    data.profileEffectId ? `Effect: ${PROFILE_EFFECTS.find(e => e.id === data.profileEffectId)?.label || data.profileEffectId}` : null,
    data.fakeConnections?.length ? `${data.fakeConnections.length} connection(s)` : null,
  ].filter(Boolean);
  if (extras.length) lines.push(extras.join(" · "));
  if (data.accentColor != null) {
    const c1 = formatHexColor(data.accentColor);
    const c2 = data.accentColor2 != null ? ` -> ${formatHexColor(data.accentColor2)}` : "";
    lines.push(`Colors: ${c1}${c2}`);
  }
  if (data.createdAt || data.email || data.phone) {
    const priv = [
      data.createdAt ? `Created: ${data.createdAt}` : null,
      data.email ? `Email: ${maskEmail(data.email)}` : null,
      data.phone ? `Phone: ${maskPhone(data.phone)}` : null,
    ].filter(Boolean).join(" · ");
    lines.push(priv);
  }
  if (viewTreeUnavailable) {
    lines.push("Tip: Overlay editor needs a chat screen open on iOS; use settings below or /larp in chat.");
  }
  return lines;
}

function buildSettingsSchema() {
  const nitroOptions = [
    { value: "-1", label: "None" },
    ...NITRO_LEVELS.map((t, i) => ({ value: String(i), label: t.label })),
  ];
  const boostOptions = [
    { value: "-1", label: "None" },
    ...BOOST_LEVELS.map((t, i) => ({ value: String(i), label: t.label })),
  ];
  const decoOptions = [
    { value: "", label: "None" },
    ...AVATAR_DECORATIONS.map(d => ({ value: d.id, label: d.label })),
  ];
  const effectOptions = [
    { value: "", label: "None" },
    ...PROFILE_EFFECTS.map(e => ({ value: e.id, label: e.label })),
  ];

  const initialBadges = BADGES.filter(b => ((Number(storedData.badgeFlags) || 0) & b.flag) !== 0).map(b => b.id);
  const initialCustomBadges = Array.isArray(storedData.customBadgeIds) ? [...storedData.customBadgeIds] : [];

  return {
    statusNotice: {
      type: "notice",
      title: isSpoofingActive() ? "Larp Preview Active" : "Larp Preview",
      description: buildSummaryLines().join("\n"),
    },
    enabled: {
      type: "switch",
      title: "Enable Larp",
      description: "Visually apply your spoofed profile across Discord on this client.",
      default: isEnabled,
      onChange(on) {
        isEnabled = !!on;
        persistData();
        refreshAllUi(isEnabled ? "Larp enabled." : "Larp paused.");
      },
    },
    openBoard: {
      type: "button",
      title: "Open Larp Editor",
      description: "Preview your profile, manage cosmetics & presets, and quick-edit on desktop or mobile.",
      onPress() {
        void openBoard({ fromSettings: true });
      },
    },
    importLastViewed: {
      type: "button",
      title: lastViewedUser ? `Import last viewed (@${lastViewedUser.username || lastViewedUser.id})` : "Import last viewed / target user",
      description: lastViewedUser
        ? `Tap to copy ${lastViewedUser.globalName || lastViewedUser.username || lastViewedUser.id}'s profile into Larp.`
        : "View any user's profile in chat or enter a User ID below, then tap here.",
      onPress() {
        const target = importTargetId || lastViewedUser?.id || "";
        if (!target) {
          ui.toast("Enter a User ID below or open a user profile first.");
          return;
        }
        void importUserProfile(target);
      },
    },
    importUserId: {
      type: "text",
      title: "Import User ID",
      description: "Optional Discord User ID (or <@id>) to import via the button above.",
      default: importTargetId,
      onChange(v) {
        importTargetId = str(v).replace(/[<@!>]/g, "").trim();
      },
    },
    username: {
      type: "text",
      title: "Username",
      description: "Spoofed @username (leave blank to keep yours).",
      default: storedData.username || "",
      onChange(v) {
        storedData.username = str(v).trim() || undefined;
        persistData();
        refreshAllUi();
      },
    },
    globalName: {
      type: "text",
      title: "Display name",
      description: "Spoofed global display name.",
      default: storedData.globalName || "",
      onChange(v) {
        storedData.globalName = str(v).trim() || undefined;
        persistData();
        refreshAllUi();
      },
    },
    bio: {
      type: "text",
      multiline: true,
      title: "Bio",
      description: "Custom profile bio.",
      default: storedData.bio || "",
      onChange(v) {
        storedData.bio = str(v);
        persistData();
        refreshAllUi();
      },
    },
    pronouns: {
      type: "text",
      title: "Pronouns",
      description: "Custom profile pronouns (e.g. they/them).",
      default: storedData.pronouns || "",
      onChange(v) {
        storedData.pronouns = str(v).trim();
        persistData();
        refreshAllUi();
      },
    },
    avatar: {
      type: "text",
      title: "Avatar URL or hash",
      description: "Discord CDN avatar URL or hash for your account (or full HTTPS URL in Larp preview).",
      default: storedData.avatar || "",
      onChange(v) {
        storedData.avatar = str(v).trim() || undefined;
        persistData();
        refreshAllUi();
      },
    },
    banner: {
      type: "text",
      title: "Banner URL or hash",
      description: "Discord CDN banner URL or hash (shown with Simulate Nitro).",
      default: storedData.banner || "",
      onChange(v) {
        storedData.banner = str(v).trim() || undefined;
        persistData();
        refreshAllUi();
      },
    },
    nitro: {
      type: "switch",
      title: "Simulate Nitro",
      description: "Enables Nitro badge, dual profile theme colors, and banner.",
      default: !!storedData.nitro,
      onChange(on) {
        storedData.nitro = !!on;
        persistData();
        refreshAllUi();
      },
    },
    nitroLevel: {
      type: "select",
      title: "Nitro tenure badge",
      options: nitroOptions,
      default: String(Number.isInteger(storedData.nitroLevel) && storedData.nitroLevel >= 0 ? storedData.nitroLevel : -1),
      onChange(v) {
        const n = Number(v);
        storedData.nitroLevel = Number.isInteger(n) ? n : -1;
        if (storedData.nitroLevel >= 0) storedData.nitro = true;
        persistData();
        refreshAllUi();
      },
    },
    boostMonths: {
      type: "select",
      title: "Server Boost badge",
      options: boostOptions,
      default: String(Number.isInteger(storedData.boostMonths) && storedData.boostMonths >= 0 ? storedData.boostMonths : -1),
      onChange(v) {
        const n = Number(v);
        storedData.boostMonths = Number.isInteger(n) ? n : -1;
        persistData();
        refreshAllUi();
      },
    },
    accentColor: {
      type: "text",
      title: "Profile color 1 (hex)",
      description: "Primary profile color, e.g. #5865f2.",
      default: formatHexColor(storedData.accentColor),
      onChange(v) {
        storedData.accentColor = parseHexColor(v);
        persistData();
        refreshAllUi();
      },
    },
    accentColor2: {
      type: "text",
      title: "Profile color 2 (hex, Nitro gradient)",
      description: "Secondary profile color, e.g. #eb459e.",
      default: formatHexColor(storedData.accentColor2),
      onChange(v) {
        storedData.accentColor2 = parseHexColor(v);
        persistData();
        refreshAllUi();
      },
    },
    officialBadges: {
      type: "multiselect",
      title: "Official Discord badges",
      description: "Pick any official profile badges to display.",
      options: BADGES.map(b => ({ value: b.id, label: b.label })),
      default: initialBadges,
      onChange(selected) {
        const list = Array.isArray(selected) ? selected : [];
        let flags = 0;
        for (const b of BADGES) {
          if (list.includes(b.id)) flags |= b.flag;
        }
        storedData.badgeFlags = flags;
        persistData();
        refreshAllUi();
      },
    },
    customBadges: {
      type: "multiselect",
      title: "Custom & legacy badges",
      description: "Quest, Orbs, Old username, and Gifting badges.",
      options: CUSTOM_BADGES.map(b => ({ value: b.id, label: b.label })),
      default: initialCustomBadges,
      onChange(selected) {
        storedData.customBadgeIds = Array.isArray(selected) ? [...selected] : [];
        persistData();
        refreshAllUi();
      },
    },
    oldName: {
      type: "text",
      title: "Old username tooltip",
      description: "Used by the Old username badge (e.g. User#0001).",
      default: storedData.oldName || "",
      onChange(v) {
        storedData.oldName = str(v).trim() || undefined;
        persistData();
        refreshAllUi();
      },
    },
    levelReached: {
      type: "number",
      title: "Gifting level reached",
      description: "Displayed in the Level reached badge tooltip.",
      default: Math.max(1, Number(storedData.levelReached) || 1),
      onChange(v) {
        storedData.levelReached = Math.max(1, Math.floor(Number(v) || 1));
        persistData();
        refreshAllUi();
      },
    },
    decorationAsset: {
      type: "select",
      title: "Avatar decoration",
      options: decoOptions,
      default: storedData.decorationAsset || "",
      onChange(v) {
        const id = str(v).trim();
        storedData.decorationAsset = id || undefined;
        storedData.decorationSkuId = id || undefined;
        persistData();
        if (id) void resolveCollectibleProduct(id, "dec").then(() => refreshAllUi());
        refreshAllUi();
      },
    },
    profileEffectId: {
      type: "select",
      title: "Profile effect",
      options: effectOptions,
      default: storedData.profileEffectId || "",
      onChange(v) {
        const id = str(v).trim();
        storedData.profileEffectId = id || undefined;
        if (!id) storedData.profileEffect = null;
        persistData();
        if (id) void resolveCollectibleProduct(id, "fx").then(() => refreshAllUi());
        refreshAllUi();
      },
    },
    createdAt: {
      type: "text",
      title: "Account creation date (YYYY-MM-DD)",
      description: "Local creation date preview shown in Larp profile tab.",
      default: storedData.createdAt || "",
      onChange(v) {
        storedData.createdAt = str(v).trim() || undefined;
        persistData();
        refreshAllUi();
      },
    },
    email: {
      type: "text",
      title: "Email (local display)",
      description: "Shown masked in Larp preview.",
      default: storedData.email || "",
      onChange(v) {
        storedData.email = str(v).trim() || undefined;
        persistData();
        refreshAllUi();
      },
    },
    phone: {
      type: "text",
      title: "Phone (local display)",
      description: "Shown masked in Larp preview.",
      default: storedData.phone || "",
      onChange(v) {
        storedData.phone = str(v).trim() || undefined;
        persistData();
        refreshAllUi();
      },
    },
    overrideServerNick: {
      type: "switch",
      title: "Spoof server nicknames",
      description: "Also apply your spoofed display name as your server nickname.",
      default: true,
      onChange() {
        refreshAllUi();
      },
    },
    showHeaderButton: {
      type: "switch",
      title: "Show header button",
      description: "Quick Larp Editor button in the chat header.",
      default: true,
      onChange(on) {
        syncHeaderButton(!!on);
      },
    },
    savePreset: {
      type: "button",
      title: "Save current as preset",
      description: "Save this Larp configuration into your Saved Profiles list.",
      onPress() {
        const name = saveCurrentAsPreset();
        ui.toast(`Saved preset "${name}".`);
        syncSettingsNotice();
      },
    },
    resetProfile: {
      type: "button",
      title: "Reset Larp profile",
      description: "Clear all spoofed fields for the active account.",
      onPress() {
        resetProfile();
      },
    },
  };
}

function syncSettingsNotice() {
  if (unloaded) return;
  try {
    S = phoenix.settings.define(buildSettingsSchema());
  } catch (err) {
    log.debug(`${TAG} settings.define skipped: ${err?.message || err}`);
  }
}

function syncSettingsFromState() {
  // Re-define first so notice & defaults match, then update switch/select proxies
  // (text/multiselect/number are getter-only on mobile, so never assign to them).
  syncSettingsNotice();
  if (!S) return;
  try { S.enabled = !!isEnabled; } catch { }
  try { S.nitro = !!storedData.nitro; } catch { }
  try {
    S.nitroLevel = String(Number.isInteger(storedData.nitroLevel) && storedData.nitroLevel >= 0 ? storedData.nitroLevel : -1);
  } catch { }
  try {
    S.boostMonths = String(Number.isInteger(storedData.boostMonths) && storedData.boostMonths >= 0 ? storedData.boostMonths : -1);
  } catch { }
  try {
    const decoId = str(storedData.decorationAsset);
    if (!decoId || AVATAR_DECORATIONS.some(d => d.id === decoId)) {
      S.decorationAsset = decoId;
    }
  } catch { }
  try {
    const fxId = str(storedData.profileEffectId);
    if (!fxId || PROFILE_EFFECTS.some(e => e.id === fxId)) {
      S.profileEffectId = fxId;
    }
  } catch { }
}

// ---------------------------------------------------------------------------
// Interactive Larp Board & Profile Tabs / Context Menus
// ---------------------------------------------------------------------------

function buildBoardSections() {
  const badges = buildBadges(storedData, []);
  const conns = formatFakeConnections(storedData.fakeConnections);
  const presetEntries = Object.entries(savedProfiles);

  const previewLines = [
    `Status: ${isEnabled ? (hasAnyCustomField(storedData) ? "Active (Client-side)" : "Enabled (No overrides yet)") : "Paused"}`,
    `Display Name: ${storedData.globalName || realUser?.global_name || "(unchanged)"}`,
    `Username: @${storedData.username || realUser?.username || "(unchanged)"}`,
    `Pronouns: ${storedData.pronouns || "(none)"}`,
    `Bio: ${storedData.bio || "(none)"}`,
    `Avatar: ${storedData.avatar || "(real)"}`,
    `Banner: ${storedData.banner || "(none)"}`,
    `Nitro: ${storedData.nitro ? (NITRO_LEVELS[storedData.nitroLevel >= 0 ? storedData.nitroLevel : 0]?.label || "On") : "Off"} · Boost: ${storedData.boostMonths >= 0 ? BOOST_LEVELS[storedData.boostMonths]?.label : "None"}`,
    `Decoration: ${AVATAR_DECORATIONS.find(d => d.id === storedData.decorationAsset)?.label || storedData.decorationAsset || "None"}`,
    `Profile Effect: ${PROFILE_EFFECTS.find(e => e.id === storedData.profileEffectId)?.label || storedData.profileEffectId || "None"}`,
  ];
  if (storedData.copiedUserId) previewLines.push(`Imported From: ${storedData.copiedUserId}`);
  if (storedData.createdAt) previewLines.push(`Created At: ${storedData.createdAt}`);
  if (storedData.email || storedData.phone) {
    previewLines.push(`Local Contact: ${[maskEmail(storedData.email), maskPhone(storedData.phone)].filter(Boolean).join(" · ")}`);
  }

  const badgeLines = badges.length
    ? badges.map(b => `• ${b.description || b.id}`).join("\n")
    : "No spoofed badges selected.";

  const connLines = conns.length
    ? conns.map(c => `• ${c.type}: ${c.name} (${c.url})`).join("\n")
    : "No fake connections added. Use /larp connect <platform> <name> to add one.";

  const presetLines = presetEntries.length
    ? presetEntries.map(([, p]) => `• ${p.name}${p.data?.username ? ` (@${p.data.username})` : ""}`).join("\n")
    : "No saved presets yet.";

  const sections = [
    { type: "text", title: "Larp Profile Preview", text: previewLines.join("\n") },
    {
      type: "buttons",
      title: "Quick Actions",
      buttons: [
        {
          label: isEnabled ? "Pause Larp" : "Enable Larp",
          onPress() {
            isEnabled = !isEnabled;
            persistData();
            syncSettingsFromState();
            refreshAllUi(isEnabled ? "Larp enabled." : "Larp paused.");
          },
        },
        {
          label: storedData.nitro ? "Nitro: ON" : "Nitro: OFF",
          onPress() {
            storedData.nitro = !storedData.nitro;
            persistData();
            syncSettingsFromState();
            refreshAllUi();
          },
        },
        {
          label: "Cycle Nitro Tier",
          onPress() {
            const cur = Number.isInteger(storedData.nitroLevel) ? storedData.nitroLevel : -1;
            const next = cur + 1 >= NITRO_LEVELS.length ? -1 : cur + 1;
            storedData.nitroLevel = next;
            if (next >= 0) storedData.nitro = true;
            persistData();
            syncSettingsFromState();
            refreshAllUi();
          },
        },
        {
          label: "Cycle Boost Tier",
          onPress() {
            const cur = Number.isInteger(storedData.boostMonths) ? storedData.boostMonths : -1;
            storedData.boostMonths = cur + 1 >= BOOST_LEVELS.length ? -1 : cur + 1;
            persistData();
            syncSettingsFromState();
            refreshAllUi();
          },
        },
        {
          label: "Save Preset",
          onPress() {
            const name = saveCurrentAsPreset();
            ui.toast(`Saved preset "${name}".`);
            redrawBoard();
          },
        },
        {
          label: "Reset Larp",
          danger: true,
          onPress() {
            resetProfile();
          },
        },
      ],
    },
    { type: "text", title: `Badges (${badges.length})`, text: badgeLines },
    { type: "text", title: `Connections (${conns.length})`, text: connLines },
    { type: "text", title: `Saved Presets (${presetEntries.length})`, text: presetLines },
  ];

  if (presetEntries.length) {
    sections.push({
      type: "buttons",
      title: "Load Saved Preset",
      buttons: presetEntries.slice(0, 6).map(([key, p]) => ({
        label: `Load: ${p.name}`,
        onPress() {
          loadPreset(key);
        },
      })),
    });
  }

  return sections;
}

function redrawBoard() {
  if (!boardOpen || !boardPage) return;
  try {
    if (typeof boardPage.update === "function") {
      boardPage.update({ title: "Larp Profile Editor", sections: buildBoardSections() });
      return;
    }
    boardPage.close?.();
    boardPage = ui.openPage({ title: "Larp Profile Editor", sections: buildBoardSections() });
  } catch {
    boardOpen = false;
    boardPage = null;
  }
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
      log.debug(`${TAG} showSheet failed, trying choose: ${err?.message || err}`);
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
      const res = await ui.choose({ title, options });
      viewTreeUnavailable = false;
      return res;
    }
  }
  throw new Error("no sheet UI available on this screen");
}

async function pickDecorationSheet(depth, seq) {
  const choices = [
    { label: "Clear decoration", value: "" },
    ...AVATAR_DECORATIONS.slice(0, 12).map(d => ({
      label: `${storedData.decorationAsset === d.id ? "✓ " : ""}${d.label}`,
      value: d.id,
    })),
    { label: "← Back to Larp Editor", back: true },
  ];
  const idx = await presentSheet({
    title: "Avatar Decoration",
    text: `Current: ${AVATAR_DECORATIONS.find(d => d.id === storedData.decorationAsset)?.label || storedData.decorationAsset || "None"}`,
    options: choices.map(c => c.label),
  });
  if (seq !== sheetSeq || typeof idx !== "number" || idx < 0 || !choices[idx]) return false;
  const picked = choices[idx];
  if (!picked.back) {
    applyFieldSet("decoration", picked.value || "clear");
  }
  if (depth < 8) return openMobileSheetEditor({ depth: depth + 1, seq });
  return true;
}

async function pickEffectSheet(depth, seq) {
  const choices = [
    { label: "Clear profile effect", value: "" },
    ...PROFILE_EFFECTS.slice(0, 12).map(fx => ({
      label: `${storedData.profileEffectId === fx.id ? "✓ " : ""}${fx.label}`,
      value: fx.id,
    })),
    { label: "← Back to Larp Editor", back: true },
  ];
  const idx = await presentSheet({
    title: "Profile Effect",
    text: `Current: ${PROFILE_EFFECTS.find(e => e.id === storedData.profileEffectId)?.label || storedData.profileEffectId || "None"}`,
    options: choices.map(c => c.label),
  });
  if (seq !== sheetSeq || typeof idx !== "number" || idx < 0 || !choices[idx]) return false;
  const picked = choices[idx];
  if (!picked.back) {
    applyFieldSet("effect", picked.value || "clear");
  }
  if (depth < 8) return openMobileSheetEditor({ depth: depth + 1, seq });
  return true;
}

async function toggleBadgesSheet(depth, seq) {
  const curFlags = Number(storedData.badgeFlags) || 0;
  const curCustom = new Set(Array.isArray(storedData.customBadgeIds) ? storedData.customBadgeIds : []);
  const quickBadges = [
    ...BADGES.slice(0, 8).map(b => ({
      type: "official",
      item: b,
      label: `${(curFlags & b.flag) ? "✓ " : ""}${b.label}`,
    })),
    ...CUSTOM_BADGES.slice(0, 4).map(c => ({
      type: "custom",
      item: c,
      label: `${curCustom.has(c.id) ? "✓ " : ""}${c.label}`,
    })),
    { type: "back", label: "← Back to Larp Editor" },
  ];
  const idx = await presentSheet({
    title: "Quick Badges",
    text: "Tap any badge to toggle it on your local profile.",
    options: quickBadges.map(x => x.label),
  });
  if (seq !== sheetSeq || typeof idx !== "number" || idx < 0 || !quickBadges[idx]) return false;
  const picked = quickBadges[idx];
  if (picked.type === "official") {
    storedData.badgeFlags = (curFlags & picked.item.flag)
      ? (curFlags & ~picked.item.flag)
      : (curFlags | picked.item.flag);
    isEnabled = true;
    persistData();
    syncSettingsFromState();
    refreshAllUi();
  } else if (picked.type === "custom") {
    if (curCustom.has(picked.item.id)) curCustom.delete(picked.item.id);
    else curCustom.add(picked.item.id);
    storedData.customBadgeIds = [...curCustom];
    isEnabled = true;
    persistData();
    syncSettingsFromState();
    refreshAllUi();
  } else {
    if (depth < 8) return openMobileSheetEditor({ depth: depth + 1, seq });
    return true;
  }
  if (depth < 10) return toggleBadgesSheet(depth + 1, seq);
  return true;
}

async function pickPresetSheet(depth, seq) {
  const presetEntries = Object.entries(savedProfiles);
  const choices = [
    ...presetEntries.slice(0, 10).map(([k, p]) => ({ key: k, label: `Load: ${p.name}` })),
    { back: true, label: "← Back to Larp Editor" },
  ];
  const idx = await presentSheet({
    title: "Saved Larp Presets",
    text: presetEntries.length ? `${presetEntries.length} saved profile preset(s).` : "No saved presets yet.",
    options: choices.map(c => c.label),
  });
  if (seq !== sheetSeq || typeof idx !== "number" || idx < 0 || !choices[idx]) return false;
  const picked = choices[idx];
  if (picked.key) loadPreset(picked.key);
  if (depth < 8) return openMobileSheetEditor({ depth: depth + 1, seq });
  return true;
}

async function openMobileSheetEditor({ depth = 0, seq = null, fromSettings = false } = {}) {
  if (depth === 0) seq = ++sheetSeq;
  if (typeof ui.showSheet !== "function" && typeof ui.choose !== "function") {
    viewTreeUnavailable = true;
    if (fromSettings) {
      settingsNote = "Editor sheet unavailable inside Settings; edit fields below or run /larp board in chat.";
    }
    syncSettingsNotice();
    return false;
  }

  const sections = buildBoardSections();
  const text = sections
    .filter(s => s.type === "text")
    .map(s => `${s.title}\n${s.text}`)
    .join("\n\n");

  const nitroLabel = storedData.nitro
    ? (NITRO_LEVELS[storedData.nitroLevel >= 0 ? storedData.nitroLevel : 0]?.label || "ON")
    : "OFF";
  const boostLabel = storedData.boostMonths >= 0 ? BOOST_LEVELS[storedData.boostMonths]?.label : "None";
  const presetCount = Object.keys(savedProfiles).length;

  const actions = [
    {
      label: isEnabled ? "Pause Larp" : "Enable Larp",
      reopen: true,
      run() {
        isEnabled = !isEnabled;
        persistData();
        syncSettingsFromState();
        refreshAllUi(isEnabled ? "Larp enabled." : "Larp paused.");
      },
    },
    {
      label: storedData.nitro ? "Turn Nitro OFF" : "Turn Nitro ON",
      reopen: true,
      run() {
        storedData.nitro = !storedData.nitro;
        persistData();
        syncSettingsFromState();
        refreshAllUi();
      },
    },
    {
      label: `Cycle Nitro Tier (${nitroLabel})`,
      reopen: true,
      run() {
        const cur = Number.isInteger(storedData.nitroLevel) ? storedData.nitroLevel : -1;
        const next = cur + 1 >= NITRO_LEVELS.length ? -1 : cur + 1;
        storedData.nitroLevel = next;
        if (next >= 0) storedData.nitro = true;
        persistData();
        syncSettingsFromState();
        refreshAllUi();
      },
    },
    {
      label: `Cycle Boost Tier (${boostLabel})`,
      reopen: true,
      run() {
        const cur = Number.isInteger(storedData.boostMonths) ? storedData.boostMonths : -1;
        storedData.boostMonths = cur + 1 >= BOOST_LEVELS.length ? -1 : cur + 1;
        persistData();
        syncSettingsFromState();
        refreshAllUi();
      },
    },
    ...(lastViewedUser && !isMe(lastViewedUser.id) ? [{
      label: `Import @${lastViewedUser.username || lastViewedUser.id}`,
      reopen: true,
      run: () => importUserProfile(lastViewedUser.id),
    }] : []),
    {
      label: "Pick Avatar Decoration",
      submenu: () => pickDecorationSheet(depth + 1, seq),
    },
    {
      label: "Pick Profile Effect",
      submenu: () => pickEffectSheet(depth + 1, seq),
    },
    {
      label: "Toggle Quick Badges",
      submenu: () => toggleBadgesSheet(depth + 1, seq),
    },
    {
      label: "Save Current Preset",
      reopen: true,
      run() {
        const name = saveCurrentAsPreset();
        ui.toast(`Saved preset "${name}".`);
      },
    },
    ...(presetCount ? [{
      label: `Load Saved Preset (${presetCount})`,
      submenu: () => pickPresetSheet(depth + 1, seq),
    }] : []),
    {
      label: { label: "Reset Larp Profile", danger: true },
      reopen: false,
      run() { resetProfile(); },
    },
  ];

  try {
    const idx = await presentSheet({
      title: "Larp Profile Editor",
      text,
      options: actions.map(a => a.label),
    });
    if (seq !== sheetSeq) return true;
    if (typeof idx !== "number" || idx < 0 || !actions[idx]) return true;
    const picked = actions[idx];
    if (picked.submenu) return await picked.submenu();
    await picked.run();
    if (picked.reopen && depth < 10 && seq === sheetSeq) {
      return await openMobileSheetEditor({ depth: depth + 1, seq, fromSettings });
    }
    return true;
  } catch (err) {
    viewTreeUnavailable = true;
    if (fromSettings || isViewTreeDown(err)) {
      settingsNote = "Editor sheet unavailable inside Settings; edit fields below or run /larp in chat.";
    }
    syncSettingsNotice();
    return false;
  }
}

async function openBoard({ fromSettings = false } = {}) {
  settingsNote = "";
  viewTreeUnavailable = false;
  await ensureIdentity();

  // On iOS and inside mobile Settings (rendered inside a modal/sheet), Sunbird
  // has no active root navigator and ui.openPage logs "no active navigator".
  if (phoenix.platform === "ios" || (MOBILE && fromSettings) || typeof ui.openPage !== "function") {
    return await openMobileSheetEditor({ fromSettings });
  }

  try {
    const handle = ui.openPage({ title: "Larp Profile Editor", sections: buildBoardSections() });
    if (handle) {
      boardPage = handle;
      boardOpen = true;
      return true;
    }
  } catch (err) {
    log.debug(`${TAG} openPage failed: ${err?.message || err}`);
  }

  return await openMobileSheetEditor({ fromSettings });
}

function syncHeaderButton(show = S ? S.showHeaderButton !== false : true) {
  if (headerButton) {
    try { headerButton(); } catch { }
    headerButton = null;
  }
  if (unloaded || !show || typeof ui.addHeaderButton !== "function") return;
  try {
    headerButton = ui.addHeaderButton({
      icon: ICON,
      label: isSpoofingActive() ? "Larp (Active)" : "Larp",
      tint: isSpoofingActive() ? TINT_ACTIVE : undefined,
      onPress() {
        void openBoard();
      },
    });
  } catch (err) {
    log.debug(`${TAG} addHeaderButton failed: ${err?.message || err}`);
  }
}

function updateHeaderButtonTint() {
  if (!headerButton || typeof headerButton.update !== "function") return;
  try {
    headerButton.update({
      label: isSpoofingActive() ? "Larp (Active)" : "Larp",
      tint: isSpoofingActive() ? TINT_ACTIVE : null,
    });
  } catch { }
}

function registerUiHooks() {
  if (typeof ui.addAccountButton === "function") {
    try {
      accountButton = ui.addAccountButton({
        icon: EDIT_SVG,
        label: "Larp Profile",
        tint: isSpoofingActive() ? TINT_ACTIVE : undefined,
        onPress() {
          void openBoard();
        },
      });
      removers.push(accountButton);
    } catch { }
  }

  if (typeof ui.addProfileSection === "function") {
    try {
      const sec = ui.addProfileSection({
        title: "Larp (Client-side)",
        render(ctx) {
          const targetId = ctx.userId || ctx.currentUserId;
          if (!isSpoofingActive() || !isMe(targetId)) return null;
          const parts = [];
          if (storedData.globalName || storedData.username) {
            parts.push(`${storedData.globalName || ""} (@${storedData.username || realUser?.username || ""})`.trim());
          }
          if (storedData.createdAt) parts.push(`Created ${storedData.createdAt}`);
          if (storedData.email) parts.push(`Email ${maskEmail(storedData.email)}`);
          if (storedData.phone) parts.push(`Phone ${maskPhone(storedData.phone)}`);
          if (storedData.copiedUserId) parts.push(`Imported from ${storedData.copiedUserId}`);
          return parts.length ? parts.join(" · ") : "Client-side profile spoofing active";
        },
      });
      removers.push(sec);
    } catch { }
  }

  if (typeof ui.addProfileTab === "function") {
    try {
      const tab = ui.addProfileTab({
        title: "Larp",
        async render(ctx) {
          const targetId = ctx.userId || ctx.currentUserId;
          lastProfileTabTargetId = targetId || null;
          if (!targetId) {
            return [{ type: "text", title: "Larp", text: "Open a user profile to inspect or import it." }];
          }
          if (isMe(targetId)) {
            const blocks = [];
            const avatar = displayAvatarUrl(storedData, realUser);
            const badges = buildBadges(storedData, []).map(b => badgeIconUrl(badgeHashFromIcon(b.icon)));
            const conns = formatFakeConnections(storedData.fakeConnections);
            blocks.push({
              type: "entry",
              avatar: avatar || undefined,
              title: storedData.globalName || realUser?.global_name || realUser?.username || "Your Profile",
              subtitle: `@${storedData.username || realUser?.username || "you"} · ${isSpoofingActive() ? "Active (Client-side)" : "Paused"}`,
              text: storedData.bio || "No custom bio set.",
              badges: badges.slice(0, 10),
              actions: [
                {
                  label: isEnabled ? "Pause Larp" : "Enable Larp",
                  onPress() {
                    isEnabled = !isEnabled;
                    persistData();
                    syncSettingsFromState();
                    refreshAllUi();
                    tab.update?.(targetId);
                  },
                },
                {
                  label: "Open Editor",
                  onPress() {
                    void openBoard();
                  },
                },
                {
                  label: "Reset",
                  danger: true,
                  onPress() {
                    resetProfile();
                    tab.update?.(targetId);
                  },
                },
              ],
            });
            if (storedData.pronouns || storedData.createdAt || storedData.email || storedData.phone) {
              const info = [
                storedData.pronouns ? `Pronouns: ${storedData.pronouns}` : null,
                storedData.createdAt ? `Created: ${storedData.createdAt}` : null,
                storedData.email ? `Email: ${maskEmail(storedData.email)}` : null,
                storedData.phone ? `Phone: ${maskPhone(storedData.phone)}` : null,
              ].filter(Boolean).join("\n");
              blocks.push({ type: "text", title: "Details", text: info });
            }
            if (conns.length) {
              blocks.push({
                type: "text",
                title: "Connections",
                text: conns.map(c => `${c.type}: ${c.name} — ${c.url}`).join("\n"),
              });
            }
            return blocks;
          }

          const isImported = isEnabled && storedData.copiedUserId === targetId;
          return [
            {
              type: "text",
              title: "Larp Profile Importer",
              text: isImported
                ? "You are currently spoofing this user's public profile locally."
                : "Import this user's public profile (name, bio, pronouns, colors, badges, decorations, effects, connections) into your local Larp preview.",
            },
            {
              type: "buttons",
              buttons: [
                {
                  label: "Import into Larp",
                  onPress() {
                    void importUserProfile(targetId).then(() => tab.update?.(targetId));
                  },
                },
                {
                  label: "Save Preset",
                  onPress() {
                    void saveUserProfilePreset(targetId);
                  },
                },
                ...(isImported
                  ? [{
                      label: "Remove Import",
                      danger: true,
                      onPress() {
                        resetProfile();
                        tab.update?.(targetId);
                      },
                    }]
                  : []),
              ],
            },
          ];
        },
      });
      profileTabHandle = tab;
      removers.push(tab);
    } catch { }
  }

  if (typeof ui.addMenuAction === "function") {
    try {
      removers.push(ui.addMenuAction({
        target: "user",
        label: "Import Profile into Larp",
        icon: ICON,
        visible(ctx) {
          return !!ctx.userId && !isMe(ctx.userId);
        },
        onPress(ctx) {
          if (ctx.userId) void importUserProfile(ctx.userId);
        },
      }));
      removers.push(ui.addMenuAction({
        target: "user",
        label: "Save Profile to Larp",
        icon: ICON,
        visible(ctx) {
          return !!ctx.userId && !isMe(ctx.userId);
        },
        onPress(ctx) {
          if (ctx.userId) void saveUserProfilePreset(ctx.userId);
        },
      }));
      removers.push(ui.addMenuAction({
        target: "user",
        label: "Remove Larp Import",
        icon: ICON,
        danger: true,
        visible(ctx) {
          return !!ctx.userId && isEnabled && storedData.copiedUserId === ctx.userId;
        },
        onPress() {
          resetProfile();
        },
      }));
    } catch { }
  }

  if (typeof ui.addMessageAction === "function") {
    try {
      removers.push(ui.addMessageAction({
        label: "Larp: Import Author",
        icon: ICON,
        visible(ctx) {
          const aid = ctx.message?.author?.id;
          return !!aid && !isMe(aid);
        },
        onPress(ctx) {
          const aid = ctx.message?.author?.id;
          if (aid) void importUserProfile(aid);
        },
      }));
      removers.push(ui.addMessageAction({
        label: "Larp: Save Author",
        icon: ICON,
        visible(ctx) {
          const aid = ctx.message?.author?.id;
          return !!aid && !isMe(aid);
        },
        onPress(ctx) {
          const aid = ctx.message?.author?.id;
          if (aid) void saveUserProfilePreset(aid);
        },
      }));
    } catch { }
  }
}

function refreshAllUi(toastMsg, { syncNotice = true } = {}) {
  if (syncNotice) syncSettingsNotice();
  updateHeaderButtonTint();
  try {
    accountButton?.update?.({ tint: isSpoofingActive() ? TINT_ACTIVE : null });
  } catch { }
  if (profileTabHandle && typeof profileTabHandle.update === "function") {
    try {
      const target = lastProfileTabTargetId || myId;
      if (target) profileTabHandle.update(target);
    } catch { }
  }
  redrawBoard();
  enqueueUserRefresh();
  enqueueMemberRefresh();
  if (toastMsg) {
    try { ui.toast(toastMsg); } catch { }
  }
}

// ---------------------------------------------------------------------------
// Gateway & Discord API Hooks
// ---------------------------------------------------------------------------

function registerGatewayHooks() {
  const gw = phoenix.gateway;
  if (!gw) return;

  if (gw.ready) {
    phoenix.hook(gw.ready, {
      before(payload) {
        if (payload?.user) captureRealUser(payload.user);
        captureRealMembersFromPayload(payload);
        if (isSpoofingActive()) {
          const patched = patchGenericGatewayPayload(payload);
          if (patched && patched !== payload) return patched;
          if (payload?.user) return { ...payload, user: patchUserObject(payload.user, true) };
        }
      },
      after(payload) {
        if (payload?.user && !realUser) captureRealUser(payload.user);
      },
    });
  }

  if (gw.userUpdate) {
    phoenix.hook(gw.userUpdate, {
      before(payload) {
        if (!payload || typeof payload !== "object") return;
        const isSynthetic = pendingSyntheticUserUpdates > 0 || (Date.now() - lastEnqueuedAt < 250);
        if (pendingSyntheticUserUpdates > 0) pendingSyntheticUserUpdates--;
        if (!isSynthetic) captureRealUser(payload);
        if (isSpoofingActive()) {
          return patchUserObject(payload, true);
        }
      },
    });
  }

  if (gw.messageCreate) {
    phoenix.hook(gw.messageCreate, {
      before(payload) {
        if (payload?.guild_id && payload?.member && isMe(payload?.author?.id)) {
          captureMemberRecord(payload.guild_id, payload.member);
        }
        const patched = patchMessageObject(payload);
        if (patched !== payload) return patched;
      },
    });
  }

  if (gw.messageUpdate) {
    phoenix.hook(gw.messageUpdate, {
      before(payload) {
        const patched = patchMessageObject(payload);
        if (patched !== payload) return patched;
      },
    });
  }

  const genericEvents = [
    "readySupplemental",
    "guildCreate",
    "guildMemberAdd",
    "guildMemberUpdate",
    "guildMembersChunk",
    "guildMemberListUpdate",
    "presenceUpdate",
    "presencesReplace",
    "threadMembersUpdate",
    "relationshipAdd",
    "relationshipUpdate",
  ];
  for (const name of genericEvents) {
    if (!gw[name]) continue;
    phoenix.hook(gw[name], {
      before(payload) {
        if (name === "guildMemberUpdate") {
          const isSynthetic = pendingSyntheticMemberUpdates > 0;
          if (isSynthetic) pendingSyntheticMemberUpdates--;
          else captureRealMembersFromPayload(payload);
        } else {
          captureRealMembersFromPayload(payload);
        }
        const patched = patchGenericGatewayPayload(payload);
        if (patched !== payload) return patched;
      },
    });
  }
}

function registerDiscordInterceptors() {
  if (!phoenix.discord?.onResponse) return;

  removers.push(phoenix.discord.onResponse(
    { method: "GET", pathPrefix: "/users/" },
    res => {
      if (res.status < 200 || res.status >= 300) return;
      const clean = res.path.split(/[?#]/)[0];

      if (clean === "/users/@me") {
        const data = res.json();
        if (!data || !data.id) return;
        captureRealUser(data);
        if (!isSpoofingActive()) return;
        return { body: patchUserObject(data, true) };
      }

      if (clean === "/users/@me/connections") {
        if (!isSpoofingActive() || !Array.isArray(storedData.fakeConnections)) return;
        return { body: formatFakeConnections(storedData.fakeConnections) };
      }

      const profileMatch = /^\/users\/(@me|\d+)\/profile$/.exec(clean);
      if (profileMatch) {
        const raw = res.json();
        if (!raw) return;
        if (profileMatch[1] === "@me" && !myId && raw.user?.id) {
          captureRealUser(raw.user);
        } else if (profileMatch[1] !== "@me" && raw.user?.id && !isMe(raw.user.id)) {
          lastViewedUser = {
            id: str(raw.user.id),
            username: str(raw.user.username),
            globalName: str(raw.user.global_name || raw.user.globalName),
          };
        }
        const patched = patchProfileResponse(raw, profileMatch[1]);
        if (patched !== raw) return { body: patched };
        return;
      }

      const badgesMatch = /^\/users\/(\d+)\/badges$/.exec(clean);
      if (badgesMatch) {
        const raw = res.json();
        const patched = patchBadgesEndpointResponse(raw, badgesMatch[1]);
        if (patched !== raw) return { body: patched };
        return;
      }

      const userMatch = /^\/users\/(\d+)$/.exec(clean);
      if (userMatch) {
        const raw = res.json();
        if (!raw) return;
        if (!isMe(userMatch[1])) {
          if (raw.id) {
            lastViewedUser = {
              id: str(raw.id),
              username: str(raw.username),
              globalName: str(raw.global_name || raw.globalName),
            };
          }
          return;
        }
        if (!isSpoofingActive()) return;
        return { body: patchUserObject(raw, false) };
      }
    }
  ));

  removers.push(phoenix.discord.onResponse(
    { method: "GET", pathPrefix: "/channels/" },
    res => {
      if (res.status < 200 || res.status >= 300 || !isSpoofingActive()) return;
      if (!res.path.includes("/messages")) return;
      const raw = res.json();
      if (Array.isArray(raw)) {
        let any = false;
        const next = raw.map(m => {
          const p = patchMessageObject(m);
          if (p !== m) any = true;
          return p;
        });
        if (any) return { body: next };
      } else if (raw && typeof raw === "object") {
        const p = patchMessageObject(raw);
        if (p !== raw) return { body: p };
      }
    }
  ));

  removers.push(phoenix.discord.onResponse(
    { method: "GET", pathPrefix: "/guilds/" },
    res => {
      if (res.status < 200 || res.status >= 300 || !isSpoofingActive()) return;
      if (!res.path.includes("/members")) return;
      const raw = res.json();
      if (Array.isArray(raw)) {
        let any = false;
        const next = raw.map(m => {
          const uid = m?.user?.id || m?.user_id;
          if (isMe(uid)) {
            any = true;
            return patchMemberObject(m, uid);
          }
          return m;
        });
        if (any) return { body: next };
      } else if (raw && typeof raw === "object" && isMe(raw.user?.id || raw.user_id)) {
        return { body: patchMemberObject(raw, raw.user?.id || raw.user_id) };
      }
    }
  ));
}

// ---------------------------------------------------------------------------
// Slash Command (/larp)
// ---------------------------------------------------------------------------

function applyFieldSet(field, rawValue) {
  const key = str(field).trim().toLowerCase();
  const val = str(rawValue).trim();
  const clear = val === "" || val.toLowerCase() === "none" || val.toLowerCase() === "clear";

  switch (key) {
    case "username":
      storedData.username = clear ? undefined : val;
      break;
    case "globalname":
    case "displayname":
      storedData.globalName = clear ? undefined : val;
      break;
    case "bio":
      storedData.bio = clear ? "" : val;
      break;
    case "pronouns":
      storedData.pronouns = clear ? "" : val;
      break;
    case "avatar":
      storedData.avatar = clear ? undefined : val;
      break;
    case "banner":
      storedData.banner = clear ? undefined : val;
      break;
    case "color1":
    case "accentcolor":
      storedData.accentColor = clear ? undefined : parseHexColor(val);
      break;
    case "color2":
    case "accentcolor2":
      storedData.accentColor2 = clear ? undefined : parseHexColor(val);
      break;
    case "createdat":
      storedData.createdAt = clear ? undefined : val;
      break;
    case "email":
      storedData.email = clear ? undefined : val;
      break;
    case "phone":
      storedData.phone = clear ? undefined : val;
      break;
    case "oldname":
      storedData.oldName = clear ? undefined : val;
      break;
    case "level":
    case "levelreached":
      storedData.levelReached = Math.max(1, parseInt(val, 10) || 1);
      break;
    case "nitro":
      storedData.nitro = val.toLowerCase() === "on" || val.toLowerCase() === "true" || val === "1";
      break;
    case "nitrotier": {
      const n = parseInt(val, 10);
      storedData.nitroLevel = Number.isInteger(n) && n >= 0 && n < NITRO_LEVELS.length ? n : -1;
      if (storedData.nitroLevel >= 0) storedData.nitro = true;
      break;
    }
    case "boosttier": {
      const n = parseInt(val, 10);
      storedData.boostMonths = Number.isInteger(n) && n >= 0 && n < BOOST_LEVELS.length ? n : -1;
      break;
    }
    case "decoration": {
      if (clear) {
        storedData.decorationAsset = undefined;
        storedData.decorationSkuId = undefined;
      } else {
        const match = AVATAR_DECORATIONS.find(d => d.id === val || d.label.toLowerCase() === val.toLowerCase());
        const id = match ? match.id : val;
        storedData.decorationAsset = id;
        storedData.decorationSkuId = id;
        void resolveCollectibleProduct(id, "dec").then(() => refreshAllUi());
      }
      break;
    }
    case "effect": {
      if (clear) {
        storedData.profileEffectId = undefined;
        storedData.profileEffect = null;
      } else {
        const match = PROFILE_EFFECTS.find(e => e.id === val || e.label.toLowerCase() === val.toLowerCase());
        const id = match ? match.id : val;
        storedData.profileEffectId = id;
        void resolveCollectibleProduct(id, "fx").then(() => refreshAllUi());
      }
      break;
    }
    default:
      return `Unknown field "${field}".`;
  }

  isEnabled = true;
  persistData();
  syncSettingsFromState();
  refreshAllUi();
  return `Updated ${key}${clear ? " (cleared)" : ` = ${val}`}.`;
}

function registerCommands() {
  if (!phoenix.commands?.register) return;
  removers.push(phoenix.commands.register({
    name: "larp",
    description: "Customize your local Larp profile preview",
    icon: ICON,
    subcommands: [
      { name: "board", description: "Open the Larp Profile Editor" },
      { name: "status", description: "Show current Larp profile summary" },
      { name: "toggle", description: "Turn Larp spoofing on or off" },
      {
        name: "set",
        description: "Set a profile field",
        options: [
          {
            name: "field",
            description: "Field to edit",
            type: "string",
            required: true,
            choices: [
              { name: "username", value: "username" },
              { name: "globalname", value: "globalname" },
              { name: "bio", value: "bio" },
              { name: "pronouns", value: "pronouns" },
              { name: "avatar", value: "avatar" },
              { name: "banner", value: "banner" },
              { name: "color1", value: "color1" },
              { name: "color2", value: "color2" },
              { name: "createdat", value: "createdat" },
              { name: "email", value: "email" },
              { name: "phone", value: "phone" },
              { name: "oldname", value: "oldname" },
              { name: "nitro", value: "nitro" },
              { name: "nitrotier", value: "nitrotier" },
              { name: "boosttier", value: "boosttier" },
              { name: "decoration", value: "decoration" },
              { name: "effect", value: "effect" },
            ],
          },
          { name: "value", description: "New value (or 'clear')", type: "string", required: true },
        ],
      },
      {
        name: "badge",
        description: "Add or remove a profile badge",
        options: [
          { name: "badge", description: "Badge name or id (e.g. staff, partner, quest, orbs)", type: "string", required: true },
          { name: "enabled", description: "Enable (true) or disable (false)", type: "boolean" },
        ],
      },
      {
        name: "connect",
        description: "Add or clear fake profile connections",
        options: [
          {
            name: "platform",
            description: "Platform or 'clear' to remove all",
            type: "string",
            required: true,
            choices: [
              ...CONNECTION_PLATFORMS.map(p => ({ name: p.label, value: p.value })),
              { name: "Clear all", value: "clear" },
            ],
          },
          { name: "name", description: "Account username or domain", type: "string" },
          { name: "url", description: "Optional custom https:// URL", type: "string" },
        ],
      },
      {
        name: "import",
        description: "Import another user's public profile into Larp",
        options: [
          { name: "user", description: "User to import", type: "user", required: true },
        ],
      },
      {
        name: "preset",
        description: "Save, load, list, or delete saved profiles",
        options: [
          {
            name: "action",
            description: "Preset action",
            type: "string",
            required: true,
            choices: [
              { name: "list", value: "list" },
              { name: "save", value: "save" },
              { name: "load", value: "load" },
              { name: "delete", value: "delete" },
            ],
          },
          { name: "name", description: "Preset name", type: "string" },
        ],
      },
      { name: "reset", description: "Clear all spoofed Larp fields" },
    ],
    async execute(args, ctx) {
      const sub = ctx.subcommand?.[0] || args.trim().split(/\s+/)[0] || "status";
      const opts = ctx.options || {};
      if (!myId && ctx.currentUserId) {
        myId = str(ctx.currentUserId);
        loadActiveAccountState();
        syncSettingsFromState();
      }

      if (sub === "board") {
        const opened = await openBoard();
        if (!opened) ctx.reply(buildSummaryLines().join("\n"));
        return;
      }

      if (sub === "status") {
        ctx.reply(buildSummaryLines().join("\n"));
        return;
      }

      if (sub === "toggle") {
        isEnabled = !isEnabled;
        persistData();
        syncSettingsFromState();
        refreshAllUi();
        ctx.reply(`Larp is now ${isEnabled ? "ON" : "PAUSED"}.`);
        return;
      }

      if (sub === "reset") {
        resetProfile();
        ctx.reply("Larp profile reset.");
        return;
      }

      if (sub === "set") {
        ctx.reply(applyFieldSet(opts.field, opts.value));
        return;
      }

      if (sub === "badge") {
        const rawBadge = str(opts.badge).trim().toLowerCase();
        const canonical = BADGE_KEY[rawBadge] || rawBadge;
        const official = BADGES.find(b => b.id === canonical || b.label.toLowerCase() === rawBadge);
        if (official) {
          const cur = Number(storedData.badgeFlags) || 0;
          const next = opts.enabled === undefined ? !(cur & official.flag) : !!opts.enabled;
          storedData.badgeFlags = next ? (cur | official.flag) : (cur & ~official.flag);
          isEnabled = true;
          persistData();
          syncSettingsFromState();
          refreshAllUi();
          ctx.reply(`${official.label}: ${next ? "ON" : "OFF"}.`);
          return;
        }
        const custom = CUSTOM_BADGES.find(b => b.id === canonical || b.apiId === canonical || b.label.toLowerCase() === rawBadge);
        if (custom) {
          const set = new Set(Array.isArray(storedData.customBadgeIds) ? storedData.customBadgeIds : []);
          const next = opts.enabled === undefined ? !set.has(custom.id) : !!opts.enabled;
          if (next) set.add(custom.id);
          else set.delete(custom.id);
          storedData.customBadgeIds = [...set];
          isEnabled = true;
          persistData();
          syncSettingsFromState();
          refreshAllUi();
          ctx.reply(`${custom.label}: ${next ? "ON" : "OFF"}.`);
          return;
        }
        ctx.reply(`Unknown badge "${opts.badge}".`);
        return;
      }

      if (sub === "connect") {
        const platform = str(opts.platform).trim().toLowerCase();
        if (platform === "clear") {
          storedData.fakeConnections = [];
          persistData();
          refreshAllUi();
          ctx.reply("Cleared all fake connections.");
          return;
        }
        const name = str(opts.name).trim();
        const url = validateHttpsUrl(opts.url);
        if (!name) {
          ctx.reply("Provide an account name.");
          return;
        }
        const entry = {
          id: `${Date.now()}-${(storedData.fakeConnections || []).length}`,
          platform,
          name,
          ...(url ? { url } : {}),
        };
        if (!getConnectionUrl(entry)) {
          ctx.reply("Invalid platform or HTTPS URL.");
          return;
        }
        storedData.fakeConnections = [...(storedData.fakeConnections || []), entry];
        isEnabled = true;
        persistData();
        refreshAllUi();
        ctx.reply(`Added ${platform} connection "${name}".`);
        return;
      }

      if (sub === "import") {
        const target = str(opts.user).replace(/[<@!>]/g, "").trim();
        if (!target) {
          ctx.reply("Provide a user to import.");
          return;
        }
        const ok = await importUserProfile(target);
        ctx.reply(ok ? `Imported profile ${target} into Larp.` : `Could not import user ${target}.`);
        return;
      }

      if (sub === "preset") {
        const action = str(opts.action).trim().toLowerCase();
        const name = str(opts.name).trim();
        if (action === "list") {
          const items = Object.values(savedProfiles);
          ctx.reply(items.length ? items.map(p => `• ${p.name}`).join("\n") : "No saved presets.");
          return;
        }
        if (action === "save") {
          const savedName = saveCurrentAsPreset(name);
          ctx.reply(`Saved preset "${savedName}".`);
          return;
        }
        if (action === "load") {
          const loaded = loadPreset(name);
          ctx.reply(loaded ? `Loaded preset "${loaded.name}".` : `Preset "${name}" not found.`);
          return;
        }
        if (action === "delete") {
          const found = Object.entries(savedProfiles).find(([k, v]) => k === name || str(v?.name).toLowerCase() === name.toLowerCase());
          if (!found) {
            ctx.reply(`Preset "${name}" not found.`);
            return;
          }
          delete savedProfiles[found[0]];
          persistSavedProfiles();
          syncSettingsNotice();
          ctx.reply(`Deleted preset "${found[1].name}".`);
          return;
        }
      }

      ctx.reply(buildSummaryLines().join("\n"));
    },
  }));
}

// ---------------------------------------------------------------------------
// Initialization & Unload
// ---------------------------------------------------------------------------

async function ensureIdentity({ fetchRemote = false } = {}) {
  if (myId && realUser) return true;
  try {
    const me = await phoenix.discord?.me?.();
    if (me && me.id) {
      captureRealUser(me);
      if (storedData.decorationAsset && /^\d+$/.test(storedData.decorationAsset)) {
        void resolveCollectibleProduct(storedData.decorationAsset, "dec").then(() => refreshAllUi());
      }
      if (storedData.profileEffectId && /^\d+$/.test(storedData.profileEffectId)) {
        void resolveCollectibleProduct(storedData.profileEffectId, "fx").then(() => refreshAllUi());
      }
      if (isSpoofingActive()) enqueueUserRefresh();
      return true;
    }
  } catch {
    // Wait for /users/@me fallback or READY
  }
  if (fetchRemote && typeof phoenix.discord?.get === "function") {
    try {
      const res = await phoenix.discord.get("/users/@me", {});
      if (res?.ok && typeof res.json === "function") {
        const me = await res.json();
        if (me && me.id) {
          captureRealUser(me);
          if (isSpoofingActive()) {
            enqueueUserRefresh();
            enqueueMemberRefresh();
          }
          return true;
        }
      }
    } catch {
      // Session not initialized yet
    }
  }
  return !!myId;
}

async function boot() {
  loadActiveAccountState();
  syncSettingsFromState();
  registerGatewayHooks();
  registerDiscordInterceptors();
  registerUiHooks();
  registerCommands();
  syncHeaderButton();

  // Push spoofed user synchronously at boot using persisted identity so startup/refresh never flashes real name
  if (myId && isSpoofingActive()) {
    enqueueUserRefresh();
  }

  if (typeof phoenix.onAccountSwitch === "function") {
    phoenix.onAccountSwitch(userId => {
      myId = userId ? String(userId) : null;
      realUser = myId && lastRealUsers[myId] ? deepClone(lastRealUsers[myId]) : null;
      if (myId) saveStoreValue(STORE_LAST_UID, myId);
      loadActiveAccountState();
      syncSettingsFromState();
      refreshAllUi();
      void ensureIdentity({ fetchRemote: true });
    });
  }

  phoenix.onUnload(() => {
    unloaded = true;
    sheetSeq++;
    boardOpen = false;
    try { boardPage?.close?.(); } catch { }
    boardPage = null;
    profileTabHandle = null;
    if (headerButton) {
      try { headerButton(); } catch { }
      headerButton = null;
    }
    while (removers.length) {
      const fn = removers.pop();
      try { if (typeof fn === "function") fn(); } catch { }
    }
    const isHotSwap = typeof phoenix.__isAutoloadSwap === "function" && phoenix.__isAutoloadSwap();
    if (!isHotSwap && realUser && phoenix.gateway?.userUpdate) {
      try { phoenix.gateway.enqueue(phoenix.gateway.userUpdate, deepClone(realUser)); } catch { }
    }
  });

  await ensureIdentity({ fetchRemote: true });
  if (!myId && !unloaded && typeof phoenix.sleep === "function") {
    void (async () => {
      for (let i = 0; i < 4 && !myId && !unloaded; i++) {
        await phoenix.sleep(3000);
        if (unloaded || myId) break;
        await ensureIdentity({ fetchRemote: true });
      }
    })();
  }

  log.info(`${TAG} loaded v${VERSION} on ${phoenix.platform}`);
}

void boot();
