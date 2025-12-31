use log::trace;
use tauri::State;
use tokio::sync::Mutex;

use crate::{error::AniwariError, state::AppState, utils::generate_anime_download_path};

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

    let anime_path = generate_anime_download_path(&vault_path, anime_id, &anime_title)?;

    let mut state_ref = state.lock().await;

    let session = state_ref
        .session
        .as_mut()
        .ok_or("Session not initialized.")?;

    let atp = session
        .add_magnet(&magnet_uri, &[("save_path", &anime_path)])
        .map_err(|err| AniwariError::new("Cannot add magnet link.").with_cause(&err))?;

    trace!(
        "begin_download: started download for torrent={}, path={}",
        atp.info_hash,
        atp.save_path
    );

    Ok(())
}
