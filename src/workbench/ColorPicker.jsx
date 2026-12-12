import React from 'react';
import { Pipette } from 'lucide-react';

export default function ColorPicker({ ref, label, color, onColor, edgeTab = false }) {
  return (
    <label className={edgeTab ? 'color-control color-control-edge' : 'color-control'}>
      <input ref={ref} className="color-picker" type="color" aria-label={label} value={color}
        onChange={(event) => onColor(event.target.value)} />
      {edgeTab && <span className="color-picker-chip" style={{ backgroundColor: color }} aria-hidden="true" />}
      <span className="color-picker-icon" aria-hidden="true"><Pipette size={15} /></span>
    </label>
  );
}
