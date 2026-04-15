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
      <div class="task-wrapper" animate:flip={{ duration: 180 }} in:fade={{ duration: 140 }} out:fade={{ duration: 140 }}>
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
    padding: 0 12px 10px;
  }

  .task-wrapper {
    margin-bottom: 6px;
  }

  .empty {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 10px;
    text-align: center;
    color: var(--text-secondary);
    font-size: calc(var(--app-font-scale) * 12px);
    line-height: 1.35;
    padding: 26px 16px;
    margin: 10px auto 0;
    max-width: 260px;
    border: 1px solid color-mix(in srgb, var(--stroke-subtle) 82%, transparent);
    border-radius: 14px;
    background: color-mix(in srgb, var(--surface-card) 84%, var(--surface-shell));
    box-shadow: 0 1px 0 color-mix(in srgb, var(--stroke-subtle) 58%, transparent);
  }

  .empty-icon {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 34px;
    height: 34px;
    border-radius: 999px;
    background: color-mix(in srgb, var(--action-primary) 10%, var(--surface-shell));
    border: 1px solid color-mix(in srgb, var(--action-primary) 18%, var(--stroke-default));
    color: var(--action-primary);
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
