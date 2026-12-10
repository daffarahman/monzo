import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Camera, Check, ChevronDown, Lock, Paintbrush, RotateCcw, Save, Sticker, Wrench } from 'lucide-react';
import Workbench3D from './Workbench3D.jsx';
import ColorPicker from './ColorPicker.jsx';
import DecalTools from './DecalTools.jsx';
import IconButton from '../ui/IconButton.jsx';
import { EMPTY_KIT, PRIMER, missingParts, nextPart, readKit, saveKit } from './kit.js';
import { restoreDecals } from './restoreDecals.js';
import BackButton from '../ui/BackButton.jsx';
import partSnap from '../assets/part-snap.wav';
import usePhotoCamera from './usePhotoCamera.js';
import './workbench.css';

const MODES = [
  { id: 'build', label: 'Build', Icon: Wrench },
  { id: 'paint', label: 'Paint', Icon: Paintbrush },
  { id: 'stickers', label: 'Stickers', Icon: Sticker },
  { id: 'photo', label: 'Photo', Icon: Camera },
];

function ModeMenu({ menuRef, onMode }) {
  return (
    <nav ref={menuRef} className="mode-menu" aria-label="Workbench modes">
      {MODES.map(({ id, label, Icon }) => (
        <IconButton key={id} className="mode-button" icon={Icon} label={label} showLabel
          data-mode={id} onClick={() => onMode(id)} />
      ))}
    </nav>
  );
}

function PartsRail({ model, kit, selected, thumbnails, dragId, pick, start }) {
  return (
    <div className="rail-scroll part-scroll" role="group" aria-label="Parts">
      {model.partIds.map((id) => {
        const fitted = kit.fitted.includes(id);
        const locked = !fitted && missingParts(model, id, kit.fitted).length > 0;
        const state = fitted ? 'fitted' : locked ? 'requires other parts' : 'ready to fit';
        return (
          <button type="button" key={id} className="part"
            data-part={id} data-state={fitted ? 'fitted' : locked ? 'locked' : 'ready'}
            data-dragging={dragId === id || undefined} aria-pressed={selected === id}
            aria-label={`${model.parts[id].name}, ${state}`}
            onPointerDown={(event) => start(event, id)}
            onClick={(event) => { if (event.detail === 0) pick(id); }}>
            {thumbnails[id] && <img src={thumbnails[id]} alt="" draggable={false} />}
            {(fitted || locked) && <span className="part-mark" aria-hidden="true">
              {fitted ? <Check size={15} strokeWidth={3} /> : <Lock size={13} strokeWidth={2.5} />}
            </span>}
          </button>
        );
      })}
    </div>
  );
}

function Progress({ model, count, status }) {
  const percentage = Math.round(count * 100 / model.partIds.length);
  return (
    <header className="build-head">
      <h1>{model.name}</h1>
      <div className="progress">
        <progress aria-label="Parts fitted" aria-valuetext={`${percentage}%`} value={count} max={model.partIds.length} />
        <span aria-hidden="true">{percentage}%</span>
      </div>
      {status && <p className="model-status" role="status">{status}</p>}
    </header>
  );
}

function SavedColors({ color, savedColors, onColor }) {
  if (!savedColors.length) return null;
  return (
    <div className="rail-scroll paint-swatches" role="group" aria-label="Saved colors">
      {savedColors.map((swatch) => (
        <button className="paint-swatch" type="button" key={swatch} aria-pressed={color === swatch}
          aria-label={`Use saved color ${swatch}`} title={swatch} onClick={() => onColor(swatch)}
          style={{ '--swatch': swatch }} />
      ))}
    </div>
  );
}

function PaintControls({ color, saved, onColor, onSave }) {
  return (
    <div className="paint-controls" role="group" aria-label="Painting tools">
      <ColorPicker label="Paint color" color={color} onColor={onColor} />
      <IconButton className="save-color" icon={saved ? Check : Save} label={saved ? 'Color saved' : 'Save color'}
        aria-disabled={saved} onClick={saved ? undefined : onSave} />
    </div>
  );
}

function CameraSource({ choice, setChoice, devices, showFacing }) {
  return (
    <div className="camera-source-control">
      <select className="camera-source" aria-label="Camera source" value={choice} onChange={(event) => setChoice(event.target.value)}>
        <option value="default">Default camera</option>
        {showFacing && <>
          <option value="front">Front camera</option>
          <option value="back">Back camera</option>
        </>}
        {choice.startsWith('device:') && !devices.some(({ deviceId }) => `device:${deviceId}` === choice)
          && <option value={choice}>Selected camera</option>}
        {devices.map(({ deviceId, label }, index) => (
          <option key={deviceId} value={`device:${deviceId}`}>{label || `Camera ${index + 1}`}</option>
        ))}
        <option value="studio">Studio backdrop</option>
      </select>
      <ChevronDown aria-hidden="true" size={16} />
    </div>
  );
}

export default function Workbench({ model, onBack }) {
  const [kit, setKit] = useState(() => readKit(model));
  const [selected, setSelected] = useState(() => nextPart(model, kit.fitted) ?? null);
  const [paintColor, setPaintColor] = useState(PRIMER);
  const [mode, setMode] = useState('menu');
  const [decalShape, setDecalShape] = useState('square');
  const [decalColor, setDecalColor] = useState('#b8412c');
  const [selectedDecalId, setSelectedDecalId] = useState(null);
  const [thumbnails, setThumbnails] = useState({});
  const [dragId, setDragId] = useState(null);
  const [lastFit, setLastFit] = useState(null);
  const [error, setError] = useState(false);
  const [capturing, setCapturing] = useState(false);
  const [photoError, setPhotoError] = useState('');
  const menuRef = useRef(null);
  const backRef = useRef(null);
  const lastMode = useRef(null);
  const interaction = useRef();
  const press = useRef(null);
  const actions = useRef();
  const snapAudio = useRef(null);
  const reduced = useRef(window.matchMedia('(prefers-reduced-motion: reduce)').matches).current;

  useEffect(() => { saveKit(model, kit); }, [model, kit]);
  useLayoutEffect(() => {
    const focus = mode === 'menu'
      ? menuRef.current?.querySelector(`[data-mode="${lastMode.current}"]`)
      : backRef.current;
    focus?.focus({ preventScroll: true });
  }, [mode]);
  const renderError = useCallback(() => setError(true), []);
  const partsReady = useCallback((images, meshes) => {
    setThumbnails(images);
    setKit((previous) => restoreDecals(previous, model.parts, meshes));
  }, [model]);

  const building = mode === 'build';
  const painting = mode === 'paint';
  const decalsActive = mode === 'stickers';
  const photoActive = mode === 'photo';
  const photoCamera = usePhotoCamera(photoActive);
  const assemblySelection = building ? selected : null;
  const unfitted = assemblySelection && !kit.fitted.includes(assemblySelection);
  const fitTarget = unfitted && !missingParts(model, assemblySelection, kit.fitted).length ? assemblySelection : null;
  const selectedDecal = kit.decals.find((decal) => decal.id === selectedDecalId);
  const complete = kit.fitted.length === model.partIds.length;
  const ready = Object.keys(thumbnails).length > 0;

  function pick(id) {
    if (building) setSelected(id);
    if (painting) {
      setKit((previous) => {
        if (!previous.fitted.includes(id) || (previous.paint[id] || PRIMER) === paintColor) return previous;
        return { ...previous, paint: { ...previous.paint, [id]: paintColor } };
      });
    }
  }

  function fit(id, from = null) {
    if (kit.fitted.includes(id) || missingParts(model, id, kit.fitted).length) return;
    const updated = [...kit.fitted, id];
    setKit((previous) => previous.fitted.includes(id) ? previous : { ...previous, fitted: [...previous.fitted, id] });
    setLastFit({ id, from });
    setSelected(nextPart(model, updated) ?? null);

    const sound = snapAudio.current;
    sound.currentTime = 0;
    sound.play().catch(() => {});
  }

  function start(event, id) {
    if (!event.isPrimary || event.button !== 0) return;
    press.current = {
      id, pointerId: event.pointerId, x: event.clientX, y: event.clientY, started: false,
      touch: event.pointerType === 'touch',
    };
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function move(event) {
    const gesture = press.current;
    if (!gesture || event.pointerId !== gesture.pointerId) return;
    const dx = Math.abs(event.clientX - gesture.x);
    const dy = Math.abs(event.clientY - gesture.y);
    if (!gesture.started) {
      const crossedThreshold = gesture.touch ? dx > 8 && dx > dy * 0.72 : Math.hypot(dx, dy) > 6;
      if (!crossedThreshold || kit.fitted.includes(gesture.id)) return;
      gesture.started = true;
      setSelected(gesture.id);
      setDragId(gesture.id);
    }
    interaction.current?.drag(gesture.id, event.clientX, event.clientY, gesture.touch);
  }

  function end(event) {
    const gesture = press.current;
    if (!gesture || event.pointerId !== gesture.pointerId) return;
    press.current = null;
    if (!gesture.started) {
      if (Math.hypot(event.clientX - gesture.x, event.clientY - gesture.y) < 18) pick(gesture.id);
      return;
    }
    setDragId(null);
    if (missingParts(model, gesture.id, kit.fitted).length) {
      interaction.current?.cancel();
      return;
    }
    const from = interaction.current?.drop(gesture.id, event.clientX, event.clientY, gesture.touch);
    if (from) fit(gesture.id, from);
  }

  function cancel(event) {
    if (press.current?.pointerId !== event.pointerId) return;
    press.current = null;
    interaction.current?.cancel();
    setDragId(null);
  }

  function changeMode(next) {
    if (press.current) cancel(press.current);
    if (next !== 'menu') lastMode.current = next;
    setMode(next);
    setSelectedDecalId(null);
    if (next === 'photo') setPhotoError('');
  }

  function selectDecal(decal) {
    setSelectedDecalId(decal?.id ?? null);
    if (decal) setDecalColor(decal.color);
  }

  function placeDecal(partId, center, orientation) {
    const id = crypto.getRandomValues(new Uint32Array(4)).join('-');
    const decal = { id, partId, shape: decalShape, color: decalColor, center, orientation };
    setKit((previous) => previous.fitted.includes(partId) ? { ...previous, decals: [...previous.decals, decal] } : previous);
    selectDecal(decal);
  }

  function updateDecal(next) {
    setKit((previous) => {
      if (!previous.fitted.includes(next.partId)) return previous;
      return { ...previous, decals: previous.decals.map((decal) => decal.id === next.id ? next : decal) };
    });
  }

  function changeDecalColor(color) {
    setDecalColor(color);
    if (selectedDecal) updateDecal({ ...selectedDecal, color });
  }

  function rotateSelectedDecal(clockwise) {
    const rotated = interaction.current?.rotate(selectedDecal, clockwise);
    if (rotated) updateDecal(rotated);
  }

  function removeDecal() {
    setKit((previous) => ({ ...previous, decals: previous.decals.filter((decal) => decal.id !== selectedDecalId) }));
    selectDecal(null);
  }

  // Window listeners and the separate 3D renderer need the latest workbench state.
  useLayoutEffect(() => {
    actions.current = { move, end, cancel, fitTarget, fit, pick, decalsActive, decals: kit.decals, selectDecal, placeDecal, updateDecal };
  });
  useEffect(() => {
    const movePointer = (event) => actions.current.move(event);
    const endPointer = (event) => actions.current.end(event);
    const cancelPointer = (event) => actions.current.cancel(event);
    window.addEventListener('pointermove', movePointer, true);
    window.addEventListener('pointerup', endPointer, true);
    window.addEventListener('pointercancel', cancelPointer, true);
    return () => {
      window.removeEventListener('pointermove', movePointer, true);
      window.removeEventListener('pointerup', endPointer, true);
      window.removeEventListener('pointercancel', cancelPointer, true);
    };
  }, []);

  function saveColor() {
    setKit((previous) => previous.savedColors.includes(paintColor) ? previous : {
      ...previous, savedColors: [...previous.savedColors, paintColor],
    });
  }

  function rebuild() {
    setKit((previous) => ({ ...EMPTY_KIT, savedColors: previous.savedColors }));
    setLastFit(null);
    setSelected(model.partIds[0]);
    interaction.current?.reset();
    document.querySelector('.part-scroll')?.scrollTo(0, 0);
  }

  async function takePhoto() {
    setCapturing(true);
    setPhotoError('');
    try {
      const video = photoCamera.live ? photoCamera.videoRef.current : null;
      const photo = await interaction.current?.capture(video, photoCamera.mirrored);
      if (!photo) throw new Error('The renderer returned no photo');
      const url = URL.createObjectURL(photo);
      const link = document.createElement('a');
      link.href = url;
      link.download = model.slug + '.png';
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 30000);
    } catch {
      setPhotoError('The photo could not be saved. Try the shutter again.');
    } finally {
      setCapturing(false);
    }
  }

  let modelStatus = '';
  if (error) {
    modelStatus = building ? 'The 3D view needs WebGL. You can fit parts using the keyboard controls.' : 'The 3D view needs WebGL.';
  } else if (!ready) {
    modelStatus = 'Loading model…';
  }
  const photoStatus = photoActive && (modelStatus || [
    photoCamera.message, kit.fitted.length ? photoError : 'Fit a part to take a photo.',
  ].filter(Boolean).join(' '));

  return (
    <main className="workshop" aria-label={model.name} data-mode={mode}>
      <aside className="rail" aria-label={MODES.find(({ id }) => id === mode)?.label ?? 'Tools'}>
        <BackButton ref={backRef} onClick={mode === 'menu' ? onBack : () => changeMode('menu')} />
        {mode === 'menu' && <ModeMenu menuRef={menuRef} onMode={changeMode} />}
        {building && <PartsRail model={model} kit={kit} selected={assemblySelection} thumbnails={thumbnails} dragId={dragId}
          pick={pick} start={start} />}
        {painting && <SavedColors color={paintColor} savedColors={kit.savedColors} onColor={setPaintColor} />}
        {decalsActive && <DecalTools shape={decalShape} color={decalColor} selected={selectedDecal}
          onShape={(shape) => { setDecalShape(shape); selectDecal(null); }} onColor={changeDecalColor}
          onRotate={rotateSelectedDecal} onRemove={removeDecal} />}
      </aside>
      {painting && <PaintControls color={paintColor} saved={kit.savedColors.includes(paintColor)}
        onColor={setPaintColor} onSave={saveColor} />}
      <div className="stage" data-dragging={Boolean(dragId)} data-painting={painting} data-decals={decalsActive}>
        {photoActive && <video ref={photoCamera.videoRef} className="photo-feed" autoPlay playsInline muted aria-hidden="true"
          data-live={photoCamera.live} data-mirrored={photoCamera.mirrored} />}
        <div className="canvas" aria-label={photoActive ? 'Camera view' : '3D assembly area'}>
          <Workbench3D model={model} mode={mode} liveCamera={photoCamera.live} kit={kit} selected={assemblySelection} fitTarget={fitTarget} dragId={dragId}
            lastFit={lastFit} reduced={reduced} selectedDecalId={decalsActive ? selectedDecalId : null}
            actions={actions} interaction={interaction}
            onThumbnails={partsReady} onError={renderError} />
        </div>
        {photoActive ? (
          <>
            <div className="viewfinder" aria-hidden="true"><i /><i /><i /><i /></div>
            {photoCamera.supported && <CameraSource {...photoCamera} />}
            <button className="shutter" type="button" aria-label="Take and download photo" title="Take and download photo"
              disabled={!ready || error || !kit.fitted.length || photoCamera.opening} aria-disabled={capturing}
              onClick={capturing ? undefined : takePhoto} />
            {photoStatus && <p className="photo-status" role="status">{photoStatus}</p>}
          </>
        ) : <Progress model={model} count={kit.fitted.length} status={modelStatus} />}
        {(fitTarget || (building && complete)) && <div className="stage-actions">
          {fitTarget && <button className="keyboard-fit" type="button" onClick={() => fit(fitTarget)}>
            Fit {model.parts[fitTarget].name.toLowerCase()}
          </button>}
          {building && complete && <button type="button" className="tool-button" onClick={rebuild}>
            <RotateCcw aria-hidden="true" size={15} /> Build again
          </button>}
        </div>}
        <audio ref={snapAudio} src={partSnap} preload="auto" hidden />
      </div>
    </main>
  );
}
