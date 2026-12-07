use serde::{Deserialize, Serialize};
use std::fs;
use std::path::PathBuf;
use std::process::{Command, Stdio};
use tauri::{AppHandle, Emitter, Manager};

#[derive(Debug, Deserialize, Clone)]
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

fn build_classpath(artifacts: &crate::downloader::LaunchArtifacts) -> String {
    let sep = if cfg!(target_os = "windows") { ";" } else { ":" };
    let mut parts: Vec<String> = artifacts
        .libraries
        .iter()
        .map(|p| p.to_string_lossy().to_string())
        .collect();
    parts.push(artifacts.client_jar.to_string_lossy().to_string());
    parts.join(sep)
}

#[tauri::command]
pub async fn launch_minecraft(
    app: AppHandle,
    payload: Option<LaunchPayload>,
    options: Option<LaunchPayload>,
) -> Result<String, String> {
    let data = payload
        .or(options)
        .ok_or_else(|| "Missing launch options/payload".to_string())?;

    emit_progress(&app, "Checking game directory & version", 10, None);

    let game_dir = PathBuf::from(&data.game_dir);
    fs::create_dir_all(&game_dir).map_err(|e| format!("Failed to create game dir: {e}"))?;

    let logs_dir = game_dir.join("logs");
    let _ = fs::create_dir_all(&logs_dir);
    let latest_log = logs_dir.join("latest.log");

    let artifacts =
        crate::downloader::prepare_minecraft_environment(&app, &game_dir, &data.version)
            .await
            .map_err(|msg| {
                emit_progress(&app, "Launch error", 100, Some(msg.clone()));
                msg
            })?;

    emit_progress(&app, "Preparing JVM & arguments", 85, None);

    let java_bin = resolve_java_executable(&data.java_path);
    let classpath = build_classpath(&artifacts);
    let assets_dir = game_dir.join("assets");
    let natives_dir = game_dir.join("natives").join(&data.version);
    let _ = fs::create_dir_all(&natives_dir);

    let mut cmd = Command::new(&java_bin);

    cmd.arg(format!("-Xms{}M", data.ram_mb.min(2048)))
        .arg(format!("-Xmx{}M", data.ram_mb))
        .arg(format!("-Djava.library.path={}", natives_dir.display()));

    for arg in data.jvm_args.split_whitespace() {
        if !arg.is_empty() {
            cmd.arg(arg);
        }
    }

    cmd.arg("-cp")
        .arg(&classpath)
        .arg(&artifacts.main_class)
        .arg("--username")
        .arg(&data.username)
        .arg("--version")
        .arg(&data.version)
        .arg("--gameDir")
        .arg(&game_dir)
        .arg("--assetsDir")
        .arg(&assets_dir)
        .arg("--assetIndex")
        .arg(&artifacts.asset_index_id)
        .arg("--width")
        .arg(data.resolution_width.to_string())
        .arg("--height")
        .arg(data.resolution_height.to_string());

    if data.fullscreen {
        cmd.arg("--fullscreen");
    }

    if let Some(addr) = data.server_address {
        if !addr.trim().is_empty() {
            cmd.arg("--server").arg(addr.trim());
        }
    }

    cmd.current_dir(&game_dir)
        .stdin(Stdio::null())
        .stdout(Stdio::null())
        .stderr(Stdio::null());

    emit_progress(&app, "Starting Minecraft process", 95, None);

    match cmd.spawn() {
        Ok(child) => {
            let _ = fs::write(
                &latest_log,
                format!(
                    "Launched Minecraft {} (PID {}) for {}\nMain class: {}\n",
                    data.version,
                    child.id(),
                    data.username,
                    artifacts.main_class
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

    let saved_file =
        crate::downloader::download_modrinth_project(&item.id, &item.mc_version, &target_dir)
            .await?;

    Ok(format!("Installed {} -> {}", item.title, saved_file.display()))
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

#[tauri::command]
pub async fn detect_java_runtimes() -> Vec<String> {
    let mut found = Vec::new();

    if let Ok(java_home) = std::env::var("JAVA_HOME") {
        let bin = if cfg!(target_os = "windows") {
            PathBuf::from(&java_home).join("bin").join("java.exe")
        } else {
            PathBuf::from(&java_home).join("bin").join("java")
        };
        if bin.exists() {
            found.push(bin.to_string_lossy().to_string());
        }
    }

    #[cfg(target_os = "windows")]
    {
        let roots = [
            "C:\\Program Files\\Java",
            "C:\\Program Files\\Eclipse Adoptium",
            "C:\\Program Files\\Microsoft",
        ];
        for root in roots {
            if let Ok(entries) = fs::read_dir(root) {
                for entry in entries.flatten() {
                    let exe = entry.path().join("bin").join("java.exe");
                    if exe.exists() {
                        found.push(exe.to_string_lossy().to_string());
                    }
                }
            }
        }
    }

    found
}
