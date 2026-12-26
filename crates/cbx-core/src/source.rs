use crate::error::{CbxError, Result};
use crate::locale::{
    discover_sidecar_cbxl, load_external_cbxl, read_cbxl_asset, validate_locale_pack, LocalePack,
    LocaleSummary,
};
use crate::models::{
    ComicManifest, Metadata, Page, PageTemplate, Panel, ReadingConfig, ReadingDirection, ViewMode,
    CBX_SPEC_VERSION,
};
use crate::timeline::ResolvedTimeline;
use std::collections::{BTreeMap, HashMap};
use std::fs::File;
use std::io::{Read, Seek, SeekFrom};
use std::path::{Path, PathBuf};
use std::sync::RwLock;
use zip::{CompressionMethod, ZipArchive};

#[derive(Debug, Clone)]
pub struct AssetSlice {
    pub data: Vec<u8>,
    pub total_len: u64,
    pub mime_type: String,
    pub is_partial: bool,
    pub range_start: u64,
    pub range_end: u64,
}

pub fn validate_safe_rel_path(path: &str) -> Result<()> {
    if path.is_empty()
        || path.starts_with('/')
        || path.contains('\\')
        || path.contains(':')
        || path.chars().any(|c| c.is_control())
    {
        return Err(CbxError::UnsafePath(path.to_string()));
    }
    for seg in path.split('/') {
        if seg.is_empty() || seg == "." || seg == ".." || seg.starts_with('.') {
            return Err(CbxError::UnsafePath(path.to_string()));
        }
    }
    Ok(())
}

pub fn guess_mime_type(rel_path: &str) -> String {
    let ext = Path::new(rel_path)
        .extension()
        .and_then(|e| e.to_str())
        .unwrap_or("")
        .to_ascii_lowercase();
    match ext.as_str() {
        "webp" => "image/webp",
        "avif" => "image/avif",
        "png" => "image/png",
        "jpg" | "jpeg" => "image/jpeg",
        "gif" => "image/gif",
        "svg" => "image/svg+xml",
        "webm" => "video/webm",
        "mp4" => "video/mp4",
        "ogg" | "oga" => "audio/ogg",
        "opus" => "audio/opus",
        "mp3" => "audio/mpeg",
        "wav" => "audio/wav",
        "woff2" => "font/woff2",
        "woff" => "font/woff",
        "ttf" => "font/ttf",
        "otf" => "font/otf",
        "html" | "htm" => "text/html; charset=utf-8",
        "js" | "mjs" => "application/javascript; charset=utf-8",
        "css" => "text/css; charset=utf-8",
        "json" => "application/json; charset=utf-8",
        "yaml" | "yml" => "application/yaml; charset=utf-8",
        _ => "application/octet-stream",
    }
    .to_string()
}

#[derive(Debug, Clone)]
pub struct LocaleFileStatus {
    pub rel_path: String,
    pub file_stem: String,
    pub parsed: std::result::Result<LocalePack, String>,
}

pub trait ComicSource: Send + Sync {
    fn source_path(&self) -> &Path;
    fn is_live_dir(&self) -> bool;
    fn is_legacy_cbz(&self) -> bool;
    fn manifest(&self) -> &ComicManifest;
    fn timeline(&self) -> &ResolvedTimeline;
    fn available_locales(&self) -> Vec<LocaleSummary>;
    fn inspect_locale_files(&self) -> Vec<LocaleFileStatus>;
    fn load_locale(&self, locale: &str) -> Result<LocalePack>;
    fn register_external_locale(&self, cbxl_path: &Path) -> Result<LocaleSummary>;
    fn has_asset(&self, rel_path: &str) -> bool;
    fn asset_len(&self, rel_path: &str) -> Result<u64>;
    fn read_asset(&self, rel_path: &str) -> Result<Vec<u8>>;
    fn read_asset_range(
        &self,
        rel_path: &str,
        start: u64,
        end_inclusive: Option<u64>,
    ) -> Result<AssetSlice>;
}

#[derive(Debug, Clone)]
struct ZipEntryMeta {
    data_start: u64,
    uncompressed_size: u64,
    compression: CompressionMethod,
}

#[derive(Debug, Clone)]
struct ExternalLocaleEntry {
    path: PathBuf,
    pack: LocalePack,
}

pub struct CbxZipSource {
    path: PathBuf,
    manifest: ComicManifest,
    timeline: ResolvedTimeline,
    entries: HashMap<String, ZipEntryMeta>,
    embedded_locales: BTreeMap<String, LocalePack>,
    locale_file_statuses: Vec<LocaleFileStatus>,
    external_locales: RwLock<BTreeMap<String, ExternalLocaleEntry>>,
}

impl CbxZipSource {
    pub fn open(path: &Path) -> Result<Self> {
        Self::open_internal(path, true)
    }

    pub fn open_without_sidecars(path: &Path) -> Result<Self> {
        Self::open_internal(path, false)
    }

    fn open_internal(path: &Path, load_sidecars: bool) -> Result<Self> {
        let file = File::open(path)?;
        let mut archive = ZipArchive::new(file)?;
        let mut entries = HashMap::with_capacity(archive.len());

        for i in 0..archive.len() {
            let f = archive.by_index(i)?;
            if f.is_dir() {
                continue;
            }
            entries.insert(
                f.name().to_string(),
                ZipEntryMeta {
                    data_start: f.data_start(),
                    uncompressed_size: f.size(),
                    compression: f.compression(),
                },
            );
        }

        let manifest_text = {
            let mut mf = archive
                .by_name("comic.json")
                .map_err(|_| CbxError::MissingManifest(path.display().to_string()))?;
            let mut s = String::new();
            mf.read_to_string(&mut s)?;
            s
        };
        let manifest: ComicManifest = serde_json::from_str(&manifest_text)?;
        let timeline = ResolvedTimeline::from_manifest(&manifest)?;

        let mut embedded_locales = BTreeMap::new();
        let mut locale_file_statuses = Vec::new();
        let mut locale_names: Vec<String> = entries
            .keys()
            .filter(|k| k.starts_with("locales/") && k.ends_with(".json"))
            .cloned()
            .collect();
        locale_names.sort();

        for loc_path in locale_names {
            let file_stem = Path::new(&loc_path)
                .file_stem()
                .and_then(|s| s.to_str())
                .unwrap_or("")
                .to_string();
            let parsed = match archive.by_name(&loc_path) {
                Ok(mut entry) => {
                    let mut s = String::new();
                    match entry.read_to_string(&mut s) {
                        Ok(_) => match serde_json::from_str::<LocalePack>(&s) {
                            Ok(pack) => Ok(pack),
                            Err(e) => Err(format!("JSON parse error: {e}")),
                        },
                        Err(e) => Err(format!("Read error: {e}")),
                    }
                }
                Err(e) => Err(format!("Archive error: {e}")),
            };
            if let Ok(pack) = &parsed {
                if pack.locale == file_stem
                    && validate_locale_pack(pack, Some(&manifest.id)).is_ok()
                {
                    embedded_locales.insert(pack.locale.clone(), pack.clone());
                }
            }
            locale_file_statuses.push(LocaleFileStatus {
                rel_path: loc_path,
                file_stem,
                parsed,
            });
        }

        let mut ext_map = BTreeMap::new();
        if load_sidecars {
            for (ext_path, pack) in discover_sidecar_cbxl(path) {
                if validate_locale_pack(&pack, Some(&manifest.id)).is_ok() {
                    ext_map.insert(
                        pack.locale.clone(),
                        ExternalLocaleEntry {
                            path: ext_path,
                            pack,
                        },
                    );
                }
            }
        }

        Ok(Self {
            path: path.to_path_buf(),
            manifest,
            timeline,
            entries,
            embedded_locales,
            locale_file_statuses,
            external_locales: RwLock::new(ext_map),
        })
    }

    fn read_entry_full(&self, rel_path: &str) -> Result<Vec<u8>> {
        if let Some(meta) = self.entries.get(rel_path) {
            if meta.compression == CompressionMethod::Stored {
                let mut file = File::open(&self.path)?;
                file.seek(SeekFrom::Start(meta.data_start))?;
                let mut buf = vec![0u8; meta.uncompressed_size as usize];
                file.read_exact(&mut buf)?;
                return Ok(buf);
            }
            let file = File::open(&self.path)?;
            let mut archive = ZipArchive::new(file)?;
            let mut entry = archive
                .by_name(rel_path)
                .map_err(|_| CbxError::AssetNotFound(rel_path.to_string()))?;
            let mut buf = Vec::with_capacity(entry.size() as usize);
            entry.read_to_end(&mut buf)?;
            return Ok(buf);
        }

        // Check external .cbxl packs if asset is a font/altAsset override
        if let Ok(ext) = self.external_locales.read() {
            for entry in ext.values() {
                if let Ok(bytes) = read_cbxl_asset(&entry.path, rel_path) {
                    return Ok(bytes);
                }
            }
        }

        Err(CbxError::AssetNotFound(rel_path.to_string()))
    }
}

impl ComicSource for CbxZipSource {
    fn source_path(&self) -> &Path {
        &self.path
    }

    fn is_live_dir(&self) -> bool {
        false
    }

    fn is_legacy_cbz(&self) -> bool {
        false
    }

    fn manifest(&self) -> &ComicManifest {
        &self.manifest
    }

    fn timeline(&self) -> &ResolvedTimeline {
        &self.timeline
    }

    fn available_locales(&self) -> Vec<LocaleSummary> {
        let mut out: BTreeMap<String, LocaleSummary> = BTreeMap::new();
        for pack in self.embedded_locales.values() {
            out.insert(
                pack.locale.clone(),
                LocaleSummary {
                    locale: pack.locale.clone(),
                    label: pack.label.clone(),
                    external: false,
                    source_path: None,
                },
            );
        }
        if let Ok(ext) = self.external_locales.read() {
            for entry in ext.values() {
                out.insert(
                    entry.pack.locale.clone(),
                    LocaleSummary {
                        locale: entry.pack.locale.clone(),
                        label: entry.pack.label.clone(),
                        external: true,
                        source_path: Some(entry.path.display().to_string()),
                    },
                );
            }
        }
        out.into_values().collect()
    }

    fn inspect_locale_files(&self) -> Vec<LocaleFileStatus> {
        self.locale_file_statuses.clone()
    }

    fn load_locale(&self, locale: &str) -> Result<LocalePack> {
        if let Ok(ext) = self.external_locales.read() {
            if let Some(entry) = ext.get(locale) {
                return Ok(entry.pack.clone());
            }
        }
        self.embedded_locales
            .get(locale)
            .cloned()
            .ok_or_else(|| CbxError::LocaleNotFound(locale.to_string()))
    }

    fn register_external_locale(&self, cbxl_path: &Path) -> Result<LocaleSummary> {
        let pack = load_external_cbxl(cbxl_path)?;
        validate_locale_pack(&pack, Some(&self.manifest.id))?;
        let summary = LocaleSummary {
            locale: pack.locale.clone(),
            label: pack.label.clone(),
            external: true,
            source_path: Some(cbxl_path.display().to_string()),
        };
        if let Ok(mut ext) = self.external_locales.write() {
            ext.insert(
                pack.locale.clone(),
                ExternalLocaleEntry {
                    path: cbxl_path.to_path_buf(),
                    pack,
                },
            );
        }
        Ok(summary)
    }

    fn has_asset(&self, rel_path: &str) -> bool {
        if validate_safe_rel_path(rel_path).is_err() {
            return false;
        }
        self.entries.contains_key(rel_path)
    }

    fn asset_len(&self, rel_path: &str) -> Result<u64> {
        validate_safe_rel_path(rel_path)?;
        if let Some(meta) = self.entries.get(rel_path) {
            return Ok(meta.uncompressed_size);
        }
        let data = self.read_entry_full(rel_path)?;
        Ok(data.len() as u64)
    }

    fn read_asset(&self, rel_path: &str) -> Result<Vec<u8>> {
        validate_safe_rel_path(rel_path)?;
        self.read_entry_full(rel_path)
    }

    fn read_asset_range(
        &self,
        rel_path: &str,
        start: u64,
        end_inclusive: Option<u64>,
    ) -> Result<AssetSlice> {
        validate_safe_rel_path(rel_path)?;
        let mime_type = guess_mime_type(rel_path);

        if let Some(meta) = self.entries.get(rel_path) {
            let total_len = meta.uncompressed_size;
            if total_len == 0 {
                return Ok(AssetSlice {
                    data: Vec::new(),
                    total_len: 0,
                    mime_type,
                    is_partial: false,
                    range_start: 0,
                    range_end: 0,
                });
            }
            if start >= total_len {
                return Err(CbxError::InvalidRange(start, total_len));
            }
            let end = end_inclusive
                .map(|e| e.min(total_len - 1))
                .unwrap_or(total_len - 1);
            if end < start {
                return Err(CbxError::InvalidRange(start, total_len));
            }
            let len = (end - start + 1) as usize;
            let is_partial = start > 0 || end < total_len - 1;

            if meta.compression == CompressionMethod::Stored {
                // O(1) direct byte-range seek without decompressing!
                let mut file = File::open(&self.path)?;
                file.seek(SeekFrom::Start(meta.data_start + start))?;
                let mut data = vec![0u8; len];
                file.read_exact(&mut data)?;
                return Ok(AssetSlice {
                    data,
                    total_len,
                    mime_type,
                    is_partial,
                    range_start: start,
                    range_end: end,
                });
            }
        }

        let full = self.read_entry_full(rel_path)?;
        let total_len = full.len() as u64;
        if total_len == 0 {
            return Ok(AssetSlice {
                data: Vec::new(),
                total_len: 0,
                mime_type,
                is_partial: false,
                range_start: 0,
                range_end: 0,
            });
        }
        if start >= total_len {
            return Err(CbxError::InvalidRange(start, total_len));
        }
        let end = end_inclusive
            .map(|e| e.min(total_len - 1))
            .unwrap_or(total_len - 1);
        if end < start {
            return Err(CbxError::InvalidRange(start, total_len));
        }
        let data = full[start as usize..=end as usize].to_vec();
        Ok(AssetSlice {
            data,
            total_len,
            mime_type,
            is_partial: start > 0 || end < total_len - 1,
            range_start: start,
            range_end: end,
        })
    }
}

pub struct LiveDirSource {
    dir: PathBuf,
    manifest: ComicManifest,
    timeline: ResolvedTimeline,
    external_locales: RwLock<BTreeMap<String, ExternalLocaleEntry>>,
}

impl LiveDirSource {
    pub fn open(dir: &Path) -> Result<Self> {
        let json_path = dir.join("comic.json");
        let yaml_path = dir.join("comic.yaml");
        let yml_path = dir.join("comic.yml");

        let manifest: ComicManifest = if json_path.is_file() {
            let s = std::fs::read_to_string(&json_path)?;
            serde_json::from_str(&s)?
        } else if yaml_path.is_file() {
            let s = std::fs::read_to_string(&yaml_path)?;
            serde_yaml::from_str(&s)?
        } else if yml_path.is_file() {
            let s = std::fs::read_to_string(&yml_path)?;
            serde_yaml::from_str(&s)?
        } else {
            return Err(CbxError::MissingManifest(dir.display().to_string()));
        };

        let timeline = ResolvedTimeline::from_manifest(&manifest)?;
        Ok(Self {
            dir: dir.to_path_buf(),
            manifest,
            timeline,
            external_locales: RwLock::new(BTreeMap::new()),
        })
    }

    fn resolve_file_path(&self, rel_path: &str) -> Result<PathBuf> {
        validate_safe_rel_path(rel_path)?;
        Ok(self.dir.join(rel_path))
    }
}

impl ComicSource for LiveDirSource {
    fn source_path(&self) -> &Path {
        &self.dir
    }

    fn is_live_dir(&self) -> bool {
        true
    }

    fn is_legacy_cbz(&self) -> bool {
        false
    }

    fn manifest(&self) -> &ComicManifest {
        &self.manifest
    }

    fn timeline(&self) -> &ResolvedTimeline {
        &self.timeline
    }

    fn inspect_locale_files(&self) -> Vec<LocaleFileStatus> {
        let mut statuses = Vec::new();
        let locales_dir = self.dir.join("locales");
        let Ok(rd) = std::fs::read_dir(&locales_dir) else {
            return statuses;
        };
        let mut paths: Vec<PathBuf> = rd
            .flatten()
            .map(|e| e.path())
            .filter(|p| p.is_file() && p.extension().and_then(|e| e.to_str()) == Some("json"))
            .collect();
        paths.sort();

        for p in paths {
            let file_stem = p
                .file_stem()
                .and_then(|s| s.to_str())
                .unwrap_or("")
                .to_string();
            let rel_path = format!("locales/{file_stem}.json");
            let parsed = match std::fs::read_to_string(&p) {
                Ok(txt) => match serde_json::from_str::<LocalePack>(&txt) {
                    Ok(pack) => Ok(pack),
                    Err(e) => Err(format!("JSON parse error: {e}")),
                },
                Err(e) => Err(format!("Read error: {e}")),
            };
            statuses.push(LocaleFileStatus {
                rel_path,
                file_stem,
                parsed,
            });
        }
        statuses
    }

    fn available_locales(&self) -> Vec<LocaleSummary> {
        let mut out: BTreeMap<String, LocaleSummary> = BTreeMap::new();
        for st in self.inspect_locale_files() {
            if let Ok(pack) = st.parsed {
                if pack.locale == st.file_stem
                    && validate_locale_pack(&pack, Some(&self.manifest.id)).is_ok()
                {
                    out.insert(
                        pack.locale.clone(),
                        LocaleSummary {
                            locale: pack.locale,
                            label: pack.label,
                            external: false,
                            source_path: None,
                        },
                    );
                }
            }
        }
        if let Ok(ext) = self.external_locales.read() {
            for entry in ext.values() {
                out.insert(
                    entry.pack.locale.clone(),
                    LocaleSummary {
                        locale: entry.pack.locale.clone(),
                        label: entry.pack.label.clone(),
                        external: true,
                        source_path: Some(entry.path.display().to_string()),
                    },
                );
            }
        }
        out.into_values().collect()
    }

    fn load_locale(&self, locale: &str) -> Result<LocalePack> {
        if let Ok(ext) = self.external_locales.read() {
            if let Some(entry) = ext.get(locale) {
                return Ok(entry.pack.clone());
            }
        }
        let rel = format!("locales/{locale}.json");
        let path = self.resolve_file_path(&rel)?;
        if !path.is_file() {
            return Err(CbxError::LocaleNotFound(locale.to_string()));
        }
        let content = std::fs::read_to_string(path)?;
        let pack: LocalePack = serde_json::from_str(&content)?;
        if pack.locale != locale {
            return Err(CbxError::InvalidFormat(format!(
                "Locale file '{}' declares locale '{}' instead of '{}'",
                rel, pack.locale, locale
            )));
        }
        validate_locale_pack(&pack, Some(&self.manifest.id))?;
        Ok(pack)
    }

    fn register_external_locale(&self, cbxl_path: &Path) -> Result<LocaleSummary> {
        let pack = load_external_cbxl(cbxl_path)?;
        validate_locale_pack(&pack, Some(&self.manifest.id))?;
        let summary = LocaleSummary {
            locale: pack.locale.clone(),
            label: pack.label.clone(),
            external: true,
            source_path: Some(cbxl_path.display().to_string()),
        };
        if let Ok(mut ext) = self.external_locales.write() {
            ext.insert(
                pack.locale.clone(),
                ExternalLocaleEntry {
                    path: cbxl_path.to_path_buf(),
                    pack,
                },
            );
        }
        Ok(summary)
    }

    fn has_asset(&self, rel_path: &str) -> bool {
        self.resolve_file_path(rel_path)
            .map(|p| p.is_file())
            .unwrap_or(false)
    }

    fn asset_len(&self, rel_path: &str) -> Result<u64> {
        let p = self.resolve_file_path(rel_path)?;
        if p.is_file() {
            return Ok(std::fs::metadata(p)?.len());
        }
        if let Ok(ext) = self.external_locales.read() {
            for entry in ext.values() {
                if let Ok(bytes) = read_cbxl_asset(&entry.path, rel_path) {
                    return Ok(bytes.len() as u64);
                }
            }
        }
        Err(CbxError::AssetNotFound(rel_path.to_string()))
    }

    fn read_asset(&self, rel_path: &str) -> Result<Vec<u8>> {
        let p = self.resolve_file_path(rel_path)?;
        if p.is_file() {
            return Ok(std::fs::read(p)?);
        }
        if let Ok(ext) = self.external_locales.read() {
            for entry in ext.values() {
                if let Ok(bytes) = read_cbxl_asset(&entry.path, rel_path) {
                    return Ok(bytes);
                }
            }
        }
        Err(CbxError::AssetNotFound(rel_path.to_string()))
    }

    fn read_asset_range(
        &self,
        rel_path: &str,
        start: u64,
        end_inclusive: Option<u64>,
    ) -> Result<AssetSlice> {
        let p = self.resolve_file_path(rel_path)?;
        let mime_type = guess_mime_type(rel_path);
        if !p.is_file() {
            let full = self.read_asset(rel_path)?;
            let total_len = full.len() as u64;
            let end = end_inclusive
                .map(|e| e.min(total_len.saturating_sub(1)))
                .unwrap_or_else(|| total_len.saturating_sub(1));
            if total_len > 0 && (start >= total_len || end < start) {
                return Err(CbxError::InvalidRange(start, total_len));
            }
            let data = if total_len == 0 {
                Vec::new()
            } else {
                full[start as usize..=end as usize].to_vec()
            };
            return Ok(AssetSlice {
                data,
                total_len,
                mime_type,
                is_partial: total_len > 0 && (start > 0 || end < total_len - 1),
                range_start: start,
                range_end: end,
            });
        }

        let mut file = File::open(&p)?;
        let total_len = file.metadata()?.len();
        if total_len == 0 {
            return Ok(AssetSlice {
                data: Vec::new(),
                total_len: 0,
                mime_type,
                is_partial: false,
                range_start: 0,
                range_end: 0,
            });
        }
        if start >= total_len {
            return Err(CbxError::InvalidRange(start, total_len));
        }
        let end = end_inclusive
            .map(|e| e.min(total_len - 1))
            .unwrap_or(total_len - 1);
        if end < start {
            return Err(CbxError::InvalidRange(start, total_len));
        }
        let len = (end - start + 1) as usize;
        file.seek(SeekFrom::Start(start))?;
        let mut data = vec![0u8; len];
        file.read_exact(&mut data)?;
        Ok(AssetSlice {
            data,
            total_len,
            mime_type,
            is_partial: start > 0 || end < total_len - 1,
            range_start: start,
            range_end: end,
        })
    }
}

pub struct LegacyCbzSource {
    path: PathBuf,
    manifest: ComicManifest,
    timeline: ResolvedTimeline,
    image_map: HashMap<String, String>,
}

fn is_cbz_image(name: &str) -> bool {
    if name.starts_with("__MACOSX/") || name.contains("/.") {
        return false;
    }
    let ext = Path::new(name)
        .extension()
        .and_then(|e| e.to_str())
        .unwrap_or("")
        .to_ascii_lowercase();
    matches!(
        ext.as_str(),
        "jpg" | "jpeg" | "png" | "webp" | "avif" | "gif"
    )
}

fn compute_cbz_content_fingerprint(
    archive: &mut ZipArchive<File>,
    ordered_images: &[String],
) -> String {
    // Two-lane 128-bit FNV-1a over ordered page count, sizes and content bytes:
    // distinguishes distinct files with the same filename and stays stable on rename.
    let mut h1: u64 = 0xcbf29ce484222325;
    let mut h2: u64 = 0x84222325cbf29ce4;
    let mix = |h: &mut u64, bytes: &[u8]| {
        for &b in bytes {
            *h ^= b as u64;
            *h = h.wrapping_mul(0x100000001b3);
        }
    };
    mix(&mut h1, &(ordered_images.len() as u64).to_le_bytes());
    mix(&mut h2, &(ordered_images.len() as u64).to_be_bytes());
    let mut buf = Vec::new();
    for (idx, name) in ordered_images.iter().enumerate() {
        mix(&mut h1, &(idx as u64).to_le_bytes());
        if let Ok(mut entry) = archive.by_name(name) {
            let sz = entry.size();
            mix(&mut h1, &sz.to_le_bytes());
            mix(&mut h2, &sz.to_be_bytes());
            buf.clear();
            let _ = entry.read_to_end(&mut buf);
            mix(&mut h1, &buf);
            mix(&mut h2, &buf);
        }
    }
    format!("cbz.content.{h1:016x}{h2:016x}")
}

impl LegacyCbzSource {
    pub fn open(path: &Path) -> Result<Self> {
        let file = File::open(path)?;
        let mut archive = ZipArchive::new(file)?;
        let mut images: Vec<String> = Vec::new();
        for i in 0..archive.len() {
            let f = archive.by_index(i)?;
            if !f.is_dir() && is_cbz_image(f.name()) {
                images.push(f.name().to_string());
            }
        }
        images.sort_by(|a, b| natord::compare(a, b));
        if images.is_empty() {
            return Err(CbxError::InvalidFormat(format!(
                "No readable images found in CBZ archive {}",
                path.display()
            )));
        }

        let content_id = compute_cbz_content_fingerprint(&mut archive, &images);

        let mut image_map = HashMap::new();
        let mut pages = Vec::with_capacity(images.len());
        let mut cover_asset = None;

        for (i, orig_name) in images.into_iter().enumerate() {
            let ext = Path::new(&orig_name)
                .extension()
                .and_then(|e| e.to_str())
                .unwrap_or("jpg")
                .to_ascii_lowercase();
            let virtual_path = format!("assets/images/page_{:04}.{}", i + 1, ext);
            if i == 0 {
                cover_asset = Some(virtual_path.clone());
            }
            image_map.insert(virtual_path.clone(), orig_name);
            pages.push(Page {
                id: format!("p{:04}", i + 1),
                title_key: None,
                template: PageTemplate::Splash,
                margin: 0.0,
                gutter: 0.0,
                background: "#090d16".to_string(),
                atmosphere: None,
                panels: vec![Panel {
                    id: format!("p{:04}_v01", i + 1),
                    beat_id: None,
                    beat_layout: Default::default(),
                    slot: Some(0),
                    aspect_ratio: "auto".to_string(),
                    frame: None,
                    reveal: Default::default(),
                    transition: None,
                    camera: None,
                    background: None,
                    atmosphere: None,
                    image: Some(virtual_path),
                    alt_src: None,
                    layers: Vec::new(),
                    hotspots: Vec::new(),
                    balloons: Vec::new(),
                    sfx: Vec::new(),
                    on_enter_actions: Vec::new(),
                    choices: None,
                    condition: None,
                }],
            });
        }

        let title = path
            .file_stem()
            .and_then(|s| s.to_str())
            .unwrap_or("Comic")
            .to_string();

        let manifest = ComicManifest {
            schema: None,
            cbx_version: CBX_SPEC_VERSION.to_string(),
            id: content_id,
            metadata: Metadata {
                title,
                subtitle: None,
                series: None,
                issue_number: None,
                creators: Vec::new(),
                publisher: None,
                release_date: None,
                genres: Vec::new(),
                tags: vec!["legacy-cbz".to_string()],
                age_rating: None,
                summary: None,
                cover_asset,
                license: None,
            },
            reading: ReadingConfig {
                direction: ReadingDirection::Ltr,
                default_view: ViewMode::Paged,
                default_locale: "und".to_string(),
                locales: vec!["und".to_string()],
                page_aspect_ratio: "2:3".to_string(),
            },
            fonts: Vec::new(),
            initial_state: BTreeMap::new(),
            audio_tracks: Vec::new(),
            pages: Some(pages),
            scenes: None,
        };
        let timeline = ResolvedTimeline::from_manifest(&manifest)?;
        Ok(Self {
            path: path.to_path_buf(),
            manifest,
            timeline,
            image_map,
        })
    }
}

impl ComicSource for LegacyCbzSource {
    fn source_path(&self) -> &Path {
        &self.path
    }

    fn is_live_dir(&self) -> bool {
        false
    }

    fn is_legacy_cbz(&self) -> bool {
        true
    }

    fn manifest(&self) -> &ComicManifest {
        &self.manifest
    }

    fn timeline(&self) -> &ResolvedTimeline {
        &self.timeline
    }

    fn available_locales(&self) -> Vec<LocaleSummary> {
        vec![LocaleSummary {
            locale: "und".to_string(),
            label: "Original (CBZ)".to_string(),
            external: false,
            source_path: None,
        }]
    }

    fn inspect_locale_files(&self) -> Vec<LocaleFileStatus> {
        Vec::new()
    }

    fn load_locale(&self, _locale: &str) -> Result<LocalePack> {
        Ok(LocalePack {
            schema: None,
            cbx_locale_version: CBX_SPEC_VERSION.to_string(),
            comic_id: Some(self.manifest.id.clone()),
            locale: "und".to_string(),
            label: "Original (CBZ)".to_string(),
            direction: ReadingDirection::Ltr,
            translator: None,
            metadata: None,
            font_overrides: BTreeMap::new(),
            strings: BTreeMap::new(),
        })
    }

    fn register_external_locale(&self, _cbxl_path: &Path) -> Result<LocaleSummary> {
        Err(CbxError::InvalidFormat(
            "External .cbxl packs require a CBX comic".to_string(),
        ))
    }

    fn has_asset(&self, rel_path: &str) -> bool {
        self.image_map.contains_key(rel_path)
    }

    fn asset_len(&self, rel_path: &str) -> Result<u64> {
        let orig = self
            .image_map
            .get(rel_path)
            .ok_or_else(|| CbxError::AssetNotFound(rel_path.to_string()))?;
        let file = File::open(&self.path)?;
        let mut archive = ZipArchive::new(file)?;
        let entry = archive.by_name(orig)?;
        Ok(entry.size())
    }

    fn read_asset(&self, rel_path: &str) -> Result<Vec<u8>> {
        let orig = self
            .image_map
            .get(rel_path)
            .ok_or_else(|| CbxError::AssetNotFound(rel_path.to_string()))?;
        let file = File::open(&self.path)?;
        let mut archive = ZipArchive::new(file)?;
        let mut entry = archive.by_name(orig)?;
        let mut data = Vec::with_capacity(entry.size() as usize);
        entry.read_to_end(&mut data)?;
        Ok(data)
    }

    fn read_asset_range(
        &self,
        rel_path: &str,
        start: u64,
        end_inclusive: Option<u64>,
    ) -> Result<AssetSlice> {
        let full = self.read_asset(rel_path)?;
        let total_len = full.len() as u64;
        let mime_type = guess_mime_type(rel_path);
        if total_len == 0 {
            return Ok(AssetSlice {
                data: Vec::new(),
                total_len: 0,
                mime_type,
                is_partial: false,
                range_start: 0,
                range_end: 0,
            });
        }
        if start >= total_len {
            return Err(CbxError::InvalidRange(start, total_len));
        }
        let end = end_inclusive
            .map(|e| e.min(total_len - 1))
            .unwrap_or(total_len - 1);
        if end < start {
            return Err(CbxError::InvalidRange(start, total_len));
        }
        Ok(AssetSlice {
            data: full[start as usize..=end as usize].to_vec(),
            total_len,
            mime_type,
            is_partial: start > 0 || end < total_len - 1,
            range_start: start,
            range_end: end,
        })
    }
}

pub fn open_comic(path: &Path) -> Result<Box<dyn ComicSource>> {
    if path.is_dir() {
        return Ok(Box::new(LiveDirSource::open(path)?));
    }
    let ext = path
        .extension()
        .and_then(|e| e.to_str())
        .unwrap_or("")
        .to_ascii_lowercase();
    if ext == "cbz" {
        return Ok(Box::new(LegacyCbzSource::open(path)?));
    }
    // Try CBX first; if missing comic.json and looks like zip, fallback to CBZ
    match CbxZipSource::open(path) {
        Ok(src) => Ok(Box::new(src)),
        Err(CbxError::MissingManifest(_)) if ext == "zip" => {
            Ok(Box::new(LegacyCbzSource::open(path)?))
        }
        Err(e) => Err(e),
    }
}
