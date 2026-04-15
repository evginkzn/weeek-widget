<!-- src/components/TaskItem.svelte -->
<script lang="ts">
  import Icon from "./icons/Icon.svelte";
  import type { Task } from "../lib/types";

  interface Props {
    task: Task;
    pending: boolean;
    canOpen: boolean;
    onToggle: (taskId: number, isCompleted: boolean) => void;
    onOpenTask: (taskId: number) => void | Promise<void>;
  }

  let { task, pending, canOpen, onToggle, onOpenTask }: Props = $props();

  const priorityMeta: Record<number, { label: string; tone: "low" | "medium" | "high" | "hold" | "done" | "neutral" }> = {
    0: { label: "Low priority", tone: "low" },
    1: { label: "Medium priority", tone: "medium" },
    2: { label: "High priority", tone: "high" },
    3: { label: "On hold", tone: "hold" },
  };

  let projectLabel = $derived(task.projectName?.trim() || null);
  let parentLabel = $derived(task.parentTitle?.trim() || null);
  let visibleTags = $derived(task.tags.slice(0, 2));
  let hiddenTagsCount = $derived(Math.max(0, task.tags.length - visibleTags.length));

  let taskMeta = $derived.by(() => {
    const parts: string[] = [];

    if (task.isCompleted) {
      parts.push("Completed");
    } else if (task.priority != null) {
      const priority = priorityMeta[task.priority];
      if (priority?.label) {
        parts.push(task.priorityLabel ?? priority.label);
      }
    }

    if (parts.length === 0) return null;

    if (task.isCompleted) {
      return { label: parts.join(" • "), tone: "done" as const };
    }

    if (task.priority != null) {
      return {
        label: parts.join(" • "),
        tone: priorityMeta[task.priority]?.tone ?? "neutral",
      };
    }

    return { label: parts.join(" • "), tone: "neutral" as const };
  });

  async function handleToggle() {
    if (pending) return;
    onToggle(task.id, task.isCompleted);
  }

  async function handleOpenTask(event: MouseEvent) {
    event.stopPropagation();
    if (!canOpen) return;
    await onOpenTask(task.id);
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

  <div class="content">
    <div class="title-row">
      <span class="title" class:strikethrough={task.isCompleted}>
        {task.title}
      </span>
      {#if canOpen}
        <button
          class="open-link"
          type="button"
          title="Open in Weeek"
          aria-label="Open in Weeek"
          onclick={handleOpenTask}
        >
          <Icon name="external-link" size={13} />
        </button>
      {/if}
    </div>

    {#if projectLabel || parentLabel || visibleTags.length > 0 || hiddenTagsCount > 0 || taskMeta}
      <div class="meta-row">
        {#if projectLabel}
          <span class="project-chip" title={projectLabel}>{projectLabel}</span>
        {/if}
        {#if parentLabel}
          <span class="parent-chip" title={parentLabel}>{parentLabel}</span>
        {/if}
        {#each visibleTags as tag}
          <span class="tag-chip" title={tag}>#{tag}</span>
        {/each}
        {#if hiddenTagsCount > 0}
          <span class="tag-more" title={`${hiddenTagsCount} more tag${hiddenTagsCount === 1 ? "" : "s"}`}>+{hiddenTagsCount}</span>
        {/if}
        {#if taskMeta}
          <div class="meta-copy">
            <span
              class={`meta-marker meta-marker-${taskMeta.tone}`}
              title={taskMeta.label}
              aria-hidden="true"
            ></span>
            <span class="meta-label">{taskMeta.label}</span>
          </div>
        {/if}
      </div>
    {/if}
  </div>
</div>

<style>
  .task-row {
    display: flex;
    align-items: flex-start;
    padding: 10px 11px;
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
    margin-top: 1px;
    transition: transform 0.15s;
  }

  .checkbox:hover {
    transform: scale(1.15);
  }

  .checkbox:disabled {
    cursor: wait;
  }

  .content {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 5px;
  }

  .title-row {
    display: flex;
    align-items: flex-start;
    gap: 8px;
    min-width: 0;
  }

  .title {
    display: block;
    flex: 1;
    min-width: 0;
    word-wrap: break-word;
    font-size: calc(var(--app-font-scale) * 12px);
    line-height: 1.32;
    font-weight: 520;
  }

  .open-link {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    flex-shrink: 0;
    width: 22px;
    height: 22px;
    margin-top: -1px;
    padding: 0;
    border: 1px solid transparent;
    border-radius: 6px;
    background: transparent;
    color: var(--fg-dim);
    cursor: pointer;
    opacity: 0.72;
    transition: color 0.15s, background 0.15s, opacity 0.15s, border-color 0.15s;
  }

  .task-row:hover .open-link,
  .open-link:focus-visible {
    opacity: 1;
  }

  .open-link:hover,
  .open-link:focus-visible {
    background: color-mix(in srgb, var(--bg-task-hover) 82%, transparent);
    border-color: color-mix(in srgb, var(--border) 80%, transparent);
    color: var(--fg);
    outline: none;
  }

  .strikethrough {
    text-decoration: line-through;
    color: var(--fg-done);
  }

  .meta-row {
    display: flex;
    align-items: center;
    row-gap: 4px;
    column-gap: 6px;
    min-height: calc(var(--app-font-scale) * 10px);
    min-width: 0;
    flex-wrap: wrap;
  }

  .project-chip {
    flex: 0 1 16ch;
    max-width: 16ch;
    padding: 2px 7px;
    border-radius: 999px;
    background: color-mix(in srgb, var(--accent) 12%, var(--bg));
    border: 1px solid color-mix(in srgb, var(--accent) 18%, var(--border));
    color: color-mix(in srgb, var(--fg) 82%, var(--accent));
    font-size: calc(var(--app-font-scale) * 9px);
    line-height: 1.15;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .parent-chip {
    flex: 0 1 16ch;
    max-width: 16ch;
    padding: 2px 6px;
    border-radius: 6px;
    color: var(--fg-dim);
    background: color-mix(in srgb, var(--bg-task-hover) 72%, transparent);
    font-size: calc(var(--app-font-scale) * 9px);
    line-height: 1.15;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .tag-chip,
  .tag-more {
    flex: 0 1 12ch;
    max-width: 12ch;
    padding: 2px 6px;
    border-radius: 999px;
    background: color-mix(in srgb, var(--fg-dim) 12%, transparent);
    color: var(--fg-dim);
    font-size: calc(var(--app-font-scale) * 9px);
    line-height: 1.15;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .tag-chip {
    border: 1px solid color-mix(in srgb, var(--fg-dim) 12%, var(--border));
  }

  .tag-more {
    flex: 0 0 auto;
    max-width: none;
    color: color-mix(in srgb, var(--fg) 70%, var(--fg-dim));
  }

  .meta-copy {
    min-width: 0;
    flex: 1 1 14ch;
    display: flex;
    align-items: center;
    gap: 6px;
  }

  .meta-label {
    min-width: 0;
    color: var(--fg-dim);
    font-size: calc(var(--app-font-scale) * 10px);
    line-height: 1.2;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .meta-marker {
    flex-shrink: 0;
    width: 18px;
    height: 6px;
    border-radius: 999px;
    background: color-mix(in srgb, var(--fg-dim) 24%, transparent);
    border: 1px solid transparent;
  }

  .meta-marker-low {
    background: color-mix(in srgb, #2bb673 72%, transparent);
  }

  .meta-marker-medium {
    background: color-mix(in srgb, #d8a218 72%, transparent);
  }

  .meta-marker-high {
    background: color-mix(in srgb, #df5b66 76%, transparent);
  }

  .meta-marker-hold {
    background: transparent;
    border-color: color-mix(in srgb, var(--fg-dim) 55%, transparent);
  }

  .meta-marker-done {
    background: color-mix(in srgb, var(--checkbox-done) 70%, transparent);
  }

  .meta-marker-neutral {
    background: color-mix(in srgb, var(--fg-dim) 42%, transparent);
  }

  .task-row.done .project-chip,
  .task-row.done .parent-chip,
  .task-row.done .tag-chip,
  .task-row.done .tag-more,
  .task-row.done .meta-copy,
  .task-row.done .open-link {
    opacity: 0.76;
  }

  @media (max-width: 360px) {
    .meta-copy {
      flex-basis: 100%;
      order: 20;
    }

    .project-chip,
    .parent-chip {
      max-width: 13ch;
    }

    .tag-chip {
      max-width: 10ch;
    }
  }
</style>
