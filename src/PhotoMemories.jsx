import { useEffect, useRef, useState } from 'react';

// Vite emits the files as local assets; only currently displayed photos are loaded.
const assets = Object.entries(import.meta.glob('../assets/*.{jpg,jpeg,png,webp,JPG,JPEG,PNG,WEBP}', {
  eager: true, query: '?url', import: 'default',
})).sort(([a], [b]) => a.localeCompare(b, undefined, { numeric: true })).map(([, url]) => url);

// Mix the three batches so adjacent slides are not a run of near-identical shots.
const photoDeck = [...assets];
let shuffleSeed = 20261210;
for (let i = photoDeck.length - 1; i > 0; i--) {
  shuffleSeed = (Math.imul(shuffleSeed, 1664525) + 1013904223) >>> 0;
  const j = shuffleSeed % (i + 1);
  [photoDeck[i], photoDeck[j]] = [photoDeck[j], photoDeck[i]];
}
const photoAt = (step, offset) => photoDeck[(step * 7 + offset) % photoDeck.length];

export function usePhotoMemories(active) {
  const [step, setStep] = useState(0);
  const [visible, setVisible] = useState(() => !document.hidden);
  const [reducedMotion, setReducedMotion] = useState(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  useEffect(() => {
    const changed = () => setVisible(!document.hidden);
    document.addEventListener('visibilitychange', changed);
    const media = window.matchMedia('(prefers-reduced-motion: reduce)');
    const motionChanged = () => setReducedMotion(media.matches);
    media.addEventListener('change', motionChanged);
    return () => {
      document.removeEventListener('visibilitychange', changed);
      media.removeEventListener('change', motionChanged);
    };
  }, []);
  const paused = reducedMotion;
  useEffect(() => {
    if (!active || paused || !visible || photoDeck.length < 2) return;
    const interval = window.setInterval(() => setStep(s => s + 1), 9500);
    return () => window.clearInterval(interval);
  }, [active, paused, visible]);
  return { mode: 'memories', paused, reducedMotion, step, count: photoDeck.length };
}

function FadingPhoto({ src, className = '', as: Tag = 'div' }) {
  const [frame, setFrame] = useState({ src, previous: null });
  const current = useRef(src);
  useEffect(() => {
    if (src === current.current) return;
    let cancelled = false;
    const image = new Image();
    image.onload = () => {
      if (cancelled) return;
      const previous = current.current;
      current.current = src;
      setFrame({ src, previous });
    };
    image.src = src;
    return () => { cancelled = true; image.onload = null; };
  }, [src]);
  return <Tag className={'memory-photo ' + className}>
    {frame.previous && <img className="memory-photo-previous" src={frame.previous} alt="" decoding="async" draggable="false" />}
    <img key={frame.src} className="memory-photo-current" src={frame.src} alt="" decoding="async" draggable="false" />
  </Tag>;
}

export function MemoryBackdrop({ memories }) {
  if (!photoDeck.length) return null;
  const { step, paused } = memories;
  return <div className={'photo-atmosphere atmosphere-cinema atmosphere-memories' + (paused ? ' is-paused' : '')} aria-hidden="true">
    <div className="cinema-panels">{[0, 43, 107].map((offset, index) =>
      <div className={'cinema-panel panel-' + index} key={offset}><FadingPhoto src={photoAt(step, offset)} /></div>
    )}</div>
    <div className="cinema-shade" />
    <div className="cinema-perforations perforations-left" />
    <div className="cinema-perforations perforations-right" />
    <span className="film-note">МОЗГОМАНИЯ · НАШИ ЛЮДИ · НАШИ МОМЕНТЫ</span>
    <div className="memory-grain" />
  </div>;
}

