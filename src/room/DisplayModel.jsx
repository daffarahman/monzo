import React, { Suspense, useLayoutEffect, useMemo, useState } from 'react';
import { Canvas, useThree } from '@react-three/fiber';
import { Box3, MathUtils, Vector3 } from 'three';
import { FittedParts, RenderBoundary, useKitParts } from '../workbench/KitParts.jsx';
import { restoreDecals } from '../workbench/restoreDecals.js';
import KitBox from '../menu/KitBox.jsx';

function Exhibit({ item, angle, onReady }) {
  const { model } = item;
  const parts = useKitParts(model);
  const kit = useMemo(() => restoreDecals(item.kit, model.parts, parts, model.previousPivots), [item.kit, model, parts]);
  const decals = useMemo(() => kit.decals.filter(({ partId }) => kit.fitted.includes(partId)), [kit]);
  const { camera, size, invalidate } = useThree();
  const car = model.category === 'car';
  const bounds = useMemo(() => {
    const box = new Box3();
    for (const id of kit.fitted) {
      const part = parts[id];
      box.union(part.geometry.boundingBox.clone().translate(part.position));
    }
    return box;
  }, [parts, kit.fitted]);
  const center = bounds.getCenter(new Vector3());
  const floor = bounds.min.y - center.y;

  useLayoutEffect(() => {
    // Fit the entire turntable at every angle, including a partly assembled kit.
    const { x, y, z } = bounds.getSize(new Vector3());
    const elevation = MathUtils.degToRad(car ? 10 : 16);
    const radius = Math.hypot(x, z) / 2;
    const height = y * Math.cos(elevation) + 2 * radius * Math.sin(elevation);
    camera.zoom = Math.min(size.width * 0.48 / radius, size.height * 0.95 / height);
    camera.position.set(0, 14 * Math.sin(elevation), 14 * Math.cos(elevation));
    camera.lookAt(0, 0, 0);
    // Anchor the model to the surface even in a tall, narrow display window.
    camera.setViewOffset(size.width, size.height, 0, (height * camera.zoom - size.height) / 2, size.width, size.height);
    camera.updateProjectionMatrix();
    invalidate();
    onReady(true);
  }, [bounds, camera, car, invalidate, onReady, size]);

  return <>
    <hemisphereLight color="#fff8ee" groundColor="#a1abb3" intensity={1.2} />
    <directionalLight position={[-3, 9, 4]} color="#fff5e5" intensity={2.15} castShadow
      shadow-mapSize={[1024, 1024]} shadow-normalBias={0.018} shadow-radius={5} />
    <directionalLight position={[5, 4, -5]} color="#e2f2ff" intensity={1.65} />
    <mesh position={[0, floor - 0.006, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
      <planeGeometry args={[15, 15]} />
      <shadowMaterial opacity={0.53} depthWrite={false} />
    </mesh>
    <group rotation={[0, MathUtils.degToRad(angle - (car ? 54 : 42)), 0]}>
      <group position={center.negate()}>
        <FittedParts model={model} kit={kit} parts={parts} decals={decals} />
      </group>
    </group>
  </>;
}

export default function DisplayModel({ item, angle }) {
  const [failed, setFailed] = useState(false);
  const [ready, setReady] = useState(false);
  if (failed) return <KitBox model={item.model} />;
  return <>
    {!ready && <span className="room-loading">Loading model…</span>}
    <RenderBoundary onError={() => setFailed(true)}>
      <Canvas orthographic frameloop="demand" shadows="variance" dpr={[1, 1.7]} gl={{ antialias: true, alpha: true }}>
        <Suspense fallback={null}>
          <Exhibit item={item} angle={angle} onReady={setReady} />
        </Suspense>
      </Canvas>
    </RenderBoundary>
  </>;
}
