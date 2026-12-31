use log::{debug, info};
use tauri::{AppHandle, Manager, Runtime};
use tokio::sync::Mutex;

use crate::{
    commands::get_torrent_info::TorrentInfoOperation,
    state::{AppState, MetadataLock},
};

/// Saves and closes the torrent session. Has to run before the process ends,
/// otherwise the progress since the last save is lost.
pub async fn close_session<R: Runtime>(app: &AppHandle<R>) {
    info!("close_session: closing");

    // a running operation has to be cancelled, otherwise waiting for it would
    // never end; it still has to remove its torrent from the session
    cancel_torrent_info_operations(app);
    let metadata_lock = app.state::<MetadataLock>();
    let _metadata = metadata_lock.0.lock().await;

    let state = app.state::<Mutex<AppState>>();
    let mut state = state.lock().await;

    // this will effectively drop the torrent session because of the Drop trait
    *state = AppState::default();

    info!("close_session: closed");
}

/// We need to manually cancel all running background threads. Because we have
/// implemented this mechanism using resources, we can get all the handles to
/// them and cancel them. For some reason, the impl for the "close" function
/// doesn't work.
fn cancel_torrent_info_operations<R: Runtime>(app: &AppHandle<R>) {
    for webview in app.webview_windows().values() {
        let resources = webview.resources_table();
        let names = resources
            .names()
            .filter(|(_, name)| name.contains(std::any::type_name::<TorrentInfoOperation>()))
            .collect::<Vec<_>>();
        for (id, name) in names {
            debug!("close_session: clearing id={}, name={}", id, name);
            if let Ok(operation) = resources.get::<TorrentInfoOperation>(id) {
                _ = operation.sender.send(());
            }
        }
    }
}
