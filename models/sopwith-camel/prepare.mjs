import assert from 'node:assert/strict';
import { Box3, Vector3 } from 'three';
import { islands, readGlb, sceneMeshes, writeKit } from '../prepare-utils.mjs';
import { parts } from './parts.js';

const { doc, accessor } = await readGlb(new URL('./sopwith.glb', import.meta.url));
const meshes = sceneMeshes(doc, accessor);
const kit = new Map(Object.keys(parts).map((id) => [id, []]));
const mesh = (...indices) => indices.flatMap((i) => meshes[i]);

function add(id, ...groups) {
  for (const group of groups) kit.get(id).push(...group);
}

// Most paired fittings share a mesh but have no faces across the centreline.
// With the nose pointing along +Z, the port side is +X.
function pair(id, ...groups) {
  for (const group of groups) {
    for (const triangle of group) {
      const port = triangle[0].p.x > 0;
      assert(triangle.every(({ p }) => (p.x > 0) === port), 'Crossing face in ' + id);
      kit.get(id + (port ? '-l' : '-r')).push(triangle);
    }
  }
}

// The fuselage and nose are each exported as one material. Weld the seams to
// find the inserts, then follow the original index boundaries for the panels.
const [body, chin, ...inserts] = islands(meshes[1]);
const skin = islands(body, (v) => v);
const nose = islands(meshes[2], (v) => v);
assert.deepEqual([inserts.length, skin.length, nose.length], [4, 37, 9]);
add('shell-l', skin[0], skin[35]);
add('shell-r', skin[1], skin[36]);
add('decking', skin[2], skin[7], skin[31], skin[34]);
add('belly', skin[3]);
add('cockpit', ...skin.slice(4, 7), skin[8], skin[9], skin[24], skin[28], skin[32], skin[33]);
add('lower-nose', chin, nose[1], nose[2]);
pair('nose', ...nose.slice(3), ...inserts.slice(2));
pair('hatch', mesh(63, 64));
add('upper-nose', nose[0], inserts[0], inserts[1], ...skin.slice(10, 24), ...skin.slice(25, 28), skin[29], skin[30]);

add('tailplane', meshes[5]);
add('fin', meshes[4]);
add('rudder', meshes[3]);
pair('elevator', meshes[6]);
pair('tail-brace', mesh(72, 73, 74, 75));
add('elevator-cables', mesh(76, 77, 83));

add('engine', meshes[66]);
add('engine-fittings', meshes[67]);
add('prop-hub', mesh(65, 80));
add('cowling', mesh(0, 18));
add('propeller', meshes[82]);

// Keep the small cable ends and control horns with their corresponding wires.
pair('lower-wing', meshes[9]);
pair('lower-aileron', mesh(10, 68, 69, 70, 71, 81));
pair('front-strut', meshes[11]);
pair('rear-strut', meshes[20]);
pair('front-cabane', meshes[21]);
pair('rear-cabane', meshes[22]);
add('centre-wing', meshes[8]);
add('centre-brace', mesh(78, 79, 84));
pair('cabane-brace', mesh(47, 48, 49, 50, 51, 52));

const upper = islands(meshes[7]);
assert.deepEqual(upper.map((group) => group.length), [144, 144, 28, 28]);
pair('upper-wing', upper[0], upper[1]);
pair('upper-aileron', upper[2], upper[3]);
pair('strut-brace', mesh(35, 36, 37, 38, 39, 40));
pair('front-wires', mesh(23, 24, 25, 26, 27, 28, 41, 42, 43));
pair('rear-wires', mesh(29, 30, 31, 32, 33, 34, 44, 45, 46));

pair('gear', mesh(15, 16, 17));
add('axle', meshes[14]);
add('gear-brace', mesh(53, 54, 55, 56, 57, 58, 59, 60, 61, 62));
const wheels = islands(meshes[13]);
assert.deepEqual(wheels.map((group) => group.length), [204, 204, 134, 134]);
pair('hub', wheels[0], wheels[1]);
pair('tyre', meshes[12]);
pair('rim', wheels[2], wheels[3], meshes[19]);

// Check the build order and account for every source face exactly once.
const unused = new Set(meshes.flat());
const bounds = new Box3();
const ready = new Set();
for (const [id, triangles] of kit) {
  assert(triangles.length, 'Empty part ' + id);
  for (const need of parts[id].needs) assert(ready.has(need), id + ' must follow ' + need);
  ready.add(id);
  for (const triangle of triangles) {
    assert(unused.delete(triangle), 'Duplicate or unexpected face in ' + id);
    for (const { p } of triangle) bounds.expandByPoint(p);
  }
}
assert.equal(unused.size, 0, 'Unassigned source faces');
const scale = (bounds.max.x - bounds.min.x) / 7.5;
const origin = bounds.getCenter(new Vector3());
origin.y = bounds.min.y + 1.04 * scale;
await writeKit({
  output: new URL('./kit.glb', import.meta.url), generator: 'Sopwith Camel model kit',
  extras: doc.asset.extras, parts: kit, origin, scale,
});
