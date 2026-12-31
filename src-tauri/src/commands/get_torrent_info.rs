use std::sync::{mpsc, Arc};

use libtorrent_rasterbar_rs::{TorrentFlags, TorrentInfo};
use log::debug;
use tauri::{Manager, Resource, State, WebviewWindow};
use tokio::sync::Mutex;

use crate::{
    error::AniwariError,
    session_torrent::wait_until_added,
    state::{AppState, MetadataLock},
    utils::generate_anime_download_path,
};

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

/// How waiting for the metadata of a torrent ended.
enum Lookup {
    Found(TorrentInfo),
    Cancelled,
    /// It was a download, which has been removed.
    Gone,
}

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

    debug!("init_get_torrent_info: rid={}", rid);

    Ok(rid)
}

#[tauri::command(rename_all = "snake_case")]
pub async fn execute_get_torrent_info(
    webview: WebviewWindow,
    state: State<'_, Mutex<AppState>>,
    metadata_lock: State<'_, MetadataLock>,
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

    let _metadata = metadata_lock.0.lock().await;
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

    wait_until_added(session, &atp.info_hash).await?;

    let was_already_in_session = pre_existing_hashes.contains(&atp.info_hash);

    debug!(
        "execute_get_torrent_info: rid={}, infohash={}, was_already_in_session={}",
        rid,
        &atp.info_hash,
        was_already_in_session
    );

    if !was_already_in_session {
        state_ref.metadata_torrent = Some(atp.info_hash.clone());
    }
    drop(state_ref);

    let outcome = loop {
        if cancel_rx.lock().await.try_recv().is_ok() {
            break Lookup::Cancelled;
        }

        // only locked for a moment, as the metadata can take minutes to arrive
        {
            let state_ref = state.lock().await;
            let session = state_ref
                .session
                .as_ref()
                .ok_or("Session not initialized.")?;
            let found = session
                .get_torrents()
                .into_iter()
                .find(|torrent| torrent.info_hash == atp.info_hash);
            if let Some(torrent) = found {
                break Lookup::Found(torrent);
            }
            if !session.get_torrent_handle(&atp.info_hash).is_valid() {
                break Lookup::Gone;
            }
        }

        tokio::time::sleep(std::time::Duration::from_secs(1)).await;
    };

    if !was_already_in_session {
        let mut state_ref = state.lock().await;
        if let Some(session) = &state_ref.session {
            session.remove_torrent(&atp.info_hash, false);
        }
        state_ref.metadata_torrent = None;
    }
    let _ = webview.resources_table().close(rid);

    match outcome {
        Lookup::Found(torrent) => Ok(torrent
            .files
            .into_iter()
            .enumerate()
            .map(|(index, file)| TorrentFileInfo {
                index,
                name: file.file_name,
                path: file.file_path,
                size: file.file_size,
                info_hash: torrent.info_hash.clone(),
            })
            .collect()),
        Lookup::Cancelled => {
            debug!(
                "execute_get_torrent_info: cancelled, rid={}, infohash={}",
                rid, &atp.info_hash
            );
            Err(AniwariError::operation_cancelled())
        }
        Lookup::Gone => Err(AniwariError::new("The torrent was removed.")),
    }
}

#[tauri::command(rename_all = "snake_case")]
pub async fn cancel_get_torrent_info(webview: WebviewWindow, rid: u32) -> Result<(), AniwariError> {
    debug!("cancel_get_torrent_info: rid={}", rid);

    let mut resources_table = webview.resources_table();

    let operation = resources_table
        .get::<TorrentInfoOperation>(rid)
        .map_err(|_| AniwariError::new("Resource not found or already consumed"))?;

    _ = operation.sender.send(());
    _ = resources_table.close(rid);

    Ok(())
}
