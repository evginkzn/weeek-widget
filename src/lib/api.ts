import type { Task, TaskTag } from "./types";

const API_BASE = "https://api.weeek.net/public/v1";

export type TasksLoadFailureReason = "network" | "unauthorized" | "server" | "invalid-data" | "unknown";

export type TasksLoadResult =
  | { ok: true; tasks: Task[] }
  | { ok: false; reason: TasksLoadFailureReason; status?: number; message: string };

export type ConnectionTestResult =
  | { ok: true; message: string }
  | { ok: false; reason: TasksLoadFailureReason; status?: number; message: string };

export type WorkspaceInfoResult =
  | { ok: true; workspaceId: number }
  | { ok: false; reason: TasksLoadFailureReason; status?: number; message: string };

export type ProjectsLookupResult =
  | { ok: true; projects: Map<number, string> }
  | { ok: false; reason: TasksLoadFailureReason; status?: number; message: string };

export type TagsLookupResult =
  | { ok: true; tags: Map<number, TaskTag> }
  | { ok: false; reason: TasksLoadFailureReason; status?: number; message: string };

export type TaskTitleResult =
  | { ok: true; id: number; title: string }
  | { ok: false; reason: TasksLoadFailureReason; status?: number; message: string };

const tagsCacheByToken = new Map<string, Map<number, TaskTag>>();

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object";
}

function getPath(source: Record<string, unknown>, path: string[]): unknown {
  let current: unknown = source;
  for (const segment of path) {
    if (!isRecord(current) || !(segment in current)) return null;
    current = current[segment];
  }
  return current;
}

function readString(source: Record<string, unknown>, paths: string[][]): string | null {
  for (const path of paths) {
    const value = getPath(source, path);
    if (typeof value === "string" && value.trim() !== "") {
      return value.trim();
    }
  }
  return null;
}

function readNumber(source: Record<string, unknown>, paths: string[][]): number | null {
  for (const path of paths) {
    const value = getPath(source, path);
    const parsed = typeof value === "number" ? value : (typeof value === "string" ? Number(value) : NaN);
    if (Number.isFinite(parsed)) {
      return parsed;
    }
  }
  return null;
}

function readBoolean(source: Record<string, unknown>, paths: string[][]): boolean | null {
  for (const path of paths) {
    const value = getPath(source, path);
    if (typeof value === "boolean") return value;
    if (typeof value === "number" && (value === 0 || value === 1)) return Boolean(value);
    if (typeof value === "string") {
      if (value === "true" || value === "1") return true;
      if (value === "false" || value === "0") return false;
    }
  }
  return null;
}

function readProjectIdFromLocations(source: Record<string, unknown>): number | null {
  const locations = getPath(source, ["locations"]);
  if (!Array.isArray(locations)) return null;

  for (const item of locations) {
    if (!isRecord(item)) continue;
    const projectId = readNumber(item, [["projectId"], ["project_id"]]);
    if (projectId != null) {
      return projectId;
    }
  }

  return null;
}

function normalizeTag(value: unknown, tagLookup?: Map<number, TaskTag>): TaskTag | null {
  if (typeof value === "string" && value.trim() !== "") {
    return {
      id: null,
      label: value.trim(),
      color: null,
    };
  }

  if (typeof value === "number" && Number.isFinite(value)) {
    return tagLookup?.get(value) ?? null;
  }

  if (!isRecord(value)) return null;

  const directLabel = readString(value, [
    ["name"],
    ["title"],
    ["label"],
    ["text"],
  ]);
  const directColor = readString(value, [
    ["color"],
    ["hex"],
    ["background"],
  ]);
  const id = readNumber(value, [
    ["id"],
    ["tagId"],
    ["tag_id"],
  ]);

  if (directLabel) {
    return {
      id,
      label: directLabel,
      color: directColor,
    };
  }

  if (id == null) return null;
  return tagLookup?.get(id) ?? null;
}

function tagNeedsLookup(value: unknown): boolean {
  if (typeof value === "number" && Number.isFinite(value)) {
    return true;
  }

  if (!isRecord(value)) return false;

  const directLabel = readString(value, [
    ["name"],
    ["title"],
    ["label"],
    ["text"],
  ]);

  if (directLabel) return false;

  const id = readNumber(value, [
    ["id"],
    ["tagId"],
    ["tag_id"],
  ]);

  return id != null;
}

function readTags(source: Record<string, unknown>, paths: string[][], tagLookup?: Map<number, TaskTag>): TaskTag[] {
  for (const path of paths) {
    const value = getPath(source, path);
    if (!Array.isArray(value)) continue;

    const tags = value
      .map((item) => normalizeTag(item, tagLookup))
      .filter((tag): tag is TaskTag => Boolean(tag));

    if (tags.length > 0) {
      const uniqueTags = new Map<string, TaskTag>();
      for (const tag of tags) {
        const key = tag.id != null ? `id:${tag.id}` : `label:${tag.label}`;
        if (!uniqueTags.has(key)) {
          uniqueTags.set(key, tag);
        }
      }
      return [...uniqueTags.values()];
    }
  }

  return [];
}

function taskNeedsTagLookup(source: unknown): boolean {
  if (!isRecord(source)) return false;

  for (const path of [["tags"], ["labels"], ["tag_list"]]) {
    const value = getPath(source, path);
    if (!Array.isArray(value)) continue;
    if (value.some(tagNeedsLookup)) {
      return true;
    }
  }

  return false;
}

function normalizePriorityLabel(priority: number | null, source: Record<string, unknown>): string | null {
  const fromPayload = readString(source, [
    ["priorityLabel"],
    ["priority_label"],
    ["priorityName"],
    ["priority_name"],
    ["priority", "title"],
    ["priority", "name"],
  ]);

  if (fromPayload) return fromPayload;
  if (priority === 0) return "Low priority";
  if (priority === 1) return "Medium priority";
  if (priority === 2) return "High priority";
  if (priority === 3) return "On hold";
  return null;
}

function buildApiFailure(status: number): { ok: false; reason: TasksLoadFailureReason; status?: number; message: string } {
  if (status === 401 || status === 403) {
    return {
      ok: false,
      reason: "unauthorized",
      status,
      message: "The Weeek API token was rejected.",
    };
  }

  if (status >= 500) {
    return {
      ok: false,
      reason: "server",
      status,
      message: "The Weeek API is temporarily unavailable.",
    };
  }

  return {
    ok: false,
    reason: "unknown",
    status,
    message: `Unexpected API response (${status}).`,
  };
}

function parseTask(value: unknown, tagLookup?: Map<number, TaskTag>): Task | null {
  if (!isRecord(value)) return null;

  const id = readNumber(value, [["id"], ["taskId"], ["task_id"]]);
  const title = readString(value, [["title"], ["name"], ["text"]]);
  const isCompleted = readBoolean(value, [["isCompleted"], ["is_completed"], ["completed"]]);

  if (id == null || title == null || isCompleted == null) {
    return null;
  }

  const priority = readNumber(value, [
    ["priority"],
    ["priority", "id"],
    ["priority", "level"],
    ["priority_level"],
  ]);
  const projectId = readNumber(value, [
    ["projectId"],
    ["project_id"],
  ]) ?? readProjectIdFromLocations(value);
  const parentId = readNumber(value, [
    ["parentId"],
    ["parent_id"],
  ]);

  return {
    id,
    title,
    isCompleted,
    priority,
    projectId,
    parentId,
    projectName: readString(value, [
      ["projectName"],
      ["project_name"],
      ["project", "name"],
      ["project", "title"],
      ["project", "label"],
      ["locations", "0", "project", "name"],
      ["locations", "0", "project", "title"],
      ["locations", "0", "projectName"],
    ]),
    parentTitle: readString(value, [
      ["parentTitle"],
      ["parent_title"],
      ["parent", "title"],
      ["parent", "name"],
      ["parentTask", "title"],
      ["parent_task", "title"],
    ]),
    tags: readTags(value, [
      ["tags"],
      ["labels"],
      ["tag_list"],
    ], tagLookup),
    priorityLabel: normalizePriorityLabel(priority, value),
  };
}

function extractTagsArray(data: Record<string, unknown>): unknown[] | null {
  const candidates: unknown[] = [
    data.tags,
    data.data,
    data.items,
    data.results,
    getPath(data, ["data", "tags"]),
    getPath(data, ["data", "items"]),
    getPath(data, ["result", "tags"]),
    getPath(data, ["result", "items"]),
  ];

  for (const candidate of candidates) {
    if (Array.isArray(candidate)) {
      return candidate;
    }
  }

  return null;
}

function parseTagLookup(data: Record<string, unknown>): Map<number, TaskTag> | null {
  const items = extractTagsArray(data);
  if (!items) return null;

  const tags = new Map<number, TaskTag>();
  for (const item of items) {
    if (!isRecord(item)) continue;

    const id = readNumber(item, [
      ["id"],
      ["tagId"],
      ["tag_id"],
    ]);
    const title = readString(item, [
      ["title"],
      ["name"],
      ["label"],
      ["text"],
    ]);

    const color = readString(item, [
      ["color"],
      ["hex"],
      ["background"],
    ]);

    if (id != null && title) {
      tags.set(id, {
        id,
        label: title,
        color,
      });
    }
  }

  return tags;
}

export function createApi(token: string) {
  const headers = {
    Authorization: `Bearer ${token}`,
    "Content-Type": "application/json",
    Accept: "application/json",
  };
  async function getTags(forceRefresh = false): Promise<TagsLookupResult> {
    const cached = tagsCacheByToken.get(token);
    if (!forceRefresh && cached) {
      return { ok: true, tags: new Map(cached) };
    }

    try {
      const resp = await fetch(`${API_BASE}/ws/tags?perPage=500`, {
        headers,
        signal: AbortSignal.timeout(10000),
      });
      if (!resp.ok) return buildApiFailure(resp.status);

      let data: unknown;
      try {
        data = await resp.json();
      } catch {
        return {
          ok: false,
          reason: "invalid-data",
          message: "The Weeek API returned invalid JSON.",
        };
      }

      if (!isRecord(data)) {
        return {
          ok: false,
          reason: "invalid-data",
          message: "The Weeek API returned an unexpected tags payload.",
        };
      }

      if ("success" in data && data.success !== true) {
        return {
          ok: false,
          reason: "unknown",
          message: "The Weeek API returned an unsuccessful tags response.",
        };
      }

      const tags = parseTagLookup(data);
      if (tags == null) {
        return {
          ok: false,
          reason: "invalid-data",
          message: "The Weeek API returned tags in an unexpected format.",
        };
      }

      tagsCacheByToken.set(token, tags);
      return { ok: true, tags: new Map(tags) };
    } catch (error) {
      const isTimeout = error instanceof DOMException && (error.name === "TimeoutError" || error.name === "AbortError");
      return {
        ok: false,
        reason: "network",
        message: isTimeout
          ? "The request to the Weeek API timed out."
          : "The network request to the Weeek API failed.",
      };
    }
  }

  async function getTodayTasks(): Promise<TasksLoadResult> {
    const today = new Date();
    const day = `${String(today.getDate()).padStart(2, "0")}.${String(today.getMonth() + 1).padStart(2, "0")}.${today.getFullYear()}`;
    try {
      const resp = await fetch(`${API_BASE}/tm/tasks?day=${day}`, {
        headers,
        signal: AbortSignal.timeout(10000),
      });
      if (!resp.ok) return buildApiFailure(resp.status);
      let data: unknown;
      try {
        data = await resp.json();
      } catch {
        return {
          ok: false,
          reason: "invalid-data",
          message: "The Weeek API returned invalid JSON.",
        };
      }

      if (!data || typeof data !== "object") {
        return {
          ok: false,
          reason: "invalid-data",
          message: "The Weeek API returned an unexpected payload.",
        };
      }

      const payload = data as { success?: unknown; tasks?: unknown };
      if (payload.success !== true) {
        return {
          ok: false,
          reason: "unknown",
          message: "The Weeek API returned an unsuccessful response.",
        };
      }

      if (payload.tasks == null) {
        return { ok: true, tasks: [] };
      }

      if (!Array.isArray(payload.tasks)) {
        return {
          ok: false,
          reason: "invalid-data",
          message: "The Weeek API returned tasks in an unexpected format.",
        };
      }

      const requiresTagLookup = payload.tasks.some(taskNeedsTagLookup);
    let tagLookup: Map<number, TaskTag> | undefined;

      if (requiresTagLookup) {
        const tagsResult = await getTags();
        tagLookup = tagsResult.ok ? tagsResult.tags : undefined;
      }

      const tasks = payload.tasks.map((task) => parseTask(task, tagLookup));
      if (tasks.some((task) => task == null)) {
        return {
          ok: false,
          reason: "invalid-data",
          message: "The Weeek API returned tasks in an unexpected format.",
        };
      }

      return { ok: true, tasks: tasks as Task[] };
    } catch (error) {
      const isTimeout = error instanceof DOMException && (error.name === "TimeoutError" || error.name === "AbortError");
      return {
        ok: false,
        reason: "network",
        message: isTimeout
          ? "The request to the Weeek API timed out."
          : "The network request to the Weeek API failed.",
      };
    }
  }

  async function completeTask(taskId: number): Promise<boolean> {
    try {
      const resp = await fetch(`${API_BASE}/tm/tasks/${taskId}/complete`, {
        method: "POST",
        headers,
        signal: AbortSignal.timeout(10000),
      });
      const data = await resp.json();
      return data.success ?? false;
    } catch {
      return false;
    }
  }

  async function uncompleteTask(taskId: number): Promise<boolean> {
    try {
      const resp = await fetch(`${API_BASE}/tm/tasks/${taskId}/uncomplete`, {
        method: "POST",
        headers,
        signal: AbortSignal.timeout(10000),
      });
      const data = await resp.json();
      return data.success ?? false;
    } catch {
      return false;
    }
  }

  async function testConnection(): Promise<ConnectionTestResult> {
    try {
      const today = new Date();
      const day = `${String(today.getDate()).padStart(2, "0")}.${String(today.getMonth() + 1).padStart(2, "0")}.${today.getFullYear()}`;
      const resp = await fetch(`${API_BASE}/tm/tasks?day=${day}&perPage=1`, {
        headers,
        signal: AbortSignal.timeout(10000),
      });
      if (resp.ok) {
        return {
          ok: true,
          message: "The Weeek API accepted the token.",
        };
      }

      return buildApiFailure(resp.status);
    } catch (error) {
      const isTimeout = error instanceof DOMException && (error.name === "TimeoutError" || error.name === "AbortError");
      return {
        ok: false,
        reason: "network",
        message: isTimeout
          ? "The request to the Weeek API timed out."
          : "The network request to the Weeek API failed.",
      };
    }
  }

  async function getWorkspaceInfo(): Promise<WorkspaceInfoResult> {
    try {
      const resp = await fetch(`${API_BASE}/ws`, {
        headers,
        signal: AbortSignal.timeout(10000),
      });
      if (!resp.ok) return buildApiFailure(resp.status);

      let data: unknown;
      try {
        data = await resp.json();
      } catch {
        return {
          ok: false,
          reason: "invalid-data",
          message: "The Weeek API returned invalid JSON.",
        };
      }

      if (!isRecord(data) || data.success !== true || !isRecord(data.workspace)) {
        return {
          ok: false,
          reason: "invalid-data",
          message: "The Weeek API returned an unexpected workspace payload.",
        };
      }

      const workspaceId = readNumber(data.workspace, [["id"]]);
      if (workspaceId == null) {
        return {
          ok: false,
          reason: "invalid-data",
          message: "The Weeek API workspace payload is missing the workspace id.",
        };
      }

      return { ok: true, workspaceId };
    } catch (error) {
      const isTimeout = error instanceof DOMException && (error.name === "TimeoutError" || error.name === "AbortError");
      return {
        ok: false,
        reason: "network",
        message: isTimeout
          ? "The request to the Weeek API timed out."
          : "The network request to the Weeek API failed.",
      };
    }
  }

  async function getProjects(): Promise<ProjectsLookupResult> {
    try {
      const resp = await fetch(`${API_BASE}/tm/projects?perPage=500`, {
        headers,
        signal: AbortSignal.timeout(10000),
      });
      if (!resp.ok) return buildApiFailure(resp.status);

      let data: unknown;
      try {
        data = await resp.json();
      } catch {
        return {
          ok: false,
          reason: "invalid-data",
          message: "The Weeek API returned invalid JSON.",
        };
      }

      if (!isRecord(data) || data.success !== true || !Array.isArray(data.projects)) {
        return {
          ok: false,
          reason: "invalid-data",
          message: "The Weeek API returned an unexpected projects payload.",
        };
      }

      const projects = new Map<number, string>();
      for (const item of data.projects) {
        if (!isRecord(item)) continue;
        const id = readNumber(item, [["id"]]);
        const title = readString(item, [["title"], ["name"]]);
        if (id != null && title) {
          projects.set(id, title);
        }
      }

      return { ok: true, projects };
    } catch (error) {
      const isTimeout = error instanceof DOMException && (error.name === "TimeoutError" || error.name === "AbortError");
      return {
        ok: false,
        reason: "network",
        message: isTimeout
          ? "The request to the Weeek API timed out."
          : "The network request to the Weeek API failed.",
      };
    }
  }

  async function getTaskTitle(taskId: number): Promise<TaskTitleResult> {
    try {
      const resp = await fetch(`${API_BASE}/tm/tasks/${taskId}`, {
        headers,
        signal: AbortSignal.timeout(10000),
      });
      if (!resp.ok) return buildApiFailure(resp.status);

      let data: unknown;
      try {
        data = await resp.json();
      } catch {
        return {
          ok: false,
          reason: "invalid-data",
          message: "The Weeek API returned invalid JSON.",
        };
      }

      if (!isRecord(data) || data.success !== true || !isRecord(data.task)) {
        return {
          ok: false,
          reason: "invalid-data",
          message: "The Weeek API returned an unexpected task payload.",
        };
      }

      const id = readNumber(data.task, [["id"]]);
      const title = readString(data.task, [["title"], ["name"]]);
      if (id == null || title == null) {
        return {
          ok: false,
          reason: "invalid-data",
          message: "The Weeek API task payload is missing id or title.",
        };
      }

      return { ok: true, id, title };
    } catch (error) {
      const isTimeout = error instanceof DOMException && (error.name === "TimeoutError" || error.name === "AbortError");
      return {
        ok: false,
        reason: "network",
        message: isTimeout
          ? "The request to the Weeek API timed out."
          : "The network request to the Weeek API failed.",
      };
    }
  }

  return { getTodayTasks, getTags, completeTask, uncompleteTask, testConnection, getWorkspaceInfo, getProjects, getTaskTitle };
}
