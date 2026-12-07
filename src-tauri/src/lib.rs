mod downloader;
mod launcher_commands;

use launcher_commands::{
    detect_java_runtimes, install_catalog_item, launch_minecraft, open_latest_log,
    save_launcher_settings,
};

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![
            launch_minecraft,
            install_catalog_item,
            save_launcher_settings,
            open_latest_log,
            detect_java_runtimes
        ])
        .run(tauri::generate_context!())
        .expect("error while running ChaosLauncher");
}
