import React, { Component, Suspense, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useLoader, useThree } from '@react-three/fiber';
import { Box3, CanvasTexture, DoubleSide, Mesh, MeshBasicMaterial, Plane, Ray, Raycaster, SRGBColorSpace, Vector2, Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import DecalInteraction, { DecalLayer, rotateDecal, useDecalMasks } from './Decals3D.jsx';
import { IDS, PRIMER } from './kit.js';
import { renderThumbnails } from './thumbnails.js';

const MODEL_URL = import.meta.env.BASE_URL + 'kit/shuttle-carrier-kit.glb';
const EYE = [10.4, 6.0, 11.8];
const TARGET = [0, -0.05, 0];
const NO_HIT = () => {};
const POINTER_SNAP_RADIUS = 20;
const TOUCH_SNAP_RADIUS = 32;
const CLICK_FIT_RADIUS = 13;

function containsPoint(rect, x, y) {
  return x >= rect.left && x <= rect.right && y >= rect.top && y <= rect.bottom;
}

function createFitCheck() {
  const localRay = new Ray();
  const bounds = new Box3();
  const a = new Vector3();
  const b = new Vector3();
  const c = new Vector3();

  return (raycaster, target, tolerance) => {
    const { geometry, position } = target;
    localRay.copy(raycaster.ray);
    localRay.origin.sub(position);
    if (!localRay.intersectsBox(bounds.copy(geometry.boundingBox).expandByScalar(tolerance))) return false;
    if (raycaster.intersectObject(target, false).length > 0) return true;

    // Outside the projected triangles, the closest point is on a triangle edge.
    const vertices = geometry.attributes.position;
    const indices = geometry.index;
    const limit = tolerance * tolerance;
    for (let i = 0; i < indices.count; i += 3) {
      a.fromBufferAttribute(vertices, indices.getX(i));
      b.fromBufferAttribute(vertices, indices.getX(i + 1));
      c.fromBufferAttribute(vertices, indices.getX(i + 2));
      if (localRay.distanceSqToSegment(a, b) <= limit || localRay.distanceSqToSegment(b, c) <= limit
        || localRay.distanceSqToSegment(c, a) <= limit) return true;
    }
    return false;
  };
}

function setView(camera, orbit, zoom) {
  camera.position.fromArray(EYE);
  orbit.target.fromArray(TARGET);
  camera.zoom = zoom;
  camera.updateProjectionMatrix();
  orbit.update();
}

function Camera({ dragging, cameraApi, stageRef, mode }) {
  const { camera, gl, invalidate, size } = useThree();
  const controls = useRef();
  const baseZoom = useRef(0);

  useLayoutEffect(() => {
    const orbit = new OrbitControls(camera, gl.domElement);
    orbit.enableDamping = true;
    orbit.dampingFactor = 0.14;
    orbit.zoomSpeed = 0.78;
    orbit.addEventListener('change', invalidate);
    controls.current = orbit;
    cameraApi.current = () => { setView(camera, orbit, baseZoom.current); invalidate(); };
    return () => {
      orbit.removeEventListener('change', invalidate);
      orbit.dispose();
      controls.current = undefined;
      cameraApi.current = undefined;
    };
  }, [camera, cameraApi, gl, invalidate]);

  useLayoutEffect(() => {
    const orbit = controls.current;
    const stage = stageRef.current.getBoundingClientRect();
    const canvas = gl.domElement.getBoundingClientRect();
    const narrowFrame = mode === 'photo' ? 8 : 7.25;
    const zoom = Math.min(stage.width / (stage.width < 520 ? narrowFrame : 9.3), size.height / 6.45);
    // Keep the model centered in the open stage while the canvas extends under the tools.
    const viewOffset = (canvas.left + canvas.right - stage.left - stage.right) / 2;
    camera.setViewOffset(size.width, size.height, viewOffset, 0, size.width, size.height);
    orbit.minZoom = zoom * 0.52;
    orbit.maxZoom = zoom * 4.5;
    if (!baseZoom.current) {
      setView(camera, orbit, zoom);
    } else {
      camera.zoom = Math.min(orbit.maxZoom, Math.max(orbit.minZoom, camera.zoom * zoom / baseZoom.current));
      camera.updateProjectionMatrix();
      orbit.update();
    }
    baseZoom.current = zoom;
    invalidate();
  }, [camera, gl, invalidate, mode, size.width, size.height, stageRef]);

  useEffect(() => { controls.current.enabled = !dragging; }, [dragging]);
  useFrame(() => controls.current?.update());
  return null;
}

function InstalledPart({ id, part, partMeshes, color, selected, drop, reduced, onPick, children }) {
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
    <mesh ref={mesh} position={start} geometry={part.geometry} userData={{ partId: id }} castShadow
      onClick={(event) => { if (event.delta <= 6) { event.stopPropagation(); onPick(event); } }}>
      <meshStandardMaterial color={color} roughness={0.74} metalness={0.04} side={DoubleSide}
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

function Model({ stageRef, mode, kit, selected, fitTarget, dragId, lastFit, reduced, selectedDecalId, actions, interaction, onThumbnails }) {
  const gltf = useLoader(GLTFLoader, MODEL_URL);
  const { camera, gl, invalidate, scene } = useThree();
  const cameraApi = useRef();
  const floating = useRef();
  const fittingPreview = useRef();
  const drag = useRef(null);
  const partMeshes = useRef({});
  const [movingDecal, setMovingDecal] = useState(null);
  const decalMasks = useDecalMasks();
  const backdrop = useMemo(photoBackground, []);
  const decals = mode === 'stickers' && movingDecal
    ? kit.decals.map((decal) => decal.id === movingDecal.id ? movingDecal : decal) : kit.decals;
  const parts = useMemo(() => Object.fromEntries(IDS.map((id) => {
    const part = gltf.nodes[id];
    part.geometry.computeBoundingBox();
    return [id, part];
  })), [gltf]);
  const proxies = useMemo(() => {
    const material = new MeshBasicMaterial({ side: DoubleSide });
    const meshes = Object.fromEntries(IDS.map((id) => {
      const proxy = new Mesh(parts[id].geometry, material);
      proxy.position.copy(parts[id].position);
      proxy.updateMatrixWorld();
      return [id, proxy];
    }));
    return { material, meshes };
  }, [parts]);
  const checkFit = useMemo(createFitCheck, []);
  const raycaster = useMemo(() => new Raycaster(), []);
  const ndc = useMemo(() => new Vector2(), []);
  const plane = useMemo(() => new Plane(), []);
  const normal = useMemo(() => new Vector3(), []);

  useEffect(() => {
    const frame = requestAnimationFrame(() => onThumbnails(renderThumbnails(gl, parts)));
    return () => cancelAnimationFrame(frame);
  }, [gl, onThumbnails, parts]);
  useEffect(() => () => proxies.material.dispose(), [proxies]);
  useEffect(() => () => backdrop.dispose(), [backdrop]);

  function cast(clientX, clientY, rect) {
    ndc.set(2 * (clientX - rect.left) / rect.width - 1, 1 - 2 * (clientY - rect.top) / rect.height);
    raycaster.setFromCamera(ndc, camera);
  }

  function withinFitRadius(id, x, y, rect, radius) {
    cast(x, y, rect);
    const unitsPerPixel = (camera.right - camera.left) / (camera.zoom * rect.width);
    return checkFit(raycaster, proxies.meshes[id], radius * unitsPerPixel);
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
        const fits = containsPoint(stageRef.current.getBoundingClientRect(), x, y)
          && withinFitRadius(id, x, y, rect, radius);
        cancel();
        if (!fits) return null;
        plane.setFromNormalAndCoplanarPoint(camera.getWorldDirection(normal), parts[id].position);
        return raycaster.ray.intersectPlane(plane, new Vector3());
      },
      cancel,
      rotate(decal, clockwise) { return rotateDecal(decal, clockwise, camera); },
      reset() { cameraApi.current?.(); },
      capture() {
        // Read immediately after rendering so the WebGL drawing buffer can be discarded normally.
        return new Promise((resolve) => {
          gl.render(scene, camera);
          gl.domElement.toBlob(resolve, 'image/png');
        });
      },
    };
    return () => { interaction.current = undefined; };
  }, [camera, checkFit, gl, interaction, invalidate, ndc, normal, parts, plane, proxies, raycaster, scene, stageRef]);

  useFrame(() => {
    const mesh = floating.current;
    const preview = fittingPreview.current;
    const active = drag.current;
    if (!mesh || !active) {
      if (preview) preview.visible = false;
      return;
    }
    const rect = gl.domElement.getBoundingClientRect();
    mesh.visible = containsPoint(stageRef.current.getBoundingClientRect(), active.x, active.y);
    if (preview) {
      preview.visible = mesh.visible && active.id === fitTarget
        && withinFitRadius(active.id, active.x, active.y, rect, active.radius);
    }
    if (!mesh.visible) return;
    cast(active.x, active.y, rect);
    plane.setFromNormalAndCoplanarPoint(camera.getWorldDirection(normal), parts[active.id].position);
    raycaster.ray.intersectPlane(plane, mesh.position);
    mesh.position.addScaledVector(normal, -0.1);
  });

  return (
    <>
      {mode === 'photo' && <primitive object={backdrop} attach="background" />}
      <Camera dragging={Boolean(dragId)} cameraApi={cameraApi} stageRef={stageRef} mode={mode} />
      {mode === 'stickers' && <DecalInteraction actions={actions} partMeshes={partMeshes} onPreview={setMovingDecal} />}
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
          color={kit.paint[id] || PRIMER} selected={id === selected}
          drop={lastFit?.id === id ? lastFit : null} reduced={reduced} onPick={(event) => {
            const { fitTarget: target, fit, pick, decalsActive } = actions.current;
            if (decalsActive) return;
            const rect = gl.domElement.getBoundingClientRect();
            if (target && withinFitRadius(target, event.clientX, event.clientY, rect, CLICK_FIT_RADIUS)) fit(target);
            else pick(id);
          }}>
          {decals.filter((decal) => decal.partId === id).map((decal, index) => (
            <DecalLayer key={decal.id} decal={decal} surface={parts[id].geometry} masks={decalMasks[decal.shape]}
              selected={decal.id === selectedDecalId} order={index + 1} />
          ))}
        </InstalledPart>
      ))}
      {fitTarget && (
        <mesh ref={fittingPreview} position={parts[fitTarget].position} geometry={parts[fitTarget].geometry} visible={false} renderOrder={1}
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
          <meshStandardMaterial color={PRIMER} roughness={0.74} metalness={0.04} side={DoubleSide} />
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
      <Canvas orthographic shadows="variance" dpr={[1, 1.7]} frameloop="demand"
        gl={{ antialias: true, alpha: true }} camera={{ position: EYE, near: 0.01, far: 120 }}>
        <Suspense fallback={null}>
          <Model {...props} />
        </Suspense>
      </Canvas>
    </RenderBoundary>
  );
}
