import React, { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Hand, SkipForward, Volume2, VolumeX } from 'lucide-react';
import { createTrays } from '../../models/trays.js';
import { BoxFaces } from './KitBox.jsx';
import { createBoxAudio } from './boxAudio.js';
import './opening.css';

// Each row of the WebP holds four meshes from one tray, in assembly order.
const inserts = import.meta.glob('./trays/*.webp', { eager: true, import: 'default' });
const motionQuery = '(prefers-reduced-motion: reduce)';

function Manual({ model }) {
  return <>
    <strong>MANUAL BOOK</strong>
    <img src={model.cover} alt="" draggable={false} />
    <span>{model.name}</span>
  </>;
}

function Tray({ tray, index, sheet }) {
  return <>
    <span className="pack-title"><b>{tray.letter}</b><span>{tray.name}</span></span>
    <span className="pack-pieces" style={{ '--i': index }}>
      {sheet ? tray.ids.slice(0, 4).map((id, slot) => <i key={id} style={{ '--slot': slot }} />)
        : <span>{tray.ids.length} PARTS</span>}
    </span>
  </>;
}

function promptFor(lid, book, stowed, done) {
  const action = window.matchMedia('(pointer: coarse)').matches ? 'Tap' : 'Click';
  if (lid === 'closed') return action + ' the lid to open the box';
  if (lid === 'lifting') return '';
  if (!book) return action + ' the manual to take it out';
  if (!stowed) return '';
  return done ? 'All trays unpacked' : action + ' a tray to unpack it';
}

// The destination owns the moving item. Its final position follows layout
// changes, even when the phone rotates while the item is in flight.
function Arrival({ from, manual, children, onLand }) {
  const ref = useRef(null);
  useLayoutEffect(() => {
    const el = ref.current;
    const to = el.getBoundingClientRect();
    const x = from.left + from.width / 2 - to.left - to.width / 2;
    const y = from.top + from.height / 2 - to.top - to.height / 2;
    // The manual starts at an angle. Account for both edges in its bounding
    // rectangle so it doesn't grow abruptly when picked up.
    const angle = manual ? -7 : 0;
    const rad = Math.abs(angle) * Math.PI / 180;
    const scale = from.width / (to.width * Math.cos(rad) + to.height * Math.sin(rad));
    const flight = el.animate([
      { transform: `translate(${x}px, ${y}px) scale(${scale}) rotate(${angle}deg)` },
      { transform: `translate(${x * .93}px, ${y * .93 - 12}px) scale(${scale * 1.08}) rotate(${manual ? 3 : -3}deg)`, offset: .25 },
      { transform: 'translateY(2px) scale(.97)', offset: .9 },
      { transform: 'none' },
    ], { duration: window.matchMedia(motionQuery).matches ? 0 : manual ? 570 : 430,
      easing: 'cubic-bezier(.3,.1,.24,1)' });
    flight.onfinish = () => onLand?.(true);
    return () => flight.cancel();
  }, [from, manual, onLand]);
  return <div ref={ref} className={manual ? 'box-book' : 'tray-pack'}>{children}</div>;
}

export default function BoxOpening({ model, origin, onFinish }) {
  const scene = useRef(null);
  const audio = useRef(null);
  const angle = origin?.angle ?? 0;
  const [muted, setMuted] = useState(false);
  const [lid, setLid] = useState('closed');
  const [book, setBook] = useState(null);
  const [stowed, setStowed] = useState(false);
  const [moved, setMoved] = useState({});
  const { trays } = useMemo(() => createTrays(model), [model]);
  const sheet = inserts['./trays/' + model.slug + '.webp'];
  const count = Object.keys(moved).length;
  const done = count === trays.length;
  const hint = promptFor(lid, book, stowed, done);

  useLayoutEffect(() => {
    const stage = scene.current;
    if (origin) {
      const box = stage.querySelector('.box-perspective').getBoundingClientRect();
      stage.style.setProperty('--origin-x', origin.x - box.x - box.width / 2 + 'px');
      stage.style.setProperty('--origin-y', origin.y - box.y - box.height / 2 + 'px');
      stage.style.setProperty('--origin-scale', origin.width / box.width);
      stage.classList.add('unpacking');
      audio.current = createBoxAudio();
      if (!window.matchMedia(motionQuery).matches) audio.current?.setDown();
    }
    const onKey = (event) => {
      if (event.key === 'Escape') onFinish();
      // Holding Enter shouldn't unpack the next tray as focus moves.
      if (event.key === 'Enter' && event.repeat) event.preventDefault();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      audio.current?.dispose();
    };
  }, [origin, onFinish]);

  useLayoutEffect(() => {
    scene.current.querySelector('.box-perspective button:enabled')?.focus({ preventScroll: true });
  }, [lid, stowed, count]);

  function liftLid() {
    // Direct links and refreshes have no menu click to unlock browser audio.
    audio.current ??= createBoxAudio();
    if (!muted) audio.current?.liftLid();
    setLid('lifting');
  }

  function takeTray(event, letter, index) {
    const from = event.currentTarget.getBoundingClientRect();
    if (!muted) audio.current?.takeTray(index);
    setMoved((previous) => ({ ...previous, [letter]: from }));
  }

  return (
    <section ref={scene} className="unbox" role="dialog" aria-modal="true" aria-label={'Opening ' + model.name}
      data-lid={lid} data-done={done} style={{ '--box-aspect': model.coverAspect,
        '--start-angle': (angle > 180 ? angle - 360 : angle) + 'deg',
        '--columns': Math.ceil(trays.length / 2), '--sheet': sheet && 'url("' + sheet + '")', '--rows': trays.length }}>
      <div className="unbox-ground" aria-hidden="true" />
      <div className="unbox-mat" aria-hidden="true" />
      <div className="box-perspective">
        <div className="unbox-pivot">
          <div className="carton" aria-hidden="true" onAnimationEnd={done ? onFinish : undefined}>
            <div className="box-face box-back" />
            <div className="box-face box-bottom" />
            <div className="box-face box-top" />
            <div className="box-face box-right" />
            <div className="box-face box-left" />
            <div className="carton-bed" />
          </div>
          <div className="tray-packs">
            {trays.map((tray, index) => (
              <div className="pack-slot" key={tray.letter}>
                {moved[tray.letter] ? <span aria-hidden="true">{tray.letter}</span> :
                  <button className="tray-pack" type="button" disabled={!stowed}
                    aria-label={`Unpack tray ${tray.letter}, ${tray.name}, ${tray.ids.length} parts`}
                    onClick={(event) => takeTray(event, tray.letter, index)}>
                    <Tray tray={tray} index={index} sheet={sheet} />
                  </button>}
              </div>
            ))}
          </div>
          {!book && <button className="box-book" type="button" aria-label="Take out the manual" disabled={lid !== 'open'}
            onClick={(event) => { setBook(event.currentTarget.getBoundingClientRect()); if (!muted) audio.current?.takeManual(); }}>
            <Manual model={model} />
          </button>}
          {lid !== 'open' && <>
            <div className="lid-shadow" />
            <button type="button" className="carton-lid" aria-label="Lift the lid" disabled={lid !== 'closed'}
              onClick={liftLid}
              onAnimationEnd={() => setLid('open')}>
              <BoxFaces model={model} lid />
            </button>
          </>}
        </div>
      </div>
      {book && <div className="manual-spot" aria-hidden="true">
        <Arrival from={book} manual onLand={setStowed}><Manual model={model} /></Arrival>
      </div>}
      {book && <div className="unbox-rack" aria-hidden="true">
        {trays.map((tray, index) => (
          <div className="rack-slot" key={tray.letter}>
            {moved[tray.letter]
              ? <Arrival from={moved[tray.letter]}><Tray tray={tray} index={index} sheet={sheet} /></Arrival>
              : <span>{tray.letter}</span>}
          </div>
        ))}
      </div>}
      <div className="unbox-prompt" role="status">
        {hint && <>{!done && <Hand size={18} />} {hint}
          {stowed && <b>{count} / {trays.length}</b>}</>}
      </div>
      <div className="opening-controls">
        {window.AudioContext && <button type="button" aria-label={muted ? 'Unmute opening' : 'Mute opening'}
          onClick={() => { audio.current?.mute(!muted); setMuted(!muted); }}>
          {muted ? <VolumeX size={18} /> : <Volume2 size={18} />}
        </button>}
        <button type="button" onClick={onFinish}>Skip <SkipForward size={16} /></button>
      </div>
    </section>
  );
}
