import type { Task } from "./types";

const API_BASE = "https://api.weeek.net/public/v1";

export type TasksLoadFailureReason = "network" | "unauthorized" | "server" | "invalid-data" | "unknown";

export type TasksLoadResult =
  | { ok: true; tasks: Task[] }
  | { ok: false; reason: TasksLoadFailureReason; status?: number; message: string };

export type ConnectionTestResult =
  | { ok: true; message: string }
  | { ok: false; reason: TasksLoadFailureReason; status?: number; message: string };

function buildTasksLoadError(status: number): TasksLoadResult {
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

function isTask(value: unknown): value is Task {
  if (!value || typeof value !== "object") return false;
  const candidate = value as Partial<Task>;
  return (
    typeof candidate.id === "number"
    && typeof candidate.title === "string"
    && typeof candidate.isCompleted === "boolean"
    && (candidate.priority === null || typeof candidate.priority === "number")
  );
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
      if (!resp.ok) return buildTasksLoadError(resp.status);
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

      if (!Array.isArray(payload.tasks) || !payload.tasks.every(isTask)) {
        return {
          ok: false,
          reason: "invalid-data",
          message: "The Weeek API returned tasks in an unexpected format.",
        };
      }

      return { ok: true, tasks: payload.tasks };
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

      return buildTasksLoadError(resp.status);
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

  return { getTodayTasks, completeTask, uncompleteTask, testConnection };
}
