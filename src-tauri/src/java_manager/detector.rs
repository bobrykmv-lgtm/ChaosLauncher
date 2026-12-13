use serde::Serialize;
use std::{
    path::{Path, PathBuf},
    process::Command,
};

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct JavaRuntime {
    pub path: String,
    pub version: String,
    pub major: u32,
    pub vendor: String,
    pub managed: bool,
}

fn java_executable(directory: &Path) -> PathBuf {
    if cfg!(windows) {
        directory.join("bin").join("java.exe")
    } else {
        directory.join("bin").join("java")
    }
}

fn parse_major(version: &str) -> Option<u32> {
    let value = version
        .split_whitespace()
        .find(|part| {
            part.chars()
                .next()
                .is_some_and(|c| c.is_ascii_digit())
        })?
        .trim_matches('"');

    let first = value.split('.').next()?.parse::<u32>().ok()?;

    if first == 1 {
        value.split('.').nth(1)?.parse().ok()
    } else {
        Some(first)
    }
}

pub fn inspect_java(
    executable: &Path,
    managed: bool,
) -> Option<JavaRuntime> {
    if !executable.exists() {
        return None;
    }

    let output = Command::new(executable)
        .arg("-version")
        .output()
        .ok()?;

    let text = String::from_utf8_lossy(&output.stderr).to_string()
        + &String::from_utf8_lossy(&output.stdout);

    let first_line = text.lines().next()?.to_string();
    let major = parse_major(&first_line)?;

    let lower = text.to_lowercase();

    let vendor = if lower.contains("temurin") {
        "Eclipse Temurin"
    } else if lower.contains("openjdk") {
        "OpenJDK"
    } else if lower.contains("oracle") {
        "Oracle JDK"
    } else {
        "Unknown"
    };

    Some(JavaRuntime {
        path: executable.to_string_lossy().to_string(),
        version: first_line,
        major,
        vendor: vendor.to_string(),
        managed,
    })
}

fn find_in_path(executable: &str) -> Vec<PathBuf> {
    let mut results = Vec::new();

    if let Some(path_variable) = std::env::var_os("PATH") {
        for directory in std::env::split_paths(&path_variable) {
            let candidate = directory.join(executable);

            if candidate.exists() {
                results.push(candidate);
            }
        }
    }

    results
}

pub fn detect_system_java() -> Vec<JavaRuntime> {
    let executable = if cfg!(windows) {
        "java.exe"
    } else {
        "java"
    };

    find_in_path(executable)
        .into_iter()
        .filter_map(|path| inspect_java(&path, false))
        .collect()
}

pub fn detect_managed_java(
    runtime_directory: &Path,
) -> Vec<JavaRuntime> {
    let mut results = Vec::new();

    for major in [8, 17, 21, 25] {
        let directory = runtime_directory.join(format!("temurin-{major}"));
        let executable = java_executable(&directory);

        if let Some(runtime) = inspect_java(&executable, true) {
            results.push(runtime);
        }
    }

    results
}

pub fn detect_all_java(
    runtime_directory: &Path,
) -> Vec<JavaRuntime> {
    let mut results = detect_system_java();

    results.extend(detect_managed_java(runtime_directory));

    results.sort_by_key(|runtime| runtime.major);

    results.dedup_by(|a, b| {
        a.path.eq_ignore_ascii_case(&b.path)
    });

    results
}
