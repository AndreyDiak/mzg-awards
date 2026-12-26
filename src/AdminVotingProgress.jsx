import React from "react";
import { votingProgress } from "./voting-progress.js";
import "./voting-progress.css";

export function AdminVotingProgress({ users, nominationCount }) {
  const progress = votingProgress(users, nominationCount);
  const { total, completed, partial, started, notStarted } = progress;
  let details;
  if (!nominationCount) details = "Добавь номинации, чтобы открыть голосование.";
  else if (!total) details = "Добавь участников, чтобы начать голосование.";
  else if (!started) details = "Пока никто не начал голосовать.";
  else if (completed === total) details = "Все участники завершили голосование.";
  else {
    const parts = [];
    if (partial) parts.push(`начали, но не завершили: ${partial}`);
    if (notStarted) parts.push(`ещё не голосовали: ${notStarted}`);
    details = parts.join(" · ") + ".";
  }
  return (
    <section className="panel admin-voting-progress" aria-label="Ход голосования">
      <div>
        <span className="eyebrow">ХОД ГОЛОСОВАНИЯ</span>
        <h2>Проголосовали <strong>{completed} из {total}</strong></h2>
        <p>{details}</p>
      </div>
      <div className="admin-voting-progress-meter">
        <progress value={completed} max={Math.max(total, 1)}
          aria-label={`Завершили голосование: ${completed} из ${total}`} />
        <span>{completed} / {total}</span>
      </div>
    </section>
  );
}
