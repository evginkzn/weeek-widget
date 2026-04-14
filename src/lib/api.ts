import type { Task } from "./types";

const API_BASE = "https://api.weeek.net/public/v1";

export function createApi(token: string) {
  const headers = {
    Authorization: `Bearer ${token}`,
    "Content-Type": "application/json",
    Accept: "application/json",
  };

  async function getTodayTasks(): Promise<Task[] | null> {
    const today = new Date();
    const day = `${String(today.getDate()).padStart(2, "0")}.${String(today.getMonth() + 1).padStart(2, "0")}.${today.getFullYear()}`;
    try {
      const resp = await fetch(`${API_BASE}/tm/tasks?day=${day}`, {
        headers,
        signal: AbortSignal.timeout(10000),
      });
      if (!resp.ok) return null;
      const data = await resp.json();
      if (data.success) return data.tasks ?? [];
      return null;
    } catch {
      return null;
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

  async function testConnection(): Promise<boolean> {
    try {
      const today = new Date();
      const day = `${String(today.getDate()).padStart(2, "0")}.${String(today.getMonth() + 1).padStart(2, "0")}.${today.getFullYear()}`;
      const resp = await fetch(`${API_BASE}/tm/tasks?day=${day}&perPage=1`, {
        headers,
        signal: AbortSignal.timeout(10000),
      });
      return resp.ok;
    } catch {
      return false;
    }
  }

  return { getTodayTasks, completeTask, uncompleteTask, testConnection };
}
