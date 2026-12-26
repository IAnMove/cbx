use crate::models::{
    BorderStyle, FrameShape, PageTemplate, PanelBorder, PanelFrame, Point, ReadingDirection, Rect,
};
use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct ResolvedFrame {
    pub shape: FrameShape,
    pub rect: Rect,
    pub points: Vec<Point>,
    pub border: PanelBorder,
}

impl ResolvedFrame {
    pub fn from_rect(rect: Rect, border: PanelBorder) -> Self {
        let points = vec![
            [rect.x, rect.y],
            [rect.x + rect.w, rect.y],
            [rect.x + rect.w, rect.y + rect.h],
            [rect.x, rect.y + rect.h],
        ];
        let shape = if rect.radius.unwrap_or(0.0) > 0.0 {
            FrameShape::Rounded
        } else {
            FrameShape::Rect
        };
        Self {
            shape,
            rect,
            points,
            border,
        }
    }

    pub fn from_polygon(points: Vec<Point>, border: PanelBorder) -> Self {
        let (mut min_x, mut min_y, mut max_x, mut max_y) = (100.0_f64, 100.0_f64, 0.0_f64, 0.0_f64);
        for [px, py] in &points {
            min_x = min_x.min(*px);
            min_y = min_y.min(*py);
            max_x = max_x.max(*px);
            max_y = max_y.max(*py);
        }
        let rect = Rect {
            x: min_x,
            y: min_y,
            w: (max_x - min_x).max(1.0),
            h: (max_y - min_y).max(1.0),
            radius: None,
        };
        Self {
            shape: FrameShape::Polygon,
            rect,
            points,
            border,
        }
    }

    pub fn from_panel_frame(frame: Option<&PanelFrame>) -> Self {
        let default_rect = Rect {
            x: 0.0,
            y: 0.0,
            w: 100.0,
            h: 100.0,
            radius: None,
        };
        let Some(f) = frame else {
            return Self::from_rect(
                default_rect,
                PanelBorder {
                    width: 0.0,
                    color: "#0f172a".to_string(),
                    style: BorderStyle::None,
                },
            );
        };
        let border = f.border.clone().unwrap_or_default();
        match f.shape {
            FrameShape::Polygon => {
                if let Some(pts) = &f.points {
                    if pts.len() >= 3 {
                        return Self::from_polygon(pts.clone(), border);
                    }
                }
                Self::from_rect(f.rect.clone().unwrap_or(default_rect), border)
            }
            FrameShape::Rect | FrameShape::Rounded => {
                let mut r = f.rect.clone().unwrap_or(default_rect);
                if f.shape == FrameShape::Rounded && r.radius.is_none() {
                    r.radius = Some(2.0);
                }
                Self::from_rect(r, border)
            }
        }
    }
}

fn rect_slot(x: f64, y: f64, w: f64, h: f64) -> ResolvedFrame {
    ResolvedFrame::from_rect(
        Rect {
            x,
            y,
            w,
            h,
            radius: None,
        },
        PanelBorder::default(),
    )
}

fn order_pair<T>(left: T, right: T, direction: ReadingDirection) -> [T; 2] {
    match direction {
        ReadingDirection::Ltr => [left, right],
        ReadingDirection::Rtl => [right, left],
    }
}

pub fn resolve_template_slots(
    template: PageTemplate,
    margin: f64,
    gutter: f64,
    direction: ReadingDirection,
) -> Vec<ResolvedFrame> {
    let m = margin.clamp(0.0, 20.0);
    let g = gutter.clamp(0.0, 15.0);
    let uw = 100.0 - 2.0 * m;
    let uh = 100.0 - 2.0 * m;

    match template {
        PageTemplate::Splash => vec![rect_slot(m, m, uw, uh)],
        PageTemplate::SplitH => {
            let h = (uh - g) / 2.0;
            vec![rect_slot(m, m, uw, h), rect_slot(m, m + h + g, uw, h)]
        }
        PageTemplate::SplitV => {
            let w = (uw - g) / 2.0;
            let [first, second] = order_pair(
                rect_slot(m, m, w, uh),
                rect_slot(m + w + g, m, w, uh),
                direction,
            );
            vec![first, second]
        }
        PageTemplate::Cinematic3 => {
            let h = (uh - 2.0 * g) / 3.0;
            vec![
                rect_slot(m, m, uw, h),
                rect_slot(m, m + h + g, uw, h),
                rect_slot(m, m + 2.0 * (h + g), uw, h),
            ]
        }
        PageTemplate::Grid2x2 => {
            let w = (uw - g) / 2.0;
            let h = (uh - g) / 2.0;
            let [r0a, r0b] = order_pair(
                rect_slot(m, m, w, h),
                rect_slot(m + w + g, m, w, h),
                direction,
            );
            let [r1a, r1b] = order_pair(
                rect_slot(m, m + h + g, w, h),
                rect_slot(m + w + g, m + h + g, w, h),
                direction,
            );
            vec![r0a, r0b, r1a, r1b]
        }
        PageTemplate::Grid2x3 => {
            let w = (uw - g) / 2.0;
            let h = (uh - 2.0 * g) / 3.0;
            let mut out = Vec::with_capacity(6);
            for row in 0..3 {
                let y = m + (row as f64) * (h + g);
                let [a, b] = order_pair(
                    rect_slot(m, y, w, h),
                    rect_slot(m + w + g, y, w, h),
                    direction,
                );
                out.push(a);
                out.push(b);
            }
            out
        }
        PageTemplate::HeroTop3 => {
            let top_h = (uh - g) * 0.55;
            let bot_h = (uh - g) * 0.45;
            let w = (uw - g) / 2.0;
            let y2 = m + top_h + g;
            let [b0, b1] = order_pair(
                rect_slot(m, y2, w, bot_h),
                rect_slot(m + w + g, y2, w, bot_h),
                direction,
            );
            vec![rect_slot(m, m, uw, top_h), b0, b1]
        }
        PageTemplate::HeroBottom3 => {
            let top_h = (uh - g) * 0.45;
            let bot_h = (uh - g) * 0.55;
            let w = (uw - g) / 2.0;
            let [t0, t1] = order_pair(
                rect_slot(m, m, w, top_h),
                rect_slot(m + w + g, m, w, top_h),
                direction,
            );
            vec![t0, t1, rect_slot(m, m + top_h + g, uw, bot_h)]
        }
        PageTemplate::Manga4Diagonal => {
            let left = m;
            let right = 100.0 - m;
            let top = m;
            let bottom = 100.0 - m;
            let half_g = g / 2.0;

            let y1_l = top + uh * 0.30;
            let y1_r = top + uh * 0.22;
            let y2_l = top + uh * 0.63;
            let y2_r = top + uh * 0.71;
            let x_mid_top = left + uw * 0.53;
            let x_mid_bot = left + uw * 0.44;

            let p0 = ResolvedFrame::from_polygon(
                vec![
                    [left, top],
                    [right, top],
                    [right, y1_r - half_g],
                    [left, y1_l - half_g],
                ],
                PanelBorder::default(),
            );
            let p1 = ResolvedFrame::from_polygon(
                vec![
                    [left, y1_l + half_g],
                    [right, y1_r + half_g],
                    [right, y2_r - half_g],
                    [left, y2_l - half_g],
                ],
                PanelBorder::default(),
            );
            let p_bot_left = ResolvedFrame::from_polygon(
                vec![
                    [left, y2_l + half_g],
                    [x_mid_top - half_g, (y2_l + y2_r) * 0.5 + half_g],
                    [x_mid_bot - half_g, bottom],
                    [left, bottom],
                ],
                PanelBorder::default(),
            );
            let p_bot_right = ResolvedFrame::from_polygon(
                vec![
                    [x_mid_top + half_g, (y2_l + y2_r) * 0.5 + half_g],
                    [right, y2_r + half_g],
                    [right, bottom],
                    [x_mid_bot + half_g, bottom],
                ],
                PanelBorder::default(),
            );
            let [p2, p3] = order_pair(p_bot_left, p_bot_right, direction);
            vec![p0, p1, p2, p3]
        }
        PageTemplate::Custom => Vec::new(),
    }
}
