mod commands;

use tauri::Manager;

pub fn run() {
    tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![
            commands::system::get_app_info,
            commands::system::get_app_data_dir,
            commands::system::check_core
        ])
        .setup(|app| {
            let app_data_dir = app.path().app_data_dir()?;

            std::fs::create_dir_all(&app_data_dir)?;

            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("Не вдалося запустити ChaosLauncher");
}
