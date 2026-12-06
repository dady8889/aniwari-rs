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

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn folder_title_prefixes_the_anime_id() {
        assert_eq!(
            generate_anime_folder_title(52991, "Sousou no Frieren"),
            "[52991] Sousou no Frieren"
        );
    }

    #[test]
    fn folder_title_strips_characters_windows_forbids() {
        let title = generate_anime_folder_title(1, r#"Re:Zero / Kara "Hajimeru"? <Isekai> *|\"#);
        assert!(title.starts_with("[1] "));
        let name = &title["[1] ".len()..];
        for forbidden in [':', '/', '\\', '"', '?', '<', '>', '*', '|'] {
            assert!(
                !name.contains(forbidden),
                "{name:?} still contains {forbidden:?}"
            );
        }
    }

    #[test]
    fn folder_title_keeps_non_ascii_titles() {
        assert_eq!(
            generate_anime_folder_title(7, "葬送のフリーレン"),
            "[7] 葬送のフリーレン"
        );
    }

    #[test]
    fn download_path_is_the_folder_inside_the_vault() {
        let path = generate_anime_download_path("vault", 3, "Title: Sub").unwrap();
        let expected = Path::new("vault").join(generate_anime_folder_title(3, "Title: Sub"));
        assert_eq!(Path::new(&path), expected);
    }
}
