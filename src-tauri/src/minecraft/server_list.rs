use directories::BaseDirs;
use serde::{Deserialize, Serialize};
use std::fs;
use std::path::{Path, PathBuf};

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

pub fn ensure_chaossmp_in_servers_dat(
    game_dir: &Path,
    server_name: &str,
    server_address: &str,
) -> Result<(), String> {
    let target_address = if server_address.trim().is_empty() {
        "chaossmpgood.mcsh.gg"
    } else {
        server_address.trim()
    };
    let target_name = if server_name.trim().is_empty() {
        "ChaosSMP"
    } else {
        server_name.trim()
    };

    fs::create_dir_all(game_dir)
        .map_err(|e| format!("Не вдалося створити каталог гри: {}", e))?;

    // Мінімальний валідний NBT-файл servers.dat (TAG_Compound "" із пустим списком TAG_List "servers")
    let servers_dat = game_dir.join("servers.dat");
    if !servers_dat.exists() {
        let empty_nbt_servers_dat: [u8; 16] = [
            0x0A, 0x00, 0x00, // TAG_Compound ""
            0x09, 0x00, 0x07, b's', b'e', b'r', b'v', b'e', b'r', b's', // TAG_List "servers"
            0x0A, // елементи типу TAG_Compound
            0x00, 0x00, 0x00, 0x00, // довжина списку = 0
            0x00, // TAG_End головного compound
        ];
        fs::write(&servers_dat, empty_nbt_servers_dat)
            .map_err(|e| format!("Не вдалося створити servers.dat: {}", e))?;
    }

    let servers_json = game_dir.join("chaossmp_servers.json");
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

pub fn sync_chaossmp_server(address: &str, name: &str, game_dir: &str) -> Result<(), String> {
    let dir = resolve_game_dir(game_dir);
    ensure_chaossmp_in_servers_dat(&dir, name, address)
}
