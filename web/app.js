const $ = id => document.getElementById(id);

async function req(url, method = "GET", body) {
  const res = await fetch(url, {
    method,
    headers: body ? { "Content-Type": "application/json" } : {},
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

function setInteractiveControlsEnabled(enabled) {
  for (const el of document.querySelectorAll("#btn-fetch, #btn-reset, #btn-test, button[data-adv], button[data-cmd], #s-platform, #s-unlocked, #s-autoComplete, #s-autoEnroll, #s-claim, #s-activity, #s-play, #s-videoPace")) {
    el.disabled = !enabled;
  }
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
  let info;
  try {
    info = await req("./api/info");
  } catch {
    info = await req("./info.json");
  }

  $("ver").textContent = "v" + (info.header.version || "");
  $("ver-q").textContent = "v" + (info.header.version || "");
  $("ver-l").textContent = "v" + (info.plugins?.larp?.header?.version || "");
  $("ver-qa").textContent = "v" + (info.plugins?.["questify-autoload"]?.header?.version || "");
  $("ver-la").textContent = "v" + (info.plugins?.["larp-autoload"]?.header?.version || "");
  $("desc").textContent = info.header.description || "";
  $("perms").textContent = info.header.permissions || "";
  $("sha").textContent = info.sha256;

  document.querySelectorAll(".copy-btn").forEach(btn => {
    btn.onclick = async () => {
      const full = new URL(btn.dataset.copyPath.replace(/^\//, ""), window.location.href).href;
      try {
        await navigator.clipboard.writeText(full);
        btn.textContent = "Copied!";
        setTimeout(() => { btn.textContent = "Copy URL"; }, 1200);
      } catch {
        btn.textContent = full;
      }
    };
  });

  if (info.static) {
    setInteractiveControlsEnabled(false);
    $("logs-out").textContent = "Static hosting mode (GitHub Pages). All plugin downloads and external.json are active; run `npm start` locally for the interactive Node sandbox and test runner.";
    return;
  }

  try {
    render(await req("./api/sandbox/state"));
  } catch {
    setInteractiveControlsEnabled(false);
    $("logs-out").textContent = "Sandbox API unavailable on static host.";
  }
}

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
  $("test-summary").textContent = "Running test suite...";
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
