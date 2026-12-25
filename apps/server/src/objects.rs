// Sign requests on the server only. Never redirect a signed request or log its URL.
use crate::{ApiError, Result, required, unavailable};
use axum::{body::Bytes, http::StatusCode};
use reqwest::{Client, RequestBuilder, Response, redirect::Policy};
use rusty_s3::{Bucket, Credentials, S3Action, UrlStyle};
use std::{env, time::Duration};

const SIGNATURE_TTL: Duration = Duration::from_secs(60);
pub const MAX_FILE_BYTES: usize = 5 * 1024 * 1024;

pub struct Objects {
    client: Client,
    bucket: Bucket,
    credentials: Credentials,
}

impl Objects {
    pub fn new() -> anyhow::Result<Self> {
        let endpoint = url::Url::parse(&required("S3_ENDPOINT"))?;
        anyhow::ensure!(
            matches!(endpoint.scheme(), "http" | "https")
                && endpoint.username().is_empty()
                && endpoint.password().is_none()
                && endpoint.query().is_none()
                && endpoint.fragment().is_none(),
            "S3_ENDPOINT must be an HTTP(S) endpoint without credentials, query or fragment"
        );
        Ok(Self {
            client: Client::builder()
                .redirect(Policy::none())
                .no_proxy()
                .timeout(Duration::from_secs(15))
                .build()?,
            bucket: Bucket::new(
                endpoint,
                UrlStyle::Path,
                required("S3_BUCKET"),
                env::var("S3_REGION").unwrap_or_else(|_| "us-east-1".into()),
            )?,
            credentials: Credentials::new(required("S3_ACCESS_KEY"), required("S3_SECRET_KEY")),
        })
    }

    async fn send(request: RequestBuilder) -> Result<Response> {
        request
            .send()
            .await
            .map_err(|error| unavailable(error.without_url()))
    }

    fn success(response: Response) -> Result<()> {
        if !response.status().is_success() {
            return Err(unavailable(("S3 request failed", response.status())));
        }
        Ok(())
    }

    pub async fn check(&self) -> Result<()> {
        let url = self
            .bucket
            .head_bucket(Some(&self.credentials))
            .sign(SIGNATURE_TTL);
        Self::success(Self::send(self.client.head(url)).await?)
    }

    pub async fn put(&self, path: &str, bytes: Bytes) -> Result<()> {
        let url = self
            .bucket
            .put_object(Some(&self.credentials), path)
            .sign(SIGNATURE_TTL);
        Self::success(Self::send(self.client.put(url).body(bytes)).await?)
    }

    pub async fn get(&self, path: &str) -> Result<Bytes> {
        let url = self
            .bucket
            .get_object(Some(&self.credentials), path)
            .sign(SIGNATURE_TTL);
        let response = Self::send(self.client.get(url)).await?;
        if response.status() == StatusCode::NOT_FOUND {
            return Err(ApiError(StatusCode::NOT_FOUND, "Document not found."));
        }
        if !response.status().is_success()
            || !response
                .content_length()
                .is_some_and(|n| n <= MAX_FILE_BYTES as u64)
        {
            return Err(unavailable(("Invalid S3 download", response.status())));
        }
        response
            .bytes()
            .await
            .map_err(|error| unavailable(error.without_url()))
    }

    pub async fn delete(&self, path: &str) -> Result<()> {
        let url = self
            .bucket
            .delete_object(Some(&self.credentials), path)
            .sign(SIGNATURE_TTL);
        let response = Self::send(self.client.delete(url)).await?;
        if response.status() == StatusCode::NOT_FOUND {
            return Ok(());
        }
        Self::success(response)
    }
}
