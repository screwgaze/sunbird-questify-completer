// Writes dist/external.json, the plugin index Sunbird reads when this repo is
// added as a plugin repository (it fetches releases/latest/download/external.json
// and downloads plugin JS files from beside it, checking the SHA-256).
// Usage: node tools/make-index.js
"use strict";
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

const root = path.join(__dirname, "..");

const PLUGINS = [
  {
    name: "questify-completer",
    file: "questify-completer.js",
    warning: "Vibecoded and unofficial. Completing quests with a plugin can get your Discord account warned or banned.",
  },
  {
    name: "larp",
    file: "larp.js",
  },
  {
    name: "questify-autoload",
    file: "questify-autoload.js",
    warning: "Live auto-loader: executes the latest questify-completer.js fetched from the configured website/GitHub URL.",
  },
  {
    name: "larp-autoload",
    file: "larp-autoload.js",
    warning: "Live auto-loader: executes the latest larp.js fetched from the configured website/GitHub URL.",
  },
];

function buildEntry(def) {
  const source = fs.readFileSync(path.join(root, def.file));
  const header = key => new RegExp(`^// @${key} (.+)$`, "m").exec(source.toString())?.[1]?.trim();
  const entry = {
    name: def.name,
    description: header("description") || "",
    sha256: crypto.createHash("sha256").update(source).digest("hex"),
  };
  if (def.warning) entry.warning = def.warning;
  return { entry, version: header("version") || "0.0.0" };
}

const built = PLUGINS.map(buildEntry);
const index = built.map(b => b.entry);

fs.mkdirSync(path.join(root, "dist"), { recursive: true });
fs.writeFileSync(path.join(root, "dist", "external.json"), JSON.stringify(index, null, 2) + "\n");
for (const b of built) {
  console.log(`dist/external.json -> ${b.entry.name} v${b.version} (${b.entry.sha256})`);
}
