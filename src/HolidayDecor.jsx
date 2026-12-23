import React, { useId } from "react";
import "./garland-lights.css";
import { MemoryBackdrop, usePhotoMemories } from "./PhotoMemories.jsx";
import "./photo-memories.css";
import "./login-festive.css";

export function HolidayDecor() {
  const memories = usePhotoMemories(true);
  return <MemoryBackdrop memories={memories}/>;
}

export function LoginDecor() {
  return <div className="login-decor" aria-hidden="true">
    <svg className="login-tinsel" viewBox="0 0 600 64" preserveAspectRatio="none" fill="none">
      <path d="M-10 15 Q150 40 300 25 T610 15" stroke="#153f36" strokeWidth="12" strokeLinecap="round" />
      {Array.from({ length: 112 }, (_, index) => {
        const x = index * 5.4;
        const y = 16 + Math.sin(x / 600 * Math.PI) * 11;
        const lean = index % 2 ? 6 : -6;
        const length = 8 + index * 7 % 12;
        return <path key={index} d={`M${x} ${y}l${lean} -${length}M${x} ${y}l${-lean} ${length + 2}`}
          stroke={['#6fae94', '#a8cfb4', '#335f4b', '#d2bd7c', '#568c78', '#d5ddd1'][index % 6]} strokeWidth="2" strokeLinecap="round" />;
      })}
      <path d="M0 16 Q150 40 300 25 T600 16" stroke="#e8c98a" strokeWidth="1" strokeDasharray="1 13" strokeLinecap="round" />
    </svg>
    {['berry', 'gold', 'violet'].map((color, index) => <span key={color} className={`login-bauble bauble-${color}`} style={{ "--bauble-index": index }}>
      <span className="login-bauble-string" /><span className="login-bauble-cap" />
      <span className="login-bauble-ball"><svg viewBox="0 0 64 64" fill="none"><path d="M32 10v44M13 21l38 22M13 43l38-22M25 15l7 7 7-7M25 49l7-7 7 7M14 30l10-3-1-10M50 34l-10 3 1 10M14 34l10 3-1 10M50 30l-10-3 1-10" /></svg></span>
    </span>)}
  </div>;
}

export function HolidayTree() {
  return <div className="holiday-scene" aria-hidden="true">
    <span className="scene-snow snow-one">❄</span><span className="scene-snow snow-two">✧</span>
    <div className="paper-tree"><span className="tree-star">✦</span><i/><i/><i/><b/>
      <span className="tree-bauble b1"/><span className="tree-bauble b2"/><span className="tree-bauble b3"/><span className="tree-bauble b4"/>
    </div>
    <div className="gift gift-pink"/><div className="gift gift-blue"/>
    <span className="scene-caption">Время зажигать звёзды</span>
  </div>;
}

export function FestiveGarland() {
  const strandId=useId();
  const phase=[...strandId].reduce((sum,char)=>sum+char.charCodeAt(0),0)%19;
  return <div className="festive-garland" aria-hidden="true">
    <svg viewBox="0 0 1000 50" preserveAspectRatio="none"><path d="M-10 8 Q250 42 500 14 Q750 42 1010 8" /></svg>
    {Array.from({ length: 18 }, (_, i) => <span className={'festive-bulb bulb-color-' + (i % 3)} key={i} style={{ left: ((i + .5) / 18 * 100) + '%', top: (.4 + Math.sin((i + .5) / 18 * Math.PI * 2) ** 2 * .7) + 'rem', '--bulb-color-duration': (14+(i%5)*1.4)+'s', '--bulb-color-delay': (-phase-i*1.7)+'s', '--bulb-glow-duration': (3.5+(i%4)*.7)+'s', '--bulb-glow-delay': (-phase*.4-i*.65)+'s' }} />)}
  </div>;
}

