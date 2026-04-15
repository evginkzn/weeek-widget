<script lang="ts">
  import type { Task } from "../lib/types";
  import TaskItem from "./TaskItem.svelte";
  import Icon from "./icons/Icon.svelte";
  import { flip } from "svelte/animate";
  import { fade } from "svelte/transition";

  interface Props {
    tasks: Task[];
    isLoading: boolean;
    pendingTaskIds: Set<number>;
    workspaceId: number | null;
    onToggle: (taskId: number, isCompleted: boolean) => void;
    onOpenTask: (taskId: number) => void | Promise<void>;
  }

  let { tasks, isLoading, pendingTaskIds, workspaceId, onToggle, onOpenTask }: Props = $props();
</script>

<div class="task-list">
  {#if isLoading}
    <div class="empty" in:fade={{ duration: 120 }} out:fade={{ duration: 120 }}>
      <span class="empty-icon empty-icon-spinning" aria-hidden="true">
        <Icon name="refresh" size={18} />
      </span>
      <span>Loading...</span>
    </div>
  {:else if tasks.length === 0}
    <div class="empty" in:fade={{ duration: 120 }} out:fade={{ duration: 120 }}>
      <span class="empty-icon" aria-hidden="true">
        <Icon name="check-circle" size={18} />
      </span>
      <span>No tasks for today!</span>
    </div>
  {:else}
    {#each tasks as task (task.id)}
      <div animate:flip={{ duration: 180 }} in:fade={{ duration: 140 }} out:fade={{ duration: 140 }}>
        <TaskItem
          {task}
          pending={pendingTaskIds.has(task.id)}
          canOpen={workspaceId != null}
          {onToggle}
          {onOpenTask}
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
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 8px;
    text-align: center;
    color: var(--text-secondary);
    font-size: calc(var(--app-font-scale) * 12px);
    padding: 30px 0;
  }

  .empty-icon {
    display: inline-flex;
  }

  .empty-icon-spinning {
    animation: spin 0.8s linear infinite;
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
