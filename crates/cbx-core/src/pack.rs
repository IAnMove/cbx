use crate::error::{CbxError, Result};
use crate::locale::{validate_locale_pack, LocalePack};
use crate::models::{ComicManifest, Layer, Panel, CBXL_MIME_TYPE, CBX_MIME_TYPE};
use crate::source::{CbxZipSource, ComicSource, LegacyCbzSource, LiveDirSource};
use crate::validate::{validate_source, ValidationReport};
use std::collections::BTreeSet;
use std::fs::File;
use std::io::{Read, Write};
use std::path::{Path, PathBuf};
use walkdir::WalkDir;
use zip::write::SimpleFileOptions;
use zip::{CompressionMethod, ZipArchive, ZipWriter};

fn should_store_uncompressed(rel_path: &str) -> bool {
    let ext = Path::new(rel_path)
        .extension()
        .and_then(|e| e.to_str())
        .unwrap_or("")
        .to_ascii_lowercase();
    matches!(
        ext.as_str(),
        "webp"
            | "avif"
            | "png"
            | "jpg"
            | "jpeg"
            | "gif"
            | "webm"
            | "mp4"
            | "ogg"
            | "oga"
            | "opus"
            | "mp3"
            | "wav"
            | "woff2"
            | "woff"
    )
}

fn is_disallowed_publish_file(rel: &str) -> bool {
    if rel.starts_with('.') || rel.contains("/.") {
        return true;
    }
    let lower = rel.to_ascii_lowercase();
    lower.ends_with(".tmp")
        || lower.ends_with(".bak")
        || lower.ends_with(".orig")
        || lower.ends_with("~")
        || lower.ends_with(".cbx")
        || lower.ends_with(".cbxl")
        || lower.ends_with(".cbz")
}

fn is_allowed_widget_runtime_file(rel: &str) -> bool {
    if is_disallowed_publish_file(rel) {
        return false;
    }
    let ext = Path::new(rel)
        .extension()
        .and_then(|e| e.to_str())
        .unwrap_or("")
        .to_ascii_lowercase();
    matches!(
        ext.as_str(),
        "html"
            | "htm"
            | "js"
            | "mjs"
            | "css"
            | "svg"
            | "png"
            | "webp"
            | "avif"
            | "jpg"
            | "jpeg"
            | "gif"
            | "woff2"
            | "woff"
            | "ttf"
            | "otf"
            | "json"
            | "wasm"
            | "ogg"
            | "opus"
            | "mp3"
            | "wav"
            | "webm"
            | "mp4"
    )
}

fn is_allowed_thumb_file(rel: &str) -> bool {
    if is_disallowed_publish_file(rel) {
        return false;
    }
    let ext = Path::new(rel)
        .extension()
        .and_then(|e| e.to_str())
        .unwrap_or("")
        .to_ascii_lowercase();
    matches!(
        ext.as_str(),
        "webp" | "avif" | "png" | "jpg" | "jpeg" | "svg"
    )
}

fn is_allowed_cbxl_resource_file(rel: &str) -> bool {
    if is_disallowed_publish_file(rel) {
        return false;
    }
    let ext = Path::new(rel)
        .extension()
        .and_then(|e| e.to_str())
        .unwrap_or("")
        .to_ascii_lowercase();
    matches!(
        ext.as_str(),
        "webp" | "avif" | "png" | "jpg" | "jpeg" | "svg" | "woff2" | "woff" | "ttf" | "otf"
    )
}

/// Resolves a path (even when nested parent directories do not yet exist) by canonicalizing
/// the nearest existing ancestor and lexically normalizing the remaining components.
fn resolve_normalized_path(path: &Path) -> Option<PathBuf> {
    let abs = if path.is_absolute() {
        path.to_path_buf()
    } else {
        std::env::current_dir().ok()?.join(path)
    };

    // Lexical normalization first so `dir/new/../outside.cbx` resolves cleanly
    let mut normalized = PathBuf::new();
    for comp in abs.components() {
        match comp {
            std::path::Component::CurDir => {}
            std::path::Component::ParentDir => {
                normalized.pop();
            }
            other => normalized.push(other.as_os_str()),
        }
    }

    // Walk up to nearest existing ancestor and canonicalize symlinks
    let mut existing = normalized.as_path();
    let mut tail_parts: Vec<std::ffi::OsString> = Vec::new();
    while !existing.exists() {
        if let Some(name) = existing.file_name() {
            tail_parts.push(name.to_os_string());
        }
        match existing.parent() {
            Some(p) if !p.as_os_str().is_empty() => existing = p,
            _ => break,
        }
    }
    let mut resolved = std::fs::canonicalize(existing).unwrap_or_else(|_| existing.to_path_buf());
    for part in tail_parts.into_iter().rev() {
        resolved.push(part);
    }
    Some(resolved)
}

fn path_is_inside(candidate: &Path, dir: &Path) -> bool {
    let Some(canon_dir) = resolve_normalized_path(dir) else {
        return false;
    };
    let Some(canon_cand) = resolve_normalized_path(candidate) else {
        return false;
    };
    canon_cand.starts_with(&canon_dir)
}

fn paths_refer_to_same_target(a: &Path, b: &Path) -> bool {
    match (resolve_normalized_path(a), resolve_normalized_path(b)) {
        (Some(pa), Some(pb)) => pa == pb,
        _ => a == b,
    }
}

fn collect_panel_assets(
    panel: &Panel,
    referenced: &mut BTreeSet<String>,
    widget_dirs: &mut BTreeSet<String>,
) {
    if let Some(img) = &panel.image {
        referenced.insert(img.clone());
    }
    if let Some(alt) = &panel.alt_src {
        if let Some(s) = &alt.sketch {
            referenced.insert(s.clone());
        }
        if let Some(k) = &alt.inks {
            referenced.insert(k.clone());
        }
    }
    for layer in &panel.layers {
        match layer {
            Layer::Image(img) => {
                referenced.insert(img.src.clone());
                if let Some(alt) = &img.alt_src {
                    if let Some(s) = &alt.sketch {
                        referenced.insert(s.clone());
                    }
                    if let Some(k) = &alt.inks {
                        referenced.insert(k.clone());
                    }
                }
            }
            Layer::Video(vid) => {
                referenced.insert(vid.src.clone());
                referenced.insert(vid.poster.clone());
            }
            Layer::InteractivePopup(pop) => {
                referenced.insert(pop.src.clone());
                if let Some(open) = &pop.open_src {
                    referenced.insert(open.clone());
                }
                if let Some(rev) = &pop.reveal_src {
                    referenced.insert(rev.clone());
                }
                if let Some(sfx) = &pop.sfx {
                    referenced.insert(sfx.clone());
                }
            }
            Layer::Widget(wid) => {
                referenced.insert(wid.entry.clone());
                referenced.insert(wid.poster.clone());
                if let Some(parent) = Path::new(&wid.entry).parent() {
                    let p = parent.to_string_lossy().replace('\\', "/");
                    if !p.is_empty() && p != "assets" && p != "assets/widgets" {
                        widget_dirs.insert(p);
                    }
                }
            }
        }
    }
    for hs in &panel.hotspots {
        if let Some(sfx) = &hs.sfx {
            referenced.insert(sfx.clone());
        }
    }
    for sfx in &panel.sfx {
        referenced.insert(sfx.src.clone());
    }
}

fn build_publish_inventory(
    input_dir: &Path,
    manifest: &ComicManifest,
    source: &LiveDirSource,
) -> Result<Vec<String>> {
    let mut files: BTreeSet<String> = BTreeSet::new();
    let mut widget_dirs: BTreeSet<String> = BTreeSet::new();

    if let Some(cover) = &manifest.metadata.cover_asset {
        files.insert(cover.clone());
    }
    for font in &manifest.fonts {
        files.insert(font.src.clone());
    }
    for track in &manifest.audio_tracks {
        files.insert(track.src.clone());
    }
    if let Some(scenes) = &manifest.scenes {
        for scene in scenes {
            for panel in &scene.panels {
                collect_panel_assets(panel, &mut files, &mut widget_dirs);
            }
        }
    }
    if let Some(pages) = &manifest.pages {
        for page in pages {
            for panel in &page.panels {
                collect_panel_assets(panel, &mut files, &mut widget_dirs);
            }
        }
    }

    // Include declared locale files and any assets/fonts they reference
    for loc in &manifest.reading.locales {
        let rel = format!("locales/{loc}.json");
        files.insert(rel);
        if let Ok(pack) = source.load_locale(loc) {
            for font_path in pack.font_overrides.values() {
                files.insert(font_path.clone());
            }
            for entry in pack.strings.values() {
                if let Some(alt) = entry.alt_asset() {
                    files.insert(alt.to_string());
                }
            }
        }
    }

    // Include widget runtime dependencies (excluding stray notes/design drafts like .txt/.psd)
    for wdir in &widget_dirs {
        let abs_dir = input_dir.join(wdir);
        if abs_dir.is_dir() {
            for entry in WalkDir::new(&abs_dir).into_iter().filter_map(|e| e.ok()) {
                if !entry.file_type().is_file() {
                    continue;
                }
                if let Ok(rel) = entry.path().strip_prefix(input_dir) {
                    let rel_str = rel.to_string_lossy().replace('\\', "/");
                    if is_allowed_widget_runtime_file(&rel_str) {
                        files.insert(rel_str);
                    }
                }
            }
        }
    }

    // Include optional standard thumbs/ folder (only standard image files; excludes .psd/.txt)
    let thumbs_dir = input_dir.join("thumbs");
    if thumbs_dir.is_dir() {
        for entry in WalkDir::new(&thumbs_dir).into_iter().filter_map(|e| e.ok()) {
            if !entry.file_type().is_file() {
                continue;
            }
            if let Ok(rel) = entry.path().strip_prefix(input_dir) {
                let rel_str = rel.to_string_lossy().replace('\\', "/");
                if is_allowed_thumb_file(&rel_str) {
                    files.insert(rel_str);
                }
            }
        }
    }

    // Ensure no referenced asset is disallowed (e.g. hidden/temp file)
    for rel in &files {
        if is_disallowed_publish_file(rel) {
            return Err(CbxError::InvalidFormat(format!(
                "Referenced file '{rel}' uses a disallowed temporary/hidden/archive name"
            )));
        }
    }

    Ok(files.into_iter().collect())
}

fn temp_sibling_path(target: &Path) -> PathBuf {
    let pid = std::process::id();
    let nanos = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|d| d.as_nanos())
        .unwrap_or(0);
    let fname = target
        .file_name()
        .and_then(|n| n.to_str())
        .unwrap_or("output");
    let tmp_name = format!(".{fname}.tmp.{pid}.{nanos}");
    match target.parent() {
        Some(p) if !p.as_os_str().is_empty() => p.join(tmp_name),
        _ => PathBuf::from(tmp_name),
    }
}

pub fn pack_directory_to_cbx(input_dir: &Path, output_cbx: &Path) -> Result<ValidationReport> {
    if path_is_inside(output_cbx, input_dir) {
        return Err(CbxError::OutputInsideInput(
            output_cbx.display().to_string(),
        ));
    }

    let source = LiveDirSource::open(input_dir)?;
    let report = validate_source(&source);
    if !report.is_valid() {
        return Err(CbxError::ValidationFailed(report.errors.len()));
    }

    let inventory = build_publish_inventory(input_dir, source.manifest(), &source)?;

    if let Some(parent) = output_cbx.parent() {
        if !parent.as_os_str().is_empty() {
            std::fs::create_dir_all(parent)?;
        }
    }

    // Stage to sibling temp file so any failure preserves existing valid output_cbx
    let tmp_out = temp_sibling_path(output_cbx);
    let write_res: Result<()> = (|| {
        let out_file = File::create(&tmp_out)?;
        let mut zip = ZipWriter::new(out_file);

        let stored_opts =
            SimpleFileOptions::default().compression_method(CompressionMethod::Stored);
        let deflate_opts =
            SimpleFileOptions::default().compression_method(CompressionMethod::Deflated);

        // 1. Entry 0 MUST be uncompressed `mimetype`
        zip.start_file("mimetype", stored_opts)?;
        zip.write_all(CBX_MIME_TYPE.as_bytes())?;

        // 2. Canonical comic.json
        let canonical_json = serde_json::to_string_pretty(source.manifest())?;
        zip.start_file("comic.json", deflate_opts)?;
        zip.write_all(canonical_json.as_bytes())?;

        // 3. Strictly publish only the controlled inventory
        for rel_str in &inventory {
            let abs = input_dir.join(rel_str);
            let bytes = std::fs::read(&abs)?;
            let opts = if should_store_uncompressed(rel_str) {
                stored_opts
            } else {
                deflate_opts
            };
            zip.start_file(rel_str, opts)?;
            zip.write_all(&bytes)?;
        }

        let finished = zip.finish()?;
        finished.sync_all()?;
        Ok(())
    })();

    if let Err(e) = write_res {
        let _ = std::fs::remove_file(&tmp_out);
        return Err(e);
    }

    // Verify the staged .cbx reopens and passes validation cleanly before atomic swap
    let verify_res: Result<()> = (|| {
        let reopened = CbxZipSource::open_without_sidecars(&tmp_out)?;
        let re_report = validate_source(&reopened);
        if !re_report.is_valid() {
            return Err(CbxError::ValidationFailed(re_report.errors.len()));
        }
        Ok(())
    })();

    if let Err(e) = verify_res {
        let _ = std::fs::remove_file(&tmp_out);
        return Err(e);
    }

    std::fs::rename(&tmp_out, output_cbx)?;
    Ok(report)
}

pub fn pack_locale_to_cbxl(input_path: &Path, output_cbxl: &Path) -> Result<LocalePack> {
    if paths_refer_to_same_target(input_path, output_cbxl) {
        return Err(CbxError::InvalidFormat(format!(
            "Output path '{}' cannot be the same file as the input locale source; choose a separate .cbxl path",
            output_cbxl.display()
        )));
    }
    if input_path.is_dir() && path_is_inside(output_cbxl, input_path) {
        return Err(CbxError::OutputInsideInput(
            output_cbxl.display().to_string(),
        ));
    }

    let (pack, base_dir): (LocalePack, Option<&Path>) = if input_path.is_file() {
        let txt = std::fs::read_to_string(input_path)?;
        let parsed: LocalePack = serde_json::from_str(&txt)?;
        (parsed, None)
    } else if input_path.is_dir() {
        let loc_json = input_path.join("locale.json");
        let txt = std::fs::read_to_string(&loc_json).map_err(|_| {
            CbxError::InvalidFormat(format!("Missing locale.json in {}", input_path.display()))
        })?;
        let parsed: LocalePack = serde_json::from_str(&txt)?;
        (parsed, Some(input_path))
    } else {
        return Err(CbxError::AssetNotFound(input_path.display().to_string()));
    };

    validate_locale_pack(&pack, None)?;

    if let Some(parent) = output_cbxl.parent() {
        if !parent.as_os_str().is_empty() {
            std::fs::create_dir_all(parent)?;
        }
    }

    // Build controlled inventory for .cbxl (only fonts/ and assets/ referenced or inside standard dirs)
    let mut extra_files: BTreeSet<String> = BTreeSet::new();
    if let Some(dir) = base_dir {
        for p in pack.font_overrides.values() {
            crate::source::validate_safe_rel_path(p)?;
            if dir.join(p).is_file() {
                extra_files.insert(p.clone());
            }
        }
        for entry in pack.strings.values() {
            if let Some(alt) = entry.alt_asset() {
                crate::source::validate_safe_rel_path(alt)?;
                if dir.join(alt).is_file() {
                    extra_files.insert(alt.to_string());
                }
            }
        }
        for std_sub in ["fonts", "assets"] {
            let sub_dir = dir.join(std_sub);
            if sub_dir.is_dir() {
                for entry in WalkDir::new(&sub_dir).into_iter().filter_map(|e| e.ok()) {
                    if !entry.file_type().is_file() {
                        continue;
                    }
                    if let Ok(rel) = entry.path().strip_prefix(dir) {
                        let rel_str = rel.to_string_lossy().replace('\\', "/");
                        if is_allowed_cbxl_resource_file(&rel_str) {
                            extra_files.insert(rel_str);
                        }
                    }
                }
            }
        }
    }

    let tmp_out = temp_sibling_path(output_cbxl);
    let write_res: Result<()> = (|| {
        let out_file = File::create(&tmp_out)?;
        let mut zip = ZipWriter::new(out_file);
        let stored_opts =
            SimpleFileOptions::default().compression_method(CompressionMethod::Stored);
        let deflate_opts =
            SimpleFileOptions::default().compression_method(CompressionMethod::Deflated);

        zip.start_file("mimetype", stored_opts)?;
        zip.write_all(CBXL_MIME_TYPE.as_bytes())?;

        let canonical = serde_json::to_string_pretty(&pack)?;
        zip.start_file("locale.json", deflate_opts)?;
        zip.write_all(canonical.as_bytes())?;

        if let Some(dir) = base_dir {
            for rel_str in &extra_files {
                let bytes = std::fs::read(dir.join(rel_str))?;
                let opts = if should_store_uncompressed(rel_str) {
                    stored_opts
                } else {
                    deflate_opts
                };
                zip.start_file(rel_str, opts)?;
                zip.write_all(&bytes)?;
            }
        }

        let finished = zip.finish()?;
        finished.sync_all()?;
        Ok(())
    })();

    if let Err(e) = write_res {
        let _ = std::fs::remove_file(&tmp_out);
        return Err(e);
    }

    std::fs::rename(&tmp_out, output_cbxl)?;
    Ok(pack)
}

pub fn unpack_cbx_to_dir(input_cbx: &Path, output_dir: &Path) -> Result<usize> {
    unpack_cbx_to_dir_with_options(input_cbx, output_dir, false)
}

pub fn unpack_cbx_to_dir_with_options(
    input_cbx: &Path,
    output_dir: &Path,
    force: bool,
) -> Result<usize> {
    let file = File::open(input_cbx)?;
    let mut archive = ZipArchive::new(file)?;

    // 1. Pre-compute every destination path and check for conflicts BEFORE writing anything
    let mut planned: Vec<(usize, String, PathBuf)> = Vec::new();
    let mut collisions: Vec<String> = Vec::new();
    for i in 0..archive.len() {
        let entry = archive.by_index(i)?;
        if entry.is_dir() {
            continue;
        }
        let name = entry.name().to_string();
        crate::source::validate_safe_rel_path(&name)?;
        let out_path = output_dir.join(&name);
        if out_path.exists() {
            collisions.push(name.clone());
        }
        planned.push((i, name, out_path));
    }

    if !force && !collisions.is_empty() {
        collisions.sort();
        return Err(CbxError::DestinationConflict(collisions));
    }

    // 2. When force=true, back up colliding files so we can restore them if any write fails
    let mut backups: Vec<(PathBuf, Vec<u8>)> = Vec::new();
    let mut newly_created: Vec<PathBuf> = Vec::new();
    if force {
        for (_, _, out_path) in &planned {
            if out_path.is_file() {
                backups.push((out_path.clone(), std::fs::read(out_path)?));
            }
        }
    }

    std::fs::create_dir_all(output_dir)?;

    let write_all: Result<usize> = (|| {
        let mut count = 0usize;
        for (idx, _, out_path) in &planned {
            let mut entry = archive.by_index(*idx)?;
            if let Some(parent) = out_path.parent() {
                std::fs::create_dir_all(parent)?;
            }
            let existed = out_path.exists();
            let mut buf = Vec::with_capacity(entry.size() as usize);
            entry.read_to_end(&mut buf)?;
            let tmp = temp_sibling_path(out_path);
            std::fs::write(&tmp, &buf)?;
            std::fs::rename(&tmp, out_path)?;
            if !existed {
                newly_created.push(out_path.clone());
            }
            count += 1;
        }
        Ok(count)
    })();

    if let Err(err) = write_all {
        for created in newly_created {
            let _ = std::fs::remove_file(created);
        }
        for (orig_path, orig_bytes) in backups {
            let _ = std::fs::write(orig_path, orig_bytes);
        }
        return Err(err);
    }

    write_all
}

pub fn convert_cbz_to_cbx(input_cbz: &Path, output_cbx: &Path) -> Result<usize> {
    let legacy = LegacyCbzSource::open(input_cbz)?;
    if let Some(parent) = output_cbx.parent() {
        if !parent.as_os_str().is_empty() {
            std::fs::create_dir_all(parent)?;
        }
    }

    let tmp_out = temp_sibling_path(output_cbx);
    let write_res: Result<usize> = (|| {
        let out_file = File::create(&tmp_out)?;
        let mut zip = ZipWriter::new(out_file);
        let stored_opts =
            SimpleFileOptions::default().compression_method(CompressionMethod::Stored);
        let deflate_opts =
            SimpleFileOptions::default().compression_method(CompressionMethod::Deflated);

        zip.start_file("mimetype", stored_opts)?;
        zip.write_all(CBX_MIME_TYPE.as_bytes())?;

        let manifest_json = serde_json::to_string_pretty(legacy.manifest())?;
        zip.start_file("comic.json", deflate_opts)?;
        zip.write_all(manifest_json.as_bytes())?;

        let locale_pack = legacy.load_locale("und")?;
        let locale_json = serde_json::to_string_pretty(&locale_pack)?;
        zip.start_file("locales/und.json", deflate_opts)?;
        zip.write_all(locale_json.as_bytes())?;

        let mut count = 0usize;
        if let Some(pages) = &legacy.manifest().pages {
            for page in pages {
                for panel in &page.panels {
                    if let Some(img) = &panel.image {
                        let bytes = legacy.read_asset(img)?;
                        zip.start_file(img, stored_opts)?;
                        zip.write_all(&bytes)?;
                        count += 1;
                    }
                }
            }
        }

        let finished = zip.finish()?;
        finished.sync_all()?;
        Ok(count)
    })();

    match write_res {
        Ok(n) => {
            std::fs::rename(&tmp_out, output_cbx)?;
            Ok(n)
        }
        Err(e) => {
            let _ = std::fs::remove_file(&tmp_out);
            Err(e)
        }
    }
}
