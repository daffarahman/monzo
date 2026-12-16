import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Maximize2, Minimize2 } from 'lucide-react';
import { createManualDiagrams } from './manualDiagrams.js';
import './manual.css';

function Diagram({ diagrams, step }) {
  const canvas = useRef(null);
  useLayoutEffect(() => {
    const page = diagrams.page(step);
    canvas.current.width = page.width;
    canvas.current.height = page.height;
    canvas.current.getContext('2d').drawImage(page, 0, 0);
  }, [diagrams, step]);
  return <canvas ref={canvas} />;
}

function Page({ side, step, model, diagrams, parts, number }) {
  if (step < -1) return null;
  return (
    <div className={`manual-page ${side}`}>
      {step === -1 ? <div className="manual-cover">
        <strong>MANUAL BOOK</strong>
        <img src={model.cover} alt="" draggable={false} />
        <span>{model.name}</span>
      </div> : <>
        <Diagram diagrams={diagrams} step={step} />
        <div className="manual-imprint">
          <strong>{parts.join(' + ')}</strong>
          <span>{number}</span>
        </div>
      </>}
    </div>
  );
}

// The cover can land on the bench while the 3D diagrams are still loading.
export function ManualCover({ model }) {
  return (
    <aside className="manual" aria-hidden="true">
      <div className="manual-surface">
        <div className="manual-paper"><Page side="right" step={-1} model={model} /></div>
      </div>
    </aside>
  );
}

export default function ManualBook({ model, codes, assets, spread, onSpreadChange, reduced }) {
  const diagrams = useMemo(() => createManualDiagrams(model, assets), [model, assets]);
  useEffect(() => () => diagrams.dispose(), [diagrams]);

  // End with the finished model. For even kits, show the first two pieces together.
  const count = model.partIds.length;
  const last = Math.ceil(count / 2);
  const first = 1 - count % 2;
  const [expanded, setExpanded] = useState(false);
  const [turn, setTurn] = useState(null);
  const leaf = useRef(null);
  const book = useRef(null);
  const zoomButton = useRef(null);
  const zoomFrom = useRef(null);
  const gesture = useRef(null);
  const wheel = useRef(0);
  const clamp = (value) => Math.max(0, Math.min(last, value));

  function zoom(value) {
    if (expanded === value) return;
    zoomFrom.current = book.current.getBoundingClientRect();
    setExpanded(value);
  }

  // Measure only the endpoints. Composite the page textures at each frame without
  // resizing the canvases or laying out the cover text during the zoom.
  useLayoutEffect(() => {
    const from = zoomFrom.current;
    if (!from || reduced) return;
    const to = book.current.getBoundingClientRect();
    const translate = `translateY(${from.top - to.top}px)`;
    const timing = { duration: 440, easing: 'cubic-bezier(.22,.68,.22,1)' };
    const sheets = book.current.animate([
      { transform: `${translate} scale(${from.width / to.width})` }, { transform: 'none' },
    ], timing);
    const button = zoomButton.current.animate([{ transform: translate }, { transform: 'none' }], timing);
    return () => { sheets.cancel(); button.cancel(); };
  }, [expanded, reduced]);

  useEffect(() => {
    if (turn) return;
    const controller = new AbortController();
    const steps = [spread + 1, spread - 1]
      .filter((index) => index >= 1 && index <= last)
      .flatMap((index) => [stepAt(index, 'left'), stepAt(index, 'right')]);
    const timer = setTimeout(() => diagrams.preload(steps, controller.signal), 80);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [diagrams, spread, last, turn]);

  function turnTo(value, progress = 0) {
    const to = clamp(value);
    setTurn(reduced || to === spread ? null : { from: spread, to, progress });
    onSpreadChange(to);
  }

  const forward = turn && turn.to > turn.from;
  const angle = forward ? -180 : 180;
  useLayoutEffect(() => {
    if (!turn || turn.dragging) return;
    const duration = Math.abs(turn.to - turn.from) > 1 ? 250 : 460;
    const animation = leaf.current.animate([
      { transform: `rotateY(${angle * turn.progress}deg)` },
      { transform: `rotateY(${angle}deg)` },
    ], {
      duration: duration * (1 - 0.7 * turn.progress),
      easing: turn.progress ? 'cubic-bezier(.16,.68,.3,1)' : 'cubic-bezier(.32,.06,.22,1)',
      fill: 'forwards',
    });
    animation.onfinish = () => setTurn(null);
    return () => animation.cancel();
  }, [angle, turn]);

  function start(event) {
    if (!event.isPrimary || event.button !== 0) return;
    const rect = event.currentTarget.getBoundingClientRect();
    gesture.current = {
      pointerId: event.pointerId, x: event.clientX, time: event.timeStamp, width: rect.width,
      side: spread === 0 || event.clientX >= rect.left + rect.width / 2 ? 1 : -1,
    };
    event.currentTarget.setPointerCapture(event.pointerId);
    setTurn(null);
  }

  function slide(event) {
    const drag = gesture.current;
    if (drag?.pointerId !== event.pointerId) return;
    const dx = drag.x - event.clientX;
    const to = clamp(spread + Math.sign(dx));
    const progress = Math.min(0.92, Math.abs(dx) / drag.width);
    if (progress > 0.55 && event.timeStamp - drag.time < 320) drag.flick = true;
    if (reduced) return;
    setTurn(to === spread || Math.abs(dx) < 5 ? null : { from: spread, to, progress, dragging: true });
  }

  function finish(event) {
    const drag = gesture.current;
    if (drag?.pointerId !== event.pointerId) return;
    gesture.current = null;
    const dx = drag.x - event.clientX;
    const distance = Math.abs(dx);
    if (event.type !== 'pointerup') setTurn(null);
    else if (distance < 8) turnTo(spread + drag.side);
    else {
      const fast = (drag.flick || event.timeStamp - drag.time < 320) && distance > drag.width * 0.55;
      const skip = fast && spread !== 0 ? 4 : 1;
      turnTo(spread + Math.sign(dx) * skip, Math.min(0.92, distance / drag.width));
    }
  }

  function scroll(event) {
    if (gesture.current || event.ctrlKey) return;
    const delta = Math.abs(event.deltaX) > Math.abs(event.deltaY) ? event.deltaX : event.deltaY;
    wheel.current += event.deltaMode === 0 ? delta : delta * 32;
    if (Math.abs(wheel.current) < 70) return;
    turnTo(spread + Math.trunc(wheel.current / 70));
    wheel.current %= 70;
  }

  function keyDown(event) {
    const target = {
      ArrowLeft: spread - 1, ArrowRight: spread + 1, ArrowDown: spread - 1, ArrowUp: spread + 1,
      PageDown: spread + 5, PageUp: spread - 5, Home: 0, End: last, Enter: spread + 1, ' ': spread + 1,
    }[event.key];
    if (target === undefined || gesture.current) return;
    event.preventDefault();
    turnTo(target);
  }

  function stepAt(index, side) {
    if (!index) return side === 'left' ? -2 : -1;
    return (index - 1) * 2 + first + (side === 'right' ? 1 : 0);
  }
  function pageParts(step) {
    if (step < 0 || step >= count) return [];
    // The first illustration in an even-length kit already shows two pieces.
    return model.partIds.slice(step === first ? 0 : step, step + 1);
  }
  function page(index, side) {
    const step = stepAt(index, side);
    return <Page side={side} step={step} model={model} diagrams={diagrams}
      parts={pageParts(step).map((id) => codes[id])} number={step - first + 1} />;
  }
  const label = spread === 0 ? 'Cover' : ['left', 'right'].map((side) => {
    const ids = pageParts(stepAt(spread, side));
    return ids.map((id) => codes[id] + ' ' + model.parts[id].name).join(', ') || model.name;
  }).join(', ');
  const Resize = expanded ? Minimize2 : Maximize2;

  return (
    <aside className="manual" aria-label="Manual Book" data-expanded={expanded}
      onKeyDown={(event) => { if (event.key === 'Escape') zoom(false); }}>
      <div ref={book} className="manual-surface">
        <div className="manual-paper" aria-hidden="true">
          {page(turn ? Math.min(turn.from, turn.to) : spread, 'left')}
          {page(turn ? Math.max(turn.from, turn.to) : spread, 'right')}
          {turn && <div ref={leaf} className={`manual-leaf ${forward ? 'right' : 'left'}`}
            style={{ transform: `rotateY(${angle * turn.progress}deg)` }}>
            {page(turn.from, forward ? 'right' : 'left')}
            {page(turn.to, forward ? 'left' : 'right')}
          </div>}
        </div>
        <div className="manual-reader" role="slider" tabIndex={0} aria-label="Manual pages"
          aria-valuemin={0} aria-valuemax={last} aria-valuenow={spread} aria-valuetext={label}
          onPointerDown={start} onPointerMove={slide} onPointerUp={finish} onPointerCancel={finish}
          onLostPointerCapture={finish} onWheel={scroll} onKeyDown={keyDown} />
      </div>
      <button ref={zoomButton} type="button" className="manual-resize" aria-label={expanded ? 'Shrink manual' : 'Enlarge manual'}
        aria-expanded={expanded} onClick={() => zoom(!expanded)}>
        <Resize size={16} strokeWidth={2.4} aria-hidden="true" />
      </button>
    </aside>
  );
}
