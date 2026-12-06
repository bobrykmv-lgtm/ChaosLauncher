use reqwest::Client;
use serde::{Deserialize, Serialize};
use sha1::{Digest, Sha1};
use std::fs;
use std::path::{Path, PathBuf};

const MOJANG_MANIFEST_URL: &str = "https://piston-meta.mojang.com/mc/game/version_manifest_v2.json";

#[derive(Debug, Deserialize)]
struct VersionManifest {
    versions: Vec<ManifestVersionEntry>,
}

#[derive(Debug, Deserialize, Serialize, Clone)]
pub struct ManifestVersionEntry {
    pub id: String,
    #[serde(rename = "type")]
    pub version_type: String,
    pub url: String,
    #[serde(rename = "releaseTime")]
    pub release_time: String,
    #[serde(rename = "javaVersion")]
    pub java_version: Option<JavaVersionMeta>,
}

#[derive(Debug, Deserialize, Serialize, Clone)]
pub struct JavaVersionMeta {
    #[serde(rename = "majorVersion")]
    pub major_version: u8,
}

#[derive(Debug, Deserialize)]
struct VersionDetails {
    id: String,
    #[serde(rename = "mainClass")]
    main_class: String,
    downloads: VersionDownloads,
    #[serde(rename = "javaVersion")]
    java_version: Option<JavaVersionMeta>,
}

#[derive(Debug, Deserialize)]
struct VersionDownloads {
    client: DownloadArtifact,
}

#[derive(Debug, Deserialize)]
struct DownloadArtifact {
    sha1: String,
    size: u64,
    url: String,
}

#[derive(Debug, Serialize, Clone)]
pub struct PreparedVersionInfo {
    pub id: String,
    pub main_class: String,
    pub client_jar_path: String,
    pub recommended_java: u8,
    pub downloaded_now: bool,
}

fn verify_sha1(path: &Path, expected_sha1: &str) -> Result<bool, String> {
    if !path.exists() {
        return Ok(false);
    }
    let bytes = fs::read(path).map_err(|e| format!("Помилка читання файлу {}: {e}", path.display()))?;
    let mut hasher = Sha1::new();
    hasher.update(&bytes);
    let actual = format!("{:x}", hasher.finalize());
    Ok(actual.eq_ignore_ascii_case(expected_sha1))
}

pub fn recommend_java_for_version(version_id: &str, manifest_major: Option<u8>) -> u8 {
    if let Some(major) = manifest_major {
        return major;
    }
    let parts: Vec<u32> = version_id
        .split('.')
        .filter_map(|p| p.parse::<u32>().ok())
        .collect();

    if parts.len() >= 2 && parts[0] == 1 {
        let minor = parts[1];
        let patch = parts.get(2).copied().unwrap_or(0);
        if minor >= 21 && patch >= 5 {
            return 25;
        }
        if minor >= 21 {
            return 21;
        }
        if minor >= 18 {
            return 17;
        }
        if minor == 17 {
            return 16;
        }
    }
    8
}

pub async fn fetch_available_versions() -> Result<Vec<ManifestVersionEntry>, String> {
    let client = Client::new();
    let resp = client
        .get(MOJANG_MANIFEST_URL)
        .send()
        .await
        .map_err(|e| format!("Не вдалося отримати список версій Minecraft: {e}"))?
        .error_for_status()
        .map_err(|e| format!("Сервер маніфесту повернув помилку: {e}"))?;

    let manifest: VersionManifest = resp
        .json()
        .await
        .map_err(|e| format!("Помилка розбору JSON маніфесту версій: {e}"))?;

    Ok(manifest.versions)
}

pub async fn prepare_client_version(
    game_dir: &Path,
    version_id: &str,
) -> Result<PreparedVersionInfo, String> {
    let client = Client::new();
    let versions = fetch_available_versions().await?;

    let entry = versions
        .into_iter()
        .find(|v| v.id.eq_ignore_ascii_case(version_id))
        .ok_or_else(|| format!("Версію Minecraft '{version_id}' не знайдено в маніфесті"))?;

    let details: VersionDetails = client
        .get(&entry.url)
        .send()
        .await
        .map_err(|e| format!("Не вдалося завантажити деталі версії {}: {e}", entry.id))?
        .error_for_status()
        .map_err(|e| format!("Помилка HTTP під час запиту деталей версії: {e}"))?
        .json()
        .await
        .map_err(|e| format!("Помилка розбору JSON версії {}: {e}", entry.id))?;

    let version_dir: PathBuf = game_dir.join("versions").join(&details.id);
    fs::create_dir_all(&version_dir)
        .map_err(|e| format!("Не вдалося створити папку версії {}: {e}", version_dir.display()))?;

    let jar_path = version_dir.join(format!("{}.jar", details.id));
    let mut downloaded_now = false;

    if !verify_sha1(&jar_path, &details.downloads.client.sha1)? {
        let bytes = client
            .get(&details.downloads.client.url)
            .send()
            .await
            .map_err(|e| format!("Помилка завантаження клієнта {}: {e}", details.id))?
            .error_for_status()
            .map_err(|e| format!("Помилка HTTP під час завантаження клієнта: {e}"))?
            .bytes()
            .await
            .map_err(|e| format!("Помилка читання байтів клієнта: {e}"))?;

        if details.downloads.client.size > 0 && bytes.len() as u64 != details.downloads.client.size {
            return Err(format!(
                "Розмір завантаженого клієнта {} не збігається з очікуваним ({} != {})",
                details.id,
                bytes.len(),
                details.downloads.client.size
            ));
        }

        fs::write(&jar_path, &bytes)
            .map_err(|e| format!("Не вдалося зберегти клієнтський jar: {e}"))?;

        if !verify_sha1(&jar_path, &details.downloads.client.sha1)? {
            let _ = fs::remove_file(&jar_path);
            return Err(format!(
                "Перевірка контрольної суми SHA-1 для {}.jar не пройшла",
                details.id
            ));
        }
        downloaded_now = true;
    }

    let recommended_java = recommend_java_for_version(
        &details.id,
        details
            .java_version
            .as_ref()
            .map(|j| j.major_version)
            .or_else(|| entry.java_version.as_ref().map(|j| j.major_version)),
    );

    Ok(PreparedVersionInfo {
        id: details.id,
        main_class: details.main_class,
        client_jar_path: jar_path.to_string_lossy().to_string(),
        recommended_java,
        downloaded_now,
    })
}
