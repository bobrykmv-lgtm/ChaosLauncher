use crate::java_manager::{
    compatibility::get_java_compatibility as resolve_java_compatibility,
    detector::{detect_all_java, JavaRuntime},
    installer::install_java,
};

use serde::Serialize;
use tauri::{AppHandle, Manager};

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct JavaInstallResult {
    pub success: bool,
    pub runtime: JavaRuntime,
}

fn runtime_directory(app: &AppHandle) -> Result<std::path::PathBuf, String> {
    let directory = app
        .path()
        .app_data_dir()
        .map_err(|e| e.to_string())?
        .join("runtimes");

    std::fs::create_dir_all(&directory)
        .map_err(|e| format!("Не вдалося створити папку Java: {e}"))?;

    Ok(directory)
}

#[tauri::command]
pub fn detect_java_runtimes(
    app: AppHandle,
) -> Result<Vec<JavaRuntime>, String> {
    let directory = runtime_directory(&app)?;

    Ok(detect_all_java(&directory))
}

#[tauri::command]
pub async fn install_java_runtime(
    app: AppHandle,
    major: u32,
) -> Result<JavaInstallResult, String> {
    if ![8, 17, 21, 25].contains(&major) {
        return Err(format!(
            "Непідтримувана версія Java: {major}"
        ));
    }

    let directory = runtime_directory(&app)?;

    let runtime = install_java(&directory, major).await?;

    Ok(JavaInstallResult {
        success: true,
        runtime,
    })
}

#[tauri::command]
pub fn get_java_compatibility(
    minecraft_version: String,
) -> Result<crate::java_manager::compatibility::JavaCompatibility, String> {
    resolve_java_compatibility(&minecraft_version)
}
