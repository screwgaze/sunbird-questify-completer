"use strict";

const crypto = require("crypto");
const fs = require("fs");
const path = require("path");
const { DIST_DIR, DIST_INDEX_PATH, GITHUB_REPO, PLUGINS } = require("./config");

function parseHeaders(sourceText) {
  const header = {};
  for (const raw of sourceText.split("\n")) {
    const line = raw.trim();
    if (!line) continue;
    if (!line.startsWith("//")) break;
    const tag = line.slice(2).trim();
    if (!tag.startsWith("@")) continue;
    const body = tag.slice(1);
    const i = body.indexOf(" ");
    header[i < 0 ? body : body.slice(0, i)] = i < 0 ? "" : body.slice(i + 1).trim();
  }
  return header;
}

function sha256(bufferOrString) {
  const buf = Buffer.isBuffer(bufferOrString) ? bufferOrString : Buffer.from(bufferOrString, "utf8");
  return crypto.createHash("sha256").update(buf).digest("hex");
}

function readPluginFile(filePath) {
  const buf = fs.readFileSync(filePath);
  const source = buf.toString("utf8");
  return {
    header: parseHeaders(source),
    sha256: sha256(buf),
    bytes: buf.length,
    source,
  };
}

function readPluginByName(name) {
  const def = PLUGINS.find(p => p.name === name);
  if (!def) throw new Error(`Unknown plugin: ${name}`);
  return { ...def, ...readPluginFile(def.filePath) };
}

function buildPluginCatalog() {
  return PLUGINS.map(def => {
    const meta = readPluginFile(def.filePath);
    const entry = {
      name: def.name,
      description: meta.header.description || "",
      sha256: meta.sha256,
    };
    if (def.warning) entry.warning = def.warning;
    return {
      def,
      entry,
      header: meta.header,
      version: meta.header.version || "0.0.0",
      bytes: meta.bytes,
      sha256: meta.sha256,
    };
  });
}

function buildDistBundle({ copyAssets = true } = {}) {
  const catalog = buildPluginCatalog();
  const index = catalog.map(item => item.entry);
  fs.mkdirSync(DIST_DIR, { recursive: true });
  const json = JSON.stringify(index, null, 2) + "\n";
  fs.writeFileSync(DIST_INDEX_PATH, json);

  if (copyAssets) {
    for (const item of catalog) {
      fs.copyFileSync(item.def.filePath, path.join(DIST_DIR, item.def.assetName));
    }
  }

  return { catalog, index, json };
}

function formatReleaseNotes(catalog) {
  const rows = catalog.map(b =>
    `| \`${b.entry.name}\` | \`v${b.version}\` | \`${b.def.assetName}\` | \`${b.sha256.slice(0, 12)}…\` |`
  );
  return [
    "## Sunbird Plugin Suite Release",
    "",
    "| Plugin | Version | Asset | SHA-256 |",
    "|---|---|---|---|",
    ...rows,
    "",
    "### Quick Install in Sunbird",
    `- **Plugin Repository:** \`${GITHUB_REPO}\``,
    "- **Live Auto-Loaders (no re-uploading needed):** install `questify-autoload.js` and `larp-autoload.js` from this release or the hosted website.",
    "",
  ].join("\n");
}

module.exports = {
  parseHeaders,
  sha256,
  readPluginFile,
  readPluginByName,
  buildPluginCatalog,
  buildDistBundle,
  formatReleaseNotes,
};
