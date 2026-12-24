ALTER TABLE users ADD COLUMN vote_reset_used boolean NOT NULL DEFAULT false;

-- Resetting the last ballot must not reopen participant/nomination editing.
ALTER TABLE event_settings ADD COLUMN catalog_locked boolean NOT NULL DEFAULT false;
UPDATE event_settings SET catalog_locked = EXISTS (SELECT 1 FROM votes) WHERE id = 1;
