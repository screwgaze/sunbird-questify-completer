# Sunbird Plugins — Questify Completer & Larp

> [!WARNING]
> **Unofficial Sunbird plugins.** Tested against a mock Sunbird `phoenix` runtime and fake
> Discord servers, not endorsed by Discord, Sunbird, Equicord, or Illegalcord.
> **Using quest automation could get your Discord account warned or banned.** Read the
> code, use Questify Completer at your own risk, and keep **I understand the risk** off
> until you're ready.

Two [Sunbird](https://sunbird.tools/) plugins for **desktop and mobile (iOS & Android)** plus live auto-loaders so you never have to re-upload files when updates ship:

| Plugin | File | What it does |
|---|---|---|
| **Questify Completer** | `plugins/questify-completer.js` | Auto-completes Discord Video, PC/Console Game, and Activity quests with a Quests board, mobile sheet UI, inline Settings controls, Orb totals, ETAs, and `/quests`. |
| **Larp** | `plugins/larp.js` | Client-side Discord profile customizer & importer (username, display name, bio, pronouns, avatar, banner, theme colors, Nitro/Boost tenure, official/custom badges, decorations, effects, connections, presets, and `/larp`). |
| **Questify Auto-Loader** | `plugins/autoloaders/questify-autoload.js` | Install once — automatically loads the latest `questify-completer.js` from the website (with GitHub + offline cache fallback) on every launch. |
| **Larp Auto-Loader** | `plugins/autoloaders/larp-autoload.js` | Install once — automatically loads the latest `larp.js` from the website (with GitHub + offline cache fallback) on every launch. |

---

## Install (No Re-Uploading Needed)

You need Sunbird installed first ([sunbird.tools](https://sunbird.tools/)). Pick whichever method works best for your device:

### Option A — Live Auto-Loaders (Recommended: Install Once)

Install a bootstrap loader from URL in **Settings → Sunbird → Plugins → Install from URL** and it will automatically pull the latest script from GitHub Pages + GitHub Raw + GitHub Releases (with offline cache fallback) every time Discord starts:

- **Questify Completer (Auto-Loader):**
  ```
  https://screwgaze.github.io/sunbird-questify-completer/questify-autoload.js
  ```
- **Larp (Auto-Loader):**
  ```
  https://screwgaze.github.io/sunbird-questify-completer/larp-autoload.js
  ```

Each auto-loader also adds an in-Settings **Auto-load script URL** field and a **Reload latest from website** button so you can hot-reload updates without restarting Discord.

### Option B — Add as a Sunbird Plugin Repository

In **Settings → Sunbird → Plugin Repositories**, add either the GitHub Pages index, GitHub Release index, or repository slug:

```
https://screwgaze.github.io/sunbird-questify-completer/external.json
```

or:

```
https://github.com/screwgaze/sunbird-questify-completer/releases/latest/download/external.json
```

or:

```
screwgaze/sunbird-questify-completer
```

Sunbird reads `external.json`, verifies each plugin's SHA-256, and lets you install or update `questify-completer`, `larp`, `questify-autoload`, and `larp-autoload` in-app.

### Option C — Direct Script URL or File

Install directly from GitHub Pages or GitHub (`main` branch):

- `https://screwgaze.github.io/sunbird-questify-completer/questify-completer.js`
- `https://screwgaze.github.io/sunbird-questify-completer/larp.js`
- `https://raw.githubusercontent.com/screwgaze/sunbird-questify-completer/main/plugins/questify-completer.js`
- `https://raw.githubusercontent.com/screwgaze/sunbird-questify-completer/main/plugins/larp.js`

Or download from [releases](https://github.com/screwgaze/sunbird-questify-completer/releases/latest) and install from a local file in **Settings → Sunbird**.

---

## Plugin 1: Questify Completer (`questify-completer.js`)

Sunbird's bundled `questify` only notifies about quests and hides them. This plugin finishes them (ported from Equicord's Questify and adapted for Phoenix on iOS, Android, and Desktop).

### Getting Started
1. Turn **Questify Completer** on and open its settings.
2. Flip **I understand the risk** on (or tap **Complete uncompleted quests now** right below it).
3. Open the board from the **Quests** button in the chat header, from Settings (**Open Quests board**), or by running `/quests board` in any chat.

### What It Completes

| Quest Type | How it runs | Mobile (iOS / Android) |
|---|---|---|
| **Watch Video** (`WATCH_VIDEO`, `WATCH_VIDEO_ON_MOBILE`) | Sends timed `/video-progress` updates, capped so progress never exceeds real elapsed time since acceptance | Native (`video-progress`) |
| **PC Games** (`PLAY_ON_DESKTOP`, `PLAY_ON_DESKTOP_V2`) | Sends `/heartbeat` with `application_id`, Windows Electron desktop `User-Agent` & `X-Super-Properties`, plus resolved or synthesized `executable_path` | Desktop Electron header spoofing + 401 retry fallback |
| **Console Games** (`PLAY_ON_XBOX`, `PLAY_ON_PLAYSTATION`) | Starts tracking via `/console/start` and polls `/quests/@me` cleanly without spamming desktop heartbeats | Native `/console/start` |
| **Play Activity** (`PLAY_ACTIVITY`) | Anchors heartbeats to one of your real DM or voice channels (`call:` / `guild:`) | Supported |
| **Activity Achievement** (`ACHIEVEMENT_IN_ACTIVITY`) | Authorizes the activity briefly, acquires a proxy ticket, submits achievement progress to `<app>.discordsays.com/.proxy/acf/quest/progress`, and removes the temporary OAuth grant afterward | Native `phoenix.fetch` (age-gated activities stop cleanly) |
| **Stream** (`STREAM_ON_DESKTOP`) | Not automated (Discord requires a real Go Live stream with a viewer); clearly listed in **Needs you** | Shown in **Needs you** |

### Queue Priority & Mobile Experience
- Partially completed quests (highest completion ratio first) are prioritized before fresh quests, which then run soonest-expiring first.
- Tapping **Complete uncompleted quests now** in Settings unlocks if needed, scans `/quests/@me`, automatically enables paused Games / Activities categories when waiting quests exist, and queues uncompleted quests right away.
- On **iOS** and inside **mobile Settings** (where Sunbird has no root page navigator), Questify skips `openPage` cleanly and uses native interactive multi-page sheets (`showSheet` / `choose`), while also updating the live inline status notice at the top of Settings when overlay sheets aren't up yet.

### `/quests` Commands & Permissions
- **Commands:** `/quests board`, `/quests status`, `/quests run`, `/quests stop`, `/quests claim`, `/quests start <quest>`, `/quests skip <quest>`, `/quests unskip <quest>`.
- **Permissions:** `discord`, `http` (activity calls are restricted strictly to `https://<numeric app id>.discordsays.com/.proxy/acf/...`, plus user-triggered auto-loader URLs when using `questify-autoload.js`).

---

## Plugin 2: Larp (`larp.js`)

Client-side profile preview customizer and profile importer inspired by Illegalcord's [LarpCord](https://github.com/ImHisako/Illegalcord/blob/main/src/illegalcordplugins/LarpCord/index.tsx), built on Sunbird's `phoenix` runtime.

### Features
- **Local Identity & Appearance:** Customize username, display name, bio, pronouns, avatar hash/URL, banner hash/URL, primary & secondary theme colors, fake server nicknames, creation date preview, and masked local email/phone display.
- **Badges & Collectibles:** Toggle Nitro tenure tiers (0–72 months), Server Boost tenure tiers (1–24 months), all official Discord public-flag badges, custom badges (Quest Completed, Orbs Apprentice, Old Username with custom tooltip, Gifting Level badges), Avatar Decorations, Profile Effects (resolved via `/collectibles-products/<sku>`), and custom HTTPS profile connections.
- **Profile Importer & Presets:**
  - Import any user's public profile via **Import last viewed** / **Import User ID** in Settings, via profile tabs, context menus / message actions (where supported by platform), or `/larp import @user`.
  - Save, list, load, and delete multiple named presets per account. All changes remain isolated per Discord account ID and revert cleanly on disable or unload.
- **Mobile Sheet Editor:** On iOS and inside mobile Settings, Larp uses a multi-step native sheet editor (toggle Larp, Nitro/Boost tiers, decorations, effects, quick badges, presets, and one-tap import) without triggering `open_page: no active navigator`.

### `/larp` Commands & Permissions
- **Commands:** `/larp board`, `/larp status`, `/larp toggle`, `/larp set <field> <value>`, `/larp badge <badge> [enabled]`, `/larp connect <platform|clear> [name] [url]`, `/larp import <user>`, `/larp preset <list|save|load|delete> [name]`, `/larp reset`.
- **Permissions:** `gateway`, `discord`, `http`.

---

## Repository Structure

```text
├── plugins/                     # Standalone Sunbird plugins
│   ├── questify-completer.js
│   ├── larp.js
│   └── autoloaders/             # Live website/release auto-loaders
│       ├── questify-autoload.js
│       └── larp-autoload.js
├── server/                      # Modular Node.js HTTP server & Mock Sunbird sandbox
│   ├── config.js
│   ├── metadata.js
│   ├── sandbox.js
│   └── index.js
├── web/                         # Web dashboard HTML, CSS & client script
├── test/                        # Plugin & auto-loader test suites
└── tools/                       # Index builder & repository/HTTP route verifier
```

## Local Dashboard, Tests & Releasing

```bash
npm run build   # builds dist/external.json + flat plugin assets in dist/
npm run lint    # syntax-checks all plugins, autoloaders, server, web, tests, and tools
npm test        # runs Questify, Larp, Auto-Loader, and live HTTP route verification suites
npm start       # runs the modular dashboard, mock Sunbird sandbox & plugin CDN on port 3000
```

Every push to `main` or `v*` tag automatically runs CI verification and publishes a fresh GitHub Release via `.github/workflows/release.yml`.

---

## Credits

- [Equicord's Questify](https://github.com/EtorixDev/questify) by Etorix
- [ImHisako/Illegalcord LarpCord](https://github.com/ImHisako/Illegalcord/blob/main/src/illegalcordplugins/LarpCord/index.tsx)
- [aamiaa's quest completer](https://gist.github.com/aamiaa/204cd9d42013ded9faf646fae7f89fbb) and [nyxxbit/discord-quest-completer](https://github.com/nyxxbit/discord-quest-completer)
- [Sunbird](https://github.com/sunbird-tools/sunbird)

## License

[GPL-3.0-or-later](LICENSE)
