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

fn build_tag_url(base_url: &str, tag_id: &str) -> Result<String, CommandError> {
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

fn render_svg_for_url(url: &str, error: &'static str) -> Result<String, CommandError> {
    let code = QrCode::new(url.as_bytes()).map_err(|_| CommandError::validation(error))?;
    Ok(code
        .render::<svg::Color>()
        .min_dimensions(180, 180)
        .quiet_zone(true)
        .build())
}

pub fn render_qr_svg(tag_id: &str, base_url: &str) -> Result<String, CommandError> {
    let url = build_tag_url(base_url, tag_id)?;
    render_svg_for_url(&url, "Could not generate a QR code for that tag URL.")
}

/// Render a QR code for one reachable Phone access URL.
///
/// Only a plain http(s) address is accepted: no user info, query string, or
/// fragment may be embedded. This keeps the login token out of the QR payload
/// (tokens must never appear in URLs) and limits the command to the addresses
/// returned by `phone_host_urls`.
pub fn render_phone_url_qr(url: &str) -> Result<String, CommandError> {
    let raw = url.trim();
    let parsed = Url::parse(raw).map_err(|_| {
        CommandError::validation("The phone address must be a valid http:// or https:// URL.")
    })?;
    if parsed.scheme() != "http" && parsed.scheme() != "https" {
        return Err(CommandError::validation(
            "The phone address must start with http:// or https://.",
        ));
    }
    if parsed.host_str().is_none() {
        return Err(CommandError::validation(
            "The phone address needs a host name or IP address.",
        ));
    }
    if !parsed.username().is_empty() || parsed.password().is_some() {
        return Err(CommandError::validation(
            "Do not put a user name or password in the phone address.",
        ));
    }
    if parsed.query().is_some() || parsed.fragment().is_some() {
        return Err(CommandError::validation(
            "The phone address cannot include a query string or # fragment.",
        ));
    }
    render_svg_for_url(
        parsed.as_str(),
        "Could not generate a QR code for that phone address.",
    )
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn tag_url_normalizes_bases_and_rejects_unsafe_forms() {
        let id = Uuid::now_v7().to_string();
        assert_eq!(
            build_tag_url("  https://apps.example.com/ularis/ ", &id).expect("path base"),
            format!("https://apps.example.com/ularis/?tag={id}")
        );
        assert_eq!(
            build_tag_url("http://100.64.0.10:4173/", &id).expect("tailscale base"),
            format!("http://100.64.0.10:4173/?tag={id}")
        );
        assert!(build_tag_url("ftp://host", &id).is_err());
        assert!(build_tag_url("https://user:pass@host/", &id).is_err());
        assert!(build_tag_url("https://host/?x=1", &id).is_err());
        assert!(build_tag_url("https://host/", "not-a-uuid").is_err());
    }

    #[test]
    fn qr_svg_is_generated_locally() {
        let id = Uuid::now_v7().to_string();
        let svg = render_qr_svg(&id, "https://apps.example.com/ularis/").expect("qr svg");
        assert!(svg.contains("<svg"));
        assert!(svg.contains("viewBox"));
        assert!(
            !svg.contains(&id),
            "QR payload is encoded as paths, not text"
        );
    }

    #[test]
    fn phone_qr_allows_plain_addresses_only() {
        let svg = render_phone_url_qr("http://100.64.0.10:4173/").expect("phone qr svg");
        assert!(svg.contains("<svg"));
        assert!(
            !svg.contains("100.64.0.10"),
            "QR payload is encoded as paths, not text"
        );
        for bad in [
            "not a url",
            "ftp://100.64.0.10:4173/",
            "http://user:pass@100.64.0.10:4173/",
            "http://100.64.0.10:4173/?token=secret",
            "http://100.64.0.10:4173/#token",
        ] {
            assert!(
                render_phone_url_qr(bad).is_err(),
                "expected rejection for {bad}"
            );
        }
    }
}
