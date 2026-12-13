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

async function fetchText(url) {
  const res = await fetch(url, { cache: "no-store" });
  if (!res.ok) throw new Error(`HTTP ${res.status} loading ${url}`);
  return res.text();
}

let isBrowserMode = false;
let browserSandbox = null;
let cachedQuestifySource = null;
let readyPromise = null;
let activeDemoToken = 0;
let isDemoRunning = false;

async function ensureQuestifySource() {
  if (!cachedQuestifySource) {
    cachedQuestifySource = await fetchText("./questify-completer.js");
  }
  return cachedQuestifySource;
}

async function initBrowserSandbox(platform) {
  if (browserSandbox) {
    browserSandbox.dispose();
    browserSandbox = null;
  }
  const source = await ensureQuestifySource();
  browserSandbox = window.SunbirdSandboxClient.createBrowserSandbox(source, platform || "android");
  await browserSandbox.init();
  return browserSandbox.snapshot();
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

const sandboxApi = {
  async reset(platform) {
    const targetPlatform = platform || $("s-platform").value || "android";
    if (isBrowserMode) {
      return initBrowserSandbox(targetPlatform);
    }
    return req("./api/sandbox/reset", "POST", { platform: targetPlatform });
  },
  async fetch() {
    if (isBrowserMode) {
      await browserSandbox.clientFetch();
      return browserSandbox.snapshot();
    }
    return req("./api/sandbox/fetch", "POST");
  },
  async advance(ms) {
    if (isBrowserMode) {
      await browserSandbox.advance(ms);
      return browserSandbox.snapshot();
    }
    return req("./api/sandbox/advance", "POST", { ms });
  },
  async setting(key, value) {
    if (isBrowserMode) {
      await browserSandbox.updateSetting(key, value);
      return browserSandbox.snapshot();
    }
    return req("./api/sandbox/setting", "POST", { key, value });
  },
  async boardPress(sectionIndex, buttonIndex) {
    if (isBrowserMode) {
      await browserSandbox.pressBoardButton(sectionIndex, buttonIndex);
      return browserSandbox.snapshot();
    }
    return req("./api/sandbox/board-press", "POST", { sectionIndex, buttonIndex });
  },
  async command(sub, quest) {
    if (isBrowserMode) {
      await browserSandbox.runCommand(sub, quest);
      return browserSandbox.snapshot();
    }
    return req("./api/sandbox/command", "POST", { sub, quest });
  },
  async openHeaderBoard() {
    if (isBrowserMode) {
      await browserSandbox.pressHeaderButton();
      return browserSandbox.snapshot();
    }
    return req("./api/sandbox/command", "POST", { sub: "board" });
  },
  async runTests() {
    if (!isBrowserMode) {
      return req("./api/test", "POST");
    }
    return window.SunbirdSandboxClient.runBrowserVerification(fetchText);
  },
};

function stopDemo(hideBanner = false) {
  activeDemoToken++;
  if (isDemoRunning) {
    isDemoRunning = false;
    $("btn-demo").textContent = "Run Live Demo";
  }
  if (hideBanner) {
    $("demo-banner").hidden = true;
  }
}

async function runAction(fn, opts = {}) {
  if (!opts.keepDemo) stopDemo(false);
  if (readyPromise) await readyPromise;
  try {
    const state = await fn();
    if (state) render(state);
    return state;
  } catch (err) {
    $("logs-out").textContent = "Action error: " + (err?.message || String(err));
    return null;
  }
}

function render(state) {
  $("sim-now").textContent = state.now;
  $("hdr-btn").textContent = state.headerButton ? state.headerButton.label : "Quests";
  $("hdr-btn").disabled = !state.headerButton;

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
        btn.onclick = () => runAction(() => sandboxApi.boardPress(sec.index, b.index));
        wrap.appendChild(btn);
      }
      board.appendChild(wrap);
    }
  }

  if (state.lastCommandReply) {
    $("cmd-out").style.display = "block";
    $("cmd-out").textContent = state.lastCommandReply;
  } else {
    $("cmd-out").style.display = "none";
    $("cmd-out").textContent = "";
  }

  const lines = [];
  for (const r of state.requests || []) lines.push(r.at + "  " + r.method + " " + r.path);
  for (const l of state.logs || []) lines.push(l.at + "  [" + l.level + "] " + l.message);
  $("logs-out").textContent = lines.join("\n") || "Sandbox ready — toggle 'I understand the risk' or click Run Live Demo.";
}

function demoPause(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

function setDemoStatus(label, progress) {
  $("demo-banner").hidden = false;
  $("demo-step-label").textContent = label;
  $("demo-step-progress").textContent = progress;
}

async function runLiveDemo() {
  if (isDemoRunning) {
    stopDemo(false);
    setDemoStatus("Demo paused — click any sandbox button or Run Live Demo to restart.", "Stopped");
    return;
  }

  if (readyPromise) await readyPromise;

  const token = ++activeDemoToken;
  isDemoRunning = true;
  $("btn-demo").textContent = "Stop Demo";
  const alive = () => token === activeDemoToken;
  const activePlatform = $("s-platform").value || rootEl.dataset.platform || "android";

  const step = async (progress, label, fn, waitMs = 650) => {
    if (!alive()) return false;
    setDemoStatus(label, progress);
    const state = await fn();
    if (!alive()) return false;
    if (state) render(state);
    await demoPause(waitMs);
    return alive();
  };

  try {
    if (!(await step("1 / 5", "Resetting sandbox & checking initial locked state…", () => sandboxApi.reset(activePlatform), 550))) return;
    if (!(await step("2 / 5", "Flipping 'I understand the risk' ON and enabling Games & Activities…", async () => {
      await sandboxApi.setting("unlocked", true);
      return sandboxApi.setting("types", ["video", "activity", "play"]);
    }, 650))) return;
    if (!(await step("3 / 5", "Fetching active quests from /quests/@me…", () => sandboxApi.fetch(), 700))) return;
    if (!(await step("4 / 5", "Running /quests run & advancing simulated clock across video quests…", async () => {
      const s1 = await sandboxApi.command("run");
      if (s1) render(s1);
      await demoPause(450);
      if (!alive()) return null;
      const s2 = await sandboxApi.advance(30000);
      if (s2) render(s2);
      await demoPause(450);
      if (!alive()) return null;
      const s3 = await sandboxApi.advance(45000);
      if (s3) render(s3);
      await demoPause(450);
      if (!alive()) return null;
      return sandboxApi.advance(30000);
    }, 650))) return;
    if (!(await step("5 / 5", "Claiming finished quest rewards via /quests claim…", () => sandboxApi.command("claim"), 350))) return;

    if (alive()) {
      isDemoRunning = false;
      $("btn-demo").textContent = "Run Live Demo";
      setDemoStatus("Demo complete — click any quest button, switch Desktop/Mobile, or toggle settings above.", "Done");
    }
  } catch (err) {
    isDemoRunning = false;
    $("btn-demo").textContent = "Run Live Demo";
    setDemoStatus("Demo interrupted: " + (err?.message || String(err)), "Error");
  }
}

async function boot() {
  hydrateInstallUrls();
  const initialPlatform = rootEl.dataset.platform || "android";
  syncPlatformTabs(initialPlatform);

  const params = new URLSearchParams(window.location.search);
  const forceStatic = params.get("mode") === "static";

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

  if (info.static || forceStatic) {
    isBrowserMode = true;
    $("sandbox-mode-label").textContent = "Browser Sandbox";
    render(await initBrowserSandbox(initialPlatform));
    return;
  }

  try {
    const state = await req("./api/sandbox/state");
    isBrowserMode = false;
    $("sandbox-mode-label").textContent = "Live Sandbox";
    render(state);
  } catch {
    isBrowserMode = true;
    $("sandbox-mode-label").textContent = "Browser Sandbox";
    render(await initBrowserSandbox(initialPlatform));
  }
}

document.querySelectorAll(".tablist .tab[data-platform]").forEach(tab => {
  tab.onclick = () => {
    const plat = tab.dataset.platform;
    syncPlatformTabs(plat);
    runAction(() => sandboxApi.reset(plat), { keepDemo: false });
  };
});

$("hdr-btn").onclick = () => runAction(() => sandboxApi.openHeaderBoard());
$("btn-demo").onclick = () => runLiveDemo();
$("btn-fetch").onclick = () => runAction(() => sandboxApi.fetch());
$("btn-reset").onclick = () => {
  stopDemo(true);
  runAction(() => sandboxApi.reset());
};

document.querySelectorAll("button[data-adv]").forEach(b => {
  b.onclick = () => runAction(() => sandboxApi.advance(Number(b.dataset.adv)));
});
document.querySelectorAll("button[data-cmd]").forEach(b => {
  b.onclick = async () => {
    const sub = b.dataset.cmd;
    if (sub === "run" && !$("s-unlocked").checked) {
      const row = document.querySelector(".unlock-row");
      if (row) {
        row.classList.add("needs-unlock");
        setTimeout(() => row.classList.remove("needs-unlock"), 1500);
      }
    }
    await runAction(() => sandboxApi.command(sub));
  };
});

function syncTypes() {
  const types = ["video"];
  if ($("s-activity").checked) types.push("activity");
  if ($("s-play").checked) types.push("play");
  return types;
}

$("s-platform").onchange = e => runAction(() => sandboxApi.reset(e.target.value));
$("s-unlocked").onchange = e => runAction(() => sandboxApi.setting("unlocked", e.target.checked));
$("s-autoComplete").onchange = e => runAction(() => sandboxApi.setting("autoComplete", e.target.checked));
$("s-autoEnroll").onchange = e => runAction(() => sandboxApi.setting("autoEnroll", e.target.checked));
$("s-claim").onchange = e => runAction(() => sandboxApi.setting("claim", e.target.checked));
$("s-activity").onchange = () => runAction(() => sandboxApi.setting("types", syncTypes()));
$("s-play").onchange = () => runAction(() => sandboxApi.setting("types", syncTypes()));
$("s-videoPace").onchange = e => runAction(() => sandboxApi.setting("videoPace", e.target.value));

$("btn-test").onclick = async () => {
  if (readyPromise) await readyPromise;
  const btn = $("btn-test");
  btn.disabled = true;
  $("test-summary").textContent = isBrowserMode ? "Running in-browser verification…" : "Running test suite…";
  try {
    const res = await sandboxApi.runTests();
    $("test-summary").textContent = res.ok
      ? (isBrowserMode ? "All in-browser checks passed." : "All tests passed (exit 0).")
      : "Tests exited with code " + res.code;
    $("test-out").style.display = "block";
    $("test-out").textContent = res.output;
  } catch (err) {
    $("test-summary").textContent = "Verification failed: " + (err?.message || String(err));
  } finally {
    btn.disabled = false;
  }
};

readyPromise = boot().catch(err => {
  $("logs-out").textContent = "Failed to start sandbox: " + (err?.message || String(err));
});
