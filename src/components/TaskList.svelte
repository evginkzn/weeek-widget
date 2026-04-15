<script lang="ts">
  import type { Task } from "../lib/types";
  import TaskItem from "./TaskItem.svelte";
  import { flip } from "svelte/animate";
  import { fade } from "svelte/transition";

  interface Props {
    tasks: Task[];
    isLoading: boolean;
    pendingTaskIds: Set<number>;
    onToggle: (taskId: number, isCompleted: boolean) => void;
  }

  let { tasks, isLoading, pendingTaskIds, onToggle }: Props = $props();
</script>

<div class="task-list">
  {#if isLoading}
    <div class="empty" in:fade={{ duration: 120 }} out:fade={{ duration: 120 }}>⏳ Loading...</div>
  {:else if tasks.length === 0}
    <div class="empty" in:fade={{ duration: 120 }} out:fade={{ duration: 120 }}>🎉 No tasks for today!</div>
  {:else}
    {#each tasks as task (task.id)}
      <div animate:flip={{ duration: 180 }} in:fade={{ duration: 140 }} out:fade={{ duration: 140 }}>
        <TaskItem
          {task}
          pending={pendingTaskIds.has(task.id)}
          {onToggle}
        />
      </div>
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
    font-size: calc(var(--app-font-scale) * 12px);
    padding: 30px 0;
  }
</style>
