import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { Ray, Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { parts } from '../models/grumman-f6f/parts.js';
import { createFitCheck } from '../src/workbench/placement.js';

const data = await readFile(new URL('../models/grumman-f6f/kit.glb', import.meta.url));
const { scene } = await new GLTFLoader().parseAsync(data.buffer.slice(data.byteOffset, data.byteOffset + data.length), '');
const checkFit = createFitCheck();

// Aim relative to the assembled pivot, with a small tolerance to simulate a close-up.
function fits(id, eye, offset, tolerance = 0.01, bridge = parts[id].fitAcrossGaps) {
  const mesh = scene.getObjectByName(id);
  const direction = new Vector3(...eye).normalize().negate();
  const origin = mesh.position.clone().add(new Vector3(...offset)).addScaledVector(direction, -3);
  return checkFit(new Ray(origin, direction), mesh, tolerance, bridge);
}

test('the Grumman cowling fits through its opening from the front and at an angle', () => {
  assert.ok(fits('chin', [0, 0, 1], [0, 0.16, 0]));
  assert.ok(fits('chin', [1, -0.3, -1], [-0.18, 0.1, 0]));
  assert.equal(fits('chin', [1, 0, 0], [0, 0.24, 0.21]), false, 'empty corner of the bounding box');
});

test('gaps in grouped and hollow parts count only when enabled', () => {
  for (const [id, eye, offset] of [
    ['exhaust-l', [0, 0, -1], [0.04, 0.08, 0]],
    ['exhaust-r', [0, 0, -1], [-0.04, 0.08, 0]],
    ['canopy-frame', [0, 0, 1], [0, -0.1, 0]],
    ['nose-ring', [0, 0, 1], [0.09, 0.06, 0]],
    ['tyre-l', [1, 0, 0], [0, 0, 0.052]],
    ['tyre-r', [1, 0, 0], [0, 0, 0.052]],
    ['tail-tyre', [1, 0, 0], [0, 0, 0.017]],
  ]) {
    assert.equal(fits(id, eye, offset, 0.01, false), false, id);
    assert.ok(fits(id, eye, offset), id);
  }
});

test('a drag can align by the pivot even when no face crosses it', () => {
  assert.ok(fits('aerial', [1, 0, 0], [0, 0, 0]));
  assert.equal(fits('aerial', [1, 0, 0], [0, -0.1, 0]), false);
});

test('thin edges keep their tolerance and distant drops miss', () => {
  assert.ok(fits('stick', [0, 0, -1], [0.025, 0.08, 0], 0.02));
  assert.equal(fits('stick', [0, 0, -1], [0.04, 0.08, 0], 0.02), false);
  assert.equal(fits('chin', [0, 0, 1], [1, 0, 0]), false);
});
