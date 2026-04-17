<script lang="ts">
  import { onMount, onDestroy, tick } from "svelte";
  import { listen } from "@tauri-apps/api/event";
  import { invoke } from "@tauri-apps/api/core";
  import { getCurrentWindow, primaryMonitor, availableMonitors } from "@tauri-apps/api/window";
  import { LogicalPosition, LogicalSize } from "@tauri-apps/api/dpi";
  import TitleBar from "./components/TitleBar.svelte";
  import ProgressBar from "./components/ProgressBar.svelte";
  import SettingsPanel from "./components/SettingsPanel.svelte";
  import TaskList from "./components/TaskList.svelte";
  import Icon from "./components/icons/Icon.svelte";
  import { disable, enable, isEnabled } from "@tauri-apps/plugin-autostart";
  import { createApi, type ConnectionTestResult } from "./lib/api";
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

  type DiagnosticErrorRecord = {
    title: string;
    message: string;
    at: Date;
  };

  type DiagnosticsMeta = {
    version: string;
    configDir: string;
  };

  let config = $state<Config | null>(null);
  let tasks = $state<Task[]>([]);
  let screenState = $state<ScreenState>(createInitialLoadingScreenState());
  let lastSuccessfulSyncAt = $state<Date | null>(null);
  let lastDiagnosticError = $state<DiagnosticErrorRecord | null>(null);
  let isRefreshing = $state(false);
  let showSettingsPanel = $state(false);
  let tokenInput = $state("");
  let tokenFeedback = $state<{ kind: "success" | "error" | "info"; message: string } | null>(null);
  let isCheckingToken = $state(false);
  let isSavingToken = $state(false);
  let autostartEnabled = $state(false);
  let autostartBusy = $state(false);
  let appVersion = $state("unknown");
  let configDirectory = $state<string | null>(null);
  let isOpeningConfigDirectory = $state(false);
  let workspaceId = $state<number | null>(null);
  let refreshInterval: ReturnType<typeof setInterval> | null = null;
  let unlistenMove: (() => void) | null = null;
  let unlistenTrayAction: (() => void) | null = null;
  let contextMenu = $state({ show: false, x: 0, y: 0 });
  let pendingTaskIds = $state<Set<number>>(new Set());
  let deferredHiddenTaskIds = $state<Set<number>>(new Set());
  let lastTrayStatusSignature = "";

  let refreshInFlight = false;
  let lastAppliedWindowSize: string | null = null;
  let latestWindowSyncRequest = 0;
  let appearanceSaveTimer: ReturnType<typeof setTimeout> | null = null;
  const deferredHideTimers = new Map<number, ReturnType<typeof setTimeout>>();
  const projectNameCache = new Map<number, string>();
  const parentTitleCache = new Map<number, string>();
  const DEFERRED_HIDE_MS = 220;
  const DEFAULT_WINDOW_HEIGHT = 600;
  const FONT_SCALE_BASELINE = 11;
  const MIN_FONT_SIZE = 10;
  const MAX_FONT_SIZE = 20;
  const MIN_WINDOW_WIDTH = 280;
  const MAX_WINDOW_WIDTH = 1200;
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
  let diagnosticsLastSyncLabel = $derived(
    lastSuccessfulSyncAt
      ? lastSuccessfulSyncAt.toLocaleString(undefined, {
        day: "2-digit",
        month: "short",
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
      })
      : "Never"
  );
  let diagnosticsLastErrorMessage = $derived(
    lastDiagnosticError
      ? `${lastDiagnosticError.title}. ${lastDiagnosticError.message}`
      : "No errors recorded in this session."
  );
  let diagnosticsLastErrorAtLabel = $derived(
    lastDiagnosticError
      ? lastDiagnosticError.at.toLocaleString(undefined, {
        day: "2-digit",
        month: "short",
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
      })
      : null
  );

  function getTrayStatusPayload(): { status: string; tooltip: string } {
    if (screenState.kind === "initial-loading" || isRefreshing) {
      return {
        status: "Refreshing",
        tooltip: "Weeek Widget: refreshing tasks",
      };
    }

    if (
      screenState.kind === "token-error"
      || (screenState.kind === "stale" && screenState.reason === "unauthorized")
    ) {
      return {
        status: "Token error",
        tooltip: "Weeek Widget: API token needs attention",
      };
    }

    if (
      screenState.kind === "network-error"
      || (screenState.kind === "stale" && (screenState.reason === "network" || screenState.reason === "server"))
    ) {
      return {
        status: "Connection error",
        tooltip: "Weeek Widget: unable to sync with Weeek",
      };
    }

    if (
      screenState.kind === "data-error"
      || screenState.kind === "render-error"
      || (
        screenState.kind === "stale"
        && (screenState.reason === "invalid-data" || screenState.reason === "unknown" || screenState.reason === "render")
      )
    ) {
      return {
        status: "Sync issue",
        tooltip: "Weeek Widget: the last update finished with an error",
      };
    }

    return {
      status: "Up to date",
      tooltip: "Weeek Widget: tasks are up to date",
    };
  }

  async function syncTrayStatus() {
    const { status, tooltip } = getTrayStatusPayload();
    const signature = `${status}|${tooltip}`;
    if (signature === lastTrayStatusSignature) return;

    lastTrayStatusSignature = signature;

    try {
      await invoke("set_tray_status", { status, tooltip });
    } catch (error) {
      lastTrayStatusSignature = "";
      console.error("syncTrayStatus failed:", error);
    }
  }

  function syncTokenInputFromConfig() {
    tokenInput = config?.api_token ?? "";
  }

  function rememberDiagnosticError(title: string, message: string) {
    lastDiagnosticError = {
      title,
      message,
      at: new Date(),
    };
  }

  function getFontScale() {
    return normalizeFontSize(config?.font_size ?? 12) / FONT_SCALE_BASELINE;
  }

  function applyFontSize(fontSize: number) {
    const normalizedFontSize = normalizeFontSize(fontSize);
    document.documentElement.style.setProperty("--app-font-scale", String(normalizedFontSize / FONT_SCALE_BASELINE));
    document.documentElement.style.setProperty("--app-font-size", `${normalizedFontSize}px`);
  }

  function normalizeFontSize(fontSize: number) {
    return Math.min(MAX_FONT_SIZE, Math.max(MIN_FONT_SIZE, fontSize));
  }

  function normalizeWindowWidth(width: number) {
    return Math.round(Math.min(MAX_WINDOW_WIDTH, Math.max(MIN_WINDOW_WIDTH, width)));
  }

  function resetTokenFeedback() {
    tokenFeedback = null;
  }

  async function loadDiagnosticsMeta() {
    try {
      const meta = await invoke<DiagnosticsMeta>("get_diagnostics_meta");
      appVersion = meta.version;
      configDirectory = meta.configDir;
    } catch (error) {
      console.error("loadDiagnosticsMeta failed:", error);
    }
  }

  async function loadWorkspaceInfo(token: string) {
    const result = await createApi(token).getWorkspaceInfo();
    if (result.ok) {
      workspaceId = result.workspaceId;
      return;
    }

    workspaceId = null;
    console.error("loadWorkspaceInfo failed:", result.message);
  }

  async function hydrateTaskContext(api: ReturnType<typeof createApi>, sourceTasks: Task[]): Promise<Task[]> {
    const tasksWithContext = sourceTasks.map((task) => ({ ...task }));

    const missingProjectIds = [...new Set(
      tasksWithContext
        .filter((task) => !task.projectName && task.projectId != null && !projectNameCache.has(task.projectId))
        .map((task) => task.projectId!)
    )];

    if (missingProjectIds.length > 0) {
      const projectsResult = await api.getProjects();
      if (projectsResult.ok) {
        for (const [id, title] of projectsResult.projects) {
          projectNameCache.set(id, title);
        }
      } else {
        console.error("getProjects failed:", projectsResult.message);
      }
    }

    const missingParentIds = [...new Set(
      tasksWithContext
        .filter((task) => !task.parentTitle && task.parentId != null && !parentTitleCache.has(task.parentId))
        .map((task) => task.parentId!)
    )];

    if (missingParentIds.length > 0) {
      const parentResults = await Promise.all(missingParentIds.map((parentId) => api.getTaskTitle(parentId)));
      for (const result of parentResults) {
        if (result.ok) {
          parentTitleCache.set(result.id, result.title);
        } else {
          console.error("getTaskTitle failed:", result.message);
        }
      }
    }

    return tasksWithContext.map((task) => ({
      ...task,
      projectName: task.projectName ?? (task.projectId != null ? (projectNameCache.get(task.projectId) ?? null) : null),
      parentTitle: task.parentTitle ?? (task.parentId != null ? (parentTitleCache.get(task.parentId) ?? null) : null),
    }));
  }

  function describeTokenCheckResult(result: ConnectionTestResult): { kind: "success" | "error"; message: string } {
    if (result.ok) {
      return {
        kind: "success",
        message: "Token is valid. You can save it and reload tasks.",
      };
    }

    if (result.reason === "unauthorized") {
      return {
        kind: "error",
        message: "Weeek rejected this token. Check that it is current and copied completely.",
      };
    }

    if (result.reason === "network" || result.reason === "server") {
      return {
        kind: "error",
        message: "Could not verify the token because Weeek is unavailable right now.",
      };
    }

    return {
      kind: "error",
      message: result.message,
    };
  }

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
    if (appearanceSaveTimer) clearTimeout(appearanceSaveTimer);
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
    const fontScale = getFontScale();
    const baseHeight = (44 + 24 + 10 + 30) * fontScale;
    const staleBannerHeight = screenState.kind === "stale" ? STALE_BANNER_HEIGHT * fontScale : 0;
    const shouldIncludeSyncMeta = options?.includeSyncMeta ?? (lastSuccessfulSyncAt !== null);
    const syncMetaHeight = shouldIncludeSyncMeta ? 22 * fontScale : 0;
    const taskHeight = 84 * fontScale;
    return Math.max(180, Math.min(baseHeight + staleBannerHeight + syncMetaHeight + visibleTasks.length * taskHeight, 800));
  }

  function scheduleAppearanceSave() {
    if (!config) return;
    if (appearanceSaveTimer) {
      clearTimeout(appearanceSaveTimer);
    }

    appearanceSaveTimer = setTimeout(() => {
      if (!config) return;
      void saveConfig(config).catch((error) => {
        console.error("saveConfig after appearance change failed:", error);
      });
      appearanceSaveTimer = null;
    }, 140);
  }

  async function syncWindowSize(options?: { includeSyncMeta?: boolean }): Promise<boolean> {
    const requestId = ++latestWindowSyncRequest;
    await tick();
    if (requestId !== latestWindowSyncRequest) return false;

    const height = getDesiredWindowHeight(options);
    if (!config || height == null) return true;

    const sizeSignature = `${config.width}x${height}`;
    if (sizeSignature === lastAppliedWindowSize) return true;
    try {
      await getCurrentWindow().setSize(new LogicalSize(config.width, height));
      lastAppliedWindowSize = sizeSignature;
      return true;
    } catch (error) {
      console.error("syncWindowSize failed:", error);
      return false;
    }
  }

  async function initializeApp() {
    screenState = createInitialLoadingScreenState();
    isRefreshing = false;
    await syncTrayStatus();

    try {
      const cfg = await loadConfig();
      config = cfg;
      config.font_size = normalizeFontSize(cfg.font_size);
      syncTokenInputFromConfig();
      lastSuccessfulSyncAt = cfg.last_successful_sync_at ? new Date(cfg.last_successful_sync_at) : null;
      applyTheme(cfg.theme, cfg.opacity);
      applyFontSize(config.font_size);
      await loadDiagnosticsMeta();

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
        autostartEnabled = await isEnabled();
      } catch (error) {
        console.error("autostart state check failed:", error);
      }

      if (!cfg.api_token) {
        workspaceId = null;
        showSettingsPanel = true;
        tokenFeedback = { kind: "info", message: "Enter a Weeek API token in settings to load tasks." };
        screenState = createTokenErrorScreenState("Enter your Weeek API token to load tasks.");
        rememberDiagnosticError(screenState.title, screenState.message);
        await syncTrayStatus();
        return;
      }

      showSettingsPanel = false;
      await loadWorkspaceInfo(cfg.api_token);
      const loaded = await refreshTasks("initial");
      if (loaded) {
        startAutoRefresh();
      }
    } catch (error) {
      console.error("initializeApp failed:", error);
      screenState = createRenderErrorScreenState("Startup did not finish successfully. Try again or change the API token.");
      rememberDiagnosticError(screenState.title, screenState.message);
      await syncTrayStatus();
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
    syncTokenInputFromConfig();
    resetTokenFeedback();
    showSettingsPanel = true;
  }

  function closeSettings() {
    showSettingsPanel = false;
    resetTokenFeedback();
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
    await syncTrayStatus();
    const api = createApi(config.api_token);
    try {
      const result = await api.getTodayTasks();
      if (!result.ok) {
        if (mode === "initial") {
          screenState = createInitialFailureScreenState(result.reason, result.message);
          rememberDiagnosticError(screenState.title, screenState.message);
        } else if (canRenderTaskSurface(screenState)) {
          screenState = createStaleScreenState(result.reason, result.message);
          rememberDiagnosticError(screenState.title, screenState.message);
          await syncWindowSize();
        }
        await syncTrayStatus();
        return false;
      }

      const hydratedTasks = await hydrateTaskContext(api, result.tasks);
      replaceTasks(hydratedTasks);
      screenState = createReadyScreenState();
      const nextSuccessfulSyncAt = new Date();
      const resized = await syncWindowSize({ includeSyncMeta: true });
      if (!resized) {
        if (mode !== "initial") {
          screenState = createRenderStaleScreenState();
          rememberDiagnosticError(screenState.title, screenState.message);
          await syncTrayStatus();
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
      await syncTrayStatus();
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
    scheduleAppearanceSave();
  }

  async function handleRefreshIntervalChange(value: number) {
    if (!config) return;
    config.refresh_interval_sec = value;
    await saveConfig(config);
    startAutoRefresh();
  }

  async function handleWidthChange(value: number) {
    if (!config) return;
    config.width = normalizeWindowWidth(value);
    scheduleAppearanceSave();
    await syncWindowSize({ includeSyncMeta: lastSuccessfulSyncAt !== null });
  }

  async function handleFontSizeChange(value: number) {
    if (!config) return;
    const normalizedFontSize = normalizeFontSize(value);
    config.font_size = normalizedFontSize;
    applyFontSize(normalizedFontSize);
    scheduleAppearanceSave();
    await syncWindowSize({ includeSyncMeta: lastSuccessfulSyncAt !== null });
  }

  async function handleAutostartToggle() {
    if (autostartBusy) return;
    autostartBusy = true;
    try {
      if (autostartEnabled) {
        await disable();
        autostartEnabled = false;
      } else {
        await enable();
        autostartEnabled = true;
      }
    } catch (error) {
      console.error("autostart toggle failed:", error);
    } finally {
      autostartBusy = false;
    }
  }

  async function resetWindowPosition() {
    try {
      await invoke("reset_window_position");
      if (config) {
        config.pos_x = null;
        config.pos_y = null;
        await saveConfig(config);
      }
    } catch (error) {
      console.error("resetWindowPosition failed:", error);
    }
  }

  async function openConfigDirectory() {
    if (isOpeningConfigDirectory) return;
    isOpeningConfigDirectory = true;
    try {
      await invoke("open_config_directory");
    } catch (error) {
      console.error("openConfigDirectory failed:", error);
      rememberDiagnosticError("Unable to open config folder", "The settings directory could not be opened automatically.");
    } finally {
      isOpeningConfigDirectory = false;
    }
  }

  async function checkToken() {
    const nextToken = tokenInput.trim();
    if (!nextToken || isCheckingToken || isSavingToken) return;

    isCheckingToken = true;
    resetTokenFeedback();

    try {
      const result = await createApi(nextToken).testConnection();
      tokenFeedback = describeTokenCheckResult(result);
    } finally {
      isCheckingToken = false;
    }
  }

  async function submitToken() {
    const nextToken = tokenInput.trim();
    if (!config || !nextToken || isSavingToken || isCheckingToken) return;

    isSavingToken = true;
    resetTokenFeedback();

    config.api_token = nextToken;
    syncTokenInputFromConfig();
    await saveConfig(config);
    screenState = createInitialLoadingScreenState();
    await syncTrayStatus();
    try {
      await loadWorkspaceInfo(nextToken);
      const loaded = await refreshTasks("initial");
      if (loaded) {
        tokenFeedback = { kind: "success", message: "Token saved. Tasks were refreshed successfully." };
        showSettingsPanel = false;
        startAutoRefresh();
        return;
      }

      tokenFeedback = screenState.kind === "token-error"
        ? { kind: "error", message: "Token was saved, but Weeek rejected it during reload." }
        : { kind: "error", message: "Token was saved, but tasks could not be reloaded yet." };
      showSettingsPanel = true;
    } finally {
      isSavingToken = false;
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
    openSettings();
  }

  async function quit() {
    if (config) await saveConfig(config);
    await getCurrentWindow().close();
  }
</script>

{#if config && showsTaskSurface}
  <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
  <div class="widget" oncontextmenu={onContextMenu} onclick={closeMenu}>
    <TitleBar
      themeName={config.theme}
      opacity={config.opacity}
      {isRefreshing}
      onRefresh={() => refreshTasks("background")}
      onOpenSettings={openSettings}
      onToggleTheme={toggleTheme}
      onOpacityChange={handleOpacityChange}
    />
    <ProgressBar {completed} total={tasks.length} />
    {#if lastSuccessfulSyncLabel}
      <div class="sync-meta">{lastSuccessfulSyncLabel}</div>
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
      {workspaceId}
      onToggle={handleToggle}
      onOpenTask={async (taskId) => {
        if (!workspaceId) return;
        try {
          await invoke("open_external_url", {
            url: `https://app.weeek.net/ws/${workspaceId}/task/${taskId}`,
          });
        } catch (error) {
          console.error("open task in Weeek failed:", error);
          rememberDiagnosticError("Unable to open task", "The task link could not be opened in the browser.");
        }
      }}
    />

    {#if contextMenu.show}
      <div class="context-menu" style="left: {contextMenu.x}px; top: {contextMenu.y}px;">
        <button onclick={() => refreshTasks("background")}>
          <span class="menu-item">
            <Icon name="refresh" size={15} />
            <span>Refresh</span>
          </span>
        </button>
        <button onclick={openSettings}>
          <span class="menu-item">
            <Icon name="settings" size={15} />
            <span>Settings</span>
          </span>
        </button>
        <button onclick={changeToken}>
          <span class="menu-item">
            <Icon name="key" size={15} />
            <span>Change token</span>
          </span>
        </button>
        <hr />
        <button onclick={toggleShowCompleted}>
          <span class="menu-item">
            <Icon name={config.show_completed ? "eye-off" : "eye"} size={15} />
            <span>{config.show_completed ? "Hide completed" : "Show completed"}</span>
          </span>
        </button>
        <hr />
        <button onclick={quit}>
          <span class="menu-item">
            <Icon name="power" size={15} />
            <span>Quit</span>
          </span>
        </button>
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
        <button onclick={openSettings}>Open settings</button>
      {:else}
        <button onclick={() => void retryInitialLoad()}>Retry</button>
        <button onclick={openSettings}>Open settings</button>
      {/if}
    </div>
  </div>
{/if}

{#if config}
  <SettingsPanel
    isOpen={showSettingsPanel}
    themeName={config.theme}
    opacity={config.opacity}
    showCompleted={config.show_completed}
    refreshIntervalSec={config.refresh_interval_sec}
    windowWidth={config.width}
    fontSize={config.font_size}
    tokenValue={tokenInput}
    tokenDirty={tokenInput.trim() !== (config.api_token ?? "").trim()}
    hasSavedToken={Boolean(config.api_token)}
    {autostartEnabled}
    {appVersion}
    lastSyncLabel={diagnosticsLastSyncLabel}
    lastErrorMessage={diagnosticsLastErrorMessage}
    lastErrorAtLabel={diagnosticsLastErrorAtLabel}
    {configDirectory}
    {isCheckingToken}
    {isSavingToken}
    {autostartBusy}
    {isOpeningConfigDirectory}
    {tokenFeedback}
    onClose={closeSettings}
    onToggleTheme={toggleTheme}
    onOpacityChange={handleOpacityChange}
    onToggleShowCompleted={toggleShowCompleted}
    onRefreshIntervalChange={handleRefreshIntervalChange}
    onWidthChange={handleWidthChange}
    onFontSizeChange={handleFontSizeChange}
    onToggleAutostart={handleAutostartToggle}
    onResetPosition={resetWindowPosition}
    onOpenConfigDirectory={openConfigDirectory}
    onTokenInput={(value) => { tokenInput = value; resetTokenFeedback(); }}
    onCheckToken={checkToken}
    onSubmitToken={submitToken}
  />
{/if}

<style>
  .widget {
    display: flex;
    flex-direction: column;
    height: 100%;
    position: relative;
    background: linear-gradient(
      180deg,
      color-mix(in srgb, var(--surface-shell) 82%, var(--surface-app)) 0%,
      var(--surface-shell) 100%
    );
    border: 1px solid color-mix(in srgb, var(--stroke-subtle) 58%, transparent);
    border-radius: 12px;
    box-shadow:
      0 10px 26px color-mix(in srgb, var(--text-primary) 6%, transparent),
      0 1px 0 color-mix(in srgb, var(--text-inverse) 4%, transparent) inset;
    overflow: hidden;
  }

  .stale-banner {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    padding: 8px 12px;
    background: linear-gradient(180deg, color-mix(in srgb, var(--status-info) 12%, var(--surface-card)) 0%, color-mix(in srgb, var(--status-info) 9%, var(--surface-shell)) 100%);
    border-top: 1px solid color-mix(in srgb, var(--status-info) 18%, var(--stroke-default));
    border-bottom: 1px solid color-mix(in srgb, var(--status-info) 18%, var(--stroke-default));
  }

  .stale-copy {
    display: flex;
    flex: 1;
    flex-direction: column;
    gap: 2px;
    min-width: 0;
  }

  .stale-banner strong {
    color: var(--text-primary);
    font-size: calc(var(--app-font-scale) * 11px);
    font-weight: 600;
  }

  .stale-banner span {
    color: var(--text-secondary);
    font-size: calc(var(--app-font-scale) * 10px);
    line-height: 1.35;
  }

  .stale-actions {
    display: flex;
    gap: 6px;
    flex-shrink: 0;
  }

  .stale-actions button {
    padding: 6px 10px;
    background: var(--surface-card);
    border: 1px solid var(--stroke-default);
    border-radius: 7px;
    color: var(--text-primary);
    font-size: calc(var(--app-font-scale) * 10px);
    cursor: pointer;
    transition: background 0.15s, border-color 0.15s, box-shadow 0.15s, color 0.15s;
  }

  .stale-actions button:hover {
    background: var(--surface-card-hover);
  }

  .stale-actions button:focus-visible {
    outline: none;
    background: var(--surface-card-hover);
    border-color: var(--action-primary);
    box-shadow: 0 0 0 1px var(--action-primary);
    color: var(--text-primary);
  }

  .stale-actions button:disabled {
    cursor: wait;
    opacity: 0.7;
  }

  .sync-meta {
    padding: 0 12px 6px;
    color: var(--text-secondary);
    font-size: calc(var(--app-font-scale) * 10px);
    line-height: 1.2;
  }

  .context-menu {
    position: fixed;
    background: linear-gradient(180deg, color-mix(in srgb, var(--surface-floating) 96%, var(--surface-app)) 0%, var(--surface-floating) 100%);
    border: 1px solid color-mix(in srgb, var(--stroke-subtle) 72%, var(--surface-app));
    border-radius: 10px;
    padding: 4px 0;
    min-width: 160px;
    box-shadow: 0 12px 28px color-mix(in srgb, var(--text-primary) 10%, transparent);
    z-index: 100;
  }

  .context-menu button {
    display: block;
    width: 100%;
    padding: 6px 12px;
    background: none;
    border: none;
    color: var(--text-primary);
    font-size: calc(var(--app-font-scale) * 11px);
    text-align: left;
    cursor: pointer;
    transition: background 0.15s, color 0.15s;
  }

  .context-menu button:hover {
    background: var(--surface-card-hover);
  }

  .context-menu button:focus-visible {
    outline: none;
    background: var(--surface-card-hover);
    color: var(--text-primary);
    box-shadow: inset 0 0 0 1px var(--action-primary);
  }

  .menu-item {
    display: inline-flex;
    align-items: center;
    gap: 8px;
  }

  .menu-item :global(svg) {
    flex-shrink: 0;
  }

  .context-menu hr {
    border: none;
    border-top: 1px solid var(--stroke-default);
    margin: 4px 0;
  }

  .startup-error {
    display: flex;
    flex-direction: column;
    justify-content: center;
    height: 100vh;
    gap: 10px;
    padding: 20px;
    background: linear-gradient(
      180deg,
      color-mix(in srgb, var(--surface-shell) 78%, var(--surface-app)) 0%,
      color-mix(in srgb, var(--surface-card) 90%, var(--surface-shell)) 100%
    );
    border: 1px solid color-mix(in srgb, var(--stroke-subtle) 58%, transparent);
    border-radius: 12px;
  }

  .startup-error h3 {
    color: var(--text-primary);
    font-size: calc(var(--app-font-scale) * 15px);
  }

  .startup-error p {
    color: var(--text-secondary);
    font-size: calc(var(--app-font-scale) * 12px);
    line-height: 1.5;
  }

  .startup-error-meta {
    color: var(--text-primary);
    font-size: calc(var(--app-font-scale) * 11px);
  }

  .startup-error-actions {
    display: flex;
    gap: 8px;
    margin-top: 6px;
  }

  .startup-error-actions button {
    padding: 8px 12px;
    background: var(--surface-card);
    border: 1px solid var(--stroke-default);
    border-radius: 8px;
    color: var(--text-primary);
    font-size: calc(var(--app-font-scale) * 12px);
    cursor: pointer;
    transition: background 0.15s, border-color 0.15s, box-shadow 0.15s, color 0.15s;
  }

  .startup-error-actions button:hover {
    background: var(--surface-card-hover);
  }

  .startup-error-actions button:focus-visible {
    outline: none;
    background: var(--surface-card-hover);
    border-color: var(--action-primary);
    box-shadow: 0 0 0 1px var(--action-primary);
    color: var(--text-primary);
  }

</style>
