# TWICE

Personal local-first work app (**Account → Project → Tema → Item**). Product UI name: **TWICE**. GitHub: [`federicomosca/measure-twice`](https://github.com/federicomosca/measure-twice).

```bash
git clone https://github.com/federicomosca/measure-twice.git
cd measure-twice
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

## Updates

- Desktop auto-updater reads public `updater/latest.json` on `main` (see `updater/README.md`) — **no GitHub token**.
- Installers are signed; Check for updates verifies signatures (minisign / Tauri pubkey).
- After an update (or first launch of a new version), the app shows **What’s new**.
- Changelog: [`CHANGELOG.md`](./CHANGELOG.md) (keep in sync with `src/lib/changelogData.ts` when cutting a release).
- GitHub Pages download button (optional): point at the public NSIS asset under [Releases](https://github.com/federicomosca/measure-twice/releases/latest).

## License

[MIT](./LICENSE). The open-source components inside the app keep their own licenses, listed in [`THIRD-PARTY-NOTICES.txt`](./THIRD-PARTY-NOTICES.txt) and installed next to the program. After changing dependencies, refresh that file with `node scripts/third-party-notices.mjs`.
