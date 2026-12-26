use crate::models::{ActionType, ComparisonOp, ConditionExpr, StateAction, StateValue};
use std::collections::BTreeMap;

/// Unified floating-point comparison tolerance shared with JS (`store.js`).
pub const NUMERIC_EPSILON: f64 = 1e-9;

fn as_f64(v: &StateValue) -> Option<f64> {
    match v {
        StateValue::Number(n) if n.is_finite() => Some(*n),
        StateValue::Number(_) => None,
        StateValue::Bool(b) => Some(if *b { 1.0 } else { 0.0 }),
        StateValue::Text(s) => {
            let trimmed = s.trim();
            if trimmed.is_empty() {
                None
            } else {
                trimmed.parse::<f64>().ok().filter(|n| n.is_finite())
            }
        }
    }
}

fn values_equal(a: &StateValue, b: &StateValue) -> bool {
    match (a, b) {
        (StateValue::Bool(x), StateValue::Bool(y)) => x == y,
        (StateValue::Number(x), StateValue::Number(y)) => (x - y).abs() <= NUMERIC_EPSILON,
        (StateValue::Text(x), StateValue::Text(y)) => x == y,
        _ => false,
    }
}

pub fn evaluate_condition(cond: &ConditionExpr, state: &BTreeMap<String, StateValue>) -> bool {
    match cond {
        ConditionExpr::All(c) => c.all.iter().all(|item| evaluate_condition(item, state)),
        ConditionExpr::Any(c) => c.any.iter().any(|item| evaluate_condition(item, state)),
        ConditionExpr::Comparison(cmp) => {
            let Some(current) = state.get(&cmp.var) else {
                return matches!(cmp.op, ComparisonOp::Neq);
            };
            match cmp.op {
                ComparisonOp::Eq => values_equal(current, &cmp.value),
                ComparisonOp::Neq => !values_equal(current, &cmp.value),
                ComparisonOp::Gt => match (as_f64(current), as_f64(&cmp.value)) {
                    (Some(a), Some(b)) => a > b + NUMERIC_EPSILON,
                    _ => false,
                },
                ComparisonOp::Gte => match (as_f64(current), as_f64(&cmp.value)) {
                    (Some(a), Some(b)) => a >= b - NUMERIC_EPSILON,
                    _ => false,
                },
                ComparisonOp::Lt => match (as_f64(current), as_f64(&cmp.value)) {
                    (Some(a), Some(b)) => a < b - NUMERIC_EPSILON,
                    _ => false,
                },
                ComparisonOp::Lte => match (as_f64(current), as_f64(&cmp.value)) {
                    (Some(a), Some(b)) => a <= b + NUMERIC_EPSILON,
                    _ => false,
                },
            }
        }
    }
}

pub fn apply_actions(actions: &[StateAction], state: &mut BTreeMap<String, StateValue>) {
    for action in actions {
        match action.action_type {
            ActionType::Set => {
                if let Some(val) = &action.value {
                    state.insert(action.var.clone(), val.clone());
                }
            }
            ActionType::Toggle => {
                let next = match state.get(&action.var) {
                    Some(StateValue::Bool(b)) => !b,
                    _ => true,
                };
                state.insert(action.var.clone(), StateValue::Bool(next));
            }
            ActionType::Add => {
                let delta = action.value.as_ref().and_then(as_f64).unwrap_or(1.0);
                let base = state.get(&action.var).and_then(as_f64).unwrap_or(0.0);
                state.insert(action.var.clone(), StateValue::Number(base + delta));
            }
        }
    }
}
