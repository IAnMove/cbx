use notify::{Config, Event, RecommendedWatcher, RecursiveMode, Watcher};
use serde::Serialize;
use std::path::Path;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex};
use std::thread::JoinHandle;
use std::time::{Duration, Instant};
use tauri::{AppHandle, Emitter};

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct HotReloadPayload {
    pub tab_id: String,
    pub changed_paths: Vec<String>,
}

fn is_ignored_temp_path(path: &Path) -> bool {
    let Some(name) = path.file_name().and_then(|n| n.to_str()) else {
        return false;
    };
    name.starts_with('.')
        || name.ends_with(".tmp")
        || name.ends_with(".bak")
        || name.ends_with(".swp")
        || name.ends_with('~')
}

pub struct LiveFolderWatcher {
    _watcher: RecommendedWatcher,
    shutdown: Arc<AtomicBool>,
    flusher_handle: Option<JoinHandle<()>>,
}

impl Drop for LiveFolderWatcher {
    fn drop(&mut self) {
        self.shutdown.store(true, Ordering::Release);
        if let Some(handle) = self.flusher_handle.take() {
            let _ = handle.join();
        }
    }
}

impl LiveFolderWatcher {
    /// Uses trailing-edge debouncing: collects all non-temp filesystem writes until 250ms
    /// of quiescence so multi-file saves emit a single complete hot-reload revision.
    pub fn start(app: AppHandle, tab_id: String, dir: &Path) -> Result<Self, String> {
        Self::start_with_sink(
            dir,
            Duration::from_millis(250),
            Arc::new(move |changed_paths| {
                let _ = app.emit(
                    "cbx:hot-reload",
                    HotReloadPayload {
                        tab_id: tab_id.clone(),
                        changed_paths,
                    },
                );
            }),
        )
    }

    fn start_with_sink(
        dir: &Path,
        debounce: Duration,
        on_flush: Arc<dyn Fn(Vec<String>) + Send + Sync>,
    ) -> Result<Self, String> {
        let pending: Arc<Mutex<(Option<Instant>, Vec<String>)>> =
            Arc::new(Mutex::new((None, Vec::new())));
        let shutdown = Arc::new(AtomicBool::new(false));

        let pending_flusher = Arc::clone(&pending);
        let shutdown_flusher = Arc::clone(&shutdown);
        let poll_interval = Duration::from_millis(25);

        let flusher_handle = std::thread::spawn(move || {
            while !shutdown_flusher.load(Ordering::Acquire) {
                std::thread::sleep(poll_interval);
                if shutdown_flusher.load(Ordering::Acquire) {
                    break;
                }
                let emit_paths = {
                    let Ok(mut guard) = pending_flusher.lock() else {
                        break;
                    };
                    if let Some(last_ts) = guard.0 {
                        if last_ts.elapsed() >= debounce {
                            guard.0 = None;
                            let paths = std::mem::take(&mut guard.1);
                            Some(paths)
                        } else {
                            None
                        }
                    } else {
                        None
                    }
                };
                if let Some(mut changed_paths) = emit_paths {
                    changed_paths.sort();
                    changed_paths.dedup();
                    if !changed_paths.is_empty() && !shutdown_flusher.load(Ordering::Acquire) {
                        on_flush(changed_paths);
                    }
                }
            }
        });

        let shutdown_cb = Arc::clone(&shutdown);
        let mut watcher = RecommendedWatcher::new(
            move |res: notify::Result<Event>| {
                if shutdown_cb.load(Ordering::Acquire) {
                    return;
                }
                if let Ok(event) = res {
                    if event.kind.is_access() {
                        return;
                    }
                    let valid_paths: Vec<String> = event
                        .paths
                        .into_iter()
                        .filter(|p| !is_ignored_temp_path(p))
                        .map(|p| p.display().to_string())
                        .collect();
                    if valid_paths.is_empty() {
                        return;
                    }
                    if let Ok(mut guard) = pending.lock() {
                        guard.0 = Some(Instant::now());
                        guard.1.extend(valid_paths);
                    }
                }
            },
            Config::default(),
        )
        .map_err(|e| format!("Failed to initialize watcher: {e}"))?;

        if let Err(e) = watcher.watch(dir, RecursiveMode::Recursive) {
            shutdown.store(true, Ordering::Release);
            let _ = flusher_handle.join();
            return Err(format!("Failed to watch directory {}: {e}", dir.display()));
        }

        Ok(Self {
            _watcher: watcher,
            shutdown,
            flusher_handle: Some(flusher_handle),
        })
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::sync::atomic::AtomicUsize;

    #[test]
    fn test_watcher_shutdown_on_drop_and_trailing_debounce() {
        let dir = std::env::temp_dir().join(format!(
            "cbx_watcher_test_{}_{}",
            std::process::id(),
            std::time::SystemTime::now()
                .duration_since(std::time::UNIX_EPOCH)
                .unwrap_or_default()
                .as_nanos()
        ));
        std::fs::create_dir_all(&dir).unwrap();

        // 1) 20 create/drop cycles must cleanly shut down every flusher thread without leaking
        for _ in 0..20 {
            let watcher = LiveFolderWatcher::start_with_sink(
                &dir,
                Duration::from_millis(80),
                Arc::new(|_| {}),
            )
            .expect("watcher should start");
            drop(watcher);
        }

        // 2) Burst of writes coalesces into a single trailing-edge flush and ignores temp files
        let flush_count = Arc::new(AtomicUsize::new(0));
        let received = Arc::new(Mutex::new(Vec::<String>::new()));
        let fc = Arc::clone(&flush_count);
        let rec = Arc::clone(&received);
        let watcher = LiveFolderWatcher::start_with_sink(
            &dir,
            Duration::from_millis(120),
            Arc::new(move |paths| {
                fc.fetch_add(1, Ordering::SeqCst);
                rec.lock().unwrap().extend(paths);
            }),
        )
        .expect("watcher should start");

        std::fs::write(dir.join(".hidden.tmp"), b"ignored").unwrap();
        std::fs::write(dir.join("scene.yaml"), b"v1").unwrap();
        std::thread::sleep(Duration::from_millis(30));
        std::fs::write(dir.join("scene.yaml"), b"v2").unwrap();
        std::thread::sleep(Duration::from_millis(30));
        std::fs::write(dir.join("es.json"), b"{}").unwrap();

        std::thread::sleep(Duration::from_millis(320));
        drop(watcher);

        assert_eq!(
            flush_count.load(Ordering::SeqCst),
            1,
            "Burst of rapid writes should coalesce into a single flush"
        );
        let paths = received.lock().unwrap();
        assert!(
            paths.iter().all(|p| !p.ends_with(".hidden.tmp")),
            "Temp files should be ignored"
        );
        let _ = std::fs::remove_dir_all(&dir);
    }
}
