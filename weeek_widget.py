#!/usr/bin/env python3
"""
WEEEK Desktop Widget for Windows
Displays today's tasks from Weeek.net on your desktop.
Works across all virtual desktops.

Requirements:
    pip install requests

Usage:
    1. Get an API token: Weeek -> Settings -> API
    2. Run: python weeek_widget.py
    3. Enter the token on first launch (saved to file)

Controls:
    - Drag by header to move
    - Click a task to mark complete
    - RMB - context menu (refresh / settings / quit)
"""

import tkinter as tk
from tkinter import font as tkfont
from tkinter import messagebox
import requests
import json
import os
import sys
import threading
import math
from datetime import datetime, date
from pathlib import Path
import ctypes
from ctypes import wintypes
import logging

# ─── Конфигурация ───────────────────────────────────────────────
CONFIG_DIR = Path.home() / ".weeek_widget"
CONFIG_FILE = CONFIG_DIR / "config.json"
LOG_FILE = CONFIG_DIR / "widget.log"
WINDOWS_HIDDEN_COORDINATE = -32000

DEFAULT_CONFIG = {
    "api_token": "",
    "refresh_interval_sec": 300,  # 5 минут
    "opacity": 0.92,
    "width": 380,
    "pos_x": None,  # None = правый нижний угол
    "pos_y": None,
    "theme": "dark",  # dark / light
    "show_completed": True,
    "font_size": 11,
}


def _to_finite_number(value):
    try:
        number = float(value)
    except (TypeError, ValueError):
        return None
    return number if math.isfinite(number) else None


def normalize_config(config: dict) -> dict:
    merged = {**DEFAULT_CONFIG, **config}

    opacity = _to_finite_number(merged.get("opacity"))
    if opacity is None:
        opacity = DEFAULT_CONFIG["opacity"]
    elif 1 < opacity <= 100:
        opacity = opacity / 100.0
    merged["opacity"] = max(0.2, min(opacity, 1.0))

    for key in ("pos_x", "pos_y"):
        value = _to_finite_number(merged.get(key))
        if value is None or value <= WINDOWS_HIDDEN_COORDINATE or abs(value) > 100000:
            merged[key] = None
        else:
            merged[key] = int(round(value))

    width = _to_finite_number(merged.get("width"))
    merged["width"] = int(round(max(280, min(width if width is not None else DEFAULT_CONFIG["width"], 1200))))

    refresh_interval = _to_finite_number(merged.get("refresh_interval_sec"))
    merged["refresh_interval_sec"] = int(round(max(30, min(refresh_interval if refresh_interval is not None else DEFAULT_CONFIG["refresh_interval_sec"], 86400))))

    font_size = _to_finite_number(merged.get("font_size"))
    merged["font_size"] = int(round(max(9, min(font_size if font_size is not None else DEFAULT_CONFIG["font_size"], 24))))

    merged["theme"] = "light" if merged.get("theme") == "light" else "dark"
    merged["show_completed"] = bool(merged.get("show_completed", DEFAULT_CONFIG["show_completed"]))
    merged["api_token"] = merged.get("api_token") if isinstance(merged.get("api_token"), str) else DEFAULT_CONFIG["api_token"]

    return merged

# ─── Темы ─────────────────────────────────────────────────────────
THEMES = {
    "dark": {
        "bg": "#1e1e2e",
        "bg_header": "#181825",
        "bg_task": "#313244",
        "bg_task_hover": "#45475a",
        "bg_task_done": "#28283a",
        "fg": "#cdd6f4",
        "fg_dim": "#6c7086",
        "fg_header": "#89b4fa",
        "fg_done": "#585b70",
        "accent": "#89b4fa",
        "accent_green": "#a6e3a1",
        "accent_red": "#f38ba8",
        "border": "#45475a",
        "checkbox": "#89b4fa",
        "checkbox_done": "#a6e3a1",
    },
    "light": {
        "bg": "#eff1f5",
        "bg_header": "#e6e9ef",
        "bg_task": "#ffffff",
        "bg_task_hover": "#dce0e8",
        "bg_task_done": "#f0f0f5",
        "fg": "#4c4f69",
        "fg_dim": "#9ca0b0",
        "fg_header": "#1e66f5",
        "fg_done": "#9ca0b0",
        "accent": "#1e66f5",
        "accent_green": "#40a02b",
        "accent_red": "#d20f39",
        "border": "#ccd0da",
        "checkbox": "#1e66f5",
        "checkbox_done": "#40a02b",
    },
}

# ─── API ──────────────────────────────────────────────────────────
WEEEK_API_BASE = "https://api.weeek.net/public/v1"


class WeeekAPI:
    def __init__(self, token: str):
        self.token = token
        self.session = requests.Session()
        self.session.headers.update({
            "Authorization": f"Bearer {token}",
            "Content-Type": "application/json",
            "Accept": "application/json",
        })

    def get_today_tasks(self) -> list:
        """Получить задачи на сегодня."""
        today_str = date.today().strftime("%d.%m.%Y")
        try:
            resp = self.session.get(
                f"{WEEEK_API_BASE}/tm/tasks",
                params={"day": today_str},
                timeout=10,
            )
            resp.raise_for_status()
            data = resp.json()
            if data.get("success"):
                return data.get("tasks", [])
            return []
        except Exception as e:
            logging.error(f"API error: {e}")
            return []

    def complete_task(self, task_id: int) -> bool:
        """Отметить задачу выполненной."""
        try:
            resp = self.session.post(
                f"{WEEEK_API_BASE}/tm/tasks/{task_id}/complete",
                timeout=10,
            )
            resp.raise_for_status()
            return resp.json().get("success", False)
        except Exception as e:
            logging.error(f"Complete task error: {e}")
            return False

    def uncomplete_task(self, task_id: int) -> bool:
        """Снять отметку выполнения."""
        try:
            resp = self.session.post(
                f"{WEEEK_API_BASE}/tm/tasks/{task_id}/uncomplete",
                timeout=10,
            )
            resp.raise_for_status()
            return resp.json().get("success", False)
        except Exception as e:
            logging.error(f"Uncomplete task error: {e}")
            return False

    def test_connection(self) -> bool:
        """Проверить подключение."""
        try:
            resp = self.session.get(
                f"{WEEEK_API_BASE}/tm/tasks",
                params={"day": date.today().strftime("%d.%m.%Y"), "perPage": 1},
                timeout=10,
            )
            return resp.status_code == 200
        except Exception:
            return False


# ─── Конфиг ───────────────────────────────────────────────────────
def load_config() -> dict:
    CONFIG_DIR.mkdir(parents=True, exist_ok=True)
    if CONFIG_FILE.exists():
        try:
            with open(CONFIG_FILE, "r", encoding="utf-8") as f:
                return normalize_config(json.load(f))
        except Exception:
            pass
    return normalize_config(DEFAULT_CONFIG)


def save_config(config: dict):
    CONFIG_DIR.mkdir(parents=True, exist_ok=True)
    with open(CONFIG_FILE, "w", encoding="utf-8") as f:
        json.dump(normalize_config(config), f, indent=2, ensure_ascii=False)


# ─── Windows API для всех виртуальных рабочих столов ──────────────
def pin_to_all_desktops(hwnd):
    """
    Попытка закрепить окно на всех виртуальных рабочих столах.
    Используем IVirtualDesktopPinnedApps COM-интерфейс (Windows 10/11).
    Как fallback — делаем окно TOPMOST.
    """
    try:
        # Метод 1: через COM (требует comtypes)
        try:
            import comtypes
            from comtypes import GUID
            # IVirtualDesktopPinnedApps GUID
            CLSID_VirtualDesktopPinnedApps = GUID("{b5a399e7-1c87-46b8-88e9-fc5747b171bd}")
            # Это сложный COM-интерфейс, и он недокументирован
            # Используем более простой подход
            raise ImportError("Fallback to simpler method")
        except ImportError:
            pass

        # Метод 2: через SetWindowLong — сделать окно как "tool window"
        # Tool windows часто показываются на всех рабочих столах
        GWL_EXSTYLE = -20
        WS_EX_TOOLWINDOW = 0x00000080
        WS_EX_APPWINDOW = 0x00040000
        WS_EX_TOPMOST = 0x00000008

        user32 = ctypes.windll.user32
        current_style = user32.GetWindowLongW(hwnd, GWL_EXSTYLE)
        # Убираем APPWINDOW (чтобы не было в таскбаре) и добавляем TOOLWINDOW
        new_style = (current_style | WS_EX_TOOLWINDOW | WS_EX_TOPMOST) & ~WS_EX_APPWINDOW
        user32.SetWindowLongW(hwnd, GWL_EXSTYLE, new_style)

        logging.info("Window pinned as TOPMOST TOOLWINDOW")
    except Exception as e:
        logging.warning(f"Could not pin to all desktops: {e}")


# ─── Виджет ───────────────────────────────────────────────────────
class WeeekWidget:
    def __init__(self):
        self.config = load_config()
        self.api = None
        self.tasks = []
        self.task_widgets = []
        self._drag_data = {"x": 0, "y": 0}
        self._refresh_job = None

        # Основное окно
        self.root = tk.Tk()
        self.root.title("Weeek Tasks")
        self.root.overrideredirect(True)  # Без рамки
        self.root.attributes("-topmost", True)
        self.root.attributes("-alpha", self.config["opacity"])

        # Позиция
        w = self.config["width"]
        if self.config["pos_x"] is not None:
            x, y = self.config["pos_x"], self.config["pos_y"]
        else:
            # Правый нижний угол
            sw = self.root.winfo_screenwidth()
            sh = self.root.winfo_screenheight()
            x = sw - w - 20
            y = 60
        self.root.geometry(f"{w}x600+{x}+{y}")

        self._setup_theme()
        self._build_ui()

        # Привязка к Windows API после отображения
        self.root.after(100, self._pin_window)

        # Запрос токена если нет
        if not self.config["api_token"]:
            self.root.after(200, self._ask_token)
        else:
            self.api = WeeekAPI(self.config["api_token"])
            self.root.after(300, self._refresh_tasks)

    def _setup_theme(self):
        self.theme = THEMES[self.config.get("theme", "dark")]

    def _build_ui(self):
        t = self.theme

        # Главный контейнер с закруглёнными углами (имитация)
        self.root.configure(bg=t["bg"])

        # ─── Заголовок ───
        self.header = tk.Frame(self.root, bg=t["bg_header"], height=44)
        self.header.pack(fill="x", padx=0, pady=0)
        self.header.pack_propagate(False)

        # Иконка и заголовок
        title_frame = tk.Frame(self.header, bg=t["bg_header"])
        title_frame.pack(side="left", padx=12, pady=8)

        self.lbl_icon = tk.Label(
            title_frame, text="📋", font=("Segoe UI Emoji", 14),
            bg=t["bg_header"], fg=t["fg"]
        )
        self.lbl_icon.pack(side="left")

        self.lbl_title = tk.Label(
            title_frame, text="Today's Tasks",
            font=("Segoe UI Semibold", 12),
            bg=t["bg_header"], fg=t["fg_header"]
        )
        self.lbl_title.pack(side="left", padx=(6, 0))

        # Кнопки управления
        btn_frame = tk.Frame(self.header, bg=t["bg_header"])
        btn_frame.pack(side="right", padx=8)

        btn_style = {
            "font": ("Segoe UI", 11),
            "bg": t["bg_header"],
            "fg": t["fg_dim"],
            "bd": 0,
            "activebackground": t["bg_task"],
            "activeforeground": t["fg"],
            "cursor": "hand2",
            "width": 2,
        }

        self.btn_refresh = tk.Button(btn_frame, text="🔄", command=self._refresh_tasks, **btn_style)
        self.btn_refresh.pack(side="left", padx=2)

        self.btn_theme = tk.Button(btn_frame, text="🌙" if self.config["theme"] == "dark" else "☀️",
                                   command=self._toggle_theme, **btn_style)
        self.btn_theme.pack(side="left", padx=2)

        self.btn_close = tk.Button(btn_frame, text="✕", command=self._on_close, **btn_style)
        self.btn_close.pack(side="left", padx=2)

        # Drag заголовка
        for w in [self.header, title_frame, self.lbl_title, self.lbl_icon]:
            w.bind("<Button-1>", self._start_drag)
            w.bind("<B1-Motion>", self._on_drag)

        # ─── Статус-бар ───
        self.status_frame = tk.Frame(self.root, bg=t["bg"], height=24)
        self.status_frame.pack(fill="x", padx=12, pady=(6, 2))

        self.lbl_date = tk.Label(
            self.status_frame,
            text=date.today().strftime("%d %B %Y"),
            font=("Segoe UI", 9),
            bg=t["bg"], fg=t["fg_dim"]
        )
        self.lbl_date.pack(side="left")

        self.lbl_count = tk.Label(
            self.status_frame, text="",
            font=("Segoe UI", 9),
            bg=t["bg"], fg=t["fg_dim"]
        )
        self.lbl_count.pack(side="right")

        # ─── Прогресс-бар ───
        self.progress_frame = tk.Frame(self.root, bg=t["bg"], height=6)
        self.progress_frame.pack(fill="x", padx=12, pady=(2, 6))

        self.progress_bg = tk.Canvas(
            self.progress_frame, height=4,
            bg=t["border"], highlightthickness=0
        )
        self.progress_bg.pack(fill="x")

        # ─── Область задач (скроллируемая) ───
        self.canvas = tk.Canvas(self.root, bg=t["bg"], highlightthickness=0, bd=0)
        self.scrollbar = tk.Scrollbar(self.root, orient="vertical", command=self.canvas.yview)
        self.tasks_frame = tk.Frame(self.canvas, bg=t["bg"])

        self.tasks_frame.bind("<Configure>",
                              lambda e: self.canvas.configure(scrollregion=self.canvas.bbox("all")))
        self.canvas.create_window((0, 0), window=self.tasks_frame, anchor="nw",
                                  width=self.config["width"] - 4)
        self.canvas.configure(yscrollcommand=self.scrollbar.set)

        self.canvas.pack(side="left", fill="both", expand=True, padx=(12, 0), pady=(0, 8))
        # Скроллбар скрыт по умолчанию — появляется по hover
        self.canvas.bind("<Enter>", lambda e: self.scrollbar.pack(side="right", fill="y"))
        self.canvas.bind("<Leave>", lambda e: self.scrollbar.pack_forget())

        # Скролл мышкой
        self.canvas.bind_all("<MouseWheel>",
                             lambda e: self.canvas.yview_scroll(-1 * (e.delta // 120), "units"))

        # ─── Загрузочное сообщение ───
        self.loading_label = tk.Label(
            self.tasks_frame, text="⏳ Loading...",
            font=("Segoe UI", 11),
            bg=t["bg"], fg=t["fg_dim"],
            pady=20
        )
        self.loading_label.pack()

    def _pin_window(self):
        """Закрепить на всех виртуальных рабочих столах."""
        try:
            hwnd = ctypes.windll.user32.GetParent(self.root.winfo_id())
            if not hwnd:
                hwnd = self.root.winfo_id()
            pin_to_all_desktops(hwnd)
        except Exception as e:
            logging.warning(f"Pin failed: {e}")

    # ─── Drag & Drop ─────────────────────────────────────────────
    def _start_drag(self, event):
        self._drag_data["x"] = event.x_root - self.root.winfo_x()
        self._drag_data["y"] = event.y_root - self.root.winfo_y()

    def _on_drag(self, event):
        x = event.x_root - self._drag_data["x"]
        y = event.y_root - self._drag_data["y"]
        self.root.geometry(f"+{x}+{y}")
        self.config["pos_x"] = x
        self.config["pos_y"] = y

    # ─── Задачи ──────────────────────────────────────────────────
    def _refresh_tasks(self):
        """Обновить задачи в фоновом потоке."""
        if self._refresh_job:
            self.root.after_cancel(self._refresh_job)

        def fetch():
            tasks = self.api.get_today_tasks() if self.api else []
            self.root.after(0, lambda: self._render_tasks(tasks))

        self.btn_refresh.config(text="⏳")
        threading.Thread(target=fetch, daemon=True).start()

        # Следующее обновление
        interval_ms = self.config["refresh_interval_sec"] * 1000
        self._refresh_job = self.root.after(interval_ms, self._refresh_tasks)

    def _render_tasks(self, tasks: list):
        self.tasks = tasks
        self.btn_refresh.config(text="🔄")
        t = self.theme

        # Очистить
        for w in self.tasks_frame.winfo_children():
            w.destroy()

        if not tasks:
            tk.Label(
                self.tasks_frame, text="🎉 No tasks for today!",
                font=("Segoe UI", 12), bg=t["bg"], fg=t["fg_dim"], pady=30
            ).pack()
            self._update_progress(0, 0)
            self._resize_window(1)
            return

        # Сортировка: невыполненные сверху
        active = [t for t in tasks if not t["isCompleted"]]
        done = [t for t in tasks if t["isCompleted"]]

        total = len(tasks)
        completed = len(done)
        self._update_progress(completed, total)

        sorted_tasks = active + done
        if not self.config["show_completed"]:
            sorted_tasks = active

        for task in sorted_tasks:
            self._create_task_row(task)

        self._resize_window(len(sorted_tasks))

    def _create_task_row(self, task: dict):
        t = self.theme
        is_done = task["isCompleted"]
        task_id = task["id"]

        # Фрейм задачи
        row = tk.Frame(
            self.tasks_frame,
            bg=t["bg_task_done"] if is_done else t["bg_task"],
            pady=8, padx=10,
            cursor="hand2",
        )
        row.pack(fill="x", pady=2, padx=2)

        # Чекбокс (canvas-кружок)
        cb_size = 20
        cb = tk.Canvas(
            row, width=cb_size, height=cb_size,
            bg=t["bg_task_done"] if is_done else t["bg_task"],
            highlightthickness=0, cursor="hand2"
        )
        cb.pack(side="left", padx=(0, 10), pady=2)

        if is_done:
            cb.create_oval(2, 2, cb_size - 2, cb_size - 2,
                           fill=t["checkbox_done"], outline=t["checkbox_done"])
            cb.create_text(cb_size // 2, cb_size // 2, text="✓",
                           fill="white", font=("Segoe UI", 9, "bold"))
        else:
            cb.create_oval(2, 2, cb_size - 2, cb_size - 2,
                           fill="", outline=t["checkbox"], width=2)

        # Название задачи
        title_text = task.get("title", "Untitled")
        lbl = tk.Label(
            row, text=title_text,
            font=("Segoe UI", self.config["font_size"],
                  "overstrike" if is_done else "normal"),
            bg=t["bg_task_done"] if is_done else t["bg_task"],
            fg=t["fg_done"] if is_done else t["fg"],
            anchor="w", justify="left",
            wraplength=self.config["width"] - 80,
        )
        lbl.pack(side="left", fill="x", expand=True)

        # Приоритет
        priority = task.get("priority")
        if priority is not None and not is_done:
            priority_icons = {0: "🟢", 1: "🟡", 2: "🔴", 3: "⏸️"}
            icon = priority_icons.get(priority, "")
            if icon:
                tk.Label(
                    row, text=icon, font=("Segoe UI Emoji", 10),
                    bg=t["bg_task"], fg=t["fg"]
                ).pack(side="right", padx=(4, 0))

        # Hover effect
        def on_enter(e, r=row, l=lbl, c=cb, done=is_done):
            color = t["bg_task_hover"]
            for widget in [r, l, c]:
                widget.configure(bg=color)

        def on_leave(e, r=row, l=lbl, c=cb, done=is_done):
            color = t["bg_task_done"] if done else t["bg_task"]
            for widget in [r, l, c]:
                widget.configure(bg=color)

        for widget in [row, lbl, cb]:
            widget.bind("<Enter>", on_enter)
            widget.bind("<Leave>", on_leave)

        # Double-click on checkbox only to toggle complete
        def on_toggle(e, tid=task_id, done=is_done):
            self._toggle_task(tid, done)

        cb.bind("<Double-Button-1>", on_toggle)

    def _toggle_task(self, task_id: int, currently_done: bool):
        """Переключить статус задачи."""
        def toggle():
            if currently_done:
                success = self.api.uncomplete_task(task_id)
            else:
                success = self.api.complete_task(task_id)
            if success:
                self.root.after(0, self._refresh_tasks)

        threading.Thread(target=toggle, daemon=True).start()

    def _update_progress(self, completed: int, total: int):
        t = self.theme

        if total == 0:
            self.lbl_count.config(text="No tasks")
            self.progress_bg.delete("bar")
            return

        self.lbl_count.config(text=f"{completed}/{total} done")

        # Рисуем прогресс
        self.progress_bg.update_idletasks()
        w = self.progress_bg.winfo_width()
        ratio = completed / total if total > 0 else 0
        bar_w = int(w * ratio)

        self.progress_bg.delete("bar")
        if bar_w > 0:
            color = t["accent_green"] if ratio == 1.0 else t["accent"]
            self.progress_bg.create_rectangle(
                0, 0, bar_w, 4, fill=color, outline=color, tags="bar"
            )

    def _resize_window(self, task_count: int):
        """Подогнать высоту окна под количество задач."""
        # header(44) + status(24) + progress(10) + padding + tasks
        base_height = 44 + 24 + 10 + 30
        task_height = 44  # примерная высота одной задачи
        max_height = self.root.winfo_screenheight() - 120

        content_height = base_height + task_count * task_height
        height = min(content_height, max_height)
        height = max(height, 180)

        w = self.config["width"]
        x = self.root.winfo_x()
        y = self.root.winfo_y()
        self.root.geometry(f"{w}x{height}+{x}+{y}")

    # ─── Тема ────────────────────────────────────────────────────
    def _toggle_theme(self):
        self.config["theme"] = "light" if self.config["theme"] == "dark" else "dark"
        save_config(self.config)
        self._setup_theme()
        # Перестроить UI
        for w in self.root.winfo_children():
            w.destroy()
        self._build_ui()
        self._refresh_tasks()

    # ─── Token ────────────────────────────────────────────────────
    def _ask_token(self):
        """Custom token dialog with full Ctrl+V / paste support."""
        dlg = tk.Toplevel(self.root)
        dlg.title("Weeek API Token")
        dlg.geometry("440x180")
        dlg.resizable(False, False)
        dlg.attributes("-topmost", True)
        dlg.configure(bg=self.theme["bg"])
        dlg.grab_set()

        # Center on screen
        dlg.update_idletasks()
        sw = dlg.winfo_screenwidth()
        sh = dlg.winfo_screenheight()
        x = (sw - 440) // 2
        y = (sh - 180) // 2
        dlg.geometry(f"440x180+{x}+{y}")

        t = self.theme

        tk.Label(
            dlg, text="Enter your Weeek API token:",
            font=("Segoe UI", 11), bg=t["bg"], fg=t["fg"]
        ).pack(pady=(16, 4), padx=20, anchor="w")

        tk.Label(
            dlg, text="(Settings → API → Create token)",
            font=("Segoe UI", 9), bg=t["bg"], fg=t["fg_dim"]
        ).pack(padx=20, anchor="w")

        entry = tk.Entry(
            dlg, font=("Consolas", 11), width=48,
            bg=t["bg_task"], fg=t["fg"], insertbackground=t["fg"],
            relief="flat", bd=4
        )
        entry.pack(pady=(10, 12), padx=20, fill="x")
        entry.focus_set()

        # Ensure Ctrl+V works
        def paste_from_clipboard(e=None):
            try:
                text = dlg.clipboard_get()
                entry.insert("insert", text)
            except tk.TclError:
                pass
            return "break"

        entry.bind("<Control-v>", paste_from_clipboard)
        entry.bind("<Control-V>", paste_from_clipboard)

        result = {"token": None}

        def on_submit(e=None):
            result["token"] = entry.get().strip()
            dlg.destroy()

        def on_cancel():
            dlg.destroy()

        entry.bind("<Return>", on_submit)
        dlg.protocol("WM_DELETE_WINDOW", on_cancel)

        btn_frame = tk.Frame(dlg, bg=t["bg"])
        btn_frame.pack(pady=(0, 12))

        tk.Button(
            btn_frame, text="Connect", font=("Segoe UI", 10),
            bg=t["accent"], fg="white", bd=0, padx=20, pady=4,
            activebackground=t["accent"], cursor="hand2",
            command=on_submit
        ).pack(side="left", padx=6)

        tk.Button(
            btn_frame, text="Cancel", font=("Segoe UI", 10),
            bg=t["bg_task"], fg=t["fg"], bd=0, padx=20, pady=4,
            activebackground=t["bg_task_hover"], cursor="hand2",
            command=on_cancel
        ).pack(side="left", padx=6)

        dlg.wait_window()

        token = result["token"]
        if token:
            self.config["api_token"] = token
            save_config(self.config)
            self.api = WeeekAPI(token)

            if self.api.test_connection():
                self._refresh_tasks()
            else:
                messagebox.showerror(
                    "Error",
                    "Could not connect to Weeek.\n"
                    "Check your token and internet connection."
                )
        else:
            self.loading_label.config(text="⚠️ No token set.\nRMB → Settings")

    # ─── Закрытие ────────────────────────────────────────────────
    def _on_close(self):
        save_config(self.config)
        self.root.destroy()

    # ─── Запуск ──────────────────────────────────────────────────
    def run(self):
        # Правый клик — контекстное меню
        self.ctx_menu = tk.Menu(self.root, tearoff=0)
        self.ctx_menu.add_command(label="🔄 Refresh", command=self._refresh_tasks)
        self.ctx_menu.add_command(label="🔑 Change token", command=self._ask_token)
        self.ctx_menu.add_separator()
        self.ctx_menu.add_command(
            label="👁️ Hide completed" if self.config["show_completed"] else "👁️ Show completed",
            command=self._toggle_completed
        )
        self.ctx_menu.add_separator()
        self.ctx_menu.add_command(label="❌ Quit", command=self._on_close)

        self.root.bind("<Button-3>",
                       lambda e: self.ctx_menu.tk_popup(e.x_root, e.y_root))

        self.root.mainloop()

    def _toggle_completed(self):
        self.config["show_completed"] = not self.config["show_completed"]
        save_config(self.config)
        self._render_tasks(self.tasks)


# ─── Точка входа ──────────────────────────────────────────────────
if __name__ == "__main__":
    # Настройка логирования
    CONFIG_DIR.mkdir(parents=True, exist_ok=True)
    logging.basicConfig(
        filename=str(LOG_FILE),
        level=logging.INFO,
        format="%(asctime)s [%(levelname)s] %(message)s"
    )

    # Проверка ОС
    if sys.platform != "win32":
        print("⚠️  This widget is optimized for Windows.")
        print("    It may work with limitations on other OS.\n")

    try:
        widget = WeeekWidget()
        widget.run()
    except Exception as e:
        logging.exception("Fatal error")
        print(f"Error: {e}")
        input("Press Enter to exit...")
