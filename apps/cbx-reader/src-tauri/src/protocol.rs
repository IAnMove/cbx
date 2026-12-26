use crate::session::AppState;
use http::{Response, StatusCode};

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

pub fn parse_range_header(raw: &str, total: u64) -> Option<(u64, Option<u64>)> {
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

fn error_response(status: StatusCode, msg: &str) -> Response<Vec<u8>> {
    Response::builder()
        .status(status)
        .header("Content-Type", "text/plain; charset=utf-8")
        .body(msg.as_bytes().to_vec())
        .unwrap()
}

/// Handles `cbx://localhost/session/<tab_id>/<rel_asset_path>` with full HTTP 206 Range streaming
/// and strict zero-trust CSP headers on widget HTML documents.
pub fn handle_cbx_protocol(
    state: &AppState,
    request: &http::Request<Vec<u8>>,
) -> Response<Vec<u8>> {
    let raw_path = request.uri().path().trim_start_matches('/');
    let rest = match raw_path.strip_prefix("session/") {
        Some(r) => r,
        None => return error_response(StatusCode::NOT_FOUND, "Expected /session/<tab_id>/<asset>"),
    };
    let (tab_id, rel_encoded) = match rest.split_once('/') {
        Some(pair) => pair,
        None => return error_response(StatusCode::NOT_FOUND, "Missing asset path"),
    };
    let rel_path = percent_decode(rel_encoded);

    let Some(source) = state.get_source(tab_id) else {
        return error_response(StatusCode::NOT_FOUND, "Comic tab session not found");
    };

    let total_len = match source.asset_len(&rel_path) {
        Ok(n) => n,
        Err(e) => return error_response(StatusCode::NOT_FOUND, &e.to_string()),
    };

    let range_hdr = request.headers().get("range").and_then(|v| v.to_str().ok());

    let (start, end_opt) = range_hdr
        .and_then(|r| parse_range_header(r, total_len))
        .unwrap_or((0, None));

    let slice = match source.read_asset_range(&rel_path, start, end_opt) {
        Ok(s) => s,
        Err(e) => return error_response(StatusCode::RANGE_NOT_SATISFIABLE, &e.to_string()),
    };

    let status = if range_hdr.is_some() && slice.total_len > 0 {
        StatusCode::PARTIAL_CONTENT
    } else {
        StatusCode::OK
    };

    let mut builder = Response::builder()
        .status(status)
        .header("Content-Type", &slice.mime_type)
        .header("Accept-Ranges", "bytes")
        .header("Content-Length", slice.data.len().to_string())
        .header("Access-Control-Allow-Origin", "*")
        .header("Access-Control-Allow-Headers", "Range")
        .header(
            "Access-Control-Expose-Headers",
            "Content-Range, Content-Length, Accept-Ranges",
        )
        .header("Cache-Control", "no-store");

    if status == StatusCode::PARTIAL_CONTENT {
        builder = builder.header(
            "Content-Range",
            format!(
                "bytes {}-{}/{}",
                slice.range_start, slice.range_end, slice.total_len
            ),
        );
    }

    if rel_path.starts_with("assets/widgets/") && rel_path.ends_with(".html") {
        builder = builder.header(
            "Content-Security-Policy",
            "default-src 'none'; script-src 'self' 'unsafe-inline' cbx:; style-src 'self' 'unsafe-inline' cbx:; img-src 'self' data: blob: cbx:; media-src 'self' blob: cbx:; font-src 'self' cbx:; connect-src 'none';",
        );
    }

    builder.body(slice.data).unwrap()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_range_header_parsing() {
        assert_eq!(
            parse_range_header("bytes=0-1023", 4096),
            Some((0, Some(1023)))
        );
        assert_eq!(parse_range_header("bytes=500-", 4096), Some((500, None)));
        assert_eq!(
            parse_range_header("bytes=-100", 4096),
            Some((3996, Some(4095)))
        );
        assert_eq!(parse_range_header("items=0-5", 4096), None);
    }

    #[test]
    fn test_percent_decode() {
        assert_eq!(
            percent_decode("assets/images/page%2001.webp"),
            "assets/images/page 01.webp"
        );
    }
}
