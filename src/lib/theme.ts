// src/lib/theme.ts
export const themes = {
  dark: {
    "--bg": "#1e1e2e",
    "--bg-header": "#181825",
    "--bg-task": "#313244",
    "--bg-task-hover": "#45475a",
    "--bg-task-done": "#28283a",
    "--fg": "#cdd6f4",
    "--fg-dim": "#6c7086",
    "--fg-header": "#89b4fa",
    "--fg-done": "#585b70",
    "--accent": "#89b4fa",
    "--accent-green": "#a6e3a1",
    "--accent-red": "#f38ba8",
    "--border": "#45475a",
    "--checkbox": "#89b4fa",
    "--checkbox-done": "#a6e3a1",
  },
  light: {
    "--bg": "#eff1f5",
    "--bg-header": "#e6e9ef",
    "--bg-task": "#ffffff",
    "--bg-task-hover": "#dce0e8",
    "--bg-task-done": "#f0f0f5",
    "--fg": "#4c4f69",
    "--fg-dim": "#9ca0b0",
    "--fg-header": "#1e66f5",
    "--fg-done": "#9ca0b0",
    "--accent": "#1e66f5",
    "--accent-green": "#40a02b",
    "--accent-red": "#d20f39",
    "--border": "#ccd0da",
    "--checkbox": "#1e66f5",
    "--checkbox-done": "#40a02b",
  },
} as const;

export type ThemeName = keyof typeof themes;

export function applyTheme(name: ThemeName) {
  const vars = themes[name];
  for (const [key, value] of Object.entries(vars)) {
    document.documentElement.style.setProperty(key, value);
  }
}
