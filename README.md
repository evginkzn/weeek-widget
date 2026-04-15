# Weeek Widget

Desktop widget for Windows that shows today's tasks from [Weeek](https://weeek.net).

Current implementation is **Tauri v2 + Svelte 5 + TypeScript**.

## Current state

The repository already contains a working Tauri desktop app with:

- frameless always-on-top widget window
- startup, stale-data, token, network and render error states
- retry flows for initial load and background refresh
- tray icon with status, refresh, settings, reset position, restart and quit
- unified settings panel
- token validation and reload from settings
- appearance settings: theme, opacity, width and UI scale
- behavior settings: refresh interval, show completed, autostart, reset position
- diagnostics section: app version, last successful sync, last error, config folder
- two-line task cards with project, parent task, tags and compact priority marker
- `Open in Weeek` action from the task card

## Repository layout

Main app:

- `src/` — Svelte frontend
- `src-tauri/` — Rust/Tauri backend
- `tmp/` — working notes and backlog documents
- `docs/plans/` — migration notes and implementation plans

## Requirements

For development on Windows:

- Node.js 20+ recommended
- Rust toolchain
- Visual Studio C++ Build Tools
- WebView2 runtime

## Quick start

### 1. Install dependencies

```bash
npm install
```

### 2. Run the app in development mode

```bash
npm run tauri -- dev
```

This starts the Vite frontend and the Tauri desktop shell together.

### 3. Build the desktop app

```bash
npm run tauri -- build
```

After a successful build, installers and bundles are created under:

```text
src-tauri/target/release/bundle/
```

## Getting a Weeek token

1. Open `weeek.net`
2. Go to `Settings`
3. Open the `API` section
4. Create a token
5. Paste it into the widget settings

The app can validate the token directly from the settings screen before saving.

## Running checks

Frontend build:

```bash
npm run build
```

Rust/Tauri check:

```bash
cd src-tauri
cargo check
```

## User interactions

Main window:

- drag the title bar to move the widget
- click a task to complete or uncomplete it
- use the refresh button for manual sync
- open settings from the title bar
- right click to open the context menu

Tray icon:

- show widget
- hide widget
- refresh
- open settings
- reset position
- restart
- quit
- inspect current app status from tray text and tooltip

Task cards:

- show parent task above the title when it exists
- show project and tags in a secondary metadata row
- show a compact priority marker instead of emoji
- allow opening the original task in Weeek

## Settings

The app stores its config in:

```text
%USERPROFILE%\.weeek_widget\config.json
```

Current config shape:

```json
{
  "config_version": 2,
  "api_token": "",
  "refresh_interval_sec": 300,
  "last_successful_sync_at": null,
  "opacity": 92,
  "width": 380,
  "pos_x": null,
  "pos_y": null,
  "theme": "dark",
  "show_completed": true,
  "font_size": 12
}
```

Notes:

- `opacity` is stored as a percent value from `20` to `100`
- `width` is clamped to a safe range
- `font_size` is used as the persisted UI scale value
- `config_version` is used for config migrations
- `pos_x` and `pos_y` are maintained automatically
- `last_successful_sync_at` is updated only after a successful refresh

Most users should change these values through the in-app settings panel instead of editing the JSON manually.

## Diagnostics and support

The settings panel already exposes:

- app version
- last successful sync
- last error in the current session
- autostart state
- config directory path
- button to open the config folder

## Manual smoke checks

- valid token: widget loads tasks and updates `Last sync`
- invalid token: settings validation fails and token error state is shown
- tray actions: refresh, open settings, reset position, quit
- task toggle: complete and uncomplete a task without UI desync
- task card context: parent task, project, tags and `Open in Weeek` are shown when available
- UI scale: changing scale updates both text and spacing without layout collapse
- window recovery: reset position brings the widget back on screen

## Troubleshooting

### The widget starts but is not visible

Use one of these recovery paths:

- tray icon → `Reset position`
- settings → `Reset position`

### Tasks do not load

Check:

- the Weeek token
- internet connection
- the diagnostics section in settings

For token issues:

- open settings
- use `Check token`
- then `Save and reload`

### Development build fails on Windows

Usually this means one of the local prerequisites is missing:

- Rust toolchain
- Visual Studio C++ Build Tools
- WebView2 runtime

### Old notes mention Python files

Some historical notes in `tmp/` or older plans may still mention the removed Python prototype. The current app in this repository is the Tauri implementation.
