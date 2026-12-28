use tauri::{Manager, Runtime};
use tauri_plugin_opener::OpenerExt;

use crate::error::AniwariError;

#[tauri::command(rename_all = "snake_case")]
pub async fn open_log_folder<R: Runtime>(app: tauri::AppHandle<R>) -> Result<(), AniwariError> {
    let path = app
        .path()
        .app_log_dir()
        .map_err(|err| AniwariError::new("Cannot find the log folder.").with_cause(&err))?;

    app.opener()
        .open_path(path.to_string_lossy(), None::<&str>)
        .map_err(|err| AniwariError::new("Cannot open the log folder.").with_cause(&err))
}
