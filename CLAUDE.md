# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

A Windows desktop widget that displays today's tasks from [Weeek.net](https://weeek.net). Built with **Tauri v2 + Svelte 5 + TypeScript**. Frameless always-on-top window, visible across all virtual desktops.

Legacy Python/tkinter version preserved in `weeek_widget.py` (not actively developed).

## Commands

```bash
npm run dev          # Vite dev server (frontend only, port 5173)
npm run build        # Vite production build to dist/
npm run tauri dev    # Full Tauri dev mode with hot reload
npm run tauri build  # Production build → src-tauri/target/release/bundle/ (.exe/.msi)
```

## Architecture

```
src/                        # Svelte frontend
├── App.svelte              # Root: config loading, token dialog, auto-refresh, context menu
├── app.css                 # Global CSS resets, scrollbar styles
├── main.ts                 # Svelte mount entry point
├── lib/
│   ├── types.ts            # Task, Config interfaces
│   ├── api.ts              # createApi(token) → getTodayTasks, completeTask, uncompleteTask, testConnection
│   ├── config.ts           # loadConfig/saveConfig via Tauri fs plugin (~/.weeek_widget/config.json)
│   └── theme.ts            # Catppuccin dark/light themes as CSS custom properties, applyTheme()
└── components/
    ├── TitleBar.svelte     # Custom title bar with drag (Tauri startDragging), refresh, theme toggle, close
    ├── ProgressBar.svelte  # Date display + animated progress bar
    ├── TaskItem.svelte     # Single task row with SVG checkbox, priority icons, hover effects
    └── TaskList.svelte     # Sorted task list (active first), loading/empty states

src-tauri/                  # Rust backend (Tauri v2)
├── src/lib.rs              # Tauri builder with fs plugin
├── tauri.conf.json         # Window config: frameless, alwaysOnTop, transparent, skipTaskbar
└── capabilities/default.json  # Permissions: window, fs scope for ~/.weeek_widget/
```

## Key Patterns

- **Svelte 5 runes**: `$props()`, `$state()`, `$derived()`, `$derived.by()`
- **Theming**: CSS custom properties (15 tokens per theme), applied via `applyTheme()` on `document.documentElement`
- **API**: `fetch` with `AbortSignal.timeout(10000)`, errors return safe defaults (`[]` / `false`)
- **Config**: JSON in `~/.weeek_widget/config.json`, read/write via `@tauri-apps/plugin-fs`
- **Window management**: `@tauri-apps/api/window` for dragging, resize, position; `@tauri-apps/api/dpi` for LogicalSize/LogicalPosition
- **Auto-refresh**: `setInterval` with configurable interval (default 300s)

## Weeek API

Base: `https://api.weeek.net/public/v1`, Bearer token auth.

- `GET /tm/tasks?day=DD.MM.YYYY` — tasks for a given day
- `POST /tm/tasks/{id}/complete` — mark complete
- `POST /tm/tasks/{id}/uncomplete` — unmark
