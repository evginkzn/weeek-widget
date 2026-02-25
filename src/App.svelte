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

  let completed = $derived(tasks.filter((t) => t.isCompleted).length);

  onMount(async () => {
    const cfg = await loadConfig();
    config = cfg;
    applyTheme(cfg.theme);

    const win = getCurrentWindow();
    if (cfg.pos_x != null && cfg.pos_y != null) {
      await win.setPosition(new LogicalPosition(cfg.pos_x, cfg.pos_y));
    }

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
{/if}

<style>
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
