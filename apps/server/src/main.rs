mod auth;
mod mailer;
mod objects;
mod openings;
mod reminders;
mod storage;

use axum::{
    Json, Router,
    extract::{DefaultBodyLimit, State},
    http::{HeaderName, HeaderValue, Method, StatusCode, header},
    middleware,
    response::{IntoResponse, Response},
    routing::{get, post},
};
use redis::aio::ConnectionManager;
use serde_json::json;
use sqlx::{PgPool, postgres::PgPoolOptions};
use std::{env, sync::Arc, time::Duration};
use tokio::sync::Semaphore;
use tower_http::{cors::CorsLayer, set_header::SetResponseHeaderLayer};

#[derive(Clone)]
struct App {
    pool: PgPool,
    redis: ConnectionManager,
    objects: Arc<objects::Objects>,
    scans: Arc<Semaphore>,
    origin: HeaderValue,
    secure: bool,
    cross_site: bool,
    trust_cf_ip: bool,
    mailer: Arc<mailer::Mailer>,
}

struct ApiError(StatusCode, &'static str);
type Result<T> = std::result::Result<T, ApiError>;

impl IntoResponse for ApiError {
    fn into_response(self) -> Response {
        (self.0, Json(json!({"error": self.1}))).into_response()
    }
}

fn hex(bytes: &[u8]) -> String {
    use std::fmt::Write;
    let mut encoded = String::with_capacity(bytes.len() * 2);
    for b in bytes {
        write!(&mut encoded, "{b:02x}").expect("writing to a String cannot fail");
    }
    encoded
}

fn unavailable(e: impl std::fmt::Debug) -> ApiError {
    eprintln!("Dependency error: {e:?}");
    ApiError(
        StatusCode::SERVICE_UNAVAILABLE,
        "Service unavailable. Try again shortly.",
    )
}

fn invalid(message: &'static str) -> ApiError {
    ApiError(StatusCode::BAD_REQUEST, message)
}

fn required(name: &str) -> String {
    env::var(name)
        .ok()
        .filter(|v| !v.trim().is_empty())
        .unwrap_or_else(|| panic!("Missing {name}"))
}

async fn ready(State(app): State<App>) -> Result<StatusCode> {
    sqlx::query("SELECT 1")
        .execute(&app.pool)
        .await
        .map_err(unavailable)?;
    redis::cmd("PING")
        .query_async::<String>(&mut app.redis.clone())
        .await
        .map_err(unavailable)?;
    app.objects.check().await?;
    Ok(StatusCode::NO_CONTENT)
}

#[tokio::main]
async fn main() -> anyhow::Result<()> {
    let origin = required("WEB_ORIGIN");
    let url = url::Url::parse(&origin)?;
    anyhow::ensure!(
        url.origin().ascii_serialization() == origin
            && (url.scheme() == "https"
                || (url.scheme() == "http"
                    && matches!(url.host_str(), Some("localhost" | "127.0.0.1")))),
        "WEB_ORIGIN must be an exact HTTPS origin or localhost, without a trailing slash"
    );
    let secure = url.scheme() == "https";
    let cross_site = env::var("CROSS_SITE_COOKIES").as_deref() == Ok("true");
    anyhow::ensure!(!cross_site || secure, "Cross-site cookies require HTTPS");
    let pool = PgPoolOptions::new()
        .max_connections(5)
        .acquire_timeout(Duration::from_secs(5))
        .connect(&required("DATABASE_URL"))
        .await?;
    sqlx::migrate!().run(&pool).await?;
    let redis = redis::Client::open(required("REDIS_URL"))?
        .get_connection_manager()
        .await?;
    let app = App {
        pool,
        redis,
        objects: Arc::new(objects::Objects::new()?),
        scans: Arc::new(Semaphore::new(5)),
        origin: origin.parse()?,
        secure,
        cross_site,
        trust_cf_ip: env::var("TRUST_CF_IP").as_deref() == Ok("true"),
        mailer: Arc::new(mailer::Mailer::new(&origin, secure)?),
    };
    tokio::spawn(storage::clean_expired(app.clone()));
    tokio::spawn(reminders::run(app.clone()));
    let cors = CorsLayer::new()
        .allow_origin(origin.parse::<HeaderValue>()?)
        .allow_methods([Method::GET, Method::PUT, Method::POST])
        .allow_headers([
            HeaderName::from_static(auth::SESSION_HEADER),
            header::CONTENT_TYPE,
        ])
        .allow_credentials(true)
        .max_age(Duration::from_secs(600));
    let private = Router::new()
        .route("/api/auth/session", get(auth::session))
        .route("/api/auth/logout", post(auth::logout))
        .route("/api/workspace", get(storage::read).put(storage::save))
        .route(
            "/api/files/{digest}",
            get(storage::download).put(storage::upload),
        )
        .route(
            "/api/openings",
            post(openings::list).layer(DefaultBodyLimit::max(2048)),
        )
        .route_layer(middleware::from_fn_with_state(
            app.clone(),
            auth::authenticate,
        ));
    let router = Router::new()
        .route(
            "/api/auth/request",
            post(auth::request_link).layer(DefaultBodyLimit::max(2048)),
        )
        .route(
            "/api/auth/preview",
            post(auth::preview).layer(DefaultBodyLimit::max(2048)),
        )
        .route(
            "/api/auth/verify",
            post(auth::verify).layer(DefaultBodyLimit::max(2048)),
        )
        .merge(private)
        .route_layer(middleware::from_fn_with_state(
            app.clone(),
            auth::check_origin,
        ))
        .route("/healthz", get(|| async { StatusCode::NO_CONTENT }))
        .route("/readyz", get(ready))
        .layer(DefaultBodyLimit::max(objects::MAX_FILE_BYTES))
        .layer(SetResponseHeaderLayer::overriding(
            header::CACHE_CONTROL,
            HeaderValue::from_static("private, no-store"),
        ))
        .layer(cors)
        .with_state(app);
    let listener = tokio::net::TcpListener::bind("0.0.0.0:8080").await?;
    println!("CareerOS API listening on port 8080");
    axum::serve(
        listener,
        router.into_make_service_with_connect_info::<std::net::SocketAddr>(),
    )
    .with_graceful_shutdown(async {
        let mut term =
            tokio::signal::unix::signal(tokio::signal::unix::SignalKind::terminate()).unwrap();
        tokio::select! { _ = tokio::signal::ctrl_c() => {}, _ = term.recv() => {} }
    })
    .await?;
    Ok(())
}
