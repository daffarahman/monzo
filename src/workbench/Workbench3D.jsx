import React, { Component, Suspense, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useLoader, useThree } from '@react-three/fiber';
import { CanvasTexture, DoubleSide, MathUtils, Plane, Raycaster, SRGBColorSpace, Vector2, Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import DecalInteraction, { DecalAnchor, DecalLayer, rotateDecal, useDecalMasks, useTextDecalMasks } from './Decals3D.jsx';
import { plasticFinish } from './partMaterial.js';
import { createFitCheck } from './placement.js';
import { photoCanvas } from './photo.js';
import { PRIMER } from './kit.js';
import { renderThumbnails } from './thumbnails.js';

const TARGET = new Vector3(0, -0.05, 0);
const VIEW_DIRECTION = new Vector3(10.4, 6.05, 11.8).normalize();
const VIEW_DISTANCE = 8.4;
const MIN_VIEW_DISTANCE = 1.5;
const MAX_FOV = 100;
const EYE = TARGET.clone().addScaledVector(VIEW_DIRECTION, VIEW_DISTANCE).toArray();
const NO_HIT = () => {};
const POINTER_SNAP_RADIUS = 20;
const TOUCH_SNAP_RADIUS = 32;
const CLICK_FIT_RADIUS = 13;

function setView(camera, orbit, distance) {
  orbit.target.copy(TARGET);
  camera.position.copy(TARGET).addScaledVector(VIEW_DIRECTION, distance);
  orbit.update();
}

function Camera({ dragging, cameraApi }) {
  const { camera, gl, invalidate, size } = useThree();
  const controls = useRef();
  const baseDistance = useRef(null);

  useLayoutEffect(() => {
    const orbit = new OrbitControls(camera, gl.domElement);
    orbit.zoomSpeed = 0.78;
    orbit.addEventListener('change', invalidate);
    controls.current = orbit;
    cameraApi.current = () => { setView(camera, orbit, baseDistance.current ?? VIEW_DISTANCE); invalidate(); };
    return () => {
      orbit.removeEventListener('change', invalidate);
      orbit.dispose();
      controls.current = undefined;
      cameraApi.current = undefined;
    };
  }, [camera, cameraApi, gl, invalidate]);

  useLayoutEffect(() => {
    if (!size.width || !size.height) return;
    const orbit = controls.current;
    // Leave room for overlay controls at narrow sizes while keeping the same framing across modes.
    const toolSpace = Math.min(size.width * 0.48, 208);
    const pixelsPerUnit = Math.min((size.width - toolSpace) / 7.85, size.width / 9.3, size.height / 7.7);
    const halfHeight = size.height / (2 * pixelsPerUnit);
    const distance = Math.max(VIEW_DISTANCE, halfHeight / Math.tan(MathUtils.degToRad(MAX_FOV / 2)));
    camera.fov = MathUtils.radToDeg(2 * Math.atan(halfHeight / distance));
    camera.updateProjectionMatrix();
    orbit.minDistance = MIN_VIEW_DISTANCE;
    orbit.maxDistance = distance / 0.52;
    if (baseDistance.current === null) {
      setView(camera, orbit, distance);
    } else {
      camera.position.sub(orbit.target).multiplyScalar(distance / baseDistance.current).add(orbit.target);
      orbit.update();
    }
    baseDistance.current = distance;
    invalidate();
  }, [camera, invalidate, size.width, size.height]);

  useEffect(() => { controls.current.enabled = !dragging; }, [dragging]);
  return null;
}

function InstalledPart({ id, part, partMeshes, color, opacity, selected, drop, reduced, onPick, children }) {
  const mesh = useRef();
  const invalidate = useThree((state) => state.invalidate);
  const transparent = opacity < 1;
  const start = useMemo(() => drop && !reduced
    ? (drop.from ?? part.position.clone().add(new Vector3(0, 0.55, 0.42)))
    : part.position, [drop, part, reduced]);
  useLayoutEffect(() => {
    partMeshes.current[id] = mesh.current;
    return () => { delete partMeshes.current[id]; };
  }, [id, partMeshes]);
  useFrame((_, delta) => {
    if (!mesh.current || mesh.current.position.distanceToSquared(part.position) < 0.00001) return;
    mesh.current.position.lerp(part.position, 1 - Math.exp(-16 * delta));
    if (mesh.current.position.distanceToSquared(part.position) < 0.00001) mesh.current.position.copy(part.position);
    invalidate();
  });
  return (
    <mesh ref={mesh} position={start} geometry={part.geometry} userData={{ partId: id }} castShadow={!transparent}
      onClick={(event) => { if (event.delta <= 6) { event.stopPropagation(); onPick(); } }}>
      <meshPhysicalMaterial {...plasticFinish} color={color} opacity={opacity} transparent={transparent} depthWrite={!transparent}
        emissive="#80642c" emissiveIntensity={selected ? 0.11 : 0} />
      {children}
    </mesh>
  );
}

function photoBackground() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 256;
  const ctx = canvas.getContext('2d');
  const light = ctx.createRadialGradient(128, 141, 8, 128, 141, 176);
  light.addColorStop(0, '#8c958e');
  light.addColorStop(0.53, '#596560');
  light.addColorStop(1, '#222c2a');
  ctx.fillStyle = light;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return texture;
}

function Model({ model, mode, liveCamera, kit, selected, fitTarget, dragId, lastFit, reduced, selectedDecalId, decalControls, actions, interaction, onThumbnails }) {
  const gltf = useLoader(GLTFLoader, model.geometry);
  const { camera, gl, invalidate, scene } = useThree();
  const cameraApi = useRef();
  const floating = useRef();
  const fittingPreview = useRef();
  const drag = useRef(null);
  const partMeshes = useRef({});
  const decalEditor = useMemo(() => ({ controls: decalControls, partMeshes, preview: null }), [decalControls]);
  const [movingDecal, setMovingDecal] = useState(null);
  const decalMasks = useDecalMasks();
  const textMasks = useTextDecalMasks(kit.decals);
  const backdrop = useMemo(photoBackground, []);
  const decals = mode === 'stickers' && movingDecal
    ? kit.decals.map((decal) => decal.id === movingDecal.id ? {
      ...decal, partId: movingDecal.partId, center: movingDecal.center, orientation: movingDecal.orientation,
    } : decal) : kit.decals;
  const selectedDecal = decals.find((decal) => decal.id === selectedDecalId);
  const parts = useMemo(() => Object.fromEntries(model.partIds.map((id) => {
    const part = gltf.nodes[id];
    part.geometry.computeBoundingBox();
    return [id, part];
  })), [model, gltf]);
  const checkFit = useMemo(createFitCheck, []);
  const raycaster = useMemo(() => new Raycaster(), []);
  const ndc = useMemo(() => new Vector2(), []);
  const viewSize = useMemo(() => new Vector2(), []);
  const plane = useMemo(() => new Plane(), []);
  const normal = useMemo(() => new Vector3(), []);

  useEffect(() => {
    const frame = requestAnimationFrame(() => onThumbnails(renderThumbnails(gl, parts, model.parts), parts, gl));
    return () => cancelAnimationFrame(frame);
  }, [gl, onThumbnails, parts, model]);
  useEffect(() => () => backdrop.dispose(), [backdrop]);

  function cast(clientX, clientY, rect) {
    ndc.set(2 * (clientX - rect.left) / rect.width - 1, 1 - 2 * (clientY - rect.top) / rect.height);
    raycaster.setFromCamera(ndc, camera);
  }

  function withinFitRadius(id, ray, rect, radius) {
    const part = parts[id];
    const depth = Math.max(camera.near, -normal.copy(part.position).applyMatrix4(camera.matrixWorldInverse).z);
    const unitsPerPixel = camera.getViewSize(depth, viewSize).y / rect.height;
    return checkFit(ray, part, radius * unitsPerPixel, model.parts[id].fitAcrossGaps);
  }

  function raycastFit(pointer, hits) {
    const rect = gl.domElement.getBoundingClientRect();
    if (withinFitRadius(fitTarget, pointer.ray, rect, CLICK_FIT_RADIUS)) {
      // The preview is an overlay. Give it priority even over an installed part.
      hits.push({ object: this, distance: 0, point: pointer.ray.origin });
    }
  }

  useLayoutEffect(() => {
    function cancel() {
      drag.current = null;
      invalidate();
    }
    interaction.current = {
      drag(id, x, y, touch) {
        drag.current = { id, x, y, radius: touch ? TOUCH_SNAP_RADIUS : POINTER_SNAP_RADIUS };
        invalidate();
      },
      drop(id, x, y, touch) {
        const rect = gl.domElement.getBoundingClientRect();
        const radius = touch ? TOUCH_SNAP_RADIUS : POINTER_SNAP_RADIUS;
        cast(x, y, rect);
        const fits = document.elementFromPoint(x, y) === gl.domElement
          && withinFitRadius(id, raycaster.ray, rect, radius);
        cancel();
        if (!fits) return null;
        plane.setFromNormalAndCoplanarPoint(camera.getWorldDirection(normal), parts[id].position);
        return raycaster.ray.intersectPlane(plane, new Vector3());
      },
      cancel,
      rotate(decal, angle) { return rotateDecal(decal, angle, camera); },
      previewDecal(decal) {
        decalEditor.preview = decal;
        invalidate();
      },
      reset() { cameraApi.current?.(); },
      async capture(video, mirrored) {
        // Read immediately after rendering so the WebGL drawing buffer can be discarded normally.
        gl.render(scene, camera);
        const photo = await photoCanvas(gl.domElement, video, mirrored);
        return new Promise((resolve) => photo.toBlob(resolve, 'image/png'));
      },
    };
    return () => { interaction.current = undefined; };
  }, [camera, checkFit, decalEditor, gl, interaction, invalidate, model, ndc, normal, parts, plane, raycaster, scene, viewSize]);

  useFrame(() => {
    const mesh = floating.current;
    const preview = fittingPreview.current;
    const active = drag.current;
    if (!mesh || !active) {
      if (preview) preview.visible = false;
      return;
    }
    const rect = gl.domElement.getBoundingClientRect();
    mesh.visible = document.elementFromPoint(active.x, active.y) === gl.domElement;
    if (mesh.visible) cast(active.x, active.y, rect);
    if (preview) {
      preview.visible = mesh.visible && active.id === fitTarget
        && withinFitRadius(active.id, raycaster.ray, rect, active.radius);
    }
    if (!mesh.visible) return;
    plane.setFromNormalAndCoplanarPoint(camera.getWorldDirection(normal), parts[active.id].position);
    raycaster.ray.intersectPlane(plane, mesh.position);
    mesh.position.addScaledVector(raycaster.ray.direction, -0.1);
  });

  return (
    <>
      {mode === 'photo' && !liveCamera && <primitive object={backdrop} attach="background" />}
      <Camera dragging={Boolean(dragId)} cameraApi={cameraApi} />
      {mode === 'stickers' && <DecalInteraction actions={actions} parts={parts} partMeshes={partMeshes} onPreview={setMovingDecal} />}
      <hemisphereLight color="#f1f3e6" groundColor="#6d7975" intensity={1.78} />
      <directionalLight position={[3, 8, 6]} color="#fff4df" intensity={2.65} castShadow
        shadow-mapSize={[1024, 1024]} shadow-camera-top={6} shadow-camera-bottom={-6}
        shadow-camera-left={-6} shadow-camera-right={6} shadow-camera-near={0.5} shadow-camera-far={22}
        shadow-normalBias={0.034} shadow-radius={8} />
      <directionalLight position={[-6, 2, -4]} color="#d9e7ee" intensity={1.28} />
      <mesh position={[0, -1.05, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow raycast={NO_HIT}>
        <planeGeometry args={[30, 30]} />
        <shadowMaterial opacity={0.19} depthWrite={false} />
      </mesh>
      {kit.fitted.map((id) => (
        <InstalledPart key={id} id={id} part={parts[id]} partMeshes={partMeshes}
          color={kit.paint[id] ?? model.parts[id].defaultColor ?? PRIMER}
          opacity={kit.opacity[id] ?? model.parts[id].defaultOpacity ?? 1} selected={id === selected}
          drop={lastFit?.id === id ? lastFit : null} reduced={reduced} onPick={() => {
            if (!actions.current.decalsActive) actions.current.pick(id);
          }}>
          {decals.map((decal, index) => (
            <DecalLayer key={decal.id} decal={decal} anchorPosition={parts[decal.partId].position}
              part={parts[id]} mask={decal.shape === 'text' ? textMasks[decal.text] : decalMasks[decal.shape]}
              editor={decal === selectedDecal ? decalEditor : null} order={index + 1} />
          ))}
        </InstalledPart>
      ))}
      {selectedDecal && <DecalAnchor key={selectedDecal.id} decal={selectedDecal} editor={decalEditor} />}
      {fitTarget && (
        <mesh ref={fittingPreview} position={parts[fitTarget].position} geometry={parts[fitTarget].geometry} visible={false} renderOrder={1}
          raycast={raycastFit}
          onClick={(event) => {
            if (event.delta > 6 || fitTarget !== actions.current.fitTarget) return;
            event.stopPropagation();
            actions.current.fit(fitTarget);
          }}>
          <meshStandardMaterial color="#ac7442" roughness={0.85} side={DoubleSide}
            transparent opacity={0.78} depthTest={false} depthWrite={false} />
        </mesh>
      )}
      {dragId && (
        <mesh ref={floating} geometry={parts[dragId].geometry} raycast={NO_HIT} visible={false}>
          <meshPhysicalMaterial {...plasticFinish} color={model.parts[dragId].defaultColor ?? PRIMER} />
        </mesh>
      )}
    </>
  );
}

class RenderBoundary extends Component {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch() { this.props.onError(); }
  render() { return this.state.failed ? null : this.props.children; }
}

export default function Workbench3D(props) {
  return (
    <RenderBoundary onError={props.onError}>
      <Canvas shadows="variance" dpr={[1, 1.7]} frameloop="demand"
        gl={{ antialias: true, alpha: true }} camera={{ position: EYE, near: 0.05, far: 120 }}>
        <Suspense fallback={null}>
          <Model {...props} />
        </Suspense>
      </Canvas>
    </RenderBoundary>
  );
}
