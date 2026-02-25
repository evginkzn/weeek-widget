<script lang="ts">
  import { onMount, onDestroy } from "svelte";
  import { getCurrentWindow } from "@tauri-apps/api/window";
  import { LogicalPosition, LogicalSize } from "@tauri-apps/api/dpi";
  import TitleBar from "./components/TitleBar.svelte";
  import ProgressBar from "./components/ProgressBar.svelte";
  import TaskList from "./components/TaskList.svelte";
  import { createApi } from "./lib/api";
  import { loadConfig, saveConfig } from "./lib/config";
  import { applyTheme } from "./lib/theme";
  import type { Config, Task } from "./lib/types";
  import "./app.css";

  let config = $state<Config | null>(null);
  let tasks = $state<Task[]>([]);
  let loading = $state(true);
  let showTokenDialog = $state(false);
  let tokenInput = $state("");
  let refreshInterval: ReturnType<typeof setInterval> | null = null;
  let unlistenMove: (() => void) | null = null;
  let contextMenu = $state({ show: false, x: 0, y: 0 });

  let completed = $derived(tasks.filter((t) => t.isCompleted).length);

  onMount(async () => {
    const cfg = await loadConfig();
    config = cfg;
    applyTheme(cfg.theme);

    const win = getCurrentWindow();
    if (cfg.pos_x != null && cfg.pos_y != null) {
      await win.setPosition(new LogicalPosition(cfg.pos_x, cfg.pos_y));
    }

    unlistenMove = await win.onMoved(async ({ payload }) => {
      if (config) {
        config.pos_x = payload.x;
        config.pos_y = payload.y;
        await saveConfig(config);
      }
    });

    if (!cfg.api_token) {
      showTokenDialog = true;
      loading = false;
    } else {
      await refreshTasks();
      startAutoRefresh();
    }
  });

  onDestroy(() => {
    if (refreshInterval) clearInterval(refreshInterval);
    if (unlistenMove) unlistenMove();
  });

  function startAutoRefresh() {
    if (refreshInterval) clearInterval(refreshInterval);
    refreshInterval = setInterval(refreshTasks, (config?.refresh_interval_sec ?? 300) * 1000);
  }

  async function refreshTasks() {
    if (!config?.api_token) return;
    loading = true;
    const api = createApi(config.api_token);
    tasks = await api.getTodayTasks();
    loading = false;

    // Resize window based on task count
    const baseHeight = 44 + 24 + 10 + 30;
    const taskHeight = 44;
    const visibleCount = config.show_completed
      ? tasks.length
      : tasks.filter((t) => !t.isCompleted).length;
    const height = Math.max(180, Math.min(baseHeight + visibleCount * taskHeight, 800));
    await getCurrentWindow().setSize(new LogicalSize(config.width, height));
  }

  async function handleToggle(taskId: number, isCompleted: boolean) {
    if (!config?.api_token) return;
    const api = createApi(config.api_token);
    const success = isCompleted
      ? await api.uncompleteTask(taskId)
      : await api.completeTask(taskId);
    if (success) await refreshTasks();
  }

  async function toggleTheme() {
    if (!config) return;
    config.theme = config.theme === "dark" ? "light" : "dark";
    applyTheme(config.theme);
    await saveConfig(config);
  }

  async function submitToken() {
    if (!config || !tokenInput.trim()) return;
    config.api_token = tokenInput.trim();
    await saveConfig(config);
    showTokenDialog = false;
    await refreshTasks();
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
    await refreshTasks();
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
      onRefresh={refreshTasks}
      onToggleTheme={toggleTheme}
    />
    <ProgressBar {completed} total={tasks.length} />
    <TaskList
      {tasks}
      showCompleted={config.show_completed}
      {loading}
      onToggle={handleToggle}
    />

    {#if contextMenu.show}
      <div class="context-menu" style="left: {contextMenu.x}px; top: {contextMenu.y}px;">
        <button onclick={refreshTasks}>🔄 Refresh</button>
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
