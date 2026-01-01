use std::io::ErrorKind;

use log::trace;
use tauri::State;
use tokio::sync::Mutex;

use crate::{error::AniwariError, state::AppState, utils::generate_anime_download_path};

#[tauri::command(rename_all = "snake_case")]
pub async fn remove_torrent_data(
    state: State<'_, Mutex<AppState>>,
    info_hash: String,
    vault_path: String,
    anime_id: i32,
    anime_title: String,
    relative_path: String,
) -> Result<(), AniwariError> {
    let mut state_ref = state.lock().await;

    let session = state_ref
        .session
        .as_mut()
        .ok_or("Session not initialized.")?;

    if !info_hash.is_empty() {
        session.remove_torrent(&info_hash, true);

        // await a bit so if the torrent has been removed by libtorrent, it is flushed
        tokio::time::sleep(std::time::Duration::from_millis(200)).await;
    }

    let anime_path = generate_anime_download_path(&vault_path, anime_id, &anime_title)?;
    let path = std::path::PathBuf::from(anime_path).join(&relative_path);
    let path_str = path.to_string_lossy();

    if !path_str.is_empty() {
        if path.is_dir() {
            match std::fs::remove_dir_all(&path) {
                Err(err) if err.kind() == ErrorKind::NotFound => (), // OK, path is already empty
                Err(err) => {
                    return Err(
                        AniwariError::new("Cannot remove torrent data from disk.").with_cause(&err)
                    );
                }
                _ => (),
            }
        } else {
            match std::fs::remove_file(&path) {
                Err(err) if err.kind() == ErrorKind::NotFound => (), // OK, path is already empty
                Err(err) => {
                    return Err(
                        AniwariError::new("Cannot remove torrent data from disk.").with_cause(&err)
                    );
                }
                _ => (),
            }
        }
    }

    trace!(
        "remove_torrent_data: removed data of torrent={}, path={}",
        &info_hash, &path_str
    );

    Ok(())
}
