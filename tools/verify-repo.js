// Verifies plugin headers, permissions, dist/external.json SHA-256 hashes,
// and live HTTP endpoints exposed by server/index.js.
// Usage: node tools/verify-repo.js
"use strict";

const assert = require("assert");
const fs = require("fs");
const http = require("http");
const path = require("path");
const { spawn } = require("child_process");

const {
  ROOT_DIR,
  DIST_INDEX_PATH,
  PLUGINS,
  VALID_PERMISSIONS,
} = require("../server/config");
const { readPluginFile } = require("../server/metadata");

function request(url, method = "GET") {
  return new Promise((resolve, reject) => {
    const req = http.request(url, { method }, res => {
      const chunks = [];
      res.on("data", c => chunks.push(c));
      res.on("end", () => {
        resolve({
          status: res.statusCode,
          headers: res.headers,
          body: Buffer.concat(chunks).toString("utf8"),
        });
      });
    });
    req.on("error", reject);
    req.end();
  });
}

async function waitForServer(child) {
  return new Promise((resolve, reject) => {
    let stdout = "";
    let stderr = "";
    const timer = setTimeout(() => {
      reject(new Error(`server startup timed out\nstdout: ${stdout}\nstderr: ${stderr}`));
    }, 8000);

    child.stdout.on("data", chunk => {
      stdout += chunk.toString();
      const match = /listening on http:\/\/[^:]+:(\d+)/.exec(stdout);
      if (match) {
        clearTimeout(timer);
        resolve(Number(match[1]));
      }
    });
    child.stderr.on("data", chunk => {
      stderr += chunk.toString();
    });
    child.once("exit", code => {
      clearTimeout(timer);
      reject(new Error(`server exited prematurely with code ${code}\nstderr: ${stderr}`));
    });
  });
}

(async () => {
  const pkg = JSON.parse(fs.readFileSync(path.join(ROOT_DIR, "package.json"), "utf8"));
  assert.ok(fs.existsSync(DIST_INDEX_PATH), "dist/external.json must exist (run npm run build)");
  const index = JSON.parse(fs.readFileSync(DIST_INDEX_PATH, "utf8"));
  assert.ok(Array.isArray(index) && index.length === PLUGINS.length, `dist/external.json must list ${PLUGINS.length} plugins`);

  for (const def of PLUGINS) {
    const meta = readPluginFile(def.filePath);
    const hdr = meta.header;
    assert.ok(hdr.description, `${def.relativePath}: missing @description`);
    assert.ok(/^\d+\.\d+\.\d+$/.test(hdr.version || ""), `${def.relativePath}: invalid @version`);
    assert.ok(hdr.author, `${def.relativePath}: missing @author`);
    assert.ok(hdr.permissions, `${def.relativePath}: missing @permissions`);
    for (const perm of hdr.permissions.split(/\s+/)) {
      assert.ok(VALID_PERMISSIONS.has(perm), `${def.relativePath}: unknown Sunbird permission '${perm}'`);
    }
    const entry = index.find(x => x.name === def.name);
    assert.ok(entry, `dist/external.json missing '${def.name}'`);
    assert.strictEqual(entry.sha256, meta.sha256, `dist/external.json SHA-256 mismatch for ${def.name}`);
    if (def.name === "questify-completer") {
      assert.strictEqual(pkg.version, hdr.version, "package.json version must match questify-completer.js @version");
    }
  }

  const child = spawn(process.execPath, [path.join(ROOT_DIR, "server", "index.js")], {
    cwd: ROOT_DIR,
    env: { ...process.env, PORT: "0" },
    stdio: ["ignore", "pipe", "pipe"],
  });

  try {
    const port = await waitForServer(child);
    const base = `http://127.0.0.1:${port}`;

    const health = await request(`${base}/health`);
    assert.strictEqual(health.status, 200);
    assert.strictEqual(JSON.parse(health.body).ok, true);

    const home = await request(`${base}/`);
    assert.strictEqual(home.status, 200);
    assert.ok(home.body.includes("/styles.css") && home.body.includes("/app.js"));

    for (const staticFile of ["/styles.css", "/sandbox-client.js", "/app.js"]) {
      const res = await request(`${base}${staticFile}`);
      assert.strictEqual(res.status, 200, `${staticFile} status`);
    }

    for (const jsonRoute of ["/external.json", "/dist/external.json"]) {
      const res = await request(`${base}${jsonRoute}`);
      assert.strictEqual(res.status, 200, `${jsonRoute} status`);
      assert.strictEqual(res.headers["access-control-allow-origin"], "*", `${jsonRoute} CORS`);
      assert.strictEqual(JSON.parse(res.body).length, PLUGINS.length, `${jsonRoute} count`);
    }

    for (const def of PLUGINS) {
      for (const route of [`/${def.assetName}`, `/dist/${def.assetName}`, `/${def.relativePath}`]) {
        const res = await request(`${base}${route}`);
        assert.strictEqual(res.status, 200, `GET ${route}`);
        assert.strictEqual(res.headers["access-control-allow-origin"], "*");
        assert.strictEqual(res.headers["cache-control"], "no-store");

        const head = await request(`${base}${route}`, "HEAD");
        assert.strictEqual(head.status, 200, `HEAD ${route}`);
        assert.strictEqual(head.body, "", `HEAD ${route} must have empty body`);
      }
    }

    const info = await request(`${base}/api/info`);
    assert.strictEqual(info.status, 200);
    const infoJson = JSON.parse(info.body);
    for (const def of PLUGINS) {
      assert.ok(infoJson.plugins[def.name], `/api/info missing ${def.name}`);
    }

    const sb = await request(`${base}/api/sandbox/state`);
    assert.strictEqual(sb.status, 200);
    assert.ok(JSON.parse(sb.body).boardSections.length >= 0);

    console.log(`PASS  repo headers, dist/external.json SHA-256, and all HTTP routes verified (port ${port})`);
  } finally {
    child.kill("SIGTERM");
  }
})().catch(err => {
  console.error("FAIL  verify-repo:", err);
  process.exit(1);
});
