// Exact maximum-weight assignment for the event's maximum of 15 participants.
// Sorted IDs make a completely equal optimum stable across repeated launches.
export function assignAwards(nominations, participants, results) {
  const people = [...participants].sort((a, b) => a.id - b.id);
  const categories = [...nominations].sort((a, b) => a.id - b.id);
  if (!categories.length || !people.length || people.length > 15 || categories.length > people.length)
    throw new Error('Для награждения нужны номинации и не меньше участников, чем номинаций (максимум 15 участников).');
  const points = new Map(results.map(row => [`${row.nomination_id}:${row.candidate_id}`, row.votes]));
  const scores = categories.map(n => people.map(p => points.get(`${n.id}:${p.id}`) ?? 0));
  if (scores.some(row => row.some(score => !Number.isSafeInteger(score) || score < 0)))
    throw new Error('Некорректное количество голосов.');
  const memo = new Map();
  function best(row, used) {
    if (row === categories.length) return 0;
    if (memo.has(used)) return memo.get(used);
    let score = -Infinity;
    for (let person = 0; person < people.length; person++) {
      if (!(used & (1 << person)))
        score = Math.max(score, scores[row][person] + best(row + 1, used | (1 << person)));
    }
    memo.set(used, score);
    return score;
  }
  const totalScore = best(0, 0), awards = [];
  let used = 0;
  categories.forEach((nomination, row) => {
    for (let person = 0; person < people.length; person++) {
      if (!(used & (1 << person)) && scores[row][person] + best(row + 1, used | (1 << person)) === best(row, used)) {
        awards.push({ nominationId: nomination.id, userId: people[person].id, score: scores[row][person] });
        used |= 1 << person;
        break;
      }
    }
  });
  return { awards, totalScore };
}
