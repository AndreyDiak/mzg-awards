import React, { useEffect, useRef } from "react";
import { Avatar } from "./Avatar.jsx";

export function WinnerPreview({ data, onClose }) {
  const dialog = useRef(null);
  useEffect(() => { dialog.current.showModal(); }, []);
  return <dialog ref={dialog} className="panel modal winner-preview" aria-labelledby="winner-preview-title"
    onCancel={event => { event.preventDefault(); onClose(); }}>
    <div className="card-top"><h2 id="winner-preview-title">Проверить победителей</h2><button className="secondary" onClick={onClose} aria-label="Закрыть список победителей">✕</button></div>
    <p>Одна награда на человека · общая сумма: {data.totalScore} голосов.</p>
    {!data.complete && <p className="help">Ещё не все проголосовали. Результаты могут измениться.</p>}
    <ul className="winner-preview-list">{data.awards.map(award => {
      const nomination = data.nominations.find(n => n.id === award.nominationId);
      const person = data.participants.find(p => p.id === award.userId);
      return <li key={award.nominationId}><strong>{nomination.title}</strong><span className="result-person"><Avatar person={person}/>{person.name}</span><small>{award.score} гол.</small></li>;
    })}</ul>
  </dialog>;
}
