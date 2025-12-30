use std::{path::Path, sync::Mutex};

use libtorrent_rasterbar_rs::{LTSession, SaveStateFlags};
use tauri::{Manager, Runtime};

use crate::{error::AniwariError, state::AppState};

#[tauri::command(rename_all = "snake_case")]
pub async fn init_session<R: Runtime>(
    app: tauri::AppHandle<R>,
    vault_path: String,
) -> Result<(), AniwariError> {
    let state = app
        .try_state::<Mutex<AppState>>()
        .ok_or("Failed to get app state.")?;

    let mut state = state
        .lock()
        .map_err(|err| AniwariError::new("Failed to lock app state.").with_cause(&err))?;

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

    Ok(())
}
