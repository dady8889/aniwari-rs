use log::{debug, trace};
use serde::{Deserialize, Serialize};
use tauri::webview::PageLoadEvent;
use tauri::{Manager, Runtime, Url, WebviewUrl, WebviewWindowBuilder};
use tauri_plugin_http::reqwest;

use crate::error::AniwariError;

const MAL_URL: &str = "https://myanimelist.net/";
const MAL_LOGIN_URL: &str = "https://myanimelist.net/login.php";
const MAL_ADD_ANIME_URL: &str = "https://myanimelist.net/ownlist/anime/add.json";
const MAL_EDIT_ANIME_URL: &str = "https://myanimelist.net/ownlist/anime/edit.json";
const LOGIN_WINDOW_LABEL: &str = "mal-login";
const USER_AGENT: &str = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/109.0.0.0 Safari/537.36";

fn get_anime_list_url(username: &str) -> String {
    format!("https://myanimelist.net/animelist/{}", username)
}

fn get_load_url(username: &str) -> String {
    format!("https://myanimelist.net/animelist/{}/load.json", username)
}

fn get_delete_anime_url(mal_anime_id: i32) -> String {
    format!("https://myanimelist.net/ownlist/anime/{}/delete", mal_anime_id)
}

#[derive(Serialize)]
pub struct MalCredentials {
    pub mal_session_id: String,
    pub csrf_token: String,
    pub username: String,
}

#[derive(Serialize)]
pub struct MalSessionInfo {
    pub csrf_token: String,
    pub username: String,
}

#[derive(Serialize, Deserialize)]
pub struct MalAnime {
    pub status: i32,
    pub num_watched_episodes: i32,
    pub anime_id: i32,
}

#[derive(Serialize, Deserialize, Default, Clone, Copy)]
pub struct MalDate {
    pub year: i32,
    pub month: i32,
    pub day: i32,
}

#[derive(Serialize)]
struct MalAddAnimeData {
    anime_id: i32,
    status: i32,
    score: i32,
    num_watched_episodes: i32,
    storage_value: i32,
    storage_type: i32,
    start_date: MalDate,
    finish_date: MalDate,
    num_watched_times: i32,
    rewatch_value: i32,
    csrf_token: String,
}

#[derive(Serialize)]
struct MalEditAnimeData {
    num_watched_episodes: i32,
    anime_id: i32,
    status: i32,
    csrf_token: String,
}

fn mal_webview_data_dir<R: Runtime>(app: &tauri::AppHandle<R>) -> Result<std::path::PathBuf, AniwariError> {
    let dir = app
        .path()
        .app_data_dir()
        .map_err(|err| AniwariError::new("Cannot resolve app data directory.").with_cause(&err))?
        .join("mal-webview");
    Ok(dir)
}

/// Replicates the browser-like headers MAL's private API expects.
fn with_mal_headers(
    builder: reqwest::RequestBuilder,
    session_id: &str,
    referer: &str,
) -> reqwest::RequestBuilder {
    builder
        .header("accept", "*/*")
        .header("cache-control", "no-cache")
        .header("origin", "https://myanimelist.net")
        .header("pragma", "no-cache")
        .header("referer", referer)
        .header("user-agent", USER_AGENT)
        .header("x-requested-with", "XMLHttpRequest")
        .header(
            "cookie",
            format!("MALSESSIONID={}; is_logged_in=1", session_id),
        )
}

/// Fetches the MAL homepage with the session cookie and scrapes the CSRF token
/// (meta tag) and the username (header profile link) out of the HTML.
async fn fetch_session_info(session_id: &str) -> Result<(String, String), AniwariError> {
    let client = reqwest::Client::new();
    let response = with_mal_headers(client.get(MAL_URL), session_id, MAL_URL)
        .send()
        .await
        .map_err(|err| AniwariError::new("Failed to load MyAnimeList page.").with_cause(&err))?;

    let html = response
        .text()
        .await
        .map_err(|err| AniwariError::new("Failed to read MyAnimeList page.").with_cause(&err))?;

    let csrf_regex =
        regex::Regex::new(r#"<meta[^>]*name=["']csrf_token["'][^>]*content=["']([^"']+)["']"#)
            .expect("Invalid csrf regex.");
    let csrf_token = csrf_regex
        .captures(&html)
        .map(|c| c[1].to_string())
        .ok_or_else(|| AniwariError::new("Could not find the CSRF token. The session may be invalid."))?;

    let username_regex =
        regex::Regex::new(r#"class=["']header-profile-link["'][^>]*>\s*([^<\s][^<]*?)\s*<"#)
            .expect("Invalid username regex.");
    let username = username_regex
        .captures(&html)
        .map(|c| c[1].to_string())
        .ok_or_else(|| AniwariError::new("Could not find the MyAnimeList username. The session may be invalid."))?;

    Ok((csrf_token, username))
}

/// Opens a webview window with the MAL login page and waits until the user
/// finishes logging in (MAL redirects to the homepage), then captures the
/// MALSESSIONID cookie and scrapes the CSRF token and username.
#[tauri::command(rename_all = "snake_case")]
pub async fn mal_login<R: Runtime>(
    app: tauri::AppHandle<R>,
) -> Result<MalCredentials, AniwariError> {
    if let Some(existing) = app.get_webview_window(LOGIN_WINDOW_LABEL) {
        let _ = existing.set_focus();
        return Err(AniwariError::new(
            "MyAnimeList login window is already open.",
        ));
    }

    enum LoginEvent {
        PageLoaded,
        WindowClosed,
    }

    let (tx, mut rx) = tokio::sync::mpsc::unbounded_channel::<LoginEvent>();

    let login_url = MAL_LOGIN_URL
        .parse::<Url>()
        .expect("Invalid MAL login URL.");
    let cookie_url = MAL_URL.parse::<Url>().expect("Invalid MAL URL.");

    // the page-load callback runs on the UI thread, so it must only signal;
    // reading cookies here would block the event loop the cookie query
    // itself depends on, deadlocking the window
    let page_tx = tx.clone();
    let window = WebviewWindowBuilder::new(
        &app,
        LOGIN_WINDOW_LABEL,
        WebviewUrl::External(login_url),
    )
    .title("Login to MyAnimeList")
    .inner_size(1024.0, 768.0)
    // keep MAL cookies out of the main app's webview profile
    .data_directory(mal_webview_data_dir(&app)?)
    .on_page_load(move |_webview, payload| {
        if !matches!(payload.event(), PageLoadEvent::Finished) {
            return;
        }

        // after a successful login MAL redirects to the homepage
        let url = payload.url();
        if url.host_str() == Some("myanimelist.net") && url.path() == "/" {
            let _ = page_tx.send(LoginEvent::PageLoaded);
        }
    })
    .build()
    .map_err(|err| AniwariError::new("Failed to open the login window.").with_cause(&err))?;

    let close_tx = tx;
    window.on_window_event(move |event| {
        if let tauri::WindowEvent::Destroyed = event {
            let _ = close_tx.send(LoginEvent::WindowClosed);
        }
    });

    let session_id = loop {
        match rx.recv().await {
            Some(LoginEvent::PageLoaded) => {
                let Ok(cookies) = window.cookies_for_url(cookie_url.clone()) else {
                    continue;
                };

                // MALSESSIONID exists for guest sessions too, so require
                // is_logged_in before accepting the session
                let logged_in = cookies
                    .iter()
                    .any(|c| c.name() == "is_logged_in" && c.value() == "1");
                let session_id = cookies
                    .iter()
                    .find(|c| c.name() == "MALSESSIONID")
                    .map(|c| c.value().to_string());

                match session_id {
                    Some(session_id) if logged_in => break session_id,
                    // the user is on the homepage but not logged in yet
                    _ => continue,
                }
            }
            Some(LoginEvent::WindowClosed) | None => {
                return Err(AniwariError::operation_cancelled());
            }
        }
    };

    let _ = window.close();

    trace!("mal_login: captured session cookie, fetching session info");

    let (csrf_token, username) = fetch_session_info(&session_id).await?;

    debug!("mal_login: logged in as {}", username);

    Ok(MalCredentials {
        mal_session_id: session_id,
        csrf_token,
        username,
    })
}

/// Re-scrapes the CSRF token and username using the stored session cookie.
/// Used to refresh a stale CSRF token without going through the login window.
#[tauri::command(rename_all = "snake_case")]
pub async fn mal_refresh_session(session_id: String) -> Result<MalSessionInfo, AniwariError> {
    let (csrf_token, username) = fetch_session_info(&session_id).await?;

    debug!("mal_refresh_session: refreshed session for {}", username);

    Ok(MalSessionInfo {
        csrf_token,
        username,
    })
}

/// Clears the cookies of the dedicated MAL webview profile so the next login
/// starts from a blank slate (allows switching accounts).
#[tauri::command(rename_all = "snake_case")]
pub async fn mal_logout<R: Runtime>(app: tauri::AppHandle<R>) -> Result<(), AniwariError> {
    let window = match app.get_webview_window(LOGIN_WINDOW_LABEL) {
        Some(window) => window,
        None => WebviewWindowBuilder::new(
            &app,
            LOGIN_WINDOW_LABEL,
            WebviewUrl::External("about:blank".parse().expect("Invalid blank URL.")),
        )
        .visible(false)
        .data_directory(mal_webview_data_dir(&app)?)
        .build()
        .map_err(|err| {
            AniwariError::new("Failed to open the browser window.").with_cause(&err)
        })?,
    };

    window
        .clear_all_browsing_data()
        .map_err(|err| AniwariError::new("Failed to clear browsing data.").with_cause(&err))?;

    // give the webview a moment to flush the deletion before tearing it down
    tokio::time::sleep(std::time::Duration::from_millis(1000)).await;

    let _ = window.destroy();

    Ok(())
}

#[tauri::command(rename_all = "snake_case")]
pub async fn mal_get_anime_list(
    session_id: String,
    username: String,
    status: i32,
    offset: i32,
) -> Result<Vec<MalAnime>, AniwariError> {
    let client = reqwest::Client::new();
    let url = format!(
        "{}?status={}&offset={}",
        get_load_url(&username),
        status,
        offset
    );

    let response = with_mal_headers(client.get(&url), &session_id, &get_load_url(&username))
        .send()
        .await
        .map_err(|err| AniwariError::new("Failed to fetch the anime list.").with_cause(&err))?;

    debug!(
        "mal_get_anime_list: request ended with code {}",
        response.status()
    );

    let text = response
        .text()
        .await
        .map_err(|err| AniwariError::new("Failed to read the anime list.").with_cause(&err))?;

    let anime_list = serde_json::from_str::<Vec<MalAnime>>(&text)
        .map_err(|err| AniwariError::new("Failed to parse the anime list.").with_cause(&err))?;

    Ok(anime_list)
}

#[tauri::command(rename_all = "snake_case")]
pub async fn mal_add_anime(
    session_id: String,
    csrf_token: String,
    username: String,
    anime_id: i32,
    status: i32,
    start_date: MalDate,
) -> Result<(), AniwariError> {
    let body = MalAddAnimeData {
        anime_id,
        status,
        score: 0,
        num_watched_episodes: 0,
        storage_value: 0,
        storage_type: 0,
        start_date,
        finish_date: MalDate::default(),
        num_watched_times: 0,
        rewatch_value: 0,
        csrf_token,
    };

    let json = serde_json::to_string(&body)
        .map_err(|err| AniwariError::new("Failed to serialize the request.").with_cause(&err))?;

    let client = reqwest::Client::new();
    let response = with_mal_headers(
        client.post(MAL_ADD_ANIME_URL),
        &session_id,
        &get_anime_list_url(&username),
    )
    // MAL's private API expects a JSON payload declared as form data
    .header("content-type", "application/x-www-form-urlencoded; charset=UTF-8")
    .body(json)
    .send()
    .await
    .map_err(|err| AniwariError::new("Failed to add the anime.").with_cause(&err))?;

    debug!(
        "mal_add_anime: request ended with code {}",
        response.status()
    );

    if !response.status().is_success() {
        return Err(AniwariError::new("MyAnimeList rejected the add request."));
    }

    Ok(())
}

#[tauri::command(rename_all = "snake_case")]
pub async fn mal_edit_anime(
    session_id: String,
    csrf_token: String,
    username: String,
    anime_id: i32,
    num_watched_episodes: i32,
    status: i32,
) -> Result<bool, AniwariError> {
    let body = MalEditAnimeData {
        num_watched_episodes,
        anime_id,
        status,
        csrf_token,
    };

    let json = serde_json::to_string(&body)
        .map_err(|err| AniwariError::new("Failed to serialize the request.").with_cause(&err))?;

    let client = reqwest::Client::new();
    let response = with_mal_headers(
        client.post(MAL_EDIT_ANIME_URL),
        &session_id,
        &get_anime_list_url(&username),
    )
    .header("content-type", "application/x-www-form-urlencoded; charset=UTF-8")
    .body(json)
    .send()
    .await
    .map_err(|err| AniwariError::new("Failed to edit the anime.").with_cause(&err))?;

    debug!(
        "mal_edit_anime: request ended with code {}",
        response.status()
    );

    // a failed edit usually means the anime is not on the user's list yet;
    // the caller is expected to add it first and retry
    Ok(response.status().is_success())
}

#[tauri::command(rename_all = "snake_case")]
pub async fn mal_delete_anime(
    session_id: String,
    csrf_token: String,
    username: String,
    anime_id: i32,
) -> Result<(), AniwariError> {
    let json = serde_json::to_string(&serde_json::json!({ "csrf_token": csrf_token }))
        .map_err(|err| AniwariError::new("Failed to serialize the request.").with_cause(&err))?;

    let client = reqwest::Client::new();
    let response = with_mal_headers(
        client.post(get_delete_anime_url(anime_id)),
        &session_id,
        &get_anime_list_url(&username),
    )
    .header("content-type", "application/x-www-form-urlencoded; charset=UTF-8")
    .body(json)
    .send()
    .await
    .map_err(|err| AniwariError::new("Failed to delete the anime.").with_cause(&err))?;

    debug!(
        "mal_delete_anime: request ended with code {}",
        response.status()
    );

    if !response.status().is_success() {
        return Err(AniwariError::new(
            "MyAnimeList rejected the delete request.",
        ));
    }

    Ok(())
}
