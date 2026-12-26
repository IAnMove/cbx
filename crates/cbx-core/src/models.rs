use serde::{Deserialize, Serialize};
use std::collections::BTreeMap;

pub const CBX_MIME_TYPE: &str = "application/vnd.cbx+zip";
pub const CBXL_MIME_TYPE: &str = "application/vnd.cbxl+zip";
pub const CBX_SPEC_VERSION: &str = "1.0";

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct ComicManifest {
    #[serde(rename = "$schema", skip_serializing_if = "Option::is_none")]
    pub schema: Option<String>,
    pub cbx_version: String,
    pub id: String,
    pub metadata: Metadata,
    pub reading: ReadingConfig,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub fonts: Vec<FontDef>,
    #[serde(default, skip_serializing_if = "BTreeMap::is_empty")]
    pub initial_state: BTreeMap<String, StateValue>,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub audio_tracks: Vec<AudioTrack>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub pages: Option<Vec<Page>>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub scenes: Option<Vec<Scene>>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(untagged)]
pub enum StateValue {
    Bool(bool),
    Number(f64),
    Text(String),
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct Rect {
    pub x: f64,
    pub y: f64,
    pub w: f64,
    pub h: f64,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub radius: Option<f64>,
}

pub type Point = [f64; 2];

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct Transform {
    #[serde(default)]
    pub x: f64,
    #[serde(default)]
    pub y: f64,
    #[serde(default)]
    pub rotate: f64,
    #[serde(default = "default_one")]
    pub scale: f64,
    #[serde(default = "default_one")]
    pub opacity: f64,
}

impl Default for Transform {
    fn default() -> Self {
        Self {
            x: 0.0,
            y: 0.0,
            rotate: 0.0,
            scale: 1.0,
            opacity: 1.0,
        }
    }
}

fn default_one() -> f64 {
    1.0
}

fn default_true() -> bool {
    true
}

fn default_audio_volume() -> f64 {
    0.7
}

fn default_sfx_volume() -> f64 {
    0.85
}

fn default_video_volume() -> f64 {
    0.8
}

fn default_fade_ms() -> u32 {
    1500
}

fn default_page_margin() -> f64 {
    3.0
}

fn default_page_gutter() -> f64 {
    2.0
}

fn default_page_bg() -> String {
    "#ffffff".to_string()
}

fn default_scene_bg() -> String {
    "#090d16".to_string()
}

fn default_page_aspect() -> String {
    "2:3".to_string()
}

fn default_glow_color() -> String {
    "#38bdf8".to_string()
}

fn default_border_width() -> f64 {
    2.5
}

fn default_border_color() -> String {
    "#0f172a".to_string()
}

fn default_flashlight_radius() -> f64 {
    18.0
}

fn default_complete_threshold() -> f64 {
    0.9
}

#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "lowercase")]
pub enum ComparisonOp {
    Eq,
    Neq,
    Gt,
    Gte,
    Lt,
    Lte,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct ConditionAll {
    pub all: Vec<ConditionExpr>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct ConditionAny {
    pub any: Vec<ConditionExpr>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct ConditionComparison {
    pub var: String,
    pub op: ComparisonOp,
    pub value: StateValue,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(untagged)]
pub enum ConditionExpr {
    All(ConditionAll),
    Any(ConditionAny),
    Comparison(ConditionComparison),
}

#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "lowercase")]
pub enum ActionType {
    Set,
    Toggle,
    Add,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct StateAction {
    #[serde(rename = "type")]
    pub action_type: ActionType,
    pub var: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub value: Option<StateValue>,
}

#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq, Default)]
#[serde(rename_all = "lowercase")]
pub enum CreatorRole {
    Writer,
    Artist,
    Colorist,
    Letterer,
    Sound,
    Interactive,
    Editor,
    #[default]
    Creator,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct Creator {
    pub name: String,
    #[serde(default)]
    pub role: CreatorRole,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct Metadata {
    pub title: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub subtitle: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub series: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub issue_number: Option<f64>,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub creators: Vec<Creator>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub publisher: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub release_date: Option<String>,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub genres: Vec<String>,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub tags: Vec<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub age_rating: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub summary: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub cover_asset: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub license: Option<String>,
}

#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq, Default)]
#[serde(rename_all = "lowercase")]
pub enum ReadingDirection {
    #[default]
    Ltr,
    Rtl,
}

#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq, Default)]
#[serde(rename_all = "lowercase")]
pub enum ViewMode {
    #[default]
    Stage,
    Paged,
    Double,
    Scroll,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct ReadingConfig {
    #[serde(default)]
    pub direction: ReadingDirection,
    #[serde(default)]
    pub default_view: ViewMode,
    pub default_locale: String,
    pub locales: Vec<String>,
    #[serde(default = "default_page_aspect")]
    pub page_aspect_ratio: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct FontDef {
    pub id: String,
    pub family: String,
    pub src: String,
    #[serde(default = "default_normal_str")]
    pub weight: String,
    #[serde(default = "default_normal_str")]
    pub style: String,
}

fn default_normal_str() -> String {
    "normal".to_string()
}

#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq, Default)]
#[serde(rename_all = "lowercase")]
pub enum AudioKind {
    #[default]
    Ambient,
    Music,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct AudioRange {
    pub from: String,
    pub to: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct AudioTrack {
    pub id: String,
    pub src: String,
    #[serde(default)]
    pub kind: AudioKind,
    #[serde(default = "default_true")]
    pub r#loop: bool,
    #[serde(default = "default_audio_volume")]
    pub volume: f64,
    #[serde(default = "default_fade_ms")]
    pub fade_in_ms: u32,
    #[serde(default = "default_fade_ms")]
    pub fade_out_ms: u32,
    pub range: AudioRange,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub condition: Option<ConditionExpr>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(untagged)]
pub enum AmbilightConfig {
    Enabled(bool),
    Color(String),
}

#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq, Default)]
#[serde(rename_all = "lowercase")]
pub enum ParticleKind {
    #[default]
    None,
    Rain,
    Snow,
    Embers,
    Fog,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(untagged)]
pub enum HapticsConfig {
    Preset(String),
    Pattern(Vec<u32>),
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Default)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct Atmosphere {
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub ambilight: Option<AmbilightConfig>,
    #[serde(default)]
    pub particles: ParticleKind,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub haptics: Option<HapticsConfig>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Default)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct AltArtSources {
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub sketch: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub inks: Option<String>,
}

#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq, Default)]
#[serde(rename_all = "lowercase")]
pub enum FitMode {
    #[default]
    Cover,
    Contain,
    Fill,
}

#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq, Default)]
#[serde(rename_all = "lowercase")]
pub enum VideoPlayback {
    #[default]
    Loop,
    Once,
    Pingpong,
    Scrub,
}

#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq, Default)]
#[serde(rename_all = "lowercase")]
pub enum Axis {
    #[default]
    X,
    Y,
}

#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "lowercase")]
pub enum PopupMechanic {
    Slider,
    Flap,
    Flashlight,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(tag = "type", rename_all = "snake_case")]
pub enum Layer {
    Image(ImageLayer),
    Video(VideoLayer),
    InteractivePopup(InteractivePopupLayer),
    Widget(WidgetLayer),
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct ImageLayer {
    pub id: String,
    pub src: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub alt_src: Option<AltArtSources>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub rect: Option<Rect>,
    #[serde(default)]
    pub fit: FitMode,
    #[serde(default)]
    pub parallax_depth: f64,
    #[serde(default)]
    pub breakout: bool,
    #[serde(default = "default_one")]
    pub opacity: f64,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub condition: Option<ConditionExpr>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct VideoLayer {
    pub id: String,
    pub src: String,
    pub poster: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub rect: Option<Rect>,
    #[serde(default)]
    pub fit: FitMode,
    #[serde(default)]
    pub playback: VideoPlayback,
    #[serde(default)]
    pub scrub_axis: Axis,
    #[serde(default = "default_true")]
    pub muted: bool,
    #[serde(default = "default_video_volume")]
    pub volume: f64,
    #[serde(default)]
    pub breakout: bool,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub condition: Option<ConditionExpr>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct InteractivePopupLayer {
    pub id: String,
    pub mechanic: PopupMechanic,
    pub src: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub open_src: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub reveal_src: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub rect: Option<Rect>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub handle_rect: Option<Rect>,
    #[serde(default)]
    pub axis: Axis,
    #[serde(default = "default_flashlight_radius")]
    pub radius: f64,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub from_transform: Option<Transform>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub to_transform: Option<Transform>,
    #[serde(default = "default_complete_threshold")]
    pub complete_threshold: f64,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub sfx: Option<String>,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub on_complete_actions: Vec<StateAction>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub condition: Option<ConditionExpr>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct WidgetLayer {
    pub id: String,
    pub entry: String,
    pub poster: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub rect: Option<Rect>,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub allowed_state_keys: Vec<String>,
    #[serde(default)]
    pub params: serde_json::Value,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub condition: Option<ConditionExpr>,
}

#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq, Default)]
#[serde(rename_all = "lowercase")]
pub enum HotspotShape {
    #[default]
    Rect,
    Polygon,
    Layer,
}

#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq, Default)]
#[serde(rename_all = "lowercase")]
pub enum HotspotVisual {
    #[default]
    Glow,
    Pulse,
    Outline,
    None,
}

#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq, Default)]
#[serde(rename_all = "lowercase")]
pub enum HotspotCursor {
    #[default]
    Talk,
    Inspect,
    Action,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct Hotspot {
    pub id: String,
    #[serde(default)]
    pub shape: HotspotShape,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub rect: Option<Rect>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub points: Option<Vec<Point>>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub layer_id: Option<String>,
    #[serde(default)]
    pub visual: HotspotVisual,
    #[serde(default = "default_glow_color")]
    pub glow_color: String,
    #[serde(default)]
    pub cursor: HotspotCursor,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub label_key: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub sfx: Option<String>,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub actions: Vec<StateAction>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub goto: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub condition: Option<ConditionExpr>,
}

#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq, Default)]
#[serde(rename_all = "snake_case")]
pub enum BalloonKind {
    #[default]
    Speech,
    Thought,
    Shout,
    Whisper,
    Caption,
    Sfx,
    ArtRegion,
}

#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq, Default)]
#[serde(rename_all = "lowercase")]
pub enum BalloonTrigger {
    #[default]
    Immediate,
    Step,
    Hotspot,
}

#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq, Default)]
#[serde(rename_all = "lowercase")]
pub enum BalloonEffect {
    #[default]
    None,
    Tremble,
    Pulse,
    Slam,
    Typewriter,
}

#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq, Default)]
#[serde(rename_all = "lowercase")]
pub enum TextAlign {
    #[default]
    Center,
    Left,
    Right,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Default)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct BalloonStyle {
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub bg_color: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub text_color: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub border_color: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub border_width: Option<f64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub max_font_size: Option<f64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub min_font_size: Option<f64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub rotation: Option<f64>,
    #[serde(default)]
    pub align: TextAlign,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct Balloon {
    pub id: String,
    pub text_key: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub speaker: Option<String>,
    #[serde(default)]
    pub kind: BalloonKind,
    pub rect: Rect,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub tail_tip: Option<Point>,
    #[serde(default)]
    pub trigger: BalloonTrigger,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub step_index: Option<u32>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub hotspot_id: Option<String>,
    #[serde(default)]
    pub effect: BalloonEffect,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub font_id: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub style: Option<BalloonStyle>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub condition: Option<ConditionExpr>,
}

#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq, Default)]
#[serde(rename_all = "lowercase")]
pub enum SfxTrigger {
    #[default]
    Enter,
    Step,
    Hotspot,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct PanelSfx {
    pub id: String,
    pub src: String,
    #[serde(default)]
    pub trigger: SfxTrigger,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub step_index: Option<u32>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub hotspot_id: Option<String>,
    #[serde(default = "default_sfx_volume")]
    pub volume: f64,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct ChoiceOption {
    pub id: String,
    pub label_key: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub condition: Option<ConditionExpr>,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub actions: Vec<StateAction>,
    pub goto: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct PanelChoices {
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub prompt_key: Option<String>,
    pub options: Vec<ChoiceOption>,
}

#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq, Default)]
#[serde(rename_all = "lowercase")]
pub enum FrameShape {
    #[default]
    Rect,
    Rounded,
    Polygon,
}

#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq, Default)]
#[serde(rename_all = "lowercase")]
pub enum BorderStyle {
    #[default]
    Solid,
    Rough,
    None,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct PanelBorder {
    #[serde(default = "default_border_width")]
    pub width: f64,
    #[serde(default = "default_border_color")]
    pub color: String,
    #[serde(default)]
    pub style: BorderStyle,
}

impl Default for PanelBorder {
    fn default() -> Self {
        Self {
            width: default_border_width(),
            color: default_border_color(),
            style: BorderStyle::Solid,
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Default)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct PanelFrame {
    #[serde(default)]
    pub shape: FrameShape,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub rect: Option<Rect>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub points: Option<Vec<Point>>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub border: Option<PanelBorder>,
}

#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq, Default)]
#[serde(rename_all = "lowercase")]
pub enum BeatLayout {
    #[default]
    Row,
    Column,
}

#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq, Default)]
#[serde(rename_all = "lowercase")]
pub enum RevealMode {
    #[default]
    Peek,
    Cut,
}

/// Entrada de la viñeta en Escenario. Sin indicar, el lector usa su transición habitual.
#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "lowercase")]
pub enum PanelTransition {
    Fade,
    Slide,
    Zoom,
    Flash,
    Shake,
    Iris,
}

/// Encuadre: punto de la ilustración (0..100) y aumento.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct CameraShot {
    #[serde(default = "default_half")]
    pub x: f64,
    #[serde(default = "default_half")]
    pub y: f64,
    #[serde(default = "default_one")]
    pub zoom: f64,
}

fn default_half() -> f64 {
    50.0
}

fn default_camera_ms() -> u32 {
    6000
}

/// Movimiento de cámara sobre la ilustración. El encuadre omitido es la viñeta completa.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct PanelCamera {
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub from: Option<CameraShot>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub to: Option<CameraShot>,
    #[serde(default = "default_camera_ms")]
    pub duration_ms: u32,
}

fn default_aspect_auto() -> String {
    "auto".to_string()
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct Panel {
    pub id: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub beat_id: Option<String>,
    #[serde(default)]
    pub beat_layout: BeatLayout,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub slot: Option<usize>,
    #[serde(default = "default_aspect_auto")]
    pub aspect_ratio: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub frame: Option<PanelFrame>,
    #[serde(default)]
    pub reveal: RevealMode,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub transition: Option<PanelTransition>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub camera: Option<PanelCamera>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub background: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub atmosphere: Option<Atmosphere>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub image: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub alt_src: Option<AltArtSources>,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub layers: Vec<Layer>,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub hotspots: Vec<Hotspot>,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub balloons: Vec<Balloon>,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub sfx: Vec<PanelSfx>,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub on_enter_actions: Vec<StateAction>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub choices: Option<PanelChoices>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub condition: Option<ConditionExpr>,
}

#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq, Default)]
pub enum PageTemplate {
    #[serde(rename = "splash")]
    Splash,
    #[serde(rename = "split-h")]
    SplitH,
    #[serde(rename = "split-v")]
    SplitV,
    #[serde(rename = "cinematic-3")]
    Cinematic3,
    #[serde(rename = "grid-2x2")]
    Grid2x2,
    #[serde(rename = "grid-2x3")]
    Grid2x3,
    #[serde(rename = "hero-top-3")]
    HeroTop3,
    #[serde(rename = "hero-bottom-3")]
    HeroBottom3,
    #[serde(rename = "manga-4-diagonal")]
    Manga4Diagonal,
    #[default]
    #[serde(rename = "custom")]
    Custom,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct Page {
    pub id: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub title_key: Option<String>,
    #[serde(default)]
    pub template: PageTemplate,
    #[serde(default = "default_page_margin")]
    pub margin: f64,
    #[serde(default = "default_page_gutter")]
    pub gutter: f64,
    #[serde(default = "default_page_bg")]
    pub background: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub atmosphere: Option<Atmosphere>,
    pub panels: Vec<Panel>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct Scene {
    pub id: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub title_key: Option<String>,
    #[serde(default = "default_scene_bg")]
    pub background: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub atmosphere: Option<Atmosphere>,
    pub panels: Vec<Panel>,
}
