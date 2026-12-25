use super::{ApiError, App, Result, invalid, unavailable};
use axum::{Json, extract::State, http::StatusCode};
use jiff::{Timestamp, civil::Date, tz::TimeZone};
use regex::Regex;
use scraper::{Html, Selector};
use serde::Deserialize;
use serde_json::{Value, json};
use sha2::{Digest, Sha256};
use std::{
    collections::HashSet,
    net::{IpAddr, Ipv4Addr},
    sync::LazyLock,
    time::Duration,
};
use url::Url;

#[derive(Deserialize)]
pub struct Lookup {
    url: String,
}

const FAILED: ApiError = ApiError(
    StatusCode::UNPROCESSABLE_ENTITY,
    "Could not read openings. Try a direct careers or job board URL.",
);
const BUSY: ApiError = ApiError(
    StatusCode::TOO_MANY_REQUESTS,
    "Too many checks. Retry in a minute.",
);

fn website(mut url: Url) -> Result<Url> {
    let domain = url.domain().unwrap_or_default();
    if url.scheme() != "https"
        || url.port().is_some()
        || url.as_str().len() > 1500
        || !url.username().is_empty()
        || url.password().is_some()
        || !domain.contains('.')
        || !domain
            .bytes()
            .all(|b| b.is_ascii_alphanumeric() || b == b'.' || b == b'-')
    {
        return Err(invalid("Use a public HTTPS website."));
    }
    url.set_fragment(None);
    Ok(url)
}

fn public(ip: Ipv4Addr) -> bool {
    !matches!(
        ip.octets(),
        [0 | 10 | 127 | 224..=255, ..]
            | [100, 64..=127, ..]
            | [169, 254, ..]
            | [172, 16..=31, ..]
            | [192, 0, 0 | 2, _]
            | [192, 88, 99, _]
            | [192, 168, ..]
            | [198, 18 | 19, ..]
            | [198, 51, 100, _]
            | [203, 0, 113, _]
    )
}

async fn fetch(mut url: Url) -> Result<(Url, String)> {
    // Resolve every hop separately. Pin the checked IP while retaining TLS hostname validation.
    for _ in 0..=3 {
        url = website(url)?;
        let host = url.domain().ok_or(FAILED)?;
        let addr = tokio::net::lookup_host((host, 443))
            .await
            .map_err(|_| FAILED)?
            .find(|a| matches!(a.ip(),IpAddr::V4(ip) if public(ip)))
            .ok_or(FAILED)?;
        let client = reqwest::Client::builder()
            .no_proxy()
            .redirect(reqwest::redirect::Policy::none())
            .resolve(host, addr)
            .https_only(true)
            .user_agent("CareerOS/2.0 (public job listings)")
            .build()
            .map_err(unavailable)?;
        let mut response = client
            .get(url.clone())
            .header("Accept-Encoding", "identity")
            .send()
            .await
            .map_err(|_| FAILED)?;
        if response.status().is_redirection() {
            let next = response
                .headers()
                .get("location")
                .and_then(|v| v.to_str().ok())
                .ok_or(FAILED)?;
            url = url.join(next).map_err(|_| FAILED)?;
            continue;
        }
        let content_type = response
            .headers()
            .get("content-type")
            .and_then(|v| v.to_str().ok())
            .unwrap_or_default()
            .split(';')
            .next()
            .unwrap_or_default()
            .trim()
            .to_ascii_lowercase();
        if response.status() != StatusCode::OK
            || !matches!(
                content_type.as_str(),
                "text/html" | "application/json" | "application/ld+json" | "application/xhtml+xml"
            )
        {
            return Err(FAILED);
        }
        let mut body = Vec::new();
        while let Some(chunk) = response.chunk().await.map_err(|_| FAILED)? {
            if body.len() + chunk.len() > 4 * 1024 * 1024 {
                return Err(FAILED);
            }
            body.extend_from_slice(&chunk);
        }
        return Ok((url, String::from_utf8_lossy(&body).into_owned()));
    }
    Err(FAILED)
}

fn board(url: &Url) -> Option<(&'static str, Url)> {
    let mut token = url.path_segments()?.next()?.to_owned();
    let host = url.domain()?;
    if token == "embed" && matches!(host, "boards.greenhouse.io" | "job-boards.greenhouse.io") {
        token = url.query_pairs().find(|(k, _)| k == "for")?.1.into_owned();
    }
    if token.is_empty()
        || token.len() > 100
        || !token
            .bytes()
            .all(|b| b.is_ascii_alphanumeric() || b == b'_' || b == b'-')
    {
        return None;
    }
    let (kind, api) = match host {
        "boards.greenhouse.io" | "job-boards.greenhouse.io" => (
            "Greenhouse",
            format!("https://boards-api.greenhouse.io/v1/boards/{token}/jobs"),
        ),
        "jobs.lever.co" | "jobs.eu.lever.co" => (
            "Lever",
            format!(
                "https://{}/v0/postings/{token}?mode=json",
                host.replacen("jobs.", "api.", 1)
            ),
        ),
        "jobs.ashbyhq.com" => (
            "Ashby",
            format!("https://api.ashbyhq.com/posting-api/job-board/{token}"),
        ),
        _ => return None,
    };
    Some((kind, Url::parse(&api).ok()?))
}

fn field<'a>(v: &'a Value, paths: &[&str]) -> &'a str {
    paths
        .iter()
        .find_map(|p| v.pointer(p)?.as_str().filter(|s| !s.trim().is_empty()))
        .unwrap_or("")
}

fn date(value: &Value) -> Option<Date> {
    if let Some(ms) = value.as_i64() {
        return Timestamp::from_millisecond(ms)
            .ok()
            .map(|t| TimeZone::UTC.to_datetime(t).date());
    }
    value.as_str()?.get(..10)?.parse().ok()
}

fn clean(text: &str) -> String {
    text.split_whitespace()
        .collect::<Vec<_>>()
        .join(" ")
        .chars()
        .take(200)
        .collect()
}

fn job(row: &Value, base: &Url, structured: bool) -> Option<Value> {
    if row["isListed"] == false
        || date(&row["validThrough"])
            .is_some_and(|d| d < TimeZone::UTC.to_datetime(Timestamp::now()).date())
    {
        return None;
    }
    let role = clean(field(row, &["/title", "/text"]));
    let link = field(
        row,
        &["/absolute_url", "/hostedUrl", "/jobUrl", "/url", "/@id"],
    );
    if role.is_empty() || (!structured && link.is_empty()) {
        return None;
    }
    let url = website(base.join(link).ok()?).ok()?;
    let mut location = clean(field(
        row,
        &["/location/name", "/categories/location", "/location"],
    ));
    if structured {
        let places = &row["jobLocation"];
        let places = places
            .as_array()
            .map(|a| a.as_slice())
            .unwrap_or(std::slice::from_ref(places));
        location = clean(
            &places
                .iter()
                .map(|p| {
                    let a = &p["address"];
                    if let Some(s) = a.as_str() {
                        return s.to_owned();
                    }
                    [
                        field(a, &["/addressLocality"]),
                        field(a, &["/addressRegion"]),
                        field(a, &["/addressCountry/name", "/addressCountry"]),
                    ]
                    .into_iter()
                    .filter(|s| !s.is_empty())
                    .collect::<Vec<_>>()
                    .join(", ")
                })
                .collect::<Vec<_>>()
                .join(" / "),
        );
    }
    let remote = row["isRemote"] == true
        || row["workplaceType"] == "remote"
        || row["jobLocationType"] == "TELECOMMUTE";
    let posted = ["publishedAt", "createdAt", "first_published", "datePosted"]
        .iter()
        .find_map(|k| date(&row[*k]))
        .map(|d| d.to_string())
        .unwrap_or_default();
    Some(
        json!({"role":role,"location":location,"remote":remote,"url":url.as_str(),"posted":posted}),
    )
}

fn structured(row: &Value, base: &Url, jobs: &mut Vec<Value>, depth: usize) {
    if depth > 12 || jobs.len() > 1500 {
        return;
    }
    if let Some(items) = row.as_array() {
        for item in items {
            structured(item, base, jobs, depth + 1)
        }
        return;
    }
    if row["@type"] == "JobPosting"
        || row["@type"]
            .as_array()
            .is_some_and(|a| a.iter().any(|t| t == "JobPosting"))
    {
        jobs.extend(job(row, base, true));
    }
    for key in ["@graph", "mainEntity", "itemListElement", "item"] {
        if let Some(v) = row.get(key) {
            structured(v, base, jobs, depth + 1);
        }
    }
}

#[derive(Default)]
struct Page {
    jobs: Vec<Value>,
    board: Option<(&'static str, Url)>,
    next: Option<Url>,
}

fn parse_page(base: &Url, body: &str) -> Page {
    static TECH: LazyLock<Regex> = LazyLock::new(|| {
        Regex::new("(?i)engineer|developer|analyst|architect|scientist|administrator|programmer|devops|security|network|software|intern|technician|specialist|designer|manager|consultant|technologist|researcher|SRE").unwrap()
    });
    static CAREERS: LazyLock<Regex> = LazyLock::new(|| {
        Regex::new("(?i)careers?|openings?|jobs|open positions|join (us|our team)|vacancies|hiring")
            .unwrap()
    });
    let html = Html::parse_document(body);
    let mut page = Page {
        board: board(base),
        ..Page::default()
    };
    for script in html.select(&Selector::parse("script[type='application/ld+json']").unwrap()) {
        if let Ok(row) = serde_json::from_str(&script.inner_html()) {
            structured(&row, base, &mut page.jobs, 0);
        }
    }
    for node in html.select(&Selector::parse("a[href],iframe[src]").unwrap()) {
        let href = node
            .value()
            .attr("href")
            .or_else(|| node.value().attr("src"))
            .unwrap_or_default();
        let Some(url) = base.join(href).ok().and_then(|u| website(u).ok()) else {
            continue;
        };
        if url == *base {
            continue;
        }
        if let Some(found) = board(&url) {
            page.board.get_or_insert(found);
            continue;
        }
        let label = clean(&node.text().collect::<Vec<_>>().join(" "));
        let path = url.path().trim_matches('/');
        if CAREERS.is_match(&label) || matches!(path, "careers" | "jobs" | "openings") {
            page.next.get_or_insert(url);
        } else if TECH.is_match(&label)
            && label.len() < 140
            && (CAREERS.is_match(url.as_str())
                || path.contains("positions")
                || path.contains("apply"))
        {
            page.jobs
                .push(json!({"role":label,"url":url.as_str(),"location":"","posted":""}));
            if page.jobs.len() > 1500 {
                break;
            }
        }
    }
    page
}

async fn discover(mut url: Url) -> Result<Value> {
    let mut page = Page {
        board: board(&url),
        ..Page::default()
    };
    if page.board.is_none() {
        let (base, html) = fetch(url).await?;
        url = base;
        page = parse_page(&url, &html);
        if page.board.is_none() && page.jobs.is_empty() {
            let next = page.next.take().or_else(|| {
                if url.path() == "/" {
                    url.join("/careers").ok()
                } else {
                    None
                }
            });
            if let Some(next) = next {
                let (base, html) = fetch(next).await?;
                url = base;
                page = parse_page(&url, &html);
            }
        }
    }
    let mut source = "Careers page";
    if let Some((kind, api)) = page.board {
        let result = fetch(api)
            .await
            .ok()
            .and_then(|(_, body)| serde_json::from_str::<Value>(&body).ok());
        let rows = result.as_ref().and_then(|v| {
            if kind == "Lever" {
                v.as_array()
            } else {
                v["jobs"].as_array()
            }
        });
        if let Some(rows) = rows {
            let found: Vec<_> = rows
                .iter()
                .filter_map(|row| job(row, &url, false))
                .collect();
            if !found.is_empty() || page.jobs.is_empty() {
                source = kind;
                page.jobs = found;
            }
        } else if page.jobs.is_empty() {
            return Err(FAILED);
        }
    }
    let mut seen = HashSet::new();
    page.jobs
        .retain(|j| seen.insert((j["url"].to_string(), j["role"].to_string())));
    let truncated = page.jobs.len() > 1500;
    page.jobs.truncate(1500);
    Ok(
        json!({"jobs":page.jobs,"pageURL":url.as_str(),"checked":Timestamp::now().as_millisecond(),"source":source,"truncated":truncated}),
    )
}

pub async fn list(
    State(app): State<App>,
    axum::Extension(user): axum::Extension<super::auth::User>,
    Json(input): Json<Lookup>,
) -> Result<Json<Value>> {
    let url = website(Url::parse(&input.url).map_err(|_| FAILED)?)?;
    let key = format!(
        "careeros:v2:jobs:{}:{}",
        user.id,
        crate::hex(&Sha256::digest(url.as_str().as_bytes()))
    );
    super::auth::limit(&app, "lookup", &user.id, 60, 60).await?;
    let mut redis = app.redis;
    let hit: Option<String> = redis::cmd("GET")
        .arg(&key)
        .query_async(&mut redis)
        .await
        .map_err(unavailable)?;
    if let Some(data) = hit {
        return Ok(Json(serde_json::from_str(&data).map_err(unavailable)?));
    }
    let _permit = app.scans.try_acquire().map_err(|_| BUSY)?;
    let window = format!("careeros:v1:limit:{}", Timestamp::now().as_second() / 60);
    let (count,): (i64,) = redis::pipe()
        .atomic()
        .cmd("INCR")
        .arg(&window)
        .cmd("EXPIRE")
        .arg(&window)
        .arg(120)
        .ignore()
        .query_async(&mut redis)
        .await
        .map_err(unavailable)?;
    if count > 40 {
        return Err(BUSY);
    }
    let data = tokio::time::timeout(Duration::from_secs(15), discover(url))
        .await
        .map_err(|_| FAILED)??;
    redis::cmd("SETEX")
        .arg(key)
        .arg(600)
        .arg(data.to_string())
        .query_async::<()>(&mut redis)
        .await
        .map_err(unavailable)?;
    Ok(Json(data))
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn limited_to_public_https() {
        for s in [
            "http://example.org",
            "https://localhost",
            "https://127.0.0.1",
            "https://example.org:8080",
            "https://user@example.org",
        ] {
            assert!(website(Url::parse(s).unwrap()).is_err());
        }
        for ip in [
            "127.0.0.1",
            "169.254.169.254",
            "192.168.1.3",
            "100.65.2.1",
            "10.1.0.3",
            "172.31.4.3",
            "224.0.0.1",
        ] {
            assert!(!public(ip.parse().unwrap()));
        }
        assert!(public(Ipv4Addr::new(8, 8, 8, 8)));
    }
    #[test]
    fn boards_and_careers_links() {
        let base = Url::parse("https://example.org").unwrap();
        let page = parse_page(
            &base,
            r#"<a href="/careers">Careers</a><iframe src="https://boards.greenhouse.io/embed/job_board?for=acme"></iframe>"#,
        );
        assert_eq!(page.next.unwrap().path(), "/careers");
        assert_eq!(page.board.unwrap().1.path(), "/v1/boards/acme/jobs");
        for (url, kind) in [
            ("https://jobs.lever.co/demo", "Lever"),
            ("https://jobs.ashbyhq.com/demo", "Ashby"),
        ] {
            assert_eq!(board(&Url::parse(url).unwrap()).unwrap().0, kind);
        }
        assert!(
            job(
                &json!({"title":"Dev","jobUrl":"https://example.org","isListed":false}),
                &base,
                false
            )
            .is_none()
        );
        assert_eq!(job(&json!({"text":"Dev","hostedUrl":"https://example.org","categories":{"location":"Nepal"}}),&base,false).unwrap()["location"],"Nepal");
    }
    #[test]
    fn extracts_valid_postings() {
        let page = parse_page(
            &Url::parse("https://example.org/careers").unwrap(),
            r#"<script type="application/ld+json">{"@graph":[{"@type":"JobPosting","title":"Dev","url":"/jobs/1"},{"@type":"JobPosting","title":"Expired","validThrough":"2000-01-01"}]}</script><a href="/jobs/2">Software Developer</a>"#,
        );
        assert_eq!(page.jobs.len(), 2);
    }
}
