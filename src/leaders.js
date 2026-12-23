export function nominationLeaders(results, nominationId) {
  const ranked = results.filter(row => row.nomination_id === nominationId && row.points > 0)
    .sort((a, b) => b.points - a.points || a.candidate_id - b.candidate_id);
  return ranked.slice(0, 3).map(person => ({
    ...person,
    place: ranked.findIndex(row => row.points === person.points) + 1,
  }));
}
