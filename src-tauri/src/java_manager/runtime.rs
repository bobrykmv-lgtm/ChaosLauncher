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
