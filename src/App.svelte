<script lang="ts">
  import { onMount, onDestroy, tick } from "svelte";
  import { listen } from "@tauri-apps/api/event";
  import { getCurrentWindow, primaryMonitor, availableMonitors } from "@tauri-apps/api/window";
  import { LogicalPosition, LogicalSize } from "@tauri-apps/api/dpi";
  import TitleBar from "./components/TitleBar.svelte";
  import ProgressBar from "./components/ProgressBar.svelte";
  import TaskList from "./components/TaskList.svelte";
  import { enable, isEnabled } from "@tauri-apps/plugin-autostart";
  import { createApi } from "./lib/api";
  import { loadConfig, saveConfig } from "./lib/config";
  import {
    canRenderTaskSurface,
    createInitialFailureScreenState,
    createInitialLoadingScreenState,
    createReadyScreenState,
    createRenderErrorScreenState,
    createRenderStaleScreenState,
    createStaleScreenState,
    createTokenErrorScreenState,
    type ScreenState,
  } from "./lib/screen-state";
  import { applyTheme } from "./lib/theme";
  import type { Config, Task } from "./lib/types";
  import "./app.css";

  let config = $state<Config | null>(null);
  let tasks = $state<Task[]>([]);
  let screenState = $state<ScreenState>(createInitialLoadingScreenState());
  let lastSuccessfulSyncAt = $state<Date | null>(null);
  let isRefreshing = $state(false);
  let showSettingsPanel = $state(false);
  let showTokenDialog = $state(false);
  let tokenInput = $state("");
  let refreshInterval: ReturnType<typeof setInterval> | null = null;
  let unlistenMove: (() => void) | null = null;
  let unlistenTrayAction: (() => void) | null = null;
  let contextMenu = $state({ show: false, x: 0, y: 0 });
  let pendingTaskIds = $state<Set<number>>(new Set());
  let deferredHiddenTaskIds = $state<Set<number>>(new Set());

  let refreshInFlight = false;
  let lastAppliedHeight: number | null = null;
  const deferredHideTimers = new Map<number, ReturnType<typeof setTimeout>>();
  const DEFERRED_HIDE_MS = 220;
  const DEFAULT_WINDOW_HEIGHT = 600;
  const MIN_VISIBLE_EDGE = 48;
  const STALE_BANNER_HEIGHT = 88;
  const WINDOWS_HIDDEN_COORDINATE = -32000;

  let completed = $derived(tasks.filter((t) => t.isCompleted).length);
  let visibleTasks = $derived.by(() => {
    const filtered = tasks.filter((task) => config?.show_completed || !task.isCompleted || deferredHiddenTaskIds.has(task.id));
    const active = filtered.filter((task) => !task.isCompleted);
    const done = filtered.filter((task) => task.isCompleted);
    return config?.show_completed ? [...active, ...done] : filtered;
  });
  let showsTaskSurface = $derived(canRenderTaskSurface(screenState));
  let staleState = $derived(screenState.kind === "stale" ? screenState : null);
  let canRetryBackground = $derived(
    staleState !== null
    && staleState.reason !== "unauthorized"
    && !isRefreshing
  );
  let showBackgroundRetry = $derived(staleState !== null && staleState.reason !== "unauthorized");
  let showBackgroundChangeToken = $derived(staleState?.reason === "unauthorized");
  let lastSuccessfulSyncLabel = $derived.by(() => {
    if (!lastSuccessfulSyncAt) return null;
    const now = new Date();
    const isSameDay = (
      now.getFullYear() === lastSuccessfulSyncAt.getFullYear()
      && now.getMonth() === lastSuccessfulSyncAt.getMonth()
      && now.getDate() === lastSuccessfulSyncAt.getDate()
    );

    return isSameDay
      ? `Last sync ${lastSuccessfulSyncAt.toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" })}`
      : `Last sync ${lastSuccessfulSyncAt.toLocaleString(undefined, {
        day: "2-digit",
        month: "short",
        hour: "2-digit",
        minute: "2-digit",
      })}`;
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

  onMount(() => {
    void initializeApp();
    void registerTrayActionListener();
  });

  onDestroy(() => {
    if (refreshInterval) clearInterval(refreshInterval);
    if (unlistenMove) unlistenMove();
    if (unlistenTrayAction) unlistenTrayAction();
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

  function getDesiredWindowHeight(options?: { includeSyncMeta?: boolean }): number | null {
    if (!config) return null;
    const baseHeight = 44 + 24 + 10 + 30;
    const staleBannerHeight = screenState.kind === "stale" ? STALE_BANNER_HEIGHT : 0;
    const shouldIncludeSyncMeta = options?.includeSyncMeta ?? (lastSuccessfulSyncAt !== null);
    const syncMetaHeight = shouldIncludeSyncMeta ? 22 : 0;
    const taskHeight = 44;
    return Math.max(180, Math.min(baseHeight + staleBannerHeight + syncMetaHeight + visibleTasks.length * taskHeight, 800));
  }

  async function syncWindowSize(options?: { includeSyncMeta?: boolean }): Promise<boolean> {
    const height = getDesiredWindowHeight(options);
    if (!config || height == null || height === lastAppliedHeight) return true;
    try {
      await tick();
      await getCurrentWindow().setSize(new LogicalSize(config.width, height));
      lastAppliedHeight = height;
      return true;
    } catch (error) {
      console.error("syncWindowSize failed:", error);
      return false;
    }
  }

  async function initializeApp() {
    screenState = createInitialLoadingScreenState();
    isRefreshing = false;

    try {
      const cfg = await loadConfig();
      config = cfg;
      lastSuccessfulSyncAt = cfg.last_successful_sync_at ? new Date(cfg.last_successful_sync_at) : null;
      applyTheme(cfg.theme, cfg.opacity);

      const win = getCurrentWindow();
      try {
        const startupPosition = await resolveStartupPosition(cfg);
        if (startupPosition) {
          await win.setPosition(startupPosition);
        }
      } catch (error) {
        console.error("resolve or apply startup position failed:", error);
      }

      try {
        if (await win.isMinimized()) {
          await win.unminimize();
        }
      } catch (error) {
        console.error("unminimize check failed:", error);
      }

      try {
        await win.show();
      } catch (error) {
        console.error("show window failed:", error);
      }

      if (!unlistenMove) {
        try {
          unlistenMove = await win.onMoved(async ({ payload }) => {
            if (config) {
              config.pos_x = isPersistableCoordinate(payload.x) ? payload.x : null;
              config.pos_y = isPersistableCoordinate(payload.y) ? payload.y : null;
              await saveConfig(config);
            }
          });
        } catch (error) {
          console.error("register onMoved listener failed:", error);
        }
      }

      try {
        if (!(await isEnabled())) {
          await enable();
        }
      } catch (error) {
        console.error("autostart setup failed:", error);
      }

      if (!cfg.api_token) {
        showSettingsPanel = false;
        showTokenDialog = true;
        screenState = createTokenErrorScreenState("Enter your Weeek API token to load tasks.");
        return;
      }

      showSettingsPanel = false;
      showTokenDialog = false;
      const loaded = await refreshTasks("initial");
      if (loaded) {
        startAutoRefresh();
      }
    } catch (error) {
      console.error("initializeApp failed:", error);
      screenState = createRenderErrorScreenState("Startup did not finish successfully. Try again or change the API token.");
    }
  }

  async function registerTrayActionListener() {
    unlistenTrayAction = await listen<string>("tray-action", async (event) => {
      const action = event.payload;
      if (action === "refresh") {
        await refreshTasks("background");
        return;
      }

      if (action === "open-settings") {
        openSettings();
      }
    });
  }

  function openSettings() {
    closeMenu();
    if (!config?.api_token) {
      showSettingsPanel = false;
      showTokenDialog = true;
      return;
    }
    showTokenDialog = false;
    showSettingsPanel = true;
  }

  function closeSettings() {
    showSettingsPanel = false;
  }

  async function retryInitialLoad() {
    if (refreshInFlight) return;
    await initializeApp();
  }

  async function retryBackgroundRefresh() {
    if (isRefreshing || !staleState || staleState.reason === "unauthorized") return;
    await refreshTasks("background");
  }

  async function refreshTasks(mode: "initial" | "background" | "mutation-sync" = "background"): Promise<boolean> {
    if (!config?.api_token || refreshInFlight) return false;
    refreshInFlight = true;
    if (mode === "initial") {
      screenState = createInitialLoadingScreenState();
    } else {
      isRefreshing = true;
    }
    const api = createApi(config.api_token);
    try {
      const result = await api.getTodayTasks();
      if (!result.ok) {
        if (mode === "initial") {
          screenState = createInitialFailureScreenState(result.reason, result.message);
        } else if (canRenderTaskSurface(screenState)) {
          screenState = createStaleScreenState(result.reason, result.message);
          await syncWindowSize();
        }
        return false;
      }

      replaceTasks(result.tasks);
      screenState = createReadyScreenState();
      const nextSuccessfulSyncAt = new Date();
      const resized = await syncWindowSize({ includeSyncMeta: true });
      if (!resized) {
        if (mode !== "initial") {
        screenState = createRenderStaleScreenState();
        }
        return mode === "initial";
      }
      lastSuccessfulSyncAt = nextSuccessfulSyncAt;
      if (config) {
        config.last_successful_sync_at = nextSuccessfulSyncAt.toISOString();
        await saveConfig(config);
      }
      return true;
    } finally {
      refreshInFlight = false;
      if (mode !== "initial") {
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
    showSettingsPanel = false;
    showTokenDialog = false;
    screenState = createInitialLoadingScreenState();
    const loaded = await refreshTasks("initial");
    if (loaded) {
      startAutoRefresh();
    }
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
    showSettingsPanel = false;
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
{:else if config && showsTaskSurface}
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
    {#if lastSuccessfulSyncLabel}
      <div class="sync-meta">{lastSuccessfulSyncLabel}</div>
    {/if}
    {#if showSettingsPanel && config}
      <div class="settings-overlay" onclick={closeSettings}>
        <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
        <div class="settings-panel" onclick={(event) => event.stopPropagation()}>
          <div class="settings-header">
            <h3>Settings</h3>
            <button class="settings-close" onclick={closeSettings}>✕</button>
          </div>

          <div class="settings-row">
            <span>Theme</span>
            <button onclick={toggleTheme}>
              {config.theme === "dark" ? "Switch to light" : "Switch to dark"}
            </button>
          </div>

          <div class="settings-row">
            <span>Opacity</span>
            <div class="settings-slider">
              <input
                type="range"
                min="20"
                max="100"
                step="5"
                value={config.opacity}
                oninput={(event) => handleOpacityChange(Number((event.target as HTMLInputElement).value))}
              />
              <span>{config.opacity}%</span>
            </div>
          </div>

          <div class="settings-row">
            <span>Completed tasks</span>
            <button onclick={toggleShowCompleted}>
              {config.show_completed ? "Hide completed" : "Show completed"}
            </button>
          </div>

          <div class="settings-row">
            <span>API token</span>
            <button onclick={changeToken}>Change token</button>
          </div>
        </div>
      </div>
    {/if}
    {#if staleState}
      <div class="stale-banner">
        <div class="stale-copy">
          <strong>{staleState.title}</strong>
          <span>{staleState.message}</span>
        </div>
        <div class="stale-actions">
          {#if showBackgroundRetry}
            <button onclick={() => void retryBackgroundRefresh()} disabled={!canRetryBackground}>
              {isRefreshing ? "Retrying..." : "Retry update"}
            </button>
          {/if}
          {#if showBackgroundChangeToken}
            <button onclick={changeToken}>Change token</button>
          {/if}
        </div>
      </div>
    {/if}
    <TaskList
      tasks={visibleTasks}
      isLoading={screenState.kind === "initial-loading"}
      {pendingTaskIds}
      onToggle={handleToggle}
    />

    {#if contextMenu.show}
      <div class="context-menu" style="left: {contextMenu.x}px; top: {contextMenu.y}px;">
        <button onclick={() => refreshTasks("background")}>🔄 Refresh</button>
        <button onclick={openSettings}>⚙️ Settings</button>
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
{:else if screenState.kind === "token-error" || screenState.kind === "network-error" || screenState.kind === "data-error" || screenState.kind === "render-error"}
  <div class="startup-error">
    <h3>{screenState.title}</h3>
    <p>{screenState.message}</p>
    {#if lastSuccessfulSyncLabel}
      <p class="startup-error-meta">{lastSuccessfulSyncLabel}</p>
    {/if}
    <div class="startup-error-actions">
      {#if screenState.kind === "token-error"}
        <button onclick={changeToken}>Change token</button>
      {:else}
        <button onclick={() => void retryInitialLoad()}>Retry</button>
      {/if}
    </div>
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

  .stale-banner {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    padding: 8px 12px;
    background: color-mix(in srgb, var(--accent) 14%, var(--bg));
    border-top: 1px solid var(--border);
    border-bottom: 1px solid var(--border);
  }

  .stale-copy {
    display: flex;
    flex: 1;
    flex-direction: column;
    gap: 2px;
    min-width: 0;
  }

  .stale-banner strong {
    color: var(--fg);
    font-size: 11px;
    font-weight: 600;
  }

  .stale-banner span {
    color: var(--fg-dim);
    font-size: 10px;
    line-height: 1.35;
  }

  .stale-actions {
    display: flex;
    gap: 6px;
    flex-shrink: 0;
  }

  .stale-actions button {
    padding: 6px 10px;
    background: var(--bg-task);
    border: 1px solid var(--border);
    border-radius: 7px;
    color: var(--fg);
    font-size: 10px;
    cursor: pointer;
  }

  .stale-actions button:hover {
    background: var(--bg-task-hover);
  }

  .stale-actions button:disabled {
    cursor: wait;
    opacity: 0.7;
  }

  .sync-meta {
    padding: 0 12px 6px;
    color: var(--fg-dim);
    font-size: 10px;
    line-height: 1.2;
  }

  .settings-overlay {
    position: absolute;
    inset: 0;
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 14px;
    background: rgba(0, 0, 0, 0.32);
    z-index: 150;
  }

  .settings-panel {
    width: 100%;
    max-width: 340px;
    display: flex;
    flex-direction: column;
    gap: 12px;
    padding: 14px;
    background: var(--bg-header);
    border: 1px solid var(--border);
    border-radius: 12px;
    box-shadow: 0 10px 30px rgba(0, 0, 0, 0.35);
  }

  .settings-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
  }

  .settings-header h3 {
    color: var(--fg);
    font-size: 13px;
  }

  .settings-close {
    padding: 4px 8px;
    background: none;
    border: 1px solid var(--border);
    border-radius: 8px;
    color: var(--fg-dim);
    cursor: pointer;
  }

  .settings-close:hover {
    background: var(--bg-task-hover);
    color: var(--fg);
  }

  .settings-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    color: var(--fg);
    font-size: 11px;
  }

  .settings-row button {
    padding: 6px 10px;
    background: var(--bg-task);
    border: 1px solid var(--border);
    border-radius: 8px;
    color: var(--fg);
    font-size: 11px;
    cursor: pointer;
    white-space: nowrap;
  }

  .settings-row button:hover {
    background: var(--bg-task-hover);
  }

  .settings-slider {
    display: flex;
    align-items: center;
    gap: 8px;
    min-width: 150px;
  }

  .settings-slider input[type="range"] {
    flex: 1;
    accent-color: var(--accent);
  }

  .settings-slider span {
    color: var(--fg-dim);
    font-size: 10px;
    min-width: 34px;
    text-align: right;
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

  .startup-error {
    display: flex;
    flex-direction: column;
    justify-content: center;
    height: 100vh;
    gap: 10px;
    padding: 20px;
    background: var(--bg);
    border-radius: 12px;
  }

  .startup-error h3 {
    color: var(--fg);
    font-size: 15px;
  }

  .startup-error p {
    color: var(--fg-dim);
    font-size: 12px;
    line-height: 1.5;
  }

  .startup-error-meta {
    color: var(--fg);
    font-size: 11px;
  }

  .startup-error-actions {
    display: flex;
    gap: 8px;
    margin-top: 6px;
  }

  .startup-error-actions button {
    padding: 8px 12px;
    background: var(--bg-task);
    border: 1px solid var(--border);
    border-radius: 8px;
    color: var(--fg);
    font-size: 12px;
    cursor: pointer;
  }

  .startup-error-actions button:hover {
    background: var(--bg-task-hover);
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
