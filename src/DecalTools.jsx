import React from 'react';
import { RotateCcw, RotateCw, Trash2 } from 'lucide-react';
import ColorPicker from './ColorPicker.jsx';
import { DECAL_SHAPES } from './decals.js';

export default function DecalTools({ shape, color, selected, onShape, onColor, onRotate, onRemove }) {
  return (
    <div className="rail-scroll decal-tools" role="group" aria-label="Sticker tools">
      <div className="decal-shapes" role="group" aria-label="Sticker shapes">
        {Object.entries(DECAL_SHAPES).map(([id, { label, width, height }]) => {
          const scale = 28 / Math.max(width, height);
          return (
            <button key={id} className="tool-button decal-tile" type="button" aria-pressed={(selected?.shape ?? shape) === id}
              aria-label={label} title={label} onClick={() => onShape(id)}>
              <span className="decal-symbol" data-shape={id} aria-hidden="true"
                style={{ width: width * scale, height: height * scale }} />
            </button>
          );
        })}
      </div>
      <ColorPicker label="Sticker color" color={color} onColor={onColor} />
      {selected && <div className="decal-edit" role="group" aria-label="Selected decal controls">
        <button className="tool-button" type="button" aria-label="Rotate decal counterclockwise"
          title="Rotate counterclockwise" onClick={() => onRotate(false)}><RotateCcw aria-hidden="true" size={17} /></button>
        <button className="tool-button" type="button" aria-label="Rotate decal clockwise"
          title="Rotate clockwise" onClick={() => onRotate(true)}><RotateCw aria-hidden="true" size={17} /></button>
        <button className="tool-button" type="button" aria-label="Remove decal"
          title="Remove decal" onClick={onRemove}><Trash2 aria-hidden="true" size={16} /></button>
      </div>}
    </div>
  );
}
