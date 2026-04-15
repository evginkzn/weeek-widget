<!-- src/components/TaskItem.svelte -->
<script lang="ts">
  import type { Task } from "../lib/types";

  interface Props {
    task: Task;
    pending: boolean;
    onToggle: (taskId: number, isCompleted: boolean) => void;
  }

  let { task, pending, onToggle }: Props = $props();

  const priorityIcons: Record<number, string> = {
    0: "🟢", 1: "🟡", 2: "🔴", 3: "⏸️",
  };

  async function handleToggle() {
    if (pending) return;
    onToggle(task.id, task.isCompleted);
  }
</script>

<div
  class="task-row"
  class:done={task.isCompleted}
  class:pending
>
  <button class="checkbox" class:checked={task.isCompleted} onclick={handleToggle} disabled={pending}>
    {#if task.isCompleted}
      <svg viewBox="0 0 20 20" width="20" height="20">
        <circle cx="10" cy="10" r="8" fill="var(--checkbox-done)" />
        <path d="M6 10l3 3 5-6" stroke="white" stroke-width="2" fill="none" stroke-linecap="round" stroke-linejoin="round" />
      </svg>
    {:else}
      <svg viewBox="0 0 20 20" width="20" height="20">
        <circle cx="10" cy="10" r="8" fill="none" stroke="var(--checkbox)" stroke-width="2" />
      </svg>
    {/if}
  </button>

  <span class="title" class:strikethrough={task.isCompleted}>
    {task.title}
  </span>

  {#if task.priority != null && !task.isCompleted}
    <span class="priority">{priorityIcons[task.priority] ?? ""}</span>
  {/if}
</div>

<style>
  .task-row {
    display: flex;
    align-items: center;
    padding: 8px 10px;
    margin: 2px;
    background: var(--bg-task);
    border-radius: 8px;
    cursor: pointer;
    transition: background 0.15s;
    gap: 10px;
  }

  .task-row.pending {
    opacity: 0.72;
  }

  .task-row:hover {
    background: var(--bg-task-hover);
  }

  .task-row.done {
    background: var(--bg-task-done);
  }

  .checkbox {
    background: none;
    border: none;
    padding: 0;
    cursor: pointer;
    flex-shrink: 0;
    display: flex;
    transition: transform 0.15s;
  }

  .checkbox:hover {
    transform: scale(1.15);
  }

  .checkbox:disabled {
    cursor: wait;
  }

  .title {
    flex: 1;
    word-wrap: break-word;
    font-size: calc(var(--app-font-scale) * 12px);
    line-height: 1.4;
  }

  .strikethrough {
    text-decoration: line-through;
    color: var(--fg-done);
  }

  .priority {
    flex-shrink: 0;
    font-size: calc(var(--app-font-scale) * 10px);
  }
</style>
