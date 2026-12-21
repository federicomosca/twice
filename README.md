# TWICE

Personal local-first work app (**Account → Project → Tema → Item**). Product UI name: **TWICE**. GitHub: [`federicomosca/measure-twice`](https://github.com/federicomosca/measure-twice).

```bash
git clone https://github.com/federicomosca/measure-twice.git
cd measure-twice
```

## Stack

- Vite + React + TypeScript + **sql.js** (SQLite WASM).
- **Desktop packaging:** Tauri 2 — **Windows first** (MSI + NSIS). Browser/Vite remains fine for fast QA.
- **Linux beta:** AppImage, not released yet (see below).
- Windows artifacts come from GitHub Actions on tag `v*`.

## Local data

- User data stays **local only** (never synced to GitHub or cloud).
- **Browser:** vault dumps in `localStorage` (workspace registry + per-workspace keys).
- **Windows desktop:** `%APPDATA%\it.dogs.twice\` (per-workspace vault folders).
- **Linux desktop:** `~/.local/share/it.dogs.twice/` (same layout).
- Optional **Encrypt data** in Settings (password required for unlock / export / import).
- Move between PCs with in-app **Export** + USB, then **Import** (no cloud sync).
- Demo seed in the repo is **fictitious / non-sensitive**.

## Dev (browser)

```bash
npm install
npm run dev
```

Open `http://127.0.0.1:5173`.

## Desktop (Windows)

```bash
npm install
npm run tauri:build   # on Windows: produces MSI + NSIS under src-tauri/target/release/bundle/
```

Signed installers are attached to [GitHub Releases](https://github.com/federicomosca/measure-twice/releases) when a `v*` tag is pushed (see `.github/workflows/release-windows.yml`).

## Desktop (Linux, beta)

On Ubuntu 24.04 or later:

```bash
sudo apt install libwebkit2gtk-4.1-dev libayatana-appindicator3-dev librsvg2-dev patchelf xdg-utils
npm install
npm run tauri:build   # AppImage under src-tauri/target/release/bundle/appimage/
```

- Linux-only settings are in `src-tauri/tauri.linux.conf.json`, Linux-only code in `src-tauri/src/linux.rs`.
- Every pull request builds an AppImage to try (`.github/workflows/test-linux.yml`). It runs on Ubuntu 24.04 or later.
- The beta has no auto-update, no timer dot and no taskbar flash.

## Updates

- Desktop auto-updater reads public `updater/latest.json` on `main` (see `updater/README.md`) — **no GitHub token**.
- Installers are signed; Check for updates verifies signatures (minisign / Tauri pubkey).
- After an update (or first launch of a new version), the app shows **What’s new**.
- Changelog: [`CHANGELOG.md`](./CHANGELOG.md) (keep in sync with `src/lib/changelogData.ts` when cutting a release).
- GitHub Pages download button (optional): point at the public NSIS asset under [Releases](https://github.com/federicomosca/measure-twice/releases/latest).
