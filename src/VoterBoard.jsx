import { Avatar } from "./Avatar.jsx";
import React, { useEffect, useRef, useState } from "react";
import "./voter-cards.css";
import "./voter-depth.css";
import "./voter-ornaments.css";
import "./voter-volume.css";

function CardTinsel() {
 return <span className="card-tinsel" aria-hidden="true"><svg viewBox="0 0 300 36" preserveAspectRatio="none" fill="none">
  <path className="tinsel-core" d="M0 12Q75 18 150 12T300 12"/>
  {Array.from({length:72},(_,i)=>{
   const x=4+i*4.1, y=12+3*Math.sin(i*.22), lean=i%2?3:-3;
   const upper=6+(i*11)%8, lower=6+(i*5)%9;
   return <path key={i} className={'tinsel-strand '+(i%5===0?'tinsel-gold':i%3===0?'tinsel-light':'tinsel-green')} d={'M'+x+' '+y+'l'+lean+' -'+upper+'M'+x+' '+y+'l'+(-lean)+' '+lower}/>;
  })}
  {[22,72,126,185,239,281].map((x,i)=><circle className="tinsel-glint" key={x} cx={x} cy={8+(i*7)%13} r={i%2?.8:1}/>) }
 </svg></span>;
}

function NominationCard({ nomination, voted, closed, onSelect }) {
 const face=useRef(null), pointerFrame=useRef(0);
 useEffect(()=>()=>cancelAnimationFrame(pointerFrame.current),[]);
 function tilt(event){
  if(event.pointerType!=='mouse'||window.matchMedia('(prefers-reduced-motion: reduce)').matches)return;
  const rect=event.currentTarget.getBoundingClientRect();
  const x=Math.max(0,Math.min(1,(event.clientX-rect.left)/rect.width));
  const y=Math.max(0,Math.min(1,(event.clientY-rect.top)/rect.height));
  cancelAnimationFrame(pointerFrame.current);
  pointerFrame.current=requestAnimationFrame(()=>{
   if(!face.current)return;
   const style=face.current.parentElement.style;
   style.setProperty('--card-rx',((.5-y)*10+6).toFixed(2)+'deg');
   style.setProperty('--card-ry',((x-.5)*16).toFixed(2)+'deg');
   style.setProperty('--card-light-x',(x*100).toFixed(1)+'%');
   style.setProperty('--card-light-y',(y*100).toFixed(1)+'%');
   style.setProperty('--shadow-x',(.8+(x-.5)*.8).toFixed(2)+'rem');
   style.setProperty('--shadow-y',(1.2+(y-.5)*.6).toFixed(2)+'rem');
  });
 }
 function resetTilt(){
  cancelAnimationFrame(pointerFrame.current);
  for(const name of ['--card-rx','--card-ry','--card-light-x','--card-light-y','--shadow-x','--shadow-y'])face.current?.parentElement.style.removeProperty(name);
 }
 const action=voted?'Мой голос':closed?'Посмотреть кандидатов':'Проголосовать';
 return <div className="nomination-scene ticket-scene" onPointerMove={tilt} onPointerLeave={resetTilt} onPointerCancel={resetTilt}>
  <span className="ticket-string-lights" aria-hidden="true"><i/><i/></span>
  <span className="card-cast-shadow" aria-hidden="true"/>
  <button ref={face} className={'nomination-card photo-ticket square-tag'+(voted?' is-voted':'')+(nomination.title.length>38?' long-title':'')+(nomination.title.length>58?' very-long-title':'')+(nomination.description?' has-category':'')} onClick={()=>onSelect(nomination)} aria-label={action+' — '+nomination.title}>
   <span className="card-solid" aria-hidden="true"><span className="solid-back"/><span className="solid-edge solid-left"/><span className="solid-edge solid-right"/><span className="solid-edge solid-top"/><span className="solid-edge solid-bottom"/></span>
   <CardTinsel/>
   <span className={'card-ornament ornament-'+['berry','gold','pine','pearl'][(nomination.id-1)%4]} data-ornament-slot={(nomination.id*5+3)%8} aria-hidden="true">
    <span className="ornament-string"/><span className="ornament-loop"/><span className="ornament-cap"/>
    <span className="ornament-ball"><svg className="ornament-snowflake" viewBox="0 0 64 64" fill="none"><path d="M32 10v44M13 21l38 22M13 43l38-22M25 15l7 7 7-7M25 49l7-7 7 7M14 30l10-3-1-10M50 34l-10 3 1 10M14 34l10 3-1 10M50 30l-10-3 1-10"/></svg></span>
   </span>
   {nomination.description&&<span className="ticket-category">{nomination.description}</span>}
   {voted&&<span className="ticket-complete"><span aria-hidden="true">✓</span> Голос учтён</span>}
   <h3>{nomination.title}</h3>
   <span className="card-bottom">{action}</span>
  </button>
 </div>;
}

function CandidateDialog({ nomination, vote, busy, open, onClose, onChoose }) {
  const dialog = useRef(null);
  useEffect(() => { dialog.current.showModal(); }, []);
  return <dialog ref={dialog} className="panel modal candidate-dialog" aria-labelledby="candidate-title"
    onCancel={event => { event.preventDefault(); onClose(); }}>
    <div className="card-top"><span className="eyebrow">МОЗГОМАНИЯ · ТВОЙ ВЫБОР</span>
      <button type="button" className="secondary" onClick={onClose} aria-label="Закрыть выбор кандидата">✕</button></div>
    <h2 id="candidate-title">{nomination.title}</h2>
    {nomination.description && <p>{nomination.description}</p>}
    {vote ? <div className="voted"><span aria-hidden="true">✓</span> Твой голос: <strong>{nomination.candidates.find(candidate => candidate.id === vote.candidate_id)?.name}</strong></div>
      : <form onSubmit={event => {
        event.preventDefault();
        const candidate = nomination.candidates.find(candidate => candidate.id === Number(new FormData(event.currentTarget).get("candidate")));
        if (candidate) onChoose({ nomination, candidate });
      }}>
        <fieldset disabled={busy || !open}>
          <legend className="sr-only">Кандидаты: {nomination.title}</legend>
          {nomination.candidates.map(candidate => <label className="candidate-option" key={candidate.id}>
            <input type="radio" name="candidate" value={candidate.id} required/>
            <Avatar person={candidate} className="candidate-initial" /><span>{candidate.name}</span>
          </label>)}
          {nomination.candidates.length === 0 && <p>Кандидаты скоро появятся.</p>}
          <button disabled={busy || !open || !nomination.candidates.length}>{open ? "Отдать голос →" : "Голосование закрыто"}</button>
        </fieldset>
        <small className="help">Выбери одного кандидата. После подтверждения голос нельзя изменить.</small>
      </form>}
  </dialog>;
}

export function VoterBoard({ state, busy, onChoose }) {
  const [selectedId, setSelectedId] = useState(null);
  const selected = state.nominations.find(nomination => nomination.id === selectedId);
  return <section className="voting-board" aria-label="Новогодние номинации Мозгомании">
    <div className="nomination-grid">{state.nominations.map(nomination => <NominationCard key={nomination.id}
      nomination={nomination} voted={state.votes.some(vote => vote.nomination_id === nomination.id)}
      closed={!state.votingOpen} onSelect={() => setSelectedId(nomination.id)}/>)}</div>
    {selected && <CandidateDialog key={selected.id} nomination={selected}
      vote={state.votes.find(vote => vote.nomination_id === selected.id)} busy={busy} open={state.votingOpen}
      onClose={() => setSelectedId(null)} onChoose={choice => { setSelectedId(null); onChoose(choice); }}/>} 
  </section>;
}
