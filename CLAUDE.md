# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

A Windows desktop widget (Python/tkinter) that displays today's tasks from [Weeek.net](https://weeek.net). Single-file application (`weeek_widget.py`, ~727 lines) — always-on-top, visible across all virtual desktops.

## Running

```bash
pip install requests
python weeek_widget.py
```

There is no build step, test suite, or linter configured. The app is a standalone script.

## Architecture

The entire application lives in `weeek_widget.py` with two main classes:

- **WeeekAPI** — HTTP client for Weeek REST API (`https://api.weeek.net/public/v1`). Bearer token auth, 10s timeout. Methods: `get_today_tasks()`, `complete_task()`, `uncomplete_task()`, `test_connection()`.
- **WeeekWidget** — tkinter GUI. Handles UI rendering, event handling, config persistence, and task management. Uses background threads for API calls to keep UI responsive, with `root.after(0, callback)` for thread-safe UI updates.

Helper functions:
- `load_config()` / `save_config()` — JSON config persistence in `~/.weeek_widget/config.json`
- `pin_to_all_desktops()` — Windows API via `ctypes` to set `WS_EX_TOOLWINDOW | WS_EX_TOPMOST` flags

## Key Conventions

- Code comments and UI strings are in **Russian**
- Sections delimited by decorative comment headers (`# ─── Конфигурация ───`)
- Two color themes (dark/light) using Catppuccin-like palette, each with 14 color tokens
- Canvas-based scrolling for the task list; custom checkbox rendering via Canvas
- Config auto-saved on every user interaction (drag, theme toggle, etc.)
- Logging to `~/.weeek_widget/widget.log`

## Windows-Specific

The widget uses `ctypes.windll.user32` for window style manipulation. The `pin_to_all_desktops()` function is called 100ms after window creation. This is Windows-only; other platforms get a warning log.
