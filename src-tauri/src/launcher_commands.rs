use serde::{Deserialize, Serialize};
use std::collections::hash_map::DefaultHasher;
use std::fs;
use std::hash::{Hash, Hasher};
use std::path::PathBuf;
use std::process::{Command, Stdio};
use std::time::{SystemTime, UNIX_EPOCH};
use tauri::{AppHandle, Emitter, Manager};

#[derive(Debug, Deserialize, Clone)]
pub struct LaunchOptions {
    pub version: String,
    #[serde(default, alias = "mainClass")]
    pub main_class: Option<String>,
    #[serde(default, alias = "clientJarPath")]
    pub client_jar_path: String,
    #[serde(alias = "ramMb")]
    pub ram_mb: u32,
    #[serde(default, alias = "javaPath")]
    pub java_path: String,
    #[serde(default, alias = "javaExecutable")]
    pub java_executable: String,
    #[serde(default, alias = "jvmArgs")]
    pub jvm_args: String,
    #[serde(alias = "gameDir")]
    pub game_dir: String,
    #[serde(default = "default_width", alias = "resolutionWidth")]
    pub resolution_width: u32,
    #[serde(default = "default_height", alias = "resolutionHeight")]
    pub resolution_height: u32,
    #[serde(default)]
    pub fullscreen: bool,
    #[serde(default, alias = "serverAddress")]
    pub server_address: Option<String>,
    pub username: String,
}

fn default_width() -> u32 {
    1280
}

fn default_height() -> u32 {
    720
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

fn resolve_java_executable(opts: &LaunchOptions) -> String {
    let candidate = if !opts.java_executable.trim().is_empty() {
        opts.java_executable.trim()
    } else {
        opts.java_path.trim()
    };

    if candidate.is_empty() || candidate.starts_with("Java ") {
        if cfg!(target_os = "windows") {
            "java.exe".to_string()
        } else {
            "java".to_string()
        }
    } else {
        candidate.to_string()
    }
}

fn build_classpath(opts: &LaunchOptions, artifacts: &crate::downloader::LaunchArtifacts) -> String {
    let sep = if cfg!(target_os = "windows") { ";" } else { ":" };
    let mut parts: Vec<String> = artifacts
        .libraries
        .iter()
        .map(|p| p.to_string_lossy().to_string())
        .collect();

    let jar = if !opts.client_jar_path.trim().is_empty() {
        opts.client_jar_path.trim().to_string()
    } else {
        artifacts.client_jar.to_string_lossy().to_string()
    };
    parts.push(jar);
    parts.join(sep)
}

#[tauri::command]
pub async fn launch_minecraft(app: AppHandle, options: LaunchOptions) -> Result<String, String> {
    emit_progress(&app, "Checking game directory & version", 10, None);

    let game_dir = PathBuf::from(&options.game_dir);
    fs::create_dir_all(&game_dir).map_err(|e| format!("Failed to create game dir: {e}"))?;

    let logs_dir = game_dir.join("logs");
    let _ = fs::create_dir_all(&logs_dir);
    let latest_log = logs_dir.join("latest.log");

    let artifacts =
        crate::downloader::prepare_minecraft_environment(&app, &game_dir, &options.version)
            .await
            .map_err(|msg| {
                emit_progress(&app, "Launch error", 100, Some(msg.clone()));
                msg
            })?;

    let resolved_main_class = if !artifacts.main_class.trim().is_empty() {
        artifacts.main_class.clone()
    } else if let Some(mc) = options.main_class.as_deref().map(str::trim).filter(|s| !s.is_empty()) {
        mc.to_string()
    } else {
        "net.minecraft.client.main.Main".to_string()
    };

    emit_progress(&app, "Preparing JVM & arguments", 85, None);

    let java_bin = resolve_java_executable(&options);
    let classpath = build_classpath(&options, &artifacts);
    let assets_dir = game_dir.join("assets");
    let natives_dir = game_dir.join("natives").join(&options.version);
    let _ = fs::create_dir_all(&natives_dir);

    let mut cmd = Command::new(&java_bin);

    cmd.arg(format!("-Xms{}M", options.ram_mb.min(2048)))
        .arg(format!("-Xmx{}M", options.ram_mb))
        .arg(format!("-Djava.library.path={}", natives_dir.display()));

    for arg in options.jvm_args.split_whitespace() {
        if !arg.is_empty() {
            cmd.arg(arg);
        }
    }

    cmd.arg("-cp")
        .arg(&classpath)
        .arg(&resolved_main_class)
        .arg("--username")
        .arg(&options.username)
        .arg("--version")
        .arg(&options.version)
        .arg("--gameDir")
        .arg(&game_dir)
        .arg("--assetsDir")
        .arg(&assets_dir)
        .arg("--assetIndex")
        .arg(&artifacts.asset_index_id)
        .arg("--width")
        .arg(options.resolution_width.to_string())
        .arg("--height")
        .arg(options.resolution_height.to_string());

    if options.fullscreen {
        cmd.arg("--fullscreen");
    }

    if let Some(addr) = options.server_address {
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
                    "Launched Minecraft {} (PID {}) for {}\nJava: {}\nMain class: {}\n",
                    options.version,
                    child.id(),
                    options.username,
                    java_bin,
                    resolved_main_class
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
pub async fn hash_account_password(password: String) -> Result<String, String> {
    let nanos = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map_err(|e| format!("Clock error: {e}"))?
        .as_nanos();
    let salt = format!("{nanos:032x}");
    let digest = compute_salted_digest(&salt, &password);
    Ok(format!("{salt}${digest}"))
}

#[tauri::command]
pub async fn verify_account_password(password: String, password_hash: String) -> Result<bool, String> {
    let mut parts = password_hash.split('$');
    let (Some(salt), Some(expected), None) = (parts.next(), parts.next(), parts.next()) else {
        return Ok(false);
    };
    let actual = compute_salted_digest(salt, &password);
    Ok(constant_time_eq(&actual, expected))
}

fn accounts_file_path(app: &AppHandle) -> Result<PathBuf, String> {
    let mut path = app
        .path()
        .app_config_dir()
        .map_err(|e| format!("Cannot resolve app config dir: {e}"))?;
    fs::create_dir_all(&path).map_err(|e| format!("Cannot create config dir: {e}"))?;
    path.push("accounts.json");
    Ok(path)
}

#[tauri::command]
pub async fn save_launcher_accounts(
    app: AppHandle,
    payload: serde_json::Value,
) -> Result<(), String> {
    let path = accounts_file_path(&app)?;
    let serialized =
        serde_json::to_string_pretty(&payload).map_err(|e| format!("Serialize error: {e}"))?;
    fs::write(&path, serialized).map_err(|e| format!("Write accounts error: {e}"))?;
    Ok(())
}

#[tauri::command]
pub async fn load_launcher_accounts(app: AppHandle) -> Result<Option<serde_json::Value>, String> {
    let path = accounts_file_path(&app)?;
    if !path.exists() {
        return Ok(None);
    }
    let raw = fs::read_to_string(&path).map_err(|e| format!("Read accounts error: {e}"))?;
    let parsed: serde_json::Value =
        serde_json::from_str(&raw).map_err(|e| format!("Parse accounts error: {e}"))?;
    Ok(Some(parsed))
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

fn settings_file_path(app: &AppHandle) -> Result<PathBuf, String> {
    let mut path = app
        .path()
        .app_config_dir()
        .map_err(|e| format!("Cannot resolve app config dir: {e}"))?;
    fs::create_dir_all(&path).map_err(|e| format!("Cannot create config dir: {e}"))?;
    path.push("settings.json");
    Ok(path)
}

#[tauri::command]
pub async fn save_launcher_settings(
    app: AppHandle,
    settings: serde_json::Value,
) -> Result<(), String> {
    let path = settings_file_path(&app)?;
    let serialized =
        serde_json::to_string_pretty(&settings).map_err(|e| format!("Serialize error: {e}"))?;
    fs::write(&path, serialized).map_err(|e| format!("Write error: {e}"))?;
    Ok(())
}

#[tauri::command]
pub async fn load_launcher_settings(app: AppHandle) -> Result<Option<serde_json::Value>, String> {
    let path = settings_file_path(&app)?;
    if !path.exists() {
        return Ok(None);
    }
    let raw = fs::read_to_string(&path).map_err(|e| format!("Read settings error: {e}"))?;
    let parsed: serde_json::Value =
        serde_json::from_str(&raw).map_err(|e| format!("Parse settings error: {e}"))?;
    Ok(Some(parsed))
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

fn find_java_binary_in_dir(root: &std::path::Path) -> Option<PathBuf> {
    let target_name = if cfg!(target_os = "windows") {
        "java.exe"
    } else {
        "java"
    };

    let mut stack = vec![root.to_path_buf()];
    while let Some(dir) = stack.pop() {
        let Ok(entries) = fs::read_dir(&dir) else {
            continue;
        };
        for entry in entries.flatten() {
            let p = entry.path();
            if p.is_dir() {
                stack.push(p);
            } else if p.file_name().and_then(|n| n.to_str()) == Some(target_name) {
                return Some(p);
            }
        }
    }
    None
}

#[tauri::command]
pub async fn download_java(
    app: AppHandle,
    major_version: u32,
    game_dir: Option<String>,
) -> Result<String, String> {
    let os_name = if cfg!(target_os = "windows") {
        "windows"
    } else if cfg!(target_os = "macos") {
        "mac"
    } else {
        "linux"
    };

    let arch_name = match std::env::consts::ARCH {
        "x86_64" => "x64",
        "aarch64" => "aarch64",
        other => other,
    };

    emit_progress(
        &app,
        &format!("Downloading Java {major_version} (Adoptium)..."),
        20,
        None,
    );

    let url = format!(
        "https://api.adoptium.net/v3/binary/latest/{major_version}/ga/{os_name}/{arch_name}/jdk/hotspot/normal/eclipse"
    );

    let client = reqwest::Client::builder()
        .user_agent("ChaosLauncher/1.0")
        .build()
        .map_err(|e| format!("HTTP client error: {e}"))?;

    let resp = client
        .get(&url)
        .send()
        .await
        .map_err(|e| format!("Java download request failed: {e}"))?;

    if !resp.status().is_success() {
        return Err(format!(
            "Adoptium API returned {} for Java {}",
            resp.status(),
            major_version
        ));
    }

    let bytes = resp
        .bytes()
        .await
        .map_err(|e| format!("Java archive read failed: {e}"))?;

    let base_dir =
        PathBuf::from(game_dir.unwrap_or_else(|| ".chaoslauncher/instances/default".to_string()));
    let java_dir = base_dir.join("java").join(format!("jdk-{major_version}"));
    fs::create_dir_all(&java_dir).map_err(|e| format!("Failed to create Java dir: {e}"))?;

    let archive_name = if cfg!(target_os = "windows") {
        format!("jdk-{major_version}.zip")
    } else {
        format!("jdk-{major_version}.tar.gz")
    };
    let archive_path = java_dir.join(&archive_name);
    fs::write(&archive_path, &bytes).map_err(|e| format!("Failed to save Java archive: {e}"))?;

    emit_progress(&app, &format!("Extracting Java {major_version}..."), 70, None);

    #[cfg(target_os = "windows")]
    {
        let status = Command::new("powershell")
            .args([
                "-NoProfile",
                "-Command",
                &format!(
                    "Expand-Archive -Path '{}' -DestinationPath '{}' -Force",
                    archive_path.display(),
                    java_dir.display()
                ),
            ])
            .status()
            .map_err(|e| format!("Failed to run Expand-Archive: {e}"))?;
        if !status.success() {
            return Err("Expand-Archive failed for Java archive".to_string());
        }
    }

    #[cfg(not(target_os = "windows"))]
    {
        let status = Command::new("tar")
            .args([
                "-xzf",
                &archive_path.to_string_lossy(),
                "-C",
                &java_dir.to_string_lossy(),
            ])
            .status()
            .map_err(|e| format!("Failed to extract Java archive with tar: {e}"))?;
        if !status.success() {
            return Err("tar extraction failed for Java archive".to_string());
        }
    }

    let java_bin = find_java_binary_in_dir(&java_dir).unwrap_or_else(|| {
        if cfg!(target_os = "windows") {
            java_dir.join("bin").join("java.exe")
        } else {
            java_dir.join("bin").join("java")
        }
    });

    emit_progress(&app, &format!("Java {major_version} ready"), 100, None);
    Ok(java_bin.to_string_lossy().to_string())
}
