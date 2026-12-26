use cbx_core::models::{StateValue, ViewMode};
use serde::{Deserialize, Serialize};
use std::collections::BTreeMap;
use std::fs::OpenOptions;
use std::io::Write;
use std::path::{Path, PathBuf};
use std::sync::Mutex;
use std::time::{Duration, Instant};

pub const LIBRARY_SCHEMA_VERSION: u32 = 2;
pub const MAX_VISIBLE_RECENTS: usize = 40;

static STORE_LOCK: Mutex<()> = Mutex::new(());

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct BookmarkEntry {
    pub beat_index: usize,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub beat_id: Option<String>,
    pub label: String,
    pub created_at: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct HistoryEntry {
    pub beat_index: usize,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub beat_id: Option<String>,
    #[serde(default)]
    pub step: u32,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub choice_id: Option<String>,
    #[serde(default)]
    pub state_snapshot: BTreeMap<String, StateValue>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct SavedProgress {
    pub beat_index: usize,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub beat_id: Option<String>,
    pub page_index: usize,
    #[serde(default)]
    pub current_step: u32,
    pub view_mode: ViewMode,
    pub locale: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub secondary_locale: Option<String>,
    /// Distinguishes explicit "bilingual off" from "never configured".
    #[serde(default)]
    pub secondary_locale_explicit: bool,
    #[serde(default)]
    pub narrative_state: BTreeMap<String, StateValue>,
    #[serde(default)]
    pub revealed_hotspots: Vec<String>,
    /// Stable IDs of balloons actually revealed to the reader (for spoiler-free search).
    #[serde(default)]
    pub revealed_balloons: Vec<String>,
    #[serde(default)]
    pub popup_state: BTreeMap<String, serde_json::Value>,
    #[serde(default)]
    pub history: Vec<HistoryEntry>,
    #[serde(default)]
    pub scroll_ratio: f64,
    #[serde(default)]
    pub bookmarks: Vec<BookmarkEntry>,
    #[serde(default)]
    pub total_beats: usize,
    #[serde(default)]
    pub revision: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RecentComicEntry {
    pub work_key: String,
    pub comic_id: String,
    pub title: String,
    pub path: String,
    pub is_live_dir: bool,
    #[serde(default)]
    pub needs_relocate: bool,
    pub last_opened_ts: u64,
    pub progress: SavedProgress,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct WorkCollisionInfo {
    pub existing_work_key: String,
    pub existing_title: String,
    pub existing_path: String,
    pub proposed_separate_key: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct LegacyV1RecentEntry {
    pub comic_id: String,
    pub title: String,
    pub path: String,
    pub is_live_dir: bool,
    pub last_opened_ts: u64,
    pub progress: SavedProgress,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct LegacyV1Store {
    pub recents: Vec<LegacyV1RecentEntry>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LibraryStore {
    #[serde(default = "default_schema_version")]
    pub schema_version: u32,
    /// Permanent per-work progress & bookmarks store (NEVER truncated).
    #[serde(default)]
    pub works: BTreeMap<String, RecentComicEntry>,
    /// Ordered visible recents list (keys into `works`), capped at MAX_VISIBLE_RECENTS.
    #[serde(default)]
    pub recent_keys: Vec<String>,
    /// Explicit per-path alias decisions for editorial ID collisions (`path -> work_key`).
    #[serde(default)]
    pub work_aliases: BTreeMap<String, String>,
}

fn default_schema_version() -> u32 {
    LIBRARY_SCHEMA_VERSION
}

impl Default for LibraryStore {
    fn default() -> Self {
        Self {
            schema_version: LIBRARY_SCHEMA_VERSION,
            works: BTreeMap::new(),
            recent_keys: Vec::new(),
            work_aliases: BTreeMap::new(),
        }
    }
}

/// Stable durable key per work:
/// - Legacy CBZ uses content-fingerprint ID (`cbz.content.<hash>`).
/// - CBX uses its editorial ID (`cbx::<id>`), unless separated via `work_aliases`.
pub fn compute_work_key(comic_id: &str, path: &str, is_legacy_cbz: bool) -> String {
    if is_legacy_cbz || comic_id.starts_with("cbz.") {
        comic_id.to_string()
    } else if !comic_id.is_empty() {
        format!("cbx::{comic_id}")
    } else {
        format!("path::{path}")
    }
}

pub fn compute_separate_work_key(comic_id: &str, path: &str) -> String {
    let mut h: u64 = 0xcbf29ce484222325;
    for b in path.as_bytes() {
        h ^= *b as u64;
        h = h.wrapping_mul(0x100000001b3);
    }
    format!("cbx::{comic_id}::sep-{h:016x}")
}

fn store_file_path() -> PathBuf {
    let base = dirs::data_local_dir().unwrap_or_else(|| PathBuf::from("."));
    base.join("cbx-reader").join("library_state.json")
}

pub fn now_unix_secs() -> u64 {
    std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|d| d.as_secs())
        .unwrap_or(0)
}

/// Cross-process advisory lockfile guard so concurrent OS processes serialize
/// the full read-modify-write cycle without losing updates.
struct FileLockGuard {
    lock_path: PathBuf,
}

impl Drop for FileLockGuard {
    fn drop(&mut self) {
        let _ = std::fs::remove_file(&self.lock_path);
    }
}

fn acquire_cross_process_lock(store_path: &Path) -> Result<FileLockGuard, String> {
    if let Some(parent) = store_path.parent() {
        if !parent.as_os_str().is_empty() {
            std::fs::create_dir_all(parent).map_err(|e| e.to_string())?;
        }
    }
    let lock_path = store_path.with_extension("lock");
    let deadline = Instant::now() + Duration::from_secs(6);
    loop {
        match OpenOptions::new()
            .write(true)
            .create_new(true)
            .open(&lock_path)
        {
            Ok(mut f) => {
                let _ = write!(f, "{}", std::process::id());
                return Ok(FileLockGuard { lock_path });
            }
            Err(e) if e.kind() == std::io::ErrorKind::AlreadyExists => {
                // Clean up stale lockfile left by a crashed process (> 15s old)
                if let Ok(meta) = std::fs::metadata(&lock_path) {
                    if let Ok(modified) = meta.modified() {
                        if modified.elapsed().unwrap_or_default() > Duration::from_secs(15) {
                            let _ = std::fs::remove_file(&lock_path);
                            continue;
                        }
                    }
                }
                if Instant::now() >= deadline {
                    return Err(format!(
                        "Timed out waiting for library lock {}",
                        lock_path.display()
                    ));
                }
                std::thread::sleep(Duration::from_millis(8));
            }
            Err(e) => return Err(format!("Failed to create library lock: {e}")),
        }
    }
}

fn write_atomic_json(path: &Path, store: &LibraryStore) -> Result<(), String> {
    if let Some(parent) = path.parent() {
        if !parent.as_os_str().is_empty() {
            std::fs::create_dir_all(parent).map_err(|e| e.to_string())?;
        }
    }
    let json = serde_json::to_string_pretty(store).map_err(|e| e.to_string())?;
    let tmp_name = format!(
        ".{}.tmp.{}",
        path.file_name()
            .and_then(|n| n.to_str())
            .unwrap_or("library_state.json"),
        uuid::Uuid::new_v4()
    );
    let tmp_path = match path.parent() {
        Some(p) if !p.as_os_str().is_empty() => p.join(tmp_name),
        _ => PathBuf::from(tmp_name),
    };
    let mut f = std::fs::File::create(&tmp_path).map_err(|e| e.to_string())?;
    f.write_all(json.as_bytes()).map_err(|e| {
        let _ = std::fs::remove_file(&tmp_path);
        e.to_string()
    })?;
    f.sync_all().map_err(|e| {
        let _ = std::fs::remove_file(&tmp_path);
        e.to_string()
    })?;
    std::fs::rename(&tmp_path, path).map_err(|e| {
        let _ = std::fs::remove_file(&tmp_path);
        e.to_string()
    })?;
    Ok(())
}

fn backup_corrupt_bytes_verified(path: &Path, raw: &[u8]) -> Result<PathBuf, String> {
    let backup = path.with_extension(format!(
        "corrupt.{}.{}.bin",
        now_unix_secs(),
        uuid::Uuid::new_v4().simple()
    ));
    let mut f = std::fs::File::create(&backup)
        .map_err(|e| format!("Failed to create corrupt library backup: {e}"))?;
    f.write_all(raw)
        .map_err(|e| format!("Failed to write corrupt library backup: {e}"))?;
    f.sync_all()
        .map_err(|e| format!("Failed to sync corrupt library backup: {e}"))?;
    let meta = std::fs::metadata(&backup)
        .map_err(|e| format!("Failed to verify corrupt library backup: {e}"))?;
    if meta.len() != raw.len() as u64 {
        return Err("Corrupt library backup size mismatch; blocking overwrite".to_string());
    }
    Ok(backup)
}

/// Reads and validates `library_state.json`, strictly distinguishing:
/// - `NotFound` -> brand-new empty store
/// - I/O read error -> propagates error (never silently wipes)
/// - Invalid UTF-8 or corrupt JSON -> creates & verifies raw `.corrupt.*.bin` backup before recovering
/// - v1 schema -> backs up `v1.bak.json` once, resolves existing `cbz.legacy.*` files to content fingerprints!
pub fn load_library_store_checked(path: &Path) -> Result<LibraryStore, String> {
    let raw = match std::fs::read(path) {
        Ok(bytes) => bytes,
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => return Ok(LibraryStore::default()),
        Err(e) => return Err(format!("Cannot read library file {}: {e}", path.display())),
    };

    if raw.is_empty() {
        return Ok(LibraryStore::default());
    }

    let txt = match std::str::from_utf8(&raw) {
        Ok(s) => s,
        Err(_) => {
            let bak = backup_corrupt_bytes_verified(path, &raw)?;
            return Err(format!(
                "Library file contained invalid UTF-8 bytes; raw backup saved at {}",
                bak.display()
            ));
        }
    };

    let val: serde_json::Value = match serde_json::from_str(txt) {
        Ok(v) => v,
        Err(e) => {
            let bak = backup_corrupt_bytes_verified(path, &raw)?;
            return Err(format!(
                "Library file is corrupt JSON ({e}); raw backup saved at {}",
                bak.display()
            ));
        }
    };

    if val.get("schemaVersion").and_then(|v| v.as_u64()) == Some(LIBRARY_SCHEMA_VERSION as u64) {
        return serde_json::from_value::<LibraryStore>(val)
            .map_err(|e| format!("Invalid v2 library store structure: {e}"));
    }

    if let Ok(v1) = serde_json::from_value::<LegacyV1Store>(val) {
        let bak = path.with_extension("v1.bak.json");
        if !bak.exists() {
            let mut bf = std::fs::File::create(&bak)
                .map_err(|e| format!("Failed to create v1 backup: {e}"))?;
            bf.write_all(&raw)
                .map_err(|e| format!("Failed to write v1 backup: {e}"))?;
            bf.sync_all()
                .map_err(|e| format!("Failed to sync v1 backup: {e}"))?;
        }

        let mut migrated = LibraryStore::default();
        for mut item in v1.recents {
            let mut needs_relocate = false;
            let mut resolved_id = item.comic_id.clone();

            // Re-link legacy CBZ entries to their verified content fingerprint if file exists
            if item.comic_id.starts_with("cbz.legacy.") {
                let p = Path::new(&item.path);
                if p.is_file() {
                    if let Ok(src) = cbx_core::open_comic(p) {
                        resolved_id = src.manifest().id.clone();
                    } else {
                        needs_relocate = true;
                    }
                } else {
                    needs_relocate = true;
                }
            }

            item.progress.revision = item.progress.revision.max(1);
            let key = compute_work_key(&resolved_id, &item.path, resolved_id.starts_with("cbz."));
            let rec = RecentComicEntry {
                work_key: key.clone(),
                comic_id: resolved_id,
                title: item.title,
                path: item.path,
                is_live_dir: item.is_live_dir,
                needs_relocate,
                last_opened_ts: item.last_opened_ts,
                progress: item.progress,
            };
            if !migrated.works.contains_key(&key) {
                migrated.works.insert(key.clone(), rec);
                if migrated.recent_keys.len() < MAX_VISIBLE_RECENTS {
                    migrated.recent_keys.push(key);
                }
            }
        }
        write_atomic_json(path, &migrated)?;
        return Ok(migrated);
    }

    let bak = backup_corrupt_bytes_verified(path, &raw)?;
    Err(format!(
        "Unrecognized library file format; raw backup saved at {}",
        bak.display()
    ))
}

pub fn load_library_store_from(path: &Path) -> LibraryStore {
    load_library_store_checked(path).unwrap_or_default()
}

pub fn list_visible_recents_from(path: &Path) -> Vec<RecentComicEntry> {
    let store = load_library_store_from(path);
    store
        .recent_keys
        .iter()
        .filter_map(|k| store.works.get(k).cloned())
        .collect()
}

pub fn list_visible_recents() -> Vec<RecentComicEntry> {
    let _guard = STORE_LOCK.lock().unwrap_or_else(|e| e.into_inner());
    let path = store_file_path();
    let _flock = acquire_cross_process_lock(&path).ok();
    list_visible_recents_from(&path)
}

pub struct OpenWorkResult {
    pub work_key: String,
    pub saved_progress: Option<SavedProgress>,
    pub effective_revision: u64,
    pub collision: Option<WorkCollisionInfo>,
}

/// Registers an opened work in `recent_keys` WITHOUT bumping `progress.revision` on existing entries,
/// and detects editorial ID collisions when two distinct titles/paths share a CBX `comic_id`.
pub fn open_work_in(
    store_path: &Path,
    comic_id: &str,
    title: &str,
    comic_path: &str,
    is_live_dir: bool,
    is_legacy_cbz: bool,
    default_progress: SavedProgress,
) -> Result<OpenWorkResult, String> {
    let _flock = acquire_cross_process_lock(store_path)?;
    let mut store = load_library_store_checked(store_path)?;

    let base_key = store
        .work_aliases
        .get(comic_path)
        .cloned()
        .unwrap_or_else(|| compute_work_key(comic_id, comic_path, is_legacy_cbz));

    let mut collision = None;
    if !is_legacy_cbz && !store.work_aliases.contains_key(comic_path) {
        if let Some(existing) = store.works.get(&base_key) {
            if existing.path != comic_path && existing.title != title {
                collision = Some(WorkCollisionInfo {
                    existing_work_key: base_key.clone(),
                    existing_title: existing.title.clone(),
                    existing_path: existing.path.clone(),
                    proposed_separate_key: compute_separate_work_key(comic_id, comic_path),
                });
            }
        }
    }

    if let Some(existing) = store.works.get_mut(&base_key) {
        // Touch recents metadata ONLY — never bump `progress.revision` on open!
        existing.last_opened_ts = now_unix_secs();
        if collision.is_none() {
            existing.path = comic_path.to_string();
            existing.needs_relocate = false;
        }
        let saved = existing.progress.clone();
        let rev = saved.revision.max(1);
        store.recent_keys.retain(|k| k != &base_key);
        store.recent_keys.insert(0, base_key.clone());
        if store.recent_keys.len() > MAX_VISIBLE_RECENTS {
            store.recent_keys.truncate(MAX_VISIBLE_RECENTS);
        }
        write_atomic_json(store_path, &store)?;
        return Ok(OpenWorkResult {
            work_key: base_key,
            saved_progress: Some(saved),
            effective_revision: rev,
            collision,
        });
    }

    let mut initial = default_progress;
    initial.revision = 1;
    let rec = RecentComicEntry {
        work_key: base_key.clone(),
        comic_id: comic_id.to_string(),
        title: title.to_string(),
        path: comic_path.to_string(),
        is_live_dir,
        needs_relocate: false,
        last_opened_ts: now_unix_secs(),
        progress: initial,
    };
    store.works.insert(base_key.clone(), rec);
    store.recent_keys.retain(|k| k != &base_key);
    store.recent_keys.insert(0, base_key.clone());
    if store.recent_keys.len() > MAX_VISIBLE_RECENTS {
        store.recent_keys.truncate(MAX_VISIBLE_RECENTS);
    }
    write_atomic_json(store_path, &store)?;
    Ok(OpenWorkResult {
        work_key: base_key,
        saved_progress: None,
        effective_revision: 1,
        collision: None,
    })
}

pub fn open_work(
    comic_id: &str,
    title: &str,
    comic_path: &str,
    is_live_dir: bool,
    is_legacy_cbz: bool,
    default_progress: SavedProgress,
) -> Result<OpenWorkResult, String> {
    let _guard = STORE_LOCK.lock().unwrap_or_else(|e| e.into_inner());
    open_work_in(
        &store_file_path(),
        comic_id,
        title,
        comic_path,
        is_live_dir,
        is_legacy_cbz,
        default_progress,
    )
}

/// Clave y revisión con las que la interfaz debe seguir guardando.
#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct CollisionResolution {
    pub work_key: String,
    pub revision: u64,
}

pub fn resolve_work_collision_in(
    store_path: &Path,
    comic_id: &str,
    title: &str,
    comic_path: &str,
    is_live_dir: bool,
    separate: bool,
    current_progress: SavedProgress,
) -> Result<CollisionResolution, String> {
    let _flock = acquire_cross_process_lock(store_path)?;
    let mut store = load_library_store_checked(store_path)?;
    let chosen_key = if separate {
        compute_separate_work_key(comic_id, comic_path)
    } else {
        compute_work_key(comic_id, comic_path, false)
    };
    store
        .work_aliases
        .insert(comic_path.to_string(), chosen_key.clone());
    if separate && !store.works.contains_key(&chosen_key) {
        let mut prog = current_progress;
        prog.revision = 1;
        store.works.insert(
            chosen_key.clone(),
            RecentComicEntry {
                work_key: chosen_key.clone(),
                comic_id: comic_id.to_string(),
                title: title.to_string(),
                path: comic_path.to_string(),
                is_live_dir,
                needs_relocate: false,
                last_opened_ts: now_unix_secs(),
                progress: prog,
            },
        );
        store.recent_keys.retain(|k| k != &chosen_key);
        store.recent_keys.insert(0, chosen_key.clone());
        if store.recent_keys.len() > MAX_VISIBLE_RECENTS {
            store.recent_keys.truncate(MAX_VISIBLE_RECENTS);
        }
    }
    let revision = store
        .works
        .get(&chosen_key)
        .map_or(0, |work| work.progress.revision.max(1));
    write_atomic_json(store_path, &store)?;
    Ok(CollisionResolution {
        work_key: chosen_key,
        revision,
    })
}

pub fn resolve_work_collision(
    comic_id: &str,
    title: &str,
    comic_path: &str,
    is_live_dir: bool,
    separate: bool,
    current_progress: SavedProgress,
) -> Result<CollisionResolution, String> {
    let _guard = STORE_LOCK.lock().unwrap_or_else(|e| e.into_inner());
    resolve_work_collision_in(
        &store_file_path(),
        comic_id,
        title,
        comic_path,
        is_live_dir,
        separate,
        current_progress,
    )
}

/// Saves reading progress with strict optimistic concurrency:
/// - `revision == 0` is ONLY accepted when creating a brand-new work entry.
/// - For existing entries, `entry.progress.revision` MUST match `existing.progress.revision`
///   unless `force == true`; otherwise returns `Err("CONFLICT:<server_rev>")`.
pub fn upsert_work_in(
    path: &Path,
    mut entry: RecentComicEntry,
    force: bool,
) -> Result<u64, String> {
    let _flock = acquire_cross_process_lock(path)?;
    let mut store = load_library_store_checked(path)?;
    let key = entry.work_key.clone();

    if let Some(existing) = store.works.get(&key) {
        let current_rev = existing.progress.revision.max(1);
        if !force && entry.progress.revision != current_rev {
            return Err(format!("CONFLICT:{current_rev}"));
        }
        entry.progress.revision = current_rev + 1;
    } else {
        entry.progress.revision = 1;
    }

    let rev = entry.progress.revision;
    store.works.insert(key.clone(), entry);
    store.recent_keys.retain(|k| k != &key);
    store.recent_keys.insert(0, key);
    if store.recent_keys.len() > MAX_VISIBLE_RECENTS {
        store.recent_keys.truncate(MAX_VISIBLE_RECENTS);
    }
    write_atomic_json(path, &store)?;
    Ok(rev)
}

pub fn upsert_recent(entry: RecentComicEntry, force: bool) -> Result<u64, String> {
    let _guard = STORE_LOCK.lock().unwrap_or_else(|e| e.into_inner());
    upsert_work_in(&store_file_path(), entry, force)
}

#[cfg(test)]
pub fn get_saved_progress_in(path: &Path, work_key: &str) -> Option<SavedProgress> {
    let store = load_library_store_from(path);
    store.works.get(work_key).map(|r| r.progress.clone())
}

pub fn toggle_comic_bookmark_in(
    path: &Path,
    work_key: &str,
    beat_index: usize,
    beat_id: Option<String>,
    label: String,
) -> Result<(Vec<BookmarkEntry>, u64), String> {
    let _flock = acquire_cross_process_lock(path)?;
    let mut store = load_library_store_checked(path)?;
    let Some(entry) = store.works.get_mut(work_key) else {
        return Ok((Vec::new(), 0));
    };
    if let Some(pos) = entry
        .progress
        .bookmarks
        .iter()
        .position(|b| b.beat_index == beat_index)
    {
        entry.progress.bookmarks.remove(pos);
    } else {
        entry.progress.bookmarks.push(BookmarkEntry {
            beat_index,
            beat_id,
            label,
            created_at: now_unix_secs(),
        });
        entry.progress.bookmarks.sort_by_key(|b| b.beat_index);
    }
    entry.progress.revision = entry.progress.revision.max(1) + 1;
    let rev = entry.progress.revision;
    let out = entry.progress.bookmarks.clone();
    write_atomic_json(path, &store)?;
    Ok((out, rev))
}

pub fn toggle_comic_bookmark(
    work_key: &str,
    beat_index: usize,
    beat_id: Option<String>,
    label: String,
) -> Result<(Vec<BookmarkEntry>, u64), String> {
    let _guard = STORE_LOCK.lock().unwrap_or_else(|e| e.into_inner());
    toggle_comic_bookmark_in(&store_file_path(), work_key, beat_index, beat_id, label)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn sample_progress(beat: usize, rev: u64) -> SavedProgress {
        SavedProgress {
            beat_index: beat,
            beat_id: Some(format!("beat_{beat}")),
            page_index: beat,
            current_step: 1,
            view_mode: ViewMode::Stage,
            locale: "es".into(),
            secondary_locale: None,
            secondary_locale_explicit: true,
            narrative_state: BTreeMap::new(),
            revealed_hotspots: vec!["hs_witness".into()],
            revealed_balloons: vec!["b1".into()],
            popup_state: BTreeMap::new(),
            history: Vec::new(),
            scroll_ratio: 0.0,
            bookmarks: vec![BookmarkEntry {
                beat_index: beat,
                beat_id: Some(format!("beat_{beat}")),
                label: format!("Mark {beat}"),
                created_at: 100,
            }],
            total_beats: 8,
            revision: rev,
        }
    }

    #[test]
    fn test_reopen_advance_once_persists_and_rev0_cannot_overwrite() {
        let dir = std::env::temp_dir().join(format!("cbx_reopen_{}", uuid::Uuid::new_v4()));
        let file = dir.join("library_state.json");
        let cid = "org.cbx.demo.reopen";
        let path = "/tmp/reopen.cbx";

        // First open creates entry at revision 1
        let opened1 = open_work_in(
            &file,
            cid,
            "Reopen",
            path,
            false,
            false,
            sample_progress(0, 0),
        )
        .unwrap();
        assert_eq!(opened1.effective_revision, 1);

        // Save beat 2 -> revision 2
        let rev2 = upsert_work_in(
            &file,
            RecentComicEntry {
                work_key: opened1.work_key.clone(),
                comic_id: cid.into(),
                title: "Reopen".into(),
                path: path.into(),
                is_live_dir: false,
                needs_relocate: false,
                last_opened_ts: 10,
                progress: sample_progress(2, 1),
            },
            false,
        )
        .unwrap();
        assert_eq!(rev2, 2);

        // Reopen MUST NOT bump revision 2 -> 3
        let opened2 = open_work_in(
            &file,
            cid,
            "Reopen",
            path,
            false,
            false,
            sample_progress(0, 0),
        )
        .unwrap();
        assert_eq!(opened2.effective_revision, 2);
        assert_eq!(opened2.saved_progress.as_ref().unwrap().beat_index, 2);

        // Single advance to beat 3 using revision 2 succeeds -> revision 3!
        let rev3 = upsert_work_in(
            &file,
            RecentComicEntry {
                work_key: opened2.work_key.clone(),
                comic_id: cid.into(),
                title: "Reopen".into(),
                path: path.into(),
                is_live_dir: false,
                needs_relocate: false,
                last_opened_ts: 20,
                progress: sample_progress(3, opened2.effective_revision),
            },
            false,
        )
        .unwrap();
        assert_eq!(rev3, 3);
        assert_eq!(
            get_saved_progress_in(&file, &opened2.work_key)
                .unwrap()
                .beat_index,
            3
        );

        // Stale revision 0 or revision 2 MUST return distinguishable CONFLICT error without overwriting!
        let stale0 = upsert_work_in(
            &file,
            RecentComicEntry {
                work_key: opened2.work_key.clone(),
                comic_id: cid.into(),
                title: "Reopen".into(),
                path: path.into(),
                is_live_dir: false,
                needs_relocate: false,
                last_opened_ts: 21,
                progress: sample_progress(0, 0),
            },
            false,
        );
        assert_eq!(stale0, Err("CONFLICT:3".to_string()));
        assert_eq!(
            get_saved_progress_in(&file, &opened2.work_key)
                .unwrap()
                .beat_index,
            3
        );

        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn test_concurrent_workers_preserve_all_30_works() {
        let dir = std::env::temp_dir().join(format!("cbx_conc30_{}", uuid::Uuid::new_v4()));
        let file = dir.join("library_state.json");

        let f1 = file.clone();
        let f2 = file.clone();
        let t1 = std::thread::spawn(move || {
            for i in 0..15 {
                let cid = format!("org.cbx.worker1.{i:02}");
                let p = format!("/tmp/w1_{i}.cbx");
                open_work_in(&f1, &cid, &cid, &p, false, false, sample_progress(1, 0)).unwrap();
            }
        });
        let t2 = std::thread::spawn(move || {
            for i in 0..15 {
                let cid = format!("org.cbx.worker2.{i:02}");
                let p = format!("/tmp/w2_{i}.cbx");
                open_work_in(&f2, &cid, &cid, &p, false, false, sample_progress(2, 0)).unwrap();
            }
        });
        t1.join().unwrap();
        t2.join().unwrap();

        let store = load_library_store_checked(&file).unwrap();
        assert_eq!(
            store.works.len(),
            30,
            "All 30 works from concurrent writers must persist"
        );
        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn test_41_works_preserves_first_work_progress_and_bookmark() {
        let dir = std::env::temp_dir().join(format!("cbx_store_41_{}", uuid::Uuid::new_v4()));
        let file = dir.join("library_state.json");

        for i in 1..=41 {
            let cid = format!("org.cbx.book.{i:02}");
            let key = compute_work_key(&cid, &format!("/tmp/{i}.cbx"), false);
            upsert_work_in(
                &file,
                RecentComicEntry {
                    work_key: key,
                    comic_id: cid,
                    title: format!("Book {i}"),
                    path: format!("/tmp/{i}.cbx"),
                    is_live_dir: false,
                    needs_relocate: false,
                    last_opened_ts: i as u64,
                    progress: sample_progress(i % 7, 0),
                },
                false,
            )
            .unwrap();
        }

        let visible = list_visible_recents_from(&file);
        assert_eq!(visible.len(), MAX_VISIBLE_RECENTS);

        let book1_key = compute_work_key("org.cbx.book.01", "/tmp/1.cbx", false);
        let p1 = get_saved_progress_in(&file, &book1_key).expect("Book 1 progress preserved");
        assert_eq!(p1.beat_index, 1);
        assert_eq!(p1.bookmarks.len(), 1);
        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn test_v1_cbz_legacy_links_to_content_fingerprint_and_invalid_utf8_backs_up() {
        let dir = std::env::temp_dir().join(format!("cbx_mig_cbz_{}", uuid::Uuid::new_v4()));
        std::fs::create_dir_all(dir.join("A")).unwrap();
        let cbz_path = dir.join("A/001.cbz");
        cbx_core::export::write_images_to_cbz(
            &[("01.png".to_string(), b"PAGE_ONE_BYTES".to_vec())],
            &cbz_path,
        )
        .unwrap();

        let file = dir.join("library_state.json");
        let v1 = serde_json::json!({
            "recents": [{
                "comicId": "cbz.legacy.001",
                "title": "001",
                "path": cbz_path.display().to_string(),
                "isLiveDir": false,
                "lastOpenedTs": 42,
                "progress": {
                    "beatIndex": 0,
                    "pageIndex": 0,
                    "viewMode": "paged",
                    "locale": "und",
                    "bookmarks": [{"beatIndex": 0, "label": "Mi marcador", "createdAt": 42}],
                    "totalBeats": 1
                }
            }]
        });
        std::fs::write(&file, serde_json::to_string_pretty(&v1).unwrap()).unwrap();

        // First migration links cbz.legacy.001 -> real content fingerprint!
        let s1 = load_library_store_checked(&file).unwrap();
        assert_eq!(s1.works.len(), 1);
        let real_id = cbx_core::open_comic(&cbz_path)
            .unwrap()
            .manifest()
            .id
            .clone();
        assert!(s1.works.contains_key(&real_id));
        assert_eq!(
            s1.works[&real_id].progress.bookmarks[0].label,
            "Mi marcador"
        );
        assert!(file.with_extension("v1.bak.json").is_file());

        // Second migration is idempotent (still 1 entry)
        let s2 = load_library_store_checked(&file).unwrap();
        assert_eq!(s2.works.len(), 1);

        // Editorial ID collision detection for two distinct CBX titles/paths
        let o1 = open_work_in(
            &file,
            "org.shared.id",
            "Obra Alfa",
            "/tmp/alfa.cbx",
            false,
            false,
            sample_progress(0, 0),
        )
        .unwrap();
        assert!(o1.collision.is_none());
        let o2 = open_work_in(
            &file,
            "org.shared.id",
            "Obra Beta",
            "/tmp/beta.cbx",
            false,
            false,
            sample_progress(0, 0),
        )
        .unwrap();
        assert!(o2.collision.is_some());
        let separate = resolve_work_collision_in(
            &file,
            "org.shared.id",
            "Obra Beta",
            "/tmp/beta.cbx",
            false,
            true,
            sample_progress(0, 0),
        )
        .unwrap();
        assert_ne!(separate.work_key, o1.work_key);
        assert_eq!(separate.revision, 1);
        assert_eq!(
            serde_json::to_value(&separate).unwrap()["workKey"],
            separate.work_key.as_str()
        );

        // Guardar en la obra separada no toca la otra, y al reabrir cada una conserva la suya.
        let mut entry =
            load_library_store_checked(&file).unwrap().works[&separate.work_key].clone();
        entry.progress = sample_progress(5, separate.revision);
        assert_eq!(upsert_work_in(&file, entry, false).unwrap(), 2);
        for (title, path, beat) in [
            ("Obra Alfa", "/tmp/alfa.cbx", 0),
            ("Obra Beta", "/tmp/beta.cbx", 5),
        ] {
            let again = open_work_in(
                &file,
                "org.shared.id",
                title,
                path,
                false,
                false,
                sample_progress(0, 0),
            )
            .unwrap();
            assert!(again.collision.is_none());
            assert_eq!(again.saved_progress.unwrap().beat_index, beat);
        }

        // Invalid UTF-8 bytes must return Err AND create verified .corrupt.*.bin backup (never empty silent overwrite!)
        std::fs::write(&file, [0xFF, 0xFE, 0x00, 0x80]).unwrap();
        let err = load_library_store_checked(&file);
        assert!(err.is_err());
        let has_bak = std::fs::read_dir(&dir)
            .unwrap()
            .flatten()
            .any(|e| e.file_name().to_string_lossy().contains(".corrupt."));
        assert!(has_bak);

        let _ = std::fs::remove_dir_all(&dir);
    }
}
