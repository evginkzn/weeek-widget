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
  let projectLabelMode = $derived.by(() => {
    if (!projectLabel) return null;
    return projectLabel.length > 16 ? "label" : "chip";
  });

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
  <button
    class="checkbox"
    class:checked={task.isCompleted}
    type="button"
    aria-label={task.isCompleted ? "Mark task incomplete" : "Mark task complete"}
    onclick={handleToggle}
    disabled={pending}
  >
    {#if task.isCompleted}
      <svg viewBox="0 0 20 20" width="20" height="20">
        <circle cx="10" cy="10" r="8" fill="var(--status-success)" />
        <path d="M6 10l3 3 5-6" stroke="white" stroke-width="2" fill="none" stroke-linecap="round" stroke-linejoin="round" />
      </svg>
    {:else}
      <svg viewBox="0 0 20 20" width="20" height="20">
        <circle cx="10" cy="10" r="8" fill="none" stroke="var(--status-info)" stroke-width="2" />
      </svg>
    {/if}
  </button>

  <div class="content">
    {#if parentLabel}
      <span class="parent-label" title={parentLabel}>{parentLabel}</span>
    {/if}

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

    {#if projectLabel || visibleTags.length > 0 || hiddenTagsCount > 0 || taskMeta}
      <div class="meta-row">
        {#if projectLabel && projectLabelMode === "chip"}
          <span class="project-chip" title={projectLabel}>{projectLabel}</span>
        {:else if projectLabel}
          <span class="project-label" title={projectLabel}>{projectLabel}</span>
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
    background: var(--surface-card);
    border-radius: 8px;
    border: 1px solid color-mix(in srgb, var(--stroke-subtle) 78%, transparent);
    box-shadow: 0 1px 0 color-mix(in srgb, var(--stroke-subtle) 62%, transparent);
    cursor: pointer;
    transition:
      background-color 0.16s ease,
      border-color 0.16s ease,
      box-shadow 0.16s ease,
      transform 0.16s ease;
    gap: 10px;
  }

  .task-row.pending {
    opacity: 0.72;
  }

  .task-row:hover {
    background: var(--surface-card-hover);
    border-color: color-mix(in srgb, var(--stroke-default) 88%, var(--action-primary));
    box-shadow: 0 6px 16px color-mix(in srgb, var(--text-primary) 9%, transparent);
    transform: translateY(-1px);
  }

  .task-row:focus-within {
    border-color: var(--action-primary);
    box-shadow:
      0 0 0 1px color-mix(in srgb, var(--action-primary) 54%, transparent),
      0 8px 20px color-mix(in srgb, var(--text-primary) 10%, transparent);
  }

  .task-row.done {
    background: color-mix(in srgb, var(--surface-card-done) 88%, var(--surface-shell));
    border-color: color-mix(in srgb, var(--stroke-subtle) 86%, var(--surface-shell));
  }

  .checkbox {
    background: none;
    border: none;
    padding: 0;
    cursor: pointer;
    flex-shrink: 0;
    display: flex;
    margin-top: 1px;
    transition: transform 0.15s, box-shadow 0.15s;
  }

  .checkbox:hover {
    transform: scale(1.15);
  }

  .checkbox:focus-visible {
    outline: none;
    box-shadow: 0 0 0 1px var(--action-primary);
    border-radius: 999px;
    transform: scale(1.08);
  }

  .checkbox:disabled {
    cursor: wait;
  }

  .content {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 4px;
  }

  .parent-label {
    display: block;
    min-width: 0;
    color: var(--text-tertiary);
    font-size: clamp(10px, calc(var(--app-font-scale) * 9px), 11px);
    line-height: 1.1;
    font-weight: 600;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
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
    line-height: 1.28;
    font-weight: 560;
    color: var(--text-primary);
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
    color: var(--text-secondary);
    cursor: pointer;
    opacity: 0.72;
    transition: color 0.15s, background 0.15s, opacity 0.15s, border-color 0.15s, box-shadow 0.15s;
  }

  .task-row:hover .open-link,
  .open-link:focus-visible {
    opacity: 1;
  }

  .open-link:hover,
  .open-link:focus-visible {
    background: color-mix(in srgb, var(--action-primary) 9%, var(--surface-card-hover));
    border-color: color-mix(in srgb, var(--action-primary) 28%, var(--stroke-default));
    color: var(--text-primary);
    outline: none;
  }

  .open-link:focus-visible {
    opacity: 1;
    box-shadow: 0 0 0 1px var(--action-primary);
  }

  .strikethrough {
    text-decoration: line-through;
    color: var(--text-secondary);
  }

  .meta-row {
    display: flex;
    align-items: center;
    row-gap: 4px;
    column-gap: 6px;
    min-height: calc(var(--app-font-scale) * 10px);
    min-width: 0;
    flex-wrap: wrap;
    margin-top: 1px;
  }

  .project-chip {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    flex: 0 1 16ch;
    max-width: 16ch;
    min-height: calc(var(--app-font-scale) * 18px);
    padding: 2px 8px;
    border-radius: 999px;
    background: color-mix(in srgb, var(--status-info) 14%, var(--surface-shell));
    border: 1px solid color-mix(in srgb, var(--status-info) 22%, var(--stroke-default));
    color: color-mix(in srgb, var(--text-primary) 78%, var(--status-info));
    font-size: clamp(10px, calc(var(--app-font-scale) * 10px), 12px);
    line-height: 1.05;
    text-align: center;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
    box-sizing: border-box;
  }

  .project-label {
    flex: 1 1 100%;
    order: -1;
    min-width: 0;
    color: var(--text-secondary);
    font-weight: 600;
    font-size: clamp(10px, calc(var(--app-font-scale) * 10px), 12px);
    line-height: 1.22;
    white-space: normal;
    overflow-wrap: anywhere;
  }

  .tag-chip,
  .tag-more {
    flex: 0 1 12ch;
    max-width: 12ch;
    padding: 2px 6px;
    border-radius: 999px;
    background: color-mix(in srgb, var(--text-secondary) 9%, var(--surface-shell));
    color: var(--text-secondary);
    font-size: clamp(10px, calc(var(--app-font-scale) * 9px), 11px);
    line-height: 1.15;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .tag-chip {
    border: 1px solid color-mix(in srgb, var(--text-secondary) 16%, var(--stroke-default));
  }

  .tag-more {
    flex: 0 0 auto;
    max-width: none;
    color: var(--text-primary);
  }

  .meta-copy {
    min-width: 0;
    flex: 1 1 14ch;
    display: flex;
    align-items: center;
    gap: 6px;
    padding: 2px 8px;
    border-radius: 999px;
    background: color-mix(in srgb, var(--text-secondary) 8%, var(--surface-shell));
    border: 1px solid color-mix(in srgb, var(--stroke-subtle) 82%, var(--text-secondary));
  }

  .meta-label {
    min-width: 0;
    color: var(--text-secondary);
    font-weight: 600;
    font-size: clamp(10px, calc(var(--app-font-scale) * 10px), 12px);
    line-height: 1.15;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .meta-marker {
    flex-shrink: 0;
    width: 16px;
    height: 6px;
    border-radius: 999px;
    background: color-mix(in srgb, var(--text-secondary) 20%, var(--surface-card));
    border: 1px solid transparent;
  }

  .meta-marker-low {
    background: color-mix(in srgb, var(--priority-low) 72%, var(--surface-card));
  }

  .meta-marker-medium {
    background: color-mix(in srgb, var(--priority-medium) 72%, var(--surface-card));
  }

  .meta-marker-high {
    background: color-mix(in srgb, var(--priority-high) 76%, var(--surface-card));
  }

  .meta-marker-hold {
    background: transparent;
    border-color: color-mix(in srgb, var(--priority-hold) 55%, transparent);
  }

  .meta-marker-done {
    background: color-mix(in srgb, var(--priority-complete) 70%, var(--surface-card));
  }

  .meta-marker-neutral {
    background: color-mix(in srgb, var(--text-secondary) 38%, var(--surface-card));
  }

  .task-row.done .project-chip,
  .task-row.done .parent-label,
  .task-row.done .tag-chip,
  .task-row.done .tag-more,
  .task-row.done .meta-copy {
    opacity: 0.94;
  }

  .task-row.done .title {
    color: var(--text-secondary);
  }

  .task-row.done .open-link {
    color: var(--text-tertiary);
  }

  @media (max-width: 360px) {
    .meta-copy {
      flex-basis: 100%;
      order: 20;
    }

    .project-chip,
    .parent-label {
      max-width: 13ch;
    }

    .project-label {
      font-size: calc(var(--app-font-scale) * 9px);
    }

    .tag-chip {
      max-width: 10ch;
    }
  }
</style>
