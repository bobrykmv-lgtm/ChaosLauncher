use serde::Deserialize;
use std::collections::HashMap;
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
#[serde(rename_all = "camelCase")]
struct VersionMeta {
    main_class: String,
    asset_index: AssetIndexInfo,
    downloads: VersionDownloads,
    libraries: Vec<LibraryEntry>,
}

#[derive(Debug, Deserialize)]
struct AssetIndexInfo {
    id: String,
    url: String,
}

#[derive(Debug, Deserialize)]
struct VersionDownloads {
    client: DownloadArtifact,
}

#[derive(Debug, Deserialize)]
struct DownloadArtifact {
    url: String,
    path: Option<String>,
}

#[derive(Debug, Deserialize)]
struct LibraryEntry {
    downloads: Option<LibraryDownloads>,
    rules: Option<Vec<LibraryRule>>,
}

#[derive(Debug, Deserialize)]
struct LibraryDownloads {
    artifact: Option<DownloadArtifact>,
}

#[derive(Debug, Deserialize)]
struct LibraryRule {
    action: String,
    os: Option<OsRule>,
}

#[derive(Debug, Deserialize)]
struct OsRule {
    name: Option<String>,
    arch: Option<String>,
}

#[derive(Debug, Deserialize)]
struct AssetIndexFile {
    objects: HashMap<String, AssetObjectEntry>,
}

#[derive(Debug, Deserialize)]
struct AssetObjectEntry {
    hash: String,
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

pub struct LaunchArtifacts {
    pub client_jar: PathBuf,
    pub libraries: Vec<PathBuf>,
    pub asset_index_id: String,
    pub main_class: String,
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

fn current_os_name() -> &'static str {
    if cfg!(target_os = "windows") {
        "windows"
    } else if cfg!(target_os = "macos") {
        "osx"
    } else {
        "linux"
    }
}

fn is_library_allowed(rules: &Option<Vec<LibraryRule>>) -> bool {
    let Some(rule_list) = rules else {
        return true;
    };
    let os_name = current_os_name();
    let arch = std::env::consts::ARCH;

    let mut allowed = false;
    for rule in rule_list {
        let mut matches = true;
        if let Some(os) = &rule.os {
            if let Some(name) = &os.name {
                if name != os_name {
                    matches = false;
                }
            }
            if let Some(rule_arch) = &os.arch {
                if rule_arch == "x86" && arch != "x86" {
                    matches = false;
                } else if rule_arch != "x86" && rule_arch != arch {
                    matches = false;
                }
            }
        }
        if matches {
            allowed = rule.action == "allow";
        }
    }
    allowed
}

pub async fn prepare_minecraft_environment(
    app: &AppHandle,
    game_dir: &Path,
    version: &str,
) -> Result<LaunchArtifacts, String> {
    let version_dir = game_dir.join("versions").join(version);
    let libraries_dir = game_dir.join("libraries");
    let assets_dir = game_dir.join("assets");
    let indexes_dir = assets_dir.join("indexes");
    let objects_dir = assets_dir.join("objects");

    fs::create_dir_all(&version_dir)
        .await
        .map_err(|e| format!("Failed to create version dir: {e}"))?;
    fs::create_dir_all(&libraries_dir)
        .await
        .map_err(|e| format!("Failed to create libraries dir: {e}"))?;
    fs::create_dir_all(&indexes_dir)
        .await
        .map_err(|e| format!("Failed to create indexes dir: {e}"))?;
    fs::create_dir_all(&objects_dir)
        .await
        .map_err(|e| format!("Failed to create objects dir: {e}"))?;

    let client = reqwest::Client::builder()
        .user_agent("ChaosLauncher/1.0")
        .build()
        .map_err(|e| format!("HTTP client error: {e}"))?;

    let client_jar = version_dir.join(format!("{version}.jar"));
    let version_json_path = version_dir.join(format!("{version}.json"));

    let raw_meta = if version_json_path.exists() {
        fs::read_to_string(&version_json_path)
            .await
            .map_err(|e| format!("Failed to read cached version json: {e}"))?
    } else {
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

        emit_step(app, "Downloading version metadata...", 30);
        let text = client
            .get(&entry.url)
            .send()
            .await
            .map_err(|e| format!("Version meta request failed: {e}"))?
            .text()
            .await
            .map_err(|e| format!("Version meta read failed: {e}"))?;

        fs::write(&version_json_path, &text)
            .await
            .map_err(|e| format!("Failed to save version json: {e}"))?;
        text
    };

    let meta: VersionMeta =
        serde_json::from_str(&raw_meta).map_err(|e| format!("Version meta JSON error: {e}"))?;

    if !client_jar.exists() {
        emit_step(app, "Downloading Minecraft client.jar...", 42);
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
    }

    emit_step(app, "Downloading libraries...", 55);
    let mut classpath_libs = Vec::new();
    for lib in &meta.libraries {
        if !is_library_allowed(&lib.rules) {
            continue;
        }
        let Some(artifact) = lib.downloads.as_ref().and_then(|d| d.artifact.as_ref()) else {
            continue;
        };
        let Some(rel_path) = &artifact.path else {
            continue;
        };
        let lib_path = libraries_dir.join(rel_path);
        if !lib_path.exists() {
            if let Some(parent) = lib_path.parent() {
                let _ = fs::create_dir_all(parent).await;
            }
            if let Ok(resp) = client.get(&artifact.url).send().await {
                if resp.status().is_success() {
                    if let Ok(bytes) = resp.bytes().await {
                        let _ = fs::write(&lib_path, &bytes).await;
                    }
                }
            }
        }
        if lib_path.exists() {
            classpath_libs.push(lib_path);
        }
    }

    emit_step(app, "Downloading asset index & objects...", 72);
    let index_path = indexes_dir.join(format!("{}.json", meta.asset_index.id));
    let raw_index = if index_path.exists() {
        fs::read_to_string(&index_path).await.unwrap_or_default()
    } else {
        let text = client
            .get(&meta.asset_index.url)
            .send()
            .await
            .map_err(|e| format!("Asset index request failed: {e}"))?
            .text()
            .await
            .map_err(|e| format!("Asset index read failed: {e}"))?;
        let _ = fs::write(&index_path, &text).await;
        text
    };

    if let Ok(asset_index) = serde_json::from_str::<AssetIndexFile>(&raw_index) {
        for obj in asset_index.objects.values() {
            if obj.hash.len() < 2 {
                continue;
            }
            let prefix = &obj.hash[..2];
            let obj_path = objects_dir.join(prefix).join(&obj.hash);
            if !obj_path.exists() {
                let _ = fs::create_dir_all(objects_dir.join(prefix)).await;
                let obj_url = format!(
                    "https://resources.download.minecraft.net/{}/{}",
                    prefix, obj.hash
                );
                if let Ok(resp) = client.get(&obj_url).send().await {
                    if resp.status().is_success() {
                        if let Ok(bytes) = resp.bytes().await {
                            let _ = fs::write(&obj_path, &bytes).await;
                        }
                    }
                }
            }
        }
    }

    Ok(LaunchArtifacts {
        client_jar,
        libraries: classpath_libs,
        asset_index_id: meta.asset_index.id,
        main_class: meta.main_class,
    })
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
