use std::{fs, path::PathBuf, process::Command};

use serde::Serialize;
use tauri::{
  image::Image,
  Emitter,
  LogicalPosition,
  menu::{MenuBuilder, MenuItem},
  tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent},
  Manager,
};

const MAIN_WINDOW_LABEL: &str = "main";
const TRAY_ID: &str = "main-tray";
const TRAY_STATUS_ID: &str = "tray_status";
const TRAY_SHOW_ID: &str = "tray_show";
const TRAY_HIDE_ID: &str = "tray_hide";
const TRAY_REFRESH_ID: &str = "tray_refresh";
const TRAY_SETTINGS_ID: &str = "tray_settings";
const TRAY_RESET_POSITION_ID: &str = "tray_reset_position";
const TRAY_RESTART_ID: &str = "tray_restart";
const TRAY_QUIT_ID: &str = "tray_quit";

struct TrayStatusState {
  status_item: MenuItem<tauri::Wry>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct DiagnosticsMeta {
  version: String,
  config_dir: String,
}

fn show_main_window<R: tauri::Runtime>(app: &tauri::AppHandle<R>) {
  if let Some(window) = app.get_webview_window(MAIN_WINDOW_LABEL) {
    let _ = window.show();
    let _ = window.unminimize();
    let _ = window.set_focus();
  }
}

fn hide_main_window<R: tauri::Runtime>(app: &tauri::AppHandle<R>) {
  if let Some(window) = app.get_webview_window(MAIN_WINDOW_LABEL) {
    let _ = window.hide();
  }
}

fn reset_main_window_position<R: tauri::Runtime>(app: &tauri::AppHandle<R>) {
  if let Some(window) = app.get_webview_window(MAIN_WINDOW_LABEL) {
    let Ok(Some(monitor)) = window.primary_monitor() else {
      return;
    };
    let Ok(outer_size) = window.outer_size() else {
      return;
    };

    let scale_factor = monitor.scale_factor();
    let work_area = monitor.work_area();
    let x = (((work_area.position.x + work_area.size.width as i32) as f64 / scale_factor)
      - (outer_size.width as f64 / scale_factor)
      - 20.0)
      .round();
    let y = ((work_area.position.y as f64 / scale_factor) + 60.0).round();

    let _ = window.set_position(LogicalPosition::new(x, y));
    let _ = window.unminimize();
    let _ = window.show();
    let _ = window.set_focus();
  }
}

fn config_dir<R: tauri::Runtime>(app: &tauri::AppHandle<R>) -> Result<PathBuf, String> {
  let home_dir = app.path().home_dir().map_err(|error| error.to_string())?;
  Ok(home_dir.join(".weeek_widget"))
}

fn apply_tray_status<R: tauri::Runtime>(
  app: &tauri::AppHandle<R>,
  status_item: &MenuItem<R>,
  status: &str,
  tooltip: &str,
) -> tauri::Result<()> {
  status_item.set_text(format!("Status: {status}"))?;

  if let Some(tray) = app.tray_by_id(TRAY_ID) {
    tray.set_tooltip(Some(tooltip))?;
  }

  Ok(())
}

#[tauri::command]
fn set_tray_status(
  app: tauri::AppHandle,
  tray_status_state: tauri::State<'_, TrayStatusState>,
  status: String,
  tooltip: String,
) -> Result<(), String> {
  apply_tray_status(&app, &tray_status_state.status_item, &status, &tooltip)
    .map_err(|error| error.to_string())
}

#[tauri::command]
fn reset_window_position(app: tauri::AppHandle) -> Result<(), String> {
  reset_main_window_position(&app);
  Ok(())
}

#[tauri::command]
fn get_diagnostics_meta(app: tauri::AppHandle) -> Result<DiagnosticsMeta, String> {
  let config_dir = config_dir(&app)?;
  Ok(DiagnosticsMeta {
    version: app.package_info().version.to_string(),
    config_dir: config_dir.display().to_string(),
  })
}

#[tauri::command]
fn open_config_directory(app: tauri::AppHandle) -> Result<(), String> {
  let config_dir = config_dir(&app)?;
  fs::create_dir_all(&config_dir).map_err(|error| error.to_string())?;

  #[cfg(target_os = "windows")]
  {
    Command::new("explorer")
      .arg(&config_dir)
      .spawn()
      .map_err(|error| error.to_string())?;
  }

  #[cfg(target_os = "macos")]
  {
    Command::new("open")
      .arg(&config_dir)
      .spawn()
      .map_err(|error| error.to_string())?;
  }

  #[cfg(all(unix, not(target_os = "macos")))]
  {
    Command::new("xdg-open")
      .arg(&config_dir)
      .spawn()
      .map_err(|error| error.to_string())?;
  }

  Ok(())
}

#[tauri::command]
fn open_external_url(url: String) -> Result<(), String> {
  #[cfg(target_os = "windows")]
  {
    Command::new("cmd")
      .args(["/C", "start", "", &url])
      .spawn()
      .map_err(|error| error.to_string())?;
  }

  #[cfg(target_os = "macos")]
  {
    Command::new("open")
      .arg(&url)
      .spawn()
      .map_err(|error| error.to_string())?;
  }

  #[cfg(all(unix, not(target_os = "macos")))]
  {
    Command::new("xdg-open")
      .arg(&url)
      .spawn()
      .map_err(|error| error.to_string())?;
  }

  Ok(())
}

fn setup_tray(app: &tauri::AppHandle) -> tauri::Result<TrayStatusState> {
  let status_item = MenuItem::with_id(app, TRAY_STATUS_ID, "Status: Starting", false, None::<&str>)?;
  let menu = MenuBuilder::new(app)
    .item(&status_item)
    .separator()
    .text(TRAY_SHOW_ID, "Show widget")
    .text(TRAY_HIDE_ID, "Hide widget")
    .separator()
    .text(TRAY_REFRESH_ID, "Refresh")
    .text(TRAY_SETTINGS_ID, "Open settings")
    .text(TRAY_RESET_POSITION_ID, "Reset position")
    .text(TRAY_RESTART_ID, "Restart")
    .separator()
    .text(TRAY_QUIT_ID, "Quit")
    .build()?;

  let icon = app
    .default_window_icon()
    .cloned()
    .map(Image::from)
    .ok_or_else(|| tauri::Error::AssetNotFound("default window icon".into()))?;

  TrayIconBuilder::with_id(TRAY_ID)
    .icon(icon)
    .tooltip("Weeek Widget: starting")
    .menu(&menu)
    .show_menu_on_left_click(false)
    .on_menu_event(|app, event| match event.id().as_ref() {
      TRAY_SHOW_ID => show_main_window(app),
      TRAY_HIDE_ID => hide_main_window(app),
      TRAY_REFRESH_ID => {
        let _ = app.emit("tray-action", "refresh");
      }
      TRAY_SETTINGS_ID => {
        show_main_window(app);
        let _ = app.emit("tray-action", "open-settings");
      }
      TRAY_RESET_POSITION_ID => reset_main_window_position(app),
      TRAY_RESTART_ID => app.restart(),
      TRAY_QUIT_ID => app.exit(0),
      _ => {}
    })
    .on_tray_icon_event(|tray, event| {
      if let TrayIconEvent::Click {
        button: MouseButton::Left,
        button_state: MouseButtonState::Up,
        ..
      } = event
      {
        show_main_window(tray.app_handle());
      }
    })
    .build(app)?;

  Ok(TrayStatusState { status_item })
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
  tauri::Builder::default()
    .plugin(tauri_plugin_fs::init())
    .plugin(tauri_plugin_autostart::init(tauri_plugin_autostart::MacosLauncher::LaunchAgent, None))
    .setup(|app| {
      if cfg!(debug_assertions) {
        app.handle().plugin(
          tauri_plugin_log::Builder::default()
            .level(log::LevelFilter::Info)
            .build(),
        )?;
      }
      let tray_status_state = setup_tray(&app.handle())?;
      app.manage(tray_status_state);
      Ok(())
    })
    .invoke_handler(tauri::generate_handler![
      set_tray_status,
      reset_window_position,
      get_diagnostics_meta,
      open_config_directory,
      open_external_url
    ])
    .run(tauri::generate_context!())
    .expect("error while running tauri application");
}
