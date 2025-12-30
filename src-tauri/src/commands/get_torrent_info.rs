use libtorrent_rasterbar_rs::*;
use tempfile::NamedTempFile;

use crate::error::AniwariError;

#[derive(serde::Serialize)]
pub struct TorrentFileInfo {
    name: String,
    path: String,
    size: u64,
    info_hash: String,
}

#[tauri::command(rename_all = "snake_case")]
pub async fn get_torrent_info(magnet_uri: String) -> Result<Vec<TorrentFileInfo>, AniwariError> {
    let path_buf = NamedTempFile::new()
        .map_err(|err| AniwariError::new("Cannot get random file.").with_cause(&err))?
        .into_temp_path();
    let path = path_buf
        .to_str()
        .ok_or("Invalid temp file path.")?
        .to_owned();
    let session = LTSession::default()
        .map_err(|err| AniwariError::new("Cannot build session.").with_cause(&err))?;
    let atp = session
        .add_magnet(&magnet_uri, &[("save_path", &path)])
        .map_err(|err| AniwariError::new("Cannot add magnet link.").with_cause(&err))?;

    let mut files = Vec::<TorrentFileInfo>::new();

    loop {
        let handles = session.get_torrents();
        if handles.len() == 0 {
            continue;
        }

        if let Some(found_torrent) = handles.iter().find(|x| x.info_hash == atp.info_hash) {
            session.remove_torrent(&found_torrent.info_hash, true);

            for file in &found_torrent.files {
                files.push(TorrentFileInfo {
                    name: file.file_name.clone(),
                    path: file.file_path.clone(),
                    size: file.file_size,
                    info_hash: found_torrent.info_hash.clone(),
                });
            }

            break;
        }
    }

    Ok(files)
}
