//! Lapisan akses D1 (SQLite) & helper binding `JsValue`.

pub mod delivery;
pub mod driver;
pub mod internal;
pub mod kiriman;
pub mod tracking;

use worker::wasm_bindgen::JsValue;

pub fn jstr(s: &str) -> JsValue {
    JsValue::from_str(s)
}

pub fn jopt_str(s: Option<&str>) -> JsValue {
    match s {
        Some(v) => JsValue::from_str(v),
        None => JsValue::NULL,
    }
}

pub fn ji64(n: i64) -> JsValue {
    JsValue::from_f64(n as f64)
}

pub fn jopt_i64(n: Option<i64>) -> JsValue {
    match n {
        Some(v) => JsValue::from_f64(v as f64),
        None => JsValue::NULL,
    }
}

pub fn jf64(n: f64) -> JsValue {
    JsValue::from_f64(n)
}

pub fn jopt_f64(n: Option<f64>) -> JsValue {
    match n {
        Some(v) => JsValue::from_f64(v),
        None => JsValue::NULL,
    }
}
