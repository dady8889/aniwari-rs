use std::path::Path;

use tauri::async_runtime::spawn_blocking;

use crate::{error::AniwariError, utils::generate_anime_download_path};

#[derive(serde::Deserialize)]
pub struct EpisodeFile {
    anime_id: i32,
    anime_title: String,
    relative_path: String,
}

/// Tells for each file whether it exists, or `None` if that cannot be found
/// out. Returns `None` for all of them when the vault itself is not there, e.g.
/// on a disconnected drive, since that says nothing about the files.
fn check_files(vault_path: &str, files: &[EpisodeFile]) -> Option<Vec<Option<bool>>> {
    let vault = Path::new(vault_path);
    if !vault.is_dir() {
        return None;
    }

    let result = files
        .iter()
        .map(|file| {
            let anime_path =
                generate_anime_download_path(vault_path, file.anime_id, &file.anime_title).ok()?;
            Path::new(&anime_path)
                .join(&file.relative_path)
                .try_exists()
                .ok()
        })
        .collect();

    // the drive may have been disconnected in the meantime
    vault.is_dir().then_some(result)
}

#[tauri::command(rename_all = "snake_case")]
pub async fn check_episode_files(
    vault_path: String,
    files: Vec<EpisodeFile>,
) -> Result<Option<Vec<Option<bool>>>, AniwariError> {
    // a disconnected network drive can take long to respond
    spawn_blocking(move || check_files(&vault_path, &files))
        .await
        .map_err(|err| AniwariError::new("Failed to check the episode files.").with_cause(&err))
}

#[cfg(test)]
mod tests {
    use super::*;

    fn file(relative_path: &str) -> EpisodeFile {
        EpisodeFile {
            anime_id: 1,
            anime_title: "Show".to_string(),
            relative_path: relative_path.to_string(),
        }
    }

    #[test]
    fn tells_which_files_exist() {
        let vault = std::env::temp_dir().join(format!("aniwari-check-{}", std::process::id()));
        let batch = vault.join("[1] Show").join("Batch");
        std::fs::create_dir_all(&batch).unwrap();
        std::fs::write(batch.join("01.mkv"), "").unwrap();

        let result = check_files(
            vault.to_str().unwrap(),
            &[file("Batch/01.mkv"), file("Batch/02.mkv")],
        );
        std::fs::remove_dir_all(&vault).unwrap();

        assert_eq!(result, Some(vec![Some(true), Some(false)]));
    }

    #[test]
    fn a_vault_that_is_not_there_says_nothing_about_the_files() {
        let vault = std::env::temp_dir().join("aniwari-no-such-vault");
        assert_eq!(check_files(vault.to_str().unwrap(), &[file("01.mkv")]), None);
        assert_eq!(check_files("", &[file("01.mkv")]), None);
    }
}
