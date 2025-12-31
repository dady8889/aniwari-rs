use std::path::Path;

use libtorrent_rasterbar_rs::{LTSession, SaveStateFlags};
use log::trace;
use tauri::{Manager, Runtime};
use tokio::sync::Mutex;

use crate::{error::AniwariError, state::AppState};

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
    state.session_query_task = Some(tokio::spawn(async {
        let app = app_handle;

        loop {
            {
                let state = app.try_state::<Mutex<AppState>>().unwrap();
                let mut state = state.lock().await;
                let session = state.session.as_mut();

                if let Some(session) = session {
                    // let logs = session.get_logs();
                    // for log in logs {
                    //     trace!("lt: log: {:?}", log);
                    // }

                    let torrents = session.get_torrents();
                    for torrent in torrents {
                        trace!(
                            "lt: torrent: infohash={}, name={}",
                            torrent.info_hash,
                            torrent.name
                        );
                    }

                    let torrent_status = session.get_all_torrent_status();
                    for status in torrent_status {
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
                }
            }

            tokio::time::sleep(std::time::Duration::from_secs(1)).await;
        }
    }));

    Ok(())
}
