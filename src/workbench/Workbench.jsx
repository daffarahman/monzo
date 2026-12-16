import React, { useCallback, useEffect, useLayoutEffect, useMemo, useReducer, useRef, useState } from 'react';
import { Camera, ChevronDown, LampDesk, LibraryBig, Paintbrush, Scan, Sticker, Vibrate, Wrench } from 'lucide-react';
import Workbench3D from './Workbench3D.jsx';
import ManualBook, { ManualCover } from './ManualBook.jsx';
import PartsTray from './PartsTray.jsx';
import { HistoryButtons, PartActions, PartDialog } from './PartActions.jsx';
import { createHistory, editHistory } from './history.js';
import { createTrays } from '../../models/trays.js';
import useWorkbenchPlace from './useWorkbenchPlace.js';
import ColorPalette from './ColorPalette.jsx';
import PaintStation from './PaintStation.jsx';
import { coating, paintPart, partPaint } from './finishes.js';
import DecalTools from './DecalTools.jsx';
import DecalControls from './DecalControls.jsx';
import IconButton from '../ui/IconButton.jsx';
import { EMPTY_KIT, PRIMER, WHITE, detachParts, missingParts, nextPart, removalGroup } from './kit.js';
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

function Progress({ item, count, status }) {
  const { model, name, number } = item;
  const percentage = Math.round(count * 100 / model.partIds.length);
  return (
    <header className="build-head">
      <h1>{name || model.name}{number > 1 && ' · #' + number}</h1>
      <div className="progress">
        <progress aria-label="Parts fitted" aria-valuetext={`${percentage}%`} value={count} max={model.partIds.length} />
        <span aria-hidden="true">{percentage}%</span>
      </div>
      {status && <p className="model-status" role="status">{status}</p>}
    </header>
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

export default function Workbench({ item, onSaveBuild, onDisplay, savedColors, onSaveColor, savedPaints, onSavePaint, onBack, viewModel, opening }) {
  const { model } = item;
  const [history, dispatch] = useReducer(editHistory, item.kit, createHistory);
  const { kit } = history;
  function setKit(update, group) {
    dispatch({ type: 'edit', update, group, time: performance.now() });
  }
  const [dialog, setDialog] = useState(null);
  const [hint, setHint] = useState(false);
  const [drawer, setDrawer] = useState('compact');
  const [vibrate, setVibrate] = useState(() => {
    try { return localStorage.getItem('kito:vibrate') === 'true'; } catch { return false; }
  });
  const { trays, codes } = useMemo(() => createTrays(model), [model]);
  const { mode, setMode, spread, setSpread, tray, setTray, resetPlace, revision, getPlace,
    initialView, saveView, getScroll, saveScroll } = useWorkbenchPlace(model, trays, viewModel);
  const [selected, setSelected] = useState(null);
  const [brush, setBrush] = useState({ color: PRIMER, ...coating(), opacity: 1 });
  const [sampling, setSampling] = useState(false);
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
  const lastMode = useRef(mode === 'menu' ? 'build' : mode);
  const returnedPart = useRef(null);
  const interaction = useRef();
  const decalControls = useRef(null);
  const press = useRef(null);
  const actions = useRef();
  const snapAudio = useRef(null);
  const reduced = useRef(window.matchMedia('(prefers-reduced-motion: reduce)').matches).current;

  useEffect(() => { onSaveBuild(item.id, model, kit); }, [item.id, model, kit, onSaveBuild]);
  useLayoutEffect(() => {
    if (opening) return;
    const focus = mode === 'menu'
      ? menuRef.current?.querySelector(`[data-mode="${lastMode.current}"]`)
      : backRef.current;
    focus?.focus({ preventScroll: true });
  }, [mode, opening]);
  const renderError = useCallback(() => setError(true), []);
  const partsReady = useCallback((meshes, renderer) => {
    setAssets({ thumbnails: {}, meshes, renderer });
    dispatch({ type: 'restore', update: (previous) => restoreDecals(previous, model.parts, meshes, model.previousPivots) });
  }, [model]);

  const building = mode === 'build';
  const painting = mode === 'paint';
  const decalsActive = mode === 'stickers';
  const photoActive = mode === 'photo';
  const photoCamera = usePhotoCamera(photoActive);
  const assemblySelection = building ? selected : null;
  const unfitted = assemblySelection && !kit.fitted.includes(assemblySelection);
  const fitTarget = unfitted && !missingParts(model, selected, kit.fitted).length ? selected : null;
  const keyboardTarget = building && !selected ? nextPart(model, kit.fitted) : fitTarget;
  const removal = assemblySelection && !unfitted ? removalGroup(model, kit.fitted, selected) : [];
  const visibleDecals = useMemo(() => kit.decals.filter(({ partId }) => kit.fitted.includes(partId)), [kit.decals, kit.fitted]);
  const selectedDecal = kit.decals.find((decal) => decal.id === selectedDecalId);
  const canDisassemble = mode === 'menu' && (kit.fitted.length > 0 || kit.decals.length > 0 || Object.keys(kit.paint).length > 0);
  const ready = assets !== null;
  const complete = kit.fitted.length === model.partIds.length;

  function selectPart(id) {
    setSelected(id);
    setHint(false);
    if (id) setDrawer('compact');
  }

  function pick(id) {
    if (building) selectPart(id);
    if (painting && sampling) {
      setBrush(partPaint(id, model.parts[id], kit));
      setSampling(false);
    } else if (painting) {
      setKit((previous) => paintPart(previous, model, id, brush));
    }
  }

  function fit(id, from = null) {
    if (kit.fitted.includes(id) || missingParts(model, id, kit.fitted).length) return;
    setKit((previous) => previous.fitted.includes(id) ? previous : { ...previous, fitted: [...previous.fitted, id] });
    setLastFit({ id, from });
    selectPart(null);

    const sound = snapAudio.current;
    sound.currentTime = 0;
    sound.play().catch(() => {});
    if (vibrate) navigator.vibrate?.(12);
  }

  function start(event, id) {
    if (!event.isPrimary || event.button !== 0) return;
    press.current = {
      id, pointerId: event.pointerId, x: event.clientX, y: event.clientY, started: false,
      touch: event.pointerType === 'touch', horizontal: getComputedStyle(event.currentTarget).touchAction === 'pan-x',
    };
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function move(event) {
    const gesture = press.current;
    if (!gesture || event.pointerId !== gesture.pointerId) return;
    const dx = Math.abs(event.clientX - gesture.x);
    const dy = Math.abs(event.clientY - gesture.y);
    if (!gesture.started) {
      const across = gesture.horizontal ? dy : dx;
      const along = gesture.horizontal ? dx : dy;
      const crossedThreshold = gesture.touch ? across > 8 && across > along * 0.85 : Math.hypot(dx, dy) > 6;
      if (!crossedThreshold || kit.fitted.includes(gesture.id)) return;
      gesture.started = true;
      setSelected(gesture.id);
      setHint(false);
      setDragId(gesture.id);
    }
    interaction.current?.drag(gesture.id, event.clientX, event.clientY, gesture.touch);
  }

  function end(event) {
    const gesture = press.current;
    if (!gesture || event.pointerId !== gesture.pointerId) return;
    press.current = null;
    if (!gesture.started) {
      if (Math.hypot(event.clientX - gesture.x, event.clientY - gesture.y) < 9) pick(gesture.id);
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
    setSampling(false);
    selectPart(null);
    setDrawer('compact');
    setSelectedDecalId(null);
    if (next === 'photo') setPhotoError('');
  }

  function changeTray(letter) {
    if (letter === tray) return;
    if (press.current) cancel(press.current);
    selectPart(null);
    setTray(letter);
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
    const field = Object.keys(changes)[0];
    if (selectedDecal[field] === changes[field]) return;
    setKit((previous) => ({ ...previous, decals: previous.decals.map((decal) => decal.id === selectedDecalId
      ? { ...decal, ...changes } : decal) }), selectedDecalId + ':' + field);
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

  function stepHistory(type) {
    const entry = (type === 'undo' ? history.past : history.future).at(-1);
    if (dialog || photoActive || !entry) return;
    if (press.current) cancel(press.current);
    dispatch({ type, place: getPlace() });
    if (entry.place) {
      resetPlace(entry.place);
      interaction.current?.reset(entry.place.view);
    }
    setLastFit(null);
    selectPart(null);
    selectDecal(null);
  }

  function keyDown(event) {
    if (opening || dialog || event.defaultPrevented || event.target.closest?.('input, textarea, select, [contenteditable]')) return;
    if (event.key === 'Escape') { selectPart(null); setSampling(false); }
    if (!(event.ctrlKey || event.metaKey) || event.altKey || photoActive) return;
    const key = event.key.toLowerCase();
    if (key !== 'z' && key !== 'y') return;
    event.preventDefault();
    stepHistory(key === 'y' || event.shiftKey ? 'redo' : 'undo');
  }

  function removeSelected() {
    returnedPart.current = selected;
    setKit((previous) => detachParts(previous, removal));
    setLastFit(null);
    setTray(codes[selected][0]);
    setDrawer('compact');
    selectPart(null);
    setDialog(null);
  }

  useLayoutEffect(() => {
    if (!returnedPart.current) return;
    const slot = backRef.current.parentElement.querySelector(`[data-part="${CSS.escape(returnedPart.current)}"]`);
    slot?.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'instant' });
    returnedPart.current = null;
  }, [kit.fitted]);

  // Window listeners and the separate 3D renderer need the latest workbench state.
  useLayoutEffect(() => {
    actions.current = { move, end, cancel, keyDown, fitTarget, fit, pick, decalsActive, decals: visibleDecals, selectDecal, placeDecal, updateDecal };
  });
  useEffect(() => {
    const movePointer = (event) => actions.current.move(event);
    const endPointer = (event) => actions.current.end(event);
    const cancelPointer = (event) => actions.current.cancel(event);
    const loseFocus = () => { if (press.current) actions.current.cancel(press.current); };
    const shortcut = (event) => actions.current.keyDown(event);
    window.addEventListener('keydown', shortcut);
    window.addEventListener('blur', loseFocus);
    window.addEventListener('pointermove', movePointer, true);
    window.addEventListener('pointerup', endPointer, true);
    window.addEventListener('pointercancel', cancelPointer, true);
    return () => {
      window.removeEventListener('keydown', shortcut);
      window.removeEventListener('blur', loseFocus);
      window.removeEventListener('pointermove', movePointer, true);
      window.removeEventListener('pointerup', endPointer, true);
      window.removeEventListener('pointercancel', cancelPointer, true);
    };
  }, []);

  function disassemble() {
    setDialog(null);
    dispatch({ type: 'edit', update: () => EMPTY_KIT, place: getPlace() });
    resetPlace();
    setLastFit(null);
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
    <main className="workshop" inert={opening} aria-label={model.name} data-mode={mode} data-drawer={drawer}>
      {!photoActive && <HistoryButtons history={history} onStep={stepHistory} />}
      <aside className="rail" aria-label={MODES.find(({ id }) => id === mode)?.label ?? 'Tools'}>
        <BackButton ref={backRef} onClick={mode === 'menu' ? onBack : () => changeMode('menu')} />
        {mode === 'menu' && <ModeMenu menuRef={menuRef} onMode={changeMode} />}
        {building && <PartsTray key={revision} model={model} trays={trays} codes={codes} active={tray} onTray={changeTray}
          drawer={drawer} onDrawer={setDrawer}
          getScroll={getScroll} saveScroll={saveScroll} kit={kit} selected={assemblySelection}
          assets={assets} dragId={dragId} pick={pick} start={start} />}
      </aside>
      {painting && <PaintStation brush={brush} renderer={assets?.renderer} sampling={sampling}
        onSample={() => setSampling(!sampling)} onBrush={(paint) => { setBrush(paint); setSampling(false); }}
        savedColors={savedColors} savedPaints={savedPaints} onSave={onSavePaint} />}
      {decalsActive && <ColorPalette label="Sticker" color={decalColor}
        savedColors={savedColors} onColor={changeDecalColor} onSave={() => onSaveColor(decalColor)} />}
      {decalsActive && <div className="sticker-tools">
        <DecalTools shape={decalShape} text={decalText} selected={selectedDecal}
          onShape={(shape) => { setDecalShape(shape); selectDecal(null); }} onText={changeDecalText} />
      </div>}
      <div className="stage" data-dragging={Boolean(dragId)} data-painting={painting} data-decals={decalsActive}>
        {photoActive && <video ref={photoCamera.videoRef} className="photo-feed" autoPlay playsInline muted aria-hidden="true"
          data-live={photoCamera.live} data-mirrored={photoCamera.mirrored} />}
        <div className="canvas" aria-label={photoActive ? 'Camera view' : '3D assembly area'}>
          <Workbench3D model={model} mode={mode} liveCamera={photoCamera.live} kit={kit} selected={assemblySelection} fitTarget={fitTarget} dragId={dragId}
            hint={hint} visibleDecals={visibleDecals}
            initialView={initialView} saveView={saveView}
            lastFit={lastFit} reduced={reduced} selectedDecalId={decalsActive ? selectedDecalId : null}
            actions={actions} interaction={interaction} decalControls={decalControls}
            opening={opening} onReady={partsReady} onError={renderError} />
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
        ) : <Progress item={item} count={kit.fitted.length} status={!opening && modelStatus} />}
        {building && !error && (ready
          ? <ManualBook model={model} codes={codes} assets={assets} spread={spread}
            onSpreadChange={setSpread} reduced={reduced} />
          : <ManualCover model={model} />)}
        {assemblySelection && !dragId && ready && <PartActions model={model} codes={codes} kit={kit} id={selected}
          hint={hint} toggleHint={() => setHint(!hint)} onInspect={() => setDialog('inspect')}
          onRemove={() => removal.length > 1 ? setDialog('remove') : removeSelected()} onClose={() => selectPart(null)} />}
        {decalsActive && selectedDecal && <DecalControls key={selectedDecal.id} ref={decalControls}
          decal={selectedDecal} interaction={interaction} onUpdate={updateDecal} onRemove={removeDecal} />}
        {(keyboardTarget || mode === 'menu' || (building && complete && !selected)) && <div className="stage-actions">
          {building && complete && <button className="display-build" type="button" onClick={onDisplay}>
            <LampDesk aria-hidden="true" size={18} /> View on shelf
          </button>}
          {keyboardTarget && <button className="keyboard-fit" type="button" onClick={() => fit(keyboardTarget)}>
            Fit {model.parts[keyboardTarget].name.toLowerCase()}
          </button>}
          {mode === 'menu' && <IconButton icon={LibraryBig} label="My Collections" showLabel onClick={onDisplay} />}
          {mode === 'menu' && <IconButton icon={Scan} label="Reset View" showLabel
            onClick={() => interaction.current?.reset()} />}
          {mode === 'menu' && navigator.vibrate && <IconButton icon={Vibrate} label="Vibration" showLabel
            aria-pressed={vibrate} onClick={() => {
              setVibrate(!vibrate);
              try { localStorage.setItem('kito:vibrate', String(!vibrate)); } catch { /* Session only. */ }
              if (!vibrate) navigator.vibrate(12);
            }} />}
          {canDisassemble && <IconButton icon={DisassembleIcon} label="Disassemble" showLabel onClick={() => setDialog('disassemble')}
            title="Return all parts to the tray and clear paint and stickers" />}
        </div>}
        <audio ref={snapAudio} src={partSnap} preload="auto" hidden />
      </div>
      {dialog && <PartDialog type={dialog} model={model} codes={codes} kit={kit} id={selected} assets={assets}
        removal={removal} onClose={() => setDialog(null)} onConfirm={dialog === 'disassemble' ? disassemble : removeSelected} />}
    </main>
  );
}
