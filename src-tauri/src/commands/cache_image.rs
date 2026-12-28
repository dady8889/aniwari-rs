use std::path::PathBuf;

use log::debug;
use tauri::{Manager, Runtime};
use tauri_plugin_http::reqwest;

use crate::error::AniwariError;

const IMAGE_CACHE_DIR: &str = "images";
const USER_AGENT: &str = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/109.0.0.0 Safari/537.36";

/// Extension of the remote file, defaulting to `img` for URLs without one.
/// Only short alphanumeric extensions are kept so a query string or a path
/// segment cannot end up in the file name.
fn image_extension(url: &str) -> String {
    url.rsplit('/')
        .next()
        .and_then(|name| name.rsplit_once('.'))
        .map(|(_, ext)| ext)
        .filter(|ext| ext.len() <= 4 && ext.chars().all(|c| c.is_ascii_alphanumeric()))
        .unwrap_or("img")
        .to_ascii_lowercase()
}

/// FNV-1a of the URL. A hand written hash keeps the cached file names stable
/// across Rust releases, which the std hasher does not promise.
fn url_hash(url: &str) -> u64 {
    let mut hash: u64 = 0xcbf2_9ce4_8422_2325;
    for byte in url.as_bytes() {
        hash ^= *byte as u64;
        hash = hash.wrapping_mul(0x0000_0100_0000_01b3);
    }
    hash
}

/// Path the given image URL is cached under. The name is derived from the URL
/// itself, so the same image always maps to the same file.
fn cache_path<R: Runtime>(app: &tauri::AppHandle<R>, url: &str) -> Result<PathBuf, AniwariError> {
    let cache_dir = app
        .path()
        .app_cache_dir()
        .map_err(|err| AniwariError::new("Failed to resolve the cache folder.").with_cause(&err))?;

    Ok(cache_dir.join(IMAGE_CACHE_DIR).join(format!(
        "{:016x}.{}",
        url_hash(url),
        image_extension(url)
    )))
}

/// Returns the local path of a cached image, downloading it when missing.
///
/// `allow_download` must be false in offline mode: the command then only
/// reports what is already on disk and returns `None` for everything else.
#[tauri::command(rename_all = "snake_case")]
pub async fn cache_image<R: Runtime>(
    app: tauri::AppHandle<R>,
    url: String,
    allow_download: bool,
) -> Result<Option<String>, AniwariError> {
    if url.is_empty() {
        return Ok(None);
    }

    let path = cache_path(&app, &url)?;
    let path_str = path
        .to_str()
        .ok_or("Invalid image cache path.")?
        .to_owned();

    if path.is_file() {
        return Ok(Some(path_str));
    }

    if !allow_download {
        debug!("cache_image: not cached and offline, url={}", &url);
        return Ok(None);
    }

    let response = reqwest::Client::new()
        .get(&url)
        .header(reqwest::header::USER_AGENT, USER_AGENT)
        .send()
        .await
        .map_err(|err| AniwariError::new("Failed to download the image.").with_cause(&err))?;

    if !response.status().is_success() {
        return Err(AniwariError::new(&format!(
            "Failed to download the image, status {}.",
            response.status()
        )));
    }

    let bytes = response
        .bytes()
        .await
        .map_err(|err| AniwariError::new("Failed to read the image.").with_cause(&err))?;

    let parent = path.parent().ok_or("Invalid image cache path.")?;
    tokio::fs::create_dir_all(parent)
        .await
        .map_err(|err| AniwariError::new("Failed to create the image cache.").with_cause(&err))?;

    // write next to the target first so a torn download cannot be served as a
    // valid cache entry later on
    let temp_path = path.with_extension("part");
    tokio::fs::write(&temp_path, &bytes)
        .await
        .map_err(|err| AniwariError::new("Failed to write the image.").with_cause(&err))?;
    tokio::fs::rename(&temp_path, &path)
        .await
        .map_err(|err| AniwariError::new("Failed to store the image.").with_cause(&err))?;

    debug!("cache_image: cached url={} as path={}", &url, &path_str);

    Ok(Some(path_str))
}
