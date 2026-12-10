import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { Camera, Check, ChevronDown, ChevronLeft, Lock, Paintbrush, RotateCcw, Save, Sticker, Wrench } from 'lucide-react';
import '@fontsource/inter/latin-400.css';
import '@fontsource/inter/latin-500.css';
import '@fontsource/inter/latin-600.css';
import '@fontsource/inter/latin-700.css';
import Workbench3D from './Workbench3D.jsx';
import ColorPicker from './ColorPicker.jsx';
import DecalTools from './DecalTools.jsx';
import IconButton from './IconButton.jsx';
import { EMPTY_KIT, GROUPS, IDS, PARTS, PRIMER, missingParts, nextPart, readKit, saveKit } from './kit.js';
import partSnap from './assets/part-snap.wav';
import usePhotoCamera from './usePhotoCamera.js';
import './style.css';

const SOURCE = 'https://sketchfab.com/3d-models/sca-shuttle-carrier-aircraft-nasa-747-boeing-ac50e8a37da14a1d9e59de4022ccc741';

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

function PartsRail({ kit, selected, thumbnails, dragId, pick, start }) {
  return (
    <div className="rail-scroll part-scroll" role="group" aria-label="Parts">
      {GROUPS.map(({ name, parts, showHeading = true }) => (
        <section className="part-group" aria-label={name} key={name}>
          {showHeading && <h2>{name}</h2>}
          {parts.map((id) => {
            const fitted = kit.fitted.includes(id);
            const locked = !fitted && missingParts(id, kit.fitted).length > 0;
            const state = fitted ? 'fitted' : locked ? 'requires other parts' : 'ready to fit';
            return (
              <button type="button" key={id} className="part"
                data-part={id} data-state={fitted ? 'fitted' : locked ? 'locked' : 'ready'}
                data-dragging={dragId === id || undefined} aria-pressed={selected === id}
                aria-label={`${PARTS[id].name}, ${state}`}
                onPointerDown={(event) => start(event, id)}
                onClick={(event) => { if (event.detail === 0) pick(id); }}>
                {thumbnails[id] && <img src={thumbnails[id]} alt="" draggable={false} />}
                {(fitted || locked) && <span className="part-mark" aria-hidden="true">
                  {fitted ? <Check size={15} strokeWidth={3} /> : <Lock size={13} strokeWidth={2.5} />}
                </span>}
              </button>
            );
          })}
        </section>
      ))}
    </div>
  );
}

function Progress({ count }) {
  const percentage = Math.round(count * 100 / IDS.length);
  return (
    <header className="build-head">
      <h1>747 Shuttle Carrier</h1>
      <div className="progress">
        <progress aria-label="Parts fitted" aria-valuetext={`${percentage}%`} value={count} max={IDS.length} />
        <span aria-hidden="true">{percentage}%</span>
      </div>
    </header>
  );
}

function SavedColors({ color, savedColors, onColor }) {
  if (!savedColors.length) return null;
  return (
    <div className="rail-scroll paint-swatches" role="group" aria-labelledby="saved-colors">
      <h2 id="saved-colors">Saved colors</h2>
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

function App() {
  const [kit, setKit] = useState(readKit);
  const [selected, setSelected] = useState(() => nextPart(kit.fitted) ?? null);
  const [paintColor, setPaintColor] = useState(PRIMER);
  const [mode, setMode] = useState('menu');
  const [decalShape, setDecalShape] = useState('square');
  const [decalColor, setDecalColor] = useState('#b8412c');
  const [selectedDecalId, setSelectedDecalId] = useState(null);
  const [thumbnails, setThumbnails] = useState({});
  const [dragId, setDragId] = useState(null);
  const [lastFit, setLastFit] = useState(null);
  const [notice, setNotice] = useState('');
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

  useEffect(() => { saveKit(kit); }, [kit]);
  useLayoutEffect(() => {
    const focus = mode === 'menu'
      ? menuRef.current?.querySelector(`[data-mode="${lastMode.current}"]`)
      : backRef.current;
    focus?.focus({ preventScroll: true });
  }, [mode]);
  const renderError = useCallback(() => setError(true), []);

  const building = mode === 'build';
  const painting = mode === 'paint';
  const decalsActive = mode === 'stickers';
  const photoActive = mode === 'photo';
  const photoCamera = usePhotoCamera(photoActive);
  const assemblySelection = building ? selected : null;
  const unfitted = assemblySelection && !kit.fitted.includes(assemblySelection);
  const pending = unfitted ? missingParts(assemblySelection, kit.fitted) : [];
  const fitTarget = unfitted && !pending.length ? assemblySelection : null;
  const selectedDecal = kit.decals.find((decal) => decal.id === selectedDecalId);
  const complete = kit.fitted.length === IDS.length;
  const ready = Object.keys(thumbnails).length > 0;
  const needsLabel = (ids) => ids.map((id) => PARTS[id].name.toLowerCase()).join(' and ');

  function choose(id) {
    setSelected(id);
    setNotice('');
  }

  function pick(id) {
    if (building) choose(id);
    if (painting) {
      setKit((previous) => {
        if (!previous.fitted.includes(id) || (previous.paint[id] || PRIMER) === paintColor) return previous;
        return { ...previous, paint: { ...previous.paint, [id]: paintColor } };
      });
    }
  }

  function fit(id, from = null) {
    if (kit.fitted.includes(id)) return;
    const missing = missingParts(id, kit.fitted);
    if (missing.length) {
      setNotice(`Fit the ${needsLabel(missing)} first.`);
      return;
    }
    const updated = [...kit.fitted, id];
    setKit((previous) => previous.fitted.includes(id) ? previous : { ...previous, fitted: [...previous.fitted, id] });
    setLastFit({ id, from });
    setSelected(nextPart(updated) ?? null);
    setNotice('');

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
      choose(gesture.id);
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
    const missing = missingParts(gesture.id, kit.fitted);
    if (missing.length) {
      interaction.current?.cancel();
      setNotice(`Fit the ${needsLabel(missing)} first.`);
      return;
    }
    const from = interaction.current?.drop(gesture.id, event.clientX, event.clientY, gesture.touch);
    if (from) fit(gesture.id, from);
    else setNotice('Drag closer to the fitting position until it lights up.');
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
    setNotice('');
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
    choose(IDS[0]);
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
      link.download = '747-shuttle-carrier.png';
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 30000);
    } catch {
      setPhotoError('The photo could not be saved. Try the shutter again.');
    } finally {
      setCapturing(false);
    }
  }

  let stageMessage = notice;
  if (error) {
    stageMessage = building ? 'The 3D view needs WebGL. You can fit parts using the keyboard controls.' : 'The 3D view needs WebGL.';
  } else if (!ready) {
    stageMessage = 'Loading model…';
  } else if (photoActive) {
    stageMessage = [photoCamera.message, kit.fitted.length ? photoError : 'Fit a part to take a photo.'].filter(Boolean).join(' ');
  } else if (painting) {
    stageMessage = kit.fitted.length ? 'Click or tap a fitted part to paint it.' : 'Fit a part before painting.';
  } else if (decalsActive) {
    stageMessage = selectedDecal ? 'Drag the decal to move it.'
      : kit.fitted.length ? 'Click or tap a part to place a sticker.' : 'Fit a part before adding stickers.';
  } else if (building && !notice) {
    if (pending.length) stageMessage = `Fit the ${needsLabel(pending)} first.`;
    else if (dragId) stageMessage = `Fit the ${PARTS[dragId].name.toLowerCase()}`;
    else if (!kit.fitted.length) stageMessage = 'Drag a part from the sidebar to see where it fits.';
  } else if (mode === 'menu' && !kit.fitted.length) {
    stageMessage = 'Choose Build to fit your first part.';
  }

  return (
    <main className="workshop" aria-label="Shuttle Carrier model kit" data-mode={mode}>
      <aside className="rail" aria-label={MODES.find(({ id }) => id === mode)?.label ?? 'Tools'}>
        {mode === 'menu' ? <ModeMenu menuRef={menuRef} onMode={changeMode} /> : (
          <button ref={backRef} type="button" className="mode-back" onClick={() => changeMode('menu')}>
            <ChevronLeft aria-hidden="true" size={19} /> Back
          </button>
        )}
        {building && <PartsRail kit={kit} selected={assemblySelection} thumbnails={thumbnails} dragId={dragId}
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
          <Workbench3D mode={mode} liveCamera={photoCamera.live} kit={kit} selected={assemblySelection} fitTarget={fitTarget} dragId={dragId}
            lastFit={lastFit} reduced={reduced} selectedDecalId={decalsActive ? selectedDecalId : null}
            actions={actions} interaction={interaction}
            onThumbnails={setThumbnails} onError={renderError} />
        </div>
        {photoActive ? (
          <>
            <div className="viewfinder" aria-hidden="true"><i /><i /><i /><i /></div>
            {photoCamera.supported && <CameraSource {...photoCamera} />}
            <button className="shutter" type="button" aria-label="Take and download photo" title="Take and download photo"
              disabled={!ready || error || !kit.fitted.length || photoCamera.opening} aria-disabled={capturing}
              onClick={capturing ? undefined : takePhoto} />
          </>
        ) : <Progress count={kit.fitted.length} />}
        <div className="stage-note">
          <p role="status">{stageMessage}</p>
          {fitTarget && <button className="keyboard-fit" type="button" onClick={() => fit(fitTarget)}>
            Fit {PARTS[fitTarget].name.toLowerCase()}
          </button>}
          {building && complete && <button type="button" className="tool-button" onClick={rebuild}>
            <RotateCcw aria-hidden="true" size={15} /> Build again
          </button>}
        </div>
        {!photoActive && <footer className="credit">
          <a href={SOURCE} title="Model by zairiq-zairiq-123-pixar-cars-bfdi, adapted for this kit">Model credit</a>
          <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>
        </footer>}
        <audio ref={snapAudio} src={partSnap} preload="auto" hidden />
      </div>
    </main>
  );
}

createRoot(document.getElementById('root')).render(<App />);
