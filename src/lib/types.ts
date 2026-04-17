export interface TaskTag {
  id: number | null;
  label: string;
  color: string | null;
}

export interface Task {
  id: number;
  title: string;
  isCompleted: boolean;
  priority: number | null;
  projectId: number | null;
  parentId: number | null;
  projectName: string | null;
  parentTitle: string | null;
  tags: TaskTag[];
  priorityLabel: string | null;
}

export interface Config {
  config_version?: number;
  api_token: string;
  refresh_interval_sec: number;
  last_successful_sync_at: string | null;
  opacity: number;
  width: number;
  pos_x: number | null;
  pos_y: number | null;
  theme: "dark" | "light";
  show_completed: boolean;
  font_size: number;
}
