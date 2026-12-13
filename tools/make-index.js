// Builds dist/external.json, copies flat plugin assets into dist/, and optionally writes:
//   --notes : dist/release-notes.md
//   --pages : dist/pages/ (static GitHub Pages site combining web/ + dist/)
// Usage: node tools/make-index.js [--notes] [--pages]
"use strict";

const fs = require("fs");
const path = require("path");
const { DIST_DIR, WEB_DIR } = require("../server/config");
const { buildDistBundle, formatReleaseNotes } = require("../server/metadata");

const { catalog } = buildDistBundle({ copyAssets: true });

if (process.argv.includes("--notes")) {
  const notes = formatReleaseNotes(catalog);
  fs.writeFileSync(path.join(DIST_DIR, "release-notes.md"), notes);
  process.stdout.write(notes);
}

if (process.argv.includes("--pages")) {
  const pagesDir = path.join(DIST_DIR, "pages");
  fs.mkdirSync(pagesDir, { recursive: true });
  for (const name of fs.readdirSync(WEB_DIR)) {
    fs.copyFileSync(path.join(WEB_DIR, name), path.join(pagesDir, name));
  }
  fs.copyFileSync(path.join(DIST_DIR, "external.json"), path.join(pagesDir, "external.json"));
  for (const item of catalog) {
    fs.copyFileSync(item.def.filePath, path.join(pagesDir, item.def.assetName));
  }
  const primary = catalog.find(item => item.entry.name === "questify-completer");
  const infoPayload = {
    static: true,
    header: primary.header,
    sha256: primary.sha256,
    bytes: primary.bytes,
    plugins: Object.fromEntries(
      catalog.map(item => [
        item.entry.name,
        { header: item.header, sha256: item.sha256, bytes: item.bytes, path: item.def.relativePath },
      ])
    ),
  };
  fs.writeFileSync(path.join(pagesDir, "info.json"), JSON.stringify(infoPayload, null, 2) + "\n");
  console.log(`dist/pages -> assembled static site (${catalog.length} plugins + web/)`);
}

if (!process.argv.includes("--notes") && !process.argv.includes("--pages")) {
  for (const item of catalog) {
    console.log(`dist/external.json -> ${item.entry.name} v${item.version} (${item.sha256})`);
  }
}
