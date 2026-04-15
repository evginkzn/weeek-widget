import type { Task } from "./types";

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

export type TaskTitleResult =
  | { ok: true; id: number; title: string }
  | { ok: false; reason: TasksLoadFailureReason; status?: number; message: string };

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

function normalizeTag(value: unknown): string | null {
  if (typeof value === "string" && value.trim() !== "") {
    return value.trim();
  }

  if (!isRecord(value)) return null;

  return readString(value, [
    ["name"],
    ["title"],
    ["label"],
    ["text"],
  ]);
}

function readTags(source: Record<string, unknown>, paths: string[][]): string[] {
  for (const path of paths) {
    const value = getPath(source, path);
    if (!Array.isArray(value)) continue;

    const tags = value
      .map(normalizeTag)
      .filter((tag): tag is string => Boolean(tag));

    if (tags.length > 0) {
      return [...new Set(tags)];
    }
  }

  return [];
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

function parseTask(value: unknown): Task | null {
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
  ]);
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
    ]),
    priorityLabel: normalizePriorityLabel(priority, value),
  };
}

export function createApi(token: string) {
  const headers = {
    Authorization: `Bearer ${token}`,
    "Content-Type": "application/json",
    Accept: "application/json",
  };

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

      const tasks = payload.tasks.map(parseTask);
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

  return { getTodayTasks, completeTask, uncompleteTask, testConnection, getWorkspaceInfo, getProjects, getTaskTitle };
}
