use directories::BaseDirs;
use serde::{Deserialize, Serialize};
use std::fs;
use std::path::PathBuf;

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ServerEntry {
    pub name: String,
    pub address: String,
}

fn resolve_game_dir(game_dir: &str) -> PathBuf {
    let trimmed = game_dir.trim();
    if !trimmed.is_empty() {
        return PathBuf::from(trimmed);
    }
    if let Some(base) = BaseDirs::new() {
        return base.data_local_dir().join("ChaosLauncher").join("minecraft");
    }
    PathBuf::from(".minecraft")
}

pub fn sync_chaossmp_server(address: &str, name: &str, game_dir: &str) -> Result<(), String> {
    let target_address = if address.trim().is_empty() {
        "chaossmpgood.mcsh.gg"
    } else {
        address.trim()
    };
    let target_name = if name.trim().is_empty() {
        "ChaosSMP"
    } else {
        name.trim()
    };

    let dir = resolve_game_dir(game_dir);
    fs::create_dir_all(&dir)
        .map_err(|e| format!("Не вдалося створити каталог гри: {}", e))?;

    let servers_json = dir.join("chaossmp_servers.json");
    let mut servers: Vec<ServerEntry> = if servers_json.exists() {
        let raw = fs::read_to_string(&servers_json).unwrap_or_default();
        serde_json::from_str(&raw).unwrap_or_default()
    } else {
        Vec::new()
    };

    servers.retain(|s| s.address != target_address);
    servers.insert(
        0,
        ServerEntry {
            name: target_name.to_string(),
            address: target_address.to_string(),
        },
    );

    let serialized = serde_json::to_string_pretty(&servers)
        .map_err(|e| format!("Помилка серіалізації списку серверів: {}", e))?;
    fs::write(&servers_json, serialized)
        .map_err(|e| format!("Не вдалося записати список серверів: {}", e))?;

    Ok(())
}
