-- Version 1's singleton and document index stay unassigned. No public account
-- can claim them. An existing owner can import an export after signing in.
CREATE TABLE careeros_users (
    id text PRIMARY KEY DEFAULT gen_random_uuid()::text,
    email text NOT NULL UNIQUE CHECK (email = lower(email)),
    verified_at timestamptz NOT NULL DEFAULT now(),
    created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE careeros_sessions (
    token_hash bytea PRIMARY KEY,
    user_id text NOT NULL REFERENCES careeros_users(id) ON DELETE CASCADE,
    public_id text NOT NULL UNIQUE DEFAULT gen_random_uuid()::text,
    expires_at timestamptz NOT NULL DEFAULT now() + interval '14 days'
);
CREATE INDEX careeros_session_owner ON careeros_sessions(user_id);
CREATE INDEX careeros_session_expiry ON careeros_sessions(expires_at);

CREATE TABLE careeros_workspaces (
    user_id text PRIMARY KEY REFERENCES careeros_users(id) ON DELETE CASCADE,
    revision bigint NOT NULL DEFAULT 0,
    last_change text,
    data jsonb NOT NULL DEFAULT '{"jobs":[],"events":[],"docs":[],"drafts":[],"name":""}',
    updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE careeros_user_files (
    user_id text NOT NULL REFERENCES careeros_users(id),
    digest text NOT NULL CHECK (digest ~ '^[a-f0-9]{64}$'),
    format text NOT NULL CHECK (format IN ('PDF','DOC','DOCX','PNG','JPG')),
    size_bytes integer NOT NULL CHECK (size_bytes BETWEEN 1 AND 5242880),
    expires_at timestamptz DEFAULT now() + interval '7 days',
    PRIMARY KEY(user_id, digest)
);
CREATE INDEX careeros_file_expiry ON careeros_user_files(expires_at) WHERE expires_at IS NOT NULL;

CREATE TABLE careeros_signin_links (
    token_hash bytea PRIMARY KEY,
    email text NOT NULL,
    expires_at timestamptz NOT NULL DEFAULT now() + interval '15 minutes'
);
CREATE INDEX careeros_link_expiry ON careeros_signin_links(expires_at);
CREATE INDEX careeros_link_email ON careeros_signin_links(email);
