import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { Box3, Ray, Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { nextPart } from '../src/workbench/kit.js';
import { createFitCheck } from '../src/workbench/placement.js';

for (const slug of ['nissan-z-proto', 'nissan-skyline-r34-gtr']) {
  const { parts } = await import('../models/' + slug + '/parts.js');
  const data = await readFile(new URL('../models/' + slug + '/kit.glb', import.meta.url));
  const { scene } = await new GLTFLoader().parseAsync(data.buffer.slice(data.byteOffset, data.byteOffset + data.length), '');

  test(slug + ' can be assembled in manual order with one mesh per part', () => {
    const model = { parts, partIds: Object.keys(parts) };
    const fitted = [];
    for (const mesh of scene.children) {
      assert.equal(nextPart(model, fitted), mesh.name);
      const { index, attributes } = mesh.geometry;
      assert.ok(index.count > 0 && attributes.position.count === attributes.normal.count, mesh.name);
      fitted.push(mesh.name);
    }
    assert.deepEqual(fitted, model.partIds);
  });

  test(slug + ' has four grounded wheels at the correct corners', () => {
    for (const corner of ['fl', 'fr', 'rl', 'rr']) {
      const tyre = scene.getObjectByName('tyre-' + corner);
      const { x, z } = tyre.position;
      assert.equal(x > 0, corner.endsWith('l'));
      assert.equal(z > 0, corner.startsWith('f'));
      assert.ok(Math.abs(new Box3().setFromObject(tyre).min.y + 1.04) < 0.001);
    }
  });

  test(slug + ' accepts placement through open window frames and rims', () => {
    const fits = createFitCheck();
    for (const id of ['surround-l', 'surround-r', 'rim-fl', 'rim-fr', 'rim-rl', 'rim-rr']) {
      const mesh = scene.getObjectByName(id);
      const ray = new Ray(mesh.position.clone().add(new Vector3(2, 0.08, 0)), new Vector3(-1, 0, 0));
      assert.equal(fits(ray, mesh, 0.01, false), false, id);
      assert.ok(fits(ray, mesh, 0.01, parts[id].fitAcrossGaps), id);
    }
  });
}
