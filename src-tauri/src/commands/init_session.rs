use std::{path::Path, time::Duration};

use libtorrent_rasterbar_rs::{LTSession, SaveStateFlags};
use log::trace;
use serde::Serialize;
use tauri::{Emitter, EventTarget, Manager, Runtime, async_runtime};
use tokio::{sync::Mutex, time};

use crate::{error::AniwariError, state::AppState};

#[derive(Clone, Serialize)]
#[serde(rename_all = "snake_case")]
struct TorrentStatus {
    info_hash: String,
    name: String,
    progress: f32,
    state: String,
}

#[tauri::command(rename_all = "snake_case")]
pub async fn init_session<R: Runtime>(
    app: tauri::AppHandle<R>,
    vault_path: String,
) -> Result<(), AniwariError> {
    let state = app
        .try_state::<Mutex<AppState>>()
        .ok_or("Failed to get app state.")?;

    let mut state = state.lock().await;

    let vault_path = Path::new(&vault_path);
    let session = LTSession::new(
        false,
        false,
        &[],
        SaveStateFlags::save_dht_state.bits(),
        vault_path
            .join("session")
            .to_str()
            .ok_or("Invalid session path.")?,
        vault_path
            .join("resume")
            .to_str()
            .ok_or("Invalid resume path.")?,
        vault_path
            .join("torrent")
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
        let mut interval = time::interval(Duration::from_secs(3));

        trace!("init_session: initialized session_query_task");

        loop {
            {
                interval.tick().await;
                let state = app.try_state::<Mutex<AppState>>().unwrap();
                let mut state = state.lock().await;
                let session = state.session.as_mut();

                if let Some(session) = session {
                    // let logs = session.get_logs();
                    // for log in logs {
                    //     trace!("lt: log: {:?}", log);
                    // }

                    // let torrents = session.get_torrents();
                    // for torrent in torrents {
                    //     trace!(
                    //         "lt: torrent: infohash={}, name={}",
                    //         torrent.info_hash,
                    //         torrent.name
                    //     );
                    // }

                    let torrent_status = session.get_all_torrent_status();
                    let torrent_status_js = torrent_status
                        .iter()
                        .map(|t| TorrentStatus {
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
                        })
                        .collect::<Vec<_>>();

                    #[cfg(debug_assertions)]
                    for status in &torrent_status {
                        trace!(
                            "lt: torrent status: progress={}, msg={}, has_metadata={}, infohash={}, state={}, name={}",
                            status.progress,
                            status.errc,
                            status.has_metadata,
                            status.info_hash,
                            status.state,
                            status.name
                        );
                    }

                    app.emit_to(EventTarget::app(), "torrent-status", torrent_status_js)
                        .unwrap();

                    // for status in torrent_status.iter().fold(
                    //     Vec::<&libtorrent_rasterbar_rs::TorrentStatus>::new(),
                    //     |mut acc, x| {
                    //         if !acc.iter().any(|f| f.info_hash == x.info_hash) {
                    //             acc.push(x);
                    //         }
                    //         acc
                    //     },
                    // ) {
                    //     // the following trace causes big UI lags, don't run on release builds
                    //     #[cfg(debug_assertions)]
                    //     trace!(
                    //         "lt: torrent status: progress={}, msg={}, has_metadata={}, infohash={}, state={}, name={}",
                    //         status.progress.clone(),
                    //         status.errc.clone(),
                    //         status.has_metadata.clone(),
                    //         status.info_hash.clone(),
                    //         status.state.clone(),
                    //         status.name.clone()
                    //     );

                    //     app.emit(
                    //         "torrent-status",
                    //         TorrentStatus {
                    //             info_hash: status.info_hash.clone(),
                    //             name: status.name.clone(),
                    //             progress: status.progress,
                    //             state: match status.state {
                    //                 1 => "checking_files",
                    //                 2 => "downloading_metadata",
                    //                 3 => "downloading",
                    //                 4 => "finished",
                    //                 5 => "seeding",
                    //                 7 => "checking_resume_data",
                    //                 _ => "unknown",
                    //             }
                    //             .to_string(),
                    //         },
                    //     )
                    //     .unwrap();
                    // }
                }
            }
        }
    }));

    Ok(())
}
