use serde::{Deserialize, Serialize};
use sha1::{Digest, Sha1};
use std::path::{Path, PathBuf};
use tokio::fs;

use crate::minecraft::versions::fetch_version_manifest;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct VersionMetadata {
    pub id: String,

    #[serde(rename = "type")]
    pub version_type: String,

    #[serde(rename = "mainClass")]
    pub main_class: String,

    #[serde(default)]
    pub assets: String,

    #[serde(default, rename = "assetIndex")]
    pub asset_index: Option<AssetIndex>,

    #[serde(default)]
    pub downloads: Option<VersionDownloads>,

    #[serde(default)]
    pub libraries: Vec<Library>,

    #[serde(default)]
    pub arguments: Option<GameArguments>,

    #[serde(default, rename = "minecraftArguments")]
    pub minecraft_arguments: Option<String>,

    #[serde(default, rename = "javaVersion")]
    pub java_version: Option<JavaVersionInfo>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AssetIndex {
    pub id: String,
    pub sha1: String,
    pub size: u64,

    #[serde(default)]
    pub total_size: Option<u64>,

    pub url: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct VersionDownloads {
    pub client: Option<DownloadInfo>,
    pub server: Option<DownloadInfo>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DownloadInfo {
    pub sha1: String,
    pub size: u64,
    pub url: String,

    #[serde(default)]
    pub path: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Library {
    pub name: String,

    #[serde(default)]
    pub downloads: Option<LibraryDownloads>,

    #[serde(default)]
    pub rules: Option<Vec<serde_json::Value>>,

    #[serde(default)]
    pub natives: Option<serde_json::Value>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct LibraryDownloads {
    pub artifact: Option<DownloadInfo>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct GameArguments {
    #[serde(default)]
    pub game: Vec<serde_json::Value>,

    #[serde(default)]
    pub jvm: Vec<serde_json::Value>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct JavaVersionInfo {
    pub component: String,

    #[serde(rename = "majorVersion")]
    pub major_version: u32,
}

fn calculate_sha1(data: &[u8]) -> String {
    let mut hasher = Sha1::new();
    hasher.update(data);
    hex::encode(hasher.finalize())
}

fn validate_mojang_url(url: &str) -> Result<(), String> {
    let parsed = url::Url::parse(url)
        .map_err(|_| "Некоректна URL-адреса метаданих".to_string())?;

    if parsed.scheme() != "https" {
        return Err("Дозволені лише HTTPS-посилання".to_string());
    }

    if parsed.host_str() != Some("piston-meta.mojang.com") {
        return Err("Невідоме джерело метаданих".to_string());
    }

    Ok(())
}

pub async fn download_version_metadata(
    version_id: String,
    minecraft_directory: PathBuf,
) -> Result<VersionMetadata, String> {
    if version_id.trim().is_empty()
        || version_id.contains('/')
        || version_id.contains('\\')
        || version_id.contains("..")
    {
        return Err("Некоректний ідентифікатор версії".to_string());
    }

    let manifest = fetch_version_manifest().await?;

    let version = manifest.versions
        .into_iter()
        .find(|v| v.id == version_id)
        .ok_or_else(|| format!("Версію {version_id} не знайдено"))?;

    validate_mojang_url(&version.url)?;

    let client = reqwest::Client::builder()
        .timeout(std::time::Duration::from_secs(60))
        .user_agent("ChaosLauncher/0.2.0")
        .build()
        .map_err(|e| e.to_string())?;

    let response = client.get(&version.url)
        .send()
        .await
        .map_err(|e| format!("Помилка завантаження метаданих: {e}"))?;

    if !response.status().is_success() {
        return Err(format!("Mojang повернув HTTP {}", response.status()));
    }

    let bytes = response.bytes()
        .await
        .map_err(|e| e.to_string())?;

    if !version.sha1.is_empty() {
        let actual = calculate_sha1(&bytes);

        if !actual.eq_ignore_ascii_case(&version.sha1) {
            return Err("SHA-1 метаданих не збігається".to_string());
        }
    }

    let metadata: VersionMetadata = serde_json::from_slice(&bytes)
        .map_err(|e| format!("Помилка JSON: {e}"))?;

    if metadata.id != version_id {
        return Err("Ідентифікатор версії не збігається".to_string());
    }

    let directory = minecraft_directory
        .join("versions")
        .join(&version_id);

    fs::create_dir_all(&directory)
        .await
        .map_err(|e| e.to_string())?;

    let destination = directory.join(format!("{version_id}.json"));
    let temporary = directory.join(format!("{version_id}.json.tmp"));

    fs::write(&temporary, &bytes)
        .await
        .map_err(|e| e.to_string())?;

    replace_file(&temporary, &destination).await?;

    Ok(metadata)
}

async fn replace_file(
    temporary: &Path,
    destination: &Path,
) -> Result<(), String> {
    let backup = destination.with_extension("json.backup");
    let had_original = destination.exists();

    if had_original {
        fs::rename(destination, &backup)
            .await
            .map_err(|e| e.to_string())?;
    }

    if let Err(error) = fs::rename(temporary, destination).await {
        if had_original {
            let _ = fs::rename(&backup, destination).await;
        }

        return Err(error.to_string());
    }

    if had_original {
        let _ = fs::remove_file(backup).await;
    }

    Ok(())
}
