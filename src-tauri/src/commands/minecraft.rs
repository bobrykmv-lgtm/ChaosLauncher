use crate::minecraft::{
    download_version_metadata,
    fetch_version_details,
    fetch_version_manifest,
    install_minecraft_version as install_version,
    InstallReport,
    MinecraftVersion,
    MinecraftVersionList,
    VersionMetadata,
};

use tauri::Manager;

#[tauri::command]
pub async fn get_minecraft_versions() -> Result<MinecraftVersionList, String> {
    fetch_version_manifest().await
}

#[tauri::command]
pub async fn get_minecraft_version_details(
    version_id: String,
) -> Result<MinecraftVersion, String> {
    if version_id.trim().is_empty() {
        return Err("Не вказано версію Minecraft".to_string());
    }

    fetch_version_details(version_id).await
}

#[tauri::command]
pub async fn download_minecraft_version_metadata(
    app: tauri::AppHandle,
    version_id: String,
) -> Result<VersionMetadata, String> {
    let app_data = app.path()
        .app_data_dir()
        .map_err(|e| e.to_string())?;

    download_version_metadata(
        version_id,
        app_data.join("minecraft"),
    ).await
}

#[tauri::command]
pub async fn install_minecraft_version(
    app: tauri::AppHandle,
    version_id: String,
) -> Result<InstallReport, String> {
    let app_data = app.path()
        .app_data_dir()
        .map_err(|e| e.to_string())?;

    install_version(
        app_data.join("minecraft"),
        version_id,
    ).await
}
