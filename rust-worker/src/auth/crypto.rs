//! Kriptografi lintas-runtime (Next.js ↔ Cloudflare Workers Rust):
//! - PBKDF2-SHA256 100.000 iterasi (`pbkdf2$100000$<salt_b64>$<hash_b64>`) — paritas 1:1 dengan `src/lib/password.ts`
//! - JWT HS256 (`ib_session`) — paritas 1:1 dengan `src/lib/session.ts` (`jose`)

use base64::engine::general_purpose::{STANDARD as B64_STD, URL_SAFE_NO_PAD as B64_URL};
use base64::Engine;
use hmac::{Hmac, Mac};
use serde::{Deserialize, Serialize};
use sha2::Sha256;
use subtle::ConstantTimeEq;

use crate::domain::roles::Via;

type HmacSha256 = Hmac<Sha256>;

pub const PBKDF2_ITERATIONS: u32 = 100_000;
pub const SESSION_MAX_AGE_SECS: i64 = 60 * 60 * 24 * 7;

pub fn random_bytes(buf: &mut [u8]) -> Result<(), String> {
    getrandom::getrandom(buf).map_err(|e| format!("random_bytes error: {e}"))
}

pub fn uuid_v4() -> String {
    let mut b = [0u8; 16];
    let _ = random_bytes(&mut b);
    b[6] = (b[6] & 0x0f) | 0x40;
    b[8] = (b[8] & 0x3f) | 0x80;
    format!(
        "{:02x}{:02x}{:02x}{:02x}-{:02x}{:02x}-{:02x}{:02x}-{:02x}{:02x}-{:02x}{:02x}{:02x}{:02x}{:02x}{:02x}",
        b[0], b[1], b[2], b[3], b[4], b[5], b[6], b[7], b[8], b[9], b[10], b[11], b[12], b[13], b[14], b[15]
    )
}

pub fn now_unix_secs() -> i64 {
    #[cfg(target_arch = "wasm32")]
    {
        (js_sys::Date::now() / 1000.0).floor() as i64
    }
    #[cfg(not(target_arch = "wasm32"))]
    {
        std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .map(|d| d.as_secs() as i64)
            .unwrap_or(0)
    }
}

/* ---------------------------------------------------------------- PBKDF2-SHA256 */

#[cfg(target_arch = "wasm32")]
async fn derive_pbkdf2_sha256(password: &str, salt: &[u8], iterations: u32) -> Result<[u8; 32], String> {
    use js_sys::{Array, ArrayBuffer, Object, Promise, Reflect, Uint8Array};
    use wasm_bindgen::{JsCast, JsValue};
    use wasm_bindgen_futures::JsFuture;

    let global = js_sys::global();
    let crypto = Reflect::get(&global, &JsValue::from_str("crypto"))
        .map_err(|e| format!("crypto missing: {e:?}"))?;
    let subtle: web_sys::SubtleCrypto = Reflect::get(&crypto, &JsValue::from_str("subtle"))
        .map_err(|e| format!("subtle missing: {e:?}"))?
        .dyn_into()
        .map_err(|_| "subtle is not SubtleCrypto".to_string())?;

    let pw_arr = Uint8Array::from(password.as_bytes());
    let usages = Array::of1(&JsValue::from_str("deriveBits"));
    let key_promise: Promise = subtle
        .import_key_with_str("raw", &pw_arr, "PBKDF2", false, usages.as_ref())
        .map_err(|e| format!("importKey failed: {e:?}"))?;
    let crypto_key: web_sys::CryptoKey = JsFuture::from(key_promise)
        .await
        .map_err(|e| format!("importKey await failed: {e:?}"))?
        .dyn_into()
        .map_err(|_| "importKey did not return CryptoKey".to_string())?;

    let params = Object::new();
    let salt_arr = Uint8Array::from(salt);
    let _ = Reflect::set(&params, &JsValue::from_str("name"), &JsValue::from_str("PBKDF2"));
    let _ = Reflect::set(&params, &JsValue::from_str("hash"), &JsValue::from_str("SHA-256"));
    let _ = Reflect::set(&params, &JsValue::from_str("salt"), &salt_arr);
    let _ = Reflect::set(&params, &JsValue::from_str("iterations"), &JsValue::from_f64(iterations as f64));

    let bits_promise: Promise = subtle
        .derive_bits_with_object(&params, &crypto_key, 256)
        .map_err(|e| format!("deriveBits failed: {e:?}"))?;
    let bits_val = JsFuture::from(bits_promise)
        .await
        .map_err(|e| format!("deriveBits await failed: {e:?}"))?;
    let buf: ArrayBuffer = bits_val.dyn_into().map_err(|_| "deriveBits not ArrayBuffer".to_string())?;
    let view = Uint8Array::new(&buf);
    if view.length() != 32 {
        return Err(format!("unexpected pbkdf2 length: {}", view.length()));
    }
    let mut out = [0u8; 32];
    view.copy_to(&mut out);
    Ok(out)
}

#[cfg(not(target_arch = "wasm32"))]
async fn derive_pbkdf2_sha256(password: &str, salt: &[u8], iterations: u32) -> Result<[u8; 32], String> {
    let mut out = [0u8; 32];
    pbkdf2::pbkdf2_hmac::<Sha256>(password.as_bytes(), salt, iterations, &mut out);
    Ok(out)
}

pub async fn hash_password(password: &str) -> Result<String, String> {
    let mut salt = [0u8; 16];
    random_bytes(&mut salt)?;
    let bits = derive_pbkdf2_sha256(password, &salt, PBKDF2_ITERATIONS).await?;
    Ok(format!(
        "pbkdf2${}${}${}",
        PBKDF2_ITERATIONS,
        B64_STD.encode(salt),
        B64_STD.encode(bits)
    ))
}

/// PIN sopir dari aplikasi paling lama: `<salt hex>:<scrypt hex>` (N=16384, r=8, p=1, 32 byte; salt dipakai sebagai teks).
/// Paritas dengan `isLegacyHash` di `src/lib/password.ts`.
pub fn is_legacy_hash(stored: &str) -> bool {
    let hex = |s: &str| s.bytes().all(|b| matches!(b, b'0'..=b'9' | b'a'..=b'f'));
    matches!(stored.split_once(':'), Some((s, h)) if s.len() == 32 && h.len() == 64 && hex(s) && hex(h))
}

fn verify_legacy(password: &str, stored: &str) -> bool {
    let Some((salt, hash_hex)) = stored.split_once(':') else { return false };
    let Ok(params) = scrypt::Params::new(14, 8, 1, 32) else { return false };
    let mut out = [0u8; 32];
    if scrypt::scrypt(password.as_bytes(), salt.as_bytes(), &params, &mut out).is_err() {
        return false;
    }
    let actual: String = out.iter().map(|b| format!("{b:02x}")).collect();
    bool::from(actual.as_bytes().ct_eq(hash_hex.as_bytes()))
}

pub async fn verify_password(password: &str, stored: &str) -> bool {
    if is_legacy_hash(stored) {
        return verify_legacy(password, stored);
    }
    let parts: Vec<&str> = stored.split('$').collect();
    if parts.len() != 4 || parts[0] != "pbkdf2" {
        return false;
    }
    let Ok(iter) = parts[1].parse::<u32>() else { return false };
    if iter == 0 || iter > 500_000 {
        return false;
    }
    let Ok(salt) = B64_STD.decode(parts[2]) else { return false };
    let Ok(expected) = B64_STD.decode(parts[3]) else { return false };
    if expected.len() != 32 {
        return false;
    }
    let Ok(bits) = derive_pbkdf2_sha256(password, &salt, iter).await else { return false };
    bool::from(bits.ct_eq(&expected[..]))
}

/* ---------------------------------------------------------------- JWT HS256 */

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct SessionPayload {
    pub sub: String,
    pub via: Via,
    pub iat: Option<i64>,
}

#[derive(Deserialize)]
struct JwtHeader {
    alg: String,
}

#[derive(Serialize, Deserialize)]
struct JwtClaims {
    via: String,
    sub: String,
    iat: i64,
    exp: i64,
}

#[derive(Deserialize)]
struct JwtClaimsVerify {
    #[serde(default)]
    via: Option<String>,
    sub: Option<String>,
    iat: Option<i64>,
    exp: Option<i64>,
}

pub fn sign_session(sub: &str, via: Via, secret: &str, now_secs: i64) -> Result<String, String> {
    if secret.len() < 32 {
        return Err("AUTH_SECRET belum diisi atau kurang dari 32 karakter.".to_string());
    }
    let header_b64 = B64_URL.encode(br#"{"alg":"HS256"}"#);
    let claims = JwtClaims {
        via: via.as_str().to_string(),
        sub: sub.to_string(),
        iat: now_secs,
        exp: now_secs + SESSION_MAX_AGE_SECS,
    };
    let payload_json = serde_json::to_vec(&claims).map_err(|e| e.to_string())?;
    let payload_b64 = B64_URL.encode(payload_json);
    let signing_input = format!("{header_b64}.{payload_b64}");

    let mut mac = HmacSha256::new_from_slice(secret.as_bytes()).map_err(|e| e.to_string())?;
    mac.update(signing_input.as_bytes());
    let sig_b64 = B64_URL.encode(mac.finalize().into_bytes());
    Ok(format!("{signing_input}.{sig_b64}"))
}

pub fn verify_session(token: &str, secret: &str, now_secs: i64) -> Option<SessionPayload> {
    if token.is_empty() || secret.len() < 32 {
        return None;
    }
    let mut parts = token.split('.');
    let h_b64 = parts.next()?;
    let p_b64 = parts.next()?;
    let s_b64 = parts.next()?;
    if parts.next().is_some() {
        return None;
    }

    let sig_got = B64_URL.decode(s_b64).ok()?;
    let signing_input = format!("{h_b64}.{p_b64}");
    let mut mac = HmacSha256::new_from_slice(secret.as_bytes()).ok()?;
    mac.update(signing_input.as_bytes());
    let sig_exp = mac.finalize().into_bytes();
    if sig_got.len() != sig_exp.len() || !bool::from(sig_got.ct_eq(&sig_exp[..])) {
        return None;
    }

    let header_bytes = B64_URL.decode(h_b64).ok()?;
    let header: JwtHeader = serde_json::from_slice(&header_bytes).ok()?;
    if header.alg != "HS256" {
        return None;
    }

    let payload_bytes = B64_URL.decode(p_b64).ok()?;
    let claims: JwtClaimsVerify = serde_json::from_slice(&payload_bytes).ok()?;
    let exp = claims.exp?;
    if now_secs >= exp {
        return None;
    }
    let sub = claims.sub.filter(|s| !s.is_empty())?;
    let via = Via::from_str(claims.via.as_deref().unwrap_or("pw"));
    Some(SessionPayload {
        sub,
        via,
        iat: claims.iat,
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    fn block_on<F: std::future::Future>(f: F) -> F::Output {
        // Poll siap-langsung untuk future sinkron pada target host.
        use std::pin::pin;
        use std::task::{Context, Poll, RawWaker, RawWakerVTable, Waker};
        fn noop(_: *const ()) {}
        fn clone(p: *const ()) -> RawWaker { RawWaker::new(p, &VTABLE) }
        static VTABLE: RawWakerVTable = RawWakerVTable::new(clone, noop, noop, noop);
        let waker = unsafe { Waker::from_raw(RawWaker::new(std::ptr::null(), &VTABLE)) };
        let mut cx = Context::from_waker(&waker);
        let mut f = pin!(f);
        match f.as_mut().poll(&mut cx) {
            Poll::Ready(v) => v,
            Poll::Pending => panic!("host pbkdf2 future must resolve synchronously"),
        }
    }

    #[test]
    fn test_pbkdf2_roundtrip_and_format() {
        let hash = block_on(hash_password("849271")).unwrap();
        assert!(hash.starts_with("pbkdf2$100000$"));
        assert!(block_on(verify_password("849271", &hash)));
        assert!(!block_on(verify_password("849272", &hash)));
        assert!(!block_on(verify_password("849271", "invalid")));
    }

    #[test]
    fn test_pin_lama_app_kirim() {
        // Dibuat dengan Node.js crypto.scryptSync (format aplikasi lama) dan pbkdf2 20.000 iterasi (app kirim).
        let lama = "00112233445566778899aabbccddeeff:c2a0b75df4c6cfcf4f1a2853268494eb6e8a984957f272eed875cd83c4f0c94c";
        assert!(is_legacy_hash(lama));
        assert!(block_on(verify_password("48271", lama)));
        assert!(!block_on(verify_password("48272", lama)));
        let kirim = "pbkdf2$20000$AQIDBAUGBwgJCgsMDQ4PEA==$H2LwHpQhc6bKjj2VuMQXpi0QtA+od4XLre+/owNCsRQ=";
        assert!(!is_legacy_hash(kirim));
        assert!(block_on(verify_password("4827", kirim)));
        assert!(!block_on(verify_password("48270", kirim)));
    }

    #[test]
    fn test_jwt_sign_and_verify() {
        let secret = "0123456789abcdef0123456789abcdef";
        let now = 1_797_000_000;
        let tok = sign_session("42", Via::Pin, secret, now).unwrap();
        let parsed = verify_session(&tok, secret, now + 100).unwrap();
        assert_eq!(parsed.sub, "42");
        assert_eq!(parsed.via, Via::Pin);
        assert_eq!(parsed.iat, Some(now));

        // Expired token rejected
        assert!(verify_session(&tok, secret, now + SESSION_MAX_AGE_SECS + 1).is_none());
        // Wrong secret rejected
        assert!(verify_session(&tok, "ffffffffffffffffffffffffffffffff", now + 10).is_none());
    }

    #[test]
    fn test_cross_compat_node_webcrypto_and_jose() {
        // Dihasilkan langsung oleh Node.js WebCrypto PBKDF2-SHA256 (100.000 iterasi) & `jose` HS256
        let node_hash = "pbkdf2$100000$AQIDBAUGBwgJCgsMDQ4PEA==$Ig32tRZAkWbBx1eWZXtMQj8zdr3iIbQcOBwZDbYOXz8=";
        assert!(block_on(verify_password("849271", node_hash)));
        assert!(!block_on(verify_password("000000", node_hash)));

        let secret = "0123456789abcdef0123456789abcdef";
        let jose_jwt = "eyJhbGciOiJIUzI1NiJ9.eyJ2aWEiOiJwaW4iLCJzdWIiOiI0MiIsImlhdCI6MTc5NzAwMDAwMCwiZXhwIjoxNzk3NjA0ODAwfQ.YsUsb2cdVUN72cRG3uowHOxQItKu2NmK16lgn166mOE";
        let parsed = verify_session(jose_jwt, secret, 1_797_000_100).unwrap();
        assert_eq!(parsed.sub, "42");
        assert_eq!(parsed.via, Via::Pin);
        assert_eq!(parsed.iat, Some(1_797_000_000));

        // Token yang ditandatangani Rust harus identik byte-per-byte dengan `jose`
        let rust_jwt = sign_session("42", Via::Pin, secret, 1_797_000_000).unwrap();
        assert_eq!(rust_jwt, jose_jwt);
    }

    #[test]
    fn test_uuid_v4_format() {
        let u = uuid_v4();
        assert_eq!(u.len(), 36);
        assert_eq!(&u[14..15], "4");
    }
}
