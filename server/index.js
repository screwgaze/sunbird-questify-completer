"use strict";

const http = require("http");
const fs = require("fs");
const path = require("path");
const { execFile } = require("child_process");

const {
  ROOT_DIR,
  WEB_DIR,
  TEST_DIR,
  HOST,
  PORT,
  HOSTED_PLUGIN_ROUTES,
  PLUGINS,
} = require("./config");
const { buildDistBundle, readPluginByName } = require("./metadata");
const { getSandbox, resetSandbox } = require("./sandbox");

const STATIC_WEB_ROUTES = {
  "/": { file: path.join(WEB_DIR, "index.html"), type: "text/html; charset=utf-8" },
  "/index.html": { file: path.join(WEB_DIR, "index.html"), type: "text/html; charset=utf-8" },
  "/styles.css": { file: path.join(WEB_DIR, "styles.css"), type: "text/css; charset=utf-8" },
  "/sandbox-client.js": { file: path.join(WEB_DIR, "sandbox-client.js"), type: "application/javascript; charset=utf-8" },
  "/app.js": { file: path.join(WEB_DIR, "app.js"), type: "application/javascript; charset=utf-8" },
};

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    let raw = "";
    req.on("data", chunk => {
      raw += chunk;
      if (raw.length > 1e6) reject(new Error("Payload too large"));
    });
    req.on("end", () => {
      if (!raw) return resolve({});
      try { resolve(JSON.parse(raw)); }
      catch (err) { reject(err); }
    });
    req.on("error", reject);
  });
}

function sendJson(res, status, data, headOnly = false) {
  const body = JSON.stringify(data);
  res.writeHead(status, { "Content-Type": "application/json; charset=utf-8" });
  res.end(headOnly ? undefined : body);
}

function runTestScript(scriptPath, args) {
  return new Promise(resolve => {
    execFile(process.execPath, [scriptPath, ...args], { cwd: ROOT_DIR, timeout: 15000 }, (err, stdout, stderr) => {
      resolve({
        ok: !err,
        code: err ? err.code ?? 1 : 0,
        output: [stdout, stderr].filter(Boolean).join("\n"),
      });
    });
  });
}

const server = http.createServer(async (req, res) => {
  const urlPath = (req.url || "/").split("?")[0];
  const isHeadOrGet = req.method === "GET" || req.method === "HEAD";
  const headOnly = req.method === "HEAD";

  try {
    if (req.method === "OPTIONS") {
      res.writeHead(204, {
        "Access-Control-Allow-Origin": "*",
        "Access-Control-Allow-Methods": "GET, HEAD, POST, OPTIONS",
        "Access-Control-Allow-Headers": "Content-Type",
      });
      return res.end();
    }

    if (isHeadOrGet && STATIC_WEB_ROUTES[urlPath]) {
      const asset = STATIC_WEB_ROUTES[urlPath];
      const body = fs.readFileSync(asset.file, "utf8");
      res.writeHead(200, { "Content-Type": asset.type, "Cache-Control": "no-store" });
      return res.end(headOnly ? undefined : body);
    }

    if (isHeadOrGet && urlPath === "/health") {
      return sendJson(res, 200, { ok: true }, headOnly);
    }

    if (isHeadOrGet && HOSTED_PLUGIN_ROUTES[urlPath]) {
      const body = fs.readFileSync(HOSTED_PLUGIN_ROUTES[urlPath], "utf8");
      res.writeHead(200, {
        "Content-Type": "application/javascript; charset=utf-8",
        "Access-Control-Allow-Origin": "*",
        "Cache-Control": "no-store",
      });
      return res.end(headOnly ? undefined : body);
    }

    if (isHeadOrGet && (urlPath === "/external.json" || urlPath === "/dist/external.json")) {
      const { json } = buildDistBundle({ copyAssets: false });
      res.writeHead(200, {
        "Content-Type": "application/json; charset=utf-8",
        "Access-Control-Allow-Origin": "*",
        "Cache-Control": "no-store",
      });
      return res.end(headOnly ? undefined : json);
    }

    if (req.method === "GET" && urlPath === "/api/info") {
      const primary = readPluginByName("questify-completer");
      const pluginsMap = Object.fromEntries(
        PLUGINS.map(p => {
          const meta = readPluginByName(p.name);
          return [p.name, { header: meta.header, sha256: meta.sha256, bytes: meta.bytes, path: meta.relativePath }];
        })
      );
      return sendJson(res, 200, {
        header: primary.header,
        sha256: primary.sha256,
        bytes: primary.bytes,
        plugins: pluginsMap,
      });
    }

    if (req.method === "POST" && urlPath === "/api/test") {
      const questifyFile = readPluginByName("questify-completer").filePath;
      const larpFile = readPluginByName("larp").filePath;
      const results = await Promise.all([
        runTestScript(path.join(TEST_DIR, "harness.js"), [questifyFile]),
        runTestScript(path.join(TEST_DIR, "larp.test.js"), [larpFile]),
        runTestScript(path.join(TEST_DIR, "autoload.test.js"), []),
      ]);
      const failed = results.find(r => !r.ok);
      return sendJson(res, 200, {
        ok: !failed,
        code: failed ? failed.code : 0,
        output: results.map(r => r.output).filter(Boolean).join("\n"),
      });
    }

    if (req.method === "GET" && urlPath === "/api/sandbox/state") {
      const sb = await getSandbox();
      return sendJson(res, 200, sb.snapshot());
    }
    if (req.method === "POST" && urlPath === "/api/sandbox/reset") {
      const body = await readJsonBody(req);
      const sb = await resetSandbox(body.platform);
      return sendJson(res, 200, sb.snapshot());
    }
    if (req.method === "POST" && urlPath === "/api/sandbox/fetch") {
      const sb = await getSandbox();
      await sb.clientFetch();
      return sendJson(res, 200, sb.snapshot());
    }
    if (req.method === "POST" && urlPath === "/api/sandbox/advance") {
      const body = await readJsonBody(req);
      const sb = await getSandbox();
      await sb.advance(Math.min(Math.max(0, Number(body.ms) || 0), 3600e3));
      return sendJson(res, 200, sb.snapshot());
    }
    if (req.method === "POST" && urlPath === "/api/sandbox/setting") {
      const body = await readJsonBody(req);
      const sb = await getSandbox();
      await sb.updateSetting(String(body.key || ""), body.value);
      return sendJson(res, 200, sb.snapshot());
    }
    if (req.method === "POST" && urlPath === "/api/sandbox/board-press") {
      const body = await readJsonBody(req);
      const sb = await getSandbox();
      await sb.pressBoardButton(Number(body.sectionIndex), Number(body.buttonIndex));
      return sendJson(res, 200, sb.snapshot());
    }
    if (req.method === "POST" && urlPath === "/api/sandbox/command") {
      const body = await readJsonBody(req);
      const sb = await getSandbox();
      await sb.runCommand(String(body.sub || "status"), body.quest);
      return sendJson(res, 200, sb.snapshot());
    }

    sendJson(res, 404, { error: "Not found" });
  } catch (err) {
    sendJson(res, 500, { error: err?.message || String(err) });
  }
});

server.listen(PORT, HOST, () => {
  const addr = server.address();
  const actualPort = typeof addr === "object" && addr ? addr.port : PORT;
  console.log(`Sunbird Plugin Suite server listening on http://${HOST}:${actualPort}`);
});

module.exports = server;
