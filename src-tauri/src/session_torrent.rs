//! What the streams need from the torrent session.

use std::{ops::Range, path::Path, time::Duration};

use futures_util::future::BoxFuture;
use libtorrent_rasterbar_rs::{LTSession, TorrentFlags};
use tauri::{AppHandle, Manager, Runtime};
use tokio::{sync::Mutex, time::sleep};

use crate::{
    error::AniwariError,
    state::AppState,
    stream::{Pieces, StreamServer, TorrentFile},
};

/// How far apart the missing pieces should arrive, in milliseconds.
const PIECE_INTERVAL: i32 = 500;

/// A torrent of the session, which may be replaced in the meantime.
pub struct SessionTorrent<R: Runtime> {
    pub app: AppHandle<R>,
    pub info_hash: String,
}

impl<R: Runtime> Pieces for SessionTorrent<R> {
    fn missing(
        &self,
        pieces: Range<i32>,
        next: i32,
        prioritize: bool,
    ) -> BoxFuture<'_, Option<Vec<i32>>> {
        Box::pin(async move {
            let state = self.app.state::<Mutex<AppState>>();
            let state = state.lock().await;
            let handle = state.session.as_ref()?.get_torrent_handle(&self.info_hash);
            if !handle.is_valid() {
                return None;
            }

            let missing = handle.get_missing_pieces(pieces.clone());
            if prioritize {
                for &piece in &missing {
                    handle.set_piece_deadline(piece, (piece - pieces.start) * PIECE_INTERVAL);
                }
            }
            let hurried: Vec<i32> = missing
                .iter()
                .copied()
                .filter(|&piece| piece < next)
                .collect();
            handle.hurry_pieces(&hurried);
            Some(missing)
        })
    }

    fn release<'a>(
        &'a self,
        pieces: Range<i32>,
        is_wanted: &'a (dyn Fn(i32) -> bool + Send + Sync),
    ) -> BoxFuture<'a, ()> {
        Box::pin(async move {
            let state = self.app.state::<Mutex<AppState>>();
            let state = state.lock().await;
            if let Some(session) = &state.session {
                let handle = session.get_torrent_handle(&self.info_hash);
                let unwanted: Vec<i32> = pieces.filter(|&piece| !is_wanted(piece)).collect();
                handle.release_pieces(&unwanted);
            }
        })
    }
}

/// Finds a file of a torrent that is being downloaded.
pub fn find_file(
    session: &LTSession,
    info_hash: &str,
    relative_path: &str,
) -> Result<TorrentFile, AniwariError> {
    let handle = session.get_torrent_handle(info_hash);
    if !handle.is_valid() {
        return Err(AniwariError::new("The torrent is not being downloaded."));
    }
    let status = handle.get_torrent_status();
    if !status.has_metadata {
        return Err(AniwariError::new(
            "The download has not started yet, try again in a moment.",
        ));
    }

    let info = handle.get_torrent_info();
    info.files
        .iter()
        .position(|file| file.file_path == relative_path)
        .and_then(|index| {
            Some(TorrentFile {
                path: Path::new(&status.save_path).join(relative_path),
                offset: handle.get_file_offset(index as i32)?,
                size: info.files[index].file_size,
                piece_length: info.piece_length as u64,
            })
        })
        .ok_or("The torrent does not contain the episode.".into())
}

/// Starts a torrent that is paused, or that waits for other downloads to finish.
pub fn start(session: &LTSession, info_hash: &str) {
    let handle = session.get_torrent_handle(info_hash);
    if handle.flags() & TorrentFlags::paused.bits() != 0 {
        handle.start_now();
    }
}

/// Waits for a torrent that was just added, as that happens asynchronously.
pub async fn wait_until_added(session: &LTSession, info_hash: &str) -> Result<(), AniwariError> {
    let mut attempts = 0;
    // the handle must not live across an await, so it is looked up every time
    while !session.get_torrent_handle(info_hash).is_valid() {
        attempts += 1;
        if attempts > 40 {
            return Err(AniwariError::new("The torrent could not be added."));
        }
        sleep(Duration::from_millis(50)).await;
    }
    Ok(())
}

/// Takes a download out of the session, and closes the streams that cannot go on
/// without it.
pub fn remove_download(
    session: &LTSession,
    streams: &StreamServer,
    info_hash: &str,
    delete_files: bool,
) {
    let handle = session.get_torrent_handle(info_hash);
    streams.torrent_removed(info_hash, delete_files, |pieces| {
        handle.get_missing_pieces(pieces)
    });
    session.remove_torrent(info_hash, delete_files);
}
