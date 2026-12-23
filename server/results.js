import { RANK_POINTS } from "../shared/voting-rules.js";

// Both the live leaderboard and ceremony use exactly the same weighted tally.
export const resultsQuery = `
  WITH choices AS (
    SELECT v.nomination_id, choice.candidate_id, choice.rank,
      (ARRAY[${RANK_POINTS.join(",")}])[choice.rank::int] AS points
    FROM votes v
    CROSS JOIN LATERAL unnest(ARRAY[v.candidate_id, v.second_candidate_id, v.third_candidate_id])
      WITH ORDINALITY AS choice(candidate_id, rank)
    WHERE choice.candidate_id IS NOT NULL
  )
  SELECT n.id AS nomination_id, u.id AS candidate_id, u.name, u.avatar,
    count(c.candidate_id)::int AS votes, COALESCE(sum(c.points), 0)::int AS points,
    ARRAY[
      (count(*) FILTER (WHERE c.rank = 1))::int,
      (count(*) FILTER (WHERE c.rank = 2))::int,
      (count(*) FILTER (WHERE c.rank = 3))::int
    ] AS places
  FROM nominations n CROSS JOIN users u
  LEFT JOIN choices c ON c.candidate_id = u.id AND c.nomination_id = n.id
  WHERE u.role = 'voter'
  GROUP BY n.id, u.id ORDER BY n.id, points DESC, u.id
`;
