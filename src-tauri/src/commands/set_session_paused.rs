use log::trace;
use tauri::State;
use tokio::sync::Mutex;

use crate::{error::AniwariError, state::AppState};

/// Pauses or resumes the whole torrent session. Offline mode pauses it so
/// nothing is downloaded or seeded while the app is meant to stay local.
#[tauri::command(rename_all = "snake_case")]
pub async fn set_session_paused(
    state: State<'_, Mutex<AppState>>,
    paused: bool,
) -> Result<(), AniwariError> {
    let mut state_ref = state.lock().await;

    let session = state_ref
        .session
        .as_mut()
        .ok_or("Session not initialized.")?;

    if paused {
        session.pause();
    } else {
        session.resume();
    }

    trace!("set_session_paused: paused={}", paused);

    Ok(())
}
