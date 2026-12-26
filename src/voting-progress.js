export function voterVoteStatus(user, nominationCount) {
  const count = Math.max(0, Number(user?.votes_count) || 0);
  if (nominationCount <= 0) return { state: "waiting", count: 0, total: 0 };
  const total = nominationCount;
  if (count >= total) return { state: "complete", count: total, total };
  if (count > 0) return { state: "partial", count, total };
  return { state: "not-started", count: 0, total };
}

export function votingProgress(participants, nominationCount) {
  const voters = participants.filter(user => user.role !== "root");
  let completed = 0;
  let partial = 0;
  for (const user of voters) {
    const { state } = voterVoteStatus(user, nominationCount);
    if (state === "complete") completed++;
    else if (state === "partial") partial++;
  }
  const total = voters.length;
  const started = completed + partial;
  return { total, completed, partial, started, notStarted: total - started };
}
