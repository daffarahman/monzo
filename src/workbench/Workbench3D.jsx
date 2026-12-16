import React, { Component, Suspense, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useLoader, useThree } from '@react-three/fiber';
import { CanvasTexture, DoubleSide, MathUtils, Plane, Raycaster, SRGBColorSpace, Vector2, Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import DecalInteraction, { DecalAnchor, DecalLayer, rotateDecal, useDecalMasks, useTextDecalMasks } from './Decals3D.jsx';
import { materialProps } from './partMaterial.js';
import { partPaint } from './finishes.js';
import { createFitCheck } from './placement.js';
import { listenForTaps } from './taps.js';
import { photoCanvas } from './photo.js';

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
const TOUCH_LIFT = 42;

function setView(camera, orbit, distance, view) {
  if (view) {
    orbit.target.fromArray(view.target);
    camera.position.fromArray(view.direction).multiplyScalar(distance * view.zoom).add(orbit.target);
  } else {
    orbit.target.copy(TARGET);
    camera.position.copy(TARGET).addScaledVector(VIEW_DIRECTION, distance);
  }
  orbit.update();
}

function Camera({ mode, dragging, cameraApi, initialView, saveView }) {
  const { camera, gl, invalidate, size } = useThree();
  const controls = useRef();
  const baseDistance = useRef(null);

  useLayoutEffect(() => {
    const orbit = new OrbitControls(camera, gl.domElement);
    orbit.zoomSpeed = 0.78;
    function changed() {
      invalidate();
      if (!baseDistance.current) return;
      const offset = camera.position.clone().sub(orbit.target);
      // Relative distance preserves the framing across device sizes.
      saveView({ target: orbit.target.toArray(), zoom: offset.length() / baseDistance.current,
        direction: offset.normalize().toArray() });
    }
    orbit.addEventListener('change', changed);
    controls.current = orbit;
    cameraApi.current = (view) => { setView(camera, orbit, baseDistance.current ?? VIEW_DISTANCE, view); invalidate(); };
    return () => {
      orbit.removeEventListener('change', changed);
      orbit.dispose();
      controls.current = undefined;
      cameraApi.current = undefined;
    };
  }, [camera, cameraApi, gl, invalidate, saveView]);

  useLayoutEffect(() => {
    if (!size.width || !size.height) return;
    const orbit = controls.current;
    const painting = mode === 'paint';
    const withPanel = mode === 'build' || painting;
    const bottomTray = withPanel && size.width <= 739 && size.height >= size.width;
    const tray = painting ? MathUtils.clamp(size.width * 0.19, 230, 272)
      : size.width < 740 ? 104 : MathUtils.clamp(size.width * 0.2, 200, 278);
    const usableWidth = Math.max(size.width - 1.7 * tray, size.width * 0.44);
    const pixelsPerUnit = bottomTray
      ? Math.min(size.width / 8.8, Math.max(135, size.height - 344) / 7.2)
      : Math.min(usableWidth / 8.5, size.width / 9.3, size.height / 7.7);
    const halfHeight = size.height / (2 * pixelsPerUnit);
    const distance = Math.max(VIEW_DISTANCE, halfHeight / Math.tan(MathUtils.degToRad(MAX_FOV / 2)));
    camera.fov = MathUtils.radToDeg(2 * Math.atan(halfHeight / distance));
    // Move the projection clear of the tray without changing the saved orbit.
    const shift = painting ? Math.round(tray * 0.46) : size.width < 740 ? 42 : 28;
    if (bottomTray && painting) camera.setViewOffset(size.width, size.height, 0, 84, size.width, size.height);
    else if (withPanel && !bottomTray) camera.setViewOffset(size.width, size.height, -shift, 0, size.width, size.height);
    else camera.clearViewOffset();
    orbit.minDistance = MIN_VIEW_DISTANCE;
    orbit.maxDistance = distance / 0.52;
    const previous = baseDistance.current;
    baseDistance.current = distance;
    if (previous === null) {
      setView(camera, orbit, distance, initialView);
    } else {
      camera.position.sub(orbit.target).multiplyScalar(distance / previous).add(orbit.target);
      orbit.update();
    }
    invalidate();
  }, [mode, camera, initialView, invalidate, size.width, size.height]);

  useEffect(() => { controls.current.enabled = !dragging; }, [dragging]);
  return null;
}

// Keep the optional hint legible even for details smaller than a fingertip.
function PlacementRing({ part }) {
  const marker = useRef(null);
  const view = useMemo(() => new Vector2(), []);
  const center = useMemo(() => new Vector3(), []);
  useFrame(({ camera, size }) => {
    const depth = -center.copy(part.position).applyMatrix4(camera.matrixWorldInverse).z;
    const unit = camera.getViewSize(Math.max(depth, camera.near), view).y / size.height;
    marker.current.visible = depth > 0 && part.geometry.boundingSphere.radius < 24 * unit;
    marker.current.quaternion.copy(camera.quaternion);
    marker.current.scale.setScalar(unit);
  });
  return (
    <group ref={marker} position={part.position}>
      <mesh renderOrder={1001} raycast={NO_HIT}>
        <ringGeometry args={[15, 19, 48]} />
        <meshBasicMaterial color="#31372c" transparent depthTest={false} depthWrite={false} />
      </mesh>
      <mesh renderOrder={1002} raycast={NO_HIT}>
        <ringGeometry args={[16, 18, 48]} />
        <meshBasicMaterial color="#ffda78" transparent depthTest={false} depthWrite={false} />
      </mesh>
    </group>
  );
}

function InstalledPart({ id, part, partMeshes, paint, selected, drop, reduced, children }) {
  const mesh = useRef();
  const invalidate = useThree((state) => state.invalidate);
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
    <mesh ref={mesh} position={start} geometry={part.geometry} userData={{ partId: id }} castShadow={paint.opacity >= 1}>
      <meshPhysicalMaterial key={paint.finish + (paint.opacity < 1 ? '-tinted' : '')} {...materialProps(paint)}
        emissive="#e5a032" emissiveIntensity={selected ? 0.38 : 0} />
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

function Model({ model, mode, liveCamera, kit, selected, fitTarget, hint, visibleDecals, dragId, lastFit, reduced,
  selectedDecalId, decalControls, actions, interaction, onReady, initialView, saveView }) {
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
  const textMasks = useTextDecalMasks(visibleDecals);
  const backdrop = useMemo(photoBackground, []);
  const decals = mode === 'stickers' && movingDecal
    ? visibleDecals.map((decal) => decal.id === movingDecal.id ? {
      ...decal, partId: movingDecal.partId, center: movingDecal.center, orientation: movingDecal.orientation,
    } : decal) : visibleDecals;
  const selectedDecal = decals.find((decal) => decal.id === selectedDecalId);
  const parts = useMemo(() => Object.fromEntries(model.partIds.map((id) => {
    const part = gltf.nodes[id];
    part.geometry.computeBoundingBox();
    part.geometry.computeBoundingSphere();
    return [id, part];
  })), [model, gltf]);
  const checkFit = useMemo(createFitCheck, []);
  const raycaster = useMemo(() => new Raycaster(), []);
  const ndc = useMemo(() => new Vector2(), []);
  const viewSize = useMemo(() => new Vector2(), []);
  const plane = useMemo(() => new Plane(), []);
  const normal = useMemo(() => new Vector3(), []);

  useEffect(() => {
    onReady(parts, gl);
  }, [gl, onReady, parts]);
  useEffect(() => () => backdrop.dispose(), [backdrop]);

  function cast(clientX, clientY, rect) {
    ndc.set(2 * (clientX - rect.left) / rect.width - 1, 1 - 2 * (clientY - rect.top) / rect.height);
    raycaster.setFromCamera(ndc, camera);
  }

  function withinFitRadius(id, ray, rect, radius, touch) {
    const part = parts[id];
    const depth = Math.max(camera.near, -normal.copy(part.position).applyMatrix4(camera.matrixWorldInverse).z);
    const unitsPerPixel = camera.getViewSize(depth, viewSize).y / rect.height;
    const size = part.geometry.boundingSphere.radius / unitsPerPixel;
    const extra = touch ? Math.max(0, 14 - size) : 0;
    return checkFit(ray, part, (radius + extra) * unitsPerPixel, model.parts[id].fitAcrossGaps);
  }

  // Test the lifted piece and the fingertip. Use the same rule for the
  // magnetic preview and release, including when the finger hides the pivot.
  function dragPosition(id, x, y, touch, position, canFit) {
    const rect = gl.domElement.getBoundingClientRect();
    const radius = touch ? TOUCH_SNAP_RADIUS : POINTER_SNAP_RADIUS;
    cast(x, touch ? y - TOUCH_LIFT : y, rect);
    plane.setFromNormalAndCoplanarPoint(camera.getWorldDirection(normal), parts[id].position);
    raycaster.ray.intersectPlane(plane, position);
    if (!canFit) return false;
    let near = withinFitRadius(id, raycaster.ray, rect, radius, touch);
    if (!near && touch) {
      cast(x, y, rect);
      near = withinFitRadius(id, raycaster.ray, rect, radius, touch);
    }
    if (near) position.lerp(parts[id].position, reduced ? 1 : 0.68);
    return near;
  }

  useLayoutEffect(() => {
    if (mode === 'stickers' || mode === 'photo' || dragId) return;
    return listenForTaps(gl.domElement, (x, y, touch) => {
      const rect = gl.domElement.getBoundingClientRect();
      cast(x, y, rect);
      const id = actions.current.fitTarget;
      if (id && withinFitRadius(id, raycaster.ray, rect, touch ? 22 : CLICK_FIT_RADIUS, touch)) {
        actions.current.fit(id);
        return true;
      }
      const [hit] = raycaster.intersectObjects(Object.values(partMeshes.current), false);
      if (!hit) return false;
      actions.current.pick(hit.object.userData.partId);
      return true;
    }, () => cameraApi.current?.());
  }, [actions, camera, checkFit, dragId, gl, mode, model, ndc, normal, parts, raycaster, viewSize]);

  useLayoutEffect(() => {
    function cancel() {
      drag.current = null;
      invalidate();
    }
    interaction.current = {
      drag(id, x, y, touch) {
        drag.current = { id, x, y, touch };
        invalidate();
      },
      drop(id, x, y, touch) {
        const from = new Vector3();
        const fits = document.elementFromPoint(x, y) === gl.domElement
          && dragPosition(id, x, y, touch, from, true);
        cancel();
        return fits ? from : null;
      },
      cancel,
      rotate(decal, angle) { return rotateDecal(decal, angle, camera); },
      previewDecal(decal) {
        decalEditor.preview = decal;
        invalidate();
      },
      reset(view) { cameraApi.current?.(view); },
      async capture(video, mirrored) {
        // Read immediately after rendering so the WebGL drawing buffer can be discarded normally.
        gl.render(scene, camera);
        const photo = await photoCanvas(gl.domElement, video, mirrored);
        return new Promise((resolve) => photo.toBlob(resolve, 'image/png'));
      },
    };
    return () => { interaction.current = undefined; };
  }, [actions, camera, checkFit, decalEditor, gl, interaction, invalidate, model, ndc, normal, parts, plane, raycaster, reduced, scene, viewSize]);

  useFrame(() => {
    const mesh = floating.current;
    const preview = fittingPreview.current;
    const active = drag.current;
    if (!mesh || !active) {
      if (preview) preview.visible = hint;
      return;
    }
    mesh.visible = document.elementFromPoint(active.x, active.y) === gl.domElement;
    const near = mesh.visible && dragPosition(active.id, active.x, active.y, active.touch, mesh.position, active.id === fitTarget);
    if (preview) preview.visible = near || hint;
  });

  return (
    <>
      {mode === 'photo' && !liveCamera && <primitive object={backdrop} attach="background" />}
      <Camera mode={mode} dragging={Boolean(dragId)} cameraApi={cameraApi} initialView={initialView} saveView={saveView} />
      {mode === 'stickers' && <DecalInteraction actions={actions} parts={parts} partMeshes={partMeshes} onPreview={setMovingDecal} />}
      <hemisphereLight color="#f1f3e6" groundColor="#6d7975" intensity={1.12} />
      <directionalLight position={[3, 8, 6]} color="#fff4df" intensity={2.25} castShadow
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
          paint={partPaint(id, model.parts[id], kit)} selected={id === selected}
          drop={lastFit?.id === id ? lastFit : null} reduced={reduced}>
          {decals.map((decal, index) => (
            <DecalLayer key={decal.id} decal={decal} anchorPosition={parts[decal.partId].position}
              part={parts[id]} mask={decal.shape === 'text' ? textMasks[decal.text] : decalMasks[decal.shape]}
              editor={decal === selectedDecal ? decalEditor : null} order={index + 1} />
          ))}
        </InstalledPart>
      ))}
      {selectedDecal && <DecalAnchor key={selectedDecal.id} decal={selectedDecal} editor={decalEditor} />}
      {fitTarget && hint && <PlacementRing part={parts[fitTarget]} />}
      {fitTarget && (
        <mesh ref={fittingPreview} position={parts[fitTarget].position} geometry={parts[fitTarget].geometry}
          visible={hint} renderOrder={1000} raycast={NO_HIT}>
          <meshBasicMaterial color="#ffc35b" side={DoubleSide}
            transparent opacity={0.65} depthTest={false} depthWrite={false} />
        </mesh>
      )}
      {dragId && (
        <mesh ref={floating} geometry={parts[dragId].geometry} raycast={NO_HIT} visible={false} renderOrder={999}>
          <meshPhysicalMaterial {...materialProps(partPaint(dragId, model.parts[dragId], kit))}
            transparent depthTest={false} depthWrite={false} opacity={0.92} />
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

export default function Workbench3D({ opening, ...props }) {
  // Preload geometry while the box settles, then warm up WebGL in the
  // background without advancing the user's unpacking steps.
  const [revealed, setRevealed] = useState(false);
  useEffect(() => {
    if (!opening) return;
    useLoader.preload(GLTFLoader, props.model.geometry);
    const timer = setTimeout(() => setRevealed(true), 1960);
    return () => clearTimeout(timer);
  }, [opening, props.model.geometry]);
  if (opening && !revealed) return null;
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
