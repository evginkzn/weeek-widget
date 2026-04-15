import { readTextFile, writeTextFile, mkdir, exists } from "@tauri-apps/plugin-fs";
import { homeDir, join } from "@tauri-apps/api/path";
import type { Config } from "./types";

const CONFIG_DIR_NAME = ".weeek_widget";
const CONFIG_FILE_NAME = "config.json";
const WINDOWS_HIDDEN_COORDINATE = -32000;
const MAX_ABS_WINDOW_COORDINATE = 100000;
const CURRENT_CONFIG_VERSION = 2;
const DEFAULT_FONT_SIZE = 12;

const DEFAULT_CONFIG: Config = {
  config_version: CURRENT_CONFIG_VERSION,
  api_token: "",
  refresh_interval_sec: 300,
  last_successful_sync_at: null,
  opacity: 92,
  width: 380,
  pos_x: null,
  pos_y: null,
  theme: "dark",
  show_completed: true,
  font_size: DEFAULT_FONT_SIZE,
};

function toFiniteNumber(value: unknown): number | null {
  const parsed = typeof value === "number" ? value : Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function normalizeOpacity(value: unknown): number {
  const parsed = toFiniteNumber(value);
  if (parsed == null) return DEFAULT_CONFIG.opacity;
  const percent = parsed > 0 && parsed <= 1 ? parsed * 100 : parsed;
  return Math.round(clamp(percent, 20, 100));
}

function normalizeCoordinate(value: unknown): number | null {
  const parsed = toFiniteNumber(value);
  if (parsed == null) return null;
  if (parsed <= WINDOWS_HIDDEN_COORDINATE) return null;
  if (Math.abs(parsed) > MAX_ABS_WINDOW_COORDINATE) return null;
  return Math.round(parsed);
}

function normalizeTimestamp(value: unknown): string | null {
  if (typeof value !== "string" || value.trim() === "") return null;
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? null : parsed.toISOString();
}

function normalizeFontSize(value: unknown, isLegacyConfig: boolean): number {
  const parsed = Math.round(clamp(toFiniteNumber(value) ?? DEFAULT_CONFIG.font_size, 9, 24));
  if (isLegacyConfig && parsed === 11) {
    return DEFAULT_FONT_SIZE;
  }
  return parsed;
}

export function normalizeConfig(saved: unknown): Config {
  const source = saved && typeof saved === "object" ? saved as Partial<Config> : {};
  const sourceVersion = toFiniteNumber(source.config_version);
  const isLegacyConfig = sourceVersion == null || sourceVersion < CURRENT_CONFIG_VERSION;

  return {
    config_version: CURRENT_CONFIG_VERSION,
    api_token: typeof source.api_token === "string" ? source.api_token : DEFAULT_CONFIG.api_token,
    refresh_interval_sec: Math.round(clamp(toFiniteNumber(source.refresh_interval_sec) ?? DEFAULT_CONFIG.refresh_interval_sec, 30, 86400)),
    last_successful_sync_at: normalizeTimestamp(source.last_successful_sync_at),
    opacity: normalizeOpacity(source.opacity),
    width: Math.round(clamp(toFiniteNumber(source.width) ?? DEFAULT_CONFIG.width, 280, 1200)),
    pos_x: normalizeCoordinate(source.pos_x),
    pos_y: normalizeCoordinate(source.pos_y),
    theme: source.theme === "light" ? "light" : "dark",
    show_completed: typeof source.show_completed === "boolean" ? source.show_completed : DEFAULT_CONFIG.show_completed,
    font_size: normalizeFontSize(source.font_size, isLegacyConfig),
  };
}

async function getConfigPath(): Promise<string> {
  const home = await homeDir();
  return await join(home, CONFIG_DIR_NAME, CONFIG_FILE_NAME);
}

async function getConfigDir(): Promise<string> {
  const home = await homeDir();
  return await join(home, CONFIG_DIR_NAME);
}

export async function loadConfig(): Promise<Config> {
  try {
    const dir = await getConfigDir();
    if (!(await exists(dir))) {
      await mkdir(dir, { recursive: true });
    }
    const path = await getConfigPath();
    if (await exists(path)) {
      const text = await readTextFile(path);
      return normalizeConfig(JSON.parse(text));
    }
  } catch (e) {
    console.error("loadConfig failed:", e);
  }
  return { ...DEFAULT_CONFIG };
}

export async function saveConfig(config: Config): Promise<void> {
  try {
    const dir = await getConfigDir();
    if (!(await exists(dir))) {
      await mkdir(dir, { recursive: true });
    }
    const path = await getConfigPath();
    await writeTextFile(path, JSON.stringify(normalizeConfig(config), null, 2));
  } catch (e) {
    console.error("saveConfig failed:", e);
  }
}
