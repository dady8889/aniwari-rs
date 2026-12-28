use std::path::{Path, PathBuf};

use tauri::Runtime;
use tauri_plugin_opener::OpenerExt;

use crate::{error::AniwariError, utils::generate_anime_download_path};

/// The folder of the anime, or `None` if there is no such folder, which is the
/// case until something is downloaded.
fn find_anime_folder(
    vault_path: &str,
    anime_id: i32,
    anime_title: &str,
) -> Result<Option<PathBuf>, AniwariError> {
    let anime_path = generate_anime_download_path(vault_path, anime_id, anime_title)?;
    // the vault path is typed by the user, but the explorer does not accept
    // every separator that the file system does
    let anime_path: PathBuf = Path::new(&anime_path).components().collect();
    Ok(anime_path.is_dir().then_some(anime_path))
}

#[tauri::command(rename_all = "snake_case")]
pub async fn has_anime_folder(
    vault_path: String,
    anime_id: i32,
    anime_title: String,
) -> Result<bool, AniwariError> {
    Ok(find_anime_folder(&vault_path, anime_id, &anime_title)?.is_some())
}

/// Opens the folder of the anime in the file explorer. Returns false if there
/// is no such folder.
#[tauri::command(rename_all = "snake_case")]
pub async fn open_anime_folder<R: Runtime>(
    app: tauri::AppHandle<R>,
    vault_path: String,
    anime_id: i32,
    anime_title: String,
) -> Result<bool, AniwariError> {
    let Some(anime_path) = find_anime_folder(&vault_path, anime_id, &anime_title)? else {
        return Ok(false);
    };

    app.opener()
        .open_path(anime_path.to_string_lossy(), None::<&str>)
        .map_err(|err| AniwariError::new("Cannot open the anime folder.").with_cause(&err))?;

    Ok(true)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn finds_the_folder_once_it_exists() {
        let vault = std::env::temp_dir().join(format!("aniwari-folder-{}", std::process::id()));
        std::fs::create_dir_all(vault.join("[1] Show")).unwrap();
        let vault_path = vault.to_str().unwrap().replace('\\', "/");

        let existing = find_anime_folder(&vault_path, 1, "Show");
        let missing = find_anime_folder(&vault_path, 2, "Show");
        std::fs::remove_dir_all(&vault).unwrap();

        let existing = existing.unwrap().unwrap();
        assert_eq!(existing, vault.join("[1] Show"));
        #[cfg(windows)]
        assert!(!existing.to_str().unwrap().contains('/'));
        assert!(missing.unwrap().is_none());
    }
}
