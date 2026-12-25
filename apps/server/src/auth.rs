use super::{ApiError, App, Result, invalid, unavailable};
use axum::{
    Extension, Json,
    body::Body,
    extract::{ConnectInfo, State},
    http::{HeaderMap, Request, StatusCode, header},
    middleware::Next,
    response::{IntoResponse, Response},
};
use serde::Deserialize;
use serde_json::{Value, json};
use sha2::{Digest, Sha256};

use std::net::{IpAddr, SocketAddr};

pub const SESSION_HEADER: &str = "x-careeros-session";
const DENIED: ApiError = ApiError(StatusCode::UNAUTHORIZED, "Please sign in again.");
const BUSY: ApiError = ApiError(
    StatusCode::TOO_MANY_REQUESTS,
    "Too many requests. Please try again later.",
);

#[derive(Clone)]
pub struct User {
    pub id: String,
    email: String,
    session: String,
}

impl User {
    fn profile(&self) -> Json<Value> {
        Json(json!({"id":self.id,"email":self.email,"session":self.session}))
    }
}

fn cookie_name(secure: bool) -> &'static str {
    if secure {
        "__Host-careeros"
    } else {
        "careeros_dev"
    }
}

fn cookie(app: &App, token: &str) -> String {
    let name = cookie_name(app.secure);
    let age = if token.is_empty() { 0 } else { 14 * 24 * 3600 };
    let flags = if app.cross_site {
        "Secure; SameSite=None; Partitioned"
    } else if app.secure {
        "Secure; SameSite=Strict"
    } else {
        "SameSite=Strict"
    };
    format!("{name}={token}; HttpOnly; Path=/; Max-Age={age}; {flags}")
}

fn presented(headers: &HeaderMap, secure: bool) -> Option<Vec<u8>> {
    let name = cookie_name(secure);
    let token = headers
        .get_all(header::COOKIE)
        .iter()
        .filter_map(|v| v.to_str().ok())
        .flat_map(|v| v.split(';'))
        .filter_map(|pair| pair.trim().split_once('='))
        .find_map(|(k, v)| (k == name).then_some(v))?;
    if token.len() != 64 || !token.bytes().all(|b| b.is_ascii_hexdigit()) {
        return None;
    }
    Some(Sha256::digest(token.as_bytes()).to_vec())
}

// A credentialed browser request must come from the one configured web origin.
// Preflights are answered by the outer CORS layer.
pub async fn check_origin(State(app): State<App>, req: Request<Body>, next: Next) -> Response {
    if req.headers().get(header::ORIGIN) != Some(&app.origin) {
        return ApiError(StatusCode::FORBIDDEN, "Untrusted origin.").into_response();
    }
    next.run(req).await
}

pub async fn authenticate(
    State(app): State<App>,
    mut req: Request<Body>,
    next: Next,
) -> Result<Response> {
    let hash = presented(req.headers(), app.secure).ok_or(DENIED)?;
    let (id,email,session):(String,String,String)=sqlx::query_as(
        "SELECT u.id,u.email,s.public_id FROM careeros_sessions s JOIN careeros_users u ON u.id=s.user_id
        WHERE s.token_hash=$1 AND s.expires_at>now()")
        .bind(hash).fetch_optional(&app.pool).await.map_err(unavailable)?.ok_or(DENIED)?;
    // Bind every workspace request to the session that opened this page.
    // A cookie replaced in another tab must not redirect pending edits.
    if req.uri().path() != "/api/auth/session"
        && req
            .headers()
            .get(SESSION_HEADER)
            .and_then(|v| v.to_str().ok())
            != Some(session.as_str())
    {
        return Err(DENIED);
    }
    req.extensions_mut().insert(User { id, email, session });
    Ok(next.run(req).await)
}

pub async fn session(Extension(user): Extension<User>) -> Json<Value> {
    user.profile()
}

pub async fn limit(app: &App, scope: &str, identity: &str, max: i64, window: i64) -> Result<()> {
    let key = format!(
        "careeros:limit:{scope}:{}:{}",
        crate::hex(&Sha256::digest(identity.as_bytes())),
        jiff::Timestamp::now().as_second() / window
    );
    let (n,): (i64,) = redis::pipe()
        .atomic()
        .cmd("INCR")
        .arg(&key)
        .cmd("EXPIRE")
        .arg(&key)
        .arg(window * 2)
        .ignore()
        .query_async(&mut app.redis.clone())
        .await
        .map_err(unavailable)?;
    if n > max {
        return Err(BUSY);
    }
    Ok(())
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Address {
    email: String,
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Link {
    token: String,
}

const INVALID_LINK: ApiError = ApiError(
    StatusCode::BAD_REQUEST,
    "This sign-in link has expired or has already been used. Request another link.",
);
fn normalize(value: &str) -> Result<String> {
    let email = value.trim().to_ascii_lowercase();
    if !email.is_ascii()
        || email.len() > 254
        || email.contains(['<', '>', ' '])
        || email.bytes().any(|b| b.is_ascii_control())
        || email.parse::<lettre::Address>().is_err()
        || !email
            .rsplit_once('@')
            .is_some_and(|(_, domain)| domain.contains('.'))
    {
        return Err(invalid("Enter a valid email address."));
    }
    Ok(email)
}

fn client_ip(app: &App, peer: SocketAddr, headers: &HeaderMap) -> IpAddr {
    if app.trust_cf_ip {
        headers
            .get("cf-connecting-ip")
            .and_then(|h| h.to_str().ok())
            .and_then(|s| s.parse::<IpAddr>().ok())
            .unwrap_or(peer.ip())
    } else {
        peer.ip()
    }
}

async fn throttle(app: &App, peer: SocketAddr, headers: &HeaderMap, email: &str) -> Result<()> {
    let ip = client_ip(app, peer, headers);
    limit(app, "auth", "all", 60, 60).await?;
    limit(app, "ip", &ip.to_string(), 30, 600).await?;
    limit(app, "email", email, 5, 900).await?;
    Ok(())
}

fn random_token() -> Result<String> {
    let mut bytes = [0u8; 32];
    getrandom::fill(&mut bytes).map_err(unavailable)?;
    Ok(crate::hex(&bytes))
}

fn link_hash(input: &Link) -> Result<Vec<u8>> {
    if input.token.len() != 64 || !input.token.bytes().all(|b| b.is_ascii_hexdigit()) {
        return Err(INVALID_LINK);
    }
    Ok(Sha256::digest(input.token.as_bytes()).to_vec())
}

pub async fn request_link(
    State(app): State<App>,
    ConnectInfo(peer): ConnectInfo<SocketAddr>,
    headers: HeaderMap,
    Json(input): Json<Address>,
) -> Result<StatusCode> {
    let email = normalize(&input.email)?;
    throttle(&app, peer, &headers, &email).await?;
    let token = random_token()?;
    let hash = Sha256::digest(token.as_bytes()).to_vec();
    sqlx::query("INSERT INTO careeros_signin_links(token_hash,email) VALUES ($1,$2)")
        .bind(&hash)
        .bind(&email)
        .execute(&app.pool)
        .await
        .map_err(unavailable)?;
    if let Err(error) = app.mailer.send_link(&email, &token).await {
        let _ = sqlx::query("DELETE FROM careeros_signin_links WHERE token_hash=$1")
            .bind(hash)
            .execute(&app.pool)
            .await;
        return Err(error);
    }
    Ok(StatusCode::ACCEPTED)
}

// Mail scanners and a GET of the landing page cannot consume the credential.
// The recipient reviews the verified address before explicitly continuing.
pub async fn preview(
    State(app): State<App>,
    ConnectInfo(peer): ConnectInfo<SocketAddr>,
    headers: HeaderMap,
    Json(input): Json<Link>,
) -> Result<Json<Value>> {
    let hash = link_hash(&input)?;
    limit(
        &app,
        "link",
        &client_ip(&app, peer, &headers).to_string(),
        120,
        60,
    )
    .await?;
    let email: String = sqlx::query_scalar(
        "SELECT email FROM careeros_signin_links WHERE token_hash=$1 AND expires_at>now()",
    )
    .bind(hash)
    .fetch_optional(&app.pool)
    .await
    .map_err(unavailable)?
    .ok_or(INVALID_LINK)?;
    Ok(Json(json!({"email":email})))
}

pub async fn verify(
    State(app): State<App>,
    ConnectInfo(peer): ConnectInfo<SocketAddr>,
    headers: HeaderMap,
    Json(input): Json<Link>,
) -> Result<Response> {
    let hash = link_hash(&input)?;
    limit(
        &app,
        "link",
        &client_ip(&app, peer, &headers).to_string(),
        120,
        60,
    )
    .await?;
    let mut tx = app.pool.begin().await.map_err(unavailable)?;
    let email:String=sqlx::query_scalar("DELETE FROM careeros_signin_links WHERE token_hash=$1 AND expires_at>now() RETURNING email")
        .bind(hash).fetch_optional(&mut *tx).await.map_err(unavailable)?.ok_or(INVALID_LINK)?;
    let id: String = sqlx::query_scalar(
        "INSERT INTO careeros_users(email) VALUES ($1)
        ON CONFLICT(email) DO UPDATE SET verified_at=now() RETURNING id",
    )
    .bind(&email)
    .fetch_one(&mut *tx)
    .await
    .map_err(unavailable)?;
    sqlx::query("INSERT INTO careeros_workspaces(user_id) VALUES ($1) ON CONFLICT DO NOTHING")
        .bind(&id)
        .execute(&mut *tx)
        .await
        .map_err(unavailable)?;
    if let Some(old) = presented(&headers, app.secure) {
        sqlx::query("DELETE FROM careeros_sessions WHERE token_hash=$1")
            .bind(old)
            .execute(&mut *tx)
            .await
            .map_err(unavailable)?;
    }
    let token = random_token()?;
    let session: String = sqlx::query_scalar(
        "INSERT INTO careeros_sessions(user_id,token_hash)
        VALUES ($1,$2) RETURNING public_id",
    )
    .bind(&id)
    .bind(Sha256::digest(token.as_bytes()).to_vec())
    .fetch_one(&mut *tx)
    .await
    .map_err(unavailable)?;
    tx.commit().await.map_err(unavailable)?;
    Ok((
        [(header::SET_COOKIE, cookie(&app, &token))],
        User { id, email, session }.profile(),
    )
        .into_response())
}

pub async fn logout(State(app): State<App>, Extension(user): Extension<User>) -> Result<Response> {
    sqlx::query("DELETE FROM careeros_sessions WHERE public_id=$1 AND user_id=$2")
        .bind(user.session)
        .bind(user.id)
        .execute(&app.pool)
        .await
        .map_err(unavailable)?;
    Ok((
        [(header::SET_COOKIE, cookie(&app, ""))],
        StatusCode::NO_CONTENT,
    )
        .into_response())
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn addresses_and_links() {
        assert_eq!(
            normalize("  Me@Example.org ").ok().as_deref(),
            Some("me@example.org")
        );
        assert!(normalize("someone").is_err());
        assert!(normalize("a@localhost").is_err());
        assert!(normalize("a@example.org\r\nBcc:evil@example.org").is_err());
        assert!(normalize("Alice <a@example.org>").is_err());
        assert!(
            link_hash(&Link {
                token: "invalid".into()
            })
            .is_err()
        );
        let token = random_token().ok().unwrap();
        assert_eq!(token.len(), 64);
        assert_ne!(token, random_token().ok().unwrap());
    }
}
