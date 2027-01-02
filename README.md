# TWICE

**Measure twice, cut once.** Twice is a light, local-first Windows app for people who work in IT: plan your projects, write everything down where you need it, and keep it all on your PC. It is free and it will stay free. No account, no cloud, no in-app agent. It is designed for people who work on their own or in a small team. In English and Italian.

[Website](https://twice-app.com/en/) · [Download](https://github.com/federicomosca/twice/releases/latest) · [What’s new](./CHANGELOG.md)

- **Console:** nine buttons and keyboard shortcuts reach every page.
- **Pickup, Pipeline, Progress:** open work, components still to release, and the state of each project.
- **Time:** a timer and a chart of your hours by account, project or topic, with CSV and PDF export.
- **Knowledge:** for each project, what the software does today, in areas linked to the Topics behind them, with your own properties, resources, templates and OpenDocument (.odt) export.
- **Documents and Portfolio:** every imported file on one page; projects and accounts as two views of the same page.
- **Books:** what you learnt, by subject, in pages you can find again.
- **Notes and Calendar:** quick notes with code, checklists and links; deadlines and appointments, repeating ones too, day by day.

Work is organised as **Account → Project → Topic → Item**.

Found a problem or have an idea? Open an [issue](https://github.com/federicomosca/twice/issues) or start a [discussion](https://github.com/federicomosca/twice/discussions).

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
- **Browser:** vault dumps in `localStorage` (vault registry + one key per vault).
- **Windows desktop:** `%APPDATA%\it.dogs.twice\` (one folder per vault).
- Optional **team dashboard** (Vault settings → Team, off by default): each colleague’s Twice writes the topics and items they choose to a folder you share, and one read-only HTML page there shows the current status of each person, the work of HOT projects and the due dates, with their web links and, where they choose, their notes. Nobody writes in the data of anyone else, and the work of colleagues never enters your vault. It is not encrypted.
- Optional **Encrypt data** in Vault settings → Security (password required for unlock / export / import; Argon2id and AES-GCM-256). It protects the vault and the backups made after it, not the PDF or HTML files you export; a document opened in another program is a readable copy, removed after 30 minutes, on lock and on quit.
- Move between PCs with in-app **Export** + USB, then **Import** (no cloud sync). If the open vault already has data, it asks: a new vault, add to it, or replace it (with a backup first).
- The first launch asks where to start: an empty vault, the sample data or an import. The sample data in the repo is **fictitious / non-sensitive**.

## Dev (browser)

```bash
npm install
npm run dev
```

Open `http://127.0.0.1:5173`.

New to the code? Start from the [guide](./docs/guida.md) (in Italian): how it is organised, what to read first, how to change it.

## Desktop (Windows)

```bash
npm install
npm run tauri:build   # on Windows: produces MSI + NSIS under src-tauri/target/release/bundle/
```

Installers are attached to [GitHub Releases](https://github.com/federicomosca/twice/releases) when a `v*` tag is pushed (see `.github/workflows/release-windows.yml`).

## Updates

- Desktop auto-updater reads public `updater/latest.json` on `main` (see `updater/README.md`) — **no GitHub token**.
- Update packages are signed with the Tauri updater key (minisign), and Check for updates verifies them. The installers have no Windows code signing certificate, so Windows may show a warning. See the [Code signing policy](#code-signing-policy).
- After an update (or first launch of a new version), the app shows **What’s new**.
- Changelog: [`CHANGELOG.md`](./CHANGELOG.md) (made from `src/changelog.json` with `npm run changelog`).

## Uninstall

Windows **Settings → Apps → Installed apps → TWICE → Uninstall**. Export your vaults first if you want to keep them.

- **`-setup.exe` installer:** the uninstaller also removes the open-at-login entry. Tick **Delete the application data** to remove your vaults and preferences too; otherwise they stay on the PC.
- **`.msi` installer:** your data stays. Turn off open at login in Settings before you uninstall. To remove the data, delete `%APPDATA%\it.dogs.twice` and `%LOCALAPPDATA%\it.dogs.twice`.

Exports, backups, copies and team dashboards saved in folders you chose are never removed.

## Code signing policy

**Current status:** the Windows installers are not code signed yet. The project intends to apply to SignPath Foundation, and has not been accepted so far. Once it is, this statement will apply to the signed releases:

> Free code signing provided by [SignPath.io](https://about.signpath.io), certificate by [SignPath Foundation](https://signpath.org).

**Team roles**

- Authors: [Federico Mosca](https://github.com/federicomosca)
- Reviewers: [Federico Mosca](https://github.com/federicomosca)
- Approvers: [Federico Mosca](https://github.com/federicomosca)

Changes proposed by anyone else, including those prepared with AI tools, are reviewed before they are merged. Only installers built from this repository by [GitHub Actions](./.github/workflows/release-windows.yml) will be submitted for signing, and an approver will approve each signing request by hand.

### Privacy policy

This program will not transfer any information to other networked systems unless specifically requested by the user or the person installing or operating it.

Twice has no account, telemetry or advertising. It uses the network only in these cases:

- **Updates:** when you press Check for updates, or if you turn on **Check on startup** (off by default; it then also checks again from time to time while the app is open), Twice asks GitHub for the latest version, and downloads it if you choose to install it. GitHub receives your IP address, as with any download ([GitHub privacy statement](https://docs.github.com/en/site-policy/privacy-policies/github-general-privacy-statement)).
- **Installation:** if Microsoft Edge WebView2 is missing from the PC, the installer downloads it from Microsoft.
- **Links:** a link you click opens in your browser or in the app that handles it.

If you save a copy, a backup or a team dashboard in a folder that another program syncs, such as OneDrive, that program transfers it under its own terms.

## License

[MIT](./LICENSE). The open-source components inside the app keep their own licenses, listed in [`THIRD-PARTY-NOTICES.txt`](./THIRD-PARTY-NOTICES.txt) and installed next to the program. After changing dependencies, refresh that file with `node scripts/third-party-notices.mjs`.
