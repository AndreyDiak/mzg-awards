-- Candidate IDs now refer to participant accounts in every nomination.
-- Never reinterpret or discard votes from the previous model.
DO $$
BEGIN
  PERFORM id FROM event_settings WHERE id = 1 FOR UPDATE;
  IF (SELECT voting_open FROM event_settings WHERE id = 1)
     OR EXISTS (SELECT 1 FROM votes) THEN
    RAISE EXCEPTION 'Общий список участников можно установить только до первого голоса при закрытом голосовании.';
  END IF;
END $$;
ALTER TABLE votes DROP CONSTRAINT votes_candidate_id_nomination_id_fkey;
DROP TABLE candidates;
ALTER TABLE votes ADD CONSTRAINT votes_candidate_id_fkey
  FOREIGN KEY (candidate_id) REFERENCES users(id);
