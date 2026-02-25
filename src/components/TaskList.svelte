<script lang="ts">
  import type { Task } from "../lib/types";
  import TaskItem from "./TaskItem.svelte";

  interface Props {
    tasks: Task[];
    showCompleted: boolean;
    loading: boolean;
    onToggle: (taskId: number, isCompleted: boolean) => void;
  }

  let { tasks, showCompleted, loading, onToggle }: Props = $props();

  let sortedTasks = $derived.by(() => {
    const active = tasks.filter((t) => !t.isCompleted);
    const done = tasks.filter((t) => t.isCompleted);
    return showCompleted ? [...active, ...done] : active;
  });
</script>

<div class="task-list">
  {#if loading}
    <div class="empty">⏳ Loading...</div>
  {:else if sortedTasks.length === 0}
    <div class="empty">🎉 No tasks for today!</div>
  {:else}
    {#each sortedTasks as task (task.id)}
      <TaskItem {task} {onToggle} />
    {/each}
  {/if}
</div>

<style>
  .task-list {
    flex: 1;
    overflow-y: auto;
    padding: 0 12px 8px;
  }

  .empty {
    text-align: center;
    color: var(--fg-dim);
    font-size: 12px;
    padding: 30px 0;
  }
</style>
