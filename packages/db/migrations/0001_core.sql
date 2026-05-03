CREATE EXTENSION IF NOT EXISTS vector;

CREATE TABLE guilds (
  id text PRIMARY KEY,
  discord_guild_id text NOT NULL UNIQUE,
  name text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE users (
  id text PRIMARY KEY,
  discord_user_id text NOT NULL UNIQUE,
  display_name text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE roles (
  id text PRIMARY KEY,
  name text NOT NULL UNIQUE
);

CREATE TABLE user_roles (
  user_id text NOT NULL REFERENCES users(id),
  role_id text NOT NULL REFERENCES roles(id),
  guild_id text NOT NULL REFERENCES guilds(id),
  PRIMARY KEY (user_id, role_id, guild_id)
);

CREATE TABLE oauth_connections (
  id text PRIMARY KEY,
  user_id text NOT NULL REFERENCES users(id),
  provider text NOT NULL,
  provider_account_email text,
  scopes text[] NOT NULL DEFAULT '{}',
  vault_key_ref text NOT NULL,
  status text NOT NULL,
  expires_at timestamptz,
  revoked_at timestamptz,
  last_refresh_error text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE policy_versions (
  id text PRIMARY KEY,
  guild_id text NOT NULL REFERENCES guilds(id),
  version integer NOT NULL,
  config_json jsonb NOT NULL,
  created_by text NOT NULL REFERENCES users(id),
  approved_by text REFERENCES users(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (guild_id, version)
);

CREATE TABLE actions (
  id text PRIMARY KEY,
  guild_id text NOT NULL REFERENCES guilds(id),
  requester_id text NOT NULL REFERENCES users(id),
  tool text NOT NULL,
  kind text NOT NULL,
  risk text NOT NULL CHECK (risk IN ('read', 'low', 'medium', 'high')),
  status text NOT NULL,
  subject_json jsonb NOT NULL,
  idempotency_key text NOT NULL,
  policy_version_id text REFERENCES policy_versions(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (guild_id, idempotency_key)
);

CREATE TABLE approvals (
  id text PRIMARY KEY,
  action_id text NOT NULL REFERENCES actions(id),
  approver_id text NOT NULL REFERENCES users(id),
  status text NOT NULL CHECK (status IN ('approved', 'rejected')),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (action_id, approver_id)
);

CREATE TABLE policy_decisions (
  id text PRIMARY KEY,
  action_id text NOT NULL REFERENCES actions(id),
  policy_version_id text REFERENCES policy_versions(id),
  computed_risk text NOT NULL,
  decision text NOT NULL,
  reason_codes_json jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE audit_events (
  id text PRIMARY KEY,
  action_id text REFERENCES actions(id),
  actor_id text REFERENCES users(id),
  event_type text NOT NULL,
  result text NOT NULL,
  metadata_json jsonb NOT NULL DEFAULT '{}',
  previous_hash text,
  event_hash text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE outbox_events (
  id text PRIMARY KEY,
  action_id text NOT NULL REFERENCES actions(id),
  provider text NOT NULL,
  payload_json jsonb NOT NULL,
  status text NOT NULL,
  attempts integer NOT NULL DEFAULT 0,
  next_attempt_at timestamptz NOT NULL DEFAULT now(),
  locked_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE provider_executions (
  id text PRIMARY KEY,
  action_id text NOT NULL REFERENCES actions(id),
  provider text NOT NULL,
  provider_resource_id text,
  provider_etag text,
  status text NOT NULL,
  last_error text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (provider, provider_resource_id)
);

CREATE TABLE retrieval_documents (
  id text PRIMARY KEY,
  guild_id text NOT NULL REFERENCES guilds(id),
  source_type text NOT NULL,
  source_id text NOT NULL,
  channel_id text,
  visibility text NOT NULL,
  acl_hash text NOT NULL,
  embedding vector(1536),
  body_summary text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX retrieval_documents_scope_idx
  ON retrieval_documents (guild_id, channel_id, acl_hash);
