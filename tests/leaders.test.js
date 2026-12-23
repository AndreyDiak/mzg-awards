import { test } from "node:test";
import assert from "node:assert/strict";
import { nominationLeaders } from "../src/leaders.js";

const person = (id, points, nomination = 1) => ({ candidate_id: id, nomination_id: nomination, points, name: `Участник ${id}`, avatar: `${id}.png` });
test("тройка показывает лидеров нужной номинации с фото, без нулевых баллов", () => {
  const results = [person(1, 2), person(2, 0), person(3, 5), person(4, 1), person(5, 3), person(6, 20, 2)];
  assert.deepEqual(nominationLeaders(results, 1), [
    { ...person(3, 5), place: 1 }, { ...person(5, 3), place: 2 }, { ...person(1, 2), place: 3 },
  ]);
  assert.equal(results[0].candidate_id, 1);
  assert.deepEqual(nominationLeaders([person(1, 0)], 1), []);
  assert.deepEqual(nominationLeaders([], 1), []);
});
test("при равенстве баллов лидеры делят место", () => {
  assert.deepEqual(nominationLeaders([person(4, 2), person(2, 5), person(1, 5)], 1).map(row => [row.candidate_id, row.place]), [[1, 1], [2, 1], [4, 3]]);
});
test("места определяются баллами, даже когда число упоминаний больше у другого участника", () => {
  const results = [{ ...person(1, 10), votes: 2 }, { ...person(2, 6), votes: 3 }];
  assert.deepEqual(nominationLeaders(results, 1).map(row => row.candidate_id), [1, 2]);
});
