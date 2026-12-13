// Builds dist/external.json, copies flat plugin assets into dist/, and optionally writes dist/release-notes.md.
// Usage: node tools/make-index.js [--notes]
"use strict";

const fs = require("fs");
const path = require("path");
const { DIST_DIR } = require("../server/config");
const { buildDistBundle, formatReleaseNotes } = require("../server/metadata");

const { catalog } = buildDistBundle({ copyAssets: true });

if (process.argv.includes("--notes")) {
  const notes = formatReleaseNotes(catalog);
  fs.writeFileSync(path.join(DIST_DIR, "release-notes.md"), notes);
  process.stdout.write(notes);
} else {
  for (const item of catalog) {
    console.log(`dist/external.json -> ${item.entry.name} v${item.version} (${item.sha256})`);
  }
}
