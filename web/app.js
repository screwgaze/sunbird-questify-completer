const $ = id => document.getElementById(id);

const PLATFORM_CAPS = {
  android: [
    ["Video Quests", "Native"],
    ["Game Heartbeats", "Electron UA + Super Props"],
    ["Activities", "OAuth + discordsays"],
    ["UI Mode", "Mobile Sheet"],
  ],
  ios: [
    ["Video Quests", "Native"],
    ["Game Heartbeats", "Electron UA + Exe Spoof"],
    ["Activities", "OAuth + discordsays"],
    ["UI Mode", "Interactive Sheet Fallback"],
  ],
  linux: [
    ["Video Quests", "Native"],
    ["Game Heartbeats", "Native + Spoof"],
    ["Activities", "OAuth + discordsays"],
    ["UI Mode", "Full Page + Panel"],
  ],
};

// Theme switcher matching sunbird.tools
const rootEl = document.documentElement;
$("theme").onclick = () => {
  const isDark = (rootEl.dataset.theme || "dark") === "dark";
  const next = isDark ? "light" : "dark";
  rootEl.dataset.theme = next;
  const metaTheme = document.querySelector('meta[name="theme-color"]');
  if (metaTheme) metaTheme.setAttribute("content", next === "light" ? "#f2f2f0" : "#08080a");
  try {
    localStorage.setItem("theme", next);
  } catch {}
};

// Install tab switcher
document.querySelectorAll(".seg-tab[data-install]").forEach(tab => {
  tab.onclick = () => {
    const target = tab.dataset.install;
    document.querySelectorAll(".seg-tab[data-install]").forEach(t => {
      t.setAttribute("aria-selected", t === tab ? "true" : "false");
    });
    document.querySelectorAll(".install-pane[data-pane]").forEach(pane => {
      pane.hidden = pane.dataset.pane !== target;
    });
  };
});

function resolveUrl(relPath) {
  return new URL(relPath.replace(/^\.\//, "").replace(/^\//, ""), window.location.href).href;
}

function hydrateInstallUrls() {
  $("url-questify-autoload").textContent = resolveUrl("questify-autoload.js");
  $("url-larp-autoload").textContent = resolveUrl("larp-autoload.js");
  $("url-external-json").textContent = resolveUrl("external.json");

  document.querySelectorAll(".copy-btn").forEach(btn => {
    const idleLabel = btn.textContent;
    btn.onclick = async () => {
      const text = btn.dataset.copyLiteral || resolveUrl(btn.dataset.copyPath);
      try {
        await navigator.clipboard.writeText(text);
        btn.textContent = "Copied!";
        setTimeout(() => { btn.textContent = idleLabel; }, 1200);
      } catch {
        btn.textContent = text;
      }
    };
  });
}

async function req(url, method = "GET", body) {
  const res = await fetch(url, {
    method,
    headers: body ? { "Content-Type": "application/json" } : {},
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

let isStaticMode = false;

function setInteractiveControlsEnabled(enabled) {
  for (const el of document.querySelectorAll("#btn-fetch, #btn-reset, #btn-test, button[data-adv], button[data-cmd], #s-platform, #s-unlocked, #s-autoComplete, #s-autoEnroll, #s-claim, #s-activity, #s-play, #s-videoPace")) {
    el.disabled = !enabled;
  }
}

function syncPlatformTabs(platform) {
  const normalized = ["android", "ios", "linux"].includes(platform) ? platform : "android";
  rootEl.dataset.platform = normalized;
  document.querySelectorAll(".tablist .tab[data-platform]").forEach(tab => {
    tab.setAttribute("aria-selected", tab.dataset.platform === normalized ? "true" : "false");
  });
  $("s-platform").value = normalized;

  const list = $("arch-list");
  if (list) {
    list.innerHTML = "";
    for (const [name, status] of PLATFORM_CAPS[normalized] || []) {
      const li = document.createElement("li");
      li.className = "arch ready";
      const s1 = document.createElement("span");
      s1.className = "arch-name";
      s1.textContent = name;
      const s2 = document.createElement("span");
      s2.className = "arch-status";
      s2.textContent = status;
      li.append(s1, s2);
      list.appendChild(li);
    }
  }
}

function render(state) {
  $("sim-now").textContent = state.now;
  $("hdr-btn").textContent = state.headerButton ? state.headerButton.label : "Hidden";

  syncPlatformTabs(state.platform || "android");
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
        btn.type = "button";
        btn.textContent = b.label;
        btn.className = b.danger ? "btn-danger" : "btn-secondary";
        btn.onclick = async () => render(await req("./api/sandbox/board-press", "POST", { sectionIndex: sec.index, buttonIndex: b.index }));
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
  $("logs-out").textContent = lines.join("\n") || "No requests yet.";
}

async function boot() {
  hydrateInstallUrls();
  syncPlatformTabs(rootEl.dataset.platform || "android");

  let info;
  try {
    info = await req("./api/info");
  } catch {
    info = await req("./info.json");
  }

  const qMeta = info.plugins?.["questify-completer"]?.header;
  const lMeta = info.plugins?.larp?.header;
  const qaMeta = info.plugins?.["questify-autoload"]?.header;
  const laMeta = info.plugins?.["larp-autoload"]?.header;

  if (qMeta) $("meta-questify").textContent = `v${qMeta.version} · ${qMeta.permissions}`;
  if (lMeta) $("meta-larp").textContent = `v${lMeta.version} · ${lMeta.permissions}`;
  if (qaMeta) $("meta-qa").textContent = `v${qaMeta.version}`;
  if (laMeta) $("meta-la").textContent = `v${laMeta.version}`;

  if (info.static) {
    isStaticMode = true;
    setInteractiveControlsEnabled(false);
    $("logs-out").textContent = "Static host mode (GitHub Pages). Auto-loaders, downloads, and external.json are active; run `npm start` locally for the interactive Node sandbox and test suite.";
    return;
  }

  try {
    render(await req("./api/sandbox/state"));
  } catch {
    isStaticMode = true;
    setInteractiveControlsEnabled(false);
    $("logs-out").textContent = "Sandbox API unavailable.";
  }
}

document.querySelectorAll(".tablist .tab[data-platform]").forEach(tab => {
  tab.onclick = async () => {
    const plat = tab.dataset.platform;
    syncPlatformTabs(plat);
    if (!isStaticMode) {
      render(await req("./api/sandbox/reset", "POST", { platform: plat }));
    }
  };
});

$("btn-fetch").onclick = async () => render(await req("./api/sandbox/fetch", "POST"));
$("btn-reset").onclick = async () => render(await req("./api/sandbox/reset", "POST"));
document.querySelectorAll("button[data-adv]").forEach(b => {
  b.onclick = async () => render(await req("./api/sandbox/advance", "POST", { ms: Number(b.dataset.adv) }));
});
document.querySelectorAll("button[data-cmd]").forEach(b => {
  b.onclick = async () => render(await req("./api/sandbox/command", "POST", { sub: b.dataset.cmd }));
});

function syncTypes() {
  const types = ["video"];
  if ($("s-activity").checked) types.push("activity");
  if ($("s-play").checked) types.push("play");
  return types;
}

$("s-platform").onchange = async e => render(await req("./api/sandbox/reset", "POST", { platform: e.target.value }));
$("s-unlocked").onchange = async e => render(await req("./api/sandbox/setting", "POST", { key: "unlocked", value: e.target.checked }));
$("s-autoComplete").onchange = async e => render(await req("./api/sandbox/setting", "POST", { key: "autoComplete", value: e.target.checked }));
$("s-autoEnroll").onchange = async e => render(await req("./api/sandbox/setting", "POST", { key: "autoEnroll", value: e.target.checked }));
$("s-claim").onchange = async e => render(await req("./api/sandbox/setting", "POST", { key: "claim", value: e.target.checked }));
$("s-activity").onchange = async () => render(await req("./api/sandbox/setting", "POST", { key: "types", value: syncTypes() }));
$("s-play").onchange = async () => render(await req("./api/sandbox/setting", "POST", { key: "types", value: syncTypes() }));
$("s-videoPace").onchange = async e => render(await req("./api/sandbox/setting", "POST", { key: "videoPace", value: e.target.value }));

$("btn-test").onclick = async () => {
  const btn = $("btn-test");
  btn.disabled = true;
  $("test-summary").textContent = "Running test suite…";
  try {
    const res = await req("./api/test", "POST");
    $("test-summary").textContent = res.ok ? "All tests passed (exit 0)." : "Tests exited with code " + res.code;
    $("test-out").style.display = "block";
    $("test-out").textContent = res.output;
  } finally {
    btn.disabled = false;
  }
};

boot();
