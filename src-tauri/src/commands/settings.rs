use serde::{Deserialize, Serialize};
use std::fs;
use tauri::{AppHandle, Manager};

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LauncherSettings {
    pub language: String,
    pub theme: String,
    pub accent_color: String,

    pub auth_mode: String,
    pub gpu_mode: String,

    pub close_on_launch: bool,
    pub auto_check_updates: bool,
    pub animations: bool,

    pub allocated_ram_mb: u32,

    pub selected_version: String,
    pub game_directory: String,

    pub chaos_smp_address: String,
}

impl Default for LauncherSettings {
    fn default() -> Self {
        Self {
            language: "uk".to_string(),
            theme: "chaos-dark".to_string(),
            accent_color: "#8B5CF6".to_string(),

            auth_mode: "offline".to_string(),
            gpu_mode: "auto".to_string(),

            close_on_launch: false,
            auto_check_updates: true,
            animations: true,

            allocated_ram_mb: 4096,

            selected_version: "1.21.11".to_string(),
            game_directory: String::new(),

            chaos_smp_address: "chaossmpgood.mcsh.gg".to_string(),
        }
    }
}

fn settings_path(app: &AppHandle) -> Result<std::path::PathBuf, String> {
    let directory = app
        .path()
        .app_data_dir()
        .map_err(|e| e.to_string())?;

    fs::create_dir_all(&directory)
        .map_err(|e| format!("Не вдалося створити папку налаштувань: {e}"))?;

    Ok(directory.join("settings.json"))
}

fn read_settings(path: &std::path::Path) -> Result<LauncherSettings, String> {
    if !path.exists() {
        return Ok(LauncherSettings::default());
    }

    let contents = fs::read_to_string(path)
        .map_err(|e| format!("Не вдалося прочитати налаштування: {e}"))?;

    let settings: LauncherSettings = serde_json::from_str(&contents)
        .map_err(|e| format!("Помилка формату налаштувань: {e}"))?;

    Ok(settings)
}

#[tauri::command]
pub fn get_settings(app: AppHandle) -> Result<LauncherSettings, String> {
    let path = settings_path(&app)?;

    let settings = read_settings(&path)?;

    if !path.exists() {
        save_to_file(&path, &settings)?;
    }

    Ok(settings)
}

#[tauri::command]
pub fn load_settings(app: AppHandle) -> Result<LauncherSettings, String> {
    get_settings(app)
}

#[tauri::command]
pub fn save_settings(
    app: AppHandle,
    settings: LauncherSettings,
) -> Result<(), String> {
    validate_settings(&settings)?;

    let path = settings_path(&app)?;

    save_to_file(&path, &settings)
}

#[tauri::command]
pub fn reset_settings(app: AppHandle) -> Result<LauncherSettings, String> {
    let settings = LauncherSettings::default();

    let path = settings_path(&app)?;

    save_to_file(&path, &settings)?;

    Ok(settings)
}

fn validate_settings(settings: &LauncherSettings) -> Result<(), String> {
    let valid_languages = ["uk", "ru", "en"];
    let valid_themes = ["chaos-dark", "midnight-slate", "light"];
    let valid_auth_modes = ["offline", "microsoft"];
    let valid_gpu_modes = ["auto", "integrated", "discrete"];

    if !valid_languages.contains(&settings.language.as_str()) {
        return Err("Невідома мова".to_string());
    }

    if !valid_themes.contains(&settings.theme.as_str()) {
        return Err("Невідома тема".to_string());
    }

    if !valid_auth_modes.contains(&settings.auth_mode.as_str()) {
        return Err("Невідомий режим авторизації".to_string());
    }

    if !valid_gpu_modes.contains(&settings.gpu_mode.as_str()) {
        return Err("Невідомий режим відеокарти".to_string());
    }

    if !(1024..=32768).contains(&settings.allocated_ram_mb) {
        return Err(
            "Оперативна пам'ять має бути в межах 1024–32768 МБ".to_string()
        );
    }

    if settings.accent_color.len() != 7
        || !settings.accent_color.starts_with('#')
        || !settings.accent_color[1..]
            .chars()
            .all(|c| c.is_ascii_hexdigit())
    {
        return Err("Неправильний формат кольору".to_string());
    }

    if settings.chaos_smp_address.trim().is_empty() {
        return Err("Адреса ChaosSMP не може бути порожньою".to_string());
    }

    Ok(())
}

fn save_to_file(
    path: &std::path::Path,
    settings: &LauncherSettings,
) -> Result<(), String> {
    let contents = serde_json::to_string_pretty(settings)
        .map_err(|e| e.to_string())?;

    let temporary_path = path.with_extension("json.tmp");

    fs::write(&temporary_path, contents)
        .map_err(|e| format!("Не вдалося записати налаштування: {e}"))?;

    if path.exists() {
        let backup_path = path.with_extension("json.backup");

        if backup_path.exists() {
            fs::remove_file(&backup_path)
                .map_err(|e| format!("Не вдалося видалити стару резервну копію: {e}"))?;
        }

        fs::rename(path, &backup_path)
            .map_err(|e| format!("Не вдалося створити резервну копію: {e}"))?;

        if let Err(error) = fs::rename(&temporary_path, path) {
            let _ = fs::rename(&backup_path, path);
            let _ = fs::remove_file(&temporary_path);

            return Err(format!("Не вдалося зберегти налаштування: {error}"));
        }

        let _ = fs::remove_file(backup_path);
    } else {
        fs::rename(&temporary_path, path)
            .map_err(|e| format!("Не вдалося зберегти налаштування: {e}"))?;
    }

    Ok(())
}
