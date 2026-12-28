use std::panic;

use log::{LevelFilter, Metadata, error};
use tauri::{Runtime, plugin::TauriPlugin};
use tauri_plugin_log::{
    Builder, RotationStrategy, Target, TargetKind, TimezoneStrategy, WEBVIEW_TARGET,
};

/// The target of all records of this crate, i.e. its name.
const APP_TARGET: &str = env!("CARGO_CRATE_NAME");

/// An older file is started once the current one is full.
const MAX_FILE_BYTES: u128 = 5_000_000;
const KEPT_OLD_FILES: usize = 2;

/// Name of the log file, without the extension.
const FILE_NAME: &str = "aniwari";

/// Everything the app itself does goes into the file, but only the important
/// messages of the libraries.
fn is_worth_a_file(metadata: &Metadata) -> bool {
    let target = metadata.target();
    let limit = if target.starts_with(APP_TARGET) || target.starts_with(WEBVIEW_TARGET) {
        LevelFilter::Debug
    } else {
        LevelFilter::Info
    };
    metadata.level() <= limit
}

/// Logs into a file in the given place, and to the console in more detail while
/// developing.
pub fn plugin<R: Runtime>(file: TargetKind) -> TauriPlugin<R> {
    Builder::new()
        .targets([
            Target::new(TargetKind::Stdout),
            Target::new(file).filter(is_worth_a_file),
        ])
        .level(if cfg!(debug_assertions) {
            LevelFilter::Trace
        } else {
            LevelFilter::Info
        })
        .level_for(
            APP_TARGET,
            if cfg!(debug_assertions) {
                LevelFilter::Trace
            } else {
                LevelFilter::Debug
            },
        )
        .timezone_strategy(TimezoneStrategy::UseLocal)
        .max_file_size(MAX_FILE_BYTES)
        .rotation_strategy(RotationStrategy::KeepSome(KEPT_OLD_FILES))
        .build()
}

/// The folder of the operating system for the logs of the app.
pub fn log_dir() -> TargetKind {
    TargetKind::LogDir {
        file_name: Some(FILE_NAME.to_string()),
    }
}

/// Logs panics as well; a release build has no console to print them to.
pub fn log_panics() {
    let default_hook = panic::take_hook();
    panic::set_hook(Box::new(move |info| {
        error!("{info}");
        default_hook(info);
    }));
}
