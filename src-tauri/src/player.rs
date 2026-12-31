//! Starts a video player with a stream instead of a file.

use std::path::{Path, PathBuf};

use log::info;
use tauri::{AppHandle, Manager, Runtime};
use tauri_plugin_opener::OpenerExt;

use crate::error::AniwariError;

#[cfg(windows)]
mod windows;

/// What to open a stream with.
#[derive(Debug, PartialEq)]
enum Player {
    /// The path of a program.
    Program(String),
    /// An app from the Microsoft Store, by its application user model ID.
    #[cfg(windows)]
    StoreApp(String),
    /// Whatever opens playlists.
    Unknown,
}

/// Plays the stream of the `video` in the player with the given path, or else in
/// the one that opens such files by default. May block.
pub fn play_stream<R: Runtime>(
    app: &AppHandle<R>,
    player_path: Option<&str>,
    video: &Path,
    url: &str,
) -> Result<(), AniwariError> {
    let player = configured_player(player_path).unwrap_or_else(|| default_player(video));
    info!("play_stream: opening in {player:?}");

    let opened = match player {
        Player::Program(path) => app.opener().open_url(url, Some(path)),
        #[cfg(windows)]
        Player::StoreApp(app_id) => {
            return windows::open_in_store_app(&app_id, &create_playlist(app, video, url)?);
        }
        // a web address would open in a browser
        Player::Unknown => {
            let playlist = create_playlist(app, video, url)?;
            app.opener()
                .open_path(playlist.to_string_lossy(), None::<&str>)
        }
    };
    opened.map_err(|err| AniwariError::new("Cannot open the video player.").with_cause(&err))
}

fn configured_player(path: Option<&str>) -> Option<Player> {
    // a path copied in the file explorer of Windows is in quotes
    path.map(|path| path.trim().trim_matches('"'))
        .filter(|path| !path.is_empty())
        .map(|path| Player::Program(path.into()))
}

#[cfg(windows)]
fn default_player(video: &Path) -> Player {
    windows::default_player(video)
}

#[cfg(not(windows))]
fn default_player(_video: &Path) -> Player {
    Player::Unknown
}

fn create_playlist<R: Runtime>(
    app: &AppHandle<R>,
    video: &Path,
    url: &str,
) -> Result<PathBuf, AniwariError> {
    let cannot_create = |err: &dyn std::error::Error| {
        AniwariError::new("Cannot create a playlist.").with_cause(err)
    };
    let folder = app
        .path()
        .app_cache_dir()
        .map_err(|err| cannot_create(&err))?;
    let playlist = folder.join("stream.m3u8");
    std::fs::create_dir_all(&folder)
        .and_then(|_| std::fs::write(&playlist, playlist_content(video, url)))
        .map_err(|err| cannot_create(&err))?;
    Ok(playlist)
}

fn playlist_content(video: &Path, url: &str) -> String {
    let title = video.file_stem().unwrap_or_default().to_string_lossy();
    format!("#EXTM3U\n#EXTINF:-1,{title}\n{url}\n")
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_configured_player_comes_without_quotes() {
        let player = Some(Player::Program("C:/Program Files/mpv.exe".into()));
        assert_eq!(configured_player(Some("C:/Program Files/mpv.exe")), player);
        assert_eq!(
            configured_player(Some(" \"C:/Program Files/mpv.exe\" ")),
            player
        );
        for nothing in [None, Some(""), Some("  "), Some("\"\"")] {
            assert_eq!(configured_player(nothing), None);
        }
    }

    #[test]
    fn a_type_that_nothing_opens_has_no_player() {
        for video in ["01.aniwari-no-such-type", "01"] {
            assert_eq!(default_player(Path::new(video)), Player::Unknown);
        }
    }

    #[test]
    fn the_playlist_holds_the_title_and_the_address() {
        assert_eq!(
            playlist_content(Path::new("Batch/葬送 01.mkv"), "http://x/1"),
            "#EXTM3U\n#EXTINF:-1,葬送 01\nhttp://x/1\n"
        );
    }
}
