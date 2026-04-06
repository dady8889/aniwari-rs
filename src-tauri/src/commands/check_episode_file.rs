use crate::{error::AniwariError, utils::generate_anime_download_path};

#[tauri::command(rename_all = "snake_case")]
pub async fn check_episode_file(
    vault_path: String,
    anime_id: i32,
    anime_title: String,
    relative_path: String,
) -> Result<bool, AniwariError> {
    let anime_path = generate_anime_download_path(&vault_path, anime_id, &anime_title)?;
    let path = std::path::PathBuf::from(anime_path).join(&relative_path);
    path.try_exists()
        .map_err(|err| AniwariError::new("Failed to check file existence.").with_cause(&err))
}
