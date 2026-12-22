# Updater manifest

`latest.json` is published here by the Windows release workflow after a **signed**
build (`TAURI_SIGNING_PRIVATE_KEY` GitHub Actions secret).

The desktop app reads (public repo — no GitHub token):

`https://raw.githubusercontent.com/federicomosca/twice/main/updater/latest.json`

(and falls back to the GitHub Releases `latest.json` asset).

Installer URLs in the manifest are public `github.com/.../releases/download/...`
links. Signed-update verification (minisign / Tauri pubkey) is unchanged.

Do **not** force `Accept: application/json` on updater requests: that header can
be reused for the installer download and break binary fetches. The plugin picks
the correct `Accept` per request.
