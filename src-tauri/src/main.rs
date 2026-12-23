// Release builds on Windows run as a GUI app, without a console window next to it.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

fn main() {
    // The context embeds the frontend (dist), so it's made here rather than in the library: the
    // library, which is most of the build, can then be compiled before the frontend is built, and
    // only this small crate is compiled again around it
    santroller_configurator_lib::run(tauri::generate_context!());
}
