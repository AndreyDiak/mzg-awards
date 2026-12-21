import React from "react";
import "./profiles.css";

export const profileUrl = filename => `/api/profiles/${encodeURIComponent(filename)}`;

export function Avatar({ person, className = "avatar" }) {
  return <span className={`${className} profile-avatar`} aria-hidden="true">
    <span>{person.name.slice(0, 1)}</span>
    {person.avatar && <img key={person.avatar} src={profileUrl(person.avatar)} alt="" decoding="async"
      onError={event => { event.currentTarget.hidden = true; }} />}
  </span>;
}
