<script lang="ts">
  import { onMount, onDestroy, tick } from "svelte";
  import { getCurrentWindow, primaryMonitor, availableMonitors } from "@tauri-apps/api/window";
  import { LogicalPosition, LogicalSize } from "@tauri-apps/api/dpi";
  import TitleBar from "./components/TitleBar.svelte";
  import ProgressBar from "./components/ProgressBar.svelte";
  import TaskList from "./components/TaskList.svelte";
  import { enable, isEnabled } from "@tauri-apps/plugin-autostart";
  import { createApi } from "./lib/api";
  import { loadConfig, saveConfig } from "./lib/config";
  import { applyTheme } from "./lib/theme";
  import type { Config, Task } from "./lib/types";
  import "./app.css";

  let config = $state<Config | null>(null);
  let tasks = $state<Task[]>([]);
  let initialLoading = $state(true);
  let isRefreshing = $state(false);
  let showTokenDialog = $state(false);
  let tokenInput = $state("");
  let refreshInterval: ReturnType<typeof setInterval> | null = null;
  let unlistenMove: (() => void) | null = null;
  let contextMenu = $state({ show: false, x: 0, y: 0 });
  let pendingTaskIds = $state<Set<number>>(new Set());
  let deferredHiddenTaskIds = $state<Set<number>>(new Set());

  let refreshInFlight = false;
  let lastAppliedHeight: number | null = null;
  const deferredHideTimers = new Map<number, ReturnType<typeof setTimeout>>();
  const DEFERRED_HIDE_MS = 220;
  const DEFAULT_WINDOW_HEIGHT = 600;
  const MIN_VISIBLE_EDGE = 48;
  const WINDOWS_HIDDEN_COORDINATE = -32000;

  let completed = $derived(tasks.filter((t) => t.isCompleted).length);
  let visibleTasks = $derived.by(() => {
    const filtered = tasks.filter((task) => config?.show_completed || !task.isCompleted || deferredHiddenTaskIds.has(task.id));
    const active = filtered.filter((task) => !task.isCompleted);
    const done = filtered.filter((task) => task.isCompleted);
    return config?.show_completed ? [...active, ...done] : filtered;
  });

  function isPersistableCoordinate(value: number): boolean {
    return Number.isFinite(value) && value > WINDOWS_HIDDEN_COORDINATE && Math.abs(value) <= 100000;
  }

  function isPositionVisibleOnMonitor(cfg: Config, x: number, y: number, monitor: { scaleFactor: number; workArea: { position: { x: number; y: number }; size: { width: number; height: number } } }) {
    const scaleFactor = monitor.scaleFactor || 1;
    const left = monitor.workArea.position.x / scaleFactor - cfg.width + MIN_VISIBLE_EDGE;
    const right = (monitor.workArea.position.x + monitor.workArea.size.width) / scaleFactor - MIN_VISIBLE_EDGE;
    const top = monitor.workArea.position.y / scaleFactor - DEFAULT_WINDOW_HEIGHT + MIN_VISIBLE_EDGE;
    const bottom = (monitor.workArea.position.y + monitor.workArea.size.height) / scaleFactor - MIN_VISIBLE_EDGE;
    return x >= left && x <= right && y >= top && y <= bottom;
  }

  async function resolveStartupPosition(cfg: Config): Promise<LogicalPosition | null> {
    if (cfg.pos_x != null && cfg.pos_y != null) {
      const monitors = await availableMonitors();
      const isVisible = monitors.some((monitor) => isPositionVisibleOnMonitor(cfg, cfg.pos_x!, cfg.pos_y!, monitor));
      if (isVisible) {
        return new LogicalPosition(cfg.pos_x, cfg.pos_y);
      }
    }

    const monitor = await primaryMonitor();
    if (!monitor) return null;
    const scaleFactor = monitor.scaleFactor || 1;
    const x = Math.round((monitor.workArea.position.x + monitor.workArea.size.width) / scaleFactor - cfg.width - 20);
    const y = Math.round(monitor.workArea.position.y / scaleFactor + 60);
    return new LogicalPosition(x, y);
  }

  onMount(async () => {
    const cfg = await loadConfig();
    config = cfg;
    applyTheme(cfg.theme, cfg.opacity);

    const win = getCurrentWindow();
    const startupPosition = await resolveStartupPosition(cfg);
    if (startupPosition) {
      await win.setPosition(startupPosition);
    }
    if (await win.isMinimized()) {
      await win.unminimize();
    }
    await win.show();

    unlistenMove = await win.onMoved(async ({ payload }) => {
      if (config) {
        config.pos_x = isPersistableCoordinate(payload.x) ? payload.x : null;
        config.pos_y = isPersistableCoordinate(payload.y) ? payload.y : null;
        await saveConfig(config);
      }
    });

    if (!(await isEnabled())) {
      await enable();
    }

    if (!cfg.api_token) {
      showTokenDialog = true;
      initialLoading = false;
    } else {
      await refreshTasks("initial");
      startAutoRefresh();
    }
  });

  onDestroy(() => {
    if (refreshInterval) clearInterval(refreshInterval);
    if (unlistenMove) unlistenMove();
    for (const timer of deferredHideTimers.values()) clearTimeout(timer);
    deferredHideTimers.clear();
  });

  function startAutoRefresh() {
    if (refreshInterval) clearInterval(refreshInterval);
    refreshInterval = setInterval(() => void refreshTasks("background"), (config?.refresh_interval_sec ?? 300) * 1000);
  }

  function addPendingTask(taskId: number) {
    pendingTaskIds = new Set(pendingTaskIds).add(taskId);
  }

  function removePendingTask(taskId: number) {
    const next = new Set(pendingTaskIds);
    next.delete(taskId);
    pendingTaskIds = next;
  }

  function clearDeferredHide(taskId: number) {
    const timer = deferredHideTimers.get(taskId);
    if (timer) {
      clearTimeout(timer);
      deferredHideTimers.delete(taskId);
    }
    if (deferredHiddenTaskIds.has(taskId)) {
      const next = new Set(deferredHiddenTaskIds);
      next.delete(taskId);
      deferredHiddenTaskIds = next;
    }
  }

  function scheduleDeferredHide(taskId: number) {
    clearDeferredHide(taskId);
    deferredHiddenTaskIds = new Set(deferredHiddenTaskIds).add(taskId);
    const timer = setTimeout(() => {
      deferredHideTimers.delete(taskId);
      if (deferredHiddenTaskIds.has(taskId)) {
        const next = new Set(deferredHiddenTaskIds);
        next.delete(taskId);
        deferredHiddenTaskIds = next;
        void syncWindowSize();
      }
    }, DEFERRED_HIDE_MS);
    deferredHideTimers.set(taskId, timer);
  }

  function replaceTasks(nextTasks: Task[]) {
    const currentTasksById = new Map(tasks.map((task) => [task.id, task]));
    tasks = nextTasks.map((task) => pendingTaskIds.has(task.id) ? (currentTasksById.get(task.id) ?? task) : task);
    for (const taskId of [...deferredHiddenTaskIds]) {
      const task = tasks.find((item) => item.id === taskId);
      if (!task || !task.isCompleted || config?.show_completed) {
        clearDeferredHide(taskId);
      }
    }
  }

  function getDesiredWindowHeight(): number | null {
    if (!config) return null;
    const baseHeight = 44 + 24 + 10 + 30;
    const taskHeight = 44;
    return Math.max(180, Math.min(baseHeight + visibleTasks.length * taskHeight, 800));
  }

  async function syncWindowSize() {
    const height = getDesiredWindowHeight();
    if (!config || height == null || height === lastAppliedHeight) return;
    await tick();
    await getCurrentWindow().setSize(new LogicalSize(config.width, height));
    lastAppliedHeight = height;
  }

  async function refreshTasks(mode: "initial" | "background" | "mutation-sync" = "background") {
    if (!config?.api_token || refreshInFlight) return;
    refreshInFlight = true;
    if (mode === "initial") {
      initialLoading = true;
    } else {
      isRefreshing = true;
    }
    const api = createApi(config.api_token);
    try {
      const result = await api.getTodayTasks();
      if (result !== null) {
        replaceTasks(result);
        await syncWindowSize();
      }
    } finally {
      refreshInFlight = false;
      if (mode === "initial") {
        initialLoading = false;
      } else {
        isRefreshing = false;
      }
    }
  }

  async function handleToggle(taskId: number, isCompleted: boolean) {
    if (!config?.api_token || pendingTaskIds.has(taskId)) return;
    const api = createApi(config.api_token);
    const nextCompleted = !isCompleted;

    addPendingTask(taskId);
    tasks = tasks.map((task) => (
      task.id === taskId
        ? { ...task, isCompleted: nextCompleted }
        : task
    ));

    if (nextCompleted && !config.show_completed) {
      scheduleDeferredHide(taskId);
    } else {
      clearDeferredHide(taskId);
    }

    await syncWindowSize();

    const success = nextCompleted
      ? await api.completeTask(taskId)
      : await api.uncompleteTask(taskId);

    if (!success) {
      clearDeferredHide(taskId);
      tasks = tasks.map((task) => (
        task.id === taskId
          ? { ...task, isCompleted }
          : task
      ));
      await syncWindowSize();
      removePendingTask(taskId);
      return;
    }

    removePendingTask(taskId);
    await refreshTasks("mutation-sync");
  }

  async function toggleTheme() {
    if (!config) return;
    config.theme = config.theme === "dark" ? "light" : "dark";
    applyTheme(config.theme, config.opacity);
    await saveConfig(config);
  }

  async function handleOpacityChange(value: number) {
    if (!config) return;
    config.opacity = value;
    applyTheme(config.theme, value);
    await saveConfig(config);
  }

  async function submitToken() {
    if (!config || !tokenInput.trim()) return;
    config.api_token = tokenInput.trim();
    await saveConfig(config);
    showTokenDialog = false;
    await refreshTasks("initial");
    startAutoRefresh();
  }

  function onContextMenu(e: MouseEvent) {
    e.preventDefault();
    contextMenu = { show: true, x: e.clientX, y: e.clientY };
  }

  function closeMenu() {
    contextMenu.show = false;
  }

  async function toggleShowCompleted() {
    if (!config) return;
    config.show_completed = !config.show_completed;
    await saveConfig(config);
    closeMenu();
    if (config.show_completed) {
      for (const taskId of [...deferredHiddenTaskIds]) clearDeferredHide(taskId);
    }
    await syncWindowSize();
  }

  function changeToken() {
    showTokenDialog = true;
    tokenInput = "";
    closeMenu();
  }

  async function quit() {
    if (config) await saveConfig(config);
    await getCurrentWindow().close();
  }
</script>

{#if showTokenDialog}
  <div class="token-dialog">
    <h3>Enter Weeek API Token</h3>
    <p>Settings &rarr; API &rarr; Create token</p>
    <input
      type="text"
      bind:value={tokenInput}
      placeholder="Paste your token..."
      onkeydown={(e) => e.key === "Enter" && submitToken()}
    />
    <button onclick={submitToken}>Connect</button>
  </div>
{:else if config}
  <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
  <div class="widget" oncontextmenu={onContextMenu} onclick={closeMenu}>
    <TitleBar
      themeName={config.theme}
      opacity={config.opacity}
      {isRefreshing}
      onRefresh={() => refreshTasks("background")}
      onToggleTheme={toggleTheme}
      onOpacityChange={handleOpacityChange}
    />
    <ProgressBar {completed} total={tasks.length} />
    <TaskList
      tasks={visibleTasks}
      {initialLoading}
      {pendingTaskIds}
      onToggle={handleToggle}
    />

    {#if contextMenu.show}
      <div class="context-menu" style="left: {contextMenu.x}px; top: {contextMenu.y}px;">
        <button onclick={() => refreshTasks("background")}>🔄 Refresh</button>
        <button onclick={changeToken}>🔑 Change token</button>
        <hr />
        <button onclick={toggleShowCompleted}>
          {config.show_completed ? "👁️ Hide completed" : "👁️ Show completed"}
        </button>
        <hr />
        <button onclick={quit}>❌ Quit</button>
      </div>
    {/if}
  </div>
{/if}

<style>
  .widget {
    display: flex;
    flex-direction: column;
    height: 100%;
    position: relative;
    background: var(--bg);
    border-radius: 12px;
    overflow: hidden;
  }

  .context-menu {
    position: fixed;
    background: var(--bg-header);
    border: 1px solid var(--border);
    border-radius: 8px;
    padding: 4px 0;
    min-width: 160px;
    box-shadow: 0 4px 12px rgba(0, 0, 0, 0.3);
    z-index: 100;
  }

  .context-menu button {
    display: block;
    width: 100%;
    padding: 6px 12px;
    background: none;
    border: none;
    color: var(--fg);
    font-size: 11px;
    text-align: left;
    cursor: pointer;
  }

  .context-menu button:hover {
    background: var(--bg-task-hover);
  }

  .context-menu hr {
    border: none;
    border-top: 1px solid var(--border);
    margin: 4px 0;
  }

  .token-dialog {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    height: 100vh;
    gap: 10px;
    padding: 20px;
    background: var(--bg);
    border-radius: 12px;
  }

  .token-dialog h3 {
    color: var(--fg);
    font-size: 14px;
  }

  .token-dialog p {
    color: var(--fg-dim);
    font-size: 11px;
  }

  .token-dialog input {
    width: 100%;
    padding: 8px 12px;
    background: var(--bg-task);
    color: var(--fg);
    border: 1px solid var(--border);
    border-radius: 6px;
    font-family: "Consolas", monospace;
    font-size: 11px;
    outline: none;
  }

  .token-dialog input:focus {
    border-color: var(--accent);
  }

  .token-dialog button {
    padding: 6px 20px;
    background: var(--accent);
    color: white;
    border: none;
    border-radius: 6px;
    cursor: pointer;
    font-size: 11px;
  }

  .token-dialog button:hover {
    opacity: 0.9;
  }
</style>
