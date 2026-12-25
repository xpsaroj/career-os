-- This database belongs exclusively to CareerOS on the shared Postgres server.
CREATE TABLE careeros_workspace (
    singleton boolean PRIMARY KEY DEFAULT true CHECK (singleton),
    revision bigint NOT NULL DEFAULT 0,
    last_change text,
    data jsonb,
    updated_at timestamptz NOT NULL DEFAULT now()
);
INSERT INTO careeros_workspace DEFAULT VALUES;

CREATE TABLE careeros_files (
    digest text PRIMARY KEY CHECK (digest ~ '^[a-f0-9]{64}$'),
    format text NOT NULL CHECK (format IN ('PDF', 'DOC', 'DOCX', 'PNG', 'JPG')),
    expires_at timestamptz DEFAULT now() + interval '7 days'
);
CREATE INDEX careeros_expiring ON careeros_files(expires_at) WHERE expires_at IS NOT NULL;
