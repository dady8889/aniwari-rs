use std::{collections::HashSet, time::Duration};

use libtorrent_rasterbar_rs::{DownloadPriority, LTSession};
use log::trace;
use tauri::State;
use tokio::{sync::Mutex, time::sleep};

use crate::{error::AniwariError, state::AppState, utils::generate_anime_download_path};

const SKIP: u8 = DownloadPriority::dont_download as u8;
const NORMAL: u8 = DownloadPriority::default_priority as u8;

/// Which files of a torrent to download.
#[derive(serde::Deserialize)]
pub struct FileSelection {
    /// Indexes of the files to download.
    wanted: Vec<usize>,
    /// Number of files in the torrent.
    file_count: usize,
    /// Whether to also skip the other files of a torrent that is already being
    /// downloaded. They may belong to other episodes, so only a batch does it.
    skip_others: bool,
}

impl FileSelection {
    fn validate(&self) -> Result<(), AniwariError> {
        if self.wanted.is_empty() {
            return Err(AniwariError::new("No files to download."));
        }
        if self.wanted.iter().any(|&index| index >= self.file_count) {
            return Err(AniwariError::new("Invalid file index."));
        }
        Ok(())
    }

    /// Priorities of all files, given the `current` ones if the torrent is
    /// already in the session. Wanted files keep a priority set by the user.
    fn priorities(&self, current: Option<&[u8]>) -> Vec<u8> {
        (0..self.file_count)
            .map(|index| {
                let previous = current.map(|c| c.get(index).copied().unwrap_or(NORMAL));
                match (self.wanted.contains(&index), previous) {
                    (true, None | Some(SKIP)) => NORMAL,
                    (true, Some(priority)) => priority,
                    (false, Some(priority)) if !self.skip_others => priority,
                    (false, _) => SKIP,
                }
            })
            .collect()
    }
}

/// Adds the torrent to the session with only the selected files wanted, and
/// returns its info hash.
async fn start_download(
    session: &LTSession,
    magnet_uri: &str,
    save_path: &str,
    selection: &FileSelection,
) -> Result<String, AniwariError> {
    selection.validate()?;

    let previous_hashes: HashSet<String> = session
        .get_all_torrent_status()
        .into_iter()
        .map(|t| t.info_hash)
        .collect();

    let info_hash = session
        .add_magnet(magnet_uri, &[("save_path", save_path)])
        .map_err(|err| AniwariError::new("Cannot add magnet link.").with_cause(&err))?
        .info_hash;

    // the torrent is added asynchronously; the handle must not live across an
    // await, so it is looked up again every time
    let mut attempts = 0;
    while !session.get_torrent_handle(&info_hash).is_valid() {
        attempts += 1;
        if attempts > 40 {
            return Err(AniwariError::new("The torrent could not be added."));
        }
        sleep(Duration::from_millis(50)).await;
    }
    let handle = session.get_torrent_handle(&info_hash);

    // libtorrent keeps the priorities until it gets the metadata, so nothing
    // of the skipped files is downloaded in the meantime
    let current = previous_hashes
        .contains(&info_hash)
        .then(|| handle.get_file_priorities());
    handle.set_prioritize_files(&selection.priorities(current.as_deref()));

    Ok(info_hash)
}

#[tauri::command(rename_all = "snake_case")]
pub async fn begin_download(
    state: State<'_, Mutex<AppState>>,
    magnet_uri: String,
    vault_path: String,
    anime_id: i32,
    anime_title: String,
    files: FileSelection,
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

    let info_hash = start_download(session, &magnet_uri, &anime_path, &files).await?;

    trace!(
        "begin_download: started download for torrent={}, path={}, files={:?} of {}",
        info_hash,
        anime_path,
        files.wanted,
        files.file_count
    );

    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn selection(wanted: &[usize], skip_others: bool) -> FileSelection {
        FileSelection {
            wanted: wanted.to_vec(),
            file_count: 4,
            skip_others,
        }
    }

    #[test]
    fn a_new_torrent_only_gets_the_wanted_files() {
        for skip_others in [true, false] {
            assert_eq!(
                selection(&[1, 3], skip_others).priorities(None),
                [0, 4, 0, 4]
            );
        }
    }

    #[test]
    fn an_episode_leaves_the_rest_of_a_running_torrent_alone() {
        assert_eq!(
            selection(&[1], false).priorities(Some(&[4, 0, 0, 7])),
            [4, 4, 0, 7]
        );
    }

    #[test]
    fn a_batch_skips_the_ignored_files_of_a_running_torrent() {
        assert_eq!(
            selection(&[1, 3], true).priorities(Some(&[4, 0, 4, 7])),
            [0, 4, 0, 7]
        );
    }

    #[test]
    fn priorities_that_are_not_known_yet_count_as_normal() {
        assert_eq!(selection(&[1], false).priorities(Some(&[])), [4, 4, 4, 4]);
    }

    #[test]
    fn rejects_an_invalid_selection() {
        assert!(selection(&[], true).validate().is_err());
        assert!(selection(&[4], true).validate().is_err());
        assert!(selection(&[0, 3], true).validate().is_ok());
    }
}
