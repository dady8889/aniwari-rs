use std::path::Path;

use sanitise_file_name::sanitise;

use crate::error::AniwariError;

pub fn generate_anime_folder_title(anime_id: i32, anime_title: &str) -> String {
    format!("[{}] {}", anime_id, sanitise(&anime_title))
}

pub fn generate_anime_download_path(
    vault_path: &str,
    anime_id: i32,
    anime_title: &str,
) -> Result<String, AniwariError> {
    let folder_title = generate_anime_folder_title(anime_id, anime_title);
    let vault_path = Path::new(vault_path);
    let anime_path = vault_path
        .join(folder_title)
        .to_str()
        .ok_or("Invalid download path.")?
        .to_owned();
    Ok(anime_path)
}
