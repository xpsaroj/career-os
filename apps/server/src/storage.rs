use super::auth::{self, User};
use super::{ApiError, App, Result, invalid, unavailable};
use axum::Extension;
use axum::{
    Json,
    body::Bytes,
    extract::{Path, State},
    http::{StatusCode, header},
    response::IntoResponse,
};
use serde::Deserialize;
use serde_json::{Value, json};
use sha2::{Digest, Sha256};
use std::{collections::BTreeMap, time::Duration};

fn object_path(user: &str, digest: &str) -> Result<String> {
    if digest.len() != 64
        || !digest
            .bytes()
            .all(|b| b.is_ascii_hexdigit() && !b.is_ascii_uppercase())
    {
        return Err(invalid("Invalid file ID."));
    }
    Ok(format!("careeros/users/{user}/documents/{digest}"))
}

fn detect(bytes: &[u8]) -> Result<&'static str> {
    match bytes {
        b if b.starts_with(b"%PDF-") => Ok("PDF"),
        b if b.starts_with(b"PK\x03\x04") => Ok("DOCX"),
        b if b.starts_with(&[208, 207, 17, 224, 161, 177, 26, 225]) => Ok("DOC"),
        b if b.starts_with(b"\x89PNG\r\n\x1a\n") => Ok("PNG"),
        b if b.starts_with(&[255, 216, 255]) => Ok("JPG"),
        _ => Err(invalid("Unsupported document format.")),
    }
}

pub async fn upload(
    State(app): State<App>,
    Extension(user): Extension<User>,
    Path(digest): Path<String>,
    bytes: Bytes,
) -> Result<StatusCode> {
    let path = object_path(&user.id, &digest)?;
    auth::limit(&app, "upload", &user.id, 60, 60).await?;
    let format = detect(&bytes)?;
    if digest != crate::hex(&Sha256::digest(&bytes)) {
        return Err(invalid("File checksum mismatch."));
    }
    // Serialize quota checks with this user's saves and concurrent uploads.
    let mut tx = app.pool.begin().await.map_err(unavailable)?;
    sqlx::query("SELECT 1 FROM careeros_workspaces WHERE user_id=$1 FOR UPDATE")
        .bind(&user.id)
        .fetch_one(&mut *tx)
        .await
        .map_err(unavailable)?;
    let (used, count): (i64, i64) = sqlx::query_as(
        "SELECT COALESCE(sum(size_bytes),0),count(*)
        FROM careeros_user_files WHERE user_id=$1 AND digest<>$2",
    )
    .bind(&user.id)
    .bind(&digest)
    .fetch_one(&mut *tx)
    .await
    .map_err(unavailable)?;
    if used + bytes.len() as i64 > 250 * 1024 * 1024 || count >= 500 {
        return Err(invalid(
            "Document quota reached. Removed uploads expire after seven days.",
        ));
    }
    sqlx::query(
        "INSERT INTO careeros_user_files(user_id,digest,format,size_bytes) VALUES ($1,$2,$3,$4)
        ON CONFLICT (user_id,digest) DO UPDATE SET expires_at =
        CASE WHEN careeros_user_files.expires_at IS NULL THEN NULL ELSE excluded.expires_at END",
    )
    .bind(&user.id)
    .bind(&digest)
    .bind(format)
    .bind(bytes.len() as i32)
    .execute(&mut *tx)
    .await
    .map_err(unavailable)?;
    app.objects.put(&path, bytes).await?;
    tx.commit().await.map_err(unavailable)?;
    Ok(StatusCode::NO_CONTENT)
}

pub async fn download(
    State(app): State<App>,
    Extension(user): Extension<User>,
    Path(digest): Path<String>,
) -> Result<impl IntoResponse> {
    let path = object_path(&user.id, &digest)?;
    auth::limit(&app, "download", &user.id, 600, 60).await?;
    sqlx::query(
        "SELECT 1 FROM careeros_user_files WHERE user_id=$1 AND digest=$2 AND expires_at IS NULL",
    )
    .bind(&user.id)
    .bind(&digest)
    .fetch_optional(&app.pool)
    .await
    .map_err(unavailable)?
    .ok_or(ApiError(StatusCode::NOT_FOUND, "Document not found."))?;
    let bytes = app.objects.get(&path).await?;
    if digest != crate::hex(&Sha256::digest(&bytes)) {
        return Err(unavailable("Stored checksum mismatch"));
    }
    Ok((
        [
            (header::CONTENT_TYPE, "application/octet-stream"),
            (header::CONTENT_DISPOSITION, "attachment"),
            (header::X_CONTENT_TYPE_OPTIONS, "nosniff"),
        ],
        bytes,
    ))
}

pub async fn read(State(app): State<App>, Extension(user): Extension<User>) -> Result<Json<Value>> {
    let (revision, data, change_id): (i64, Option<Value>, Option<String>) = sqlx::query_as(
        "SELECT revision, data, last_change FROM careeros_workspaces WHERE user_id=$1",
    )
    .bind(&user.id)
    .fetch_one(&app.pool)
    .await
    .map_err(unavailable)?;
    Ok(Json(
        json!({"revision": revision, "data": data, "changeId": change_id}),
    ))
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Change {
    revision: i64,
    change_id: String,
    data: Value,
}

fn file_reference(files: &mut BTreeMap<String, String>, doc: &Value) -> Result<()> {
    let digest = doc["file"]
        .as_str()
        .ok_or(invalid("Invalid document reference."))?;
    object_path("validation", digest)?;
    let format = doc["format"]
        .as_str()
        .ok_or(invalid("Missing file format."))?;
    if files
        .insert(digest.to_owned(), format.to_owned())
        .is_some_and(|old| old != format)
    {
        return Err(invalid("Conflicting file formats."));
    }
    Ok(())
}

fn validate(data: &Value) -> Result<BTreeMap<String, String>> {
    let mut files = BTreeMap::new();
    for field in [
        "jobs",
        "events",
        "docs",
        "drafts",
        "companies",
        "columns",
        "blocks",
    ] {
        if data.get(field).is_none() && matches!(field, "companies" | "columns" | "blocks") {
            continue;
        }
        let rows = data[field]
            .as_array()
            .ok_or(invalid("Invalid workspace collection."))?;
        for row in rows {
            if !row["id"].is_string() {
                return Err(invalid("Missing record ID."));
            }
            if field == "docs" && !row["file"].is_null() {
                file_reference(&mut files, row)?;
            }
            if field == "drafts" && !row["attachments"].is_null() {
                let attachments = row["attachments"]
                    .as_array()
                    .ok_or(invalid("Invalid attachments."))?;
                if attachments.len() > 20 {
                    return Err(invalid("Use at most 20 attachments per draft."));
                }
                for doc in attachments {
                    file_reference(&mut files, doc)?;
                }
            }
        }
    }
    Ok(files)
}

pub async fn save(
    State(app): State<App>,
    Extension(user): Extension<User>,
    Json(change): Json<Change>,
) -> Result<Json<Value>> {
    if change.change_id.is_empty() || change.change_id.len() > 100 {
        return Err(invalid("Invalid change ID."));
    }
    auth::limit(&app, "save", &user.id, 180, 60).await?;
    let files = validate(&change.data)?;
    let mut tx = app.pool.begin().await.map_err(unavailable)?;
    let (revision, last): (i64, Option<String>) = sqlx::query_as(
        "SELECT revision, last_change FROM careeros_workspaces WHERE user_id=$1 FOR UPDATE",
    )
    .bind(&user.id)
    .fetch_one(&mut *tx)
    .await
    .map_err(unavailable)?;
    // Retrying after a lost response must never apply a change twice.
    if last.as_ref() == Some(&change.change_id) {
        return Ok(Json(json!({"revision":revision})));
    }
    if change.revision != revision {
        return Err(ApiError(
            StatusCode::CONFLICT,
            "Another device changed this workspace.",
        ));
    }
    let keys: Vec<_> = files.keys().cloned().collect();
    let available: Vec<(String, String)> = sqlx::query_as(
        "SELECT digest,format FROM careeros_user_files WHERE user_id=$2 AND digest=ANY($1) ORDER BY digest FOR UPDATE",
    )
    .bind(&keys).bind(&user.id)
    .fetch_all(&mut *tx)
    .await
    .map_err(unavailable)?;
    if files != available.into_iter().collect::<BTreeMap<_, _>>() {
        return Err(ApiError(
            StatusCode::UNPROCESSABLE_ENTITY,
            "Upload referenced documents first.",
        ));
    }
    sqlx::query(
        "UPDATE careeros_user_files SET expires_at = CASE WHEN digest=ANY($1) THEN NULL
        ELSE now() + interval '7 days' END WHERE user_id=$2 AND (digest=ANY($1)) = (expires_at IS NOT NULL)",
    )
    .bind(&keys).bind(&user.id)
    .execute(&mut *tx)
    .await
    .map_err(unavailable)?;
    super::reminders::schedule(&mut tx, &user.id, &change.data).await?;
    sqlx::query("UPDATE careeros_workspaces SET data=$1, revision=revision+1, last_change=$2, updated_at=now() WHERE user_id=$3")
        .bind(&change.data).bind(change.change_id).bind(&user.id).execute(&mut *tx).await.map_err(unavailable)?;
    tx.commit().await.map_err(unavailable)?;
    Ok(Json(json!({"revision": revision + 1})))
}

// Only delete tracked, unreferenced CareerOS objects after a grace period.
async fn sweep(app: &App) -> Result<()> {
    sqlx::query("DELETE FROM careeros_signin_links WHERE expires_at<=now()")
        .execute(&app.pool)
        .await
        .map_err(unavailable)?;
    sqlx::query("DELETE FROM careeros_sessions WHERE expires_at<=now()")
        .execute(&app.pool)
        .await
        .map_err(unavailable)?;
    for _ in 0..100 {
        let mut tx = app.pool.begin().await.map_err(unavailable)?;
        let digest: Option<(String,String)> = sqlx::query_as(
            "DELETE FROM careeros_user_files WHERE (user_id,digest) = (SELECT user_id,digest FROM careeros_user_files
             WHERE expires_at < now() LIMIT 1 FOR UPDATE SKIP LOCKED) RETURNING user_id,digest",
        )
        .fetch_optional(&mut *tx)
        .await
        .map_err(unavailable)?;
        let Some((owner, digest)) = digest else { break };
        app.objects.delete(&object_path(&owner, &digest)?).await?;
        tx.commit().await.map_err(unavailable)?;
    }
    Ok(())
}

pub async fn clean_expired(app: App) {
    loop {
        tokio::time::sleep(Duration::from_secs(3600)).await;
        let _ = sweep(&app).await;
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn rejects_invalid_files_and_workspaces() {
        assert!(object_path("alice", &"b".repeat(64)).is_ok());
        assert!(object_path("alice", "../other-project").is_err());
        assert!(detect(b"<html>").is_err());
        assert_eq!(detect(b"%PDF-").ok(), Some("PDF"));
        let digest = "b".repeat(64);
        let data = json!({"jobs":[],"docs":[],"events":[],"drafts":[{"id":"a","attachments":[{"file":digest,"format":"PNG"}]}]});
        assert_eq!(validate(&data).ok().unwrap()[&digest], "PNG");
        assert!(validate(&json!({"jobs":[]})).is_err());
        assert!(validate(&json!({"jobs":[],"docs":[],"events":[],"drafts":[]})).is_ok());
    }
}
