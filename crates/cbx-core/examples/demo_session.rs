//! Prepare the same resolved reading sessions as the desktop viewer, without a server.
use cbx_core::open_comic;
use serde_json::json;
use std::collections::BTreeMap;
use std::path::Path;

fn main() -> Result<(), Box<dyn std::error::Error>> {
    for name in std::env::args().skip(1) {
        let path = Path::new(&name);
        let source = open_comic(path)?;
        let locales = source.available_locales();
        let packs = locales
            .iter()
            .map(|loc| Ok((loc.locale.clone(), source.load_locale(&loc.locale)?)))
            .collect::<Result<BTreeMap<_, _>, cbx_core::CbxError>>()?;
        let id = &source.manifest().id;
        let session = json!({
            "tabId": "demo", "path": path.file_name().unwrap().to_string_lossy(),
            "workKey": format!("demo::{id}"), "isLiveDir": false, "isLegacyCbz": false,
            "manifest": source.manifest(), "timeline": source.timeline(),
            "locales": locales
        });
        println!("{}", json!({"session":session, "locales":packs}));
    }
    Ok(())
}
