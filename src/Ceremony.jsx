import React, { useEffect, useRef, useState } from "react";
import { Avatar } from "./Avatar.jsx";
import "./ceremony.css";

const COLORS = ['#ad4760','#cbaa59','#4b8c83','#9c729c','#6d899c','#b36a4e','#708a58','#c19d50'];
function WinterTree(){
 return <svg className="show-tree-art" viewBox="0 0 1000 900" preserveAspectRatio="none" fill="none" aria-hidden="true">
 <defs>
  <linearGradient id="pine" x1="300" y1="100" x2="670" y2="800" gradientUnits="userSpaceOnUse"><stop stopColor="#527b60"/><stop offset=".48" stopColor="#1d493a"/><stop offset="1" stopColor="#0b2825"/></linearGradient>
  <linearGradient id="pine-front"><stop stopColor="#668c63"/><stop offset=".5" stopColor="#315b43"/><stop offset="1" stopColor="#173b31"/></linearGradient>
  <linearGradient id="star-gold" x2="1" y2="1"><stop stopColor="#fff5bd"/><stop offset=".5" stopColor="#d6ae5b"/><stop offset="1" stopColor="#8c6637"/></linearGradient>
  <radialGradient id="tree-halo"><stop stopColor="#c8a55a" stopOpacity=".18"/><stop offset="1" stopColor="#c8a55a" stopOpacity="0"/></radialGradient>
  <filter id="tree-shadow" x="-30%" y="-30%" width="160%" height="170%"><feDropShadow dx="0" dy="18" stdDeviation="15" floodColor="#000" floodOpacity=".5"/></filter>
 </defs>
 <ellipse cx="500" cy="470" rx="380" ry="410" fill="url(#tree-halo)"/>
 <ellipse cx="500" cy="865" rx="270" ry="22" fill="#000" opacity=".28"/>
 <path d="M480 760H520L531 859H467Z" fill="#5f4531"/>
 <g filter="url(#tree-shadow)">
 {[0,1,2,3,4,5].map(i=>{const y=104+i*102,w=72+i*42;return <g key={i}>
  <path d={`M500 ${y} Q${500-w*.38} ${y+83} ${500-w} ${y+175} Q${500-w*.65} ${y+169} ${500-w*.66} ${y+183} Q500 ${y+215} ${500+w*.68} ${y+184} L${500+w} ${y+175} Q${500+w*.35} ${y+74} 500 ${y}Z`} fill="url(#pine)"/>
  <path d={`M500 ${y+12} Q${500-w*.35} ${y+95} ${500-w+8} ${y+171} Q500 ${y+202} ${500+w-12} ${y+173} Q${500+w*.4} ${y+132} 500 ${y+12}Z`} fill="url(#pine-front)" opacity=".75"/>
  <path d={`M${500-w+12} ${y+169} Q500 ${y+199} ${500+w-12} ${y+172}`} stroke="#a8b48a" strokeOpacity=".3" strokeWidth="2"/>
 </g>;})}
 </g>
 <g stroke="#91ac7d" strokeOpacity=".21" strokeWidth="1.5">{Array.from({length:110},(_,i)=>{const y=160+(i*53%600),spread=(y-80)*.38,x=500+(((i*97)%201)-100)/100*spread;return <path key={i} d={`M${x} ${y}l-9 18m9-18 8 19`}/>;})}</g>
 <g stroke="#d7b76c" strokeOpacity=".6" strokeWidth="2">{[0,1,2,3,4].map(i=><path key={i} d={`M${440-i*39} ${210+i*126} Q500 ${285+i*126} ${558+i*40} ${210+i*126}`}/>)}</g>
 {Array.from({length:54},(_,i)=>{const row=i%5,j=Math.floor(i/5),t=j/10,x=440-row*39+(118+row*79)*t,y=210+row*126+Math.sin(t*Math.PI)*37;return <g key={i} className="show-light" style={{'--twinkle':(i%7)*.4+'s'}}><circle cx={x} cy={y} r="12" fill={['#ffe2a0','#dfa6a3','#c8dba4'][i%3]} opacity=".09"/><circle cx={x} cy={y} r="3" fill={['#ffe4a8','#e9b9a2','#dfebb4'][i%3]}/></g>;})}
 <path className="show-tree-star" d="m500 36 13 30 33 3-25 23 7 33-28-17-28 17 7-33-25-23 33-3Z" fill="url(#star-gold)"/>
 <path d="m500 49 1 36 30-12-28 18 17 22-21-19-20 19 17-25-28-15 29 10Z" fill="#fff7cf" opacity=".55"/>
 </svg>;
}


export function Ceremony({ data, onClose }) {
  const [selected, setSelected] = useState(null);
  const [phase, setPhase] = useState("tree");
  const [opened, setOpened] = useState(() => new Set());
  const stage = useRef(null), action = useRef(null), lastBall = useRef(null);
  const item = data.awards.find(award => award.nominationId === selected);
  const nomination = data.nominations.find(n => n.id === selected);
  const winner = data.participants.find(person => person.id === item?.userId);
  const winnerResult = data.results.find(row => row.nomination_id === selected && row.candidate_id === item?.userId);
  const supporters = [0, 1, 2].map(rank => (item?.supporters?.[rank] ?? []).map(id =>
    data.participants.find(person => person.id === id) ?? { id, name: "Участник", avatar: null }));
  function back() { setSelected(null); setPhase("tree"); requestAnimationFrame(() => { stage.current?.scrollTo(0, 0); lastBall.current?.focus({ preventScroll: true }); }); }
  useEffect(() => {
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const siblings = [...stage.current.parentElement.children].filter(node => node !== stage.current);
    const priorInert = siblings.map(node => node.inert);
    siblings.forEach(node => { node.inert = true; });
    const focused = document.activeElement;
    stage.current?.focus();
    return () => {
      document.body.style.overflow = previous;
      siblings.forEach((node, i) => { node.inert = priorInert[i]; });
      focused?.focus();
    };
  }, []);
  useEffect(() => {
    if (phase !== "opening") return;
    const timer = setTimeout(() => { setOpened(old => new Set([...old, selected])); setPhase("winner"); }, 1400);
    return () => clearTimeout(timer);
  }, [phase, selected]);
  useEffect(() => { if (phase !== "tree") { stage.current?.scrollTo(0, 0); action.current?.focus({ preventScroll: true }); } }, [phase]);
  const complete = opened.size === data.awards.length;
  function keydown(event) {
    if (event.key === "Escape") { event.preventDefault(); phase === "tree" ? onClose() : back(); }
    if (event.code === "Space" && event.target === stage.current) {
      event.preventDefault();
      if (phase === "envelope") setPhase("opening");
      else if (phase === "winner") setPhase("stats");
      else if (phase === "stats") back();
    }
  }
  return <div className={"award-show mzg-ceremony phase-"+phase} ref={stage} tabIndex={-1}
    role="dialog" aria-modal="true" aria-label="Церемония МозгоОскар" onKeyDown={keydown}>
    <header className="show-toolbar"><button className="show-quiet" onClick={onClose}>← В панель</button>
      <span className="show-wordmark">МОЗГООСКАР · 2026</span>
      <button className="show-quiet" aria-label="Переключить полный экран" onClick={() => {
        if(document.fullscreenElement) document.exitFullscreen?.().catch(()=>{});
        else stage.current?.requestFullscreen?.().catch(()=>{});
      }}>⛶</button></header>
    <div className="show-status">{data.simulation ? (data.demoParticipants ? "РЕПЕТИЦИЯ · ТЕСТОВЫЕ УЧАСТНИКИ И ГОЛОСА" : "РЕПЕТИЦИЯ · СЛУЧАЙНЫЕ ГОЛОСА") : data.complete ? "ОФИЦИАЛЬНОЕ НАГРАЖДЕНИЕ" : "ОФИЦИАЛЬНЫЙ ПОКАЗ · ГОЛОСОВАНИЕ ЕЩЁ ИДЁТ"} · {new Date(data.capturedAt).toLocaleTimeString('ru-RU', {hour:'2-digit', minute:'2-digit'})}</div>
    {phase === "tree" ? <main className="show-tree-view">
      <div className="show-intro"><span className="show-kicker">ПРЕМИЯ МОЗГОМАНИИ</span><h1>{complete ? 'Все награды нашли своих.' : 'У каждого — свой момент.'}</h1></div>
      <div className="show-tree-canvas"><WinterTree/>
        {data.nominations.map((n,i) => {
          const given = opened.has(n.id), award = data.awards.find(a => a.nominationId === n.id);
          const person = data.participants.find(p => p.id === award?.userId);
          const row = Math.floor(i/2), count = Math.ceil(data.nominations.length/2);
          const side = i%2 ? 'right' : 'left';
          const y = 16 + row * (70/Math.max(1,count-1));
          const x = 50 + (i%2 ? 1 : -1)*(7+row*2.7);
          const mobileX = i%2 ? 54 : 38;
          return <button key={n.id} className={'show-bauble side-'+side+(given?' is-awarded':'')}
            style={{'--x':x+'%', '--mobile-x':mobileX+'%', '--y':y+'%', '--ball-color':COLORS[i%8], '--sway-delay':-(i*.6)+'s'}}
            disabled={!person} aria-label={'Открыть номинацию '+n.title} onClick={event => {
              lastBall.current=event.currentTarget; setSelected(n.id); setPhase(given?'winner':'envelope');
            }}><span className="show-bauble-string"/><span className="show-bauble-cap"/>
            <span className="show-bauble-sphere">{given ? <Avatar person={person} className="ceremony-portrait"/> : <span className="show-bauble-engraving">✦</span>}</span>
            <span className="show-bauble-label"><small>{given?'НАГРАДА ВРУЧЕНА':String(i+1).padStart(2,'0')}</small><strong>{n.title}</strong>{given&&<em>{person.name}</em>}</span>
          </button>;
        })}
      </div>
      <footer className="show-tree-footer"><span>Вручено {opened.size} из {data.awards.length}</span><div className="show-progress">{data.awards.map(a=><i key={a.nominationId} className={opened.has(a.nominationId)?'done':''}/>)}</div></footer>
    </main> : <main className="show-reveal-view" key={selected}>
      <button className="show-back show-quiet" onClick={back}>← К ёлке</button>
      <span className="show-kicker">НОМИНАЦИЯ ВЕЧЕРА</span><h1 className="show-award-title">{nomination?.title}</h1><p className="show-award-description">{nomination?.description}</p>
      {phase==='envelope'||phase==='opening' ? <div className={'show-envelope-scene '+(phase==='opening'?'is-opening':'')}>
        <div className="show-envelope" aria-hidden="true"><div className="show-envelope-letter">МозгоОскар<span>Твой момент славы</span></div><div className="show-envelope-front"/><div className="show-envelope-flap"/><span className="show-envelope-seal">М</span></div>
        <p className="show-suspense">{phase==='opening'?'Этот момент настал…':'Одна награда. Одна легенда.'}</p>
        <button className="show-gold-button" ref={action} disabled={phase==='opening'} onClick={()=>setPhase('opening')}>{phase==='opening'?'Открываем конверт…':'И награду забирает…'}</button>
      </div> : <>
        <div className="show-winner-layout"><div className="show-winner-photo"><div className="show-photo-mount"><Avatar person={winner} className="ceremony-portrait"/></div><span className="show-photo-seal">✦</span></div>
          <div className="show-winner-copy"><span className="show-kicker">НАГРАДУ ЗАБИРАЕТ</span><h2>{winner?.name}</h2><p>{item?.score} б. в этой номинации</p>
          {phase==='winner'&&<button ref={action} className="show-gold-button" onClick={()=>setPhase('stats')}>Как голосовали ребята ↗</button>}</div></div>
        {phase==='stats'&&<section className="show-statistics" aria-label="На какие места ставили победителя">
          <div className="show-stat-tiles winner-rank-counts">{[0, 1, 2].map(rank => <div key={rank}>
            <strong>{winnerResult?.places?.[rank] ?? 0}</strong><span>{rank + 1} место</span>
          </div>)}</div>
          <section className="show-supporters" aria-labelledby="show-supporters-title">
            <h3 id="show-supporters-title">Кто был за тебя</h3>
            <div className="show-supporter-groups">{supporters.map((people, rank) => <section key={rank}
              className={`show-supporter-group rank-${rank + 1}`} aria-labelledby={`show-support-rank-${rank}`}>
              <div className="show-supporter-heading"><h4 id={`show-support-rank-${rank}`}>{rank + 1} место</h4></div>
              {people.length ? <ul>{people.map((person, index) => <li className="show-supporter" key={person.id}
                style={{ "--support-delay": `${index * .06}s` }}>
                <span className="show-supporter-photo"><Avatar person={person} className="supporter-avatar" /></span>
                <span>{person.name}</span>
              </li>)}</ul> : <p className="show-no-supporters">Нет голосов</p>}
            </section>)}</div>
          </section>
          <button ref={action} className="show-gold-button" onClick={back}>Повесить на ёлку ↗</button>
        </section>}
        <div className="show-confetti" aria-hidden="true">{Array.from({length:36},(_,i)=><i key={i} style={{'--left':(i*37%100)+'%', '--delay':(i%11*.09)+'s', '--confetti-color':COLORS[i%8]}}/>)}</div>
      </>}
    </main>}
  </div>;
}
