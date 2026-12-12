import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Camera, ChevronDown, Paintbrush, Sticker, Wrench } from 'lucide-react';
import Workbench3D from './Workbench3D.jsx';
import ManualBook from './ManualBook.jsx';
import ColorPalette from './ColorPalette.jsx';
import DecalTools from './DecalTools.jsx';
import DecalControls from './DecalControls.jsx';
import IconButton from '../ui/IconButton.jsx';
import { EMPTY_KIT, PRIMER, WHITE, missingParts, nextPart, readKit, saveKit } from './kit.js';
import { readStickerText } from './decals.js';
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

function DisassembleIcon({ size, ...props }) {
  return (
    <svg {...props} width={size} height={size} viewBox="0 0 24 24" fill="none"
      stroke="currentColor" strokeLinecap="round" strokeLinejoin="round">
      <path d="m10.4 9.8-.7-.7a3.9 3.9 0 0 0-5.5 5.5l2 2m2.3 2 1.3 1.3a3.9 3.9 0 0 0 5.5-5.5l-.9-.9" strokeWidth="3" />
      <path d="m12.1 7.2-1-2.9m2.2 5 .9-4.1 2.2 2.8 3.3-1.4-1.2 3.4 3.2 1.4-4.5 1.2" strokeWidth="1.2" />
    </svg>
  );
}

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

function shuffleParts(ids) {
  const order = [...ids];
  for (let i = order.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  return order;
}

function PartsRail({ model, order, fitted, selected, thumbnails, dragId, pick, start, reduced }) {
  const list = useRef(null);
  const remaining = useMemo(() => {
    const installed = new Set(fitted);
    return order.filter((id) => !installed.has(id));
  }, [order, fitted]);
  const previous = useRef(remaining);
  useLayoutEffect(() => {
    const rows = list.current.children;
    const before = previous.current;
    previous.current = remaining;
    if (reduced || remaining.length >= before.length || rows.length < 2) return;
    const gap = rows[1].offsetTop - rows[0].offsetTop;
    const first = remaining.findIndex((id, i) => before[i] !== id);
    if (first < 0) return;
    const { scrollTop, clientHeight } = list.current;
    const end = Math.min(rows.length, Math.ceil((scrollTop + clientHeight) / gap));
    for (let i = Math.max(first, Math.floor(scrollTop / gap)); i < end; i++) {
      rows[i].animate([{ transform: `translateY(${gap}px)` }, { transform: 'none' }],
        { duration: 240, easing: 'cubic-bezier(.22,.68,.22,1)' });
    }
  }, [remaining, reduced]);
  return (
    <div ref={list} className="rail-scroll part-scroll" role="group" aria-label="Parts">
      {remaining.map((id) => (
        <button type="button" key={id} className="part" data-part={id}
          data-dragging={dragId === id || undefined} aria-pressed={selected === id}
          aria-label={model.parts[id].name}
          onPointerDown={(event) => start(event, id)}
          onClick={(event) => { if (event.detail === 0) pick(id); }}>
          {thumbnails[id] && <img src={thumbnails[id]} alt="" draggable={false} />}
        </button>
      ))}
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

function PaintOpacity({ opacity, onOpacity }) {
  return (
    <label className="paint-opacity">
      <span>Opacity</span>
      <input type="range" min={0} max={100} value={opacity} aria-valuetext={`${opacity}%`}
        onChange={(event) => onOpacity(event.target.valueAsNumber)} />
      <span aria-hidden="true">{opacity}%</span>
    </label>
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
  const [partOrder, setPartOrder] = useState(() => shuffleParts(model.partIds));
  const [manualSpread, setManualSpread] = useState(0);
  const [selected, setSelected] = useState(() => nextPart(model, kit.fitted) ?? null);
  const [paintColor, setPaintColor] = useState(PRIMER);
  const [paintOpacity, setPaintOpacity] = useState(100);
  const [mode, setMode] = useState('menu');
  const [decalShape, setDecalShape] = useState('square');
  const [decalColor, setDecalColor] = useState(WHITE);
  const [decalText, setDecalText] = useState('');
  const [selectedDecalId, setSelectedDecalId] = useState(null);
  const [assets, setAssets] = useState(null);
  const [dragId, setDragId] = useState(null);
  const [lastFit, setLastFit] = useState(null);
  const [error, setError] = useState(false);
  const [capturing, setCapturing] = useState(false);
  const [photoError, setPhotoError] = useState('');
  const menuRef = useRef(null);
  const backRef = useRef(null);
  const lastMode = useRef(null);
  const interaction = useRef();
  const decalControls = useRef(null);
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
  const partsReady = useCallback((thumbnails, meshes, renderer) => {
    setAssets({ thumbnails, meshes, renderer });
    setKit((previous) => restoreDecals(previous, model.parts, meshes, model.previousPivots));
  }, [model]);

  const building = mode === 'build';
  const painting = mode === 'paint';
  const decalsActive = mode === 'stickers';
  const paletteColor = painting ? paintColor : decalColor;
  const photoActive = mode === 'photo';
  const photoCamera = usePhotoCamera(photoActive);
  const assemblySelection = building ? selected : null;
  const unfitted = assemblySelection && !kit.fitted.includes(assemblySelection);
  const fitTarget = unfitted && !missingParts(model, assemblySelection, kit.fitted).length ? assemblySelection : null;
  const selectedDecal = kit.decals.find((decal) => decal.id === selectedDecalId);
  const canDisassemble = mode === 'menu' && kit.fitted.length > 0;
  const ready = assets !== null;

  function pick(id) {
    if (building) setSelected(id);
    if (painting) {
      const opacity = paintOpacity / 100;
      setKit((previous) => {
        if (!previous.fitted.includes(id)) return previous;
        const currentColor = previous.paint[id] ?? model.parts[id].defaultColor ?? PRIMER;
        const currentOpacity = previous.opacity[id] ?? model.parts[id].defaultOpacity ?? 1;
        if (currentColor === paintColor && currentOpacity === opacity) return previous;
        return {
          ...previous,
          paint: { ...previous.paint, [id]: paintColor },
          opacity: { ...previous.opacity, [id]: opacity },
        };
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
    const text = decalShape === 'text' ? readStickerText(decalText) : '';
    if (decalShape === 'text' && !text) return;
    const id = crypto.getRandomValues(new Uint32Array(4)).join('-');
    const decal = { id, partId, shape: decalShape, color: decalColor, center, orientation, scale: 1,
      ...(text && { text }) };
    setKit((previous) => previous.fitted.includes(partId) ? { ...previous, decals: [...previous.decals, decal] } : previous);
    selectDecal(decal);
  }

  function updateDecal({ id, partId, center, orientation, scale }) {
    setKit((previous) => {
      if (!previous.fitted.includes(partId)) return previous;
      return { ...previous, decals: previous.decals.map((decal) => decal.id === id
        ? { ...decal, partId, center, orientation, scale } : decal) };
    });
  }

  function editSelectedDecal(changes) {
    setKit((previous) => ({ ...previous, decals: previous.decals.map((decal) => decal.id === selectedDecalId
      ? { ...decal, ...changes } : decal) }));
  }

  function changeDecalColor(color) {
    setDecalColor(color);
    if (selectedDecal) editSelectedDecal({ color });
  }

  function changeDecalText(value) {
    if (!selectedDecal) {
      setDecalText(value);
      return;
    }
    const text = readStickerText(value);
    if (text && text !== selectedDecal.text) editSelectedDecal({ text });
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

  function saveColor(color) {
    setKit((previous) => previous.savedColors.includes(color) ? previous : {
      ...previous, savedColors: [...previous.savedColors, color],
    });
  }

  function disassemble() {
    setKit((previous) => ({ ...EMPTY_KIT, savedColors: previous.savedColors }));
    setPartOrder(shuffleParts(model.partIds));
    setLastFit(null);
    setSelected(nextPart(model, EMPTY_KIT.fitted) ?? null);
    interaction.current?.reset();
    changeMode('build');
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
        {building && <PartsRail model={model} order={partOrder} fitted={kit.fitted} selected={assemblySelection}
          thumbnails={assets?.thumbnails ?? {}} dragId={dragId} pick={pick} start={start} reduced={reduced} />}
      </aside>
      {(painting || decalsActive) && <ColorPalette label={painting ? 'Paint' : 'Sticker'} color={paletteColor}
        savedColors={kit.savedColors} onColor={painting ? setPaintColor : changeDecalColor} onSave={() => saveColor(paletteColor)}>
        {painting && <PaintOpacity opacity={paintOpacity} onOpacity={setPaintOpacity} />}
      </ColorPalette>}
      {decalsActive && <div className="sticker-tools">
        <DecalTools shape={decalShape} text={decalText} selected={selectedDecal}
          onShape={(shape) => { setDecalShape(shape); selectDecal(null); }} onText={changeDecalText} />
      </div>}
      <div className="stage" data-dragging={Boolean(dragId)} data-painting={painting} data-decals={decalsActive}>
        {photoActive && <video ref={photoCamera.videoRef} className="photo-feed" autoPlay playsInline muted aria-hidden="true"
          data-live={photoCamera.live} data-mirrored={photoCamera.mirrored} />}
        <div className="canvas" aria-label={photoActive ? 'Camera view' : '3D assembly area'}>
          <Workbench3D model={model} mode={mode} liveCamera={photoCamera.live} kit={kit} selected={assemblySelection} fitTarget={fitTarget} dragId={dragId}
            lastFit={lastFit} reduced={reduced} selectedDecalId={decalsActive ? selectedDecalId : null}
            actions={actions} interaction={interaction} decalControls={decalControls}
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
        {building && ready && !error && <ManualBook model={model} assets={assets} spread={manualSpread}
          onSpreadChange={setManualSpread} reduced={reduced} />}
        {decalsActive && selectedDecal && <DecalControls key={selectedDecal.id} ref={decalControls}
          decal={selectedDecal} interaction={interaction} onUpdate={updateDecal} onRemove={removeDecal} />}
        {(fitTarget || canDisassemble) && <div className="stage-actions">
          {fitTarget && <button className="keyboard-fit" type="button" onClick={() => fit(fitTarget)}>
            Fit {model.parts[fitTarget].name.toLowerCase()}
          </button>}
          {canDisassemble && <IconButton icon={DisassembleIcon} label="Disassemble" showLabel onClick={disassemble}
            title="Return all parts to the tray and clear paint and stickers" />}
        </div>}
        <audio ref={snapAudio} src={partSnap} preload="auto" hidden />
      </div>
    </main>
  );
}
