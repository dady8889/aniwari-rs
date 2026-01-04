use std::{
    ops::{Div, Mul},
    path::Path,
    time::Duration,
};

use libtorrent_rasterbar_rs::{LTSession, SaveStateFlags, TorrentFlags};
use log::trace;
use serde::Serialize;
use tauri::{Emitter, EventTarget, Manager, Runtime, async_runtime};
use tokio::{
    sync::Mutex,
    time::{self, sleep},
};

use crate::{error::AniwariError, state::AppState};

#[derive(Clone, Serialize)]
#[serde(rename_all = "snake_case")]
struct TorrentStatus {
    info_hash: String,
    name: String,
    progress: f32,
    state: String,
    paused: bool,
    seed_ratio: f32,
}

#[tauri::command(rename_all = "snake_case")]
pub async fn init_session<R: Runtime>(
    app: tauri::AppHandle<R>,
    vault_path: String,
    upload_rate_limit: u32,
    download_rate_limit: u32,
) -> Result<(), AniwariError> {
    let state: tauri::State<'_, Mutex<AppState>> = app
        .try_state::<Mutex<AppState>>()
        .ok_or("Failed to get app state.")?;

    let mut state = state.lock().await;

    if state.session.is_some() {
        trace!("init_session: cleaning up current session");

        // stop session query thread from running
        if let Some(task) = &state.session_query_task {
            task.abort();
        }

        // clean previous session, then wait until session params are saved on disk
        state.session = None;

        sleep(time::Duration::from_millis(100)).await;
    }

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
        ],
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
        let mut interval = time::interval(Duration::from_secs(1));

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
                            paused: TorrentFlags::from_bits(t.flags)
                                .map(|flags| flags.contains(TorrentFlags::paused))
                                .unwrap_or(false),
                            seed_ratio: (t.all_time_upload as f32).div(t.all_time_download as f32),
                        })
                        .collect::<Vec<_>>();

                    #[cfg(debug_assertions)]
                    for status in &torrent_status {
                        trace!(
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

                    app.emit_to(EventTarget::app(), "torrent-status", torrent_status_js)
                        .unwrap();
                }
            }
        }
    }));

    Ok(())
}
