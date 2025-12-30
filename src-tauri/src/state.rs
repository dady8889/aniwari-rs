use libtorrent_rasterbar_rs::LTSession;

pub struct AppState {
    pub session: Option<LTSession>,
}

impl Default for AppState {
    fn default() -> Self {
        AppState { session: None }
    }
}

impl Drop for AppState {
    fn drop(&mut self) {
        if let Some(session) = &mut self.session {
            session.pause();
        }
        self.session = None;
    }
}
