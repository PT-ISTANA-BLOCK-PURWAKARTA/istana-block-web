//! Pengelolaan cookie sesi `ib_session` (paritas dengan `src/lib/session.ts`).

use super::crypto::SESSION_MAX_AGE_SECS;

pub const SESSION_COOKIE: &str = "ib_session";

pub fn read_cookie(cookie_header: Option<&str>, name: &str) -> Option<String> {
    let header = cookie_header?;
    for part in header.split(';') {
        let trimmed = part.trim();
        if let Some((k, v)) = trimmed.split_once('=') {
            if k.trim() == name {
                let val = v.trim();
                if !val.is_empty() {
                    return Some(val.to_string());
                }
            }
        }
    }
    None
}

pub fn set_session_cookie_header(token: &str, secure: bool) -> String {
    let sec = if secure { "; Secure" } else { "" };
    format!(
        "{SESSION_COOKIE}={token}; Path=/; Max-Age={SESSION_MAX_AGE_SECS}; HttpOnly; SameSite=Lax{sec}"
    )
}

pub fn clear_session_cookie_header(secure: bool) -> String {
    let sec = if secure { "; Secure" } else { "" };
    format!("{SESSION_COOKIE}=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax{sec}")
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_cookie_parse_and_build() {
        let raw = "foo=bar; ib_session=abc.def.ghi; theme=light";
        assert_eq!(read_cookie(Some(raw), SESSION_COOKIE).as_deref(), Some("abc.def.ghi"));
        assert_eq!(read_cookie(Some("other=1"), SESSION_COOKIE), None);
        let h = set_session_cookie_header("tok123", true);
        assert!(h.contains("ib_session=tok123"));
        assert!(h.contains("HttpOnly"));
        assert!(h.contains("SameSite=Lax"));
        assert!(h.contains("Secure"));
        let clear = clear_session_cookie_header(false);
        assert!(clear.contains("Max-Age=0"));
        assert!(!clear.contains("Secure"));
    }
}
