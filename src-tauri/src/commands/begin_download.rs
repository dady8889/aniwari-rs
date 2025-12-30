use std::{path::Path, sync::Mutex};

use libtorrent_rasterbar_rs::{LTSession, SaveStateFlags};
use log::trace;
use sanitise_file_name::sanitise;
use tauri::State;

use crate::{error::AniwariError, state::AppState};

#[tauri::command(rename_all = "snake_case")]
pub async fn begin_download(
    state: State<'_, Mutex<AppState>>,
    magnet_uri: String,
    vault_path: String,
    anime_id: i32,
    anime_title: String,
) -> Result<(), AniwariError> {
    if anime_id < 0 {
        return Err(AniwariError::new("Invalid anime ID."));
    }

    let folder_title = format!("[{}] {}", anime_id, sanitise(&anime_title));
    let vault_path = Path::new(&vault_path);
    let anime_path = vault_path
        .join(folder_title)
        .to_str()
        .ok_or("Invalid download path.")?
        .to_owned();

    trace!("Download path: {}", anime_path);

    let mut state_ref = state
        .lock()
        .map_err(|err| AniwariError::new("Failed to lock app state.").with_cause(&err))?;

    let session = state_ref
        .session
        .as_mut()
        .ok_or("Session not initialized.")?;

    let atp = session
        .add_magnet(&magnet_uri, &[("save_path", &anime_path)])
        .map_err(|err| AniwariError::new("Cannot add magnet link.").with_cause(&err))?;

    trace!("Started download for torrent: {:?}", atp);
    drop(state_ref);

    loop {
        let mut state_ref = state
            .lock()
            .map_err(|err| AniwariError::new("Failed to lock app state.").with_cause(&err))?;

        let session = state_ref
            .session
            .as_mut()
            .ok_or("Session not initialized.")?;

        let handles = session.get_torrents();
        if handles.len() == 0 {
            continue;
        }

        trace!("{:?}", &session.get_logs());

        if let Some(found_torrent) = handles.iter().find(|x| x.info_hash == atp.info_hash) {
            let handle = session.get_torrent_handle(&found_torrent.info_hash);
            let status = handle.get_torrent_status();
            trace!("{}: {}", &found_torrent.name, &status.progress);
        }
        std::thread::sleep(std::time::Duration::from_secs(1));
    }

    Ok(())
}
