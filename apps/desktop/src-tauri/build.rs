//! Tauri build script.
//!
//! `tauri_build::build()` reads `tauri.conf.json`, generates the permission
//! schemas, and embeds Windows resources (icon, manifest) into the binary.
fn main() {
    tauri_build::build();
}
