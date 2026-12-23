-- Existing single votes become first-place choices (5 points).
-- Keep one immutable ballot per voter and nomination.
ALTER TABLE votes
  ADD COLUMN second_candidate_id integer REFERENCES users(id),
  ADD COLUMN third_candidate_id integer REFERENCES users(id),
  ADD CONSTRAINT votes_contiguous_ranking CHECK (third_candidate_id IS NULL OR second_candidate_id IS NOT NULL),
  ADD CONSTRAINT votes_distinct_ranking CHECK (
    candidate_id IS DISTINCT FROM second_candidate_id
    AND candidate_id IS DISTINCT FROM third_candidate_id
    AND (second_candidate_id IS NULL OR second_candidate_id IS DISTINCT FROM third_candidate_id)
  );
