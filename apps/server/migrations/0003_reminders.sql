CREATE TABLE careeros_reminders (
    user_id text NOT NULL REFERENCES careeros_users(id) ON DELETE CASCADE,
    event_id text NOT NULL,
    starts_at timestamptz NOT NULL,
    due_at timestamptz NOT NULL,
    message text NOT NULL,
    attempts smallint NOT NULL DEFAULT 0,
    next_try timestamptz NOT NULL DEFAULT now(),
    sent_at timestamptz,
    PRIMARY KEY(user_id,event_id)
);
CREATE INDEX careeros_reminders_due ON careeros_reminders(due_at,next_try)
    WHERE sent_at IS NULL AND attempts < 6;
