import React, { useLayoutEffect, useRef } from 'react';
import { Canvas, useThree } from '@react-three/fiber';
import { Vector3 } from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { Box, Crosshair, Redo2, Undo2, Unplug, X } from 'lucide-react';
import { DecalLayer, useDecalMasks, useTextDecalMasks } from './Decals3D.jsx';
import { materialProps } from './partMaterial.js';
import { partPaint } from './finishes.js';
import { missingParts } from './kit.js';
import './partActions.css';

export function HistoryButtons({ history, onStep }) {
  return (
    <div className="edit-history" role="group" aria-label="Edit history">
      <button type="button" disabled={!history.past.length} aria-label="Undo" title="Undo (Ctrl+Z)"
        onClick={() => onStep('undo')}><Undo2 size={20} /></button>
      <button type="button" disabled={!history.future.length} aria-label="Redo" title="Redo (Ctrl+Y)"
        onClick={() => onStep('redo')}><Redo2 size={20} /></button>
    </div>
  );
}

export function PartActions({ model, codes, kit, id, hint, toggleHint, onInspect, onRemove, onClose }) {
  const fitted = kit.fitted.includes(id);
  const needs = missingParts(model, id, kit.fitted);
  return (
    <section className="part-actions" aria-label="Selected part">
      <div role="status" className="part-name">
        <b>{codes[id]}</b> {model.parts[id].name}
        {needs.length > 0 && <small>Fit {needs.map((part) => codes[part]).join(' and ')} first</small>}
      </div>
      <div className="part-options">
        <button type="button" onClick={onInspect}><Box size={17} /> Inspect</button>
        {fitted
          ? <button type="button" onClick={onRemove}><Unplug size={17} /> Remove part</button>
          : !needs.length && <button type="button" aria-pressed={hint} onClick={toggleHint}>
            <Crosshair size={17} /> {hint ? 'Hide placement' : 'Show placement'}
          </button>}
      </div>
      <button type="button" className="clear-part" aria-label="Deselect part" onClick={onClose}><X size={18} /></button>
    </section>
  );
}

// Use a separate orbit so inspecting a tiny piece can't disturb the bench view.
function Inspection({ part, definition, kit, id }) {
  const { camera, gl, invalidate } = useThree();
  const decals = kit.decals.filter((decal) => decal.partId === id);
  const masks = useDecalMasks();
  const textMasks = useTextDecalMasks(decals);
  useLayoutEffect(() => {
    const bounds = part.geometry.boundingBox;
    const center = bounds.getCenter(new Vector3());
    const radius = Math.max(0.001, bounds.getSize(new Vector3()).length() / 2);
    const orbit = new OrbitControls(camera, gl.domElement);
    orbit.target.copy(center);
    orbit.enablePan = false;
    orbit.minDistance = radius * 1.05;
    orbit.maxDistance = radius * 8;
    camera.near = radius / 100;
    camera.far = radius * 10;
    camera.position.fromArray(definition.thumbnailEye ?? [6, 5, 7]).setLength(radius * 2.8).add(center);
    camera.updateProjectionMatrix();
    orbit.update();
    orbit.addEventListener('change', invalidate);
    invalidate();
    return () => {
      orbit.removeEventListener('change', invalidate);
      orbit.dispose();
    };
  }, [camera, gl, invalidate, definition, part]);
  return <>
    <hemisphereLight intensity={1.9} groundColor="#878e82" />
    <directionalLight position={[3, 6, 5]} intensity={2.6} />
    <directionalLight position={[-5, 1, -5]} intensity={1.4} />
    <mesh geometry={part.geometry}>
      <meshPhysicalMaterial {...materialProps(partPaint(id, definition, kit))} />
      {decals.map((decal, index) => <DecalLayer key={decal.id} part={part} decal={decal}
        anchorPosition={part.position} order={index + 1}
        mask={decal.shape === 'text' ? textMasks[decal.text] : masks[decal.shape]} />)}
    </mesh>
  </>;
}

export function PartDialog({ type, model, codes, kit, id, removal, assets, onClose, onConfirm }) {
  const ref = useRef(null);
  useLayoutEffect(() => {
    const dialog = ref.current;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  const inspect = type === 'inspect';
  const reset = type === 'disassemble';
  const name = id && model.parts[id].name;
  const title = reset ? 'Disassemble model?' : inspect ? codes[id] + ' · ' + name : 'Remove ' + name + '?';
  return (
    <dialog ref={ref} className="part-dialog" aria-labelledby="part-title"
      onCancel={onClose} onClick={(event) => { if (event.target === ref.current) onClose(); }}>
      <div>
        <h2 id="part-title">{title}</h2>
        {inspect ? <>
          <div className="inspection" aria-label="Rotate and zoom part">
            <Canvas frameloop="demand" dpr={[1, 1.5]} camera={{ fov: 45 }}>
              <Inspection part={assets.meshes[id]} definition={model.parts[id]} kit={kit} id={id} />
            </Canvas>
          </div>
          <p>Drag to rotate. Pinch or scroll to zoom.</p>
        </> : reset ? <p>This copy will return to the kit shelf. This clears its paint and stickers and resets the manual.
          To keep this build, choose Build another in My Collections.
          You can undo it until you leave the workbench.</p> : <>
          <p>These attached parts will also return to their trays. Paint and stickers stay on each part.</p>
          <ul>{removal.slice(1).map((part) => <li key={part}><b>{codes[part]}</b> {model.parts[part].name}</li>)}</ul>
        </>}
        <div className="dialog-actions">
          <button type="button" onClick={onClose}>{inspect ? 'Done' : 'Cancel'}</button>
          {!inspect && <button type="button" onClick={onConfirm}>
            {reset ? 'Disassemble' : `Remove ${removal.length} parts`}
          </button>}
        </div>
      </div>
    </dialog>
  );
}
