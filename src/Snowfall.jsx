import React, { useEffect, useState } from "react";
import "./snowfall.css";

const preferenceKey = "mzg-snowfall";

export function useSnowfallPreference() {
  const [enabled, setEnabled] = useState(() => {
    try {
      const saved = localStorage.getItem(preferenceKey);
      if (saved === "on" || saved === "off") return saved === "on";
    } catch { /* Local storage may be unavailable in private browsing. */ }
    return !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  });
  useEffect(() => {
    try { localStorage.setItem(preferenceKey, enabled ? "on" : "off"); }
    catch { /* The switch still works for the current session. */ }
  }, [enabled]);
  return [enabled, setEnabled];
}

export function Snowfall({ enabled }) {
  if (!enabled) return null;
  return <div className="global-snowfall" aria-hidden="true">{Array.from({ length: 42 }, (_, index) => <span key={index}
    style={{ left: `${(index * 37 + 3) % 100}%`, "--snow-size": `${2 + index % 4}px`,
      "--snow-drift": `${(index * 23 % 85) - 42}px`, "--snow-duration": `${12 + index * 7 % 14}s`,
      "--snow-delay": `${-index * 1.9}s`, "--snow-opacity": .3 + (index % 5) * .1 }} />)}</div>;
}
