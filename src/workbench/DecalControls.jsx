import React, { useLayoutEffect, useRef, useState } from 'react';
import { MoveDiagonal2, RotateCw, Trash2 } from 'lucide-react';
import IconButton from '../ui/IconButton.jsx';
import { clampScale } from './decals.js';

const KEYBOARD_TURN = Math.PI / 180;

function positionRotationButton(edit, x, y) {
  edit.target.style.translate = `${x + edit.offsetX}px ${y + edit.offsetY}px`;
}

export default function DecalControls({ ref, decal, interaction, onUpdate, onRemove }) {
  const gesture = useRef(null);
  const [rotating, setRotating] = useState(false);

  useLayoutEffect(() => {
    function clear() {
      const edit = gesture.current;
      if (!edit) return;
      gesture.current = null;
      edit.target.style.translate = '';
      if (edit.target.hasPointerCapture(edit.pointerId)) edit.target.releasePointerCapture(edit.pointerId);
      interaction.current?.previewDecal(null);
    }
    function cancel() {
      clear();
      setRotating(false);
    }
    window.addEventListener('blur', cancel);
    return () => {
      window.removeEventListener('blur', cancel);
      clear();
    };
  }, [interaction]);

  function start(event, rotate) {
    if (!event.isPrimary || event.button !== 0 || gesture.current || !interaction.current) return;
    const { currentTarget: target, pointerId, clientX: x, clientY: y } = event;
    const panel = ref.current;
    const edit = { target, pointerId, x, y, decal };
    if (rotate) {
      const button = target.getBoundingClientRect();
      edit.offsetX = button.left - x;
      edit.offsetY = button.top - y;
      positionRotationButton(edit, x, y);
      // Use the actual sticker center when the control frame is clamped to the viewport.
      const bounds = panel.offsetParent.getBoundingClientRect();
      edit.pivot = {
        x: bounds.left + parseFloat(panel.style.getPropertyValue('--decal-x')),
        y: bounds.top + parseFloat(panel.style.getPropertyValue('--decal-y')),
      };
      edit.startAngle = Math.atan2(edit.pivot.y - y, x - edit.pivot.x);
      edit.angle = 0;
      setRotating(true);
    } else {
      // Keep small stickers easy to adjust even when zoomed all the way out.
      const diameter = parseFloat(panel.style.getPropertyValue('--decal-size'));
      edit.pixelsPerScale = Math.max(72, diameter / decal.scale);
    }
    target.setPointerCapture(pointerId);
    gesture.current = edit;
  }

  function move(event) {
    const edit = gesture.current;
    if (edit?.pointerId !== event.pointerId || !interaction.current) return;
    const { clientX, clientY } = event;
    if (edit.pivot) {
      positionRotationButton(edit, clientX, clientY);
      const x = clientX - edit.pivot.x;
      const y = edit.pivot.y - clientY;
      if (Math.hypot(x, y) < 4) return;
      const angle = Math.atan2(y, x) - edit.startAngle;
      if (angle === edit.angle) return;
      edit.angle = angle;
      edit.preview = interaction.current.rotate(edit.decal, angle);
    } else {
      const distance = clientX - edit.x + clientY - edit.y;
      edit.preview = { ...decal, scale: clampScale(edit.decal.scale + distance / edit.pixelsPerScale) };
    }
    interaction.current.previewDecal(edit.preview);
  }

  function finish(event) {
    const edit = gesture.current;
    if (edit?.pointerId !== event.pointerId) return;
    const released = event.type === 'pointerup';
    if (released && edit.pivot) move(event);
    gesture.current = null;
    if (edit.pivot) {
      edit.target.style.translate = '';
      setRotating(false);
    }
    if (released && edit.preview) {
      onUpdate(edit.pivot ? { ...decal, orientation: edit.preview.orientation } : edit.preview);
    }
    interaction.current?.previewDecal(null);
  }

  function stepRotation(direction) {
    if (!gesture.current && interaction.current) onUpdate(interaction.current.rotate(decal, direction * KEYBOARD_TURN));
  }

  function rotateByKey(event) {
    const step = { ArrowLeft: 1, ArrowDown: 1, ArrowRight: -1, ArrowUp: -1 }[event.key];
    if (!step) return;
    event.preventDefault();
    stepRotation(step);
  }

  function resizeByKey(event) {
    const step = { ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1 }[event.key];
    if (!step) return;
    event.preventDefault();
    onUpdate({ ...decal, scale: clampScale(decal.scale + step * 0.05) });
  }

  function removeOnTouch(event) {
    // After a fast camera swipe the browser may suppress the synthetic click.
    if (event.isPrimary && event.pointerType === 'touch'
      && document.elementFromPoint(event.clientX, event.clientY) === event.currentTarget) onRemove();
  }

  return (
    <div className="decal-edit" ref={ref} role="group" aria-label="Selected decal controls" data-rotating={rotating || undefined}
      onPointerMove={move} onPointerUp={finish} onPointerCancel={finish} onLostPointerCapture={finish}
      onContextMenu={(event) => event.preventDefault()}>
      <IconButton icon={RotateCw} label="Rotate decal" title="Drag to rotate or use the arrow keys"
        className="decal-rotate" onPointerDown={(event) => start(event, true)} onKeyDown={rotateByKey}
        onClick={(event) => { if (event.detail === 0) stepRotation(-1); }} />
      <IconButton icon={Trash2} label="Remove decal" className="decal-remove" onPointerUp={removeOnTouch} onClick={onRemove} />
      <IconButton icon={MoveDiagonal2} label="Resize decal" title="Drag to resize or use the arrow keys"
        className="decal-resize" onPointerDown={(event) => start(event, false)} onKeyDown={resizeByKey} />
    </div>
  );
}
