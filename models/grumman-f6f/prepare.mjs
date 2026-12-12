import assert from 'node:assert/strict';
import { Box3, Vector3 } from 'three';
import { cap, islands, keyAt, readGlb, sceneMeshes, split, writeKit } from '../prepare-utils.mjs';
import { parts } from './parts.js';

const { doc, accessor } = await readGlb(new URL('./f6f.glb', import.meta.url));
// Remove the viewer transforms. The aircraft is already Y-up, facing +Z.
delete doc.nodes[0].matrix;
delete doc.nodes[1].matrix;
const meshes = sceneMeshes(doc, accessor);
assert.equal(meshes.length, 276);
const kit = new Map(Object.keys(parts).map((id) => [id, []]));

function range(first, last) {
  return Array.from({ length: last - first + 1 }, (_, i) => first + i);
}

function add(id, ...groups) {
  for (const group of groups) kit.get(id).push(...group);
}

function addMeshes(id, ...indices) {
  add(id, ...indices.flat().map((i) => meshes[i]));
}

// The seat halves are interleaved with the figure in the source group.
const pilot = [127, 128, 129, 130, 131, 133, 134, 135, 136, 138, 139, 140, 141, 142];
const unused = new Set(meshes.filter((_, i) => !pilot.includes(i)).flat());
addMeshes('seat', 132, 137);
addMeshes('stick', 71);

// The interior repeats the outside skin and glazing with reversed winding.
// Keep the exterior copies and use the shared faces to find the canopy frame.
const faceKey = (t) => t.map(({ p }) => keyAt(p, 1e5)).sort().join('|');
const skin = new Set(meshes[272].map(faceKey));
const shared = new Set();
const panels = (index) => islands(meshes[index], (v) => v);
const cabin = panels(114);
for (const [i, triangles] of cabin.entries()) {
  for (const face of triangles) {
    const key = faceKey(face);
    if (skin.has(key)) {
      shared.add(key);
      unused.delete(face);
    } else if (i === 1) kit.get('bulkhead').push(face);
    else if ([3, 6, 7].includes(i)) kit.get('panel').push(face);
    else kit.get('cockpit').push(face);
  }
}
assert.equal(shared.size, 212);
// Inset the lining slightly so its ends don't show through the fuselage.
for (const { p } of new Set(meshes[114].flat())) {
  p.x *= 0.99;
  p.y = 2.1 + (p.y - 2.1) * 0.99;
}

assert.deepEqual(new Set(meshes[115].map(faceKey)), new Set(meshes[273].map(faceKey)));
for (const face of meshes[115]) unused.delete(face);
const panes = islands(meshes[273]);
assert.equal(panes.length, 8);
add('roof', panes[0]);
add('front-glass-l', panes[1]);
add('front-glass-r', panes[2]);
add('windscreen', panes[3]);
add('rear-glass-l', panes[4], panes[5]);
add('rear-glass-r', panes[6], panes[7]);

// Follow the existing panel seams and the rings at the tail and engine.
const body = panels(272);
assert.equal(body.length, 40);
function bodyPanels(id, ...indices) {
  add(id, ...indices.map((i) => body[i]));
}
for (const [i, id, cowl] of [
  [0, 'shell-l', 'cowl-l'], [1, 'shell-r', 'cowl-r'], [2, 'belly'],
  [3, 'forward-deck', 'upper-cowl'], [9, 'spine'],
]) {
  for (const face of body[i]) {
    if (face.every(({ p }) => p.z < -4.48)) kit.get('tail-cone').push(face);
    else if (cowl && face.every(({ p }) => p.z >= 1.515)) kit.get(cowl).push(face);
    else if (shared.has(faceKey(face)) && face.every(({ p }) => p.y > 2.91)) kit.get('canopy-frame').push(face);
    else kit.get(id).push(face);
  }
}
bodyPanels('tail-cone', 11, 15, 21, 22, 23, 24);
bodyPanels('belly', 33, 37, 38);
bodyPanels('firewall', 14);
bodyPanels('chin', 5, 7);
bodyPanels('intake', 6, 8, 10, 13, 16, 20, 25, 26, 27, 28, 32, 34, 35, 36, 39);
bodyPanels('nose-ring', 4, 12, 17, 18, 19, 29, 30, 31);
addMeshes('intake', 98, 99);
addMeshes('exhaust-l', 22, 23, 24, 28, 29, 30);
addMeshes('exhaust-r', 25, 26, 27, 31, 32, 33);
addMeshes('crankcase', 270);
addMeshes('engine-rear', range(143, 205));
addMeshes('engine-front', range(206, 268));
const hub = panels(275);
add('prop-hub', ...hub.slice(2));
add('spinner', hub[0], hub[1]);
const blades = islands(meshes[269]);
add('blade-r', blades[0]);
add('blade-l', blades[1]);
add('blade-bottom', blades[2]);

// Separate the recessed wheel bays before cutting the wing skins.
for (const [side, index] of [['l', 101], ['r', 69]]) {
  const wing = panels(index);
  assert.equal(wing.length, 18);
  add('inner-wing-' + side, wing[0], wing[1], wing[4]);
  add('well-' + side, wing[2], wing[3], ...wing.slice(5));
}
addMeshes('leading-edge-l', range(108, 113));
addMeshes('leading-edge-r', range(102, 107));
addMeshes('probe', 116);
addMeshes('fin', 274);
addMeshes('stabilizer-l', 100);
addMeshes('stabilizer-r', 70);
addMeshes('aerial', 118, 119, 120, 121);
addMeshes('hook', 34, 35);

addMeshes('leg-l', 48, 50, 51, 52, 55, 56, 57);
addMeshes('hub-l', 53);
addMeshes('tyre-l', 49);
addMeshes('door-l', 54, 58);
addMeshes('leg-r', 38, 39, 40, 43, 44, 45, 47);
addMeshes('hub-r', 41);
addMeshes('tyre-r', 37);
addMeshes('door-r', 42, 46);
addMeshes('tail-strut', 0, 122, 123, 124);
addMeshes('tail-hub', 125, 126, 271);
addMeshes('tail-tyre', 36);

// Each decorative underwing model stays together as one paintable tray piece.
addMeshes('pylon-l', 60, 62, 63);
addMeshes('store-l', range(93, 97));
addMeshes('missile-inner-l', range(74, 80));
addMeshes('missile-middle-l', 72, 73, range(81, 85));
addMeshes('missile-outer-l', range(86, 92));
addMeshes('pylon-r', 59, 61, 117);
addMeshes('store-r', range(64, 68));
addMeshes('missile-inner-r', 3, 4, range(12, 16));
addMeshes('missile-middle-r', 1, 2, range(7, 11));
addMeshes('missile-outer-r', 5, 6, range(17, 21));

// Account for every original face before introducing the cut surfaces.
for (const [id, triangles] of kit) {
  for (const face of triangles) assert(unused.delete(face), 'Duplicate or unexpected face in ' + id);
}
assert.equal(unused.size, 0, 'Unassigned source faces');

function cut(negative, positive, plane, normal) {
  const [a, b] = split(kit.get(negative), plane);
  const seam = cap(a, plane, normal.normalize());
  assert(seam.length, 'Open cut between ' + negative + ' and ' + positive);
  kit.set(negative, a.concat(seam));
  kit.set(positive, b.concat(seam.map((face) =>
    face.map(({ p, n }) => ({ p, n: n.clone().negate() })).reverse())));
}

// Close the open root first so the sloping trailing edge cuts form loops.
for (const [side, sign] of [['l', 1], ['r', -1]]) {
  const inner = 'inner-wing-' + side;
  const span = ({ x }) => sign * x;
  const root = Math.min(...kit.get(inner).flat().map(({ p }) => span(p)));
  add(inner, cap(kit.get(inner), (p) => span(p) - root, new Vector3(-sign, 0, 0)));
  cut(inner, 'wingtip-' + side, (p) => span(p) - 5.86, new Vector3(sign, 0, 0));
  cut(inner, 'flap-' + side, (p) => 0.162 * span(p) - p.z - 1.45, new Vector3(0.162 * sign, 0, -1));
  cut('flap-' + side, 'aileron-' + side, (p) => span(p) - 3.65, new Vector3(sign, 0, 0));
  cut(inner, 'outer-wing-' + side, (p) => span(p) - 2.87, new Vector3(sign, 0, 0));
  cut('stabilizer-' + side, 'elevator-' + side, (p) => -p.z - 6.075, new Vector3(0, 0, -1));
}
cut('fin', 'rudder', (p) => -p.z - 6.17, new Vector3(0, 0, -1));

// Park the aircraft on all three tyres and raise the hanging tail hook clear
// of the workbench. Rotate shared positions and flat cap normals only once.
function rotate(triangles, angle, pivot = new Vector3()) {
  const axis = new Vector3(1, 0, 0);
  const vertices = triangles.flat();
  for (const p of new Set(vertices.map((v) => v.p))) p.sub(pivot).applyAxisAngle(axis, angle).add(pivot);
  for (const n of new Set(vertices.map((v) => v.n))) n.applyAxisAngle(axis, angle);
}
rotate(meshes[35], 0.85, new Vector3(0, 1.73, -6.58));
rotate([...kit.values()].flat(), -0.16624);

const bounds = new Box3();
const ready = new Set();
for (const [id, triangles] of kit) {
  assert(triangles.length, 'Empty part ' + id);
  for (const need of parts[id].needs) assert(ready.has(need), id + ' must follow ' + need);
  ready.add(id);
  for (const face of triangles) for (const { p } of face) bounds.expandByPoint(p);
}
const scale = (bounds.max.x - bounds.min.x) / 7.5;
const origin = bounds.getCenter(new Vector3());
origin.y = bounds.min.y + 1.04 * scale;
await writeKit({
  output: new URL('./kit.glb', import.meta.url), generator: 'Grumman F6F-5 Hellcat model kit',
  extras: doc.asset.extras, parts: kit, origin, scale,
});
