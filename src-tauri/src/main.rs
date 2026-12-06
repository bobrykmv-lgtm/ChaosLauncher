#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod minecraft;

use directories::ProjectDirs;
use minecraft::server_list::ensure_chaossmp_in_servers_dat;
use std::path::PathBuf;

fn resolve_default_game_dir() -> Result<PathBuf, String> {
    let proj_dirs = ProjectDirs::from("gg", "ChaosSMP", "ChaosLauncher")
        .ok_or_else(|| "Не вдалося визначити системну папку профілю".to_string())?;
    Ok(proj_dirs.data_dir().join("minecraft"))
}

#[tauri::command]
fn get_default_game_dir() -> Result<String, String> {
    let dir = resolve_default_game_dir()?;
    Ok(dir.to_string_lossy().to_string())
}

#[tauri::command]
fn sync_chaossmp_server(custom_game_dir: Option<String>) -> Result<bool, String> {
    let game_dir = match custom_game_dir {
        Some(path) if !path.trim().is_empty() => PathBuf::from(path.trim()),
        _ => resolve_default_game_dir()?,
    };

    ensure_chaossmp_in_servers_dat(&game_dir, "ChaosSMP", "chaossmpgood.mcsh.gg")
}

fn main() {
    tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![
            get_default_game_dir,
            sync_chaossmp_server
        ])
        .run(tauri::generate_context!())
        .expect("Помилка під час запуску ChaosLauncher");
}
