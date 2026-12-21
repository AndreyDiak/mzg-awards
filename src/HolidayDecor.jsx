import React, { useId } from "react";
import "./garland-lights.css";
import { MemoryBackdrop, usePhotoMemories } from "./PhotoMemories.jsx";
import "./photo-memories.css";

export function HolidayDecor() {
  const memories = usePhotoMemories(true);
  return <><MemoryBackdrop memories={memories}/><div className="holiday-decor" aria-hidden="true">
    <div className="snowfall">{Array.from({length:18},(_,i)=><span key={i} style={{left:`${(i*37)%100}%`,top:`${(i*19)%100}%`,fontSize:`${12+(i%4)*8}px`,animationDelay:`-${i*1.7}s`}}>{i%3?'❄':'✧'}</span>)}</div>
  </div></>;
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

