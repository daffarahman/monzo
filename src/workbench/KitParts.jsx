import React, { Component, useLayoutEffect, useMemo, useRef } from 'react';
import { useFrame, useLoader, useThree } from '@react-three/fiber';
import { Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DecalLayer, useDecalMasks, useTextDecalMasks } from './Decals3D.jsx';
import { partPaint } from './finishes.js';
import { materialProps } from './partMaterial.js';

export class RenderBoundary extends Component {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch() { this.props.onError(); }
  render() { return this.state.failed ? null : this.props.children; }
}

export function useKitParts(model) {
  const gltf = useLoader(GLTFLoader, model.geometry);
  return useMemo(() => Object.fromEntries(model.partIds.map((id) => {
    const part = gltf.nodes[id];
    if (!part.geometry.boundingBox) part.geometry.computeBoundingBox();
    if (!part.geometry.boundingSphere) part.geometry.computeBoundingSphere();
    return [id, part];
  })), [model, gltf]);
}

function InstalledPart({ id, part, partMeshes, paint, selected, drop, reduced, children }) {
  const mesh = useRef();
  const invalidate = useThree((state) => state.invalidate);
  const start = useMemo(() => drop && !reduced
    ? (drop.from ?? part.position.clone().add(new Vector3(0, 0.55, 0.42)))
    : part.position, [drop, part, reduced]);
  useLayoutEffect(() => {
    if (!partMeshes) return;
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

export const FittedParts = React.memo(function FittedParts({
  model, kit, parts, decals, partMeshes, selected, lastFit, reduced, selectedDecal, decalEditor,
}) {
  const decalMasks = useDecalMasks();
  const textMasks = useTextDecalMasks(decals);
  return kit.fitted.map((id) => (
    <InstalledPart key={id} id={id} part={parts[id]} partMeshes={partMeshes}
      paint={partPaint(id, model.parts[id], kit)} selected={id === selected}
      drop={lastFit?.id === id ? lastFit : null} reduced={reduced}>
      {decals.map((decal, index) => (
        <DecalLayer key={decal.id} decal={decal} anchorPosition={parts[decal.partId].position}
          part={parts[id]} mask={decal.shape === 'text' ? textMasks[decal.text] : decalMasks[decal.shape]}
          editor={decal === selectedDecal ? decalEditor : null} order={index + 1} />
      ))}
    </InstalledPart>
  ));
});
