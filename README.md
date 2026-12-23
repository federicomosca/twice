# TWICE

**Measure twice, cut once.** Twice is a light, local-first Windows app for people who work in IT: plan your projects, write everything down where you need it, and keep it all on your PC. It is free and it will stay free. No account, no cloud, no in-app agent. In English and Italian.

[Website](https://www.dogsproject.it/twice/en/) · [Download](https://github.com/federicomosca/twice/releases/latest) · [What’s new](./CHANGELOG.md)

- **Console:** nine buttons and keyboard shortcuts reach every page.
- **Pickup, Pipeline, Progress:** open work, components still to release, and the state of each project.
- **Time:** a timer and a chart of your hours by account, project or topic, with CSV and PDF export.
- **Books:** solved problems become pages you can find again.
- **Notes and Calendar:** quick notes with code, checklists and links; deadlines day by day.

Work is organised as **Account → Project → Topic → Item**.

```bash
git clone https://github.com/federicomosca/twice.git
cd twice
```

## Stack

- Vite + React + TypeScript + **sql.js** (SQLite WASM).
- **Desktop packaging:** Tauri 2 — **Windows first** (MSI + NSIS). Browser/Vite remains fine for fast QA.
- Cloud Linux agents cannot build WebKit/GTK or Windows installers; Windows artifacts come from GitHub Actions on tag `v*`.

## Local data

- User data stays **local only** (never synced to GitHub or cloud).
- **Browser:** vault dumps in `localStorage` (workspace registry + per-workspace keys).
- **Windows desktop:** `%APPDATA%\it.dogs.twice\` (per-workspace vault folders).
- Optional **team dashboard** (Vault settings → Team, off by default): a read-only HTML page with the items you choose, written to a folder you share. It is not encrypted.
- Optional **Encrypt data** in Vault settings → Security (password required for unlock / export / import).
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

Installers are attached to [GitHub Releases](https://github.com/federicomosca/twice/releases) when a `v*` tag is pushed (see `.github/workflows/release-windows.yml`).

## Updates

- Desktop auto-updater reads public `updater/latest.json` on `main` (see `updater/README.md`) — **no GitHub token**.
- Update packages are signed with the Tauri updater key (minisign), and Check for updates verifies them. The installers have no Windows code signing certificate, so Windows may show a warning.
- After an update (or first launch of a new version), the app shows **What’s new**.
- Changelog: [`CHANGELOG.md`](./CHANGELOG.md) (keep in sync with `src/lib/changelogData.ts` when cutting a release).

## License

[MIT](./LICENSE). The open-source components inside the app keep their own licenses, listed in [`THIRD-PARTY-NOTICES.txt`](./THIRD-PARTY-NOTICES.txt) and installed next to the program. After changing dependencies, refresh that file with `node scripts/third-party-notices.mjs`.
