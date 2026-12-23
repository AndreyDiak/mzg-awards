import { RANK_LIMIT } from "../shared/voting-rules.js";

export const emptyRanking = () => Array(RANK_LIMIT).fill(null);

export function restoreRanking(raw, candidates) {
  try {
    const slots = JSON.parse(raw);
    if (!Array.isArray(slots) || slots.length !== RANK_LIMIT) return emptyRanking();
    const available = new Set(candidates.map(person => person.id));
    const seen = new Set();
    return slots.map(id => {
      if (!available.has(id) || seen.has(id)) return null;
      seen.add(id);
      return id;
    });
  } catch { return emptyRanking(); }
}

export function placeCandidate(slots, candidateId, target) {
  if (target !== null && (!Number.isInteger(target) || target < 0 || target >= RANK_LIMIT)) return slots;
  const next = [...slots];
  const from = next.indexOf(candidateId);
  if (target === null) {
    const remaining = next.filter(id => id !== null && id !== candidateId);
    return [...remaining, ...Array(RANK_LIMIT - remaining.length).fill(null)];
  }
  if (from === target) return slots;
  if (from !== -1) next[from] = next[target];
  next[target] = candidateId;
  return next;
}

export function canSubmitRanking(slots) {
  return slots.length === RANK_LIMIT && slots.every(id => id !== null) && new Set(slots).size === RANK_LIMIT;
}
