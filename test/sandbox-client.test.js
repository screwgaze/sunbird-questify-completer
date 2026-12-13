"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const { ROOT_DIR, PLUGINS } = require("../server/config");
const { buildDistBundle } = require("../server/metadata");
const { createBrowserSandbox, runBrowserVerification } = require("../web/sandbox-client");

test("browser sandbox boots locked, unlocks via board or switch, completes quests, and claims rewards", async () => {
  const qSource = fs.readFileSync(path.join(ROOT_DIR, "plugins", "questify-completer.js"), "utf8");
  const sb = createBrowserSandbox(qSource, "android");
  await sb.init();

  let snap = sb.snapshot();
  assert.equal(snap.settings.unlocked, false);
  assert.equal(snap.boardOpen, true);
  assert.ok(snap.boardSections.some(s => s.type === "buttons" && s.buttons.some(b => /Unlock plugin/i.test(b.label))));

  // Unlock via clicking the board button directly
  const btnSec = snap.boardSections.find(s => s.type === "buttons");
  const unlockBtn = btnSec.buttons.find(b => /Unlock plugin/i.test(b.label));
  await sb.pressBoardButton(btnSec.index, unlockBtn.index);

  snap = sb.snapshot();
  assert.equal(snap.settings.unlocked, true);

  await sb.clientFetch();
  await sb.runCommand("run");
  await sb.advance(60000);
  await sb.advance(60000);

  snap = sb.snapshot();
  assert.ok(snap.boardSections.some(s => s.type === "text" && /Ready to claim|Watch Trailer/i.test(s.text)));

  await sb.runCommand("claim");
  assert.ok(sb.getServerQuests().get("q_video_1").user_status.claimed_at);
  sb.dispose();
});

test("browser verification runner validates all plugins and external catalog", async () => {
  const { json } = buildDistBundle({ copyAssets: false });
  const fileMap = {
    "./external.json": json,
  };
  for (const p of PLUGINS) {
    fileMap["./" + p.assetName] = fs.readFileSync(p.filePath, "utf8");
  }

  const res = await runBrowserVerification(async relPath => {
    if (!(relPath in fileMap)) throw new Error("Missing mocked file " + relPath);
    return fileMap[relPath];
  });

  assert.equal(res.ok, true);
  assert.match(res.output, /Questify Android sandbox completed video/);
  assert.match(res.output, /Larp plugin initializes/);
});
