use crate::locale::validate_locale_pack;
use crate::models::{BalloonTrigger, FrameShape, Layer, Panel, Rect, CBX_SPEC_VERSION};
use crate::source::{validate_safe_rel_path, ComicSource};
use serde::{Deserialize, Serialize};
use std::collections::{HashMap, HashSet};

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct ValidationIssue {
    pub code: String,
    pub path: String,
    pub message: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub suggestion: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct ValidationReport {
    pub errors: Vec<ValidationIssue>,
    pub warnings: Vec<ValidationIssue>,
}

impl ValidationReport {
    pub fn is_valid(&self) -> bool {
        self.errors.is_empty()
    }

    fn err(
        &mut self,
        code: &str,
        path: impl Into<String>,
        msg: impl Into<String>,
        suggestion: impl Into<String>,
    ) {
        self.errors.push(ValidationIssue {
            code: code.to_string(),
            path: path.into(),
            message: msg.into(),
            suggestion: Some(suggestion.into()),
        });
    }

    fn warn(
        &mut self,
        code: &str,
        path: impl Into<String>,
        msg: impl Into<String>,
        suggestion: impl Into<String>,
    ) {
        self.warnings.push(ValidationIssue {
            code: code.to_string(),
            path: path.into(),
            message: msg.into(),
            suggestion: Some(suggestion.into()),
        });
    }
}

fn check_asset(
    source: &dyn ComicSource,
    report: &mut ValidationReport,
    field_path: &str,
    rel: &str,
) {
    if let Err(e) = validate_safe_rel_path(rel) {
        report.err(
            "UNSAFE_PATH",
            field_path,
            e.to_string(),
            "Usa una ruta relativa POSIX dentro del proyecto (ej. assets/images/p01.webp).",
        );
        return;
    }
    if !source.has_asset(rel) {
        report.err(
            "MISSING_ASSET",
            field_path,
            format!("Referenced asset does not exist: {rel}"),
            format!("Añade el archivo '{rel}' o corrige la ruta en el manifiesto."),
        );
    }
}

fn check_rect(report: &mut ValidationReport, field_path: &str, rect: &Rect) {
    if !rect.x.is_finite()
        || !rect.y.is_finite()
        || !rect.w.is_finite()
        || !rect.h.is_finite()
        || rect.w <= 0.0
        || rect.h <= 0.0
    {
        report.err(
            "INVALID_GEOMETRY",
            field_path,
            format!(
                "Invalid rectangle geometry (x={}, y={}, w={}, h={}): width and height must be > 0",
                rect.x, rect.y, rect.w, rect.h
            ),
            "Ajusta w y h a valores porcentuales positivos (ej. w: 40, h: 20).",
        );
    }
}

pub fn validate_source(source: &dyn ComicSource) -> ValidationReport {
    let mut report = ValidationReport::default();
    let manifest = source.manifest();
    let timeline = source.timeline();

    if manifest.cbx_version != CBX_SPEC_VERSION {
        report.err(
            "UNSUPPORTED_VERSION",
            "cbxVersion",
            format!(
                "Expected cbxVersion '{CBX_SPEC_VERSION}', got '{}'",
                manifest.cbx_version
            ),
            format!("Actualiza cbxVersion a \"{CBX_SPEC_VERSION}\"."),
        );
    }

    if manifest.id.trim().len() < 3 {
        report.err(
            "INVALID_ID",
            "id",
            "Comic id must be at least 3 characters",
            "Define un identificador único como 'org.autor.mi-comic'.",
        );
    }

    if manifest.metadata.title.trim().is_empty() {
        report.err(
            "EMPTY_TITLE",
            "metadata.title",
            "Comic title cannot be empty",
            "Añade un título en metadata.title.",
        );
    }

    if timeline.beats.is_empty() {
        report.err(
            "EMPTY_COMIC",
            "scenes/pages",
            "Comic contains zero readable panels/beats",
            "Añade al menos una escena o página con una viñeta.",
        );
    }

    if let Some(cover) = &manifest.metadata.cover_asset {
        check_asset(source, &mut report, "metadata.coverAsset", cover);
    }

    for (i, font) in manifest.fonts.iter().enumerate() {
        check_asset(source, &mut report, &format!("fonts[{i}].src"), &font.src);
    }

    let mut all_text_keys: HashSet<String> = HashSet::new();
    let mut seen_global_ids: HashMap<String, String> = HashMap::new();

    let mut register_id = |id: &str, location: String, report: &mut ValidationReport| {
        if let Some(prev) = seen_global_ids.insert(id.to_string(), location.clone()) {
            report.err(
                "DUPLICATE_OR_AMBIGUOUS_ID",
                location,
                format!("Identifier '{id}' is already used at '{prev}'"),
                "Usa identificadores únicos entre escenas, páginas y viñetas para evitar destinos ambiguos.",
            );
        }
    };

    let mut all_panels: Vec<(String, &Panel)> = Vec::new();
    if let Some(scenes) = &manifest.scenes {
        for (si, scene) in scenes.iter().enumerate() {
            register_id(&scene.id, format!("scenes[{si}].id"), &mut report);
            if scene.panels.is_empty() {
                report.err(
                    "EMPTY_CONTAINER",
                    format!("scenes.{}.panels", scene.id),
                    format!("Scene '{}' has no panels", scene.id),
                    "Añade al menos una viñeta a la escena o elimínala.",
                );
            }
            if let Some(tk) = &scene.title_key {
                all_text_keys.insert(tk.clone());
            }
            for panel in &scene.panels {
                all_panels.push((format!("scenes.{}.panels.{}", scene.id, panel.id), panel));
            }
        }
    }
    if let Some(pages) = &manifest.pages {
        for (pi, page) in pages.iter().enumerate() {
            register_id(&page.id, format!("pages[{pi}].id"), &mut report);
            if page.panels.is_empty() {
                report.err(
                    "EMPTY_CONTAINER",
                    format!("pages.{}.panels", page.id),
                    format!("Page '{}' has no panels", page.id),
                    "Añade al menos una viñeta a la página o elimínala.",
                );
            }
            if let Some(tk) = &page.title_key {
                all_text_keys.insert(tk.clone());
            }
            for panel in &page.panels {
                all_panels.push((format!("pages.{}.panels.{}", page.id, panel.id), panel));
            }
        }
    }

    for (prefix, panel) in &all_panels {
        register_id(&panel.id, prefix.clone(), &mut report);

        if let Some(frame) = &panel.frame {
            if let Some(r) = &frame.rect {
                check_rect(&mut report, &format!("{prefix}.frame.rect"), r);
            }
            if frame.shape == FrameShape::Polygon
                && frame.points.as_ref().is_none_or(|pts| pts.len() < 3)
            {
                report.err(
                    "INVALID_POLYGON",
                    format!("{prefix}.frame.points"),
                    format!("Polygon panel '{}' requires at least 3 points", panel.id),
                    "Define al menos 3 coordenadas [x, y] en frame.points.",
                );
            }
        }

        if let Some(img) = &panel.image {
            check_asset(source, &mut report, &format!("{prefix}.image"), img);
        }
        if let Some(alt) = &panel.alt_src {
            if let Some(s) = &alt.sketch {
                check_asset(source, &mut report, &format!("{prefix}.altSrc.sketch"), s);
            }
            if let Some(k) = &alt.inks {
                check_asset(source, &mut report, &format!("{prefix}.altSrc.inks"), k);
            }
        }

        let mut layer_ids: HashSet<&str> = HashSet::new();
        for (li, layer) in panel.layers.iter().enumerate() {
            let lp = format!("{prefix}.layers[{li}]");
            match layer {
                Layer::Image(img) => {
                    layer_ids.insert(&img.id);
                    if let Some(r) = &img.rect {
                        check_rect(&mut report, &format!("{lp}.rect"), r);
                    }
                    check_asset(source, &mut report, &format!("{lp}.src"), &img.src);
                    if let Some(alt) = &img.alt_src {
                        if let Some(s) = &alt.sketch {
                            check_asset(source, &mut report, &format!("{lp}.altSrc.sketch"), s);
                        }
                        if let Some(k) = &alt.inks {
                            check_asset(source, &mut report, &format!("{lp}.altSrc.inks"), k);
                        }
                    }
                }
                Layer::Video(vid) => {
                    layer_ids.insert(&vid.id);
                    if let Some(r) = &vid.rect {
                        check_rect(&mut report, &format!("{lp}.rect"), r);
                    }
                    check_asset(source, &mut report, &format!("{lp}.src"), &vid.src);
                    check_asset(source, &mut report, &format!("{lp}.poster"), &vid.poster);
                }
                Layer::InteractivePopup(pop) => {
                    layer_ids.insert(&pop.id);
                    if let Some(r) = &pop.rect {
                        check_rect(&mut report, &format!("{lp}.rect"), r);
                    }
                    check_asset(source, &mut report, &format!("{lp}.src"), &pop.src);
                    if let Some(open) = &pop.open_src {
                        check_asset(source, &mut report, &format!("{lp}.openSrc"), open);
                    }
                    if let Some(rev) = &pop.reveal_src {
                        check_asset(source, &mut report, &format!("{lp}.revealSrc"), rev);
                    }
                    if let Some(sfx) = &pop.sfx {
                        check_asset(source, &mut report, &format!("{lp}.sfx"), sfx);
                    }
                }
                Layer::Widget(wid) => {
                    layer_ids.insert(&wid.id);
                    if let Some(r) = &wid.rect {
                        check_rect(&mut report, &format!("{lp}.rect"), r);
                    }
                    check_asset(source, &mut report, &format!("{lp}.entry"), &wid.entry);
                    check_asset(source, &mut report, &format!("{lp}.poster"), &wid.poster);
                }
            }
        }

        let mut hotspot_ids: HashSet<&str> = HashSet::new();
        for (hi, hs) in panel.hotspots.iter().enumerate() {
            let hp = format!("{prefix}.hotspots[{hi}]");
            hotspot_ids.insert(&hs.id);
            if let Some(r) = &hs.rect {
                check_rect(&mut report, &format!("{hp}.rect"), r);
            }
            if let Some(lid) = &hs.layer_id {
                if !layer_ids.contains(lid.as_str()) {
                    report.err(
                        "UNKNOWN_LAYER_REF",
                        format!("{hp}.layerId"),
                        format!("Hotspot '{}' references unknown layer '{}'", hs.id, lid),
                        "Asigna un layerId que exista en esta viñeta.",
                    );
                }
            }
            if let Some(sfx) = &hs.sfx {
                check_asset(source, &mut report, &format!("{hp}.sfx"), sfx);
            }
            if let Some(lk) = &hs.label_key {
                all_text_keys.insert(lk.clone());
            }
            if let Some(goto) = &hs.goto {
                if !timeline.id_to_beat_range.contains_key(goto) {
                    report.err(
                        "UNKNOWN_GOTO_TARGET",
                        format!("{hp}.goto"),
                        format!("Hotspot '{}' goto target '{}' not found", hs.id, goto),
                        "Selecciona un ID de escena, página o viñeta existente.",
                    );
                }
            }
        }

        for (bi, b) in panel.balloons.iter().enumerate() {
            let bp = format!("{prefix}.balloons[{bi}]");
            check_rect(&mut report, &format!("{bp}.rect"), &b.rect);
            all_text_keys.insert(b.text_key.clone());
            if b.trigger == BalloonTrigger::Hotspot {
                match &b.hotspot_id {
                    Some(hid) if hotspot_ids.contains(hid.as_str()) => {}
                    Some(hid) => report.err(
                        "UNKNOWN_HOTSPOT_REF",
                        format!("{bp}.hotspotId"),
                        format!("Balloon '{}' references unknown hotspot '{}'", b.id, hid),
                        "Vincula el bocadillo a un hotspotId definido en esta viñeta.",
                    ),
                    None => report.err(
                        "MISSING_HOTSPOT_ID",
                        format!("{bp}.hotspotId"),
                        format!("Balloon '{}' has trigger='hotspot' without hotspotId", b.id),
                        "Añade hotspotId o cambia trigger a 'immediate' o 'step'.",
                    ),
                }
            }
        }

        if let Some(camera) = &panel.camera {
            for (name, shot) in [("from", &camera.from), ("to", &camera.to)] {
                let Some(s) = shot else { continue };
                let inside = |v: f64| (0.0..=100.0).contains(&v);
                if !inside(s.x) || !inside(s.y) || !(1.0..=4.0).contains(&s.zoom) {
                    report.err(
                        "INVALID_CAMERA",
                        format!("{prefix}.camera.{name}"),
                        format!("Camera shot of panel '{}' is out of range", panel.id),
                        "Usa x e y entre 0 y 100, y zoom entre 1 y 4.",
                    );
                }
            }
            if !(200..=60_000).contains(&camera.duration_ms) {
                report.err(
                    "INVALID_CAMERA",
                    format!("{prefix}.camera.durationMs"),
                    format!("Camera duration of panel '{}' is out of range", panel.id),
                    "Usa una duración entre 200 y 60000 milisegundos.",
                );
            }
            let interactive = panel
                .layers
                .iter()
                .any(|l| matches!(l, Layer::InteractivePopup(_) | Layer::Widget(_)));
            if interactive || !panel.hotspots.is_empty() {
                report.warn(
                    "CAMERA_IGNORED",
                    format!("{prefix}.camera"),
                    format!(
                        "Panel '{}' has touch targets, so readers keep its camera still",
                        panel.id
                    ),
                    "Quita camera o separa la interacción en otra viñeta.",
                );
            }
        }

        for (si, sfx) in panel.sfx.iter().enumerate() {
            check_asset(
                source,
                &mut report,
                &format!("{prefix}.sfx[{si}].src"),
                &sfx.src,
            );
        }

        if let Some(choices) = &panel.choices {
            if choices.options.is_empty() {
                report.err(
                    "EMPTY_CHOICES",
                    format!("{prefix}.choices.options"),
                    format!("Panel '{}' has an empty choices.options list", panel.id),
                    "Añade al menos una opción o elimina el bloque choices.",
                );
            }
            if let Some(pk) = &choices.prompt_key {
                all_text_keys.insert(pk.clone());
            }
            for (oi, opt) in choices.options.iter().enumerate() {
                all_text_keys.insert(opt.label_key.clone());
                if !timeline.id_to_beat_range.contains_key(&opt.goto) {
                    report.err(
                        "UNKNOWN_GOTO_TARGET",
                        format!("{prefix}.choices.options[{oi}].goto"),
                        format!("Choice '{}' goto target '{}' not found", opt.id, opt.goto),
                        "Elige un destino existente en el cómic.",
                    );
                }
            }
        }
    }

    // Validate AudioTracks
    for (ti, track) in manifest.audio_tracks.iter().enumerate() {
        let tp = format!("audioTracks[{ti}]");
        check_asset(source, &mut report, &format!("{tp}.src"), &track.src);
        if !timeline.id_to_beat_range.contains_key(&track.range.from) {
            report.err(
                "UNKNOWN_AUDIO_RANGE_ID",
                format!("{tp}.range.from"),
                format!(
                    "AudioTrack '{}' range.from '{}' not found",
                    track.id, track.range.from
                ),
                "Asigna un ID válido de viñeta, página o escena a range.from.",
            );
        }
        if !timeline.id_to_beat_range.contains_key(&track.range.to) {
            report.err(
                "UNKNOWN_AUDIO_RANGE_ID",
                format!("{tp}.range.to"),
                format!(
                    "AudioTrack '{}' range.to '{}' not found",
                    track.id, track.range.to
                ),
                "Asigna un ID válido de viñeta, página o escena a range.to.",
            );
        }
    }

    // Unified strict locale validation across ZIP & LiveDir
    if !source.is_legacy_cbz() {
        if !manifest
            .reading
            .locales
            .contains(&manifest.reading.default_locale)
        {
            report.err(
                "DEFAULT_LOCALE_NOT_LISTED",
                "reading.defaultLocale",
                format!(
                    "defaultLocale '{}' is not listed in reading.locales",
                    manifest.reading.default_locale
                ),
                "Incluye defaultLocale dentro de reading.locales.",
            );
        }

        let mut declared_seen = HashSet::new();
        for loc in &manifest.reading.locales {
            if !declared_seen.insert(loc.as_str()) {
                report.err(
                    "DUPLICATE_DECLARED_LOCALE",
                    "reading.locales",
                    format!("Locale '{loc}' is declared more than once"),
                    "Elimina el código de idioma duplicado de reading.locales.",
                );
            }
        }

        let statuses = source.inspect_locale_files();
        let mut valid_packs: HashMap<String, crate::locale::LocalePack> = HashMap::new();
        let mut seen_internal_locales: HashMap<String, String> = HashMap::new();
        let mut present_stems: HashSet<String> = HashSet::new();

        for st in statuses {
            present_stems.insert(st.file_stem.clone());
            match st.parsed {
                Err(parse_err) => {
                    report.err(
                        "CORRUPT_LOCALE_FILE",
                        st.rel_path,
                        format!("Locale file could not be parsed: {parse_err}"),
                        "Corrige la sintaxis JSON del archivo de idioma antes de publicar.",
                    );
                }
                Ok(pack) => {
                    if pack.locale != st.file_stem {
                        report.err(
                            "LOCALE_CODE_MISMATCH",
                            st.rel_path.clone(),
                            format!(
                                "File '{}' declares locale '{}' instead of '{}'",
                                st.rel_path, pack.locale, st.file_stem
                            ),
                            format!(
                                "Alinea el campo \"locale\" con el nombre del archivo ('{}') o renombra el archivo.",
                                st.file_stem
                            ),
                        );
                    }
                    if let Err(verr) = validate_locale_pack(&pack, Some(&manifest.id)) {
                        report.err(
                            "INVALID_LOCALE_PACK",
                            st.rel_path.clone(),
                            verr.to_string(),
                            "Revisa cbxLocaleVersion (\"1.0\"), comicId y rutas relativas del archivo de idioma.",
                        );
                    }
                    if let Some(prev) =
                        seen_internal_locales.insert(pack.locale.clone(), st.rel_path.clone())
                    {
                        report.err(
                            "DUPLICATE_LOCALE_FILE",
                            st.rel_path.clone(),
                            format!(
                                "Duplicate locale '{}' also declared in '{}'",
                                pack.locale, prev
                            ),
                            "Deja un único archivo JSON por cada idioma.",
                        );
                    }
                    for font_path in pack.font_overrides.values() {
                        check_asset(
                            source,
                            &mut report,
                            &format!("{}.fontOverrides", st.rel_path),
                            font_path,
                        );
                    }
                    for (k, entry) in &pack.strings {
                        if let Some(alt) = entry.alt_asset() {
                            check_asset(
                                source,
                                &mut report,
                                &format!("{}.strings.{k}.altAsset", st.rel_path),
                                alt,
                            );
                        }
                    }
                    valid_packs.insert(st.file_stem, pack);
                }
            }
        }

        for declared in &manifest.reading.locales {
            if !present_stems.contains(declared) {
                let code = if declared == &manifest.reading.default_locale {
                    "MISSING_DEFAULT_LOCALE"
                } else {
                    "MISSING_DECLARED_LOCALE"
                };
                report.err(
                    code,
                    format!("locales/{declared}.json"),
                    format!("Declared locale '{declared}' file is missing"),
                    format!(
                        "Crea locales/{declared}.json o quita '{declared}' de reading.locales."
                    ),
                );
            }
        }

        for stem in &present_stems {
            if !declared_seen.contains(stem.as_str()) {
                report.warn(
                    "UNDECLARED_LOCALE_FILE",
                    format!("locales/{stem}.json"),
                    format!(
                        "Locale file 'locales/{stem}.json' exists in the folder but is not listed in reading.locales (it will not be published in .cbx)"
                    ),
                    format!(
                        "Añade '{stem}' a reading.locales para publicarlo dentro del .cbx, o muévelo fuera de locales/ si es un paquete externo."
                    ),
                );
            }
        }

        for (stem, pack) in &valid_packs {
            for key in &all_text_keys {
                if !pack.strings.contains_key(key) {
                    if stem == &manifest.reading.default_locale {
                        report.err(
                            "MISSING_DEFAULT_TEXT_KEY",
                            format!("locales/{stem}.json"),
                            format!("Missing required textKey '{key}' in default locale"),
                            format!("Añade la clave '{key}' en locales/{stem}.json."),
                        );
                    } else {
                        report.warn(
                            "MISSING_TRANSLATION_KEY",
                            format!("locales/{stem}.json"),
                            format!("Missing translation for textKey '{key}'"),
                            format!("Traduce '{key}' en locales/{stem}.json (usará el idioma base como respaldo)."),
                        );
                    }
                }
            }
        }
    }

    report
}
