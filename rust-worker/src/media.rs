//! Penyimpanan foto bukti pengiriman di R2 (`MEDIA`), paritas dengan `src/lib/media.ts`.

use worker::{Bucket, HttpMetadata, Object};

use crate::auth::crypto::{now_unix_secs, uuid_v4};
use crate::domain::format::{slugify, utc_year_from_unix};

pub const MAX_UPLOAD_BYTES: usize = 5 * 1024 * 1024;
pub const MAX_SIGNATURE_BYTES: usize = 2 * 1024 * 1024;

pub fn valid_signature_path(path: &str) -> bool {
    if !(path.starts_with("ttd/") || path.starts_with("signatures/")) || path.contains("..") {
        return false;
    }
    path.chars()
        .all(|c| c.is_ascii_alphanumeric() || matches!(c, '_' | '-' | '.' | '/'))
}

pub async fn save_signature_png(bucket: &Bucket, bytes: Vec<u8>) -> Result<String, String> {
    if bytes.is_empty() {
        return Err("Gambar tanda tangan kosong.".to_string());
    }
    if bytes.len() > MAX_SIGNATURE_BYTES {
        return Err("Ukuran tanda tangan maksimal 2 MB.".to_string());
    }
    if bytes.len() < 4 || !(bytes[0] == 0x89 && bytes[1] == 0x50 && bytes[2] == 0x4e && bytes[3] == 0x47) {
        return Err("Tanda tangan harus berformat PNG.".to_string());
    }
    let year = utc_year_from_unix(now_unix_secs());
    let uid = uuid_v4();
    let short_uid = &uid[..8];
    let key = format!("ttd/{year}/{short_uid}-tanda-tangan.png");

    let meta = HttpMetadata {
        content_type: Some("image/png".to_string()),
        cache_control: Some("public, max-age=31536000, immutable".to_string()),
        ..Default::default()
    };
    bucket
        .put(&key, bytes)
        .http_metadata(meta)
        .execute()
        .await
        .map_err(|e| format!("Gagal menyimpan tanda tangan: {e}"))?;

    Ok(key)
}

pub fn image_ext_for_mime(mime: &str) -> Option<&'static str> {
    match mime.trim().to_ascii_lowercase().as_str() {
        "image/jpeg" | "image/jpg" => Some("jpg"),
        "image/png" => Some("png"),
        "image/webp" => Some("webp"),
        "image/avif" => Some("avif"),
        "image/gif" => Some("gif"),
        _ => None,
    }
}

pub fn valid_proof_path(path: &str) -> bool {
    if !path.starts_with("pengiriman/") || path.contains("..") {
        return false;
    }
    path.chars()
        .all(|c| c.is_ascii_alphanumeric() || matches!(c, '_' | '-' | '.' | '/'))
}

pub async fn save_delivery_image(
    bucket: &Bucket,
    filename: &str,
    content_type: &str,
    bytes: Vec<u8>,
) -> Result<String, String> {
    if bytes.is_empty() {
        return Err("Pilih atau ambil fotonya dulu.".to_string());
    }
    let Some(ext) = image_ext_for_mime(content_type) else {
        return Err("Format gambar harus JPG, PNG, WebP, AVIF, atau GIF.".to_string());
    };
    if bytes.len() > MAX_UPLOAD_BYTES {
        return Err("Ukuran gambar maksimal 5 MB.".to_string());
    }
    let stem = filename
        .rsplit_once('.')
        .map(|(s, _)| s)
        .unwrap_or(filename);
    let mut base = slugify(stem);
    if base.is_empty() {
        base = "gambar".to_string();
    }
    let year = utc_year_from_unix(now_unix_secs());
    let uid = uuid_v4();
    let short_uid = &uid[..8];
    let key = format!("pengiriman/{year}/{short_uid}-{base}.{ext}");

    let meta = HttpMetadata {
        content_type: Some(content_type.to_string()),
        cache_control: Some("public, max-age=31536000, immutable".to_string()),
        ..Default::default()
    };
    bucket
        .put(&key, bytes)
        .http_metadata(meta)
        .execute()
        .await
        .map_err(|e| format!("Gagal menyimpan foto: {e}"))?;

    Ok(key)
}

pub async fn delete_image(bucket: &Bucket, key: &str) {
    if key.is_empty() || key.starts_with('/') || key.starts_with("http") {
        return;
    }
    let _ = bucket.delete(key).await;
}

pub async fn get_proof_object(bucket: &Bucket, key: &str) -> Result<Option<Object>, String> {
    bucket
        .get(key)
        .execute()
        .await
        .map_err(|e| format!("Gagal membaca media R2: {e}"))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_mime_and_proof_path_validation() {
        assert_eq!(image_ext_for_mime("image/jpeg"), Some("jpg"));
        assert_eq!(image_ext_for_mime("image/png"), Some("png"));
        assert_eq!(image_ext_for_mime("application/pdf"), None);
        assert!(valid_proof_path("pengiriman/2026/a1b2c3d4-foto.jpg"));
        assert!(!valid_proof_path("pengiriman/../secret.txt"));
        assert!(!valid_proof_path("produk/2026/a.jpg"));
        assert!(valid_signature_path("ttd/2026/abcd1234-tanda-tangan.png"));
        assert!(valid_signature_path("signatures/user-1.png"));
        assert!(!valid_signature_path("ttd/../secret.png"));
        assert!(!valid_signature_path("produk/a.png"));
    }
}
