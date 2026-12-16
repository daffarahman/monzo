import React, { useLayoutEffect, useRef, useState } from 'react';
import { Check, ChevronDown, ChevronUp, Columns3, Grid2X2 } from 'lucide-react';
import { renderThumbnails } from './thumbnails.js';
import './trays.css';

export default function PartsTray({ model, trays, codes, active, onTray, getScroll, saveScroll,
  kit, selected, assets, dragId, pick, start, drawer, onDrawer }) {
  const { fitted, paint, opacity, finishes } = kit;
  const list = useRef(null);
  const tray = trays.find(({ letter }) => letter === active);
  const installed = new Set(fitted);
  const count = tray.ids.filter((id) => installed.has(id)).length;
  const [images, setImages] = useState({});

  // Render only visible trays. Reuse factory thumbnails across tray and mode
  // changes. A custom finish never overwrites the factory image used by undo.
  useLayoutEffect(() => {
    if (!assets) return;
    const ids = tray.ids.filter((id) => paint[id] || !assets.thumbnails[id]);
    const meshes = Object.fromEntries(ids.map((id) => [id, assets.meshes[id]]));
    const fresh = ids.length ? renderThumbnails(assets.renderer, meshes, model.parts, { paint, opacity, finishes }) : {};
    for (const id of ids) if (!paint[id]) assets.thumbnails[id] = fresh[id];
    setImages({ ...assets.thumbnails, ...fresh });
  }, [assets, tray, paint, opacity, finishes, model]);

  useLayoutEffect(() => {
    const el = list.current;
    const restore = () => {
      const fraction = getScroll(active);
      el.scrollLeft = fraction * (el.scrollWidth - el.clientWidth);
      el.scrollTop = fraction * (el.scrollHeight - el.clientHeight);
    };
    restore();
    const observer = new ResizeObserver(restore);
    observer.observe(el);
    return () => observer.disconnect();
  }, [active, getScroll, drawer]);

  useLayoutEffect(() => {
    if (drawer !== 'compact' || !selected || dragId) return;
    const slot = list.current.children[tray.ids.indexOf(selected)];
    slot?.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'instant' });
  }, [selected, drawer, tray, dragId]);

  function scroll(event) {
    const el = event.currentTarget;
    const horizontal = el.scrollWidth > el.clientWidth;
    const range = horizontal ? el.scrollWidth - el.clientWidth : el.scrollHeight - el.clientHeight;
    if (range > 0) saveScroll(active, Math.max(0, Math.min(1, (horizontal ? el.scrollLeft : el.scrollTop) / range)));
  }

  return (
    <section className="parts-tray" aria-label="Parts trays">
      <div className="tray-tabs" role="group" aria-label="Choose tray">
        {trays.map(({ letter, name, ids }) => (
          <button type="button" key={letter} aria-pressed={letter === active}
            aria-label={`Tray ${letter} · ${name}`} title={name} onClick={() => onTray(letter)}>
            {letter}
            {ids.every((id) => installed.has(id)) && <Check size={12} strokeWidth={3} aria-label="Complete" />}
          </button>
        ))}
      </div>
      <header className="tray-heading">
        <button className="drawer-toggle" type="button" aria-label={drawer === 'hidden' ? 'Open parts tray' : 'Minimize parts tray'}
          aria-expanded={drawer !== 'hidden'} onClick={() => onDrawer(drawer === 'hidden' ? 'compact' : 'hidden')}>
          {drawer === 'hidden' ? <ChevronUp size={20} /> : <ChevronDown size={20} />}
        </button>
        <label className="tray-picker">
          Tray {active} <ChevronDown size={16} aria-hidden="true" />
          <select aria-label="Choose tray" value={active} onChange={(event) => onTray(event.target.value)}>
            {trays.map(({ letter, name }) => <option value={letter} key={letter}>{letter} · {name}</option>)}
          </select>
        </label>
        <strong>{tray.name}</strong>
        <span className="tray-count" aria-label={`${count} of ${tray.ids.length} fitted`}>{count}/{tray.ids.length}</span>
        <button className="drawer-toggle" type="button" aria-label={drawer === 'grid' ? 'Show single row' : 'Expand tray'}
          aria-expanded={drawer === 'grid'} onClick={() => onDrawer(drawer === 'grid' ? 'compact' : 'grid')}>
          {drawer === 'grid' ? <Columns3 size={18} /> : <Grid2X2 size={18} />}
        </button>
      </header>
      <div key={active} ref={list} role="group" aria-label={`Tray ${active} · ${tray.name}`}
        className="rail-scroll part-scroll" onScroll={scroll}>
        {tray.ids.map((id) => {
          const isFitted = installed.has(id);
          const image = images[id];
          const label = codes[id] + ' · ' + model.parts[id].name;
          return (
            <button type="button" key={id} className="part" data-part={id} data-fitted={isFitted || undefined}
              aria-label={isFitted ? label + ', fitted' : label} title={label}
              aria-pressed={selected === id} data-dragging={dragId === id || undefined}
              onPointerDown={(event) => { if (!isFitted) start(event, id); }}
              onClick={(event) => { if (isFitted || event.detail === 0) pick(id); }}>
              {image && <img src={image} alt="" draggable={false} />}
              <span className="part-code">{codes[id]}</span>
              {isFitted && <Check className="part-check" size={15} strokeWidth={3} aria-hidden="true" />}
            </button>
          );
        })}
      </div>
    </section>
  );
}
