use std::sync::{mpsc, Arc};

use libtorrent_rasterbar_rs::TorrentFlags;
use log::trace;
use tauri::{Manager, Resource, State, WebviewWindow};
use tokio::sync::Mutex;

use crate::{error::AniwariError, state::AppState, utils::generate_anime_download_path};

#[derive(serde::Serialize)]
pub struct TorrentFileInfo {
    /// Position of the file in the torrent.
    index: usize,
    name: String,
    path: String,
    size: u64,
    info_hash: String,
}

pub struct TorrentInfoOperation {
    pub magnet_uri: String,
    pub anime_path: String,
    pub sender: mpsc::Sender<()>,
    pub receiver: Arc<Mutex<mpsc::Receiver<()>>>,
}

impl Resource for TorrentInfoOperation {}

#[tauri::command(rename_all = "snake_case")]
pub async fn init_get_torrent_info(
    webview: WebviewWindow,
    magnet_uri: String,
    vault_path: String,
    anime_id: i32,
    anime_title: String,
) -> Result<u32, AniwariError> {
    if anime_id < 0 {
        return Err(AniwariError::new("Invalid anime ID."));
    }

    let (cancel_tx, cancel_rx) = mpsc::channel::<()>();

    let mut resources_table = webview.resources_table();

    let anime_path = generate_anime_download_path(&vault_path, anime_id, &anime_title)?;

    let operation = TorrentInfoOperation {
        magnet_uri,
        anime_path,
        sender: cancel_tx,
        receiver: Arc::new(Mutex::new(cancel_rx)),
    };

    let rid = resources_table.add(operation);

    trace!("init_get_torrent_info: rid={}", rid);

    Ok(rid)
}

#[tauri::command(rename_all = "snake_case")]
pub async fn execute_get_torrent_info(
    webview: WebviewWindow,
    state: State<'_, Mutex<AppState>>,
    rid: u32,
) -> Result<Vec<TorrentFileInfo>, AniwariError> {
    let (magnet_uri, anime_path, cancel_rx) = {
        let resources_table = webview.resources_table();
        let operation = resources_table
            .get::<TorrentInfoOperation>(rid)
            .map_err(|_| AniwariError::new("Resource not found"))?;
        (
            operation.magnet_uri.clone(),
            operation.anime_path.clone(),
            operation.receiver.clone(),
        )
    };

    let mut state_ref = state.lock().await;

    let session = state_ref
        .session
        .as_mut()
        .ok_or("Session not initialized.")?;

    // Snapshot hashes already in session before adding, so we know whether
    // we own this torrent entry or if it was already there (e.g. downloading).
    // get_torrents() only reports torrents that already have their metadata,
    // so the statuses are needed as well - otherwise a download that is still
    // fetching metadata looks like ours and gets removed from the session.
    let pre_existing_hashes: std::collections::HashSet<String> = session
        .get_torrents()
        .into_iter()
        .map(|t| t.info_hash)
        .chain(
            session
                .get_all_torrent_status()
                .into_iter()
                .map(|t| t.info_hash),
        )
        .collect();

    // The add_torrent_params class has a flags field.
    // It can be used to control what state the new torrent will be added in.
    // Common flags to want to control are torrent_flags::paused and torrent_flags::auto_managed.
    // In order to add a magnet link that will just download the metadata, but no payload, set the torrent_flags::upload_mode flag.

    let atp = session
        .add_magnet(
            &magnet_uri,
            &[
                ("save_path", &anime_path),
                ("flags", &TorrentFlags::upload_mode.bits().to_string()),
            ],
        )
        .map_err(|err| AniwariError::new("Cannot add magnet link.").with_cause(&err))?;

    let was_already_in_session = pre_existing_hashes.contains(&atp.info_hash);

    trace!(
        "execute_get_torrent_info: rid={}, infohash={}, was_already_in_session={}",
        rid,
        &atp.info_hash,
        was_already_in_session
    );

    let mut files = Vec::<TorrentFileInfo>::new();

    loop {
        // read channel for cancellation requests
        let rx_lock = cancel_rx.lock().await;
        if rx_lock.try_recv().is_ok() {
            drop(rx_lock);
            trace!(
                "execute_get_torrent_info: cancelling, rid={}, infohash={}",
                rid,
                &atp.info_hash
            );
            if !was_already_in_session {
                session.remove_torrent(&atp.info_hash, false);
            }
            let mut resources_table = webview.resources_table();
            let _ = resources_table.close(rid);
            return Err(AniwariError::operation_cancelled());
        }
        drop(rx_lock);

        // continue with waiting for torrent handle
        let handles = session.get_torrents();
        if handles.len() == 0 {
            trace!(
                "execute_get_torrent_info: no torrents found yet, rid={}",
                rid
            );
            tokio::time::sleep(std::time::Duration::from_secs(1)).await;
            continue;
        }

        if let Some(found_torrent) = handles.iter().find(|x| x.info_hash == atp.info_hash) {
            if !was_already_in_session {
                session.remove_torrent(&found_torrent.info_hash, false);
            }

            for (index, file) in found_torrent.files.iter().enumerate() {
                files.push(TorrentFileInfo {
                    index,
                    name: file.file_name.clone(),
                    path: file.file_path.clone(),
                    size: file.file_size,
                    info_hash: found_torrent.info_hash.clone(),
                });
            }

            break;
        }

        tokio::time::sleep(std::time::Duration::from_secs(1)).await;
    }

    // Clean up the resources
    let mut resources_table = webview.resources_table();
    let _ = resources_table.close(rid);

    Ok(files)
}

#[tauri::command(rename_all = "snake_case")]
pub async fn cancel_get_torrent_info(webview: WebviewWindow, rid: u32) -> Result<(), AniwariError> {
    trace!("cancel_get_torrent_info: rid={}", rid);

    let mut resources_table = webview.resources_table();

    let operation = resources_table
        .get::<TorrentInfoOperation>(rid)
        .map_err(|_| AniwariError::new("Resource not found or already consumed"))?;

    _ = operation.sender.send(());
    _ = resources_table.close(rid);

    Ok(())
}
