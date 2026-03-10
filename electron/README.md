# Edith Electron Shell

This wraps your existing `app.py` into a native desktop window with security defaults.

## Why this approach

- Keeps your current Python/Streamlit feature set unchanged.
- Adds a desktop shell that can evolve toward a multi-thread command-center UI later.
- Uses local-loopback only (`127.0.0.1`) and denies browser permissions by default.

## Run

```bash
cd electron
npm install
npm run dev
```

Or from project root:

```bash
./run_desktop.command
```

Update desktop dependencies:

```bash
./update_desktop.command
```

Current pinned desktop stack:
- `electron@40.4.1`
- `electron-builder@26.7.0`
- `@electron/notarize@3.1.0`

The packaged app uses an Apple-style "E" icon (`build/icon.png`, with `.icns` generated when available) from `make_icon.py`.

## Build local macOS app bundle

```bash
cd electron
npm install
npm run pack:mac
```

App bundle is written to `electron/dist/mac-arm64/Edith.app`.
If you need DMG/ZIP release artifacts, run `npm run dist:mac` (requires network to fetch dmg-builder assets).

## First launch onboarding

On first launch, the desktop shell opens a native 4-step setup screen (not VS Code) for:

- `Google API key`
- `Edith password` (stored as PBKDF2-SHA256 hash)
- retrieval backend (`Google File Search` or `Local Chroma`)
- `Edith vault id` / `Edith storage id` (required in Google mode)
- optional `Data folder`

After saving, the shell starts the Python backend and opens the chat workspace automatically.
In Electron mode, connection editing inside Streamlit is disabled to keep one secure credential path.
Use `Settings...` from the app menu (shortcut `Command+,`) to reopen setup.

Desktop profile settings are persisted in:

- `~/Library/Application Support/Edith/config.json`

Example keys:

- `assistant_mode` (`grounded` or `general`)
- `source_mode` (`Files only`, `Files + Web`, `Web only`)
- `require_citations` (`true`/`false`)
- `allow_web_tools` (`true`/`false`)

## Signing and notarization

Default local builds are intentionally unsigned for reliability on cloud-synced folders.

Notes:
- `scripts/after-pack.js` clears macOS extended attributes after pack.
- `build_electron_macos.sh` now switches to signed `dist:mac` mode when Apple signing env vars are present.
- `scripts/verify_signature.sh` verifies codesign + Gatekeeper (+ stapler validate when available).

For signed/notarized release builds:

```bash
APPLE_ID=... \
APPLE_TEAM_ID=... \
APPLE_APP_SPECIFIC_PASSWORD=... \
./build_electron_macos.sh
```

Optional trust controls:
- `EDITH_AUTO_UPDATE=true`
- `EDITH_UPDATE_FEED_URL=https://updates.example.com/edith`
- `EDITH_EXPECTED_TEAM_ID=<APPLE_TEAM_ID>`

Auto-update runtime dependency:

```bash
cd electron
npm install electron-updater --save-dev
```

## Optional environment variables

- `EDITH_PYTHON` (default `python3`)
- `EDITH_PORT` (default `8501`)
- `EDITH_AUTO_UPDATE` (`true`/`false`, default `false`)
- `EDITH_UPDATE_FEED_URL` (`https://...` required when set)
- `EDITH_EXPECTED_TEAM_ID` (TeamIdentifier check before update flow)

## Security defaults in this shell

- `contextIsolation: true`
- `nodeIntegration: false`
- `sandbox: true`
- external links open in the system browser
- non-localhost navigation blocked
- camera/mic/other browser permission prompts denied
- secrets are stored in app-local files under Electron `userData` and encrypted with `safeStorage` when available
- insecure secret fallback is disabled by default (`EDITH_ALLOW_INSECURE_SECRET_FALLBACK=false`)
- updater path enforces HTTPS feed URL and optional TeamIdentifier pinning
