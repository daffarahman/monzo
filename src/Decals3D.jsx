import React, { useEffect, useLayoutEffect, useMemo } from 'react';
import { useThree } from '@react-three/fiber';
import { CanvasTexture, Euler, LinearFilter, Matrix4, Mesh, Quaternion, Raycaster, Vector2, Vector3 } from 'three';
import { DecalGeometry } from 'three/addons/geometries/DecalGeometry.js';
import { DECAL_DEPTH, DECAL_SHAPES, insideDecal } from './decals.js';

const NORMAL = new Vector3(0, 0, 1);
const NO_HIT = () => {};

function projectedRotation(right, normal, view) {
  // Keep the screen direction while projecting the decal axis onto the part.
  right.addScaledVector(view, -right.dot(normal) / view.dot(normal)).normalize();
  const up = new Vector3().crossVectors(normal, right).normalize();
  return new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(right, up, normal));
}

export function rotateDecal(decal, clockwise, camera) {
  const angle = (clockwise ? -1 : 1) * Math.PI / 12;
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
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');
  const image = ctx.createImageData(size, size);
  for (let row = 0; row < size; row++) {
    const y = 0.5 - (row + 0.5) / size;
    for (let column = 0; column < size; column++) {
      const x = (column + 0.5) / size - 0.5;
      if (insideDecal(shape, x, y) && (!outline || !insideDecal(shape, x * 1.12, y * 1.12))) {
        const pixel = (row * size + column) * 4;
        image.data.fill(255, pixel, pixel + 4);
      }
    }
  }
  ctx.putImageData(image, 0, 0);
  const texture = new CanvasTexture(canvas);
  texture.minFilter = LinearFilter;
  return texture;
}

export function useDecalMasks() {
  const masks = useMemo(() => Object.fromEntries(Object.keys(DECAL_SHAPES).map((shape) => [shape, {
    fill: makeMask(shape, false), outline: makeMask(shape, true),
  }])), []);
  useEffect(() => () => {
    for (const { fill, outline } of Object.values(masks)) {
      fill.dispose();
      outline.dispose();
    }
  }, [masks]);
  return masks;
}

function projectDecal(surface, center, orientation, shape) {
  const { width, height } = DECAL_SHAPES[shape];
  const rotation = new Quaternion().fromArray(orientation);
  const facing = NORMAL.clone().applyQuaternion(rotation);
  const geometry = new DecalGeometry(new Mesh(surface, null), new Vector3().fromArray(center),
    new Euler().setFromQuaternion(rotation), new Vector3(width, height, DECAL_DEPTH));
  const normals = geometry.getAttribute('normal');
  if (!normals) return geometry;
  const front = [];
  const normal = new Vector3();
  for (let i = 0; i < normals.count; i += 3) {
    // Thin surfaces may fit entirely inside the projector. Keep the side that was hit.
    if (normal.fromBufferAttribute(normals, i).dot(facing) > 0.05
      || normal.fromBufferAttribute(normals, i + 1).dot(facing) > 0.05
      || normal.fromBufferAttribute(normals, i + 2).dot(facing) > 0.05) front.push(i, i + 1, i + 2);
  }
  geometry.setIndex(front);
  return geometry;
}

export function DecalLayer({ decal, surface, masks, selected, order }) {
  const { center, orientation, shape } = decal;
  const geometry = useMemo(() => projectDecal(surface, center, orientation, shape), [surface, center, orientation, shape]);
  useEffect(() => () => geometry.dispose(), [geometry]);
  return (
    <>
      <mesh geometry={geometry} raycast={NO_HIT} renderOrder={order}>
        <meshStandardMaterial color={decal.color} map={masks.fill} roughness={0.74} metalness={0.04}
          alphaTest={0.5} depthWrite={false} polygonOffset polygonOffsetFactor={-2} polygonOffsetUnits={-2} />
      </mesh>
      {selected && <mesh geometry={geometry} raycast={NO_HIT} renderOrder={1000 + order}>
        <meshBasicMaterial color="#ffe0a0" map={masks.outline} alphaTest={0.5} depthWrite={false}
          polygonOffset polygonOffsetFactor={-2} polygonOffsetUnits={-2} />
      </mesh>}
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

function decalAt(decals, { partId, center, normal }) {
  const point = new Vector3();
  const facing = new Vector3();
  const rotation = new Quaternion();
  return decals.findLast((decal) => {
    if (decal.partId !== partId) return false;
    const { width, height } = DECAL_SHAPES[decal.shape];
    rotation.fromArray(decal.orientation).invert();
    if (facing.copy(normal).applyQuaternion(rotation).z <= 0.05) return false;
    point.copy(center).sub(new Vector3().fromArray(decal.center)).applyQuaternion(rotation);
    return Math.abs(point.z) <= DECAL_DEPTH / 2 && insideDecal(decal.shape, point.x / width, point.y / height);
  });
}

export default function DecalInteraction({ actions, partMeshes, onPreview }) {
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
        mesh: hit.object,
        partId: hit.object.userData.partId,
        center: hit.object.worldToLocal(hit.point),
        normal: (hit.normal ?? hit.face.normal).normalize(),
      };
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
      const surface = surfaceAt(x, y);
      const decal = surface && decalAt(actions.current.decals, surface);
      gesture = { pointerId, x, y, decal, moved: false };
      if (!decal) return;
      actions.current.selectDecal(decal);
      const center = surface.mesh.localToWorld(new Vector3().fromArray(decal.center)).project(camera);
      const bounds = canvas.getBoundingClientRect();
      gesture.offsetX = bounds.left + (center.x + 1) * bounds.width / 2 - x;
      gesture.offsetY = bounds.top + (1 - center.y) * bounds.height / 2 - y;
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
  }, [actions, camera, gl, onPreview, partMeshes]);

  return null;
}
