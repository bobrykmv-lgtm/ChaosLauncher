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
use std::collections::hash_map::DefaultHasher;
use std::fs;
use std::hash::{Hash, Hasher};
use std::path::PathBuf;
use std::process::Command;
use std::time::{SystemTime, UNIX_EPOCH};
use tauri::{AppHandle, Manager};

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

fn config_file_path(app: &AppHandle, filename: &str) -> Result<PathBuf, String> {
    let mut path = app
        .path()
        .app_config_dir()
        .map_err(|e| format!("Не вдалося визначити папку конфігурації: {e}"))?;
    fs::create_dir_all(&path).map_err(|e| format!("Не вдалося створити папку конфігурації: {e}"))?;
    path.push(filename);
    Ok(path)
}

fn compute_salted_digest(salt: &str, password: &str) -> String {
    let mut acc: u128 = 0xcbf29ce484222325;
    for round in 0..4096u64 {
        let mut h = DefaultHasher::new();
        acc.hash(&mut h);
        salt.hash(&mut h);
        password.hash(&mut h);
        round.hash(&mut h);
        let part = h.finish() as u128;
        acc = acc.rotate_left(13) ^ part.wrapping_mul(0x9e3779b97f4a7c15);
    }
    format!("{acc:032x}")
}

fn constant_time_eq(a: &str, b: &str) -> bool {
    if a.len() != b.len() {
        return false;
    }
    let mut diff = 0u8;
    for (x, y) in a.bytes().zip(b.bytes()) {
        diff |= x ^ y;
    }
    diff == 0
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

#[tauri::command]
fn hash_account_password(password: String) -> Result<String, String> {
    let nanos = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map_err(|e| format!("Помилка системного часу: {e}"))?
        .as_nanos();
    let salt = format!("{nanos:032x}");
    let digest = compute_salted_digest(&salt, &password);
    Ok(format!("{salt}${digest}"))
}

#[tauri::command]
fn verify_account_password(password: String, password_hash: String) -> Result<bool, String> {
    let mut parts = password_hash.split('$');
    let (Some(salt), Some(expected), None) = (parts.next(), parts.next(), parts.next()) else {
        return Ok(false);
    };
    let actual = compute_salted_digest(salt, &password);
    Ok(constant_time_eq(&actual, expected))
}

#[tauri::command]
fn save_launcher_accounts(app: AppHandle, payload: serde_json::Value) -> Result<(), String> {
    let path = config_file_path(&app, "accounts.json")?;
    let serialized = serde_json::to_string_pretty(&payload)
        .map_err(|e| format!("Помилка серіалізації акаунтів: {e}"))?;
    fs::write(&path, serialized).map_err(|e| format!("Помилка запису акаунтів: {e}"))?;
    Ok(())
}

#[tauri::command]
fn load_launcher_accounts(app: AppHandle) -> Result<Option<serde_json::Value>, String> {
    let path = config_file_path(&app, "accounts.json")?;
    if !path.exists() {
        return Ok(None);
    }
    let raw = fs::read_to_string(&path).map_err(|e| format!("Помилка читання акаунтів: {e}"))?;
    let parsed: serde_json::Value =
        serde_json::from_str(&raw).map_err(|e| format!("Помилка парсингу акаунтів: {e}"))?;
    Ok(Some(parsed))
}

#[tauri::command]
fn save_launcher_settings(app: AppHandle, settings: serde_json::Value) -> Result<(), String> {
    let path = config_file_path(&app, "settings.json")?;
    let serialized = serde_json::to_string_pretty(&settings)
        .map_err(|e| format!("Помилка серіалізації налаштувань: {e}"))?;
    fs::write(&path, serialized).map_err(|e| format!("Помилка запису налаштувань: {e}"))?;
    Ok(())
}

#[tauri::command]
fn load_launcher_settings(app: AppHandle) -> Result<Option<serde_json::Value>, String> {
    let path = config_file_path(&app, "settings.json")?;
    if !path.exists() {
        return Ok(None);
    }
    let raw =
        fs::read_to_string(&path).map_err(|e| format!("Помилка читання налаштувань: {e}"))?;
    let parsed: serde_json::Value =
        serde_json::from_str(&raw).map_err(|e| format!("Помилка парсингу налаштувань: {e}"))?;
    Ok(Some(parsed))
}

#[tauri::command]
fn open_latest_log(custom_game_dir: Option<String>) -> Result<(), String> {
    let game_dir = resolve_game_dir(custom_game_dir)?;
    let log_path = game_dir.join("logs").join("latest.log");
    let target = if log_path.exists() { log_path } else { game_dir };

    #[cfg(target_os = "windows")]
    {
        Command::new("explorer")
            .arg(target)
            .spawn()
            .map_err(|e| format!("Не вдалося відкрити лог у Windows: {e}"))?;
    }

    #[cfg(target_os = "linux")]
    {
        Command::new("xdg-open")
            .arg(target)
            .spawn()
            .map_err(|e| format!("Не вдалося відкрити лог у Linux: {e}"))?;
    }

    #[cfg(target_os = "macos")]
    {
        Command::new("open")
            .arg(target)
            .spawn()
            .map_err(|e| format!("Не вдалося відкрити лог на macOS: {e}"))?;
    }

    Ok(())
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
            launch_minecraft,
            hash_account_password,
            verify_account_password,
            save_launcher_accounts,
            load_launcher_accounts,
            save_launcher_settings,
            load_launcher_settings,
            open_latest_log
        ])
        .run(tauri::generate_context!())
        .expect("Помилка під час запуску ChaosLauncher");
}
