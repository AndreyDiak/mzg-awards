import { test } from 'node:test';
import assert from 'node:assert/strict';
import { assignAwards } from '../server/assignment.js';
function event(matrix) {
  const nominations = matrix.map((_, i) => ({ id: i + 1 }));
  const participants = matrix[0].map((_, i) => ({ id: i + 101 }));
  const results = matrix.flatMap((row, i) => row.map((points, j) => ({ nomination_id: i + 1, candidate_id: j + 101, points })));
  return [nominations, participants, results];
}
test('maximizes total support rather than greedily awarding the first nomination', () => {
  const result = assignAwards(...event([[10, 9], [9, 0]]));
  assert.equal(result.totalScore, 18);
  assert.deepEqual(result.awards.map(a => a.userId), [102, 101]);
});
test('a local tie uses the assignment with the greatest global total', () => {
  const result = assignAwards(...event([[7, 7], [8, 1]]));
  assert.equal(result.totalScore, 15);
  assert.deepEqual(result.awards.map(a => a.userId), [102, 101]);
});
test('equal optima and zero points are stable even if input rows are reordered', () => {
  const args = event([[0, 0, 0], [0, 0, 0]]);
  const first = assignAwards(...args);
  assert.deepEqual(assignAwards(args[0].toReversed(), args[1].toReversed(), args[2].toReversed()), first);
  assert.deepEqual(first.awards.map(a => a.userId), [101, 102]);
});
test('agrees with exhaustive search for small matrices', () => {
  for (let trial = 0; trial < 20; trial++) {
    const matrix = Array.from({length: 4}, (_, i) => Array.from({length: 5}, (_, j) => (trial * 11 + i * 7 + j * 13 + i * j * 3) % 17));
    function brute(row, used) {
      if (row === matrix.length) return 0;
      return Math.max(...matrix[row].map((score, p) => used.includes(p) ? -Infinity : score + brute(row + 1, [...used, p])));
    }
    const result = assignAwards(...event(matrix));
    assert.equal(result.totalScore, brute(0, []));
    assert.equal(new Set(result.awards.map(a => a.userId)).size, matrix.length);
  }
});
test('handles the full 15-person event and rejects insufficient participants', () => {
  const matrix = Array.from({length:15}, (_,i) => Array.from({length:15}, (_,j) => i===j ? 15 : 1));
  const result = assignAwards(...event(matrix));
  assert.equal(result.totalScore, 225);
  assert.equal(new Set(result.awards.map(a => a.userId)).size, 15);
  assert.throws(() => assignAwards(...event([[1], [1]])), /не меньше участников/);
});
