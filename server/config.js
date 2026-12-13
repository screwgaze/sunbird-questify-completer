"use strict";

const path = require("path");

const ROOT_DIR = path.join(__dirname, "..");
const PLUGINS_DIR = path.join(ROOT_DIR, "plugins");
const AUTOLOADERS_DIR = path.join(PLUGINS_DIR, "autoloaders");
const WEB_DIR = path.join(ROOT_DIR, "web");
const TEST_DIR = path.join(ROOT_DIR, "test");
const DIST_DIR = path.join(ROOT_DIR, "dist");
const DIST_INDEX_PATH = path.join(DIST_DIR, "external.json");

const HOST = process.env.HOST || "0.0.0.0";
const PORT = process.env.PORT !== undefined && process.env.PORT !== "" ? Number(process.env.PORT) : 3000;

const GITHUB_REPO = "screwgaze/sunbird-questify-completer";

const VALID_PERMISSIONS = new Set([
  "gateway",
  "rewrite",
  "gateway-send",
  "discord",
  "discord-read",
  "discord-write",
  "http",
  "messages",
  "hooks",
  "native",
]);

const PLUGINS = [
  {
    name: "questify-completer",
    assetName: "questify-completer.js",
    relativePath: "plugins/questify-completer.js",
    filePath: path.join(PLUGINS_DIR, "questify-completer.js"),
    warning: "Vibecoded and unofficial. Completing quests with a plugin can get your Discord account warned or banned.",
  },
  {
    name: "larp",
    assetName: "larp.js",
    relativePath: "plugins/larp.js",
    filePath: path.join(PLUGINS_DIR, "larp.js"),
  },
  {
    name: "questify-autoload",
    assetName: "questify-autoload.js",
    relativePath: "plugins/autoloaders/questify-autoload.js",
    filePath: path.join(AUTOLOADERS_DIR, "questify-autoload.js"),
    warning: "Live auto-loader: executes the latest questify-completer.js fetched from the configured website/GitHub URL.",
  },
  {
    name: "larp-autoload",
    assetName: "larp-autoload.js",
    relativePath: "plugins/autoloaders/larp-autoload.js",
    filePath: path.join(AUTOLOADERS_DIR, "larp-autoload.js"),
    warning: "Live auto-loader: executes the latest larp.js fetched from the configured website/GitHub URL.",
  },
];

const HOSTED_PLUGIN_ROUTES = Object.fromEntries(
  PLUGINS.flatMap(p => [
    [`/${p.assetName}`, p.filePath],
    [`/dist/${p.assetName}`, p.filePath],
    [`/${p.relativePath}`, p.filePath],
  ])
);

module.exports = {
  ROOT_DIR,
  PLUGINS_DIR,
  AUTOLOADERS_DIR,
  WEB_DIR,
  TEST_DIR,
  DIST_DIR,
  DIST_INDEX_PATH,
  HOST,
  PORT,
  GITHUB_REPO,
  VALID_PERMISSIONS,
  PLUGINS,
  HOSTED_PLUGIN_ROUTES,
};
