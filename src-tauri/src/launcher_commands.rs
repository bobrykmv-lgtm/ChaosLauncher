#[tauri::command]
pub async fn detect_java_runtimes() -> Vec<String> {
    let mut found = Vec::new();

    if let Ok(java_home) = std::env::var("JAVA_HOME") {
        let bin = if cfg!(target_os = "windows") {
            PathBuf::from(&java_home).join("bin").join("java.exe")
        } else {
            PathBuf::from(&java_home).join("bin").join("java")
        };
        if bin.exists() {
            found.push(bin.to_string_lossy().to_string());
        }
    }

    #[cfg(target_os = "windows")]
    {
        let roots = [
            "C:\\Program Files\\Java",
            "C:\\Program Files\\Eclipse Adoptium",
            "C:\\Program Files\\Microsoft",
        ];
        for root in roots {
            if let Ok(entries) = fs::read_dir(root) {
                for entry in entries.flatten() {
                    let exe = entry.path().join("bin").join("java.exe");
                    if exe.exists() {
                        found.push(exe.to_string_lossy().to_string());
                    }
                }
            }
        }
    }

    found
}
