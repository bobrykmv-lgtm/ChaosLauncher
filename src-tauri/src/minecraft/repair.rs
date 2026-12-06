use serde::Serialize;
use std::fs;
use std::path::Path;

use crate::minecraft::server_list::ensure_chaossmp_in_servers_dat;
use crate::minecraft::version_loader::prepare_client_version;

#[derive(Debug, Serialize, Clone)]
pub struct RepairReport {
    pub version_id: String,
    pub repaired_client_jar: bool,
    pub server_list_updated: bool,
    pub created_directories: Vec<String>,
    pub client_jar_path: String,
    pub recommended_java: u8,
}

pub async fn repair_minecraft_installation(
    game_dir: &Path,
    version_id: &str,
    auto_add_chaossmp: bool,
) -> Result<RepairReport, String> {
    let required_subdirs = ["versions", "mods", "resourcepacks", "shaderpacks", "saves", "logs"];
    let mut created_directories = Vec::new();

    fs::create_dir_all(game_dir)
        .map_err(|e| format!("Не вдалося створити кореневу папку гри {}: {e}", game_dir.display()))?;

    for sub in required_subdirs {
        let dir_path = game_dir.join(sub);
        if !dir_path.exists() {
            fs::create_dir_all(&dir_path)
                .map_err(|e| format!("Не вдалося створити папку {}: {e}", dir_path.display()))?;
            created_directories.push(sub.to_string());
        }
    }

    let prepared = prepare_client_version(game_dir, version_id).await?;

    let server_list_updated = if auto_add_chaossmp {
        ensure_chaossmp_in_servers_dat(game_dir, "ChaosSMP", "chaossmpgood.mcsh.gg")?
    } else {
        false
    };

    Ok(RepairReport {
        version_id: prepared.id,
        repaired_client_jar: prepared.downloaded_now,
        server_list_updated,
        created_directories,
        client_jar_path: prepared.client_jar_path,
        recommended_java: prepared.recommended_java,
    })
}
