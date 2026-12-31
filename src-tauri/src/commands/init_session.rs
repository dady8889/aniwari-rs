use std::{
    collections::HashMap,
    ops::{Div, Mul},
    path::Path,
    time::Duration,
};

use libtorrent_rasterbar_rs::{DownloadPriority, LTSession, SaveStateFlags, TorrentFlags};
use log::{debug, info, warn};
use serde::Serialize;
use tauri::{Emitter, EventTarget, Manager, Runtime, async_runtime};
use tokio::{
    sync::Mutex,
    time::{self, sleep},
};

use crate::{
    error::AniwariError,
    state::{AppState, MetadataLock},
};

#[derive(Clone, Serialize)]
#[serde(rename_all = "snake_case")]
struct FileProgress {
    path: String,
    progress: f32,
    /// 0 to 7, where 0 means that the file is skipped.
    priority: u8,
}

#[derive(Clone, Serialize)]
#[serde(rename_all = "snake_case")]
struct TorrentStatus {
    info_hash: String,
    name: String,
    progress: f32,
    state: String,
    paused: bool,
    seed_ratio: f32,
    file_progress: Vec<FileProgress>,
}

#[tauri::command(rename_all = "snake_case")]
pub async fn init_session<R: Runtime>(
    app: tauri::AppHandle<R>,
    vault_path: String,
    upload_rate_limit: u32,
    download_rate_limit: u32,
    max_concurrent_downloads: i32,
) -> Result<(), AniwariError> {
    let metadata_lock = app.state::<MetadataLock>();
    let _metadata = metadata_lock.0.lock().await;

    let state: tauri::State<'_, Mutex<AppState>> = app
        .try_state::<Mutex<AppState>>()
        .ok_or("Failed to get app state.")?;

    let mut state = state.lock().await;

    if state.session.is_some() {
        info!("init_session: cleaning up current session");

        // stop session query thread from running
        if let Some(task) = &state.session_query_task {
            task.abort();
        }

        // clean previous session, then wait until session params are saved on disk
        state.session = None;

        sleep(time::Duration::from_millis(100)).await;
    }

    // libtorrent queues auto managed torrents above active_downloads (3 by
    // default), which is what limits how many episodes download at once;
    // anything below 1 becomes -1, libtorrent's value for "no limit"
    let active_downloads = if max_concurrent_downloads < 1 {
        -1
    } else {
        max_concurrent_downloads
    };

    let vault_path = Path::new(&vault_path);
    let session = LTSession::new(
        false,
        false,
        &[
            (
                "download_rate_limit",
                &download_rate_limit.mul(1000).to_string(),
            ),
            (
                "upload_rate_limit",
                &upload_rate_limit.mul(1000).to_string(),
            ),
            ("active_downloads", &active_downloads.to_string()),
            // the hard cap on active torrents must not undercut the download
            // limit, otherwise torrents stay queued regardless
            ("active_limit", &active_downloads.max(500).to_string()),
        ],
        SaveStateFlags::save_dht_state.bits(),
        vault_path
            .join(".session/session")
            .to_str()
            .ok_or("Invalid session path.")?,
        vault_path
            .join(".session")
            .to_str()
            .ok_or("Invalid resume path.")?,
        vault_path
            .join(".session")
            .to_str()
            .ok_or("Invalid torrent path.")?,
        100,
    )
    .map_err(|err| AniwariError::new("Cannot build session.").with_cause(&err))?;

    session.resume();

    state.session = Some(session);

    let app_handle = app.app_handle().clone();
    state.session_query_task = Some(async_runtime::spawn(async move {
        let app = app_handle;
        let mut interval = time::interval(Duration::from_secs(1));

        info!("init_session: initialized session_query_task");
        // last logged state of each torrent, so that only changes are logged
        let mut logged_states = HashMap::<String, String>::new();

        loop {
            {
                interval.tick().await;
                let state = app.try_state::<Mutex<AppState>>().unwrap();
                let state = state.lock().await;

                if let Some(session) = &state.session {
                    let mut torrent_status = session.get_all_torrent_status();
                    // neither a lookup of files nor a torrent that was just
                    // removed is a download
                    torrent_status.retain(|t| {
                        state.metadata_torrent.as_ref() != Some(&t.info_hash)
                            && session.get_torrent_handle(&t.info_hash).is_valid()
                    });
                    let torrent_status_js = torrent_status
                        .iter()
                        .map(|t| {
                            let file_progress = if t.has_metadata {
                                let handle = session.get_torrent_handle(&t.info_hash);
                                let info = handle.get_torrent_info();
                                let bytes_downloaded = handle.get_file_progress(false);
                                let priorities = handle.get_file_priorities();
                                info.files
                                    .iter()
                                    .zip(bytes_downloaded.iter())
                                    .enumerate()
                                    .map(|(index, (file, &downloaded))| FileProgress {
                                        path: file.file_path.clone(),
                                        progress: if file.file_size > 0 {
                                            (downloaded as f32) / (file.file_size as f32)
                                        } else {
                                            1.0
                                        },
                                        priority: priorities.get(index).copied().unwrap_or(
                                            DownloadPriority::default_priority as u8,
                                        ),
                                    })
                                    .collect()
                            } else {
                                vec![]
                            };

                            TorrentStatus {
                                info_hash: t.info_hash.clone(),
                                name: t.name.clone(),
                                progress: t.progress,
                                state: match t.state {
                                    1 => "checking_files",
                                    2 => "downloading_metadata",
                                    3 => "downloading",
                                    4 => "finished",
                                    5 => "seeding",
                                    7 => "checking_resume_data",
                                    _ => "unknown",
                                }
                                .to_string(),
                                paused: TorrentFlags::from_bits(t.flags)
                                    .map(|flags| flags.contains(TorrentFlags::paused))
                                    .unwrap_or(false),
                                seed_ratio: if t.all_time_download > 0 {
                                    (t.all_time_upload as f32).div(t.all_time_download as f32)
                                } else {
                                    0.0
                                },
                                file_progress,
                            }
                        })
                        .collect::<Vec<_>>();

                    for status in &torrent_status_js {
                        let state = if status.paused {
                            format!("{} (paused)", status.state)
                        } else {
                            status.state.clone()
                        };
                        if logged_states.get(&status.info_hash) != Some(&state) {
                            debug!(
                                "torrent: {}, progress={:.3}, infohash={}, name={}",
                                state, status.progress, status.info_hash, status.name
                            );
                            logged_states.insert(status.info_hash.clone(), state);
                        }
                    }

                    #[cfg(debug_assertions)]
                    for status in &torrent_status {
                        log::trace!(
                            "lt: torrent status: progress={}, msg={}, has_metadata={}, infohash={}, state={}, name={}, total_download={}, total_upload={}, ratio={}",
                            status.progress,
                            status.errc,
                            status.has_metadata,
                            status.info_hash,
                            status.state,
                            status.name,
                            status.all_time_download,
                            status.all_time_upload,
                            (status.all_time_upload as f32).div(status.all_time_download as f32)
                        );
                    }

                    // the next one comes in a second
                    if let Err(err) =
                        app.emit_to(EventTarget::app(), "torrent-status", torrent_status_js)
                    {
                        warn!("init_session: cannot send the torrent status: {err}");
                    }
                }
            }
        }
    }));

    Ok(())
}
