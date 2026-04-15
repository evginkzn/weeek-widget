<script lang="ts">
  import Icon from "./icons/Icon.svelte";

  const MIN_WINDOW_WIDTH = 280;
  const MAX_WINDOW_WIDTH = 1200;
  const WIDTH_STEP = 20;
  const UI_SCALE_PRESETS = [
    { label: "Compact", value: 10 },
    { label: "Small", value: 11 },
    { label: "Default", value: 12 },
    { label: "Comfort", value: 13 },
    { label: "Large", value: 14 },
    { label: "Wide", value: 16 },
  ];

  interface Props {
    isOpen: boolean;
    themeName: "dark" | "light";
    opacity: number;
    showCompleted: boolean;
    refreshIntervalSec: number;
    windowWidth: number;
    fontSize: number;
    tokenValue: string;
    tokenDirty: boolean;
    hasSavedToken: boolean;
    autostartEnabled: boolean;
    appVersion: string;
    lastSyncLabel: string;
    lastErrorMessage: string;
    lastErrorAtLabel: string | null;
    configDirectory: string | null;
    isCheckingToken: boolean;
    isSavingToken: boolean;
    autostartBusy: boolean;
    isOpeningConfigDirectory: boolean;
    tokenFeedback: { kind: "success" | "error" | "info"; message: string } | null;
    onClose: () => void;
    onToggleTheme: () => void;
    onOpacityChange: (value: number) => void;
    onToggleShowCompleted: () => void;
    onRefreshIntervalChange: (value: number) => void;
    onWidthChange: (value: number) => void;
    onFontSizeChange: (value: number) => void;
    onToggleAutostart: () => Promise<void> | void;
    onResetPosition: () => Promise<void> | void;
    onOpenConfigDirectory: () => Promise<void> | void;
    onTokenInput: (value: string) => void;
    onCheckToken: () => Promise<void> | void;
    onSubmitToken: () => Promise<void> | void;
  }

  let {
    isOpen,
    themeName,
    opacity,
    showCompleted,
    refreshIntervalSec,
    windowWidth,
    fontSize,
    tokenValue,
    tokenDirty,
    hasSavedToken,
    autostartEnabled,
    appVersion,
    lastSyncLabel,
    lastErrorMessage,
    lastErrorAtLabel,
    configDirectory,
    isCheckingToken,
    isSavingToken,
    autostartBusy,
    isOpeningConfigDirectory,
    tokenFeedback,
    onClose,
    onToggleTheme,
    onOpacityChange,
    onToggleShowCompleted,
    onRefreshIntervalChange,
    onWidthChange,
    onFontSizeChange,
    onToggleAutostart,
    onResetPosition,
    onOpenConfigDirectory,
    onTokenInput,
    onCheckToken,
    onSubmitToken,
  }: Props = $props();

  function handleOpacityInput(event: Event) {
    onOpacityChange(Number((event.target as HTMLInputElement).value));
  }

  function handleTokenInput(event: Event) {
    onTokenInput((event.target as HTMLInputElement).value);
  }

  function handleRefreshIntervalInput(event: Event) {
    onRefreshIntervalChange(Number((event.target as HTMLInputElement).value));
  }

  function handleWidthInput(event: Event) {
    const input = event.target as HTMLInputElement;
    if (input.value === "") return;

    const value = Number(input.value);
    if (Number.isFinite(value)) {
      onWidthChange(value);
    }
  }

  function adjustWidth(delta: number) {
    onWidthChange(windowWidth + delta);
  }

  function handleFontSizePreset(value: number) {
    onFontSizeChange(value);
  }

  let activeUiScaleValue = $derived(
    UI_SCALE_PRESETS.reduce((closest, preset) => (
      Math.abs(preset.value - fontSize) < Math.abs(closest.value - fontSize) ? preset : closest
    ), UI_SCALE_PRESETS[0]).value
  );
</script>

{#if isOpen}
  <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
  <div class="settings-overlay" onclick={onClose}>
    <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
    <section class="settings-panel" onclick={(event) => event.stopPropagation()}>
      <div class="settings-header">
        <div>
          <h3>Settings</h3>
          <p>All widget options are grouped here.</p>
        </div>
        <button class="settings-close" onclick={onClose} title="Close settings" aria-label="Close settings">
          <Icon name="close" size={15} />
        </button>
      </div>

      <div class="settings-section">
        <div class="settings-section-title">Connection</div>
        <label class="settings-field">
          <span>Weeek API token</span>
          <input
            type="text"
            value={tokenValue}
            placeholder="Paste your token..."
            oninput={handleTokenInput}
            onkeydown={(event) => event.key === "Enter" && onSubmitToken()}
          />
        </label>
        <div class="settings-note">
          Settings → API → Create token
        </div>
        <div class="settings-actions">
          <button class="settings-secondary" onclick={onCheckToken} disabled={!tokenValue.trim() || isCheckingToken || isSavingToken}>
            {isCheckingToken ? "Checking..." : "Check token"}
          </button>
          <button class="settings-primary" onclick={onSubmitToken} disabled={!tokenValue.trim() || isSavingToken || isCheckingToken}>
            {isSavingToken ? "Saving..." : hasSavedToken ? (tokenDirty ? "Save and reload" : "Reload with saved token") : "Connect token"}
          </button>
        </div>
        {#if tokenFeedback}
          <div class:feedback-success={tokenFeedback.kind === "success"} class:feedback-error={tokenFeedback.kind === "error"} class="settings-feedback">
            {tokenFeedback.message}
          </div>
        {/if}
      </div>

      <div class="settings-section">
        <div class="settings-section-title">Appearance</div>
        <div class="settings-row">
          <span>Theme</span>
          <button onclick={onToggleTheme}>
            {themeName === "dark" ? "Switch to light" : "Switch to dark"}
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
              value={opacity}
              oninput={handleOpacityInput}
            />
            <span>{opacity}%</span>
          </div>
        </div>
        <div class="settings-row">
          <span>Window width</span>
          <div class="settings-stepper">
            <button type="button" onclick={() => adjustWidth(-WIDTH_STEP)} aria-label="Decrease window width">
              -
            </button>
            <input
              type="number"
              min={MIN_WINDOW_WIDTH}
              max={MAX_WINDOW_WIDTH}
              step={WIDTH_STEP}
              value={windowWidth}
              oninput={handleWidthInput}
              aria-label="Window width in pixels"
            />
            <span>px</span>
            <button type="button" onclick={() => adjustWidth(WIDTH_STEP)} aria-label="Increase window width">
              +
            </button>
          </div>
        </div>
        <div class="settings-row">
          <span>UI scale</span>
          <div class="settings-presets">
            {#each UI_SCALE_PRESETS as preset}
              <button
                type="button"
                class:selected={activeUiScaleValue === preset.value}
                onclick={() => handleFontSizePreset(preset.value)}
              >
                <span>{preset.label}</span>
                <small>{preset.value}px</small>
              </button>
            {/each}
          </div>
        </div>
      </div>

      <div class="settings-section">
        <div class="settings-section-title">Tasks</div>
        <div class="settings-row">
          <span>Completed tasks</span>
          <button onclick={onToggleShowCompleted}>
            {showCompleted ? "Hide completed" : "Show completed"}
          </button>
        </div>
        <div class="settings-row">
          <span>Refresh interval</span>
          <div class="settings-slider">
            <input
              type="range"
              min="30"
              max="1800"
              step="30"
              value={refreshIntervalSec}
              oninput={handleRefreshIntervalInput}
            />
            <span>{refreshIntervalSec}s</span>
          </div>
        </div>
      </div>

      <div class="settings-section">
        <div class="settings-section-title">System</div>
        <div class="settings-row">
          <span>Autostart</span>
          <button onclick={onToggleAutostart} disabled={autostartBusy}>
            {autostartBusy ? "Applying..." : autostartEnabled ? "Disable" : "Enable"}
          </button>
        </div>
        <div class="settings-row">
          <span>Window position</span>
          <button onclick={onResetPosition}>Reset position</button>
        </div>
      </div>

      <div class="settings-section">
        <div class="settings-section-title">Diagnostics</div>
        <div class="diagnostics-row">
          <span class="diagnostics-label">App version</span>
          <span class="diagnostics-value">{appVersion}</span>
        </div>
        <div class="diagnostics-row">
          <span class="diagnostics-label">Last successful sync</span>
          <span class="diagnostics-value">{lastSyncLabel}</span>
        </div>
        <div class="diagnostics-row">
          <span class="diagnostics-label">Autostart state</span>
          <span class="diagnostics-value">{autostartEnabled ? "Enabled" : "Disabled"}</span>
        </div>
        <div class="diagnostics-stack">
          <span class="diagnostics-label">Last error</span>
          <span class="diagnostics-value">{lastErrorMessage}</span>
          {#if lastErrorAtLabel}
            <span class="diagnostics-meta">{lastErrorAtLabel}</span>
          {/if}
        </div>
        <div class="diagnostics-stack">
          <span class="diagnostics-label">Config directory</span>
          <span class="diagnostics-path">{configDirectory ?? "Unavailable"}</span>
        </div>
        <button
          class="settings-secondary"
          onclick={onOpenConfigDirectory}
          disabled={!configDirectory || isOpeningConfigDirectory}
        >
          {isOpeningConfigDirectory ? "Opening..." : "Open config folder"}
        </button>
      </div>
    </section>
  </div>
{/if}

<style>
  .settings-overlay {
    position: absolute;
    inset: 0;
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 14px;
    background: var(--surface-scrim);
    z-index: 150;
  }

  .settings-panel {
    width: 100%;
    max-width: 360px;
    max-height: calc(100vh - 28px);
    display: flex;
    flex-direction: column;
    gap: 14px;
    padding: 16px;
    overflow: auto;
    background: linear-gradient(180deg, color-mix(in srgb, var(--surface-floating) 96%, var(--surface-app)) 0%, var(--surface-floating) 100%);
    border: 1px solid color-mix(in srgb, var(--stroke-default) 92%, var(--surface-app));
    border-radius: 12px;
    box-shadow: 0 18px 42px rgba(15, 23, 42, 0.14);
    backdrop-filter: blur(10px);
  }

  .settings-header {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: 12px;
  }

  .settings-header h3 {
    color: var(--text-primary);
    font-size: calc(var(--app-font-scale) * 14px);
    letter-spacing: 0.01em;
  }

  .settings-header p {
    margin-top: 4px;
    color: var(--text-secondary);
    font-size: clamp(10px, calc(var(--app-font-scale) * 10px), 12px);
    line-height: 1.4;
  }

  .settings-close {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    padding: 4px 8px;
    background: var(--surface-card);
    border: 1px solid var(--stroke-default);
    border-radius: 8px;
    color: var(--text-secondary);
    cursor: pointer;
    transition: background 0.15s, color 0.15s, border-color 0.15s, box-shadow 0.15s;
  }

  .settings-close:hover {
    background: var(--surface-card-hover);
    color: var(--text-primary);
    border-color: color-mix(in srgb, var(--action-primary) 20%, var(--stroke-default));
  }

  .settings-close:focus-visible {
    outline: none;
    background: var(--surface-card-hover);
    color: var(--text-primary);
    border-color: var(--action-primary);
    box-shadow: 0 0 0 1px var(--action-primary);
  }

  .settings-close :global(svg) {
    display: block;
  }

  .settings-section {
    display: flex;
    flex-direction: column;
    gap: 10px;
    padding: 12px;
    background: color-mix(in srgb, var(--surface-card) 96%, var(--surface-app));
    border: 1px solid color-mix(in srgb, var(--stroke-default) 92%, var(--surface-app));
    border-radius: 10px;
    box-shadow: inset 0 1px 0 color-mix(in srgb, var(--text-inverse) 40%, transparent);
  }

  .settings-section-title {
    color: var(--text-primary);
    font-size: clamp(11px, calc(var(--app-font-scale) * 11px), 13px);
    font-weight: 700;
    text-transform: uppercase;
    letter-spacing: 0.04em;
  }

  .settings-field {
    display: flex;
    flex-direction: column;
    gap: 6px;
    color: var(--text-primary);
    font-size: clamp(11px, calc(var(--app-font-scale) * 11px), 13px);
  }

  .settings-field input {
    width: 100%;
    padding: 8px 10px;
    background: var(--surface-card);
    color: var(--text-primary);
    border: 1px solid var(--stroke-default);
    border-radius: 8px;
    font-family: "Consolas", monospace;
    font-size: clamp(11px, calc(var(--app-font-scale) * 11px), 13px);
    outline: none;
  }

  .settings-field input:focus {
    border-color: var(--action-primary);
  }

  .settings-note {
    color: var(--text-secondary);
    font-size: clamp(10px, calc(var(--app-font-scale) * 10px), 12px);
  }

  .settings-primary {
    padding: 7px 12px;
    background: var(--action-primary);
    color: var(--text-on-accent);
    border: none;
    border-radius: 8px;
    cursor: pointer;
    font-size: clamp(11px, calc(var(--app-font-scale) * 11px), 13px);
    transition: background 0.15s, opacity 0.15s, box-shadow 0.15s;
  }

  .settings-primary:hover {
    opacity: 0.92;
  }

  .settings-primary:focus-visible {
    outline: none;
    box-shadow: 0 0 0 1px var(--text-inverse), 0 0 0 3px color-mix(in srgb, var(--action-primary) 40%, transparent);
    opacity: 1;
  }

  .settings-primary:disabled {
    cursor: not-allowed;
    opacity: 0.65;
  }

  .settings-secondary {
    padding: 7px 12px;
    background: var(--surface-card);
    color: var(--text-primary);
    border: 1px solid var(--stroke-default);
    border-radius: 8px;
    cursor: pointer;
    font-size: clamp(11px, calc(var(--app-font-scale) * 11px), 13px);
    transition: background 0.15s, border-color 0.15s, box-shadow 0.15s, color 0.15s;
  }

  .settings-secondary:hover {
    background: var(--surface-card-hover);
  }

  .settings-secondary:focus-visible {
    outline: none;
    background: var(--surface-card-hover);
    border-color: var(--action-primary);
    box-shadow: 0 0 0 1px var(--action-primary);
    color: var(--text-primary);
  }

  .settings-secondary:disabled {
    cursor: not-allowed;
    opacity: 0.65;
  }

  .settings-actions {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
  }

  .settings-feedback {
    padding: 8px 10px;
    border-radius: 8px;
    font-size: clamp(10px, calc(var(--app-font-scale) * 10px), 12px);
    line-height: 1.4;
    border: 1px solid var(--stroke-default);
    color: var(--text-primary);
    background: color-mix(in srgb, var(--surface-card) 94%, var(--surface-app));
  }

  .feedback-success {
    border-color: color-mix(in srgb, var(--status-success) 45%, var(--stroke-default));
    background: color-mix(in srgb, var(--status-success) 12%, var(--surface-shell));
  }

  .feedback-error {
    border-color: color-mix(in srgb, var(--status-danger) 45%, var(--stroke-default));
    background: color-mix(in srgb, var(--status-danger) 12%, var(--surface-shell));
  }

  .settings-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    color: var(--text-primary);
    font-size: clamp(11px, calc(var(--app-font-scale) * 11px), 13px);
  }

  .settings-row button {
    padding: 6px 10px;
    background: var(--surface-card);
    border: 1px solid var(--stroke-default);
    border-radius: 8px;
    color: var(--text-primary);
    font-size: clamp(11px, calc(var(--app-font-scale) * 11px), 13px);
    cursor: pointer;
    white-space: nowrap;
    transition: background 0.15s, border-color 0.15s, color 0.15s, box-shadow 0.15s;
  }

  .settings-row button:hover {
    background: var(--surface-card-hover);
    border-color: color-mix(in srgb, var(--action-primary) 20%, var(--stroke-default));
  }

  .settings-row button:focus-visible {
    outline: none;
    background: var(--surface-card-hover);
    border-color: var(--action-primary);
    box-shadow: 0 0 0 1px var(--action-primary);
    color: var(--text-primary);
  }

  .settings-slider {
    display: flex;
    align-items: center;
    gap: 8px;
    min-width: 150px;
    padding: 6px 8px;
    background: color-mix(in srgb, var(--surface-card) 96%, var(--surface-app));
    border: 1px solid var(--stroke-default);
    border-radius: 8px;
  }

  .settings-stepper {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    margin-left: auto;
  }

  .settings-stepper button {
    width: 28px;
    height: 28px;
    padding: 0;
    border-radius: 8px;
  }

  .settings-stepper input[type="number"] {
    width: 78px;
    padding: 6px 8px;
    background: var(--surface-card);
    color: var(--text-primary);
    border: 1px solid var(--stroke-default);
    border-radius: 8px;
    font-family: "Consolas", monospace;
    font-size: clamp(11px, calc(var(--app-font-scale) * 11px), 13px);
    text-align: right;
    outline: none;
  }

  .settings-stepper input[type="number"]:focus {
    border-color: var(--action-primary);
  }

  .settings-stepper span {
    color: var(--text-secondary);
    font-size: clamp(10px, calc(var(--app-font-scale) * 10px), 12px);
  }

  .settings-slider input[type="range"] {
    flex: 1;
    accent-color: var(--action-primary);
  }

  .settings-slider input[type="range"]:focus-visible {
    outline: none;
    box-shadow: 0 0 0 1px var(--action-primary);
    border-radius: 999px;
  }

  .settings-slider span {
    color: var(--text-secondary);
    font-size: clamp(10px, calc(var(--app-font-scale) * 10px), 12px);
    min-width: 34px;
    text-align: right;
  }

  .settings-presets {
    display: flex;
    flex-wrap: wrap;
    justify-content: flex-end;
    gap: 6px;
    margin-left: auto;
  }

  .settings-presets button {
    display: inline-flex;
    flex-direction: column;
    align-items: center;
    gap: 2px;
    min-width: 72px;
    padding: 6px 8px;
    border-radius: 8px;
    line-height: 1.1;
  }

  .settings-presets button small {
    color: var(--text-secondary);
    font-size: clamp(9px, calc(var(--app-font-scale) * 9px), 11px);
  }

  .settings-presets button.selected {
    background: color-mix(in srgb, var(--action-primary) 12%, var(--surface-card));
    border-color: color-mix(in srgb, var(--action-primary) 32%, var(--stroke-default));
    color: var(--text-primary);
    box-shadow: inset 0 1px 0 color-mix(in srgb, var(--text-inverse) 26%, transparent);
  }

  .settings-presets button.selected small {
    color: var(--text-secondary);
  }

  .diagnostics-row,
  .diagnostics-stack {
    display: flex;
    flex-direction: column;
    gap: 4px;
    padding: 8px 10px;
    background: color-mix(in srgb, var(--surface-card) 94%, var(--surface-app));
    border: 1px solid color-mix(in srgb, var(--stroke-default) 92%, var(--surface-app));
    border-radius: 8px;
  }

  .diagnostics-label {
    color: var(--text-secondary);
    font-size: clamp(10px, calc(var(--app-font-scale) * 10px), 12px);
    text-transform: uppercase;
    letter-spacing: 0.04em;
  }

  .diagnostics-value {
    color: var(--text-primary);
    font-size: clamp(11px, calc(var(--app-font-scale) * 11px), 13px);
    line-height: 1.4;
    overflow-wrap: anywhere;
  }

  .diagnostics-meta {
    color: var(--text-secondary);
    font-size: clamp(10px, calc(var(--app-font-scale) * 10px), 12px);
  }

  .diagnostics-path {
    color: var(--text-primary);
    font-size: clamp(10px, calc(var(--app-font-scale) * 10px), 12px);
    line-height: 1.4;
    word-break: break-all;
  }
</style>
