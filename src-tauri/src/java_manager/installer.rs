use super::detector::{inspect_java, JavaRuntime};

use flate2::read::GzDecoder;
use std::{
    fs,
    io::Cursor,
    path::{Path, PathBuf},
};

fn platform() -> Result<(&'static str, &'static str), String> {
    let os = match std::env::consts::OS {
        "windows" => "windows",
        "linux" => "linux",
        "macos" => "mac",
        _ => return Err("Операційна система не підтримується".to_string()),
    };

    let arch = match std::env::consts::ARCH {
        "x86_64" => "x64",
        "aarch64" => "aarch64",
        _ => return Err("Архітектура не підтримується".to_string()),
    };

    Ok((os, arch))
}

fn executable_path(directory: &Path) -> PathBuf {
    if cfg!(windows) {
        directory.join("bin").join("java.exe")
    } else {
        directory.join("bin").join("java")
    }
}

pub async fn install_java(
    runtime_directory: &Path,
    major: u32,
) -> Result<JavaRuntime, String> {
    if ![8, 17, 21, 25].contains(&major) {
        return Err("Непідтримувана версія Java".to_string());
    }

    let (os, arch) = platform()?;

    fs::create_dir_all(runtime_directory)
        .map_err(|e| e.to_string())?;

    let url = format!(
        "https://api.adoptium.net/v3/binary/latest/{major}/ga/{os}/{arch}/jdk/hotspot/normal/eclipse"
    );

    let response = reqwest::Client::new()
        .get(&url)
        .send()
        .await
        .map_err(|e| format!("Помилка завантаження Java: {e}"))?;

    if !response.status().is_success() {
        return Err(format!(
            "Adoptium повернув HTTP {}",
            response.status()
        ));
    }

    let bytes = response
        .bytes()
        .await
        .map_err(|e| e.to_string())?;

    let extraction = runtime_directory.join(format!("temurin-{major}.extract"));
    let staged = runtime_directory.join(format!("temurin-{major}.staged"));
    let target = runtime_directory.join(format!("temurin-{major}"));

    if extraction.exists() {
        fs::remove_dir_all(&extraction).map_err(|e| e.to_string())?;
    }

    if staged.exists() {
        fs::remove_dir_all(&staged).map_err(|e| e.to_string())?;
    }

    fs::create_dir_all(&extraction).map_err(|e| e.to_string())?;

    let result = if os == "windows" {
        extract_zip(&bytes, &extraction)
    } else {
        extract_tar_gz(&bytes, &extraction)
    };

    if let Err(error) = result {
        let _ = fs::remove_dir_all(&extraction);
        return Err(error);
    }

    let root = find_java_root(&extraction)?;

    fs::rename(&root, &staged)
        .map_err(|e| format!("Помилка підготовки Java: {e}"))?;

    let runtime = inspect_java(&executable_path(&staged), true)
        .ok_or_else(|| "Не вдалося перевірити встановлену Java".to_string())?;

    if runtime.major != major {
        return Err("Встановлена версія Java не відповідає запиту".to_string());
    }

    if target.exists() {
        fs::remove_dir_all(&target).map_err(|e| e.to_string())?;
    }

    fs::rename(&staged, &target)
        .map_err(|e| format!("Не вдалося завершити встановлення: {e}"))?;

    let _ = fs::remove_dir_all(&extraction);

    inspect_java(&executable_path(&target), true)
        .ok_or_else(|| "Java не запускається після встановлення".to_string())
}

fn extract_zip(
    bytes: &[u8],
    destination: &Path,
) -> Result<(), String> {
    let reader = Cursor::new(bytes);

    let mut archive = zip::ZipArchive::new(reader)
        .map_err(|e| e.to_string())?;

    for index in 0..archive.len() {
        let mut file = archive.by_index(index).map_err(|e| e.to_string())?;

        let Some(relative) = file.enclosed_name().map(|p| p.to_path_buf()) else {
            continue;
        };

        let output = destination.join(relative);

        if file.is_dir() {
            fs::create_dir_all(&output).map_err(|e| e.to_string())?;
        } else {
            if let Some(parent) = output.parent() {
                fs::create_dir_all(parent).map_err(|e| e.to_string())?;
            }

            let mut output_file = fs::File::create(&output)
                .map_err(|e| e.to_string())?;

            std::io::copy(&mut file, &mut output_file)
                .map_err(|e| e.to_string())?;
        }
    }

    Ok(())
}

fn extract_tar_gz(
    bytes: &[u8],
    destination: &Path,
) -> Result<(), String> {
    let decoder = GzDecoder::new(Cursor::new(bytes));
    let mut archive = tar::Archive::new(decoder);

    archive
        .unpack(destination)
        .map_err(|e| e.to_string())
}

fn find_java_root(directory: &Path) -> Result<PathBuf, String> {
    let mut candidates = vec![directory.to_path_buf()];

    for entry in fs::read_dir(directory).map_err(|e| e.to_string())? {
        let path = entry.map_err(|e| e.to_string())?.path();

        if path.is_dir() {
            candidates.push(path);
        }
    }

    candidates
        .into_iter()
        .find(|path| executable_path(path).exists())
        .ok_or_else(|| "Java не знайдена в архіві".to_string())
}
