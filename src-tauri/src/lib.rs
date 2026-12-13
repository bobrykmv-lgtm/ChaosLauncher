mod commands;
mod java_manager;
mod minecraft;

use tauri::Manager;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .setup(|app| {
            let app_data_dir = app.path().app_data_dir()?;

            std::fs::create_dir_all(&app_data_dir)?;

            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            // System
            commands::system::get_app_info,
            commands::system::get_app_data_dir,
            commands::system::get_default_game_dir,
            commands::system::check_core,

            // Settings
            commands::settings::get_settings,
            commands::settings::save_settings,
            commands::settings::reset_settings,

            // Servers
            commands::servers::get_servers,
            commands::servers::add_server,
            commands::servers::update_server,
            commands::servers::remove_server,
            commands::servers::reset_servers,

            // Java
            commands::java::detect_java_runtimes,
            commands::java::install_java_runtime,
            commands::java::get_java_compatibility,

            // Minecraft
            commands::minecraft::install_minecraft_version,
            commands::minecraft::get_minecraft_versions,
            commands::minecraft::get_minecraft_version_details
        ])
        .run(tauri::generate_context!())
        .expect("Не вдалося запустити ChaosLauncher");
}
