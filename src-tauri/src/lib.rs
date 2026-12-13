mod commands;

use tauri::Manager;

pub fn run() {
    tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![
            // System
            commands::system::get_app_info,
            commands::system::get_app_data_dir,
            commands::system::check_core,

            // Settings
            commands::settings::load_settings,
            commands::settings::save_settings,
            commands::settings::reset_settings,

            // Servers
            commands::servers::get_servers,
            commands::servers::add_server,
            commands::servers::update_server,
            commands::servers::remove_server,
            commands::servers::reset_servers
        ])
        .setup(|app| {
            let app_data_dir = app.path().app_data_dir()?;

            std::fs::create_dir_all(&app_data_dir)?;

            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("Не вдалося запустити ChaosLauncher");
}
