use serde::{Deserialize, Serialize};
use std::path::Path;
use std::process::{Command, Stdio};

#[derive(Debug, Deserialize, Clone)]
pub struct LaunchOptions {
    pub java_executable: String,
    pub game_dir: String,
    pub client_jar_path: String,
    pub main_class: String,
    pub player_name: String,
    pub version_id: String,
    pub allocated_ram_mb: u32,
    pub width: u32,
    pub height: u32,
    pub fullscreen: bool,
    pub jvm_args: String,
    pub game_args: String,
    pub quick_play_server: Option<String>,
}

#[derive(Debug, Serialize)]
pub struct LaunchResult {
    pub pid: u32,
    pub version_id: String,
    pub java_executable: String,
}

fn split_args(raw: &str) -> Vec<String> {
    raw.split_whitespace()
        .map(|s| s.trim().to_string())
        .filter(|s| !s.is_empty())
        .collect()
}

pub fn launch_minecraft_process(options: LaunchOptions) -> Result<LaunchResult, String> {
    let java_path = Path::new(&options.java_executable);
    if !java_path.exists() {
        return Err(format!(
            "Виконуваний файл Java не знайдено за шляхом: {}",
            options.java_executable
        ));
    }

    let jar_path = Path::new(&options.client_jar_path);
    if !jar_path.exists() {
        return Err(format!(
            "Клієнтський JAR-файл не знайдено: {}",
            options.client_jar_path
        ));
    }

    let ram = options.allocated_ram_mb.max(512);
    let min_ram = (ram / 2).max(512).min(ram);

    let mut cmd = Command::new(java_path);
    cmd.current_dir(&options.game_dir)
        .stdout(Stdio::piped())
        .stderr(Stdio::piped());

    cmd.arg(format!("-Xms{}M", min_ram));
    cmd.arg(format!("-Xmx{}M", ram));

    for arg in split_args(&options.jvm_args) {
        cmd.arg(arg);
    }

    cmd.arg("-cp").arg(&options.client_jar_path);
    cmd.arg(&options.main_class);

    cmd.arg("--username").arg(&options.player_name);
    cmd.arg("--version").arg(&options.version_id);
    cmd.arg("--gameDir").arg(&options.game_dir);
    cmd.arg("--width").arg(options.width.to_string());
    cmd.arg("--height").arg(options.height.to_string());

    if options.fullscreen {
        cmd.arg("--fullscreen");
    }

    if let Some(server) = options.quick_play_server {
        if !server.trim().is_empty() {
            cmd.arg("--quickPlayMultiplayer").arg(server.trim());
        }
    }

    for arg in split_args(&options.game_args) {
        cmd.arg(arg);
    }

    let child = cmd
        .spawn()
        .map_err(|e| format!("Не вдалося запустити процес Minecraft: {e}"))?;

    let pid = child.id();

    Ok(LaunchResult {
        pid,
        version_id: options.version_id,
        java_executable: options.java_executable,
    })
}
