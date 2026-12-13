use reqwest::Client;
use serde::{Deserialize, Serialize};
use sha1::{Digest, Sha1};
use std::{
    path::{Component, Path, PathBuf},
    time::Duration,
};
use tokio::{
    fs::{self, File},
    io::AsyncWriteExt,
    task::JoinSet,
    time::sleep,
    sync::Semaphore,
};
use std::sync::Arc;

const MAX_RETRIES: usize = 3;
const DEFAULT_CONCURRENCY: usize = 8;
const MAX_FILE_SIZE: u64 = 2 * 1024 * 1024 * 1024;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DownloadTask {
    pub url: String,
    pub relative_path: PathBuf,

    #[serde(default)]
    pub sha1: Option<String>,

    #[serde(default)]
    pub size: Option<u64>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DownloadResult {
    pub path: String,
    pub downloaded_bytes: u64,
    pub verified: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DownloadReport {
    pub successful: usize,
    pub failed: usize,
    pub results: Vec<DownloadResult>,
}

fn calculate_sha1(data: &[u8]) -> String {
    let mut hasher = Sha1::new();
    hasher.update(data);
    hex::encode(hasher.finalize())
}

fn validate_relative_path(path: &Path) -> Result<(), String> {
    if path.as_os_str().is_empty() {
        return Err("Порожній шлях файлу".to_string());
    }

    for component in path.components() {
        match component {
            Component::Normal(_) => {}
            _ => return Err("Небезпечний шлях файлу".to_string()),
        }
    }

    Ok(())
}

fn validate_url(url: &str) -> Result<(), String> {
    let parsed = url::Url::parse(url)
        .map_err(|_| "Некоректна URL-адреса".to_string())?;

    if parsed.scheme() != "https" {
        return Err("Дозволені лише HTTPS-завантаження".to_string());
    }

    if parsed.host_str().is_none() {
        return Err("У URL відсутній хост".to_string());
    }

    Ok(())
}

fn validate_sha1(value: &str) -> Result<(), String> {
    if value.len() != 40 || !value.bytes().all(|b| b.is_ascii_hexdigit()) {
        return Err("Некоректний SHA-1".to_string());
    }

    Ok(())
}

async fn verify_existing_file(
    path: &Path,
    expected_sha1: Option<&str>,
    expected_size: Option<u64>,
) -> Result<bool, String> {
    if !path.exists() {
        return Ok(false);
    }

    let metadata = fs::metadata(path)
        .await
        .map_err(|e| e.to_string())?;

    if let Some(size) = expected_size {
        if metadata.len() != size {
            return Ok(false);
        }
    }

    if let Some(expected) = expected_sha1 {
        let bytes = fs::read(path)
            .await
            .map_err(|e| e.to_string())?;

        if !calculate_sha1(&bytes).eq_ignore_ascii_case(expected) {
            return Ok(false);
        }
    }

    Ok(true)
}

async fn replace_file(
    temporary: &Path,
    destination: &Path,
) -> Result<(), String> {
    let backup = destination.with_extension("chaos-backup");

    if backup.exists() {
        fs::remove_file(&backup)
            .await
            .map_err(|e| e.to_string())?;
    }

    let had_original = destination.exists();

    if had_original {
        fs::rename(destination, &backup)
            .await
            .map_err(|e| format!("Не вдалося створити резервну копію: {e}"))?;
    }

    if let Err(error) = fs::rename(temporary, destination).await {
        if had_original {
            let _ = fs::rename(&backup, destination).await;
        }

        return Err(format!("Не вдалося зберегти файл: {error}"));
    }

    if had_original {
        let _ = fs::remove_file(backup).await;
    }

    Ok(())
}

async fn download_once(
    client: &Client,
    task: &DownloadTask,
    root: &Path,
) -> Result<DownloadResult, String> {
    validate_url(&task.url)?;
    validate_relative_path(&task.relative_path)?;

    if let Some(sha1) = &task.sha1 {
        validate_sha1(sha1)?;
    }

    if let Some(size) = task.size {
        if size > MAX_FILE_SIZE {
            return Err("Файл перевищує допустимий розмір".to_string());
        }
    }

    let destination = root.join(&task.relative_path);

    if let Some(parent) = destination.parent() {
        fs::create_dir_all(parent)
            .await
            .map_err(|e| format!("Помилка створення папки: {e}"))?;
    }

    if verify_existing_file(
        &destination,
        task.sha1.as_deref(),
        task.size,
    ).await? {
        let metadata = fs::metadata(&destination)
            .await
            .map_err(|e| e.to_string())?;

        return Ok(DownloadResult {
            path: destination.to_string_lossy().to_string(),
            downloaded_bytes: metadata.len(),
            verified: task.sha1.is_some() || task.size.is_some(),
        });
    }

    let response = client
        .get(&task.url)
        .send()
        .await
        .map_err(|e| format!("Помилка HTTP-запиту: {e}"))?;

    if !response.status().is_success() {
        return Err(format!("HTTP помилка: {}", response.status()));
    }

    if let Some(length) = response.content_length() {
        if length > MAX_FILE_SIZE {
            return Err("Сервер намагається передати надто великий файл".to_string());
        }

        if let Some(expected) = task.size {
            if length != expected {
                return Err("Розмір файлу не збігається з маніфестом".to_string());
            }
        }
    }

    let temporary = destination.with_extension(format!(
        "chaos-{}.part",
        uuid::Uuid::new_v4()
    ));

    let mut file = File::create(&temporary)
        .await
        .map_err(|e| e.to_string())?;

    let mut response = response;
    let mut hasher = Sha1::new();
    let mut downloaded: u64 = 0;

    loop {
        let chunk = match response.chunk().await {
            Ok(Some(chunk)) => chunk,
            Ok(None) => break,
            Err(error) => {
                let _ = fs::remove_file(&temporary).await;
                return Err(format!("Помилка отримання даних: {error}"));
            }
        };

        downloaded += chunk.len() as u64;

        if downloaded > MAX_FILE_SIZE {
            let _ = fs::remove_file(&temporary).await;
            return Err("Файл перевищує допустимий розмір".to_string());
        }

        if let Some(expected) = task.size {
            if downloaded > expected {
                let _ = fs::remove_file(&temporary).await;
                return Err("Завантажений файл більший за очікуваний".to_string());
            }
        }

        hasher.update(&chunk);

        if let Err(error) = file.write_all(&chunk).await {
            let _ = fs::remove_file(&temporary).await;
            return Err(format!("Помилка запису файлу: {error}"));
        }
    }

    file.flush()
        .await
        .map_err(|e| e.to_string())?;

    file.sync_all()
        .await
        .map_err(|e| e.to_string())?;

    drop(file);

    if let Some(expected) = task.size {
        if downloaded != expected {
            let _ = fs::remove_file(&temporary).await;
            return Err("Неповний файл: розмір не збігається".to_string());
        }
    }

    if let Some(expected) = &task.sha1 {
        let actual = hex::encode(hasher.finalize());

        if !actual.eq_ignore_ascii_case(expected) {
            let _ = fs::remove_file(&temporary).await;
            return Err("SHA-1 файлу не збігається".to_string());
        }
    }

    replace_file(&temporary, &destination).await?;

    Ok(DownloadResult {
        path: destination.to_string_lossy().to_string(),
        downloaded_bytes: downloaded,
        verified: task.sha1.is_some() || task.size.is_some(),
    })
}

pub async fn download_file(
    task: DownloadTask,
    root: PathBuf,
) -> Result<DownloadResult, String> {
    let client = Client::builder()
        .timeout(Duration::from_secs(300))
        .connect_timeout(Duration::from_secs(30))
        .user_agent("ChaosLauncher/0.2.0")
        .build()
        .map_err(|e| e.to_string())?;

    let mut last_error = String::new();

    for attempt in 0..MAX_RETRIES {
        match download_once(&client, &task, &root).await {
            Ok(result) => return Ok(result),
            Err(error) => {
                last_error = error;

                if attempt + 1 < MAX_RETRIES {
                    sleep(Duration::from_secs(2_u64.pow(attempt as u32))).await;
                }
            }
        }
    }

    Err(format!(
        "Не вдалося завантажити {} після {} спроб: {}",
        task.relative_path.display(),
        MAX_RETRIES,
        last_error
    ))
}

pub async fn download_many(
    tasks: Vec<DownloadTask>,
    root: PathBuf,
    concurrency: usize,
) -> Result<DownloadReport, String> {
    let client = Client::builder()
        .timeout(Duration::from_secs(300))
        .connect_timeout(Duration::from_secs(30))
        .user_agent("ChaosLauncher/0.2.0")
        .build()
        .map_err(|e| e.to_string())?;

    let semaphore = Arc::new(Semaphore::new(
        concurrency.clamp(1, 32)
    ));

    let mut join_set = JoinSet::new();

    for task in tasks {
        let client = client.clone();
        let root = root.clone();
        let semaphore = semaphore.clone();

        join_set.spawn(async move {
            let _permit = semaphore
                .acquire_owned()
                .await
                .map_err(|e| e.to_string())?;

            let mut last_error = String::new();

            for attempt in 0..MAX_RETRIES {
                match download_once(&client, &task, &root).await {
                    Ok(result) => return Ok(result),
                    Err(error) => {
                        last_error = error;

                        if attempt + 1 < MAX_RETRIES {
                            sleep(Duration::from_secs(
                                2_u64.pow(attempt as u32)
                            )).await;
                        }
                    }
                }
            }

            Err(format!(
                "{}: {}",
                task.relative_path.display(),
                last_error
            ))
        });
    }

    let mut results = Vec::new();
    let mut failed = 0;

    while let Some(result) = join_set.join_next().await {
        match result {
            Ok(Ok(download)) => results.push(download),
            Ok(Err(_)) => failed += 1,
            Err(_) => failed += 1,
        }
    }

    Ok(DownloadReport {
        successful: results.len(),
        failed,
        results,
    })
}

pub async fn download_many_default(
    tasks: Vec<DownloadTask>,
    root: PathBuf,
) -> Result<DownloadReport, String> {
    download_many(tasks, root, DEFAULT_CONCURRENCY).await
}
