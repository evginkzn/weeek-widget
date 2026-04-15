<script lang="ts">
  import Icon from "./icons/Icon.svelte";

  const DEFAULT_FONT_SIZE = 12;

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
    onWidthChange(Number((event.target as HTMLInputElement).value));
  }

  function handleFontSizeInput(event: Event) {
    onFontSizeChange(Number((event.target as HTMLInputElement).value));
  }

  let uiScaleLabel = $derived(`${Math.round((fontSize / DEFAULT_FONT_SIZE) * 100)}%`);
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
          <div class="settings-slider">
            <input
              type="range"
              min="280"
              max="640"
              step="20"
              value={windowWidth}
              oninput={handleWidthInput}
            />
            <span>{windowWidth}px</span>
          </div>
        </div>
        <div class="settings-row">
          <span>UI scale</span>
          <div class="settings-slider">
            <input
              type="range"
              min="9"
              max="20"
              step="1"
              value={fontSize}
              oninput={handleFontSizeInput}
            />
            <span>{uiScaleLabel}</span>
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
    background: rgba(0, 0, 0, 0.32);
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
    background: var(--bg-header);
    border: 1px solid var(--border);
    border-radius: 12px;
    box-shadow: 0 10px 30px rgba(0, 0, 0, 0.35);
  }

  .settings-header {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: 12px;
  }

  .settings-header h3 {
    color: var(--fg);
    font-size: calc(var(--app-font-scale) * 14px);
  }

  .settings-header p {
    margin-top: 4px;
    color: var(--fg-dim);
    font-size: calc(var(--app-font-scale) * 10px);
    line-height: 1.4;
  }

  .settings-close {
    display: inline-flex;
    align-items: center;
    justify-content: center;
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

  .settings-close :global(svg) {
    display: block;
  }

  .settings-section {
    display: flex;
    flex-direction: column;
    gap: 10px;
    padding: 12px;
    background: color-mix(in srgb, var(--bg) 82%, transparent);
    border: 1px solid var(--border);
    border-radius: 10px;
  }

  .settings-section-title {
    color: var(--fg);
    font-size: calc(var(--app-font-scale) * 11px);
    font-weight: 700;
    text-transform: uppercase;
    letter-spacing: 0.04em;
  }

  .settings-field {
    display: flex;
    flex-direction: column;
    gap: 6px;
    color: var(--fg);
    font-size: calc(var(--app-font-scale) * 11px);
  }

  .settings-field input {
    width: 100%;
    padding: 8px 10px;
    background: var(--bg-task);
    color: var(--fg);
    border: 1px solid var(--border);
    border-radius: 8px;
    font-family: "Consolas", monospace;
    font-size: calc(var(--app-font-scale) * 11px);
    outline: none;
  }

  .settings-field input:focus {
    border-color: var(--accent);
  }

  .settings-note {
    color: var(--fg-dim);
    font-size: calc(var(--app-font-scale) * 10px);
  }

  .settings-primary {
    padding: 7px 12px;
    background: var(--accent);
    color: white;
    border: none;
    border-radius: 8px;
    cursor: pointer;
    font-size: calc(var(--app-font-scale) * 11px);
  }

  .settings-primary:hover {
    opacity: 0.92;
  }

  .settings-primary:disabled {
    cursor: not-allowed;
    opacity: 0.65;
  }

  .settings-secondary {
    padding: 7px 12px;
    background: var(--bg-task);
    color: var(--fg);
    border: 1px solid var(--border);
    border-radius: 8px;
    cursor: pointer;
    font-size: calc(var(--app-font-scale) * 11px);
  }

  .settings-secondary:hover {
    background: var(--bg-task-hover);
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
    font-size: calc(var(--app-font-scale) * 10px);
    line-height: 1.4;
    border: 1px solid var(--border);
    color: var(--fg);
    background: color-mix(in srgb, var(--bg-task) 88%, transparent);
  }

  .feedback-success {
    border-color: color-mix(in srgb, #2bb673 45%, var(--border));
    background: color-mix(in srgb, #2bb673 12%, var(--bg));
  }

  .feedback-error {
    border-color: color-mix(in srgb, #e35d6a 45%, var(--border));
    background: color-mix(in srgb, #e35d6a 12%, var(--bg));
  }

  .settings-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    color: var(--fg);
    font-size: calc(var(--app-font-scale) * 11px);
  }

  .settings-row button {
    padding: 6px 10px;
    background: var(--bg-task);
    border: 1px solid var(--border);
    border-radius: 8px;
    color: var(--fg);
    font-size: calc(var(--app-font-scale) * 11px);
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
    font-size: calc(var(--app-font-scale) * 10px);
    min-width: 34px;
    text-align: right;
  }

  .diagnostics-row,
  .diagnostics-stack {
    display: flex;
    flex-direction: column;
    gap: 4px;
  }

  .diagnostics-label {
    color: var(--fg-dim);
    font-size: calc(var(--app-font-scale) * 10px);
    text-transform: uppercase;
    letter-spacing: 0.04em;
  }

  .diagnostics-value {
    color: var(--fg);
    font-size: calc(var(--app-font-scale) * 11px);
    line-height: 1.4;
  }

  .diagnostics-meta {
    color: var(--fg-dim);
    font-size: calc(var(--app-font-scale) * 10px);
  }

  .diagnostics-path {
    color: var(--fg);
    font-size: calc(var(--app-font-scale) * 10px);
    line-height: 1.4;
    word-break: break-all;
  }
</style>
