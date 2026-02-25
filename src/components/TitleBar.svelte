<!-- src/components/TitleBar.svelte -->
<script lang="ts">
  import { getCurrentWindow } from "@tauri-apps/api/window";

  interface Props {
    themeName: "dark" | "light";
    onRefresh: () => void;
    onToggleTheme: () => void;
  }

  let { themeName, onRefresh, onToggleTheme }: Props = $props();

  async function startDrag(e: MouseEvent) {
    if (e.button === 0) {
      await getCurrentWindow().startDragging();
    }
  }

  async function close() {
    await getCurrentWindow().close();
  }
</script>

<header onmousedown={startDrag}>
  <div class="title">
    <span class="icon">📋</span>
    <span class="text">Today's Tasks</span>
  </div>
  <div class="controls">
    <button onclick={onRefresh} title="Refresh">🔄</button>
    <button onclick={onToggleTheme} title="Toggle theme">
      {themeName === "dark" ? "🌙" : "☀️"}
    </button>
    <button onclick={close} title="Close" class="close">✕</button>
  </div>
</header>

<style>
  header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    background: var(--bg-header);
    padding: 8px 12px;
    cursor: grab;
  }

  .title {
    display: flex;
    align-items: center;
    gap: 6px;
  }

  .icon { font-size: 14px; }

  .text {
    font-size: 12px;
    font-weight: 600;
    color: var(--fg-header);
  }

  .controls {
    display: flex;
    gap: 2px;
  }

  button {
    background: none;
    border: none;
    color: var(--fg-dim);
    font-size: 11px;
    padding: 4px 6px;
    cursor: pointer;
    border-radius: 4px;
    transition: background 0.15s;
  }

  button:hover {
    background: var(--bg-task);
    color: var(--fg);
  }

  .close:hover {
    background: var(--accent-red);
    color: white;
  }
</style>
