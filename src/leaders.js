export function nominationLeaders(results, nominationId) {
  const ranked = results.filter(row => row.nomination_id === nominationId && row.votes > 0)
    .sort((a, b) => b.votes - a.votes || a.candidate_id - b.candidate_id);
  return ranked.slice(0, 3).map(person => ({
    ...person,
    place: ranked.findIndex(row => row.votes === person.votes) + 1,
  }));
}
