#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod java_manager;
mod minecraft;

use directories::ProjectDirs;
use java_manager::runtime::{ensure_java_runtime, list_java_runtimes, JavaRuntimeEntry};
use minecraft::launcher::{launch_minecraft_process, LaunchOptions, LaunchResult};
use minecraft::repair::{repair_minecraft_installation, RepairReport};
use minecraft::server_list::ensure_chaossmp_in_servers_dat;
use minecraft::version_loader::{
    fetch_available_versions, prepare_client_version, ManifestVersionEntry, PreparedVersionInfo,
};
use std::path::PathBuf;

fn resolve_default_game_dir() -> Result<PathBuf, String> {
    let proj_dirs = ProjectDirs::from("gg", "ChaosSMP", "ChaosLauncher")
        .ok_or_else(|| "Не вдалося визначити системну папку профілю".to_string())?;
    Ok(proj_dirs.data_dir().join("minecraft"))
}

fn resolve_game_dir(custom_game_dir: Option<String>) -> Result<PathBuf, String> {
    match custom_game_dir {
        Some(path) if !path.trim().is_empty() => Ok(PathBuf::from(path.trim())),
        _ => resolve_default_game_dir(),
    }
}

#[tauri::command]
fn get_default_game_dir() -> Result<String, String> {
    let dir = resolve_default_game_dir()?;
    Ok(dir.to_string_lossy().to_string())
}

#[tauri::command]
fn sync_chaossmp_server(custom_game_dir: Option<String>) -> Result<bool, String> {
    let game_dir = resolve_game_dir(custom_game_dir)?;
    ensure_chaossmp_in_servers_dat(&game_dir, "ChaosSMP", "chaossmpgood.mcsh.gg")
}

#[tauri::command]
async fn get_minecraft_versions() -> Result<Vec<ManifestVersionEntry>, String> {
    fetch_available_versions().await
}

#[tauri::command]
async fn prepare_minecraft_version(
    version_id: String,
    custom_game_dir: Option<String>,
) -> Result<PreparedVersionInfo, String> {
    let game_dir = resolve_game_dir(custom_game_dir)?;
    prepare_client_version(&game_dir, &version_id).await
}

#[tauri::command]
async fn repair_minecraft(
    version_id: String,
    auto_add_chaossmp: bool,
    custom_game_dir: Option<String>,
) -> Result<RepairReport, String> {
    let game_dir = resolve_game_dir(custom_game_dir)?;
    repair_minecraft_installation(&game_dir, &version_id, auto_add_chaossmp).await
}

#[tauri::command]
async fn get_java_runtimes() -> Result<Vec<JavaRuntimeEntry>, String> {
    list_java_runtimes().await
}

#[tauri::command]
async fn install_or_select_java(major_version: u8) -> Result<JavaRuntimeEntry, String> {
    ensure_java_runtime(major_version).await
}

#[tauri::command]
fn launch_minecraft(options: LaunchOptions) -> Result<LaunchResult, String> {
    launch_minecraft_process(options)
}

fn main() {
    tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![
            get_default_game_dir,
            sync_chaossmp_server,
            get_minecraft_versions,
            prepare_minecraft_version,
            repair_minecraft,
            get_java_runtimes,
            install_or_select_java,
            launch_minecraft
        ])
        .run(tauri::generate_context!())
        .expect("Помилка під час запуску ChaosLauncher");
}
