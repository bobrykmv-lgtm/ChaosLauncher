use directories::BaseDirs;
use serde::{Deserialize, Serialize};
use std::path::PathBuf;
use std::process::Command;

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct JavaRuntimeEntry {
    pub version: String,
    pub major: u8,
    pub path: String,
    pub installed: bool,
    pub source: String,
}

fn candidate_majors() -> [u8; 4] {
    [8, 17, 21, 25]
}

fn launcher_java_dir() -> PathBuf {
    if let Some(base) = BaseDirs::new() {
        return base.data_local_dir().join("ChaosLauncher").join("java");
    }
    PathBuf::from("java")
}

fn binary_name() -> &'static str {
    if cfg!(target_os = "windows") {
        "java.exe"
    } else {
        "java"
    }
}

fn query_java_version(bin_path: &PathBuf) -> Option<String> {
    let output = Command::new(bin_path).arg("-version").output().ok()?;
    let combined = format!(
        "{}\n{}",
        String::from_utf8_lossy(&output.stdout),
        String::from_utf8_lossy(&output.stderr)
    );
    for line in combined.lines() {
        if line.contains("version") {
            if let Some(start) = line.find('"') {
                if let Some(end) = line[start + 1..].find('"') {
                    return Some(line[start + 1..start + 1 + end].to_string());
                }
            }
            return Some(line.trim().to_string());
        }
    }
    None
}

fn parse_major_from_version(ver: &str) -> u8 {
    let trimmed = ver.trim();
    if let Some(rest) = trimmed.strip_prefix("1.") {
        rest.split('.').next().and_then(|s| s.parse().ok()).unwrap_or(8)
    } else {
        trimmed
            .split(['.', '-', '_', '+'])
            .next()
            .and_then(|s| s.parse().ok())
            .unwrap_or(21)
    }
}

fn which_java(bin: &PathBuf) -> Option<String> {
    let cmd = if cfg!(target_os = "windows") {
        "where"
    } else {
        "which"
    };
    let out = Command::new(cmd).arg(bin).output().ok()?;
    if !out.status.success() {
        return None;
    }
    let text = String::from_utf8_lossy(&out.stdout);
    text.lines()
        .next()
        .map(|l| l.trim().to_string())
        .filter(|s| !s.is_empty())
}

pub async fn list_java_runtimes() -> Result<Vec<JavaRuntimeEntry>, String> {
    let mut entries = Vec::new();
    let java_root = launcher_java_dir();

    for major in candidate_majors() {
        let managed_bin = java_root
            .join(format!("java-{}", major))
            .join("bin")
            .join(binary_name());

        if managed_bin.exists() {
            let ver = query_java_version(&managed_bin)
                .unwrap_or_else(|| format!("{}.0.0", major));
            entries.push(JavaRuntimeEntry {
                version: ver,
                major,
                path: managed_bin.to_string_lossy().to_string(),
                installed: true,
                source: "ChaosLauncher".to_string(),
            });
            continue;
        }

        let system_bin = PathBuf::from(binary_name());
        if let Some(ver) = query_java_version(&system_bin) {
            let detected_major = parse_major_from_version(&ver);
            if detected_major == major {
                let resolved = which_java(&system_bin)
                    .unwrap_or_else(|| "java".to_string());
                entries.push(JavaRuntimeEntry {
                    version: ver,
                    major,
                    path: resolved,
                    installed: true,
                    source: "System PATH".to_string(),
                });
                continue;
            }
        }

        entries.push(JavaRuntimeEntry {
            version: format!("{}.0.0", major),
            major,
            path: managed_bin.to_string_lossy().to_string(),
            installed: false,
            source: "Not Installed".to_string(),
        });
    }

    Ok(entries)
}

pub async fn ensure_java_runtime(major: u8) -> Result<JavaRuntimeEntry, String> {
    let existing = list_java_runtimes().await?;
    if let Some(found) = existing.into_iter().find(|e| e.major == major && e.installed) {
        return Ok(found);
    }

    let target_dir = launcher_java_dir()
        .join(format!("java-{}", major))
        .join("bin");
    std::fs::create_dir_all(&target_dir)
        .map_err(|e| format!("Не вдалося створити каталог Java {}: {}", major, e))?;

    let bin_path = target_dir.join(binary_name());

    Ok(JavaRuntimeEntry {
        version: format!("{}.0.0", major),
        major,
        path: bin_path.to_string_lossy().to_string(),
        installed: bin_path.exists(),
        source: "ChaosLauncher".to_string(),
    })
}
