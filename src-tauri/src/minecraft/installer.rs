use serde::Deserialize;
use std::path::{Component, Path, PathBuf};
use tokio::fs;

use crate::minecraft::{
    download_file,
    download_many_default,
    DownloadReport,
    DownloadTask,
    VersionMetadata,
};

#[derive(Debug, Deserialize)]
struct AssetIndexData {
    objects: std::collections::HashMap<String, AssetObject>,
}

#[derive(Debug, Deserialize)]
struct AssetObject {
    hash: String,
    size: u64,
}

#[derive(Debug, serde::Serialize)]
pub struct InstallReport {
    pub version: String,
    pub client: DownloadReport,
    pub libraries: DownloadReport,
    pub assets: DownloadReport,
}

fn valid_version_id(id: &str) -> bool {
    !id.trim().is_empty()
        && !id.contains('/')
        && !id.contains('\\')
        && !id.contains("..")
}

fn valid_relative_path(path: &Path) -> bool {
    !path.as_os_str().is_empty()
        && path.components().all(|component| {
            matches!(component, Component::Normal(_))
        })
}

fn validate_hash(hash: &str) -> bool {
    hash.len() == 40
        && hash.bytes().all(|b| b.is_ascii_hexdigit())
}

fn library_path(name: &str) -> Result<PathBuf, String> {
    let mut parts = name.split(':');

    let group = parts.next().ok_or("Немає group у бібліотеці")?;
    let artifact = parts.next().ok_or("Немає artifact у бібліотеці")?;
    let version = parts.next().ok_or("Немає version у бібліотеці")?;

    let classifier = parts.next();

    if parts.next().is_some() {
        return Err("Некоректний Maven-ідентифікатор".to_string());
    }

    let group_path = group.replace('.', "/");

    let mut filename = format!("{artifact}-{version}");

    if let Some(classifier) = classifier {
        filename.push('-');
        filename.push_str(classifier);
    }

    filename.push_str(".jar");

    let path = PathBuf::from(group_path)
        .join(artifact)
        .join(version)
        .join(filename);

    if !valid_relative_path(&path) {
        return Err("Небезпечний шлях бібліотеки".to_string());
    }

    Ok(path)
}

async fn load_metadata(
    minecraft_directory: &Path,
    version_id: &str,
) -> Result<VersionMetadata, String> {
    let path = minecraft_directory
        .join("versions")
        .join(version_id)
        .join(format!("{version_id}.json"));

    let bytes = fs::read(path)
        .await
        .map_err(|e| format!("Не вдалося прочитати метадані: {e}"))?;

    serde_json::from_slice(&bytes)
        .map_err(|e| format!("Некоректні метадані версії: {e}"))
}

async fn install_client(
    metadata: &VersionMetadata,
    root: &Path,
) -> Result<DownloadReport, String> {
    let client = metadata.downloads
        .as_ref()
        .and_then(|downloads| downloads.client.as_ref())
        .ok_or("У метаданих немає клієнта Minecraft")?;

    if !validate_hash(&client.sha1) {
        return Err("Некоректний SHA-1 клієнта".to_string());
    }

    let task = DownloadTask {
        url: client.url.clone(),
        relative_path: PathBuf::from("versions")
            .join(&metadata.id)
            .join(format!("{}.jar", metadata.id)),
        sha1: Some(client.sha1.clone()),
        size: Some(client.size),
    };

    download_many_default(vec![task], root.to_path_buf()).await
}

async fn install_libraries(
    metadata: &VersionMetadata,
    root: &Path,
) -> Result<DownloadReport, String> {
    let mut tasks = Vec::new();

    for library in &metadata.libraries {
        let artifact = match library.downloads.as_ref()
            .and_then(|downloads| downloads.artifact.as_ref())
        {
            Some(artifact) => artifact,
            None => continue,
        };

        let relative_path = match &artifact.path {
            Some(path) => PathBuf::from(path),
            None => library_path(&library.name)?,
        };

        if !valid_relative_path(&relative_path) {
            return Err(format!(
                "Некоректний шлях бібліотеки: {}",
                library.name
            ));
        }

        if !validate_hash(&artifact.sha1) {
            return Err(format!(
                "Некоректний SHA-1 бібліотеки: {}",
                library.name
            ));
        }

        tasks.push(DownloadTask {
            url: artifact.url.clone(),
            relative_path,
            sha1: Some(artifact.sha1.clone()),
            size: Some(artifact.size),
        });
    }

    download_many_default(tasks, root.to_path_buf()).await
}

async fn install_assets(
    metadata: &VersionMetadata,
    root: &Path,
) -> Result<DownloadReport, String> {
    let index = metadata.asset_index.as_ref()
        .ok_or("У метаданих немає Asset Index")?;

    if !validate_hash(&index.sha1) {
        return Err("Некоректний SHA-1 Asset Index".to_string());
    }

    let index_task = DownloadTask {
        url: index.url.clone(),
        relative_path: PathBuf::from("indexes")
            .join(format!("{}.json", index.id)),
        sha1: Some(index.sha1.clone()),
        size: Some(index.size),
    };

    let index_result = download_file(
        index_task,
        root.join("assets"),
    ).await?;

    let index_path = PathBuf::from(index_result.path);

    let bytes = fs::read(index_path)
        .await
        .map_err(|e| e.to_string())?;

    let asset_index: AssetIndexData = serde_json::from_slice(&bytes)
        .map_err(|e| format!("Некоректний Asset Index: {e}"))?;

    let mut tasks = Vec::with_capacity(asset_index.objects.len());

    for asset in asset_index.objects.values() {
        if !validate_hash(&asset.hash) {
            return Err("Asset Index містить некоректний SHA-1".to_string());
        }

        let prefix = &asset.hash[..2];

        tasks.push(DownloadTask {
            url: format!(
                "https://resources.download.minecraft.net/{prefix}/{}",
                asset.hash
            ),
            relative_path: PathBuf::from("objects")
                .join(prefix)
                .join(&asset.hash),
            sha1: Some(asset.hash.clone()),
            size: Some(asset.size),
        });
    }

    download_many_default(tasks, root.join("assets")).await
}

pub async fn install_minecraft_version(
    minecraft_directory: PathBuf,
    version_id: String,
) -> Result<InstallReport, String> {
    if !valid_version_id(&version_id) {
        return Err("Некоректний ідентифікатор версії".to_string());
    }

    let metadata = load_metadata(
        &minecraft_directory,
        &version_id,
    ).await?;

    if metadata.id != version_id {
        return Err("Версія у метаданих не збігається".to_string());
    }

    fs::create_dir_all(&minecraft_directory)
        .await
        .map_err(|e| e.to_string())?;

    let client = install_client(
        &metadata,
        &minecraft_directory,
    ).await?;

    let libraries = install_libraries(
        &metadata,
        &minecraft_directory,
    ).await?;

    let assets = install_assets(
        &metadata,
        &minecraft_directory,
    ).await?;

    Ok(InstallReport {
        version: version_id,
        client,
        libraries,
        assets,
    })
}
