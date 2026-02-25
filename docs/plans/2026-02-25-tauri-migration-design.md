# Миграция Weeek Widget: Python/tkinter -> Tauri + Svelte

**Дата:** 2026-02-25

## Контекст

Текущий виджет — однофайловое Python/tkinter приложение (`weeek_widget.py`, ~727 строк). Показывает задачи на сегодня из Weeek.net, висит поверх окон на всех виртуальных рабочих столах Windows.

### Проблемы текущего стека

- **UI устаревший** — tkinter не поддерживает современные визуальные эффекты (blur, тени, плавные анимации, скругления)
- **Распространение** — для запуска нужен Python на машине пользователя
- **Потребление ресурсов** — tkinter + Python = ~50-80 МБ RAM

### Почему Tauri + Svelte

- **Tauri** — лёгкий (~3-5 МБ), использует системный WebView, нативная интеграция с Windows (tray, автозапуск, always-on-top)
- **Svelte** — минимальный бойлерплейт, самый лёгкий бандл среди JS-фреймворков, идеально для маленького виджета
- **CSS** — полный контроль над UI: анимации, тени, blur, скругления
- **RAM** — ~30 МБ

## Архитектура

```
weeek-widget/
├── src-tauri/              # Rust бэкенд (Tauri)
│   ├── src/main.rs         # Конфигурация окна, автозапуск, tray
│   └── tauri.conf.json     # Настройки: always-on-top, frameless, размеры
├── src/                    # Svelte фронтенд
│   ├── App.svelte          # Корневой компонент
│   ├── lib/
│   │   ├── api.ts          # HTTP-клиент Weeek API
│   │   ├── config.ts       # Загрузка/сохранение конфигурации
│   │   └── types.ts        # Типы задач
│   └── components/
│       ├── TaskList.svelte    # Список задач со скроллом
│       ├── TaskItem.svelte    # Одна задача с чекбоксом
│       ├── TitleBar.svelte    # Кастомный заголовок (drag, кнопки)
│       └── ProgressBar.svelte # Прогресс за день
├── package.json
└── vite.config.ts
```

### Окно

- **Frameless** — без системной рамки, кастомный title bar с drag-зоной
- **Always on top** — через `tauri.conf.json` (`"alwaysOnTop": true`)
- **Прозрачность** — настраиваемая через конфиг
- **Размер** — 380px ширина, высота динамическая по количеству задач

### UI

- Тёмная/светлая тема (палитра Catppuccin из текущего проекта)
- CSS-анимации при отметке задач
- Кастомные чекбоксы с анимацией
- Drag за title bar через `appWindow.startDragging()`
- Контекстное меню по правому клику

### Данные

- API-запросы через `fetch` (Weeek REST API, Bearer token)
- Конфиг в `~/.weeek_widget/config.json` через Tauri fs API
- Автообновление через `setInterval` (по умолчанию 5 мин)
- Логирование через Tauri log plugin

### Конфигурация (сохраняется как есть)

```json
{
  "api_token": "",
  "refresh_interval_sec": 300,
  "opacity": 0.92,
  "width": 380,
  "pos_x": null,
  "pos_y": null,
  "theme": "dark",
  "show_completed": true,
  "font_size": 11
}
```

## Что переносим

- Логику API (endpoints, формат дат DD.MM.YYYY, сортировку задач)
- Цветовые темы (dark/light, 14 токенов каждая)
- Конфигурацию (те же поля, тот же путь к файлу)
- Контекстное меню
- Прогресс-бар

## Что улучшится

- Современный UI с CSS-анимациями, тенями, скруглениями
- Плавные переходы при отметке задач
- Нативная прозрачность/blur через WebView
- Меньше RAM (~30 МБ)
- Сборка в .exe / .msi — не нужен Python на машине пользователя

## Сборка и разработка

```bash
npm run tauri dev     # Разработка с hot reload
npm run tauri build   # Сборка .exe / .msi
```
