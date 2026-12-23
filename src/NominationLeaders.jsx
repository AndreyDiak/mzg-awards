import React from "react";
import { Avatar } from "./Avatar.jsx";
import { nominationLeaders } from "./leaders.js";
import "./nomination-leaders.css";

export function NominationLeaders({ results, nominationId }) {
  const leaders = nominationLeaders(results, nominationId);
  if (!leaders.length) return <p className="nomination-leaders-empty">Первые лидеры появятся после голосования.</p>;
  return <ol className="nomination-leaders" aria-label="Текущая тройка лидеров">
    {leaders.map(person => <li key={person.candidate_id} className={`leader-place-${person.place}`}>
      <span className="leader-portrait"><Avatar person={person} /><span className="leader-place" aria-label={`${person.place} место`}>{person.place}</span></span>
      <span className="leader-name">{person.name}<small className="leader-points">{person.points} б.</small></span>
    </li>)}
  </ol>;
}
