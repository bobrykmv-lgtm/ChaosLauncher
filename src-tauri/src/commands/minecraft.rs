use serde::{Deserialize, Serialize};
use std::time::Duration;

const VERSION_MANIFEST_URL: &str =
    "https://piston-meta.mojang.com/mc/game/version_manifest_v2.json";

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct MinecraftVersion {
    pub id: String,

    #[serde(rename = "type")]
    pub version_type: String,

    pub url: String,

    #[serde(rename = "time")]
    pub release_time: String,

    #[serde(rename = "releaseTime")]
    pub release_date: String,

    #[serde(default)]
    pub sha1: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct LatestVersions {
    pub release: String,
    pub snapshot: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct VersionManifest {
    pub latest: LatestVersions,
    pub versions: Vec<MinecraftVersion>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct MinecraftVersionList {
    pub latest_release: String,
    pub latest_snapshot: String,
    pub versions: Vec<MinecraftVersion>,
}

pub async fn fetch_version_manifest() -> Result<MinecraftVersionList, String> {
    let client = reqwest::Client::builder()
        .timeout(Duration::from_secs(30))
        .user_agent("ChaosLauncher/0.2.0")
        .build()
        .map_err(|e| format!("Помилка створення HTTP-клієнта: {e}"))?;

    let response = client
        .get(VERSION_MANIFEST_URL)
        .send()
        .await
        .map_err(|e| format!("Не вдалося отримати список версій: {e}"))?;

    if !response.status().is_success() {
        return Err(format!(
            "Mojang повернув HTTP {}",
            response.status()
        ));
    }

    let manifest: VersionManifest = response
        .json()
        .await
        .map_err(|e| format!("Помилка читання списку версій: {e}"))?;

    Ok(MinecraftVersionList {
        latest_release: manifest.latest.release,
        latest_snapshot: manifest.latest.snapshot,
        versions: manifest.versions,
    })
}

pub async fn fetch_version_details(
    version_id: String,
) -> Result<MinecraftVersion, String> {
    let manifest = fetch_version_manifest().await?;

    manifest
        .versions
        .into_iter()
        .find(|version| version.id == version_id)
        .ok_or_else(|| format!("Версію Minecraft {version_id} не знайдено"))
}
