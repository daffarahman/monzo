import React, { useRef } from 'react';
import { Save } from 'lucide-react';
import ColorPicker from './ColorPicker.jsx';
import IconButton from '../ui/IconButton.jsx';

export default function ColorPalette({ label, color, savedColors, onColor, onSave, children }) {
  const saved = savedColors.includes(color);
  const picker = useRef(null);
  return (
    <aside className="color-palette" aria-label={`${label} palette`}>
      <div className="palette-save-slot">
        {!saved && <IconButton className="save-color" icon={Save} label="Save color" onClick={(event) => {
          onSave();
          if (event.detail === 0) picker.current?.focus({ preventScroll: true });
        }} />}
      </div>
      <ColorPicker ref={picker} label={`${label} color`} color={color} onColor={onColor} edgeTab />
      {children}
      <ul className="rail-scroll paint-swatches" aria-label="Saved colors">
        {savedColors.map((swatch) => (
          <li key={swatch}>
            <button className="paint-swatch" type="button" aria-pressed={color === swatch}
              aria-label={`Use saved color ${swatch}`} onClick={() => onColor(swatch)}>
              <span className="swatch-chip" style={{ backgroundColor: swatch }} aria-hidden="true" />
              <span>{swatch.toUpperCase()}</span>
            </button>
          </li>
        ))}
      </ul>
    </aside>
  );
}
