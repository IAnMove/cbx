//! A missing autoaudiosink can break WebKitGTK before the first frame.
//! Keep the web view out of the audio path on those installations.
use crate::session::AppState;
use cbx_core::source::ComicSource;
use std::io::Write;
use std::path::Path;
use std::process::{Command, Stdio};
use std::sync::{Mutex, OnceLock};

const PLAYER: &str = "/usr/bin/paplay";
const MAX_EFFECT_BYTES: u64 = 4 * 1024 * 1024;
static OUTPUT: OnceLock<&str> = OnceLock::new();
static EFFECT: Mutex<()> = Mutex::new(());

#[tauri::command]
pub fn audio_output() -> &'static str {
    OUTPUT.get_or_init(|| {
        // Some distributions install WebKit and the plugins without the CLI tools.
        let missing = Command::new("/usr/bin/gst-inspect-1.0")
            .args(["--exists", "autoaudiosink"])
            .output()
            .is_ok_and(|result| !result.status.success());
        if !missing {
            "web"
        } else if Path::new(PLAYER).is_file() {
            "effects"
        } else {
            "silent"
        }
    })
}

fn effect_bytes(source: &dyn ComicSource, asset: &str) -> Result<Vec<u8>, String> {
    let declared = source.timeline().beats.iter().any(|beat| {
        beat.panels.iter().any(|rp| {
            rp.panel
                .hotspots
                .iter()
                .any(|h| h.sfx.as_deref() == Some(asset))
                || rp.panel.sfx.iter().any(|s| s.src == asset)
        })
    });
    if !declared || source.asset_len(asset).map_err(|e| e.to_string())? > MAX_EFFECT_BYTES {
        return Err("Efecto no declarado o demasiado grande".into());
    }
    let bytes = source.read_asset(asset).map_err(|e| e.to_string())?;
    let wav = bytes.starts_with(b"RIFF") && bytes.get(8..12) == Some(b"WAVE");
    if bytes.len() as u64 > MAX_EFFECT_BYTES || !(wav || bytes.starts_with(b"OggS")) {
        return Err("El modo de sonido básico admite WAV y Ogg".into());
    }
    Ok(bytes)
}

#[tauri::command]
pub async fn play_basic_effect(
    state: tauri::State<'_, AppState>,
    tab_id: String,
    asset: String,
    volume: f64,
) -> Result<(), String> {
    if audio_output() != "effects" || !volume.is_finite() || !(0.0..=1.0).contains(&volume) {
        return Err("Salida de sonido básico no disponible".into());
    }
    let source = state.get_source(&tab_id).ok_or("Pestaña cerrada")?;
    tauri::async_runtime::spawn_blocking(move || {
        // Limit the fallback to one short effect. Never pass a comic's path to a player.
        let Ok(_guard) = EFFECT.try_lock() else {
            return Ok(());
        };
        let data = effect_bytes(source.as_ref().as_ref(), &asset)?;
        let level = (volume.cbrt() * 65536.0).round() as u32;
        let mut child = Command::new(PLAYER)
            .arg("--client-name=CBX Reader")
            .arg(format!("--volume={level}"))
            .stdin(Stdio::piped())
            .stdout(Stdio::null())
            .stderr(Stdio::null())
            .spawn()
            .map_err(|e| e.to_string())?;
        let sent = child
            .stdin
            .take()
            .ok_or("Sin entrada de sonido")?
            .write_all(&data);
        let status = child.wait().map_err(|e| e.to_string())?;
        if sent.is_err() || !status.success() {
            return Err("No se pudo reproducir el efecto".to_string());
        }
        Ok(())
    })
    .await
    .map_err(|e| e.to_string())?
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn only_declared_effects_can_reach_the_basic_player() {
        let path = Path::new(env!("CARGO_MANIFEST_DIR")).join("../../../examples/luz-de-noche");
        let source = cbx_core::open_comic(&path).unwrap();
        let data = effect_bytes(source.as_ref(), "assets/audio/senal.wav").unwrap();
        assert!(data.starts_with(b"RIFF"));
        assert!(effect_bytes(source.as_ref(), "assets/audio/mar.wav").is_err());
        assert!(effect_bytes(source.as_ref(), "comic.yaml").is_err());
    }
}
