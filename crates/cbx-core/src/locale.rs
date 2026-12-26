use crate::error::{CbxError, Result};
use crate::models::{ReadingDirection, CBX_SPEC_VERSION};
use crate::source::validate_safe_rel_path;
use serde::{Deserialize, Serialize};
use std::collections::BTreeMap;
use std::fs::File;
use std::io::Read;
use std::path::{Path, PathBuf};
use zip::ZipArchive;

fn default_one() -> f64 {
    1.0
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Default)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct LocalizedMetadata {
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub title: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub subtitle: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub series: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub summary: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct DetailedLocalizedEntry {
    pub text: String,
    #[serde(default = "default_one")]
    pub font_size_scale: f64,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub alt_asset: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub note: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(untagged)]
pub enum LocalizedEntry {
    Simple(String),
    Detailed(DetailedLocalizedEntry),
}

impl LocalizedEntry {
    pub fn text(&self) -> &str {
        match self {
            LocalizedEntry::Simple(s) => s,
            LocalizedEntry::Detailed(d) => &d.text,
        }
    }

    pub fn alt_asset(&self) -> Option<&str> {
        match self {
            LocalizedEntry::Simple(_) => None,
            LocalizedEntry::Detailed(d) => d.alt_asset.as_deref(),
        }
    }

    pub fn font_size_scale(&self) -> f64 {
        match self {
            LocalizedEntry::Simple(_) => 1.0,
            LocalizedEntry::Detailed(d) => d.font_size_scale,
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct LocalePack {
    #[serde(rename = "$schema", skip_serializing_if = "Option::is_none")]
    pub schema: Option<String>,
    pub cbx_locale_version: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub comic_id: Option<String>,
    pub locale: String,
    pub label: String,
    #[serde(default)]
    pub direction: ReadingDirection,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub translator: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub metadata: Option<LocalizedMetadata>,
    #[serde(default, skip_serializing_if = "BTreeMap::is_empty")]
    pub font_overrides: BTreeMap<String, String>,
    pub strings: BTreeMap<String, LocalizedEntry>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct LocaleSummary {
    pub locale: String,
    pub label: String,
    pub external: bool,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub source_path: Option<String>,
}

/// Shared strict validator for embedded locales, external `.cbxl` packs, and CLI validation.
pub fn validate_locale_pack(pack: &LocalePack, expected_comic_id: Option<&str>) -> Result<()> {
    if pack.cbx_locale_version != CBX_SPEC_VERSION {
        return Err(CbxError::InvalidFormat(format!(
            "Unsupported cbxLocaleVersion '{}'; expected '{}'",
            pack.cbx_locale_version, CBX_SPEC_VERSION
        )));
    }
    let loc = pack.locale.trim();
    if loc.len() < 2
        || loc.len() > 35
        || !loc.chars().all(|c| c.is_ascii_alphanumeric() || c == '-')
    {
        return Err(CbxError::InvalidFormat(format!(
            "Invalid locale tag '{}': expected BCP-47 tag (e.g. es, en, pt-BR)",
            pack.locale
        )));
    }
    if pack.label.trim().is_empty() {
        return Err(CbxError::InvalidFormat(
            "Locale label cannot be empty".to_string(),
        ));
    }
    if let (Some(expected), Some(actual)) = (expected_comic_id, pack.comic_id.as_deref()) {
        if expected != actual {
            return Err(CbxError::InvalidFormat(format!(
                "Locale pack comicId '{}' does not match target comic '{}'",
                actual, expected
            )));
        }
    }
    for font_path in pack.font_overrides.values() {
        validate_safe_rel_path(font_path)?;
    }
    for (key, entry) in &pack.strings {
        let scale = entry.font_size_scale();
        if !scale.is_finite() || !(0.4..=2.5).contains(&scale) {
            return Err(CbxError::InvalidFormat(format!(
                "Invalid fontSizeScale {} for string '{}': expected a number between 0.4 and 2.5",
                scale, key
            )));
        }
        if let Some(alt) = entry.alt_asset() {
            validate_safe_rel_path(alt)?;
        }
    }
    Ok(())
}

pub fn load_external_cbxl(path: &Path) -> Result<LocalePack> {
    let pack: LocalePack = if path.extension().and_then(|e| e.to_str()) == Some("json") {
        let content = std::fs::read_to_string(path)?;
        serde_json::from_str(&content)?
    } else {
        let file = File::open(path)?;
        let mut archive = ZipArchive::new(file)?;
        let mut entry = archive.by_name("locale.json").map_err(|_| {
            CbxError::InvalidFormat(format!("Missing locale.json in {}", path.display()))
        })?;
        let mut buf = String::new();
        entry.read_to_string(&mut buf)?;
        serde_json::from_str(&buf)?
    };
    validate_locale_pack(&pack, None)?;
    Ok(pack)
}

pub fn read_cbxl_asset(cbxl_path: &Path, rel_path: &str) -> Result<Vec<u8>> {
    validate_safe_rel_path(rel_path)?;
    let file = File::open(cbxl_path)?;
    let mut archive = ZipArchive::new(file)?;
    let mut entry = archive
        .by_name(rel_path)
        .map_err(|_| CbxError::AssetNotFound(rel_path.to_string()))?;
    let mut data = Vec::with_capacity(entry.size() as usize);
    entry.read_to_end(&mut data)?;
    Ok(data)
}

/// Auto-discover `<stem>.*.cbxl` sidecar translation packs next to a `.cbx` file.
/// Properly treats an empty parent (`neon-rain.cbx` in current directory) as `.`.
pub fn discover_sidecar_cbxl(comic_path: &Path) -> Vec<(PathBuf, LocalePack)> {
    let mut found = Vec::new();
    let parent = match comic_path.parent() {
        Some(p) if !p.as_os_str().is_empty() => p,
        _ => Path::new("."),
    };
    let Some(stem) = comic_path.file_stem().and_then(|s| s.to_str()) else {
        return found;
    };
    let prefix = format!("{stem}.");
    let Ok(entries) = std::fs::read_dir(parent) else {
        return found;
    };
    for entry in entries.flatten() {
        let p = entry.path();
        if p.extension().and_then(|e| e.to_str()) != Some("cbxl") {
            continue;
        }
        let Some(fname) = p.file_name().and_then(|n| n.to_str()) else {
            continue;
        };
        if !fname.starts_with(&prefix) {
            continue;
        }
        if let Ok(pack) = load_external_cbxl(&p) {
            found.push((p, pack));
        }
    }
    found.sort_by(|a, b| a.1.locale.cmp(&b.1.locale));
    found
}
