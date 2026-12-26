pub mod error;
pub mod export;
pub mod locale;
pub mod models;
pub mod pack;
pub mod source;
pub mod state;
pub mod templates;
pub mod timeline;
pub mod validate;

pub use error::{CbxError, Result};
pub use locale::{validate_locale_pack, LocalePack, LocaleSummary, LocalizedEntry};
pub use models::*;
pub use pack::{
    convert_cbz_to_cbx, pack_directory_to_cbx, pack_locale_to_cbxl, unpack_cbx_to_dir,
    unpack_cbx_to_dir_with_options,
};
pub use source::{
    open_comic, validate_safe_rel_path, AssetSlice, CbxZipSource, ComicSource, LegacyCbzSource,
    LiveDirSource, LocaleFileStatus,
};
pub use state::{apply_actions, evaluate_condition};
pub use templates::{resolve_template_slots, ResolvedFrame};
pub use timeline::{
    ResolvedAudioTrack, ResolvedBeat, ResolvedPage, ResolvedPanel, ResolvedTimeline,
};
pub use validate::{validate_source, ValidationIssue, ValidationReport};

#[cfg(test)]
mod tests {
    use super::*;
    use std::collections::BTreeMap;
    use std::io::Write;
    use tempfile::TempDir;
    use zip::write::SimpleFileOptions;
    use zip::{CompressionMethod, ZipWriter};

    fn create_sample_live_dir(use_yaml: bool) -> TempDir {
        let dir = TempDir::new().unwrap();
        std::fs::create_dir_all(dir.path().join("locales")).unwrap();
        std::fs::create_dir_all(dir.path().join("assets/images")).unwrap();
        std::fs::create_dir_all(dir.path().join("assets/video")).unwrap();
        std::fs::create_dir_all(dir.path().join("assets/audio")).unwrap();
        std::fs::create_dir_all(dir.path().join("assets/widgets/lock")).unwrap();

        std::fs::write(dir.path().join("assets/images/p1.svg"), b"<svg/>").unwrap();
        std::fs::write(dir.path().join("assets/images/p1_sketch.svg"), b"<svg/>").unwrap();
        std::fs::write(
            dir.path().join("assets/images/poster.webp"),
            b"WEBP_POSTER_DATA",
        )
        .unwrap();
        std::fs::write(dir.path().join("assets/images/cover.webp"), b"WEBP_COVER").unwrap();
        std::fs::write(
            dir.path().join("assets/images/flap_open.webp"),
            b"FLAP_OPEN",
        )
        .unwrap();
        std::fs::write(
            dir.path().join("assets/video/neon.webm"),
            b"0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ",
        )
        .unwrap();
        std::fs::write(dir.path().join("assets/audio/rain.ogg"), b"OGG_RAIN_BYTES").unwrap();
        std::fs::write(
            dir.path().join("assets/widgets/lock/index.html"),
            b"<html><body>lock</body></html>",
        )
        .unwrap();

        let locale_es = r#"{
          "cbxLocaleVersion": "1.0",
          "comicId": "org.cbx.test.sample",
          "locale": "es",
          "label": "Español",
          "strings": {
            "p1.b1": "Hola lluvia",
            "p1.b2": "Secreto del testigo",
            "choice.go": "Entrar"
          }
        }"#;
        std::fs::write(dir.path().join("locales/es.json"), locale_es).unwrap();

        let manifest_json = r##"{
          "cbxVersion": "1.0",
          "id": "org.cbx.test.sample",
          "metadata": {
            "title": "Sample CBX",
            "coverAsset": "assets/images/cover.webp"
          },
          "reading": {
            "direction": "ltr",
            "defaultView": "stage",
            "defaultLocale": "es",
            "locales": ["es"]
          },
          "initialState": {
            "has_key": false,
            "score": 1
          },
          "audioTracks": [
            {
              "id": "rain",
              "src": "assets/audio/rain.ogg",
              "kind": "ambient",
              "loop": true,
              "volume": 0.6,
              "range": { "from": "s1_p1", "to": "pg1" }
            }
          ],
          "scenes": [
            {
              "id": "s1",
              "atmosphere": { "ambilight": "#0f172a", "particles": "rain" },
              "panels": [
                {
                  "id": "s1_p1",
                  "aspectRatio": "16:9",
                  "layers": [
                    {
                      "id": "bg",
                      "type": "image",
                      "src": "assets/images/p1.svg",
                      "altSrc": { "sketch": "assets/images/p1_sketch.svg" },
                      "parallaxDepth": -0.2
                    },
                    {
                      "id": "vid",
                      "type": "video",
                      "src": "assets/video/neon.webm",
                      "poster": "assets/images/poster.webp",
                      "playback": "scrub",
                      "scrubAxis": "x"
                    },
                    {
                      "id": "pop",
                      "type": "interactive_popup",
                      "mechanic": "flap",
                      "src": "assets/images/cover.webp",
                      "openSrc": "assets/images/flap_open.webp"
                    },
                    {
                      "id": "wid",
                      "type": "widget",
                      "entry": "assets/widgets/lock/index.html",
                      "poster": "assets/images/poster.webp",
                      "allowedStateKeys": ["has_key"],
                      "params": { "code": "2049" }
                    }
                  ],
                  "hotspots": [
                    {
                      "id": "hs1",
                      "shape": "rect",
                      "rect": { "x": 10, "y": 20, "w": 30, "h": 50 },
                      "visual": "glow",
                      "actions": [{ "type": "set", "var": "has_key", "value": true }]
                    }
                  ],
                  "balloons": [
                    {
                      "id": "b1",
                      "textKey": "p1.b1",
                      "kind": "speech",
                      "rect": { "x": 5, "y": 5, "w": 40, "h": 20 },
                      "trigger": "immediate"
                    },
                    {
                      "id": "b2",
                      "textKey": "p1.b2",
                      "kind": "whisper",
                      "rect": { "x": 50, "y": 10, "w": 40, "h": 20 },
                      "trigger": "hotspot",
                      "hotspotId": "hs1"
                    }
                  ],
                  "choices": {
                    "options": [
                      {
                        "id": "o1",
                        "labelKey": "choice.go",
                        "goto": "pg1_v1"
                      }
                    ]
                  }
                }
              ]
            }
          ],
          "pages": [
            {
              "id": "pg1",
              "template": "manga-4-diagonal",
              "panels": [
                {
                  "id": "pg1_v1",
                  "slot": 0,
                  "image": "assets/images/p1.svg"
                }
              ]
            }
          ]
        }"##;

        if use_yaml {
            let val: ComicManifest = serde_json::from_str(manifest_json).unwrap();
            let yaml = serde_yaml::to_string(&val).unwrap();
            std::fs::write(dir.path().join("comic.yaml"), yaml).unwrap();
        } else {
            std::fs::write(dir.path().join("comic.json"), manifest_json).unwrap();
        }
        dir
    }

    #[test]
    fn test_yaml_pack_magic_bytes_and_o1_range_streaming() {
        let dir = create_sample_live_dir(true);
        let out_dir = TempDir::new().unwrap();
        let cbx_path = out_dir.path().join("sample.cbx");

        let report = pack_directory_to_cbx(dir.path(), &cbx_path).unwrap();
        assert!(report.is_valid(), "Errors: {:?}", report.errors);

        // Verify EPUB-style ZIP magic bytes at offset 30..61
        let raw = std::fs::read(&cbx_path).unwrap();
        assert_eq!(&raw[30..38], b"mimetype");
        assert_eq!(&raw[38..61], b"application/vnd.cbx+zip");

        // Open packed .cbx and test O(1) partial range read on Stored video
        let src = CbxZipSource::open(&cbx_path).unwrap();
        let slice = src
            .read_asset_range("assets/video/neon.webm", 10, Some(15))
            .unwrap();
        assert!(slice.is_partial);
        assert_eq!(slice.data, b"ABCDEF");
        assert_eq!(slice.total_len, 36);
        assert_eq!(slice.mime_type, "video/webm");
        assert_eq!(src.timeline().beats.len(), 2);
        assert_eq!(src.timeline().audio_tracks[0].start_beat, 0);
        assert_eq!(src.timeline().audio_tracks[0].end_beat, 1);
    }

    #[test]
    fn test_sidecar_cbxl_autodiscovery() {
        let dir = create_sample_live_dir(false);
        let out_dir = TempDir::new().unwrap();
        let cbx_path = out_dir.path().join("comic.cbx");
        pack_directory_to_cbx(dir.path(), &cbx_path).unwrap();

        let fr_json = out_dir.path().join("fr.json");
        std::fs::write(
            &fr_json,
            r#"{
              "cbxLocaleVersion": "1.0",
              "comicId": "org.cbx.test.sample",
              "locale": "fr",
              "label": "Français",
              "strings": { "p1.b1": "Bonjour pluie" }
            }"#,
        )
        .unwrap();
        let cbxl_path = out_dir.path().join("comic.fr.cbxl");
        pack_locale_to_cbxl(&fr_json, &cbxl_path).unwrap();

        let src = CbxZipSource::open(&cbx_path).unwrap();
        let locales = src.available_locales();
        assert!(locales.iter().any(|l| l.locale == "fr" && l.external));
        let fr = src.load_locale("fr").unwrap();
        assert_eq!(fr.strings.get("p1.b1").unwrap().text(), "Bonjour pluie");
    }

    #[test]
    fn test_legacy_cbz_natural_sort() {
        let tmp = TempDir::new().unwrap();
        let cbz_path = tmp.path().join("retro.cbz");
        let file = std::fs::File::create(&cbz_path).unwrap();
        let mut zip = ZipWriter::new(file);
        let opts = SimpleFileOptions::default().compression_method(CompressionMethod::Stored);
        zip.start_file("p10.png", opts).unwrap();
        zip.write_all(b"PAGE10").unwrap();
        zip.start_file("p2.png", opts).unwrap();
        zip.write_all(b"PAGE2").unwrap();
        zip.finish().unwrap();

        let src = open_comic(&cbz_path).unwrap();
        assert!(src.is_legacy_cbz());
        let pages = src.manifest().pages.as_ref().unwrap();
        assert_eq!(pages.len(), 2);
        let first_img = pages[0].panels[0].image.as_deref().unwrap();
        let second_img = pages[1].panels[0].image.as_deref().unwrap();
        assert_eq!(src.read_asset(first_img).unwrap(), b"PAGE2");
        assert_eq!(src.read_asset(second_img).unwrap(), b"PAGE10");
    }

    #[test]
    fn test_unsafe_paths_rejected() {
        assert!(validate_safe_rel_path("../secret.txt").is_err());
        assert!(validate_safe_rel_path("/etc/passwd").is_err());
        assert!(validate_safe_rel_path("https://evil.com/x.png").is_err());
        assert!(validate_safe_rel_path("assets\\evil.png").is_err());
        assert!(validate_safe_rel_path("assets/.hidden").is_err());
        assert!(validate_safe_rel_path("assets/images/p01.webp").is_ok());
    }

    #[test]
    fn test_state_conditions_and_actions() {
        let mut st = BTreeMap::new();
        st.insert("has_key".to_string(), StateValue::Bool(false));
        st.insert("trust".to_string(), StateValue::Number(1.0));

        apply_actions(
            &[
                StateAction {
                    action_type: ActionType::Toggle,
                    var: "has_key".to_string(),
                    value: None,
                },
                StateAction {
                    action_type: ActionType::Add,
                    var: "trust".to_string(),
                    value: Some(StateValue::Number(2.0)),
                },
            ],
            &mut st,
        );

        let cond = ConditionExpr::All(ConditionAll {
            all: vec![
                ConditionExpr::Comparison(ConditionComparison {
                    var: "has_key".to_string(),
                    op: ComparisonOp::Eq,
                    value: StateValue::Bool(true),
                }),
                ConditionExpr::Comparison(ConditionComparison {
                    var: "trust".to_string(),
                    op: ComparisonOp::Gte,
                    value: StateValue::Number(3.0),
                }),
            ],
        });
        assert!(evaluate_condition(&cond, &st));

        // Unknown fields inside untagged ConditionExpr or DetailedLocalizedEntry must fail deserialization
        assert!(serde_json::from_str::<ConditionExpr>(
            r#"{"var":"has_key","op":"eq","value":true,"typoField":1}"#
        )
        .is_err());
        assert!(
            serde_json::from_str::<LocalizedEntry>(r#"{"text":"Hola","fontScale":1.2}"#).is_err()
        );
    }

    #[test]
    fn test_export_pdf_and_cbz() {
        let tmp = TempDir::new().unwrap();
        let pdf_path = tmp.path().join("out.pdf");
        let fake_jpeg = vec![
            0xFF, 0xD8, 0xFF, 0xE0, 0x00, 0x10, 0x4A, 0x46, 0x49, 0x46, 0xFF, 0xD9,
        ];
        export::write_jpeg_pages_to_pdf(
            &[
                (800, 1200, fake_jpeg.clone()),
                (800, 1200, fake_jpeg.clone()),
            ],
            "Neon Rain",
            &pdf_path,
        )
        .unwrap();
        let bytes = std::fs::read(&pdf_path).unwrap();
        assert!(bytes.starts_with(b"%PDF-1.4\n"));
        assert!(bytes.ends_with(b"%%EOF\n"));

        let cbz_path = tmp.path().join("out.cbz");
        export::write_images_to_cbz(&[("001.jpg".to_string(), fake_jpeg)], &cbz_path).unwrap();
        assert!(cbz_path.is_file());
    }

    #[test]
    fn test_cbz_content_identity_distinct_and_rename_stable() {
        let tmp = TempDir::new().unwrap();
        std::fs::create_dir_all(tmp.path().join("A")).unwrap();
        std::fs::create_dir_all(tmp.path().join("B")).unwrap();
        let make_cbz = |p: &std::path::Path, count: usize| {
            let f = std::fs::File::create(p).unwrap();
            let mut zip = ZipWriter::new(f);
            let opts = SimpleFileOptions::default().compression_method(CompressionMethod::Stored);
            for i in 1..=count {
                zip.start_file(format!("p{i}.png"), opts).unwrap();
                zip.write_all(format!("DATA_{count}_{i}").as_bytes())
                    .unwrap();
            }
            zip.finish().unwrap();
        };
        let a = tmp.path().join("A/001.cbz");
        let b = tmp.path().join("B/001.cbz");
        make_cbz(&a, 4);
        make_cbz(&b, 6);

        let id_a = open_comic(&a).unwrap().manifest().id.clone();
        let id_b = open_comic(&b).unwrap().manifest().id.clone();
        assert_ne!(
            id_a, id_b,
            "Distinct CBZ archives named 001.cbz must have distinct IDs"
        );

        let a_renamed = tmp.path().join("A/renamed_issue.cbz");
        std::fs::rename(&a, &a_renamed).unwrap();
        let id_a2 = open_comic(&a_renamed).unwrap().manifest().id.clone();
        assert_eq!(
            id_a, id_a2,
            "Renaming CBZ must keep the exact same content ID"
        );
    }

    #[test]
    fn test_external_cbxl_rejects_wrong_comic_id_without_clobbering() {
        let dir = create_sample_live_dir(false);
        let out_dir = TempDir::new().unwrap();
        let cbx_path = out_dir.path().join("comic.cbx");
        pack_directory_to_cbx(dir.path(), &cbx_path).unwrap();

        let good_fr = out_dir.path().join("good_fr.json");
        std::fs::write(
            &good_fr,
            r#"{
              "cbxLocaleVersion": "1.0",
              "comicId": "org.cbx.test.sample",
              "locale": "fr",
              "label": "Français",
              "strings": { "p1.b1": "Original FR" }
            }"#,
        )
        .unwrap();
        let good_cbxl = out_dir.path().join("comic.fr.cbxl");
        pack_locale_to_cbxl(&good_fr, &good_cbxl).unwrap();

        let wrong_fr = out_dir.path().join("wrong_fr.json");
        std::fs::write(
            &wrong_fr,
            r#"{
              "cbxLocaleVersion": "1.0",
              "comicId": "org.cbx.other.comic",
              "locale": "fr",
              "label": "Wrong FR",
              "strings": { "p1.b1": "Hijacked FR" }
            }"#,
        )
        .unwrap();
        let wrong_cbxl = out_dir.path().join("wrong.fr.cbxl");
        pack_locale_to_cbxl(&wrong_fr, &wrong_cbxl).unwrap();

        let src = CbxZipSource::open(&cbx_path).unwrap();
        assert_eq!(
            src.load_locale("fr").unwrap().strings["p1.b1"].text(),
            "Original FR"
        );
        assert!(src.register_external_locale(&wrong_cbxl).is_err());
        assert_eq!(
            src.load_locale("fr").unwrap().strings["p1.b1"].text(),
            "Original FR"
        );
    }

    #[test]
    fn test_shared_state_parity_fixture() {
        let fixture_path = std::path::Path::new(env!("CARGO_MANIFEST_DIR"))
            .join("../../qa/state_parity_cases.json");
        let raw =
            std::fs::read_to_string(&fixture_path).expect("qa/state_parity_cases.json must exist");
        let parsed: serde_json::Value = serde_json::from_str(&raw).unwrap();
        let cases = parsed["cases"].as_array().unwrap();
        assert!(!cases.is_empty());
        for case in cases {
            let name = case["name"].as_str().unwrap();
            let mut st: BTreeMap<String, StateValue> =
                serde_json::from_value(case["initialState"].clone()).unwrap();
            let actions: Vec<StateAction> =
                serde_json::from_value(case["actions"].clone()).unwrap();
            let cond: ConditionExpr = serde_json::from_value(case["condition"].clone()).unwrap();
            let expected = case["expectedCondition"].as_bool().unwrap();
            apply_actions(&actions, &mut st);
            assert_eq!(
                evaluate_condition(&cond, &st),
                expected,
                "Parity case failed in Rust: {name}"
            );
        }
    }

    #[test]
    fn test_inventory_excludes_drafts_in_widgets_thumbs_and_cbxl() {
        let dir = create_sample_live_dir(false);
        std::fs::write(dir.path().join("assets/widgets/lock/notas.txt"), b"draft").unwrap();
        std::fs::write(
            dir.path().join("assets/widgets/lock/helper.js"),
            b"console.log(1);",
        )
        .unwrap();
        std::fs::create_dir_all(dir.path().join("thumbs")).unwrap();
        std::fs::write(dir.path().join("thumbs/portada.psd"), b"PSD_RAW").unwrap();
        std::fs::write(dir.path().join("thumbs/cover.webp"), b"WEBP_OK").unwrap();

        let out_dir = TempDir::new().unwrap();
        let cbx_path = out_dir.path().join("clean.cbx");
        pack_directory_to_cbx(dir.path(), &cbx_path).unwrap();

        let f = std::fs::File::open(&cbx_path).unwrap();
        let z = zip::ZipArchive::new(f).unwrap();
        let names: Vec<String> = (0..z.len())
            .map(|i| z.name_for_index(i).unwrap().to_string())
            .collect();
        assert!(!names.iter().any(|n| n.ends_with("notas.txt")));
        assert!(!names.iter().any(|n| n.ends_with("portada.psd")));
        assert!(names.contains(&"assets/widgets/lock/helper.js".to_string()));
        assert!(names.contains(&"thumbs/cover.webp".to_string()));

        // CBXL folder with assets/notas.txt and assets/sfx_fr.svg
        let loc_dir = out_dir.path().join("fr_pack");
        std::fs::create_dir_all(loc_dir.join("assets")).unwrap();
        std::fs::write(
            loc_dir.join("locale.json"),
            r#"{
              "cbxLocaleVersion": "1.0",
              "locale": "fr",
              "label": "Français",
              "strings": { "k1": { "text": "Boum", "altAsset": "assets/sfx_fr.svg" } }
            }"#,
        )
        .unwrap();
        std::fs::write(loc_dir.join("assets/sfx_fr.svg"), b"<svg/>").unwrap();
        std::fs::write(loc_dir.join("assets/notas.txt"), b"draft").unwrap();

        let cbxl_path = out_dir.path().join("fr.cbxl");
        pack_locale_to_cbxl(&loc_dir, &cbxl_path).unwrap();
        let lf = std::fs::File::open(&cbxl_path).unwrap();
        let lz = zip::ZipArchive::new(lf).unwrap();
        let lnames: Vec<String> = (0..lz.len())
            .map(|i| lz.name_for_index(i).unwrap().to_string())
            .collect();
        assert!(!lnames.iter().any(|n| n.ends_with("notas.txt")));
        assert!(lnames.contains(&"assets/sfx_fr.svg".to_string()));
    }

    #[test]
    fn test_all_templates_resolve() {
        let templates = [
            (PageTemplate::Splash, 1),
            (PageTemplate::SplitH, 2),
            (PageTemplate::SplitV, 2),
            (PageTemplate::Cinematic3, 3),
            (PageTemplate::Grid2x2, 4),
            (PageTemplate::Grid2x3, 6),
            (PageTemplate::HeroTop3, 3),
            (PageTemplate::HeroBottom3, 3),
            (PageTemplate::Manga4Diagonal, 4),
        ];
        for (tpl, expected) in templates {
            let slots = resolve_template_slots(tpl, 3.0, 2.0, ReadingDirection::Ltr);
            assert_eq!(slots.len(), expected, "Template {:?}", tpl);
            let rtl_slots = resolve_template_slots(tpl, 3.0, 2.0, ReadingDirection::Rtl);
            assert_eq!(rtl_slots.len(), expected);
        }
    }
}
