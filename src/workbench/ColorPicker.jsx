import React from 'react';
import { Pipette } from 'lucide-react';

export default function ColorPicker({ label, color, onColor }) {
  return (
    <label className="color-control">
      <input className="color-picker" type="color" aria-label={label} value={color}
        onChange={(event) => onColor(event.target.value)} />
      <span className="color-picker-icon" aria-hidden="true"><Pipette size={15} /></span>
    </label>
  );
}
