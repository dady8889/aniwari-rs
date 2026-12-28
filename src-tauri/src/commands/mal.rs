use log::debug;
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

fn get_edit_anime_form_url(mal_anime_id: i32) -> String {
    format!("https://myanimelist.net/ownlist/anime/{}/edit", mal_anime_id)
}

fn get_edit_anime_page_url(mal_anime_id: i32) -> String {
    format!("{}?hideLayout", get_edit_anime_form_url(mal_anime_id))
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

/// Scrapes the CSRF token out of the meta tag of any MAL page.
fn scrape_csrf_token(html: &str) -> Option<String> {
    let csrf_regex =
        regex::Regex::new(r#"<meta[^>]*name=["']csrf_token["'][^>]*content=["']([^"']+)["']"#)
            .expect("Invalid csrf regex.");
    csrf_regex.captures(html).map(|c| c[1].to_string())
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

    let csrf_token = scrape_csrf_token(&html)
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

    debug!("mal_login: captured session cookie, fetching session info");

    let (csrf_token, username) = fetch_session_info(&session_id).await?;

    debug!("mal_login: logged in");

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

    debug!("mal_refresh_session: refreshed session");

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

    // the address contains the username, which must not end up in the log
    let response = with_mal_headers(client.get(&url), &session_id, &get_load_url(&username))
        .send()
        .await
        .map_err(|err| AniwariError::new("Failed to fetch the anime list.").with_cause(&err.without_url()))?;

    debug!(
        "mal_get_anime_list: request ended with code {}",
        response.status()
    );

    let text = response
        .text()
        .await
        .map_err(|err| AniwariError::new("Failed to read the anime list.").with_cause(&err.without_url()))?;

    let anime_list = serde_json::from_str::<Vec<MalAnime>>(&text)
        .map_err(|err| AniwariError::new("Failed to parse the anime list.").with_cause(&err))?;

    Ok(anime_list)
}

/// Fields of the edit form that are sent back when saving it, mirroring
/// what MAL-Sync submits; anything left out would be reset by MAL.
const EDIT_FORM_INPUTS: [&str; 7] = [
    "anime_id",
    "aeps",
    "astatus",
    "add_anime[num_watched_episodes]",
    "add_anime[storage_value]",
    "add_anime[num_watched_times]",
    "submitIt",
];
const EDIT_FORM_SELECTS: [&str; 10] = [
    "add_anime[status]",
    "add_anime[score]",
    "add_anime[start_date][month]",
    "add_anime[start_date][day]",
    "add_anime[start_date][year]",
    "add_anime[priority]",
    "add_anime[storage_type]",
    "add_anime[rewatch_value]",
    "add_anime[is_asked_to_discuss]",
    "add_anime[sns_post_type]",
];
const EDIT_FORM_TEXTAREAS: [&str; 2] = ["add_anime[tags]", "add_anime[comments]"];

fn unescape_html(value: &str) -> String {
    value
        .replace("&quot;", "\"")
        .replace("&#039;", "'")
        .replace("&#39;", "'")
        .replace("&lt;", "<")
        .replace("&gt;", ">")
        .replace("&amp;", "&")
}

/// Returns the opening tag of the form element with the given name.
fn find_form_tag<'a>(form: &'a str, tag: &str, name: &str) -> Option<&'a str> {
    let regex = regex::Regex::new(&format!(
        r#"<{}\b[^>]*\bname="{}"[^>]*>"#,
        tag,
        regex::escape(name)
    ))
    .expect("Invalid form tag regex.");
    regex.find(form).map(|m| m.as_str())
}

fn form_input_value(form: &str, name: &str) -> Option<String> {
    let value_regex = regex::Regex::new(r#"\bvalue="([^"]*)""#).expect("Invalid value regex.");
    let tag = find_form_tag(form, "input", name)?;
    // an input without a value attribute submits an empty string
    Some(
        value_regex
            .captures(tag)
            .map(|c| unescape_html(&c[1]))
            .unwrap_or_default(),
    )
}

fn form_checkbox_checked(form: &str, name: &str) -> bool {
    let checked_regex = regex::Regex::new(r#"\bchecked\b"#).expect("Invalid checked regex.");
    find_form_tag(form, "input", name).is_some_and(|tag| checked_regex.is_match(tag))
}

/// Value of the selected option, or an empty string when none is selected.
fn form_select_value(form: &str, name: &str) -> Option<String> {
    let select_regex = regex::Regex::new(&format!(
        r#"(?s)<select\b[^>]*\bname="{}"[^>]*>(.*?)</select>"#,
        regex::escape(name)
    ))
    .expect("Invalid select regex.");
    let selected_regex = regex::Regex::new(r#"\bselected\b"#).expect("Invalid selected regex.");
    let value_regex = regex::Regex::new(r#"\bvalue="([^"]*)""#).expect("Invalid value regex.");

    let options = select_regex.captures(form)?.get(1)?.as_str();
    Some(
        options
            .split("<option")
            // only look at the attributes, not at the option label
            .map(|option| option.split('>').next().unwrap_or(""))
            .find(|attributes| selected_regex.is_match(attributes))
            .and_then(|attributes| value_regex.captures(attributes))
            .map(|c| unescape_html(&c[1]))
            .unwrap_or_default(),
    )
}

fn form_textarea_value(form: &str, name: &str) -> Option<String> {
    let textarea_regex = regex::Regex::new(&format!(
        r#"(?s)<textarea\b[^>]*\bname="{}"[^>]*>(.*?)</textarea>"#,
        regex::escape(name)
    ))
    .expect("Invalid textarea regex.");
    textarea_regex
        .captures(form)
        .map(|c| unescape_html(&c[1]))
}

/// Loads the HTML of the entry's edit form page.
async fn fetch_edit_anime_page(
    session_id: &str,
    username: &str,
    anime_id: i32,
) -> Result<String, AniwariError> {
    let client = reqwest::Client::new();
    let response = with_mal_headers(
        client.get(get_edit_anime_page_url(anime_id)),
        session_id,
        &get_anime_list_url(username),
    )
    .send()
    .await
    .map_err(|err| AniwariError::new("Failed to load the anime entry.").with_cause(&err))?;

    debug!(
        "fetch_edit_anime_page: request ended with code {}",
        response.status()
    );

    // an invalid session gets redirected to the login page
    let redirected_to_login = response.url().path().contains("login.php");
    if redirected_to_login || !response.status().is_success() {
        return Err(AniwariError::new(
            "MyAnimeList rejected the request. The session may be invalid.",
        ));
    }

    let html = response
        .text()
        .await
        .map_err(|err| AniwariError::new("Failed to read the anime entry.").with_cause(&err))?;

    if html.contains("you are not a bot") {
        return Err(AniwariError::new(
            "MyAnimeList restricted the access. Please open myanimelist.net in a browser.",
        ));
    }

    Ok(html)
}

/// Returns the edit form out of the page, or None when the anime is not on
/// the list, since MAL then serves the "Add Anime" form instead.
fn extract_edit_form(html: &str) -> Result<Option<&str>, AniwariError> {
    let form_regex = regex::Regex::new(r#"(?s)<form name="(.*?)</form>"#).expect("Invalid form regex.");
    let form = form_regex
        .captures(html)
        .and_then(|c| c.get(1))
        .map(|m| m.as_str())
        .ok_or_else(|| AniwariError::new("MyAnimeList returned an unexpected edit page."))?;

    if html.contains("Add Anime") {
        return Ok(None);
    }

    Ok(Some(form))
}

/// Reads a single entry of the user's list from its edit form, which is
/// cheaper than paging through the whole list. Returns None when the anime
/// is not on the list.
#[tauri::command(rename_all = "snake_case")]
pub async fn mal_get_anime_entry(
    session_id: String,
    username: String,
    anime_id: i32,
) -> Result<Option<MalAnime>, AniwariError> {
    let html = fetch_edit_anime_page(&session_id, &username, anime_id).await?;
    let Some(form) = extract_edit_form(&html)? else {
        return Ok(None);
    };

    // an entry without a selected status is treated as Plan to Watch
    let status = form_select_value(form, "add_anime[status]")
        .ok_or_else(|| AniwariError::new("Could not find the anime status on MyAnimeList."))?
        .parse::<i32>()
        .unwrap_or(6);

    let num_watched_episodes = form_input_value(form, "add_anime[num_watched_episodes]")
        .ok_or_else(|| AniwariError::new("Could not find the watched episodes on MyAnimeList."))?
        .parse::<i32>()
        // an empty value means no episode was watched yet
        .unwrap_or(0);

    Ok(Some(MalAnime {
        status,
        num_watched_episodes,
        anime_id,
    }))
}

/// Sets the finish date of an entry. edit.json does not take dates, so the
/// whole edit form is scraped and submitted again with the new date, the
/// same way the MAL page itself saves it.
#[tauri::command(rename_all = "snake_case")]
pub async fn mal_set_finish_date(
    session_id: String,
    csrf_token: String,
    username: String,
    anime_id: i32,
    finish_date: MalDate,
) -> Result<(), AniwariError> {
    let html = fetch_edit_anime_page(&session_id, &username, anime_id).await?;
    let form = extract_edit_form(&html)?
        .ok_or_else(|| AniwariError::new("The anime is not on the MyAnimeList list."))?;

    let mut fields: Vec<(String, String)> = Vec::new();
    for name in EDIT_FORM_INPUTS {
        if let Some(value) = form_input_value(form, name) {
            fields.push((name.to_string(), value));
        }
    }
    for name in EDIT_FORM_SELECTS {
        if let Some(mut value) = form_select_value(form, name) {
            // MAL rejects an empty value here (MAL-Sync #15)
            if name == "add_anime[is_asked_to_discuss]" && value.is_empty() {
                value = "0".to_string();
            }
            fields.push((name.to_string(), value));
        }
    }
    for name in EDIT_FORM_TEXTAREAS {
        if let Some(value) = form_textarea_value(form, name) {
            fields.push((name.to_string(), value));
        }
    }
    // an unchecked checkbox is not submitted at all
    if form_checkbox_checked(form, "add_anime[is_rewatching]") {
        fields.push(("add_anime[is_rewatching]".to_string(), "1".to_string()));
    }

    // submitting a partially scraped form would reset the missing fields
    let has_field = |name: &str| fields.iter().any(|(n, _)| n == name);
    if !has_field("anime_id")
        || !has_field("add_anime[status]")
        || !has_field("add_anime[num_watched_episodes]")
    {
        return Err(AniwariError::new(
            "MyAnimeList returned an unexpected edit form.",
        ));
    }

    fields.push((
        "add_anime[finish_date][year]".to_string(),
        finish_date.year.to_string(),
    ));
    fields.push((
        "add_anime[finish_date][month]".to_string(),
        finish_date.month.to_string(),
    ));
    fields.push((
        "add_anime[finish_date][day]".to_string(),
        finish_date.day.to_string(),
    ));
    // prefer the token of the page itself, it belongs to the same session
    fields.push((
        "csrf_token".to_string(),
        scrape_csrf_token(&html).unwrap_or(csrf_token),
    ));

    // Url's query serializer does x-www-form-urlencoded encoding
    let mut encoder = Url::parse("http://localhost/").expect("Invalid encoder URL.");
    encoder.query_pairs_mut().extend_pairs(&fields);
    let body = encoder.query().unwrap_or_default().to_string();

    let client = reqwest::Client::new();
    let response = with_mal_headers(
        client.post(get_edit_anime_form_url(anime_id)),
        &session_id,
        &get_edit_anime_page_url(anime_id),
    )
    .header("content-type", "application/x-www-form-urlencoded; charset=UTF-8")
    .body(body)
    .send()
    .await
    .map_err(|err| AniwariError::new("Failed to set the finish date.").with_cause(&err))?;

    debug!(
        "mal_set_finish_date: request ended with code {}",
        response.status()
    );

    let text = response
        .text()
        .await
        .map_err(|err| AniwariError::new("Failed to read the edit response.").with_cause(&err))?;

    // MAL answers with the form page again, with a success message on top
    if !text.contains("Successfully") {
        return Err(AniwariError::new(
            "MyAnimeList did not accept the finish date.",
        ));
    }

    Ok(())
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
