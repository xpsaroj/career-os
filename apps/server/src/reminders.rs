// A durable scheduled job per event. Workspace changes and schedule changes commit together.
use crate::{App, Result, auth, invalid, unavailable};
use jiff::{Timestamp, civil::DateTime, tz::TimeZone};
use serde_json::Value;
use sqlx::{Postgres, Transaction};
use std::{
    collections::{HashMap, HashSet},
    time::Duration,
};

fn when(event: &Value) -> Result<Timestamp> {
    let zone = TimeZone::get(event["timeZone"].as_str().unwrap_or("UTC"))
        .map_err(|_| invalid("Unknown event time zone."))?;
    let date = event["date"].as_str().unwrap_or_default();
    let time = event["time"].as_str().unwrap_or_default();
    let local = DateTime::strptime("%Y-%m-%d %H:%M", format!("{date} {time}"))
        .map_err(|_| invalid("Invalid event date or time."))?;
    // Pick the first occurrence during a fall-back and reject nonexistent spring-forward times.
    let timestamp = zone
        .to_ambiguous_timestamp(local)
        .earlier()
        .map_err(|_| invalid("Invalid event time."))?;
    if zone.to_datetime(timestamp) != local {
        return Err(invalid("This event time falls in a daylight saving gap."));
    }
    Ok(timestamp)
}

fn label(value: &Value) -> String {
    value
        .as_str()
        .unwrap_or_default()
        .split_whitespace()
        .collect::<Vec<_>>()
        .join(" ")
        .chars()
        .take(100)
        .collect()
}

pub async fn schedule(tx: &mut Transaction<'_, Postgres>, owner: &str, data: &Value) -> Result<()> {
    let mut ids = Vec::new();
    let mut times = Vec::new();
    let mut dues = Vec::new();
    let mut messages = Vec::new();
    let mut unique = HashSet::new();
    let now = Timestamp::now();
    if data
        .get("remindersEnabled")
        .is_some_and(|value| !value.is_boolean())
    {
        return Err(invalid("Invalid reminder setting."));
    }
    if data["remindersEnabled"] != false {
        let jobs: HashMap<&str, &Value> = data["jobs"]
            .as_array()
            .ok_or(invalid("Applications are missing."))?
            .iter()
            .filter_map(|job| Some((job["id"].as_str()?, job)))
            .collect();
        for event in data["events"]
            .as_array()
            .ok_or(invalid("Events are missing."))?
        {
            if event["sample"] == true {
                continue;
            }
            let lead = match event.get("reminderMinutes") {
                None => 60,
                Some(value) => value
                    .as_i64()
                    .ok_or(invalid("Invalid reminder interval."))?,
            };
            if lead == 0 {
                continue;
            }
            if !matches!(lead, 15 | 60 | 1440) {
                return Err(invalid("Invalid reminder interval."));
            }
            let starts = when(event)?;
            if starts <= now {
                continue;
            }
            let id = event["id"].as_str().ok_or(invalid("Invalid event ID."))?;
            if id.is_empty() || id.len() > 128 || !unique.insert(id) || ids.len() >= 500 {
                return Err(invalid(
                    "Use unique event IDs and at most 500 scheduled reminders.",
                ));
            }
            let company = event["job"]
                .as_str()
                .and_then(|id| jobs.get(id))
                .map(|job| label(&job["company"]))
                .unwrap_or_default();
            let title = label(&event["title"]);
            let kind = label(&event["type"]);
            let description = [kind, title, company]
                .into_iter()
                .filter(|s| !s.is_empty())
                .collect::<Vec<_>>()
                .join(" · ");
            let zone = event["timeZone"].as_str().unwrap_or("UTC");
            ids.push(id.to_owned());
            times.push(starts.as_second());
            dues.push(starts.as_second() - lead * 60);
            messages.push(format!(
                "{}\n{} at {} ({})",
                description,
                label(&event["date"]),
                label(&event["time"]),
                zone
            ));
        }
    }
    sqlx::query("DELETE FROM careeros_reminders WHERE user_id=$1 AND NOT(event_id=ANY($2))")
        .bind(owner)
        .bind(&ids)
        .execute(&mut **tx)
        .await
        .map_err(unavailable)?;
    sqlx::query("INSERT INTO careeros_reminders AS r (user_id,event_id,starts_at,due_at,message)
        SELECT $1, id, to_timestamp(starts), to_timestamp(due), body
        FROM unnest($2::text[], $3::bigint[], $4::bigint[], $5::text[]) AS jobs(id,starts,due,body)
        ON CONFLICT(user_id,event_id) DO UPDATE SET
            starts_at=excluded.starts_at, due_at=excluded.due_at, message=excluded.message,
            sent_at=CASE WHEN r.starts_at=excluded.starts_at THEN r.sent_at END,
            attempts=CASE WHEN r.starts_at=excluded.starts_at THEN r.attempts ELSE 0 END,
            next_try=CASE WHEN r.starts_at=excluded.starts_at THEN r.next_try ELSE now() END
        WHERE (r.starts_at,r.due_at,r.message) IS DISTINCT FROM (excluded.starts_at,excluded.due_at,excluded.message)")
        .bind(owner).bind(&ids).bind(&times).bind(&dues).bind(&messages)
        .execute(&mut **tx).await.map_err(unavailable)?;
    Ok(())
}

async fn deliver_one(app: &App) -> Result<bool> {
    let mut tx = app.pool.begin().await.map_err(unavailable)?;
    let job: Option<(String, String, String, String)> = sqlx::query_as(
        "SELECT r.user_id,r.event_id,u.email,r.message
         FROM careeros_reminders r JOIN careeros_users u ON u.id=r.user_id
         WHERE r.sent_at IS NULL AND r.attempts<6 AND r.due_at<=now()
           AND r.next_try<=now() AND r.starts_at>now()
         ORDER BY r.due_at LIMIT 1 FOR UPDATE OF r SKIP LOCKED",
    )
    .fetch_optional(&mut *tx)
    .await
    .map_err(unavailable)?;
    let Some((user, event, email, message)) = job else {
        return Ok(false);
    };
    // Hold one row lock during the bounded SMTP call. Other processes skip it.
    let sent = auth::limit(app, "remind", &user, 30, 3600).await.is_ok()
        && app.mailer.remind(&email, &message).await.is_ok();
    if !sent {
        eprintln!("Reminder delivery deferred");
    }
    sqlx::query(
        "UPDATE careeros_reminders SET attempts=attempts+1,
        sent_at=CASE WHEN $3 THEN now() END,
        next_try=now()+interval '30 seconds' * power(2::double precision, attempts::int)
        WHERE user_id=$1 AND event_id=$2",
    )
    .bind(user)
    .bind(event)
    .bind(sent)
    .execute(&mut *tx)
    .await
    .map_err(unavailable)?;
    tx.commit().await.map_err(unavailable)?;
    Ok(true)
}

pub async fn run(app: App) {
    loop {
        let active = deliver_one(&app).await.unwrap_or(false);
        tokio::time::sleep(Duration::from_secs(if active { 1 } else { 10 })).await;
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;
    #[test]
    fn schedules_in_event_zone() {
        let event = json!({"date":"2026-12-24","time":"12:00","timeZone":"Asia/Kathmandu"});
        assert_eq!(
            when(&event).ok().unwrap().to_string(),
            "2026-12-24T06:15:00Z"
        );
        assert!(
            when(&json!({"date":"2026-03-08","time":"02:30","timeZone":"America/New_York"}))
                .is_err()
        );
    }
}
