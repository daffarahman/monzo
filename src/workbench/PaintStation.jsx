import React, { useEffect, useLayoutEffect, useRef } from 'react';
import { Check, ChevronDown, Pipette, Save } from 'lucide-react';
import { FINISHES, coating, samePaint } from './finishes.js';
import { paintPreview } from './thumbnails.js';
import './paintStation.css';

function PaintSample({ renderer, brush }) {
  const canvas = useRef(null);
  const preview = useRef(null);
  useLayoutEffect(() => {
    if (!renderer) return;
    const sample = paintPreview(renderer, canvas.current);
    preview.current = sample;
    return () => { sample.dispose(); preview.current = null; };
  }, [renderer]);
  useEffect(() => {
    const frame = requestAnimationFrame(() => preview.current?.render(brush));
    return () => cancelAnimationFrame(frame);
  }, [brush, renderer]);
  return <canvas ref={canvas} width={176} height={176} role="img" aria-label="Paint preview" />;
}

function Slider({ label, value, onChange }) {
  return (
    <label className="finish-slider">
      <span>{label}</span><span>{value}%</span>
      <input type="range" aria-label={label} min="0" max="100" value={value} aria-valuetext={value + '%'}
        onChange={(event) => onChange(event.target.valueAsNumber)} />
    </label>
  );
}

export default function PaintStation({ brush, onBrush, savedColors, savedPaints, onSave, renderer, sampling, onSample }) {
  const saved = savedPaints.some((paint) => samePaint(brush, paint));
  const colors = savedColors.filter((color) => !savedPaints.some((paint) => paint.color === color));
  function change(changes) {
    onBrush({ ...brush, ...changes });
  }
  function selectFinish(finish) {
    const opacity = finish === 'glass' && brush.opacity === 1 ? 0.4
      : brush.finish === 'glass' && brush.opacity === 0.4 ? 1 : brush.opacity;
    change({ ...coating(finish), opacity });
  }

  return (
    <aside className="paint-station" aria-label="Paint station">
      <div className="paint-mix">
        <div className="paint-sample">
          <PaintSample renderer={renderer} brush={brush} />
          {sampling && <div className="sample-notice" role="status">Tap a part to copy its paint</div>}
        </div>
        <label className="paint-color" title="Choose paint color">
          <input type="color" aria-label="Paint color" value={brush.color}
            onChange={(event) => change({ color: event.target.value })} />
          {brush.color.toUpperCase()}
        </label>
        <button className="sample-picker" type="button" aria-pressed={sampling} aria-label="Sample paint"
          title="Sample paint from a part" onClick={onSample}><Pipette size={18} /></button>
        <label className="finish-picker">
          <select aria-label="Finish" value={brush.finish} onChange={(event) => selectFinish(event.target.value)}>
            {Object.entries(FINISHES).map(([id, option]) => <option key={id} value={id}>{option.label}</option>)}
          </select>
          <ChevronDown size={16} />
        </label>
      </div>
      <div className="finish-controls">
        <Slider label="Glossiness" value={brush.gloss} onChange={(gloss) => change({ gloss })} />
        <Slider label="Opacity" value={Math.round(brush.opacity * 100)} onChange={(value) => change({ opacity: value / 100 })} />
      </div>
      <button type="button" className="save-paint" disabled={saved} onClick={() => onSave(brush)}>
        {saved ? <><Check size={16} /> Saved</> : <><Save size={16} /> Save paint</>}
      </button>
      <div className="paint-library" role="group" aria-label="Saved paints">
        {savedPaints.map((paint, index) => {
          const finish = FINISHES[paint.finish].label;
          const description = `${finish} ${paint.color.toUpperCase()}, gloss ${paint.gloss}%, opacity ${Math.round(paint.opacity * 100)}%`;
          return (
            <button key={index} type="button" title={description} aria-label={'Use saved paint ' + description}
              aria-pressed={samePaint(paint, brush)} onClick={() => onBrush(paint)}>
              <i style={{ backgroundColor: paint.color }} />
              <span>{finish}<small>{paint.gloss}% · {Math.round(paint.opacity * 100)}%</small></span>
            </button>
          );
        })}
        {colors.map((color) => <button key={color} type="button" aria-label={'Use saved color ' + color}
          title={color.toUpperCase()} onClick={() => change({ color })}>
          <i style={{ backgroundColor: color }} /><span>{color.toUpperCase()}</span>
        </button>)}
      </div>
    </aside>
  );
}
