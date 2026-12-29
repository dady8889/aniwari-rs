use tauri::{Manager, Runtime};

use crate::error::AniwariError;

#[tauri::command(rename_all = "snake_case")]
pub fn get_video_folder<R: Runtime>(
    app: tauri::AppHandle<R>,
    subpath: String,
) -> Result<String, AniwariError> {
    Ok(app
        .path()
        .video_dir()
        // Linux knows the folder only if the desktop has configured one
        .or_else(|_| app.path().home_dir().map(|home| home.join("Videos")))
        .map_err(|err| AniwariError::new("Cannot obtain platform $VIDEO path.").with_cause(&err))?
        .join(subpath)
        .to_str()
        .ok_or("Cannot convert path to string")?
        .to_string())
}
