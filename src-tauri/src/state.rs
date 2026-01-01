use libtorrent_rasterbar_rs::LTSession;
use tauri::async_runtime;

pub struct AppState {
    pub session: Option<LTSession>,
    pub session_query_task: Option<async_runtime::JoinHandle<()>>,
}

impl Default for AppState {
    fn default() -> Self {
        AppState {
            session: None,
            session_query_task: None,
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
