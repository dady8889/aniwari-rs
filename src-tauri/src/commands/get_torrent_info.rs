use lt_rs::{
    add_torrent_params::AddTorrentParams,
    alerts::{Alert, AlertCategory, TorrentAlert},
    session::LtSession,
    settings_pack::SettingsPack,
};
use tempfile::NamedTempFile;

#[tauri::command]
pub async fn get_torrent_info(magnet_uri: String) -> Result<(), String> {
    let mut settings_pack = SettingsPack::new();
    settings_pack.set_alert_mask(AlertCategory::all());
    let mut session = LtSession::new_with_settings(&settings_pack);
    let mut add_torrent_params = AddTorrentParams::parse_magnet_uri(&magnet_uri);
    let file =
        NamedTempFile::new().map_err(|e| format!("Cannot create temp file: {}", e.to_string()))?;
    let path = file
        .into_temp_path()
        .to_str()
        .ok_or("Invalid temp file path")?
        .to_owned();
    add_torrent_params.set_path(&path);
    session.async_add_torrent(&add_torrent_params);

    'l: loop {
        session.pop_alerts();
        for alert in session.alerts() {
            match alert {
                Alert::TorrentAlert(alert) => match alert {
                    TorrentAlert::MetadataReceived(alert) => {
                        println!("{}", alert.message());
                        break 'l;
                    }
                    TorrentAlert::AddTorrent(alert) => {
                        println!("{}", alert.message());
                    }
                    TorrentAlert::MetadataFailed(alert) => {
                        println!("{}", alert.message());
                    }
                    TorrentAlert::TorrentError(alert) => {
                        println!("{}", alert.message());
                    }
                    TorrentAlert::TorrentFinished(alert) => {
                        println!("{}", alert.message());
                    }
                    // TorrentAlert::TorrentLog(alert) => {
                    //     println!("{}", alert.message());
                    // }
                    _ => (),
                },
                _ => (),
            }
        }
    }
    Ok(())
}
