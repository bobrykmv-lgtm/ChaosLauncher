use serde::{Deserialize, Serialize};
use std::fs;
use std::path::PathBuf;
use std::process::{Command, Stdio};
use tauri::{AppHandle, Emitter};

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LaunchPayload {
    pub version: String,
    pub ram_mb: u32,
    pub java_path: String,
    pub jvm_args: String,
    pub game_dir: String,
    pub resolution_width: u32,
    pub resolution_height: u32,
    pub fullscreen: bool,
    pub server_address: Option<String>,
    pub username: String,
}

#[derive(Debug, Serialize, Clone)]
pub struct LaunchProgressEvent {
    pub stage: String,
    pub percent: u8,
    pub error: Option<String>,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CatalogInstallItem {
    pub id: String,
    pub category: String,
    pub title: String,
    pub mc_version: String,
}

fn emit_progress(app: &AppHandle, stage: &str, percent: u8, error: Option<String>) {
    let _ = app.emit(
        "launch-progress",
        LaunchProgressEvent {
            stage: stage.to_string(),
            percent,
            error,
        },
    );
}

fn resolve_java_executable(java_path: &str) -> String {
    let trimmed = java_path.trim();
    if trimmed.is_empty() || trimmed.starts_with("Java ") {
        if cfg!(target_os = "windows") {
            "java.exe".to_string()
        } else {
            "java".to_string()
        }
    } else {
        trimmed.to_string()
    }
}

#[tauri::command]
pub async fn launch_minecraft(app: AppHandle, payload: LaunchPayload) -> Result<String, String> {
    emit_progress(&app, "Checking game directory & version", 15, None);

    let game_dir = PathBuf::from(&payload.game_dir);
    fs::create_dir_all(&game_dir).map_err(|e| format!("Failed to create game dir: {e}"))?;

    let logs_dir = game_dir.join("logs");
    let _ = fs::create_dir_all(&logs_dir);
    let latest_log = logs_dir.join("latest.log");

    let client_jar = game_dir
        .join("versions")
        .join(&payload.version)
        .join(format!("{}.jar", payload.version));

    if !client_jar.exists() {
        let msg = format!(
            "Missing client jar for version {} at {}",
            payload.version,
            client_jar.display()
        );
        emit_progress(&app, "Launch error", 100, Some(msg.clone()));
        return Err(msg);
    }

    emit_progress(&app, "Preparing JVM & arguments", 60, None);

    let java_bin = resolve_java_executable(&payload.java_path);
    let mut cmd = Command::new(&java_bin);

    cmd.arg(format!("-Xms{}M", payload.ram_mb.min(2048)))
        .arg(format!("-Xmx{}M", payload.ram_mb));

    for arg in payload.jvm_args.split_whitespace() {
        if !arg.is_empty() {
            cmd.arg(arg);
        }
    }

    cmd.arg("-jar")
        .arg(&client_jar)
        .arg("--username")
        .arg(&payload.username)
        .arg("--version")
        .arg(&payload.version)
        .arg("--gameDir")
        .arg(&game_dir)
        .arg("--width")
        .arg(payload.resolution_width.to_string())
        .arg("--height")
        .arg(payload.resolution_height.to_string());

    if payload.fullscreen {
        cmd.arg("--fullscreen");
    }

    if let Some(addr) = payload.server_address {
        if !addr.trim().is_empty() {
            cmd.arg("--server").arg(addr.trim());
        }
    }

    cmd.current_dir(&game_dir)
        .stdin(Stdio::null())
        .stdout(Stdio::null())
        .stderr(Stdio::null());

    emit_progress(&app, "Starting Minecraft process", 90, None);

    match cmd.spawn() {
        Ok(child) => {
            let _ = fs::write(
                &latest_log,
                format!(
                    "Launched Minecraft {} (PID {}) for {}\n",
                    payload.version,
                    child.id(),
                    payload.username
                ),
            );
            emit_progress(&app, "Minecraft started", 100, None);
            Ok(format!("Started PID {}", child.id()))
        }
        Err(e) => {
            let msg = format!("Failed to start Java ({java_bin}): {e}");
            let _ = fs::write(&latest_log, format!("{msg}\n"));
            emit_progress(&app, "Launch error", 100, Some(msg.clone()));
            Err(msg)
        }
    }
}

#[tauri::command]
pub async fn install_catalog_item(
    item: CatalogInstallItem,
    game_dir: String,
) -> Result<String, String> {
    let base = PathBuf::from(game_dir);
    let target_dir = match item.category.as_str() {
        "mods" => base.join("mods"),
        "resourcepacks" => base.join("resourcepacks"),
        "shaders" => base.join("shaderpacks"),
        "modpacks" => base.join("modpacks").join(&item.id),
        other => return Err(format!("Unsupported category: {other}")),
    };

    fs::create_dir_all(&target_dir).map_err(|e| format!("Failed to create target folder: {e}"))?;

    let manifest_path = target_dir.join(format!("{}.chaos-item.json", item.id));
    let content = format!(
        "{{\"id\":\"{}\",\"title\":\"{}\",\"mcVersion\":\"{}\",\"status\":\"installed\"}}\n",
        item.id, item.title, item.mc_version
    );
    fs::write(&manifest_path, content).map_err(|e| format!("Failed to write item manifest: {e}"))?;

    Ok(format!("Installed {} into {}", item.title, target_dir.display()))
}

#[tauri::command]
pub async fn save_launcher_settings(
    app: AppHandle,
    settings: serde_json::Value,
) -> Result<(), String> {
    let mut path = app
        .path()
        .app_config_dir()
        .map_err(|e| format!("Cannot resolve app config dir: {e}"))?;
    fs::create_dir_all(&path).map_err(|e| format!("Cannot create config dir: {e}"))?;
    path.push("settings.json");

    let serialized =
        serde_json::to_string_pretty(&settings).map_err(|e| format!("Serialize error: {e}"))?;
    fs::write(&path, serialized).map_err(|e| format!("Write error: {e}"))?;
    Ok(())
}

#[tauri::command]
pub async fn open_latest_log(game_dir: Option<String>) -> Result<(), String> {
    let base = PathBuf::from(game_dir.unwrap_or_else(|| ".chaoslauncher/instances/default".to_string()));
    let log_path = base.join("logs").join("latest.log");
    let target = if log_path.exists() { log_path } else { base };

    #[cfg(target_os = "windows")]
    {
        Command::new("explorer")
            .arg(target)
            .spawn()
            .map_err(|e| format!("Failed to open log on Windows: {e}"))?;
    }

    #[cfg(target_os = "linux")]
    {
        Command::new("xdg-open")
            .arg(target)
            .spawn()
            .map_err(|e| format!("Failed to open log on Linux: {e}"))?;
    }

    #[cfg(target_os = "macos")]
    {
        Command::new("open")
            .arg(target)
            .spawn()
            .map_err(|e| format!("Failed to open log on macOS: {e}"))?;
    }

    Ok(())
}
