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
    gap: 12px;
    background: linear-gradient(180deg, color-mix(in srgb, var(--surface-header) 92%, var(--surface-shell)) 0%, var(--surface-header) 100%);
    padding: 8px 12px;
    cursor: grab;
    border-bottom: 1px solid var(--stroke-default);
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
    gap: 4px;
  }

  button {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    min-width: 28px;
    min-height: 28px;
    padding: 4px 7px;
    background: var(--surface-card);
    border: 1px solid var(--stroke-default);
    border-radius: 8px;
    color: var(--text-secondary);
    font-size: calc(var(--app-font-scale) * 11px);
    cursor: pointer;
    transition: background 0.15s, color 0.15s, border-color 0.15s, box-shadow 0.15s, transform 0.15s;
  }

  button:hover {
    background: var(--surface-card-hover);
    color: var(--text-primary);
    border-color: color-mix(in srgb, var(--action-primary) 20%, var(--stroke-default));
  }

  button:focus-visible {
    outline: none;
    box-shadow: 0 0 0 1px var(--action-primary);
    background: var(--surface-card-hover);
    color: var(--text-primary);
  }

  .close:hover {
    background: var(--status-danger);
    color: var(--text-inverse);
    border-color: color-mix(in srgb, var(--status-danger) 55%, var(--stroke-default));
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
    background: color-mix(in srgb, var(--surface-floating) 96%, var(--surface-shell));
    border: 1px solid color-mix(in srgb, var(--stroke-default) 92%, var(--surface-app));
    border-radius: 10px;
    padding: 10px 12px;
    display: flex;
    align-items: center;
    gap: 8px;
    box-shadow: 0 14px 28px rgba(15, 23, 42, 0.14);
    z-index: 200;
    white-space: nowrap;
  }

  .opacity-popup input[type="range"] {
    width: 110px;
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
    color: var(--text-primary);
    min-width: 34px;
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
