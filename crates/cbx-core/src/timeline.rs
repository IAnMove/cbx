use crate::error::{CbxError, Result};
use crate::models::{
    Atmosphere, AudioKind, BeatLayout, ComicManifest, ConditionExpr, FitMode, ImageLayer, Layer,
    PageTemplate, Panel, RevealMode,
};
use crate::templates::{resolve_template_slots, ResolvedFrame};
use serde::{Deserialize, Serialize};
use std::collections::HashMap;

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ResolvedPanel {
    pub panel: Panel,
    pub frame: ResolvedFrame,
    pub effective_atmosphere: Atmosphere,
    pub background: String,
    pub page_index: usize,
    pub beat_index: usize,
    pub source_container_id: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ResolvedBeat {
    pub index: usize,
    pub id: String,
    pub layout: BeatLayout,
    pub reveal: RevealMode,
    pub background: String,
    pub atmosphere: Atmosphere,
    pub page_index: usize,
    pub panels: Vec<ResolvedPanel>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ResolvedPage {
    pub index: usize,
    pub id: String,
    pub title_key: Option<String>,
    pub template: PageTemplate,
    pub background: String,
    pub atmosphere: Atmosphere,
    pub synthetic: bool,
    pub panels: Vec<ResolvedPanel>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ResolvedAudioTrack {
    pub id: String,
    pub src: String,
    pub kind: AudioKind,
    pub r#loop: bool,
    pub volume: f64,
    pub fade_in_ms: u32,
    pub fade_out_ms: u32,
    pub start_beat: usize,
    pub end_beat: usize,
    pub condition: Option<ConditionExpr>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ResolvedTimeline {
    pub beats: Vec<ResolvedBeat>,
    pub pages: Vec<ResolvedPage>,
    pub audio_tracks: Vec<ResolvedAudioTrack>,
    pub id_to_beat_range: HashMap<String, (usize, usize)>,
}

fn merge_atmosphere(parent: Option<&Atmosphere>, child: Option<&Atmosphere>) -> Atmosphere {
    let mut out = parent.cloned().unwrap_or_default();
    if let Some(c) = child {
        if c.ambilight.is_some() {
            out.ambilight = c.ambilight.clone();
        }
        if c.particles != crate::models::ParticleKind::None {
            out.particles = c.particles;
        }
        if c.haptics.is_some() {
            out.haptics = c.haptics.clone();
        }
    }
    out
}

fn normalize_panel(mut panel: Panel) -> Panel {
    if panel.layers.is_empty() {
        if let Some(img_src) = panel.image.clone() {
            panel.layers.push(Layer::Image(ImageLayer {
                id: format!("{}_base", panel.id),
                src: img_src,
                alt_src: panel.alt_src.clone(),
                rect: None,
                fit: FitMode::Cover,
                parallax_depth: 0.0,
                breakout: false,
                opacity: 1.0,
                condition: None,
            }));
        }
    }
    panel
}

impl ResolvedTimeline {
    pub fn from_manifest(manifest: &ComicManifest) -> Result<Self> {
        let has_scenes = manifest.scenes.as_ref().is_some_and(|s| !s.is_empty());
        let has_pages = manifest.pages.as_ref().is_some_and(|p| !p.is_empty());
        if !has_scenes && !has_pages {
            return Err(CbxError::InvalidFormat(
                "Manifest must contain at least one scene or page".to_string(),
            ));
        }

        let mut beats: Vec<ResolvedBeat> = Vec::new();
        let mut pages: Vec<ResolvedPage> = Vec::new();
        let mut id_to_beat_range: HashMap<String, (usize, usize)> = HashMap::new();

        // 1. Resolve native scenes[] (Stage Flow)
        if let Some(scenes) = &manifest.scenes {
            for scene in scenes {
                if scene.panels.is_empty() {
                    return Err(CbxError::InvalidFormat(format!(
                        "Scene '{}' must contain at least one panel",
                        scene.id
                    )));
                }
                let scene_start_beat = beats.len();
                let mut idx = 0;
                while idx < scene.panels.len() {
                    let beat_index = beats.len();
                    let page_index = pages.len();
                    let first_panel = &scene.panels[idx];
                    let group_id = first_panel.beat_id.clone();

                    let mut grouped_panels = vec![first_panel.clone()];
                    idx += 1;
                    if let Some(gid) = &group_id {
                        while idx < scene.panels.len()
                            && scene.panels[idx].beat_id.as_deref() == Some(gid.as_str())
                        {
                            grouped_panels.push(scene.panels[idx].clone());
                            idx += 1;
                        }
                    }

                    let beat_id = group_id.unwrap_or_else(|| grouped_panels[0].id.clone());
                    let beat_layout = grouped_panels[0].beat_layout;
                    let reveal = grouped_panels[0].reveal;
                    let beat_bg = grouped_panels[0]
                        .background
                        .clone()
                        .unwrap_or_else(|| scene.background.clone());
                    let beat_atmo = merge_atmosphere(
                        scene.atmosphere.as_ref(),
                        grouped_panels[0].atmosphere.as_ref(),
                    );

                    let mut resolved_panels = Vec::with_capacity(grouped_panels.len());
                    for raw_panel in grouped_panels {
                        let panel = normalize_panel(raw_panel);
                        let eff_atmo =
                            merge_atmosphere(scene.atmosphere.as_ref(), panel.atmosphere.as_ref());
                        let bg = panel
                            .background
                            .clone()
                            .unwrap_or_else(|| scene.background.clone());
                        let frame = ResolvedFrame::from_panel_frame(panel.frame.as_ref());
                        id_to_beat_range.insert(panel.id.clone(), (beat_index, beat_index));
                        resolved_panels.push(ResolvedPanel {
                            panel,
                            frame,
                            effective_atmosphere: eff_atmo,
                            background: bg,
                            page_index,
                            beat_index,
                            source_container_id: scene.id.clone(),
                        });
                    }

                    id_to_beat_range.insert(beat_id.clone(), (beat_index, beat_index));

                    // Synthesize a page for this beat so Page View & Export always work cleanly
                    let synth_panels: Vec<ResolvedPanel> = if resolved_panels.len() == 1 {
                        let mut p = resolved_panels[0].clone();
                        p.frame = ResolvedFrame::from_rect(
                            crate::models::Rect {
                                x: 0.0,
                                y: 0.0,
                                w: 100.0,
                                h: 100.0,
                                radius: None,
                            },
                            Default::default(),
                        );
                        vec![p]
                    } else {
                        let count = resolved_panels.len() as f64;
                        resolved_panels
                            .iter()
                            .enumerate()
                            .map(|(i, rp)| {
                                let mut cloned = rp.clone();
                                let rect = match beat_layout {
                                    BeatLayout::Row => crate::models::Rect {
                                        x: (i as f64) * (100.0 / count),
                                        y: 0.0,
                                        w: 100.0 / count,
                                        h: 100.0,
                                        radius: None,
                                    },
                                    BeatLayout::Column => crate::models::Rect {
                                        x: 0.0,
                                        y: (i as f64) * (100.0 / count),
                                        w: 100.0,
                                        h: 100.0 / count,
                                        radius: None,
                                    },
                                };
                                cloned.frame = ResolvedFrame::from_rect(rect, Default::default());
                                cloned
                            })
                            .collect()
                    };

                    pages.push(ResolvedPage {
                        index: page_index,
                        id: format!("synth_{}", beat_id),
                        title_key: scene.title_key.clone(),
                        template: PageTemplate::Splash,
                        background: beat_bg.clone(),
                        atmosphere: beat_atmo.clone(),
                        synthetic: true,
                        panels: synth_panels,
                    });

                    beats.push(ResolvedBeat {
                        index: beat_index,
                        id: beat_id,
                        layout: beat_layout,
                        reveal,
                        background: beat_bg,
                        atmosphere: beat_atmo,
                        page_index,
                        panels: resolved_panels,
                    });
                }

                if beats.len() > scene_start_beat {
                    id_to_beat_range.insert(scene.id.clone(), (scene_start_beat, beats.len() - 1));
                }
            }
        }

        // 2. Resolve classic pages[] (Paged Layout)
        if let Some(manifest_pages) = &manifest.pages {
            for page in manifest_pages {
                if page.panels.is_empty() {
                    return Err(CbxError::InvalidFormat(format!(
                        "Page '{}' must contain at least one panel",
                        page.id
                    )));
                }
                let page_index = pages.len();
                let page_start_beat = beats.len();
                let slots = resolve_template_slots(
                    page.template,
                    page.margin,
                    page.gutter,
                    manifest.reading.direction,
                );

                let mut page_resolved_panels: Vec<ResolvedPanel> = Vec::new();
                let mut idx = 0;
                while idx < page.panels.len() {
                    let beat_index = beats.len();
                    let first_panel = &page.panels[idx];
                    let group_id = first_panel.beat_id.clone();

                    let mut grouped_indices = vec![idx];
                    idx += 1;
                    if let Some(gid) = &group_id {
                        while idx < page.panels.len()
                            && page.panels[idx].beat_id.as_deref() == Some(gid.as_str())
                        {
                            grouped_indices.push(idx);
                            idx += 1;
                        }
                    }

                    let beat_id =
                        group_id.unwrap_or_else(|| page.panels[grouped_indices[0]].id.clone());
                    let beat_layout = page.panels[grouped_indices[0]].beat_layout;
                    let reveal = page.panels[grouped_indices[0]].reveal;
                    let beat_bg = page.panels[grouped_indices[0]]
                        .background
                        .clone()
                        .unwrap_or_else(|| page.background.clone());
                    let beat_atmo = merge_atmosphere(
                        page.atmosphere.as_ref(),
                        page.panels[grouped_indices[0]].atmosphere.as_ref(),
                    );

                    let mut beat_panels = Vec::with_capacity(grouped_indices.len());
                    for p_i in grouped_indices {
                        let panel = normalize_panel(page.panels[p_i].clone());
                        let frame = if let Some(custom_frame) = &panel.frame {
                            ResolvedFrame::from_panel_frame(Some(custom_frame))
                        } else {
                            let slot_idx = panel.slot.unwrap_or(p_i);
                            slots
                                .get(slot_idx)
                                .cloned()
                                .unwrap_or_else(|| ResolvedFrame::from_panel_frame(None))
                        };
                        let eff_atmo =
                            merge_atmosphere(page.atmosphere.as_ref(), panel.atmosphere.as_ref());
                        let bg = panel
                            .background
                            .clone()
                            .unwrap_or_else(|| page.background.clone());
                        id_to_beat_range.insert(panel.id.clone(), (beat_index, beat_index));

                        let rp = ResolvedPanel {
                            panel,
                            frame,
                            effective_atmosphere: eff_atmo,
                            background: bg,
                            page_index,
                            beat_index,
                            source_container_id: page.id.clone(),
                        };
                        page_resolved_panels.push(rp.clone());
                        beat_panels.push(rp);
                    }

                    id_to_beat_range.insert(beat_id.clone(), (beat_index, beat_index));
                    beats.push(ResolvedBeat {
                        index: beat_index,
                        id: beat_id,
                        layout: beat_layout,
                        reveal,
                        background: beat_bg,
                        atmosphere: beat_atmo,
                        page_index,
                        panels: beat_panels,
                    });
                }

                if beats.len() > page_start_beat {
                    id_to_beat_range.insert(page.id.clone(), (page_start_beat, beats.len() - 1));
                }

                pages.push(ResolvedPage {
                    index: page_index,
                    id: page.id.clone(),
                    title_key: page.title_key.clone(),
                    template: page.template,
                    background: page.background.clone(),
                    atmosphere: page.atmosphere.clone().unwrap_or_default(),
                    synthetic: false,
                    panels: page_resolved_panels,
                });
            }
        }

        if beats.is_empty() {
            return Err(CbxError::InvalidFormat(
                "Comic must contain at least one readable panel/beat".to_string(),
            ));
        }

        // 3. Resolve AudioTrack ranges to [start_beat..=end_beat]
        let mut audio_tracks = Vec::with_capacity(manifest.audio_tracks.len());
        for track in &manifest.audio_tracks {
            let start_beat = id_to_beat_range
                .get(&track.range.from)
                .map(|(s, _)| *s)
                .unwrap_or(0);
            let end_beat = id_to_beat_range
                .get(&track.range.to)
                .map(|(_, e)| *e)
                .unwrap_or_else(|| beats.len().saturating_sub(1));
            let (s, e) = if start_beat <= end_beat {
                (start_beat, end_beat)
            } else {
                (end_beat, start_beat)
            };
            audio_tracks.push(ResolvedAudioTrack {
                id: track.id.clone(),
                src: track.src.clone(),
                kind: track.kind,
                r#loop: track.r#loop,
                volume: track.volume,
                fade_in_ms: track.fade_in_ms,
                fade_out_ms: track.fade_out_ms,
                start_beat: s,
                end_beat: e,
                condition: track.condition.clone(),
            });
        }

        Ok(Self {
            beats,
            pages,
            audio_tracks,
            id_to_beat_range,
        })
    }
}
