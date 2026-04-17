type ThemeTokenMap = Record<string, string>;
export type ThemeName = "dark" | "light";

const semanticThemes = {
  dark: {
    "--surface-app": "#1e1e2e",
    "--surface-shell": "#1e1e2e",
    "--surface-header": "#171726",
    "--surface-card": "#2d3040",
    "--surface-card-hover": "#3b3f55",
    "--surface-card-done": "#252838",
    "--surface-floating": "#171726",
    "--surface-scrim": "rgba(0, 0, 0, 0.38)",
    "--text-primary": "#e1e5f6",
    "--text-secondary": "#b0b6cb",
    "--text-tertiary": "#9097b2",
    "--text-accent": "#89b4fa",
    "--text-inverse": "#ffffff",
    "--text-on-accent": "#1e1e2e",
    "--stroke-subtle": "#313244",
    "--stroke-default": "#4b4f64",
    "--stroke-strong": "#7e849f",
    "--priority-low": "#a6e3a1",
    "--priority-medium": "#f9e2af",
    "--priority-high": "#f38ba8",
    "--priority-hold": "#b0b6cb",
    "--priority-complete": "#a6e3a1",
    "--status-info": "#89b4fa",
    "--status-success": "#a6e3a1",
    "--status-danger": "#f38ba8",
    "--status-warning": "#f9e2af",
    "--status-neutral": "#6c7086",
    "--action-primary": "#89b4fa",
    "--action-primary-hover": "#74a8f7",
    "--action-on-primary": "#1e1e2e",
  },
  light: {
    "--surface-app": "#f3f7fd",
    "--surface-shell": "#ffffff",
    "--surface-header": "#e2eaf5",
    "--surface-card": "#ffffff",
    "--surface-card-hover": "#e8eff9",
    "--surface-card-done": "#eef3f8",
    "--surface-floating": "#ffffff",
    "--surface-scrim": "rgba(15, 23, 42, 0.18)",
    "--text-primary": "#162238",
    "--text-secondary": "#33435b",
    "--text-tertiary": "#51647f",
    "--text-accent": "#1b55c6",
    "--text-inverse": "#ffffff",
    "--text-on-accent": "#ffffff",
    "--stroke-subtle": "#d8e0eb",
    "--stroke-default": "#c1cddc",
    "--stroke-strong": "#aab8cb",
    "--priority-low": "#2f8e46",
    "--priority-medium": "#c77700",
    "--priority-high": "#c12852",
    "--priority-hold": "#71809a",
    "--priority-complete": "#2f8e46",
    "--status-info": "#1b55c6",
    "--status-success": "#2f8e46",
    "--status-danger": "#c12852",
    "--status-warning": "#c77700",
    "--status-neutral": "#71809a",
    "--action-primary": "#1b55c6",
    "--action-primary-hover": "#1747a7",
    "--action-on-primary": "#ffffff",
  },
} as const satisfies Record<ThemeName, ThemeTokenMap>;

const legacyAliases: ThemeTokenMap = {
  "--bg": "var(--surface-app)",
  "--bg-header": "var(--surface-header)",
  "--bg-task": "var(--surface-card)",
  "--bg-task-hover": "var(--surface-card-hover)",
  "--bg-task-done": "var(--surface-card-done)",
  "--fg": "var(--text-primary)",
  "--fg-dim": "var(--text-secondary)",
  "--fg-header": "var(--text-accent)",
  "--fg-done": "var(--text-tertiary)",
  "--accent": "var(--status-info)",
  "--accent-green": "var(--status-success)",
  "--accent-red": "var(--status-danger)",
  "--border": "var(--stroke-default)",
  "--checkbox": "var(--status-info)",
  "--checkbox-done": "var(--status-success)",
};

const opacityAffectingTokens = new Set([
  "--surface-app",
  "--surface-shell",
  "--surface-header",
  "--surface-card",
  "--surface-card-hover",
  "--surface-card-done",
  "--surface-floating",
]);

export const themes = semanticThemes;

export function applyTheme(name: ThemeName, opacity?: number) {
  const vars = semanticThemes[name];

  for (const [key, value] of Object.entries(vars)) {
    const nextValue = opacity != null && opacityAffectingTokens.has(key)
      ? hexToRgba(value, opacity / 100)
      : value;
    document.documentElement.style.setProperty(key, nextValue);
  }

  for (const [legacyKey, semanticVar] of Object.entries(legacyAliases)) {
    document.documentElement.style.setProperty(legacyKey, semanticVar);
  }
}

function hexToRgba(value: string, alpha: number): string {
  if (!value.startsWith("#") || value.length !== 7) {
    return value;
  }

  const r = Number.parseInt(value.slice(1, 3), 16);
  const g = Number.parseInt(value.slice(3, 5), 16);
  const b = Number.parseInt(value.slice(5, 7), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}
