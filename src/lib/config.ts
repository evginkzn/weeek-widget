import { readTextFile, writeTextFile, mkdir, exists } from "@tauri-apps/plugin-fs";
import { homeDir, join } from "@tauri-apps/api/path";
import type { Config } from "./types";

const CONFIG_DIR_NAME = ".weeek_widget";
const CONFIG_FILE_NAME = "config.json";

const DEFAULT_CONFIG: Config = {
  api_token: "",
  refresh_interval_sec: 300,
  opacity: 0.92,
  width: 380,
  pos_x: null,
  pos_y: null,
  theme: "dark",
  show_completed: true,
  font_size: 11,
};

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
      const saved = JSON.parse(text);
      return { ...DEFAULT_CONFIG, ...saved };
    }
  } catch {
    // ignore errors, return defaults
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
    await writeTextFile(path, JSON.stringify(config, null, 2));
  } catch {
    // ignore errors
  }
}
