#[cfg(target_os = "linux")]
mod linux_audio;
mod protocol;
mod session;
mod storage;
mod watcher;

use base64::Engine;
use cbx_core::export::{write_images_to_cbz, write_jpeg_pages_to_pdf};
use cbx_core::locale::{LocalePack, LocaleSummary};
use serde::Deserialize;
use session::{open_tab_internal, AppState, TabSessionDto};
use std::path::{Path, PathBuf};
use storage::{
    compute_work_key, list_visible_recents, now_unix_secs, resolve_work_collision,
    toggle_comic_bookmark, upsert_recent, BookmarkEntry, CollisionResolution, RecentComicEntry,
    SavedProgress,
};
use tauri::{AppHandle, Manager, State};

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RenderedPagePayload {
    pub filename: String,
    pub width: u32,
    pub height: u32,
    pub jpeg_base64: String,
}

#[tauri::command]
fn get_startup_files(state: State<'_, AppState>) -> Vec<String> {
    state
        .startup_files
        .read()
        .map(|v| v.clone())
        .unwrap_or_default()
}

#[tauri::command]
fn open_comic_tab(
    app: AppHandle,
    state: State<'_, AppState>,
    path: String,
) -> Result<TabSessionDto, String> {
    open_tab_internal(&app, &state, &path, None)
}

#[tauri::command]
fn reload_live_tab(
    app: AppHandle,
    state: State<'_, AppState>,
    tab_id: String,
) -> Result<TabSessionDto, String> {
    let path_str = {
        let guard = state
            .tabs
            .read()
            .map_err(|_| "State poisoned".to_string())?;
        guard
            .get(&tab_id)
            .map(|t| t.path.display().to_string())
            .ok_or_else(|| "Tab not found".to_string())?
    };
    open_tab_internal(&app, &state, &path_str, Some(tab_id))
}

#[tauri::command]
fn close_comic_tab(state: State<'_, AppState>, tab_id: String) {
    if let Ok(mut guard) = state.tabs.write() {
        guard.remove(&tab_id);
    }
}

#[tauri::command]
fn load_tab_locale(
    state: State<'_, AppState>,
    tab_id: String,
    locale: String,
) -> Result<LocalePack, String> {
    let source = state
        .get_source(&tab_id)
        .ok_or_else(|| "Tab not found".to_string())?;
    source.load_locale(&locale).map_err(|e| e.to_string())
}

#[tauri::command]
fn import_external_cbxl(
    state: State<'_, AppState>,
    tab_id: String,
    cbxl_path: String,
) -> Result<Vec<LocaleSummary>, String> {
    let source = state
        .get_source(&tab_id)
        .ok_or_else(|| "Tab not found".to_string())?;
    source
        .register_external_locale(Path::new(&cbxl_path))
        .map_err(|e| e.to_string())?;
    Ok(source.available_locales())
}

#[allow(clippy::too_many_arguments)]
#[tauri::command]
fn save_reading_progress(
    work_key: Option<String>,
    comic_id: String,
    title: String,
    path: String,
    is_live_dir: bool,
    is_legacy_cbz: Option<bool>,
    force: Option<bool>,
    progress: SavedProgress,
) -> Result<u64, String> {
    let key = work_key
        .unwrap_or_else(|| compute_work_key(&comic_id, &path, is_legacy_cbz.unwrap_or(false)));
    upsert_recent(
        RecentComicEntry {
            work_key: key,
            comic_id,
            title,
            path,
            is_live_dir,
            needs_relocate: false,
            last_opened_ts: now_unix_secs(),
            progress,
        },
        force.unwrap_or(false),
    )
}

#[tauri::command]
fn resolve_editorial_collision(
    comic_id: String,
    title: String,
    path: String,
    is_live_dir: bool,
    separate: bool,
    progress: SavedProgress,
) -> Result<CollisionResolution, String> {
    resolve_work_collision(&comic_id, &title, &path, is_live_dir, separate, progress)
}

#[tauri::command]
fn list_recent_comics() -> Vec<RecentComicEntry> {
    list_visible_recents()
}

#[derive(serde::Serialize)]
#[serde(rename_all = "camelCase")]
struct ToggleBookmarkResult {
    bookmarks: Vec<BookmarkEntry>,
    revision: u64,
}

#[tauri::command]
fn toggle_bookmark(
    work_key: Option<String>,
    comic_id: String,
    beat_index: usize,
    beat_id: Option<String>,
    label: String,
) -> Result<ToggleBookmarkResult, String> {
    let key = work_key.unwrap_or_else(|| compute_work_key(&comic_id, "", false));
    let (bookmarks, revision) = toggle_comic_bookmark(&key, beat_index, beat_id, label)?;
    Ok(ToggleBookmarkResult {
        bookmarks,
        revision,
    })
}

#[tauri::command]
fn export_comic_static(
    state: State<'_, AppState>,
    tab_id: String,
    format: String,
    output_path: String,
    rendered_pages: Vec<RenderedPagePayload>,
) -> Result<String, String> {
    let source = state
        .get_source(&tab_id)
        .ok_or_else(|| "Tab not found".to_string())?;
    let title = source.manifest().metadata.title.clone();
    let out = PathBuf::from(&output_path);

    let engine = base64::engine::general_purpose::STANDARD;
    match format.to_ascii_lowercase().as_str() {
        "cbz" => {
            let mut items = Vec::with_capacity(rendered_pages.len());
            for p in rendered_pages {
                let bytes = engine
                    .decode(p.jpeg_base64.trim())
                    .map_err(|e| format!("Invalid JPEG base64: {e}"))?;
                items.push((p.filename, bytes));
            }
            write_images_to_cbz(&items, &out).map_err(|e| e.to_string())?;
        }
        "pdf" => {
            let mut items = Vec::with_capacity(rendered_pages.len());
            for p in rendered_pages {
                let bytes = engine
                    .decode(p.jpeg_base64.trim())
                    .map_err(|e| format!("Invalid JPEG base64: {e}"))?;
                items.push((p.width, p.height, bytes));
            }
            write_jpeg_pages_to_pdf(&items, &title, &out).map_err(|e| e.to_string())?;
        }
        other => return Err(format!("Unsupported export format: {other}")),
    }
    Ok(output_path)
}

fn collect_cli_startup_files() -> Vec<String> {
    std::env::args()
        .skip(1)
        .filter(|arg| !arg.starts_with('-'))
        .filter(|arg| Path::new(arg).exists())
        .collect()
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let startup = collect_cli_startup_files();
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .manage(AppState::new(startup))
        .register_uri_scheme_protocol("cbx", |ctx, request| {
            let state = ctx.app_handle().state::<AppState>();
            protocol::handle_cbx_protocol(&state, &request)
        })
        .invoke_handler(tauri::generate_handler![
            #[cfg(target_os = "linux")]
            linux_audio::audio_output,
            #[cfg(target_os = "linux")]
            linux_audio::play_basic_effect,
            get_startup_files,
            open_comic_tab,
            reload_live_tab,
            close_comic_tab,
            load_tab_locale,
            import_external_cbxl,
            save_reading_progress,
            resolve_editorial_collision,
            list_recent_comics,
            toggle_bookmark,
            export_comic_static,
        ])
        .run(tauri::generate_context!())
        .expect("error while running CBX Reader");
}
