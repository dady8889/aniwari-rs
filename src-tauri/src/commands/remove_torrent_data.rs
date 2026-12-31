use std::io::ErrorKind;
use std::path::{Component, Path, PathBuf};

use log::info;
use tauri::State;
use tokio::sync::Mutex;

use crate::{
    error::AniwariError, session_torrent::remove_download, state::AppState, stream::StreamServer,
    utils::generate_anime_download_path,
};

/// Rejects paths that are empty, absolute or that could climb out of the anime
/// folder. Without this check an empty path resolves to the anime folder
/// itself, which would delete every episode of the anime instead of one file.
fn validate_relative_path(relative_path: &str) -> Result<&Path, AniwariError> {
    if relative_path.trim().is_empty() {
        return Err(AniwariError::new("Torrent data path is empty."));
    }

    let path = Path::new(relative_path);
    if !path
        .components()
        .all(|component| matches!(component, Component::Normal(_)))
    {
        return Err(AniwariError::new("Invalid torrent data path."));
    }

    Ok(path)
}

#[tauri::command(rename_all = "snake_case")]
pub async fn remove_torrent_data(
    state: State<'_, Mutex<AppState>>,
    streams: State<'_, StreamServer>,
    info_hash: String,
    vault_path: String,
    anime_id: i32,
    anime_title: String,
    relative_path: String,
) -> Result<(), AniwariError> {
    // validated before anything is touched, so a bad path cannot take the
    // torrent out of the session either
    let relative_path = validate_relative_path(&relative_path)?;
    let anime_path = generate_anime_download_path(&vault_path, anime_id, &anime_title)?;
    let path = PathBuf::from(anime_path).join(relative_path);

    let mut state_ref = state.lock().await;

    let session = state_ref
        .session
        .as_mut()
        .ok_or("Session not initialized.")?;

    if !info_hash.is_empty() {
        // the torrent is only dropped from the session, its data is deleted by
        // path below; letting libtorrent delete the files would also delete
        // the episodes of a batch torrent that were not asked for
        remove_download(session, &streams, &info_hash, false);

        // await a bit so if the torrent has been removed by libtorrent, it is flushed
        tokio::time::sleep(std::time::Duration::from_millis(200)).await;
    }

    streams.file_deleted(&path);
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

    info!(
        "remove_torrent_data: removed data of torrent={}, path={}",
        &info_hash,
        &path.to_string_lossy()
    );

    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn accepts_a_file_name() {
        assert_eq!(
            validate_relative_path("Episode 01.mkv").unwrap(),
            Path::new("Episode 01.mkv")
        );
    }

    #[test]
    fn accepts_a_nested_path() {
        let path = validate_relative_path("Batch/Episode 01.mkv").unwrap();
        assert_eq!(path, Path::new("Batch").join("Episode 01.mkv"));
    }

    #[test]
    fn rejects_empty_and_blank_paths() {
        // an empty path would resolve to the anime folder itself
        assert!(validate_relative_path("").is_err());
        assert!(validate_relative_path("   ").is_err());
    }

    #[test]
    fn rejects_paths_that_climb_out_of_the_anime_folder() {
        assert!(validate_relative_path("..").is_err());
        assert!(validate_relative_path("../other anime").is_err());
        assert!(validate_relative_path("Batch/../../x.mkv").is_err());
    }

    #[test]
    fn rejects_current_dir_components() {
        assert!(validate_relative_path(".").is_err());
        assert!(validate_relative_path("./Episode 01.mkv").is_err());
    }

    #[test]
    fn rejects_absolute_paths() {
        assert!(validate_relative_path("/etc/passwd").is_err());
        #[cfg(windows)]
        {
            assert!(validate_relative_path(r"C:\Videos\x.mkv").is_err());
            assert!(validate_relative_path(r"\x.mkv").is_err());
        }
    }
}
