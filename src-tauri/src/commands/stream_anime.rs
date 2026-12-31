use std::sync::Arc;

use log::info;
use tauri::{AppHandle, Runtime, State, async_runtime::spawn_blocking};
use tokio::sync::Mutex;

use crate::{
    error::AniwariError,
    player::play_stream,
    session_torrent::{SessionTorrent, find_file, start},
    state::AppState,
    stream::StreamServer,
};

/// Plays a file that is still being downloaded. A torrent that is not running is
/// started, as there would be nothing to play otherwise.
#[tauri::command(rename_all = "snake_case")]
pub async fn stream_anime<R: Runtime>(
    app: AppHandle<R>,
    state: State<'_, Mutex<AppState>>,
    streams: State<'_, StreamServer>,
    info_hash: String,
    relative_path: String,
    player_path: Option<String>,
) -> Result<(), AniwariError> {
    let file = {
        let state = state.lock().await;
        let session = state.session.as_ref().ok_or("Session not initialized.")?;
        let file = find_file(session, &info_hash, &relative_path)?;
        start(session, &info_hash);
        file
    };

    let path = file.path.clone();
    let torrent = SessionTorrent {
        app: app.clone(),
        info_hash: info_hash.clone(),
    };
    let url = streams
        .open(&info_hash, file, Arc::new(torrent))
        .await
        .map_err(|err| AniwariError::new("Cannot start the stream.").with_cause(&err))?;

    info!(
        "stream_anime: streaming torrent={}, path={}",
        info_hash,
        path.display()
    );

    // starting a program can block, and COM must not be set up on the threads
    // of the runtime
    spawn_blocking(move || play_stream(&app, player_path.as_deref(), &path, &url))
        .await
        .map_err(|err| AniwariError::new("Cannot open the video player.").with_cause(&err))?
}
