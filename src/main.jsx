import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { Check, Lock, RotateCcw } from 'lucide-react';
import '@fontsource/inter/latin-400.css';
import '@fontsource/inter/latin-500.css';
import '@fontsource/inter/latin-600.css';
import '@fontsource/ibm-plex-mono/latin-400.css';
import Workbench3D from './Workbench3D.jsx';
import { EMPTY_KIT, GROUPS, IDS, PARTS, PRIMER, missingParts, nextPart, readKit, saveKit } from './kit.js';
import partSnap from './assets/part-snap.wav';
import './style.css';

const SOURCE = 'https://sketchfab.com/3d-models/sca-shuttle-carrier-aircraft-nasa-747-boeing-ac50e8a37da14a1d9e59de4022ccc741';

function PartsRail({ kit, selected, thumbnails, dragId, choose, start }) {
  return (
    <aside className="rail" aria-labelledby="parts-title">
      <h2 id="parts-title">Parts</h2>
      <div className="part-scroll">
        {GROUPS.map(({ name, parts }) => (
          <section className="part-group" aria-label={name} key={name}>
            <h3>{name}</h3>
            {parts.map((id) => {
              const fitted = kit.fitted.includes(id);
              const locked = !fitted && missingParts(id, kit.fitted).length > 0;
              const state = fitted ? 'fitted' : locked ? 'requires other parts' : 'ready to fit';
              return (
                <button type="button" key={id} className="part"
                  data-part={id} data-state={fitted ? 'fitted' : locked ? 'locked' : 'ready'}
                  data-dragging={dragId === id || undefined} aria-pressed={selected === id}
                  aria-label={`${PARTS[id].name}, ${state}`}
                  onPointerDown={(event) => start(event, id)}
                  onClick={(event) => { if (event.detail === 0) choose(id); }}>
                  {thumbnails[id] && <img src={thumbnails[id]} alt="" draggable={false} />}
                  <span className="part-name">{PARTS[id].name}</span>
                  {(fitted || locked) && <span className="part-mark" aria-hidden="true">
                    {fitted ? <Check size={14} /> : <Lock size={13} />}
                  </span>}
                </button>
              );
            })}
          </section>
        ))}
      </div>
    </aside>
  );
}

function Progress({ count }) {
  const percentage = Math.round(count * 100 / IDS.length);
  return (
    <header className="build-head">
      <h1>747 Shuttle Carrier</h1>
      <div className="progress">
        <progress aria-label="Parts fitted" aria-valuetext={`${percentage}%`} value={count} max={IDS.length} />
        <span aria-hidden="true">{percentage}%</span>
      </div>
    </header>
  );
}

function App() {
  const [kit, setKit] = useState(readKit);
  const [selected, setSelected] = useState(() => nextPart(kit.fitted) ?? null);
  const [thumbnails, setThumbnails] = useState({});
  const [dragId, setDragId] = useState(null);
  const [lastFit, setLastFit] = useState(null);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState(false);
  const interaction = useRef();
  const press = useRef(null);
  const pointerEvents = useRef();
  const snapAudio = useRef(null);
  const reduced = useRef(window.matchMedia('(prefers-reduced-motion: reduce)').matches).current;

  useEffect(() => { saveKit(kit); }, [kit]);
  const renderError = useCallback(() => setError(true), []);

  const fitted = selected && kit.fitted.includes(selected);
  const pending = selected && !fitted ? missingParts(selected, kit.fitted) : [];
  const complete = kit.fitted.length === IDS.length;
  const needsLabel = (ids) => ids.map((id) => PARTS[id].name.toLowerCase()).join(' and ');

  function choose(id) {
    setSelected(id);
    setNotice('');
  }

  function fit(id, from = null) {
    if (kit.fitted.includes(id)) return;
    const missing = missingParts(id, kit.fitted);
    if (missing.length) {
      setNotice(`Fit the ${needsLabel(missing)} first.`);
      return;
    }
    const updated = [...kit.fitted, id];
    setKit({ ...kit, fitted: updated });
    setLastFit({ id, from });
    setSelected(nextPart(updated) ?? null);
    setNotice('');

    const sound = snapAudio.current;
    sound.currentTime = 0;
    sound.play().catch(() => {});
  }

  function start(event, id) {
    if (!event.isPrimary || event.button !== 0) return;
    press.current = {
      id, pointerId: event.pointerId, x: event.clientX, y: event.clientY, started: false,
      touch: event.pointerType === 'touch',
    };
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function move(event) {
    const gesture = press.current;
    if (!gesture || event.pointerId !== gesture.pointerId) return;
    const dx = Math.abs(event.clientX - gesture.x);
    const dy = Math.abs(event.clientY - gesture.y);
    if (!gesture.started) {
      const crossedThreshold = gesture.touch ? dx > 8 && dx > dy * 0.72 : Math.hypot(dx, dy) > 6;
      if (!crossedThreshold || kit.fitted.includes(gesture.id)) return;
      gesture.started = true;
      choose(gesture.id);
      setDragId(gesture.id);
    }
    interaction.current?.drag(gesture.id, event.clientX, event.clientY, missingParts(gesture.id, kit.fitted).length === 0);
  }

  function end(event) {
    const gesture = press.current;
    if (!gesture || event.pointerId !== gesture.pointerId) return;
    press.current = null;
    if (!gesture.started) {
      if (Math.hypot(event.clientX - gesture.x, event.clientY - gesture.y) < 18) choose(gesture.id);
      return;
    }
    setDragId(null);
    const missing = missingParts(gesture.id, kit.fitted);
    if (missing.length) {
      interaction.current?.cancel();
      setNotice(`Fit the ${needsLabel(missing)} first.`);
      return;
    }
    const from = interaction.current?.drop(gesture.id, event.clientX, event.clientY);
    if (from) fit(gesture.id, from);
    else setNotice('Drop the part on its brown fitting position.');
  }

  function cancel(event) {
    if (press.current?.pointerId !== event.pointerId) return;
    press.current = null;
    interaction.current?.cancel();
    setDragId(null);
  }

  // A gesture starts in the parts rail and ends on a separate canvas.
  useLayoutEffect(() => { pointerEvents.current = { move, end, cancel }; });
  useEffect(() => {
    const movePointer = (event) => pointerEvents.current.move(event);
    const endPointer = (event) => pointerEvents.current.end(event);
    const cancelPointer = (event) => pointerEvents.current.cancel(event);
    window.addEventListener('pointermove', movePointer, true);
    window.addEventListener('pointerup', endPointer, true);
    window.addEventListener('pointercancel', cancelPointer, true);
    return () => {
      window.removeEventListener('pointermove', movePointer, true);
      window.removeEventListener('pointerup', endPointer, true);
      window.removeEventListener('pointercancel', cancelPointer, true);
    };
  }, []);

  function paint(event) {
    const color = event.target.value;
    setKit((previous) => ({ ...previous, paint: { ...previous.paint, [selected]: color } }));
  }

  function rebuild() {
    setKit(EMPTY_KIT);
    setLastFit(null);
    choose(IDS[0]);
    interaction.current?.reset();
    document.querySelector('.part-scroll')?.scrollTo(0, 0);
  }

  return (
    <main className="workshop" aria-label="Shuttle Carrier model kit">
      <PartsRail kit={kit} selected={selected} thumbnails={thumbnails} dragId={dragId} choose={choose} start={start} />
      <div className="stage" data-dragging={Boolean(dragId)}>
        <div className="canvas" aria-label="3D assembly area">
          <Workbench3D kit={kit} selected={selected} dragId={dragId} lastFit={lastFit} reduced={reduced}
            interaction={interaction} onThumbnails={setThumbnails} onFit={fit} onSelect={choose} onError={renderError} />
        </div>
        <Progress count={kit.fitted.length} />
        <div className="stage-note">
          {error ? (
            <p>The 3D view needs WebGL. You can fit parts using the keyboard controls.</p>
          ) : !Object.keys(thumbnails).length ? (
            <p>Loading model…</p>
          ) : fitted ? (
            <label className="part-color">
              <input type="color" value={kit.paint[selected] || PRIMER} onChange={paint} aria-label={`Paint ${PARTS[selected].name}`} />
              {PARTS[selected].name}
            </label>
          ) : complete ? (
            <button type="button" className="rebuild" onClick={rebuild}><RotateCcw size={15} /> Build again</button>
          ) : (
            <p role="status">{notice || (pending.length
              ? `Fit the ${needsLabel(pending)} first.`
              : dragId
                ? `Fit the ${PARTS[dragId].name.toLowerCase()}`
                : kit.fitted.length ? '' : 'Drag a part from the sidebar to see where it fits.')}</p>
          )}
          {selected && !fitted && !pending.length && <button className="keyboard-fit" type="button" onClick={() => fit(selected)}>
            Fit {PARTS[selected].name.toLowerCase()}
          </button>}
        </div>
        <footer className="credit">
          <a href={SOURCE} title="Model by zairiq-zairiq-123-pixar-cars-bfdi, adapted for this kit">Model credit</a>
          <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>
        </footer>
        <audio ref={snapAudio} src={partSnap} preload="auto" hidden />
      </div>
    </main>
  );
}

createRoot(document.getElementById('root')).render(<App />);
