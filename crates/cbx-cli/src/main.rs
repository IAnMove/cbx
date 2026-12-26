mod server;

use cbx_core::locale::{load_external_cbxl, validate_locale_pack};
use cbx_core::models::{
    AmbilightConfig, Atmosphere, Balloon, BalloonKind, BalloonTrigger, ComicManifest, Layer,
    Metadata, Page, PageTemplate, Panel, ParticleKind, ReadingConfig, ReadingDirection, Rect,
    Scene, ViewMode, CBX_SPEC_VERSION,
};
use cbx_core::{
    convert_cbz_to_cbx, open_comic, pack_directory_to_cbx, pack_locale_to_cbxl,
    unpack_cbx_to_dir_with_options, validate_source,
};
use clap::{Parser, Subcommand, ValueEnum};
use std::collections::BTreeMap;
use std::path::{Path, PathBuf};
use std::process::ExitCode;

#[derive(Parser)]
#[command(
    name = "cbx",
    version,
    about = "Official CLI for the CBX (Comic Book Extended) v1.0 open comic standard"
)]
struct Cli {
    #[command(subcommand)]
    command: Commands,
}

#[derive(Copy, Clone, PartialEq, Eq, ValueEnum)]
enum InitMode {
    Stage,
    Paged,
}

#[derive(Subcommand)]
enum Commands {
    /// Scaffold a new starter CBX comic directory ready for editing
    Init {
        dir: PathBuf,
        #[arg(long, value_enum, default_value_t = InitMode::Stage)]
        mode: InitMode,
        #[arg(long, default_value = "Mi Nuevo Cómic")]
        title: String,
        /// Overwrite existing files if the target directory already contains them
        #[arg(long)]
        force: bool,
    },
    /// Validate a CBX directory, packed .cbx archive, or .cbxl locale pack
    Validate {
        path: PathBuf,
        #[arg(long)]
        json: bool,
    },
    /// Validate and pack a CBX directory into a .cbx archive
    Pack {
        input_dir: PathBuf,
        #[arg(short, long)]
        output: Option<PathBuf>,
    },
    /// Pack a locale.json file or locale folder into an external .cbxl pack
    PackLocale {
        input: PathBuf,
        #[arg(short, long)]
        output: PathBuf,
    },
    /// Unpack a .cbx archive into an editable directory
    Unpack {
        input_cbx: PathBuf,
        #[arg(short, long)]
        output: PathBuf,
        /// Overwrite existing files in output directory
        #[arg(long)]
        force: bool,
    },
    /// Inspect metadata, locales, audio tracks and interactive features
    Inspect { path: PathBuf },
    /// Convert a legacy .cbz archive into a valid .cbx v1.0 archive
    ConvertCbz {
        input_cbz: PathBuf,
        #[arg(short, long)]
        output: PathBuf,
    },
    /// Start a local HTTP + Range preview server for browser testing
    Serve {
        path: PathBuf,
        #[arg(long, default_value_t = 7700)]
        port: u16,
        #[arg(long)]
        ui_dir: Option<PathBuf>,
    },
}

fn slugify_comic_id(title: &str) -> String {
    let mut slug = String::new();
    let mut last_dash = true;
    for c in title.chars() {
        if c.is_ascii_alphanumeric() {
            slug.push(c.to_ascii_lowercase());
            last_dash = false;
        } else if !last_dash {
            slug.push('-');
            last_dash = true;
        }
    }
    let clean = slug.trim_matches('-');
    // Short deterministic FNV-1a suffix ensures titles differing by quotes/accents never collide
    let mut h: u32 = 0x811c9dc5;
    for b in title.as_bytes() {
        h ^= *b as u32;
        h = h.wrapping_mul(0x01000193);
    }
    if clean.is_empty() {
        format!("org.cbx.local.comic-{h:08x}")
    } else {
        format!("org.cbx.local.{clean}-{h:08x}")
    }
}

fn run_init(dir: &Path, mode: InitMode, title: &str, force: bool) -> Result<(), String> {
    let sample_svg = r##"<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 675">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#0f172a"/>
      <stop offset="100%" stop-color="#1e293b"/>
    </linearGradient>
  </defs>
  <rect width="1200" height="675" fill="url(#bg)"/>
  <circle cx="920" cy="180" r="90" fill="#38bdf8" opacity="0.25"/>
  <rect x="0" y="500" width="1200" height="175" fill="#020617"/>
  <text x="600" y="340" text-anchor="middle" fill="#e2e8f0" font-family="sans-serif" font-size="44">CBX v1.0 Starter Panel</text>
</svg>"##;

    let comic_id = slugify_comic_id(title);
    let starter_balloon = Balloon {
        id: "b01".to_string(),
        text_key: "s01.p01.b01".to_string(),
        speaker: None,
        kind: BalloonKind::Caption,
        rect: Rect {
            x: 6.0,
            y: 8.0,
            w: 50.0,
            h: 16.0,
            radius: None,
        },
        tail_tip: None,
        trigger: BalloonTrigger::Immediate,
        step_index: None,
        hotspot_id: None,
        effect: Default::default(),
        font_id: None,
        style: None,
        condition: None,
    };

    let starter_panel = Panel {
        id: match mode {
            InitMode::Stage => "s01_p01".to_string(),
            InitMode::Paged => "p01_v01".to_string(),
        },
        beat_id: None,
        beat_layout: Default::default(),
        slot: match mode {
            InitMode::Stage => None,
            InitMode::Paged => Some(0),
        },
        aspect_ratio: match mode {
            InitMode::Stage => "16:9".to_string(),
            InitMode::Paged => "auto".to_string(),
        },
        frame: None,
        reveal: Default::default(),
        transition: None,
        camera: None,
        background: None,
        atmosphere: None,
        image: Some("assets/images/p01.svg".to_string()),
        alt_src: None,
        layers: Vec::new(),
        hotspots: Vec::new(),
        balloons: vec![starter_balloon],
        sfx: Vec::new(),
        on_enter_actions: Vec::new(),
        choices: None,
        condition: None,
    };

    let manifest = ComicManifest {
        schema: None,
        cbx_version: CBX_SPEC_VERSION.to_string(),
        id: comic_id.clone(),
        metadata: Metadata {
            title: title.to_string(),
            subtitle: None,
            series: None,
            issue_number: None,
            creators: Vec::new(),
            publisher: None,
            release_date: None,
            genres: Vec::new(),
            tags: Vec::new(),
            age_rating: None,
            summary: None,
            cover_asset: Some("assets/images/p01.svg".to_string()),
            license: None,
        },
        reading: ReadingConfig {
            direction: ReadingDirection::Ltr,
            default_view: match mode {
                InitMode::Stage => ViewMode::Stage,
                InitMode::Paged => ViewMode::Paged,
            },
            default_locale: "es".to_string(),
            locales: vec!["es".to_string(), "en".to_string()],
            page_aspect_ratio: "2:3".to_string(),
        },
        fonts: Vec::new(),
        initial_state: BTreeMap::new(),
        audio_tracks: Vec::new(),
        pages: match mode {
            InitMode::Paged => Some(vec![Page {
                id: "page_01".to_string(),
                title_key: None,
                template: PageTemplate::Splash,
                margin: 3.0,
                gutter: 2.0,
                background: "#ffffff".to_string(),
                atmosphere: None,
                panels: vec![starter_panel.clone()],
            }]),
            InitMode::Stage => None,
        },
        scenes: match mode {
            InitMode::Stage => Some(vec![Scene {
                id: "scene_01".to_string(),
                title_key: None,
                background: "#090d16".to_string(),
                atmosphere: Some(Atmosphere {
                    ambilight: Some(AmbilightConfig::Color("#0f172a".to_string())),
                    particles: ParticleKind::None,
                    haptics: None,
                }),
                panels: vec![starter_panel],
            }]),
            InitMode::Paged => None,
        },
    };

    let yaml = serde_yaml::to_string(&manifest).map_err(|e| e.to_string())?;
    let es = serde_json::to_string_pretty(&serde_json::json!({
        "cbxLocaleVersion": "1.0",
        "comicId": comic_id,
        "locale": "es",
        "label": "Español",
        "strings": {
            "s01.p01.b01": "¡Bienvenido a tu nuevo cómic CBX!"
        }
    }))
    .unwrap();
    let en = serde_json::to_string_pretty(&serde_json::json!({
        "cbxLocaleVersion": "1.0",
        "comicId": comic_id,
        "locale": "en",
        "label": "English",
        "strings": {
            "s01.p01.b01": "Welcome to your new CBX comic!"
        }
    }))
    .unwrap();

    // Compute ALL target destinations BEFORE touching disk
    let planned_files: Vec<(String, PathBuf, Vec<u8>)> = vec![
        (
            "comic.yaml".into(),
            dir.join("comic.yaml"),
            yaml.into_bytes(),
        ),
        (
            "assets/images/p01.svg".into(),
            dir.join("assets/images/p01.svg"),
            sample_svg.as_bytes().to_vec(),
        ),
        (
            "locales/es.json".into(),
            dir.join("locales/es.json"),
            es.into_bytes(),
        ),
        (
            "locales/en.json".into(),
            dir.join("locales/en.json"),
            en.into_bytes(),
        ),
    ];

    let mut collisions: Vec<String> = Vec::new();
    for (rel, abs, _) in &planned_files {
        if abs.exists() {
            collisions.push(rel.clone());
        }
    }
    let alt_manifests = [dir.join("comic.json"), dir.join("comic.yml")];
    for alt in &alt_manifests {
        if alt.exists() {
            if let Some(name) = alt.file_name().and_then(|n| n.to_str()) {
                collisions.push(name.to_string());
            }
        }
    }
    if !force && !collisions.is_empty() {
        return Err(format!(
            "Refusing to overwrite existing files in {} (use --force to replace): {}",
            dir.display(),
            collisions.join(", ")
        ));
    }

    let mut backups: Vec<(PathBuf, Vec<u8>)> = Vec::new();
    let mut created: Vec<PathBuf> = Vec::new();
    if force {
        for (_, abs, _) in &planned_files {
            if abs.is_file() {
                backups.push((abs.clone(), std::fs::read(abs).map_err(|e| e.to_string())?));
            }
        }
        // Treat comic.json / comic.yaml / comic.yml as one manifest set so --force leaves a coherent project
        for alt in &alt_manifests {
            if alt.is_file() {
                backups.push((alt.clone(), std::fs::read(alt).map_err(|e| e.to_string())?));
            }
        }
    }

    let write_res: Result<(), String> = (|| {
        std::fs::create_dir_all(dir.join("locales")).map_err(|e| e.to_string())?;
        std::fs::create_dir_all(dir.join("assets/images")).map_err(|e| e.to_string())?;
        std::fs::create_dir_all(dir.join("assets/audio")).map_err(|e| e.to_string())?;
        std::fs::create_dir_all(dir.join("assets/video")).map_err(|e| e.to_string())?;
        if force {
            for alt in &alt_manifests {
                if alt.is_file() {
                    std::fs::remove_file(alt).map_err(|e| e.to_string())?;
                }
            }
        }
        for (_, abs, bytes) in &planned_files {
            let existed = abs.exists();
            std::fs::write(abs, bytes).map_err(|e| e.to_string())?;
            if !existed {
                created.push(abs.clone());
            }
        }
        Ok(())
    })();

    if let Err(err) = write_res {
        for p in created {
            let _ = std::fs::remove_file(p);
        }
        for (orig, bytes) in backups {
            let _ = std::fs::write(orig, bytes);
        }
        return Err(err);
    }

    println!("Initialized CBX project at {}", dir.display());
    Ok(())
}

fn run_validate(path: &Path, json_out: bool) -> Result<bool, String> {
    if path.extension().and_then(|e| e.to_str()) == Some("cbxl") {
        let pack = load_external_cbxl(path).map_err(|e| e.to_string())?;
        validate_locale_pack(&pack, None).map_err(|e| e.to_string())?;
        if json_out {
            println!(
                "{}",
                serde_json::to_string_pretty(&serde_json::json!({
                    "valid": true,
                    "type": "cbxl",
                    "locale": pack.locale,
                    "label": pack.label,
                    "stringCount": pack.strings.len()
                }))
                .unwrap()
            );
        } else {
            println!(
                "VALID .cbxl pack: {} ({}) — {} strings",
                pack.label,
                pack.locale,
                pack.strings.len()
            );
        }
        return Ok(true);
    }

    let source = open_comic(path).map_err(|e| e.to_string())?;
    let report = validate_source(source.as_ref());

    if json_out {
        println!("{}", serde_json::to_string_pretty(&report).unwrap());
    } else {
        for err in &report.errors {
            eprintln!("[ERROR] {} ({}): {}", err.code, err.path, err.message);
        }
        for warn in &report.warnings {
            println!("[WARN]  {} ({}): {}", warn.code, warn.path, warn.message);
        }
        if report.is_valid() {
            println!(
                "VALID CBX: {} ({} warning(s))",
                source.manifest().metadata.title,
                report.warnings.len()
            );
        } else {
            eprintln!(
                "INVALID CBX: {} error(s), {} warning(s)",
                report.errors.len(),
                report.warnings.len()
            );
        }
    }
    Ok(report.is_valid())
}

fn run_inspect(path: &Path) -> Result<(), String> {
    let source = open_comic(path).map_err(|e| e.to_string())?;
    let m = source.manifest();
    let tl = source.timeline();
    let locales = source.available_locales();

    let mut videos = 0usize;
    let mut popups = 0usize;
    let mut widgets = 0usize;
    let mut hotspots = 0usize;
    let mut balloons = 0usize;
    let mut choices = 0usize;
    let mut sketches = 0usize;

    for beat in &tl.beats {
        for rp in &beat.panels {
            hotspots += rp.panel.hotspots.len();
            balloons += rp.panel.balloons.len();
            if rp.panel.choices.is_some() {
                choices += 1;
            }
            for layer in &rp.panel.layers {
                match layer {
                    Layer::Image(img) => {
                        if img.alt_src.is_some() {
                            sketches += 1;
                        }
                    }
                    Layer::Video(_) => videos += 1,
                    Layer::InteractivePopup(_) => popups += 1,
                    Layer::Widget(_) => widgets += 1,
                }
            }
        }
    }

    println!("=== CBX Inspect: {} ===", path.display());
    println!("Title:        {}", m.metadata.title);
    println!("ID:           {}", m.id);
    println!("Spec Version: {}", m.cbx_version);
    println!(
        "Reading:      {:?} | Default View: {:?} | Default Locale: {}",
        m.reading.direction, m.reading.default_view, m.reading.default_locale
    );
    println!(
        "Topology:     {} beat(s) | {} page(s) | {} audio track(s)",
        tl.beats.len(),
        tl.pages.len(),
        tl.audio_tracks.len()
    );
    println!(
        "Locales ({}): {}",
        locales.len(),
        locales
            .iter()
            .map(|l| if l.external {
                format!("{} [{} .cbxl]", l.label, l.locale)
            } else {
                format!("{} [{}]", l.label, l.locale)
            })
            .collect::<Vec<_>>()
            .join(", ")
    );
    println!(
        "Features:     {} balloons | {} hotspots | {} videos | {} popups | {} widgets | {} choices | {} director-cut layers",
        balloons, hotspots, videos, popups, widgets, choices, sketches
    );
    Ok(())
}

fn main() -> ExitCode {
    let cli = Cli::parse();
    let res: Result<bool, String> = match cli.command {
        Commands::Init {
            dir,
            mode,
            title,
            force,
        } => run_init(&dir, mode, &title, force).map(|()| true),
        Commands::Validate { path, json } => run_validate(&path, json),
        Commands::Pack { input_dir, output } => {
            let out = output.unwrap_or_else(|| {
                let stem = input_dir
                    .file_name()
                    .and_then(|n| n.to_str())
                    .unwrap_or("comic");
                PathBuf::from(format!("{stem}.cbx"))
            });
            match pack_directory_to_cbx(&input_dir, &out) {
                Ok(rep) => {
                    println!(
                        "Packed {} -> {} ({} warning(s))",
                        input_dir.display(),
                        out.display(),
                        rep.warnings.len()
                    );
                    Ok(true)
                }
                Err(e) => Err(e.to_string()),
            }
        }
        Commands::PackLocale { input, output } => match pack_locale_to_cbxl(&input, &output) {
            Ok(pack) => {
                println!(
                    "Packed locale '{}' ({}) -> {}",
                    pack.label,
                    pack.locale,
                    output.display()
                );
                Ok(true)
            }
            Err(e) => Err(e.to_string()),
        },
        Commands::Unpack {
            input_cbx,
            output,
            force,
        } => match unpack_cbx_to_dir_with_options(&input_cbx, &output, force) {
            Ok(n) => {
                println!("Unpacked {n} file(s) to {}", output.display());
                Ok(true)
            }
            Err(e) => Err(e.to_string()),
        },
        Commands::Inspect { path } => run_inspect(&path).map(|()| true),
        Commands::ConvertCbz { input_cbz, output } => {
            match convert_cbz_to_cbx(&input_cbz, &output) {
                Ok(n) => {
                    println!(
                        "Converted {} ({n} pages) -> {}",
                        input_cbz.display(),
                        output.display()
                    );
                    Ok(true)
                }
                Err(e) => Err(e.to_string()),
            }
        }
        Commands::Serve { path, port, ui_dir } => {
            server::run_serve(&path, port, ui_dir).map(|()| true)
        }
    };

    match res {
        Ok(true) => ExitCode::SUCCESS,
        Ok(false) => ExitCode::from(1),
        Err(e) => {
            eprintln!("Error: {e}");
            ExitCode::from(1)
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use tempfile::TempDir;

    #[test]
    fn test_init_validate_pack_unpack_cycle() {
        let tmp = TempDir::new().unwrap();
        let proj = tmp.path().join("demo");
        run_init(&proj, InitMode::Stage, "Test Comic", false).unwrap();
        assert!(run_validate(&proj, false).unwrap());

        // Last-file collision must abort with zero writes
        let proj2 = tmp.path().join("last_collision");
        std::fs::create_dir_all(proj2.join("locales")).unwrap();
        std::fs::write(proj2.join("locales/en.json"), b"KEEP_ME").unwrap();
        assert!(run_init(&proj2, InitMode::Stage, "Collision", false).is_err());
        assert!(!proj2.join("comic.yaml").exists());
        assert_eq!(
            std::fs::read(proj2.join("locales/en.json")).unwrap(),
            b"KEEP_ME"
        );

        let cbx = tmp.path().join("demo.cbx");
        pack_directory_to_cbx(&proj, &cbx).unwrap();
        assert!(run_validate(&cbx, false).unwrap());

        let unpacked = tmp.path().join("unpacked");
        let n = unpack_cbx_to_dir_with_options(&cbx, &unpacked, false).unwrap();
        assert!(n >= 4);
        assert!(unpacked.join("comic.json").is_file());
        // Second unpack without --force must fail cleanly
        assert!(unpack_cbx_to_dir_with_options(&cbx, &unpacked, false).is_err());
        // With --force succeeds
        assert!(unpack_cbx_to_dir_with_options(&cbx, &unpacked, true).is_ok());
    }
}
