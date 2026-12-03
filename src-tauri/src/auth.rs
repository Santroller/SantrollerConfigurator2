// Commercial-tool GitHub login for the desktop app.
//
// The web app redirects to worker.tangentmc.net -> GitHub -> santroller.com/github-oauth-callback,
// then talks to worker.tangentmc.net from the browser. Two things stop that working as-is in
// Tauri:
//   1. External navigations open in the system browser, so the callback lands on santroller.com
//      in the browser rather than inside the app. We listen on an ephemeral 127.0.0.1 port,
//      encode that port in the OAuth state (`desktop:<port>:<nonce>`), and let
//      santroller.com/github-oauth-callback bounce the code back to 127.0.0.1:<port>/callback.
//   2. worker.tangentmc.net's CORS allowlist only covers santroller.com and localhost:5173, not
//      tauri://localhost or http://tauri.localhost, so the token exchange / refresh / access
//      check requests go through Rust instead.

use std::{
    io::{Read, Write},
    net::{TcpListener, TcpStream},
    sync::{
        atomic::{AtomicU64, Ordering},
        Arc,
    },
    time::{Duration, Instant},
};

use serde::Serialize;
use tauri::{AppHandle, Manager, State, Url};
use tauri_plugin_opener::OpenerExt;

const AUTH_BASE_URL: &str = "https://worker.tangentmc.net";
const LOGIN_TIMEOUT: Duration = Duration::from_secs(300);
const POLL_INTERVAL: Duration = Duration::from_millis(50);

const ALLOWED_ENDPOINTS: &[&str] = &[
    "github-auth-exchange-endpoint",
    "github-auth-refresh-token-endpoint",
    "github-auth-check-access-endpoint",
];

#[derive(Default)]
pub struct AuthState {
    next_login: Arc<AtomicU64>,
}

#[derive(Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct GithubLoginCallback {
    pub code: String,
    pub state: String,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AuthHttpResponse {
    pub ok: bool,
    pub status: u16,
    pub body: String,
}

enum CallbackOutcome {
    Complete(Result<GithubLoginCallback, String>),
    Ignore,
}

fn write_http_response(stream: &mut TcpStream, status: &str, content_type: &str, body: &str) {
    let response = format!(
        "HTTP/1.1 {status}\r\nContent-Type: {content_type}\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{body}",
        body.len()
    );
    let _ = stream.write_all(response.as_bytes());
    let _ = stream.flush();
}

fn handle_callback_request(request: &str, expected_state: &str) -> (CallbackOutcome, &'static str, &'static str) {
    let Some(first_line) = request.lines().next() else {
        return (CallbackOutcome::Ignore, "400 Bad Request", "Bad request");
    };
    let mut parts = first_line.split_whitespace();
    let (Some(method), Some(target)) = (parts.next(), parts.next()) else {
        return (CallbackOutcome::Ignore, "400 Bad Request", "Bad request");
    };
    if method != "GET" {
        return (CallbackOutcome::Ignore, "405 Method Not Allowed", "Method not allowed");
    }
    let Ok(url) = Url::parse(&format!("http://127.0.0.1{target}")) else {
        return (CallbackOutcome::Ignore, "400 Bad Request", "Invalid request URL");
    };
    if url.path() != "/callback" {
        return (CallbackOutcome::Ignore, "404 Not Found", "Not found");
    }

    let mut code = None;
    let mut state = None;
    let mut error = None;
    let mut error_description = None;
    for (k, v) in url.query_pairs() {
        match k.as_ref() {
            "code" => code = Some(v.into_owned()),
            "state" => state = Some(v.into_owned()),
            "error" => error = Some(v.into_owned()),
            "error_description" => error_description = Some(v.into_owned()),
            _ => {}
        }
    }

    if state.as_deref() != Some(expected_state) {
        return (CallbackOutcome::Ignore, "400 Bad Request", "State mismatch");
    }

    if let Some(err) = error {
        let message = error_description.unwrap_or(err);
        return (
            CallbackOutcome::Complete(Err(message)),
            "200 OK",
            "<!doctype html><html><body><p>GitHub sign-in was cancelled. You can close this tab and return to Santroller Configurator.</p></body></html>",
        );
    }

    if let Some(code) = code {
        if !code.is_empty() {
            return (
                CallbackOutcome::Complete(Ok(GithubLoginCallback {
                    code,
                    state: expected_state.to_owned(),
                })),
                "200 OK",
                "<!doctype html><html><body><p>Signed in to Santroller Configurator. You can close this tab and return to the app.</p></body></html>",
            );
        }
    }

    (CallbackOutcome::Ignore, "400 Bad Request", "Missing authorization code")
}

fn read_http_head(stream: &mut TcpStream) -> Option<String> {
    let _ = stream.set_read_timeout(Some(Duration::from_secs(5)));
    let mut buf = Vec::with_capacity(1024);
    let mut chunk = [0u8; 1024];
    while buf.len() < 8192 {
        match stream.read(&mut chunk) {
            Ok(0) => break,
            Ok(n) => {
                buf.extend_from_slice(&chunk[..n]);
                if buf.windows(4).any(|w| w == b"\r\n\r\n") {
                    break;
                }
            }
            Err(_) => break,
        }
    }
    String::from_utf8(buf).ok()
}

fn wait_for_callback(
    listener: TcpListener,
    expected_state: String,
    counter: Arc<AtomicU64>,
    login_id: u64,
) -> Result<GithubLoginCallback, String> {
    listener
        .set_nonblocking(true)
        .map_err(|e| format!("Couldn't configure login listener: {e}"))?;
    let started = Instant::now();
    loop {
        if counter.load(Ordering::SeqCst) != login_id {
            return Err("cancelled".to_owned());
        }
        if started.elapsed() >= LOGIN_TIMEOUT {
            return Err("Timed out waiting for GitHub sign-in".to_owned());
        }
        match listener.accept() {
            Ok((mut stream, _)) => {
                if let Some(request) = read_http_head(&mut stream) {
                    let (outcome, status, body) = handle_callback_request(&request, &expected_state);
                    let content_type = if body.starts_with("<!doctype html>") {
                        "text/html; charset=utf-8"
                    } else {
                        "text/plain; charset=utf-8"
                    };
                    write_http_response(&mut stream, status, content_type, body);
                    if let CallbackOutcome::Complete(result) = outcome {
                        return result;
                    }
                }
            }
            Err(e) if e.kind() == std::io::ErrorKind::WouldBlock => {
                std::thread::sleep(POLL_INTERVAL);
            }
            Err(e) => return Err(format!("Login listener failed: {e}")),
        }
    }
}

#[tauri::command]
pub async fn github_login(
    app: AppHandle,
    state: State<'_, AuthState>,
    nonce: String,
    code_challenge: String,
) -> Result<GithubLoginCallback, String> {
    if nonce.is_empty()
        || !nonce
            .bytes()
            .all(|b| b.is_ascii_alphanumeric() || b == b'-' || b == b'_')
    {
        return Err("Invalid login nonce".to_owned());
    }
    let listener = TcpListener::bind(("127.0.0.1", 0))
        .map_err(|e| format!("Couldn't start local login listener: {e}"))?;
    let port = listener
        .local_addr()
        .map_err(|e| format!("Couldn't read local login port: {e}"))?
        .port();
    let expected_state = format!("desktop:{port}:{nonce}");

    let mut auth_url =
        Url::parse(&format!("{AUTH_BASE_URL}/github-auth-endpoint")).map_err(|e| e.to_string())?;
    auth_url
        .query_pairs_mut()
        .append_pair("state", &expected_state)
        .append_pair("code_challenge", &code_challenge)
        .append_pair("code_challenge_method", "S256");

    let counter = Arc::clone(&state.next_login);
    let login_id = counter.fetch_add(1, Ordering::SeqCst) + 1;

    app.opener()
        .open_url(auth_url.as_str(), None::<&str>)
        .map_err(|e| format!("Couldn't open browser for GitHub sign-in: {e}"))?;

    let result = tauri::async_runtime::spawn_blocking(move || {
        wait_for_callback(listener, expected_state, counter, login_id)
    })
    .await
    .map_err(|e| e.to_string())?;

    if let Some(window) = app.get_webview_window("main") {
        let _ = window.unminimize();
        let _ = window.set_focus();
    }

    result
}

#[tauri::command]
pub fn github_login_cancel(state: State<'_, AuthState>) {
    state.next_login.fetch_add(1, Ordering::SeqCst);
}

#[tauri::command]
pub async fn github_auth_request(
    endpoint: String,
    params: Vec<(String, String)>,
) -> Result<AuthHttpResponse, String> {
    if !ALLOWED_ENDPOINTS.contains(&endpoint.as_str()) {
        return Err("Unsupported auth endpoint".to_owned());
    }
    let mut url =
        Url::parse(&format!("{AUTH_BASE_URL}/{endpoint}")).map_err(|e| e.to_string())?;
    {
        let mut query = url.query_pairs_mut();
        for (key, value) in params {
            query.append_pair(&key, &value);
        }
    }
    let response = reqwest::Client::new()
        .get(url.as_str())
        .send()
        .await
        .map_err(|e| e.to_string())?;
    let status = response.status();
    let body = response.text().await.map_err(|e| e.to_string())?;
    Ok(AuthHttpResponse {
        ok: status.is_success(),
        status: status.as_u16(),
        body,
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn accepts_matching_callback_code() {
        let (outcome, status, body) = handle_callback_request(
            "GET /callback?code=abc123&state=desktop:54321:nonce_1 HTTP/1.1\r\nHost: 127.0.0.1\r\n\r\n",
            "desktop:54321:nonce_1",
        );
        assert_eq!(status, "200 OK");
        assert!(body.contains("Signed in"));
        match outcome {
            CallbackOutcome::Complete(Ok(cb)) => {
                assert_eq!(
                    cb,
                    GithubLoginCallback {
                        code: "abc123".to_owned(),
                        state: "desktop:54321:nonce_1".to_owned(),
                    }
                );
            }
            _ => panic!("expected complete ok callback"),
        }
    }

    #[test]
    fn ignores_favicon_and_mismatched_state() {
        let (outcome, status, _) = handle_callback_request(
            "GET /favicon.ico HTTP/1.1\r\n\r\n",
            "desktop:54321:nonce_1",
        );
        assert_eq!(status, "404 Not Found");
        assert!(matches!(outcome, CallbackOutcome::Ignore));

        let (outcome, status, _) = handle_callback_request(
            "GET /callback?code=abc123&state=desktop:54321:wrong HTTP/1.1\r\n\r\n",
            "desktop:54321:nonce_1",
        );
        assert_eq!(status, "400 Bad Request");
        assert!(matches!(outcome, CallbackOutcome::Ignore));
    }

    #[test]
    fn reports_oauth_error_from_callback() {
        let (outcome, status, _) = handle_callback_request(
            "GET /callback?error=access_denied&error_description=User+cancelled&state=desktop:54321:nonce_1 HTTP/1.1\r\n\r\n",
            "desktop:54321:nonce_1",
        );
        assert_eq!(status, "200 OK");
        match outcome {
            CallbackOutcome::Complete(Err(msg)) => assert_eq!(msg, "User cancelled"),
            _ => panic!("expected complete error callback"),
        }
    }
}
