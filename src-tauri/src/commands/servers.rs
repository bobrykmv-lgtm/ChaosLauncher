use serde::{Deserialize, Serialize};
use std::fs;
use tauri::{AppHandle, Manager};

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MinecraftServer {
    pub id: String,
    pub name: String,
    pub address: String,
    pub description: String,
    pub featured: bool,
}

fn servers_path(app: &AppHandle) -> Result<std::path::PathBuf, String> {
    let directory = app
        .path()
        .app_data_dir()
        .map_err(|e| e.to_string())?;

    fs::create_dir_all(&directory).map_err(|e| e.to_string())?;

    Ok(directory.join("servers.json"))
}

fn default_servers() -> Vec<MinecraftServer> {
    vec![
        MinecraftServer {
            id: "chaossmp".to_string(),
            name: "ChaosSMP".to_string(),
            address: "chaossmpgood.mcsh.gg".to_string(),
            description: "Основний сервер ChaosSMP".to_string(),
            featured: true,
        },
    ]
}

fn read_servers(path: &std::path::Path) -> Result<Vec<MinecraftServer>, String> {
    if !path.exists() {
        let servers = default_servers();
        write_servers(path, &servers)?;
        return Ok(servers);
    }

    let contents = fs::read_to_string(path)
        .map_err(|e| format!("Не вдалося прочитати сервери: {e}"))?;

    serde_json::from_str(&contents)
        .map_err(|e| format!("Помилка формату списку серверів: {e}"))
}

fn write_servers(
    path: &std::path::Path,
    servers: &[MinecraftServer],
) -> Result<(), String> {
    let contents = serde_json::to_string_pretty(servers)
        .map_err(|e| e.to_string())?;

    let temporary_path = path.with_extension("json.tmp");

    fs::write(&temporary_path, contents)
        .map_err(|e| e.to_string())?;

    fs::rename(&temporary_path, path)
        .map_err(|e| e.to_string())?;

    Ok(())
}

fn validate_server(server: &MinecraftServer) -> Result<(), String> {
    if server.id.trim().is_empty() {
        return Err("ID сервера не може бути порожнім".to_string());
    }

    if server.name.trim().is_empty() {
        return Err("Назва сервера не може бути порожньою".to_string());
    }

    if server.name.len() > 64 {
        return Err("Назва сервера надто довга".to_string());
    }

    if server.description.len() > 256 {
        return Err("Опис сервера надто довгий".to_string());
    }

    let address = server.address.trim();

    if address.is_empty() || address.len() > 255 {
        return Err("Неправильна адреса сервера".to_string());
    }

    if address.contains("://")
        || address.contains('/')
        || address.contains(' ')
    {
        return Err("Вкажи адресу у форматі host або host:port".to_string());
    }

    Ok(())
}

#[tauri::command]
pub fn get_servers(app: AppHandle) -> Result<Vec<MinecraftServer>, String> {
    let path = servers_path(&app)?;
    read_servers(&path)
}

#[tauri::command]
pub fn add_server(
    app: AppHandle,
    server: MinecraftServer,
) -> Result<Vec<MinecraftServer>, String> {
    validate_server(&server)?;

    let path = servers_path(&app)?;
    let mut servers = read_servers(&path)?;

    if servers.iter().any(|item| item.id == server.id) {
        return Err("Сервер із таким ID вже існує".to_string());
    }

    servers.push(server);

    write_servers(&path, &servers)?;

    Ok(servers)
}

#[tauri::command]
pub fn update_server(
    app: AppHandle,
    server: MinecraftServer,
) -> Result<Vec<MinecraftServer>, String> {
    validate_server(&server)?;

    let path = servers_path(&app)?;
    let mut servers = read_servers(&path)?;

    let index = servers
        .iter()
        .position(|item| item.id == server.id)
        .ok_or_else(|| "Сервер не знайдено".to_string())?;

    servers[index] = server;

    write_servers(&path, &servers)?;

    Ok(servers)
}

#[tauri::command]
pub fn remove_server(
    app: AppHandle,
    server_id: String,
) -> Result<Vec<MinecraftServer>, String> {
    let path = servers_path(&app)?;
    let mut servers = read_servers(&path)?;

    if server_id == "chaossmp" {
        return Err("Основний сервер ChaosSMP не можна видалити".to_string());
    }

    let old_length = servers.len();

    servers.retain(|server| server.id != server_id);

    if servers.len() == old_length {
        return Err("Сервер не знайдено".to_string());
    }

    write_servers(&path, &servers)?;

    Ok(servers)
}

#[tauri::command]
pub fn reset_servers(app: AppHandle) -> Result<Vec<MinecraftServer>, String> {
    let path = servers_path(&app)?;
    let servers = default_servers();

    write_servers(&path, &servers)?;

    Ok(servers)
}
