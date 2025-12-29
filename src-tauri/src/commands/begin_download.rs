use crate::error::AniwariError;

#[tauri::command]
pub async fn begin_download() -> Result<(), AniwariError> {
    Ok(())
}
