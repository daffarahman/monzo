import React from 'react';
import { RotateCcw, RotateCw, Trash2 } from 'lucide-react';
import { DECAL_SHAPES } from './decals.js';

export default function DecalTools({ shape, color, selected, onShape, onColor, onRotate, onRemove }) {
  return (
    <div className="decal-tools" role="group" aria-label="Decal tools">
      <label className="decal-shape" htmlFor="decal-shape">
        <span>Shape</span>
        <select id="decal-shape" value={shape} onChange={(event) => onShape(event.target.value)}>
          {Object.entries(DECAL_SHAPES).map(([id, { label }]) => <option key={id} value={id}>{label}</option>)}
        </select>
      </label>
      <label className="paint-picker" htmlFor="decal-color">
        <input id="decal-color" type="color" value={color} onChange={(event) => onColor(event.target.value)} />
        Color
      </label>
      {selected && <div className="decal-edit" role="group" aria-label="Selected decal controls">
        <button className="paint-button decal-edit-button" type="button" aria-label="Rotate decal counterclockwise"
          title="Rotate counterclockwise" onClick={() => onRotate(false)}><RotateCcw size={17} /></button>
        <button className="paint-button decal-edit-button" type="button" aria-label="Rotate decal clockwise"
          title="Rotate clockwise" onClick={() => onRotate(true)}><RotateCw size={17} /></button>
        <button className="paint-button decal-edit-button" type="button" aria-label="Remove decal"
          title="Remove decal" onClick={onRemove}><Trash2 size={16} /></button>
      </div>}
    </div>
  );
}
