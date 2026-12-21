CREATE TABLE users (
  id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  login varchar(32) NOT NULL UNIQUE CHECK (login = lower(login)),
  name varchar(80) NOT NULL,
  password_hash text NOT NULL,
  role text NOT NULL CHECK (role IN ('root', 'voter')),
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (role <> 'root' OR active)
);
CREATE UNIQUE INDEX one_root ON users (role) WHERE role = 'root';

CREATE TABLE sessions (
  token_hash text PRIMARY KEY,
  user_id integer NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at timestamptz NOT NULL
);
CREATE INDEX sessions_expiry ON sessions(expires_at);

CREATE TABLE event_settings (
  id integer PRIMARY KEY CHECK (id = 1),
  voting_open boolean NOT NULL DEFAULT false
);
INSERT INTO event_settings(id) VALUES (1);

CREATE TABLE nominations (
  id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  title varchar(120) NOT NULL,
  description varchar(1000) NOT NULL DEFAULT ''
);
CREATE TABLE candidates (
  id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  nomination_id integer NOT NULL REFERENCES nominations(id),
  name varchar(120) NOT NULL,
  UNIQUE (id, nomination_id),
  UNIQUE (nomination_id, name)
);
CREATE TABLE votes (
  user_id integer NOT NULL REFERENCES users(id),
  nomination_id integer NOT NULL REFERENCES nominations(id),
  candidate_id integer NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, nomination_id),
  FOREIGN KEY (candidate_id, nomination_id) REFERENCES candidates(id, nomination_id)
);
