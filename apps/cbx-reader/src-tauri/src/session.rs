use crate::storage::{open_work, SavedProgress, WorkCollisionInfo};
use crate::watcher::LiveFolderWatcher;
use cbx_core::locale::LocaleSummary;
use cbx_core::models::ComicManifest;
use cbx_core::source::{open_comic, ComicSource};
use cbx_core::timeline::ResolvedTimeline;
use cbx_core::validate::{validate_source, ValidationReport};
use serde::Serialize;
use std::collections::{BTreeMap, HashMap};
use std::path::PathBuf;
use std::sync::{Arc, RwLock};
use tauri::AppHandle;

pub struct OpenTab {
    pub path: PathBuf,
    pub source: Arc<Box<dyn ComicSource>>,
    pub _watcher: Option<LiveFolderWatcher>,
}

pub struct AppState {
    pub tabs: RwLock<HashMap<String, OpenTab>>,
    pub startup_files: RwLock<Vec<String>>,
}

impl AppState {
    pub fn new(startup_files: Vec<String>) -> Self {
        Self {
            tabs: RwLock::new(HashMap::new()),
            startup_files: RwLock::new(startup_files),
        }
    }

    pub fn get_source(&self, tab_id: &str) -> Option<Arc<Box<dyn ComicSource>>> {
        self.tabs
            .read()
            .ok()
            .and_then(|m| m.get(tab_id).map(|t| Arc::clone(&t.source)))
    }
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct TabSessionDto {
    pub tab_id: String,
    pub work_key: String,
    pub path: String,
    pub is_live_dir: bool,
    pub is_legacy_cbz: bool,
    pub manifest: ComicManifest,
    pub timeline: ResolvedTimeline,
    pub locales: Vec<LocaleSummary>,
    pub validation: ValidationReport,
    pub saved_progress: Option<SavedProgress>,
    pub progress_revision: u64,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub collision: Option<WorkCollisionInfo>,
}

pub fn open_tab_internal(
    app: &AppHandle,
    state: &AppState,
    path_str: &str,
    existing_tab_id: Option<String>,
) -> Result<TabSessionDto, String> {
    let path = PathBuf::from(path_str);
    let source_box = open_comic(&path).map_err(|e| e.to_string())?;

    // On hot-reload of an existing tab, carry over any imported external .cbxl packs
    if let Some(ref tid) = existing_tab_id {
        if let Some(prev_source) = state.get_source(tid) {
            for loc in prev_source.available_locales() {
                if loc.external {
                    if let Some(src_path) = loc.source_path {
                        let _ =
                            source_box.register_external_locale(std::path::Path::new(&src_path));
                    }
                }
            }
        }
    }

    let validation = validate_source(source_box.as_ref());
    let manifest = source_box.manifest().clone();
    let timeline = source_box.timeline().clone();
    let locales = source_box.available_locales();
    let is_live_dir = source_box.is_live_dir();
    let is_legacy_cbz = source_box.is_legacy_cbz();

    let is_reload = existing_tab_id.is_some();
    let tab_id = existing_tab_id.unwrap_or_else(|| uuid::Uuid::new_v4().to_string());

    let default_progress = SavedProgress {
        beat_index: 0,
        beat_id: timeline.beats.first().map(|b| b.id.clone()),
        page_index: 0,
        current_step: 0,
        view_mode: manifest.reading.default_view,
        locale: manifest.reading.default_locale.clone(),
        secondary_locale: locales
            .iter()
            .find(|l| l.locale != manifest.reading.default_locale)
            .map(|l| l.locale.clone()),
        secondary_locale_explicit: false,
        narrative_state: manifest.initial_state.clone(),
        revealed_hotspots: Vec::new(),
        revealed_balloons: Vec::new(),
        popup_state: BTreeMap::new(),
        history: Vec::new(),
        scroll_ratio: 0.0,
        bookmarks: Vec::new(),
        total_beats: timeline.beats.len(),
        revision: 1,
    };

    let open_res = open_work(
        &manifest.id,
        &manifest.metadata.title,
        path_str,
        is_live_dir,
        is_legacy_cbz,
        default_progress,
    )?;

    if let Ok(mut guard) = state.tabs.write() {
        // Reuse the live watcher on hot-reload so we never drop filesystem notifications or churn threads
        let existing_watcher = if is_reload {
            guard.remove(&tab_id).and_then(|old| old._watcher)
        } else {
            None
        };
        let watcher = if is_live_dir {
            existing_watcher
                .or_else(|| LiveFolderWatcher::start(app.clone(), tab_id.clone(), &path).ok())
        } else {
            None
        };
        guard.insert(
            tab_id.clone(),
            OpenTab {
                path,
                source: Arc::new(source_box),
                _watcher: watcher,
            },
        );
    }

    Ok(TabSessionDto {
        tab_id,
        work_key: open_res.work_key,
        path: path_str.to_string(),
        is_live_dir,
        is_legacy_cbz,
        manifest,
        timeline,
        locales,
        validation,
        saved_progress: open_res.saved_progress,
        progress_revision: open_res.effective_revision,
        collision: open_res.collision,
    })
}
