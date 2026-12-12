import React, { useState } from 'react';
import { Type } from 'lucide-react';
import { DECAL_SHAPES, MAX_STICKER_TEXT, readStickerText } from './decals.js';

const shapeOptions = Object.entries(DECAL_SHAPES);
shapeOptions.splice(3, 0, ['text', { label: 'Text' }]);

function StickerSymbol({ id, width, height, round, points }) {
  if (id === 'text') return <Type size={30} />;
  const scale = 32 / Math.max(width, height);
  return <span className="decal-symbol" data-shape={id} style={{
    width: width * scale, height: height * scale, borderRadius: round ? '50%' : undefined,
    clipPath: points ? `polygon(${points.map(([x, y]) => `${x}% ${y}%`).join(', ')})` : undefined,
  }} />;
}

function StickerText({ text, editing, onText }) {
  const [value, setValue] = useState(text);
  return (
    <input className="sticker-text" type="text" aria-label="Sticker text" placeholder="Enter text"
      maxLength={MAX_STICKER_TEXT} value={value}
      onChange={(event) => {
        setValue(event.target.value);
        onText(event.target.value);
      }} onBlur={() => {
        if (editing && !readStickerText(value)) setValue(text);
      }} />
  );
}

export default function DecalTools({ shape, text, selected, onShape, onText }) {
  const activeShape = selected?.shape ?? shape;
  return (
    <section className="decal-tools" aria-label="Sticker tools">
      {activeShape === 'text' && <StickerText key={selected?.id ?? 'draft'} text={selected?.text ?? text}
        editing={Boolean(selected)} onText={onText} />}
      <ul className="rail-scroll decal-shapes" aria-label="Sticker shapes">
        {shapeOptions.map(([id, { label, ...symbol }]) => (
          <li key={id}>
            <button className="decal-tile" type="button" aria-pressed={activeShape === id}
              title={label} onClick={() => onShape(id)}>
              <span className="decal-symbol-slot" aria-hidden="true"><StickerSymbol id={id} {...symbol} /></span>
              <span>{label}</span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
