use tauri::{Manager, Runtime};

#[tauri::command]
pub fn get_video_folder<R: Runtime>(
    app: tauri::AppHandle<R>,
    subpath: String,
) -> Result<String, String> {
    Ok(app
        .path()
        .video_dir()
        .map_err(|_| "Cannot obtain platform Video path".to_string())?
        .join(subpath)
        .to_str()
        .ok_or("Cannot convert path to string".to_string())?
        .to_string())
}
