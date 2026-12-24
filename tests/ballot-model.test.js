import { test } from "node:test";
import assert from "node:assert/strict";
import { canSubmitRanking, emptyRanking, placeCandidate, restoreRanking } from "../src/ballot-model.js";

test("place, replace, swap and return candidates without duplicates", () => {
  let slots = placeCandidate(emptyRanking(), 11, 0);
  slots = placeCandidate(slots, 22, 1);
  slots = placeCandidate(slots, 33, 2);
  assert.deepEqual(slots, [11, 22, 33]);
  assert.deepEqual(placeCandidate(slots, 11, 2), [33, 22, 11]);
  assert.deepEqual(placeCandidate(slots, 44, 1), [11, 44, 33]);
  assert.deepEqual(placeCandidate(slots, 22, null), [11, 33, null]);
  assert.deepEqual(placeCandidate(slots, 11, null), [22, 33, null]);
  assert.deepEqual(slots, [11, 22, 33]);
});

test("only three different favorites can be submitted", () => {
  assert.equal(canSubmitRanking(emptyRanking()), false);
  assert.equal(canSubmitRanking([1, 2, 3]), true);
  for (const slots of [[1, null, null], [1, 2, null], [null, 2, null], [1, null, 3], [null, 2, 3], [1, 1, 2], [1, 2]]) assert.equal(canSubmitRanking(slots), false);
});
test("phone draft survives reopening and drops stale or repeated candidates", () => {
  const people = [1, 2, 3].map(id => ({ id }));
  assert.deepEqual(restoreRanking('[3,1,2]', people), [3, 1, 2]);
  assert.deepEqual(restoreRanking('[1,1,99]', people), [1, null, null]);
  assert.deepEqual(restoreRanking('[2,1,3]', people.filter(person => person.id !== 1)), [2, null, 3]);
  for (const raw of [null, '{}', 'invalid', '[1,2]']) assert.deepEqual(restoreRanking(raw, people), emptyRanking());
});
