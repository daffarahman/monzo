import React, { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { Box3, CanvasTexture, Euler, LinearFilter, Matrix4, Mesh, Quaternion, Raycaster, Vector2, Vector3 } from 'three';
import { DecalGeometry } from 'three/addons/geometries/DecalGeometry.js';
import { DECAL_DEPTH, DECAL_SHAPES, MAX_SCALE, STICKER_TEXT_FONT, decalSize, insideDecal, measureStickerText } from './decals.js';

const NORMAL = new Vector3(0, 0, 1);
const NO_HIT = () => {};
const MIN_FACING = 0.05;

function projectedRotation(right, normal, view) {
  // Keep the screen direction while projecting the decal axis onto the part.
  right.addScaledVector(view, -right.dot(normal) / view.dot(normal)).normalize();
  const up = new Vector3().crossVectors(normal, right).normalize();
  return new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(right, up, normal));
}

export function rotateDecal(decal, angle, camera) {
  const rotation = new Quaternion().fromArray(decal.orientation);
  const normal = NORMAL.clone().applyQuaternion(rotation);
  const view = new Vector3().setFromMatrixColumn(camera.matrixWorld, 2);
  if (Math.abs(view.dot(normal)) < 0.05) {
    rotation.multiply(new Quaternion().setFromAxisAngle(NORMAL, angle));
    return { ...decal, orientation: rotation.toArray() };
  }
  const right = new Vector3(1, 0, 0).applyQuaternion(rotation).applyAxisAngle(view, angle);
  return { ...decal, orientation: projectedRotation(right, normal, view).toArray() };
}

function makeMask(shape, outline) {
  const canvas = document.createElement('canvas');
  const size = 128;
  // Outside the sticker, clamped texture coordinates must sample transparent pixels.
  canvas.width = canvas.height = size + 2;
  const ctx = canvas.getContext('2d');
  const image = ctx.createImageData(size, size);
  for (let row = 0; row < size; row++) {
    const y = 0.5 - (row + 0.5) / size;
    for (let column = 0; column < size; column++) {
      const x = (column + 0.5) / size - 0.5;
      if (insideDecal(shape, x, y) && (!outline || !insideDecal(shape, x * 1.12, y * 1.12)
        || (shape === 'ring' && !insideDecal(shape, x / 1.12, y / 1.12)))) {
        const pixel = (row * size + column) * 4;
        image.data.fill(255, pixel, pixel + 4);
      }
    }
  }
  ctx.putImageData(image, 1, 1);
  const texture = new CanvasTexture(canvas);
  texture.center.set(0.5, 0.5);
  texture.repeat.setScalar(size / (size + 2));
  texture.minFilter = LinearFilter;
  return texture;
}

function makeTextMask(text, outline) {
  const { width, height, left, baseline } = measureStickerText(text);
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  ctx.font = STICKER_TEXT_FONT;
  ctx.fillStyle = '#fff';
  if (outline) {
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 5;
    ctx.lineJoin = 'round';
    ctx.strokeText(text, left, baseline);
    ctx.globalCompositeOperation = 'destination-out';
    ctx.fillText(text, left, baseline);
  } else {
    ctx.fillText(text, left, baseline);
    ctx.globalCompositeOperation = 'source-in';
    ctx.fillRect(0, 0, width, height);
  }
  const texture = new CanvasTexture(canvas);
  texture.minFilter = LinearFilter;
  return texture;
}

function disposeMasks(masks) {
  for (const { fill, outline } of Object.values(masks)) {
    fill.dispose();
    outline.dispose();
  }
}

export function useDecalMasks() {
  const masks = useMemo(() => Object.fromEntries(Object.keys(DECAL_SHAPES).map((shape) => [shape, {
    fill: makeMask(shape, false), outline: makeMask(shape, true),
  }])), []);
  useEffect(() => () => disposeMasks(masks), [masks]);
  return masks;
}

export function useTextDecalMasks(decals) {
  const textKey = JSON.stringify([...new Set(decals.filter(({ shape }) => shape === 'text').map(({ text }) => text))]);
  const masks = useMemo(() => Object.fromEntries(JSON.parse(textKey).map((text) => [text, {
    fill: makeTextMask(text, false), outline: makeTextMask(text, true),
  }])), [textKey]);
  useEffect(() => () => disposeMasks(masks), [masks]);
  return masks;
}

function decalCenterInPart(center, anchorPosition, partPosition, result = new Vector3()) {
  // Kit parts share the same axes, with each origin at its assembled position.
  return result.fromArray(center).add(anchorPosition).sub(partPosition);
}

function projectDecal(surface, center, orientation, width, height) {
  const rotation = new Quaternion().fromArray(orientation);
  const size = new Vector3(width, height, DECAL_DEPTH);
  const halfSize = size.clone().multiplyScalar(0.5);
  const bounds = new Box3(halfSize.clone().negate(), halfSize)
    .applyMatrix4(new Matrix4().makeRotationFromQuaternion(rotation).setPosition(center));
  if (!bounds.intersectsBox(surface.boundingBox)) return null;

  const facing = NORMAL.clone().applyQuaternion(rotation);
  const geometry = new DecalGeometry(new Mesh(surface, null), center, new Euler().setFromQuaternion(rotation), size);
  const normals = geometry.getAttribute('normal');
  if (!normals) return geometry.attributes.position.count ? geometry : null;
  const front = [];
  const normal = new Vector3();
  for (let i = 0; i < normals.count; i += 3) {
    // Thin surfaces may fit entirely inside the projector. Keep the side that was hit.
    if (normal.fromBufferAttribute(normals, i).dot(facing) > MIN_FACING
      || normal.fromBufferAttribute(normals, i + 1).dot(facing) > MIN_FACING
      || normal.fromBufferAttribute(normals, i + 2).dot(facing) > MIN_FACING) front.push(i, i + 1, i + 2);
  }
  if (!front.length) return null;
  geometry.setIndex(front);
  return geometry;
}

export function DecalLayer({ decal, anchorPosition, part, masks, editor, order }) {
  const { center, orientation } = decal;
  const { geometry: surface, position } = part;
  const origin = useMemo(() => decalCenterInPart(center, anchorPosition, position), [center, anchorPosition, position]);
  // Cover any resize or rotation in the preview by changing only the UVs.
  const { width: decalWidth, height: decalHeight } = decalSize(decal);
  const diameter = Math.hypot(decalWidth, decalHeight) * MAX_SCALE / decal.scale;
  const width = editor ? diameter : decalWidth;
  const height = editor ? diameter : decalHeight;
  const geometry = useMemo(() => projectDecal(surface, origin, orientation, width, height), [surface, origin, orientation, width, height]);
  useEffect(() => () => geometry?.dispose(), [geometry]);
  if (!geometry) return null;

  return (
    <>
      <mesh geometry={geometry} raycast={NO_HIT} renderOrder={order}>
        <meshStandardMaterial color={decal.color} map={masks.fill} roughness={0.74} metalness={0.04}
          alphaTest={0.5} depthWrite={false} polygonOffset polygonOffsetFactor={-2} polygonOffsetUnits={-2} />
      </mesh>
      {editor && <DecalPreview decal={decal} editor={editor} geometry={geometry} origin={origin} outline={masks.outline} order={1000 + order} />}
    </>
  );
}

function faceCamera(normal, camera) {
  const view = new Vector3().setFromMatrixColumn(camera.matrixWorld, 2);
  if (Math.abs(view.dot(normal)) >= 0.05) {
    return projectedRotation(new Vector3().setFromMatrixColumn(camera.matrixWorld, 0), normal, view);
  }
  const up = new Vector3().setFromMatrixColumn(camera.matrixWorld, 1);
  up.addScaledVector(normal, -up.dot(normal));
  if (up.lengthSq() < 1e-6) up.crossVectors(normal, new Vector3().setFromMatrixColumn(camera.matrixWorld, 0));
  up.normalize();
  const right = new Vector3().crossVectors(up, normal).normalize();
  return new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(right, up, normal));
}

function decalAt(decals, parts, { partId, center, normal }) {
  const point = new Vector3();
  const facing = new Vector3();
  const origin = new Vector3();
  const rotation = new Quaternion();
  return decals.findLast((decal) => {
    const { width, height } = decalSize(decal);
    rotation.fromArray(decal.orientation).invert();
    if (facing.copy(normal).applyQuaternion(rotation).z <= MIN_FACING) return false;
    decalCenterInPart(decal.center, parts[decal.partId].position, parts[partId].position, origin);
    point.copy(center).sub(origin).applyQuaternion(rotation);
    return Math.abs(point.z) <= DECAL_DEPTH / 2 && insideDecal(decal.shape, point.x / width, point.y / height);
  });
}

function updateDecalUVs(geometry, decal, origin) {
  const { width, height } = decalSize(decal);
  const { position, uv } = geometry.attributes;
  const inverse = new Quaternion().fromArray(decal.orientation).invert();
  const point = new Vector3();
  for (let i = 0; i < position.count; i++) {
    point.fromBufferAttribute(position, i).sub(origin).applyQuaternion(inverse);
    uv.setXY(i, 0.5 + point.x / width, 0.5 + point.y / height);
  }
  uv.needsUpdate = true;
}

function DecalPreview({ decal, editor, geometry, origin, outline, order }) {
  const lastProjection = useRef(null);
  useFrame(() => {
    const current = editor.preview ?? decal;
    if (lastProjection.current?.decal !== current || lastProjection.current.geometry !== geometry) {
      updateDecalUVs(geometry, current, origin);
      lastProjection.current = { decal: current, geometry };
    }
  });
  return (
    <mesh geometry={geometry} raycast={NO_HIT} renderOrder={order}>
      <meshBasicMaterial color="#ffe0a0" map={outline} alphaTest={0.5} depthWrite={false}
        polygonOffset polygonOffsetFactor={-2} polygonOffsetUnits={-2} />
    </mesh>
  );
}

export function DecalAnchor({ decal, editor }) {
  const ray = useMemo(() => new Raycaster(), []);
  const lastCenter = useMemo(() => new Vector3(Infinity, Infinity, Infinity), []);

  useFrame(({ camera, size }) => {
    const panel = editor.controls.current;
    const part = editor.partMeshes.current[decal.partId];
    if (!panel || !part) return;
    camera.updateMatrixWorld();
    const world = part.localToWorld(new Vector3().fromArray(decal.center));
    const center = world.clone().project(camera);
    if (!lastCenter.equals(center)) {
      lastCenter.copy(center);
      // Only test for obstruction when the part or camera moves, never on each turn.
      ray.setFromCamera(center, camera);
      ray.far = world.distanceTo(camera.position) - 0.001;
      const visible = Math.abs(center.x) <= 1 && Math.abs(center.y) <= 1 && Math.abs(center.z) <= 1
        && !ray.intersectObjects(Object.values(editor.partMeshes.current), false).some((hit) => !hit.object.material.transparent);
      panel.style.visibility = visible ? 'visible' : 'hidden';
    }
    const depth = -world.applyMatrix4(camera.matrixWorldInverse).z;
    const pixelsPerUnit = size.height / camera.getViewSize(depth, new Vector2()).y;
    const { width, height } = decalSize(editor.preview ?? decal);
    // Use a stable radius so the buttons stay under the pointer during rotation.
    panel.style.setProperty('--decal-x', (center.x + 1) * size.width / 2 + 'px');
    panel.style.setProperty('--decal-y', (1 - center.y) * size.height / 2 + 'px');
    panel.style.setProperty('--decal-size', Math.hypot(width, height) * pixelsPerUnit + 'px');
  });
  return null;
}

export default function DecalInteraction({ actions, parts, partMeshes, onPreview }) {
  const { camera, gl } = useThree();

  useLayoutEffect(() => {
    const canvas = gl.domElement;
    const raycaster = new Raycaster();
    const ndc = new Vector2();
    let gesture = null;

    function surfaceAt(x, y) {
      const bounds = canvas.getBoundingClientRect();
      if (x < bounds.left || x > bounds.right || y < bounds.top || y > bounds.bottom) return null;
      ndc.set(2 * (x - bounds.left) / bounds.width - 1, 1 - 2 * (y - bounds.top) / bounds.height);
      raycaster.setFromCamera(ndc, camera);
      const [hit] = raycaster.intersectObjects(Object.values(partMeshes.current), false);
      if (!hit) return null;
      return {
        partId: hit.object.userData.partId,
        center: hit.object.worldToLocal(hit.point),
        normal: (hit.normal ?? hit.face.normal).normalize(),
      };
    }

    function screenCenter(decal, bounds) {
      const mesh = partMeshes.current[decal.partId];
      const point = mesh.localToWorld(new Vector3().fromArray(decal.center)).project(camera);
      return {
        x: bounds.left + (point.x + 1) * bounds.width / 2,
        y: bounds.top + (1 - point.y) * bounds.height / 2,
      };
    }

    // A shrunken sticker can be only a few pixels across on a phone. Prefer
    // exact hits, then the nearest visible center within fingertip range.
    function nearbySticker(x, y, bounds) {
      let nearest;
      let radius = 14;
      for (const decal of actions.current.decals) {
        const point = screenCenter(decal, bounds);
        const distance = Math.hypot(point.x - x, point.y - y);
        if (distance > radius) continue;
        const hit = surfaceAt(point.x, point.y);
        if (hit?.partId !== decal.partId || hit.center.distanceTo(new Vector3().fromArray(decal.center)) > 0.001) continue;
        nearest = decal;
        radius = distance;
      }
      return nearest;
    }

    function start(event) {
      if (!event.isPrimary) {
        // A second finger can start a camera gesture only when no decal is being dragged.
        if (gesture?.decal) event.stopPropagation();
        else gesture = null;
        return;
      }
      if (!actions.current.decalsActive || event.button !== 0) return;
      const { clientX: x, clientY: y, pointerId } = event;
      const bounds = canvas.getBoundingClientRect();
      const surface = surfaceAt(x, y);
      let decal = surface && decalAt(actions.current.decals, parts, surface);
      if (!decal && event.pointerType === 'touch') decal = nearbySticker(x, y, bounds);
      gesture = { pointerId, x, y, decal, moved: false };
      if (!decal) return;
      actions.current.selectDecal(decal);
      const center = screenCenter(decal, bounds);
      gesture.offsetX = center.x - x;
      gesture.offsetY = center.y - y;
      gesture.rotation = new Quaternion().fromArray(decal.orientation);
      gesture.normal = NORMAL.clone().applyQuaternion(gesture.rotation);
      event.stopPropagation();
      canvas.setPointerCapture(pointerId);
    }

    function move(event) {
      if (gesture?.pointerId !== event.pointerId) return;
      const { clientX: x, clientY: y } = event;
      gesture.moved ||= Math.hypot(x - gesture.x, y - gesture.y) > 6;
      if (!gesture.decal) return;
      event.stopPropagation();
      if (!gesture.moved || !actions.current.decalsActive) return;
      const surface = surfaceAt(x + gesture.offsetX, y + gesture.offsetY);
      if (!surface) return;
      const turn = new Quaternion().setFromUnitVectors(gesture.normal, surface.normal);
      gesture.preview = {
        ...gesture.decal, partId: surface.partId, center: surface.center.toArray(),
        orientation: turn.multiply(gesture.rotation).normalize().toArray(),
      };
      onPreview(gesture.preview);
    }

    function end(event) {
      if (gesture?.pointerId !== event.pointerId) return;
      const current = gesture;
      gesture = null;
      if (current.decal) {
        event.stopPropagation();
        if (current.preview && actions.current.decalsActive) actions.current.updateDecal(current.preview);
        onPreview(null);
        return;
      }
      const { clientX: x, clientY: y } = event;
      if (!actions.current.decalsActive || current.moved || Math.hypot(x - current.x, y - current.y) > 6) return;
      const surface = surfaceAt(x, y);
      if (surface) {
        actions.current.placeDecal(surface.partId, surface.center.toArray(), faceCamera(surface.normal, camera).toArray());
      } else {
        actions.current.selectDecal(null);
      }
    }

    function cancel(event) {
      if (gesture?.pointerId !== event.pointerId) return;
      gesture = null;
      onPreview(null);
    }

    canvas.addEventListener('pointerdown', start, true);
    canvas.addEventListener('pointermove', move, true);
    canvas.addEventListener('pointerup', end, true);
    canvas.addEventListener('pointercancel', cancel, true);
    canvas.addEventListener('lostpointercapture', cancel);
    return () => {
      canvas.removeEventListener('pointerdown', start, true);
      canvas.removeEventListener('pointermove', move, true);
      canvas.removeEventListener('pointerup', end, true);
      canvas.removeEventListener('pointercancel', cancel, true);
      canvas.removeEventListener('lostpointercapture', cancel);
      if (gesture?.preview) onPreview(null);
      if (gesture && canvas.hasPointerCapture(gesture.pointerId)) canvas.releasePointerCapture(gesture.pointerId);
    };
  }, [actions, camera, gl, onPreview, parts, partMeshes]);

  return null;
}
