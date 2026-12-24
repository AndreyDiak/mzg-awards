import React, { useEffect, useRef } from "react";
import { Avatar } from "./Avatar.jsx";
import "./profile-page.css";

export function ProfilePage({ state, busy, onLogout, onResetVotes, snowEnabled, onSnowChange }) {
  const heading = useRef(null);
  const nominationIds = new Set(state.nominations.map(nomination => nomination.id));
  const completed = new Set(state.votes.filter(vote => nominationIds.has(vote.nomination_id)).map(vote => vote.nomination_id)).size;
  const total = nominationIds.size;
  const progress = total ? completed / total * 100 : 0;
  useEffect(() => {
    heading.current?.focus({ preventScroll: true });
    window.scrollTo(0, 0);
  }, []);
  return <section className="profile-page" aria-labelledby="profile-title">
    <a className="profile-back" href="#">← {state.user.role === "root" ? "В панель" : "К номинациям"}</a>
    <div className="panel profile-panel">
      <Avatar person={state.user} className="profile-page-avatar" />
      <h1 id="profile-title" ref={heading} tabIndex={-1}>{state.user.name}</h1>
      <p className="profile-login">@{state.user.login}</p>
      {state.user.role === "voter" && <div className="profile-progress">
        <div className="profile-progress-heading"><h2>Твои голоса</h2><strong>{completed} <span>/ {total}</span></strong></div>
        <div className="profile-progress-slider" style={{ "--progress": `${progress}%` }}>
          <progress value={completed} max={Math.max(total, 1)} aria-label={`Проголосовано в ${completed} из ${total} номинаций`} />
          <span className="profile-progress-thumb" aria-hidden="true" />
        </div>
      </div>}
      {state.user.role === "voter" && <div className="profile-reset-section">
        <button type="button" className="secondary profile-reset" disabled={busy || state.voteResetUsed || completed === 0}
          onClick={() => {
            if (window.confirm("Отменить все свои голоса и начать заново? Это можно сделать только один раз. После повторного голосования отменить выбор уже не получится.")) onResetVotes();
          }}>Отменить все голоса</button>
        <p>{state.voteResetUsed ? "Повторное голосование уже использовано." : "Можно начать голосование заново один раз."}</p>
      </div>}
      <div className="profile-snow-setting">
        <span id="profile-snow-label">Падающий снег</span>
        <button type="button" className="profile-snow-toggle" role="switch" aria-checked={snowEnabled}
          aria-labelledby="profile-snow-label" onClick={() => onSnowChange(!snowEnabled)}>
          <span aria-hidden="true" />
        </button>
      </div>
      <button type="button" className="secondary profile-logout" disabled={busy} onClick={onLogout}>
        {busy ? "Выходим…" : "Выйти"}
      </button>
    </div>
  </section>;
}
