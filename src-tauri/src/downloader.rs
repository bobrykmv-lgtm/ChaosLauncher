use serde::Deserialize;
use std::path::{Path, PathBuf};
use tauri::{AppHandle, Emitter};
use tokio::fs;

use crate::launcher_commands::LaunchProgressEvent;

#[derive(Debug, Deserialize)]
struct MojangManifest {
    versions: Vec<MojangVersionEntry>,
}

#[derive(Debug, Deserialize)]
struct MojangVersionEntry {
    id: String,
    url: String,
}

#[derive(Debug, Deserialize)]
struct VersionMeta {
    downloads: VersionDownloads,
}

#[derive(Debug, Deserialize)]
struct VersionDownloads {
    client: DownloadArtifact,
}

#[derive(Debug, Deserialize)]
struct DownloadArtifact {
    url: String,
}

#[derive(Debug, Deserialize)]
struct ModrinthVersion {
    files: Vec<ModrinthFile>,
}

#[derive(Debug, Deserialize)]
struct ModrinthFile {
    url: String,
    filename: String,
    primary: bool,
}

fn emit_step(app: &AppHandle, stage: &str, percent: u8) {
    let _ = app.emit(
        "launch-progress",
        LaunchProgressEvent {
            stage: stage.to_string(),
            percent,
            error: None,
        },
    );
}

pub async fn ensure_minecraft_client(
    app: &AppHandle,
    game_dir: &Path,
    version: &str,
) -> Result<PathBuf, String> {
    let version_dir = game_dir.join("versions").join(version);
    fs::create_dir_all(&version_dir)
        .await
        .map_err(|e| format!("Failed to create version dir: {e}"))?;

    let client_jar = version_dir.join(format!("{version}.jar"));
    let version_json_path = version_dir.join(format!("{version}.json"));

    if client_jar.exists() && version_json_path.exists() {
        return Ok(client_jar);
    }

    let client = reqwest::Client::builder()
        .user_agent("ChaosLauncher/1.0")
        .build()
        .map_err(|e| format!("HTTP client error: {e}"))?;

    emit_step(app, "Fetching Mojang version manifest...", 20);
    let manifest: MojangManifest = client
        .get("https://piston-meta.mojang.com/mc/game/version_manifest_v2.json")
        .send()
        .await
        .map_err(|e| format!("Manifest request failed: {e}"))?
        .json()
        .await
        .map_err(|e| format!("Manifest parse failed: {e}"))?;

    let entry = manifest
        .versions
        .into_iter()
        .find(|v| v.id == version)
        .ok_or_else(|| format!("Minecraft version {version} not found in Mojang manifest"))?;

    emit_step(app, "Downloading version metadata...", 35);
    let raw_meta = client
        .get(&entry.url)
        .send()
        .await
        .map_err(|e| format!("Version meta request failed: {e}"))?
        .text()
        .await
        .map_err(|e| format!("Version meta read failed: {e}"))?;

    fs::write(&version_json_path, &raw_meta)
        .await
        .map_err(|e| format!("Failed to save version json: {e}"))?;

    let meta: VersionMeta =
        serde_json::from_str(&raw_meta).map_err(|e| format!("Version meta JSON error: {e}"))?;

    emit_step(app, "Downloading Minecraft client.jar...", 55);
    let jar_bytes = client
        .get(&meta.downloads.client.url)
        .send()
        .await
        .map_err(|e| format!("Client jar download failed: {e}"))?
        .bytes()
        .await
        .map_err(|e| format!("Client jar bytes failed: {e}"))?;

    fs::write(&client_jar, &jar_bytes)
        .await
        .map_err(|e| format!("Failed to write client.jar: {e}"))?;

    Ok(client_jar)
}

pub async fn download_modrinth_project(
    project_slug: &str,
    mc_version: &str,
    target_dir: &Path,
) -> Result<PathBuf, String> {
    fs::create_dir_all(target_dir)
        .await
        .map_err(|e| format!("Cannot create target dir: {e}"))?;

    let client = reqwest::Client::builder()
        .user_agent("ChaosLauncher/1.0")
        .build()
        .map_err(|e| format!("HTTP client error: {e}"))?;

    let url = format!(
        "https://api.modrinth.com/v2/project/{}/version?game_versions=[\"{}\"]",
        project_slug, mc_version
    );

    let versions: Vec<ModrinthVersion> = client
        .get(&url)
        .send()
        .await
        .map_err(|e| format!("Modrinth API failed: {e}"))?
        .json()
        .await
        .map_err(|e| format!("Modrinth JSON parse failed: {e}"))?;

    let first_version = versions
        .into_iter()
        .next()
        .ok_or_else(|| format!("No compatible files found for {project_slug} ({mc_version})"))?;

    let file = first_version
        .files
        .iter()
        .find(|f| f.primary)
        .or_else(|| first_version.files.first())
        .ok_or_else(|| "Modrinth version has no downloadable files".to_string())?;

    let bytes = client
        .get(&file.url)
        .send()
        .await
        .map_err(|e| format!("File download failed: {e}"))?
        .bytes()
        .await
        .map_err(|e| format!("File bytes read failed: {e}"))?;

    let out_path = target_dir.join(&file.filename);
    fs::write(&out_path, &bytes)
        .await
        .map_err(|e| format!("Failed to save downloaded file: {e}"))?;

    Ok(out_path)
}
