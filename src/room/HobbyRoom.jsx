import React, { lazy, Suspense, useLayoutEffect, useRef, useState } from 'react';
import { ArrowRight, Box, Check, ChevronLeft, ChevronRight, Info, LampDesk, PackageOpen,
  Pencil, Plus, RotateCcw, RotateCw, Wrench, X } from 'lucide-react';
import BackButton from '../ui/BackButton.jsx';
import KitBox from '../menu/KitBox.jsx';
import { KitDownload } from '../offline/PlayAnywhere.jsx';
import { useOffline } from '../offline/OfflineProvider.jsx';
import { collectionsPath, displayArea, moveBuild, NAME_LIMIT, roomUrl, shelfPage, shelves } from '../collection.js';
import './room.css';

const DisplayModel = lazy(() => import('./DisplayModel.jsx'));
const AREAS = {
  shelf: { title: 'Kit boxes', Icon: Box },
  bench: { title: 'In progress', Icon: Wrench, empty: 'No builds in progress', hint: 'Fit the first part of a kit to leave it here.' },
  display: { title: 'On display', Icon: LampDesk, empty: 'Your display shelf is ready', hint: 'Fit the last part of a model and it will appear here.' },
};
const wrap = (angle) => (Math.round(angle) % 360 + 360) % 360;
const capacity = () => window.innerWidth < 640 ? 1 : window.innerWidth < 1000 ? 2 : 3;

function KitInfo({ model, collection, onNavigate, onAdd }) {
  const dialog = useRef(null);
  const { credit } = model;
  const copies = collection.filter((entry) => entry.model.slug === model.slug);
  return <>
    <button type="button" className="room-button kit-info" aria-label="Kit info" aria-haspopup="dialog"
      onClick={() => dialog.current.showModal()}>
      <Info size={18} /><span>Kit info</span>
    </button>
    <dialog ref={dialog} className="kit-dialog" aria-labelledby="kit-title">
      <header>
        <h2 id="kit-title">{model.name}</h2>
        <button type="button" className="room-icon" aria-label="Close" onClick={() => dialog.current.close()}>
          <X size={20} />
        </button>
      </header>
      <p>{model.description}</p>
      {credit && <div className="kit-credit">
        <a href={credit.url}>Model by {credit.author}</a>
        <a href={credit.licenseUrl}>{credit.license}</a>
      </div>}
      <KitDownload model={model} />
      <h3>My builds</h3>
      {copies.map((entry) => {
        const area = displayArea(entry);
        return <button key={entry.id} type="button" className="kit-copy" onClick={() => {
          dialog.current.close();
          onNavigate(roomUrl(entry, { focus: true }), true);
        }}>
          <span>#{entry.number} {entry.name || 'Kit'}</span>
          <strong>{area === 'shelf' ? 'Unopened' : AREAS[area].title}</strong>
          <ChevronRight size={16} />
        </button>;
      })}
      <button type="button" className="room-button primary" onClick={() => onAdd(model, false)}>
        <Plus size={18} /> Add another to shelf
      </button>
    </dialog>
  </>;
}

function DisplaySettings({ item, display, onUpdate, onClose }) {
  const index = display.indexOf(item);
  const ref = useRef(null);
  useLayoutEffect(() => {
    const dialog = ref.current;
    dialog.showModal();
    dialog.querySelector('input').select();
    return () => dialog.close();
  }, []);

  function save(event) {
    event.preventDefault();
    const { title, position } = event.currentTarget.elements;
    const order = position && Number(position.value) !== index ? moveBuild(display, item, Number(position.value)) : null;
    onUpdate({ ...item, name: title.value.trim() }, order);
    onClose();
  }

  return (
    <dialog className="name-dialog" ref={ref} onCancel={onClose} aria-labelledby="name-label">
      <form onSubmit={save}>
        <label id="name-label" htmlFor="copy-name">Name this build</label>
        <button type="button" className="room-icon" aria-label="Cancel" onClick={onClose}><X size={20} /></button>
        <input id="copy-name" name="title" maxLength={NAME_LIMIT} defaultValue={item.name}
          placeholder={item.model.name} autoComplete="off" />
        {index >= 0 && display.length > 1 && <label className="shelf-position">
          Shelf position
          <select name="position" defaultValue={index}>
            {display.map((entry, i) => <option key={entry.id} value={i}>{i + 1} of {display.length}</option>)}
          </select>
        </label>}
        <button className="room-button primary"><Check size={18} /> Save</button>
      </form>
    </dialog>
  );
}

function ModelView({ item, boxed, angle = boxed ? 0 : item.angle }) {
  const { online, saved } = useOffline();
  if (boxed || (!online && !saved.has(item.model.geometry))) return <KitBox model={item.model} angle={angle + 13} />;
  return <Suspense fallback={<span className="room-loading">Loading model…</span>}>
    <DisplayModel item={item} angle={angle} />
  </Suspense>;
}

function FocusedBuild({ item, boxed, selected, display, onUpdate, onBuild, onSelect, onAdd }) {
  const [renaming, setRenaming] = useState(false);
  const [boxAngle, setBoxAngle] = useState(0);
  const [preview, setPreview] = useState(null);
  const drag = useRef(null);
  const restingAngle = boxed ? boxAngle : item.angle;
  const angle = preview ?? restingAngle;
  const area = displayArea(item);
  const unopened = area === 'shelf';
  const label = unopened ? 'Open box' : area === 'bench' ? 'Continue building' : 'Edit model';
  const Action = unopened ? PackageOpen : Wrench;

  function setAngle(next) {
    // Turning a box shouldn't change the pose of the model on display.
    if (boxed) setBoxAngle(next);
    else onUpdate({ ...item, angle: next });
  }
  function turn(amount) {
    setAngle(wrap(restingAngle + amount));
  }
  function start(event) {
    if (!event.isPrimary || event.button !== 0) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    drag.current = { x: event.clientX, id: event.pointerId };
  }
  function move(event) {
    if (drag.current?.id !== event.pointerId) return;
    setPreview(wrap(restingAngle + (event.clientX - drag.current.x) * 320 / event.currentTarget.clientWidth));
  }
  function finish(event) {
    if (drag.current?.id !== event.pointerId) return;
    drag.current = null;
    if (preview !== null) setAngle(preview);
    setPreview(null);
  }

  return <>
    <div className="room-piece focus-piece">
      <div className="room-object" role="slider" tabIndex={0} aria-label="Display angle"
        aria-valuemin={0} aria-valuemax={359} aria-valuenow={angle} aria-valuetext={angle + '°'}
        onPointerDown={start} onPointerMove={move} onLostPointerCapture={finish}
        onKeyDown={(event) => {
          if (['ArrowRight', 'ArrowUp'].includes(event.key)) turn(10);
          else if (['ArrowLeft', 'ArrowDown'].includes(event.key)) turn(-10);
          else if (event.key === 'Home') turn(-angle);
          else if (event.key === 'End') turn(359 - angle);
          else return;
          event.preventDefault();
        }}>
        <ModelView item={item} boxed={boxed} angle={angle} />
      </div>
      <div className="room-label">
        <button type="button" className="room-icon" aria-label="Rotate left" onClick={() => turn(-20)}><RotateCcw size={19} /></button>
        <button type="button" className="nameplate" aria-label="Edit name and shelf position" title="Edit name and shelf position" onClick={() => setRenaming(true)}>
          <span>{item.name || item.model.name}</span><Pencil size={15} />
        </button>
        <button type="button" className="room-icon" aria-label="Rotate right" onClick={() => turn(20)}><RotateCw size={19} /></button>
      </div>
    </div>
    <div className="room-actions">
      <button className="room-button primary" type="button" onClick={() => onBuild(item)}><Action size={18} /> {label}</button>
      {boxed ? <button type="button" className="room-button" disabled={selected} onClick={() => onSelect(item)}>
        {selected ? <><Check size={18} /> Selected</> : 'Select kit'}
      </button> : <button className="room-button" type="button" onClick={() => onAdd(item.model, true)}>
        <Plus size={18} /> Build another
      </button>}
    </div>
    {renaming && <DisplaySettings item={item} display={display} onClose={() => setRenaming(false)} onUpdate={onUpdate} />}
  </>;
}

function ShelfPiece({ item, boxed, onOpen }) {
  const status = displayArea(item);
  const name = item.name || item.model.name;
  const progress = Math.max(1, Math.floor(100 * item.kit.fitted.length / item.model.partIds.length));
  return (
    <button type="button" className="room-piece" onClick={onOpen}
      aria-label={`View ${name}, build ${item.number}, ${status === 'shelf' ? 'Unopened' : AREAS[status].title}`}>
      <div className="room-object" aria-hidden="true"><ModelView item={item} boxed={boxed} /></div>
      <div className="room-label">
        <span className="nameplate">
          <span>{name}</span>
          {(item.number > 1 || !boxed) && <b>#{item.number}</b>}
          {status === 'bench' && <b>{progress}%</b>}
          {boxed && status === 'display' && <Check size={17} strokeWidth={3} />}
        </span>
      </div>
    </button>
  );
}

export default function HobbyRoom({ collection, order, selected, detail, params, onNavigate, onBack, ...actions }) {
  const [slots, setSlots] = useState(capacity);
  const heading = useRef(null);
  const swipe = useRef(null);
  const requested = params.get('area');
  const shelf = Object.hasOwn(AREAS, requested) ? requested : 'shelf';
  const area = detail && shelf !== 'shelf' ? displayArea(detail) : shelf;
  const boxed = area === 'shelf';
  const groups = shelves(collection, order);
  const items = groups[area];
  const current = detail?.id ?? params.get('show') ?? selected.id;
  const { page, pages, visible, adjacent } = shelfPage(items, current, detail ? 1 : slots);
  const { title, empty, hint } = AREAS[area];

  function go(step) {
    const next = adjacent(step);
    if (next) onNavigate(roomUrl(next, { area, focus: !!detail }), true);
  }
  function back() {
    onBack(detail ? roomUrl(detail, { area }) : '/');
  }
  function changeArea(key) {
    if (key !== area) onNavigate(collectionsPath + '?area=' + key, true);
  }
  function endSwipe(event) {
    const start = swipe.current;
    swipe.current = null;
    if (!start || pages < 2) return;
    const end = event.changedTouches[0];
    const dx = end.clientX - start.clientX;
    if (Math.abs(dx) < 42 || Math.abs(dx) < Math.abs(end.clientY - start.clientY)) return;
    if (event.cancelable) event.preventDefault();
    go(dx < 0 ? 1 : -1);
  }

  useLayoutEffect(() => {
    const resize = () => setSlots(capacity());
    window.addEventListener('resize', resize);
    return () => window.removeEventListener('resize', resize);
  }, []);
  useLayoutEffect(() => {
    // A page turn can remove the focused kit. Keep arrow keys working after it leaves.
    if (document.activeElement === document.body) heading.current.focus({ preventScroll: true });
  }, [area, page, detail?.id]);

  return (
    <main className="hobby-room" data-area={area} aria-labelledby="room-title" tabIndex={-1} onKeyDown={(event) => {
      if (event.target.closest('dialog') || event.defaultPrevented || event.altKey || event.metaKey || event.ctrlKey) return;
      if (event.key === 'Escape') back();
      else if (event.key === 'ArrowRight') go(1);
      else if (event.key === 'ArrowLeft') go(-1);
      else return;
      event.preventDefault();
    }}>
      <header className="room-header">
        <BackButton onClick={back} />
        <h1 id="room-title" tabIndex={-1} ref={heading}>{detail ? detail.model.name : 'My Collections'}</h1>
        {detail && <KitInfo key={detail.id} model={detail.model} collection={collection}
          onNavigate={onNavigate} onAdd={actions.onAdd} />}
      </header>
      <div className="room-position" role="status">
        {detail ? <>#{detail.number} · {detail.kit.fitted.length} of {detail.model.partIds.length} parts</> : title}
        {pages > 1 && <span>{page + 1} / {pages}</span>}
      </div>
      {detail ? <FocusedBuild key={area + detail.id} item={detail} boxed={boxed} selected={detail.id === selected.id}
        display={groups.display} {...actions} /> : <>
        {items.length ? <section className="room-display" aria-label={title}
          onTouchStart={(event) => { swipe.current = event.touches.length === 1 ? event.touches[0] : null; }}
          onTouchCancel={() => { swipe.current = null; }} onTouchEnd={endSwipe}>
          {visible.map((item) => (
            <ShelfPiece key={item.id} item={item} boxed={boxed}
              onOpen={() => onNavigate(roomUrl(item, { area, focus: true }))} />
          ))}
        </section> : <div className="empty-display">
          <h2>{empty}</h2><p>{hint}</p>
          <button className="room-button primary" type="button" onClick={() => changeArea('shelf')}>
            Browse kits <ArrowRight size={17} />
          </button>
        </div>}
        <nav className="room-actions" aria-label="Collection shelves">
          {Object.entries(AREAS).map(([key, { title, Icon }]) => (
            <button type="button" key={key} aria-pressed={key === area} onClick={() => changeArea(key)}>
              <Icon size={21} /><span>{title}</span><b>{groups[key].length}</b>
            </button>
          ))}
        </nav>
      </>}
      {pages > 1 && <>
        <button type="button" className="room-icon previous" aria-label={detail ? 'Previous kit' : 'Previous models'} onClick={() => go(-1)}>
          <ChevronLeft size={25} />
        </button>
        <button type="button" className="room-icon next" aria-label={detail ? 'Next kit' : 'Next models'} onClick={() => go(1)}>
          <ChevronRight size={25} />
        </button>
      </>}
    </main>
  );
}
