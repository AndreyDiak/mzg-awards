import React, { useEffect, useRef, useState } from "react";
import { DndContext, MouseSensor, TouchSensor, KeyboardSensor, DragOverlay, useDraggable, useDroppable, useSensor, useSensors, pointerWithin, rectIntersection } from "@dnd-kit/core";
import { Avatar } from "./Avatar.jsx";
import { RANK_POINTS } from "../shared/voting-rules.js";
import { canSubmitRanking, emptyRanking, placeCandidate, restoreRanking } from "./ballot-model.js";
import "./ballot-page.css";

function PersonCard({ person, disabled, selected, onSelect }) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, isDragging } = useDraggable({ id: `person:${person.id}`, data: { candidateId: person.id }, disabled });
  return <div ref={setNodeRef} onMouseDown={disabled ? undefined : listeners?.onMouseDown}
    className={'ballot-person' + (selected ? ' selected' : '') + (disabled ? ' is-disabled' : '') + (isDragging ? ' in-flight' : '')}>
    <button type="button" className="ballot-person-select" disabled={disabled} onClick={() => onSelect(person.id)}
      aria-pressed={selected} aria-label={`Выбрать: ${person.name}`}>
      <Avatar person={person} className="ballot-portrait" /><strong>{person.name}</strong>
    </button>
    {!disabled && <button type="button" ref={setActivatorNodeRef} {...attributes}
      onTouchStart={listeners?.onTouchStart} onKeyDown={listeners?.onKeyDown}
      className="ballot-person-grip" aria-label={`Перетащить: ${person.name}`}>
      <svg viewBox="0 0 16 24" width="14" height="20" fill="currentColor" aria-hidden="true">
        {[5, 12, 19].map(y => <g key={y}><circle cx="4" cy={y} r="1.7" /><circle cx="12" cy={y} r="1.7" /></g>)}
      </svg>
    </button>}
  </div>;
}

function RankSlot({ index, person, disabled, selected, targeted, onSelect, onPlace, onRemove, onMove, occupiedRanks }) {
  const { setNodeRef, isOver } = useDroppable({ id: `rank:${index}`, data: { index }, disabled });
  return <li ref={setNodeRef} className={'ballot-rank-slot' + (isOver ? ' drop-hover' : '') + (targeted ? ' is-targeted' : '')}>
    <div className="ballot-rank-heading"><strong>{index + 1} место</strong><span>★ {RANK_POINTS[index]} {index === 0 ? 'баллов' : index === 1 ? 'балла' : 'балл'}</span></div>
    <div className="ballot-rank-content">
      {person ? <PersonCard person={person} disabled={disabled} selected={selected === person.id}
        onSelect={id => selected !== null && selected !== id ? onPlace(index) : onSelect(id)} />
        : <button type="button" className="ballot-empty-choice" disabled={disabled}
          onClick={() => onPlace(index)} aria-label={`Выбрать участника на ${index + 1} место`}>
          <span aria-hidden="true">+</span>
        </button>}
      {person && !disabled && <button type="button" className="ballot-remove" onClick={() => onRemove(person.id)} aria-label={`Убрать ${person.name} из фаворитов`}>×</button>}
    </div>
    {person && !disabled && <select className="ballot-rank-order" value={index}
      aria-label={`Место: ${person.name}`} onChange={event => onMove(Number(event.target.value))}>
      {RANK_POINTS.map((_, target) => <option key={target} value={target} disabled={!occupiedRanks[target]}>{target + 1} место</option>)}
    </select>}
  </li>;
}

function CandidatePool({ children, disabled }) {
  const { setNodeRef, isOver } = useDroppable({ id: "pool", disabled });
  return <div ref={setNodeRef} className={'ballot-casting' + (isOver ? ' drop-hover' : '')}>{children}</div>;
}

export function BallotPage({ nomination, voterId, vote, busy, open, onClose, onChoose }) {
  const heading = useRef(null);
  const pageRoot = useRef(null);
  const saveBar = useRef(null);
  const carousel = useRef(null);
  const [carouselEdges, setCarouselEdges] = useState({ start: true, end: true });
  const storageKey = `mzg:ranking:${voterId}:${nomination.id}`;
  const candidates = nomination.candidates.filter(candidate => candidate.id !== voterId);
  const [draft, setDraft] = useState(() => {
    try { return restoreRanking(localStorage.getItem(storageKey), candidates); }
    catch { return emptyRanking(); }
  });
  const [selected, setSelected] = useState(null);
  const [targetRank, setTargetRank] = useState(null);
  const [active, setActive] = useState(null);
  const [dragSize, setDragSize] = useState(null);
  const [message, setMessage] = useState("");
  const availableIds = new Set(candidates.map(candidate => candidate.id));
  const slots = vote ? emptyRanking().map((_, index) => vote.ranking[index] ?? null)
    : draft.map(id => availableIds.has(id) ? id : null);
  const disabled = busy || !open || Boolean(vote);
  const count = slots.filter(id => id !== null).length;
  const valid = canSubmitRanking(slots);
  const person = id => nomination.candidates.find(candidate => candidate.id === id);
  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 7 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 200, tolerance: 8 } }),
    useSensor(KeyboardSensor),
  );

  useEffect(() => {
    heading.current?.focus({ preventScroll: true });
    heading.current?.scrollIntoView({ block: "start" });
  }, []);
  useEffect(() => {
    const element = saveBar.current;
    const update = () => pageRoot.current?.style.setProperty("--ballot-save-height", `${Math.ceil(element.getBoundingClientRect().height)}px`);
    update();
    const observer = new ResizeObserver(update);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  useEffect(() => {
    try {
      if (vote) localStorage.removeItem(storageKey);
      else localStorage.setItem(storageKey, JSON.stringify(draft));
    } catch { /* Voting also works when local storage is unavailable. */ }
  }, [draft, vote, storageKey]);
  useEffect(() => {
    const element = carousel.current;
    const update = () => {
      const start = element.scrollLeft <= 2;
      const end = element.scrollLeft + element.clientWidth >= element.scrollWidth - 2;
      setCarouselEdges(previous => previous.start === start && previous.end === end ? previous : { start, end });
    };
    update();
    element.addEventListener("scroll", update, { passive: true });
    const observer = new ResizeObserver(update);
    observer.observe(element);
    return () => { element.removeEventListener("scroll", update); observer.disconnect(); };
  }, [candidates.length]);

  function scrollCandidates(direction) {
    const element = carousel.current;
    element.scrollBy({ left: direction * element.clientWidth * .8,
      behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  }

  function place(id, target) {
    if (disabled || id === voterId || !person(id)) return;
    setDraft(old => placeCandidate(old, id, target));
    setSelected(null);
    setTargetRank(null);
    setMessage(target === null ? `${person(id).name} возвращается в список.` : `${person(id).name} — ${target + 1} место, ${RANK_POINTS[target]} б.`);
  }

  function chooseFromPool(id) {
    if (disabled) return;
    const target = targetRank ?? slots.indexOf(null);
    if (target >= 0) place(id, target);
    else {
      setSelected(id === selected ? null : id);
      setMessage("Выбери место для замены.");
    }
  }

  function chooseRank(index) {
    if (selected !== null) place(selected, index);
    else {
      setTargetRank(targetRank === index ? null : index);
      setMessage(`Выбери участника на ${index + 1} место.`);
    }
  }

  return <section ref={pageRoot} className="ballot-page" aria-labelledby="ballot-title">
    <div className="ballot-topline">
      <button type="button" className="ballot-back" onClick={onClose}>← Все номинации</button>
      <span className="ballot-kicker">МозгоОскар · Твой выбор</span>
    </div>
    <div className="ballot-page-head">
      <h1 id="ballot-title" ref={heading} tabIndex={-1}>{nomination.title}</h1>
      {nomination.description && <p>{nomination.description}</p>}
    </div>
    {vote && <p className="ballot-notice" role="status">✓ Твой выбор сохранён. Спасибо! Изменить его больше нельзя.</p>}
    {!vote && !open && <p className="ballot-notice" role="status">Голосование закрыто. Можно посмотреть участников номинации.</p>}
    <form onSubmit={event => {
      event.preventDefault();
      if (valid && !disabled) onChoose({ nomination, ranking: slots.filter(id => id !== null).map(person) });
    }}>
      <DndContext sensors={sensors} collisionDetection={args => {
        const hits = pointerWithin(args);
        return hits.length ? hits : rectIntersection(args);
      }} onDragStart={({ active }) => {
        setActive(active.data.current.candidateId);
        const rect = active.rect.current.initial;
        setDragSize(rect ? { width: rect.width, height: rect.height } : null);
        setSelected(null);
        setTargetRank(null);
      }} onDragCancel={() => setActive(null)} onDragEnd={({ active, over }) => {
        setActive(null);
        if (over) place(active.data.current.candidateId, over.id === 'pool' ? null : over.data.current.index);
      }}>
        <div className="ballot-workspace">
          <aside className="ballot-choice" aria-labelledby="ballot-choice-title">
            <div className="ballot-section-heading"><h2 id="ballot-choice-title">{vote ? "Твои фавориты" : "Твой личный топ-3"}</h2><span aria-hidden="true">✦</span></div>
            <ol className="ballot-ranks">{slots.map((id, index) => <RankSlot key={index} index={index} person={person(id)}
              disabled={disabled} selected={selected} targeted={targetRank === index}
              onSelect={() => chooseRank(index)} onPlace={chooseRank} onRemove={id => place(id, null)}
              onMove={target => place(id, target)} occupiedRanks={slots.map(id => id !== null)} />)}</ol>
            {!disabled && (selected !== null || targetRank !== null) && <div className="ballot-target-status" role="status">
              <span>{selected !== null ? "Выбери место для замены" : `Выбор на ${targetRank + 1} место`}</span>
              <button type="button" className="text-button" onClick={() => { setSelected(null); setTargetRank(null); }}>Отмена</button>
            </div>}
          </aside>
          <div className="ballot-casting-column">
            <div className="ballot-section-heading"><h2 id="ballot-candidates-title">Все свои</h2>
              <div className="ballot-carousel-controls">
                <button type="button" className="secondary" disabled={carouselEdges.start} onClick={() => scrollCandidates(-1)} aria-label="Предыдущие участники" aria-controls="ballot-candidates">←</button>
                <button type="button" className="secondary" disabled={carouselEdges.end} onClick={() => scrollCandidates(1)} aria-label="Следующие участники" aria-controls="ballot-candidates">→</button>
              </div>
            </div>
            <CandidatePool disabled={disabled}>
              <div ref={carousel} id="ballot-candidates" className={'ballot-people' + (active !== null ? ' is-dragging' : '')}
                role="region" aria-roledescription="карусель" aria-labelledby="ballot-candidates-title" tabIndex={0}>
                {candidates.map(candidate => {
                const index = slots.indexOf(candidate.id);
                return index === -1 ? <PersonCard key={candidate.id} person={candidate} disabled={disabled}
                  selected={selected === candidate.id} onSelect={chooseFromPool} />
                  : <button type="button" key={candidate.id} className="ballot-pool-placeholder" disabled={disabled}
                    onClick={() => place(candidate.id, null)} aria-label={`Убрать ${candidate.name} из фаворитов`}>
                    <Avatar person={candidate} className="ballot-portrait" /><strong>{candidate.name}</strong><small>✓ {index + 1} место</small></button>;
              })}</div>
              {!candidates.length && <p className="ballot-choice-help">Участники скоро появятся.</p>}
            </CandidatePool>
          </div>
        </div>
        <DragOverlay dropAnimation={null}>{active !== null && person(active) && <div className="ballot-person ballot-drag-preview" style={dragSize}>
          <Avatar person={person(active)} className="ballot-portrait" /><strong>{person(active).name}</strong>
        </div>}</DragOverlay>
      </DndContext>
      <p className="sr-only" role="status" aria-live="polite">{message}</p>
      <div ref={saveBar} className={'ballot-save-bar' + (active !== null ? ' is-dragging' : '')}>
        <p aria-live="polite">{vote ? "Голос учтён" : `${count} / 3`}</p>
        {vote || !open ? <button type="button" className="secondary" onClick={onClose}>К номинациям</button>
          : <button disabled={disabled || !valid}>{busy ? "Сохраняем…" : "Сохранить голос"}</button>}
      </div>
    </form>
  </section>;
}
