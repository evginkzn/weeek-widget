<!-- src/components/TitleBar.svelte -->
<script lang="ts">
  import { getCurrentWindow } from "@tauri-apps/api/window";
  import Icon from "./icons/Icon.svelte";

  interface Props {
    themeName: "dark" | "light";
    opacity: number;
    isRefreshing: boolean;
    onRefresh: () => Promise<void> | void;
    onOpenSettings: () => void;
    onToggleTheme: () => void;
    onOpacityChange: (value: number) => void;
  }

  let { themeName, opacity, isRefreshing, onRefresh, onOpenSettings, onToggleTheme, onOpacityChange }: Props = $props();

  let showOpacityPopup = $state(false);

  async function startDrag(e: MouseEvent) {
    if (e.button === 0) {
      await getCurrentWindow().startDragging();
    }
  }

  function stopDrag(e: MouseEvent) {
    e.stopPropagation();
  }

  async function close() {
    await getCurrentWindow().close();
  }

  function toggleOpacityPopup() {
    showOpacityPopup = !showOpacityPopup;
  }

  function handleOpacityInput(e: Event) {
    const value = Number((e.target as HTMLInputElement).value);
    onOpacityChange(value);
  }

  function closePopup() {
    showOpacityPopup = false;
  }
</script>

<svelte:window onclick={closePopup} />

<!-- svelte-ignore a11y_no_static_element_interactions -->
<header onmousedown={startDrag}>
  <div class="title">
    <span class="icon" aria-hidden="true">
      <Icon name="tasks" size={16} />
    </span>
    <span class="text">Today's Tasks</span>
  </div>
  <!-- svelte-ignore a11y_no_static_element_interactions -->
  <div class="controls" onmousedown={stopDrag}>
    <button onclick={onRefresh} title="Refresh" disabled={isRefreshing} class:refreshing={isRefreshing}>
      <span class="refresh-icon" aria-hidden="true">
        <Icon name="refresh" size={15} />
      </span>
    </button>
    <button onclick={onOpenSettings} title="Open settings">
      <Icon name="settings" size={15} />
    </button>
    <button onclick={onToggleTheme} title="Toggle theme">
      <Icon name={themeName === "dark" ? "sun" : "moon"} size={15} />
    </button>
    <div class="opacity-wrapper">
      <button onclick={(e) => { e.stopPropagation(); toggleOpacityPopup(); }} title="Opacity">
        <Icon name="droplet" size={15} />
      </button>
      {#if showOpacityPopup}
        <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
        <div class="opacity-popup" onclick={(e) => e.stopPropagation()}>
          <input
            type="range"
            min="20"
            max="100"
            step="5"
            value={opacity}
            oninput={handleOpacityInput}
          />
          <span class="opacity-value">{opacity}%</span>
        </div>
      {/if}
    </div>
    <button onclick={close} title="Close" class="close">
      <Icon name="close" size={15} />
    </button>
  </div>
</header>

<style>
  header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    background: var(--surface-header);
    padding: 8px 12px;
    cursor: grab;
  }

  .title {
    display: flex;
    align-items: center;
    gap: 6px;
  }

  .icon {
    display: inline-flex;
    color: var(--text-accent);
  }

  .text {
    font-size: calc(var(--app-font-scale) * 12px);
    font-weight: 600;
    color: var(--text-accent);
  }

  .controls {
    display: flex;
    align-items: center;
    gap: 2px;
  }

  button {
    background: none;
    border: none;
    color: var(--text-secondary);
    font-size: calc(var(--app-font-scale) * 11px);
    padding: 4px 6px;
    cursor: pointer;
    border-radius: 4px;
    transition: background 0.15s, color 0.15s, box-shadow 0.15s;
  }

  button:hover {
    background: var(--surface-card);
    color: var(--text-primary);
  }

  button:focus-visible {
    outline: none;
    box-shadow: 0 0 0 1px var(--action-primary);
    background: var(--surface-card);
    color: var(--text-primary);
  }

  .close:hover {
    background: var(--status-danger);
    color: var(--text-inverse);
  }

  .close:focus-visible {
    background: var(--status-danger);
    color: var(--text-inverse);
    box-shadow: 0 0 0 1px var(--text-inverse), 0 0 0 3px color-mix(in srgb, var(--status-danger) 45%, transparent);
  }

  button:disabled {
    cursor: wait;
    opacity: 0.7;
  }

  .refresh-icon {
    display: inline-flex;
  }

  button :global(svg) {
    display: block;
  }

  .refreshing .refresh-icon {
    animation: spin 0.8s linear infinite;
  }

  .opacity-wrapper {
    position: relative;
  }

  .opacity-popup {
    position: absolute;
    top: 100%;
    right: 0;
    margin-top: 6px;
    background: var(--surface-floating);
    border: 1px solid var(--stroke-default);
    border-radius: 8px;
    padding: 8px 12px;
    display: flex;
    align-items: center;
    gap: 8px;
    box-shadow: 0 4px 12px rgba(0, 0, 0, 0.3);
    z-index: 200;
    white-space: nowrap;
  }

  .opacity-popup input[type="range"] {
    width: 100px;
    accent-color: var(--action-primary);
    cursor: pointer;
  }

  .opacity-popup input[type="range"]:focus-visible {
    outline: none;
    box-shadow: 0 0 0 1px var(--action-primary);
    border-radius: 999px;
  }

  .opacity-value {
    font-size: calc(var(--app-font-scale) * 10px);
    color: var(--text-secondary);
    min-width: 32px;
    text-align: right;
  }

  @keyframes spin {
    from {
      transform: rotate(0deg);
    }

    to {
      transform: rotate(360deg);
    }
  }
</style>
