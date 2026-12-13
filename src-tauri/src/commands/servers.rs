use serde::Serialize;
use tauri::{AppHandle, Manager};

#[derive(Debug, Serialize)]
pub struct AppInfo {
    pub name: String,
    pub version: String,
    pub platform: String,
    pub architecture: String,
}

#[derive(Debug, Serialize)]
pub struct CoreStatus {
    pub running: bool,
    pub version: String,
    pub message: String,
}

#[tauri::command]
pub fn get_app_info() -> AppInfo {
    AppInfo {
        name: "ChaosLauncher".to_string(),
        version: env!("CARGO_PKG_VERSION").to_string(),
        platform: std::env::consts::OS.to_string(),
        architecture: std::env::consts::ARCH.to_string(),
    }
}

#[tauri::command]
pub fn get_app_data_dir(app: AppHandle) -> Result<String, String> {
    let path = app
        .path()
        .app_data_dir()
        .map_err(|error| error.to_string())?;

    std::fs::create_dir_all(&path)
        .map_err(|error| format!("Не вдалося створити папку даних: {error}"))?;

    Ok(path.to_string_lossy().to_string())
}

/// Повертає стандартну папку Minecraft лаунчера.
#[tauri::command]
pub fn get_default_game_dir(app: AppHandle) -> Result<String, String> {
    let path = app
        .path()
        .app_data_dir()
        .map_err(|error| error.to_string())?
        .join("minecraft");

    std::fs::create_dir_all(&path)
        .map_err(|error| format!("Не вдалося створити папку Minecraft: {error}"))?;

    Ok(path.to_string_lossy().to_string())
}

#[tauri::command]
pub fn check_core() -> CoreStatus {
    CoreStatus {
        running: true,
        version: env!("CARGO_PKG_VERSION").to_string(),
        message: "ChaosLauncher Core is running".to_string(),
    }
}
