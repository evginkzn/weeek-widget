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
    justify-content: space-between;
    padding: 6px 12px 2px;
    font-size: calc(var(--app-font-scale) * 9px);
    color: var(--text-secondary);
  }

  .track {
    height: 4px;
    background: var(--stroke-subtle);
    margin: 2px 12px 6px;
    border-radius: 2px;
    overflow: hidden;
  }

  .bar {
    height: 100%;
    background: var(--status-info);
    border-radius: 2px;
    transition: width 0.3s ease;
  }

  .bar.done {
    background: var(--status-success);
  }
</style>
