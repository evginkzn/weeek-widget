<!-- src/components/ProgressBar.svelte -->
<script lang="ts">
  interface Props {
    completed: number;
    total: number;
  }

  let { completed, total }: Props = $props();

  let ratio = $derived(total > 0 ? completed / total : 0);
  let allDone = $derived(ratio === 1);
  let label = $derived(total > 0 ? `${completed}/${total} done` : "No tasks");
</script>

<div class="status">
  <span class="date">
    {new Date().toLocaleDateString("ru-RU", { day: "numeric", month: "long", year: "numeric" })}
  </span>
  <span class="count">{label}</span>
</div>
<div class="track">
  <div
    class="bar"
    class:done={allDone}
    style="width: {ratio * 100}%"
  ></div>
</div>

<style>
  .status {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    padding: 7px 12px 4px;
    font-size: calc(var(--app-font-scale) * 9px);
    color: var(--text-secondary);
    line-height: 1.2;
  }

  .date {
    color: var(--text-primary);
    font-weight: 500;
  }

  .count {
    padding: 2px 8px;
    background: color-mix(in srgb, var(--surface-card) 92%, var(--surface-app));
    border: 1px solid var(--stroke-default);
    border-radius: 999px;
    color: var(--text-secondary);
    white-space: nowrap;
  }

  .track {
    height: 6px;
    background: color-mix(in srgb, var(--surface-card) 90%, var(--surface-app));
    margin: 0 12px 8px;
    border: 1px solid var(--stroke-default);
    border-radius: 999px;
    overflow: hidden;
    box-shadow: inset 0 1px 1px color-mix(in srgb, var(--text-primary) 8%, transparent);
  }

  .bar {
    height: 100%;
    background: linear-gradient(90deg, var(--status-info), color-mix(in srgb, var(--status-info) 72%, var(--action-primary)));
    border-radius: 999px;
    transition: width 0.3s ease, background 0.25s ease;
    box-shadow: inset 0 1px 0 color-mix(in srgb, var(--text-inverse) 26%, transparent);
  }

  .bar.done {
    background: linear-gradient(90deg, var(--status-success), color-mix(in srgb, var(--status-success) 72%, var(--action-primary)));
  }
</style>
