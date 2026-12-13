use serde::Serialize;

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct JavaCompatibility {
    pub minecraft_version: String,
    pub recommended_major: u32,
    pub minimum_major: u32,
    pub explanation: String,
}

pub fn get_java_compatibility(
    minecraft_version: &str,
) -> Result<JavaCompatibility, String> {
    let version = minecraft_version.trim();

    let parts: Vec<u32> = version
        .split('.')
        .map(|part| {
            part.parse::<u32>()
                .map_err(|_| "Неправильна версія Minecraft".to_string())
        })
        .collect::<Result<Vec<_>, _>>()?;

    if parts.len() < 2 || parts[0] != 1 {
        return Err("Непідтримуваний формат версії Minecraft".to_string());
    }

    let minor = parts[1];

    let (recommended, minimum, explanation) = match minor {
        0..=16 => (
            8,
            8,
            "Рекомендована Java 8.",
        ),
        17 => (
            17,
            16,
            "Для Minecraft 1.17 потрібна Java 16 або новіша.",
        ),
        18..=20 => (
            17,
            17,
            "Рекомендована Java 17.",
        ),
        21 => (
            21,
            21,
            "Рекомендована Java 21.",
        ),
        _ => {
            return Err(
                "Потрібно перевірити сумісність за метаданими Minecraft."
                    .to_string(),
            );
        }
    };

    Ok(JavaCompatibility {
        minecraft_version: version.to_string(),
        recommended_major: recommended,
        minimum_major: minimum,
        explanation: explanation.to_string(),
    })
}
