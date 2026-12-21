//! Physical day tag QR helpers (ADR 0015).
//!
//! Each tag's QR/NFC payload is a URL containing the opaque unique tag ID
//! (`{base}/?tag={uuid}`). The app resolves the ID to its assigned day after
//! authentication; tag payloads never contain task content, dates, or tokens.
//! QR SVGs are rendered locally in Rust so the web bundle stays tiny.

use qrcode::render::svg;
use qrcode::QrCode;
use reqwest::Url;
use uuid::Uuid;

use crate::CommandError;

pub fn build_tag_url(base_url: &str, tag_id: &str) -> Result<String, CommandError> {
    let raw = base_url.trim();
    let parsed = Url::parse(raw).map_err(|_| {
        CommandError::validation("Enter a tag URL base starting with http:// or https://.")
    })?;
    if parsed.scheme() != "http" && parsed.scheme() != "https" {
        return Err(CommandError::validation(
            "The tag URL base must start with http:// or https://.",
        ));
    }
    if parsed.host_str().is_none() {
        return Err(CommandError::validation(
            "The tag URL base needs a host name or IP address.",
        ));
    }
    if !parsed.username().is_empty() || parsed.password().is_some() {
        return Err(CommandError::validation(
            "Do not put a user name or password in the tag URL base.",
        ));
    }
    if parsed.query().is_some() || parsed.fragment().is_some() {
        return Err(CommandError::validation(
            "The tag URL base cannot include a query string or # fragment.",
        ));
    }
    let tag_uuid = Uuid::parse_str(tag_id)
        .map_err(|_| CommandError::validation("That day tag id is not valid."))?;
    let base = parsed.as_str().trim_end_matches('/');
    Ok(format!("{base}/?tag={tag_uuid}"))
}

pub fn render_qr_svg(tag_id: &str, base_url: &str) -> Result<String, CommandError> {
    let url = build_tag_url(base_url, tag_id)?;
    let code = QrCode::new(url.as_bytes())
        .map_err(|_| CommandError::validation("Could not generate a QR code for that tag URL."))?;
    Ok(code
        .render::<svg::Color>()
        .min_dimensions(180, 180)
        .quiet_zone(true)
        .build())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn tag_url_normalizes_bases_and_rejects_unsafe_forms() {
        let id = Uuid::now_v7().to_string();
        assert_eq!(
            build_tag_url("  https://apps.example.com/tabular/ ", &id).expect("path base"),
            format!("https://apps.example.com/tabular/?tag={id}")
        );
        assert_eq!(
            build_tag_url("http://100.117.108.127:4173/", &id).expect("tailscale base"),
            format!("http://100.117.108.127:4173/?tag={id}")
        );
        assert!(build_tag_url("ftp://host", &id).is_err());
        assert!(build_tag_url("https://user:pass@host/", &id).is_err());
        assert!(build_tag_url("https://host/?x=1", &id).is_err());
        assert!(build_tag_url("https://host/", "not-a-uuid").is_err());
    }

    #[test]
    fn qr_svg_is_generated_locally() {
        let id = Uuid::now_v7().to_string();
        let svg = render_qr_svg(&id, "https://apps.example.com/tabular/").expect("qr svg");
        assert!(svg.contains("<svg"));
        assert!(svg.contains("viewBox"));
        assert!(
            !svg.contains(&id),
            "QR payload is encoded as paths, not text"
        );
    }
}
