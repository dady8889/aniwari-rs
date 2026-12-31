use libtorrent_rasterbar_rs::LTSession;
use tauri::async_runtime;
use tokio::sync::Mutex;

pub struct AppState {
    pub session: Option<LTSession>,
    pub session_query_task: Option<async_runtime::JoinHandle<()>>,
    /// The torrent that is in the session only to find out what files it has.
    pub metadata_torrent: Option<String>,
}

/// Held while the files of a torrent are being looked up, which can take
/// minutes. Whoever adds torrents or replaces the session has to wait for it;
/// everything else can use the session in the meantime. Has to be locked before
/// the state.
#[derive(Default)]
pub struct MetadataLock(pub Mutex<()>);

impl Default for AppState {
    fn default() -> Self {
        AppState {
            session: None,
            session_query_task: None,
            metadata_torrent: None,
        }
    }
}

impl Drop for AppState {
    fn drop(&mut self) {
        if let Some(session) = &mut self.session {
            session.pause();
        }
        if let Some(task) = &self.session_query_task {
            task.abort();
        }
        self.session = None;
        self.session_query_task = None;
    }
}
