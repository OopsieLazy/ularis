// Keep the console window hidden in release builds on Windows; debug builds
// keep it so developers can see log output.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

fn main() {
    tabular_desktop_lib::run();
}
