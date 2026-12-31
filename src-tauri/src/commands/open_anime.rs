use tauri::Runtime;
use tauri_plugin_opener::OpenerExt;

use crate::{error::AniwariError, utils::generate_anime_download_path};

#[tauri::command(rename_all = "snake_case")]
pub async fn open_anime<R: Runtime>(
    app: tauri::AppHandle<R>,
    vault_path: String,
    anime_id: i32,
    anime_title: String,
    relative_path: String,
) -> Result<(), AniwariError> {
    let anime_path = generate_anime_download_path(&vault_path, anime_id, &anime_title)?;
    let path = std::path::PathBuf::from(anime_path).join(&relative_path);
    if !path
        .try_exists()
        .map_err(|err| AniwariError::new("Cannot access the file.").with_cause(&err))?
    {
        return Err(AniwariError::new("The file does not exist."));
    }

    app.opener()
        .open_path(path.to_string_lossy(), None::<&str>)
        .map_err(|err| AniwariError::new("Cannot open the video player.").with_cause(&err))
}
