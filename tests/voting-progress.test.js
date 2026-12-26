import { test } from "node:test";
import assert from "node:assert/strict";
import { voterVoteStatus, votingProgress } from "../src/voting-progress.js";

test("статус участника учитывает все номинации", () => {
  assert.equal(voterVoteStatus({ votes_count: 0 }, 15).state, "not-started");
  assert.deepEqual(voterVoteStatus({ votes_count: 3 }, 15), { state: "partial", count: 3, total: 15 });
  assert.deepEqual(voterVoteStatus({ votes_count: 15 }, 15), { state: "complete", count: 15, total: 15 });
  assert.equal(voterVoteStatus({ votes_count: 20 }, 15).state, "complete");
  assert.deepEqual(voterVoteStatus({ votes_count: 5 }, 0), { state: "waiting", count: 0, total: 0 });
});

test("ход голосования считает завершивших, частичных и не начавших", () => {
  const users = [
    { id: 1, role: "root", votes_count: 0 },
    { id: 2, role: "voter", votes_count: 2 },
    { id: 3, role: "voter", votes_count: 1 },
    { id: 4, role: "voter", votes_count: 0 },
  ];
  assert.deepEqual(votingProgress(users, 2), {
    total: 3, completed: 1, partial: 1, started: 2, notStarted: 1,
  });
  assert.deepEqual(votingProgress(users, 0), {
    total: 3, completed: 0, partial: 0, started: 0, notStarted: 3,
  });
  assert.deepEqual(votingProgress([{ id: 1, role: "root", votes_count: 0 }], 2), {
    total: 0, completed: 0, partial: 0, started: 0, notStarted: 0,
  });
});
