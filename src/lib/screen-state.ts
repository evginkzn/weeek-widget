import type { TasksLoadFailureReason } from "./api";

export type ScreenState =
  | { kind: "initial-loading"; title: string; message: string }
  | { kind: "ready" }
  | { kind: "stale"; reason: TasksLoadFailureReason | "render"; title: string; message: string }
  | { kind: "token-error"; title: string; message: string }
  | { kind: "network-error"; title: string; message: string }
  | { kind: "data-error"; title: string; message: string }
  | { kind: "render-error"; title: string; message: string };

export type TaskSurfaceScreenState = Extract<ScreenState, { kind: "initial-loading" | "ready" | "stale" }>;

export function createInitialLoadingScreenState(): ScreenState {
  return {
    kind: "initial-loading",
    title: "Loading tasks",
    message: "Connecting to Weeek and preparing the widget.",
  };
}

export function createReadyScreenState(): ScreenState {
  return { kind: "ready" };
}

export function createTokenErrorScreenState(message = "The saved Weeek token is invalid, expired, or missing."): ScreenState {
  return {
    kind: "token-error",
    title: "API token required",
    message,
  };
}

export function createInitialFailureScreenState(reason: TasksLoadFailureReason, message: string): ScreenState {
  switch (reason) {
    case "unauthorized":
      return {
        kind: "token-error",
        title: "API token was rejected",
        message: "The saved Weeek token is invalid or expired. Change the token and try again.",
      };
    case "network":
      return {
        kind: "network-error",
        title: "Unable to reach Weeek",
        message: "Check your internet connection and try again.",
      };
    case "server":
      return {
        kind: "network-error",
        title: "Weeek is temporarily unavailable",
        message: "The Weeek API returned a server error. Try again in a moment.",
      };
    case "invalid-data":
      return {
        kind: "data-error",
        title: "Weeek sent unexpected data",
        message: "The server response could not be understood. Try again later.",
      };
    default:
      return {
        kind: "data-error",
        title: "Failed to understand the response",
        message,
      };
  }
}

export function createStaleScreenState(reason: TasksLoadFailureReason, message: string): ScreenState {
  switch (reason) {
    case "unauthorized":
      return {
        kind: "stale",
        reason,
        title: "Tasks may be outdated",
        message: "The saved token no longer works. Showing the last successful tasks until you change it.",
      };
    case "network":
      return {
        kind: "stale",
        reason,
        title: "Tasks may be outdated",
        message: "The latest update failed because Weeek could not be reached. Showing the last successful tasks.",
      };
    case "server":
      return {
        kind: "stale",
        reason,
        title: "Tasks may be outdated",
        message: "Weeek returned a server error. Showing the last successful tasks.",
      };
    case "invalid-data":
      return {
        kind: "stale",
        reason,
        title: "Tasks may be outdated",
        message: "Weeek returned data in an unexpected format. Showing the last successful tasks.",
      };
    default:
      return {
        kind: "stale",
        reason,
        title: "Tasks may be outdated",
        message,
      };
  }
}

export function createRenderStaleScreenState(message = "The widget could not fully apply the latest update. Showing the last successful tasks."): ScreenState {
  return {
    kind: "stale",
    reason: "render",
    title: "Tasks may be outdated",
    message,
  };
}

export function createRenderErrorScreenState(message = "The widget failed to update its visible state. Try again."): ScreenState {
  return {
    kind: "render-error",
    title: "Widget display error",
    message,
  };
}

export function canRenderTaskSurface(screenState: ScreenState): screenState is TaskSurfaceScreenState {
  return (
    screenState.kind === "initial-loading"
    || screenState.kind === "ready"
    || screenState.kind === "stale"
  );
}
