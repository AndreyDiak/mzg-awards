import React from "react";
import "./profiles.css";

export const profileUrl = filename => `/api/profiles/${encodeURIComponent(filename)}`;

// Square portrait windows shared by the picker and all avatar sizes.
const portraitCrops = {
  "varya.png": [1364, 2048, 250, 0, 1000],
  "dima.png": [274, 776, 0, 0, 210],
  "Софа.png": [1536, 2048, 460, 780, 520],
  "anton.png": [800, 1200, 250, 15, 450],
  "egor.png": [800, 1200, 85, 10, 570],
};
export function profileCropStyle(filename) {
  const crop = portraitCrops[filename];
  if (!crop) return undefined;
  const [width, height, x, y, size] = crop;
  return {
    position: "absolute", inset: "auto", objectFit: "fill",
    width: `${width / size * 100}%`, height: `${height / size * 100}%`,
    left: `${-x / size * 100}%`, top: `${-y / size * 100}%`,
    maxWidth: "none", borderRadius: 0,
  };
}

export function Avatar({ person, className = "avatar" }) {
  return <span className={`${className} profile-avatar`} aria-hidden="true">
    <span>{person.name.slice(0, 1)}</span>
    {person.avatar && <img key={person.avatar} src={profileUrl(person.avatar)} style={profileCropStyle(person.avatar)} alt="" decoding="async" draggable={false}
      onError={event => { event.currentTarget.hidden = true; }} />}
  </span>;
}
