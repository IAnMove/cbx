use cbx_core::source::{guess_mime_type, open_comic, validate_safe_rel_path};
use cbx_core::validate::validate_source;
use std::io::Cursor;
use std::path::{Path, PathBuf};
use tiny_http::{Header, Response, Server, StatusCode};

fn percent_decode(input: &str) -> String {
    let bytes = input.as_bytes();
    let mut out = Vec::with_capacity(bytes.len());
    let mut i = 0;
    while i < bytes.len() {
        if bytes[i] == b'%' && i + 2 < bytes.len() {
            if let Ok(hex) = std::str::from_utf8(&bytes[i + 1..i + 3]) {
                if let Ok(val) = u8::from_str_radix(hex, 16) {
                    out.push(val);
                    i += 3;
                    continue;
                }
            }
        }
        out.push(bytes[i]);
        i += 1;
    }
    String::from_utf8_lossy(&out).into_owned()
}

fn resolve_ui_root(explicit: Option<PathBuf>) -> Result<PathBuf, String> {
    if let Some(dir) = explicit {
        if dir.join("index.html").is_file() {
            return Ok(dir);
        }
        return Err(format!(
            "UI directory '{}' does not contain index.html",
            dir.display()
        ));
    }

    let mut candidates: Vec<PathBuf> = vec![PathBuf::from("apps/cbx-reader/ui")];
    if let Ok(exe) = std::env::current_exe() {
        let mut cur = exe.parent();
        while let Some(dir) = cur {
            candidates.push(dir.join("ui"));
            candidates.push(dir.join("apps/cbx-reader/ui"));
            cur = dir.parent();
        }
    }
    candidates.push(Path::new(env!("CARGO_MANIFEST_DIR")).join("../../apps/cbx-reader/ui"));

    for cand in candidates {
        if cand.join("index.html").is_file() {
            return Ok(cand);
        }
    }
    Err("Could not locate Reader UI assets (pass --ui-dir <path>)".to_string())
}

fn parse_range_header(raw: &str, total: u64) -> Option<(u64, Option<u64>)> {
    let trimmed = raw.trim().strip_prefix("bytes=")?;
    let first = trimmed.split(',').next()?.trim();
    let (start_s, end_s) = first.split_once('-')?;
    if start_s.is_empty() {
        let suffix: u64 = end_s.parse().ok()?;
        let start = total.saturating_sub(suffix);
        return Some((start, Some(total.saturating_sub(1))));
    }
    let start: u64 = start_s.parse().ok()?;
    let end = if end_s.is_empty() {
        None
    } else {
        Some(end_s.parse::<u64>().ok()?)
    };
    Some((start, end))
}

fn header(name: &str, value: &str) -> Header {
    Header::from_bytes(name.as_bytes(), value.as_bytes()).expect("valid HTTP header")
}

pub fn run_serve(comic_path: &Path, port: u16, ui_dir: Option<PathBuf>) -> Result<(), String> {
    let ui_root = resolve_ui_root(ui_dir)?;
    // Verify comic opens cleanly before binding the server
    let _ = open_comic(comic_path).map_err(|e| format!("Failed to open comic: {e}"))?;

    let addr = format!("127.0.0.1:{port}");
    let server = Server::http(&addr).map_err(|e| format!("Failed to bind {addr}: {e}"))?;
    println!("CBX local preview server listening on http://{addr}");
    println!("Serving comic: {}", comic_path.display());

    for request in server.incoming_requests() {
        let url_path = request.url().split('?').next().unwrap_or("/");
        // Re-open on live dir so edits hot-reload on refresh
        let source = match open_comic(comic_path) {
            Ok(s) => s,
            Err(e) => {
                let _ = request.respond(
                    Response::from_string(format!("Failed to load comic: {e}"))
                        .with_status_code(StatusCode(500)),
                );
                continue;
            }
        };

        if url_path == "/api/session" {
            let validation = validate_source(source.as_ref());
            let payload = serde_json::json!({
                "tabId": "local-serve",
                "path": comic_path.display().to_string(),
                "isLiveDir": source.is_live_dir(),
                "isLegacyCbz": source.is_legacy_cbz(),
                "manifest": source.manifest(),
                "timeline": source.timeline(),
                "locales": source.available_locales(),
                "validation": validation,
            });
            let resp = Response::from_string(payload.to_string())
                .with_header(header("Content-Type", "application/json; charset=utf-8"))
                .with_header(header("Cache-Control", "no-store"));
            let _ = request.respond(resp);
            continue;
        }

        if let Some(locale_raw) = url_path.strip_prefix("/api/locale/") {
            let locale_id = percent_decode(locale_raw);
            match source.load_locale(&locale_id) {
                Ok(pack) => {
                    let body = serde_json::to_string(&pack).unwrap_or_default();
                    let resp = Response::from_string(body)
                        .with_header(header("Content-Type", "application/json; charset=utf-8"))
                        .with_header(header("Cache-Control", "no-store"));
                    let _ = request.respond(resp);
                }
                Err(e) => {
                    let _ = request.respond(
                        Response::from_string(e.to_string()).with_status_code(StatusCode(404)),
                    );
                }
            }
            continue;
        }

        if let Some(rel) = url_path.strip_prefix("/cbx-asset/") {
            let decoded = percent_decode(rel);
            let range_hdr = request
                .headers()
                .iter()
                .find(|h| h.field.equiv("Range"))
                .map(|h| h.value.as_str().to_string());

            let total_len = match source.asset_len(&decoded) {
                Ok(n) => n,
                Err(e) => {
                    let _ = request.respond(
                        Response::from_string(e.to_string()).with_status_code(StatusCode(404)),
                    );
                    continue;
                }
            };

            let (start, end_opt) = range_hdr
                .as_deref()
                .and_then(|r| parse_range_header(r, total_len))
                .unwrap_or((0, None));

            match source.read_asset_range(&decoded, start, end_opt) {
                Ok(slice) => {
                    let len = slice.data.len();
                    let status = if range_hdr.is_some() && slice.total_len > 0 {
                        StatusCode(206)
                    } else {
                        StatusCode(200)
                    };
                    let mut resp = Response::new(
                        status,
                        vec![
                            header("Content-Type", &slice.mime_type),
                            header("Accept-Ranges", "bytes"),
                            header("Access-Control-Allow-Origin", "*"),
                            header(
                                "Access-Control-Expose-Headers",
                                "Content-Range, Content-Length, Accept-Ranges",
                            ),
                            header("Cache-Control", "no-store"),
                        ],
                        Cursor::new(slice.data),
                        Some(len),
                        None,
                    );
                    if status.0 == 206 {
                        resp.add_header(header(
                            "Content-Range",
                            &format!(
                                "bytes {}-{}/{}",
                                slice.range_start, slice.range_end, slice.total_len
                            ),
                        ));
                    }
                    if decoded.starts_with("assets/widgets/") && decoded.ends_with(".html") {
                        resp.add_header(header(
                            "Content-Security-Policy",
                            "default-src 'none'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; media-src 'self' blob:; font-src 'self'; connect-src 'none';",
                        ));
                    }
                    let _ = request.respond(resp);
                }
                Err(e) => {
                    let _ = request.respond(
                        Response::from_string(e.to_string()).with_status_code(StatusCode(416)),
                    );
                }
            }
            continue;
        }

        // Serve static Reader UI files
        let rel_ui = if url_path == "/" {
            "index.html".to_string()
        } else {
            percent_decode(url_path.trim_start_matches('/'))
        };
        if validate_safe_rel_path(&rel_ui).is_err() {
            let _ = request
                .respond(Response::from_string("Forbidden").with_status_code(StatusCode(403)));
            continue;
        }
        let ui_file = ui_root.join(&rel_ui);
        match std::fs::read(&ui_file) {
            Ok(bytes) => {
                let mime = guess_mime_type(&rel_ui);
                let resp = Response::from_data(bytes)
                    .with_header(header("Content-Type", &mime))
                    .with_header(header("Cache-Control", "no-store"));
                let _ = request.respond(resp);
            }
            Err(_) => {
                let _ = request
                    .respond(Response::from_string("Not Found").with_status_code(StatusCode(404)));
            }
        }
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_server_percent_decode_and_ui_root_resolution() {
        assert_eq!(
            percent_decode("assets/images/p%C3%A1gina%20%281%29.webp"),
            "assets/images/página (1).webp"
        );
        let ui = resolve_ui_root(None).expect("UI root should resolve independently of CWD");
        assert!(ui.join("index.html").is_file());
    }
}
