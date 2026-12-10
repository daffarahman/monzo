import React, { Component, Suspense, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useLoader, useThree } from '@react-three/fiber';
import { DoubleSide, Mesh, MeshBasicMaterial, Plane, Raycaster, Vector2, Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import DecalInteraction, { DecalLayer, rotateDecal, useDecalMasks } from './Decals3D.jsx';
import { IDS, PRIMER } from './kit.js';
import { renderThumbnails } from './thumbnails.js';

const MODEL_URL = import.meta.env.BASE_URL + 'kit/shuttle-carrier-kit.glb';
const EYE = [10.4, 6.0, 11.8];
const TARGET = [0, -0.05, 0];
const NO_HIT = () => {};
const offsets = [[0, 0], [13, 0], [-13, 0], [0, 13], [0, -13], [9, 9], [9, -9], [-9, 9], [-9, -9]];

function containsPoint(rect, x, y) {
  return x >= rect.left && x <= rect.right && y >= rect.top && y <= rect.bottom;
}

function setView(camera, orbit, zoom) {
  camera.position.fromArray(EYE);
  orbit.target.fromArray(TARGET);
  camera.zoom = zoom;
  camera.updateProjectionMatrix();
  orbit.update();
}

function Camera({ dragging, cameraApi }) {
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
    const zoom = Math.min(size.width / (size.width < 520 ? 7.25 : 9.3), size.height / 6.45);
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
  }, [camera, invalidate, size.width, size.height]);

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

function Model({ kit, selected, fitTarget, dragId, lastFit, reduced, selectedDecalId, actions, interaction, onThumbnails }) {
  const gltf = useLoader(GLTFLoader, MODEL_URL);
  const { camera, gl, invalidate } = useThree();
  const cameraApi = useRef();
  const floating = useRef();
  const drag = useRef(null);
  const partMeshes = useRef({});
  const [preview, setPreview] = useState(null);
  const [movingDecal, setMovingDecal] = useState(null);
  const decalMasks = useDecalMasks();
  const decals = movingDecal ? kit.decals.map((decal) => decal.id === movingDecal.id ? movingDecal : decal) : kit.decals;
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
  const raycaster = useMemo(() => new Raycaster(), []);
  const ndc = useMemo(() => new Vector2(), []);
  const plane = useMemo(() => new Plane(), []);
  const normal = useMemo(() => new Vector3(), []);

  useEffect(() => {
    const frame = requestAnimationFrame(() => onThumbnails(renderThumbnails(gl, parts)));
    return () => cancelAnimationFrame(frame);
  }, [gl, onThumbnails, parts]);
  useEffect(() => () => proxies.material.dispose(), [proxies]);

  function cast(clientX, clientY, rect) {
    ndc.set(2 * (clientX - rect.left) / rect.width - 1, 1 - 2 * (clientY - rect.top) / rect.height);
    raycaster.setFromCamera(ndc, camera);
  }

  function hit(id, x, y, rect) {
    if (!containsPoint(rect, x, y)) return false;
    return offsets.some(([dx, dy]) => {
      cast(x + dx, y + dy, rect);
      return raycaster.intersectObject(proxies.meshes[id], false).length > 0;
    });
  }

  useLayoutEffect(() => {
    function cancel() {
      drag.current = null;
      setPreview(null);
      invalidate();
    }
    interaction.current = {
      drag(id, x, y, eligible) {
        drag.current = { id, x, y };
        const rect = gl.domElement.getBoundingClientRect();
        const overStage = eligible && containsPoint(rect, x, y);
        setPreview(overStage ? (hit(id, x, y, rect) ? 'ready' : 'visible') : null);
        invalidate();
      },
      drop(id, x, y) {
        const rect = gl.domElement.getBoundingClientRect();
        const fits = hit(id, x, y, rect);
        cancel();
        if (!fits) return null;
        cast(x, y, rect);
        plane.setFromNormalAndCoplanarPoint(camera.getWorldDirection(normal), parts[id].position);
        return raycaster.ray.intersectPlane(plane, new Vector3());
      },
      cancel,
      rotate(decal, clockwise) { return rotateDecal(decal, clockwise, camera); },
      reset() { cameraApi.current?.(); },
    };
    return () => { interaction.current = undefined; };
  }, [camera, gl, interaction, invalidate, ndc, normal, parts, plane, proxies, raycaster]);

  useFrame(() => {
    const mesh = floating.current;
    const active = drag.current;
    if (!mesh) return;
    const rect = gl.domElement.getBoundingClientRect();
    mesh.visible = Boolean(active && containsPoint(rect, active.x, active.y));
    if (!mesh.visible) return;
    cast(active.x, active.y, rect);
    plane.setFromNormalAndCoplanarPoint(camera.getWorldDirection(normal), parts[active.id].position);
    raycaster.ray.intersectPlane(plane, mesh.position);
    mesh.position.addScaledVector(normal, -0.1);
  });

  return (
    <>
      <Camera dragging={Boolean(dragId)} cameraApi={cameraApi} />
      <DecalInteraction actions={actions} partMeshes={partMeshes} onPreview={setMovingDecal} />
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
            if (target && hit(target, event.clientX, event.clientY, gl.domElement.getBoundingClientRect())) fit(target);
            else pick(id);
          }}>
          {decals.filter((decal) => decal.partId === id).map((decal, index) => (
            <DecalLayer key={decal.id} decal={decal} surface={parts[id].geometry} masks={decalMasks[decal.shape]}
              selected={decal.id === selectedDecalId} order={index + 1} />
          ))}
        </InstalledPart>
      ))}
      {fitTarget && (
        <mesh position={parts[fitTarget].position} geometry={parts[fitTarget].geometry} visible={Boolean(dragId && preview)}
          onClick={(event) => {
            if (event.delta > 6 || fitTarget !== actions.current.fitTarget) return;
            event.stopPropagation();
            actions.current.fit(fitTarget);
          }}>
          <meshStandardMaterial color={preview === 'ready' ? '#ac7442' : '#825938'} roughness={0.85} side={DoubleSide} />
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
