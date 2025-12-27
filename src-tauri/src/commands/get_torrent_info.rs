use libtorrent_rasterbar_rs::*;
use tempfile::NamedTempFile;

#[tauri::command]
pub async fn get_torrent_info(magnet_uri: String) -> Result<(), String> {
    let path = NamedTempFile::new()
        .map_err(|_| "Cannot get random file")?
        .into_temp_path()
        .to_str()
        .ok_or("Invalid temp file path")?
        .to_owned();
    let session =
        LTSession::default().map_err(|x| format!("Cannot build session: {}", x.to_string()))?;
    let atp = session
        .add_magnet(&magnet_uri, &[("save_path", &path)])
        .map_err(|x| format!("Cannot add magnet link: {}", x.to_string()))?;

    println!("added async: {:?}", &atp);

    loop {
        let handles = session.get_torrents();
        if handles.len() == 0 {
            continue;
        }

        if let Some(found_torrent) = handles.iter().find(|x| x.info_hash == atp.info_hash) {
            println!("{:?}", &found_torrent);
            session.remove_torrent(&found_torrent.info_hash, true);
            break;
        }
    }

    Ok(())
}
