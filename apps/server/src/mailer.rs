use crate::{ApiError, Result, required};
use axum::http::StatusCode;
use lettre::{
    AsyncSmtpTransport, AsyncTransport, Message, Tokio1Executor,
    message::{Mailbox, header::ContentType},
    transport::smtp::authentication::Credentials,
};
use std::time::Duration;
use tokio::sync::Semaphore;

pub struct Mailer {
    transport: AsyncSmtpTransport<Tokio1Executor>,
    sender: Mailbox,
    origin: String,
    slots: Semaphore,
}

const UNAVAILABLE: ApiError = ApiError(
    StatusCode::SERVICE_UNAVAILABLE,
    "Could not deliver the email. Please try again.",
);

impl Mailer {
    pub fn new(origin: &str, secure: bool) -> anyhow::Result<Self> {
        let host = required("SMTP_HOST");
        let port = required("SMTP_PORT").parse::<u16>()?;
        let builder = if !secure && host == "mailpit" && port == 1025 {
            AsyncSmtpTransport::<Tokio1Executor>::builder_dangerous(host)
        } else {
            AsyncSmtpTransport::<Tokio1Executor>::starttls_relay(&host)?.credentials(
                Credentials::new(required("SMTP_USERNAME"), required("SMTP_PASSWORD")),
            )
        };
        Ok(Self {
            transport: builder
                .port(port)
                .timeout(Some(Duration::from_secs(10)))
                .build(),
            sender: required("SMTP_FROM").parse()?,
            origin: origin.to_owned(),
            slots: Semaphore::new(3),
        })
    }

    async fn send(&self, email: &str, subject: &str, body: String) -> Result<()> {
        let _permit = self.slots.try_acquire().map_err(|_| UNAVAILABLE)?;
        let message = Message::builder()
            .from(self.sender.clone())
            .to(Mailbox::new(None, email.parse().map_err(|_| UNAVAILABLE)?))
            .subject(subject)
            .header(ContentType::TEXT_PLAIN)
            .body(body)
            .map_err(|_| UNAVAILABLE)?;
        tokio::time::timeout(Duration::from_secs(15), self.transport.send(message))
            .await
            .map_err(|_| UNAVAILABLE)?
            .map_err(|_| UNAVAILABLE)?;
        Ok(())
    }

    pub async fn send_link(&self, email: &str, token: &str) -> Result<()> {
        self.send(email,"Your CareerOS sign-in link",format!(
            "Open this link to sign in or create your CareerOS account. It works once and expires in 15 minutes.\n\n{}/#sign-in={}\n\nIf you didn't request this email, you can ignore it. Do not forward this link.",
            self.origin,token)).await
    }

    pub async fn remind(&self, email: &str, message: &str) -> Result<()> {
        self.send(email,"Upcoming event in CareerOS",format!(
            "{message}\n\nOpen your calendar in CareerOS\n{}\n\nYou can change email reminders in Settings.",self.origin)).await
    }
}
