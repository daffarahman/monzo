import assert from 'node:assert/strict';
import { Box3, Vector3 } from 'three';
import { cap, islands, readGlb, sceneMeshes, split, writeKit } from '../prepare-utils.mjs';
import { parts } from './parts.js';

const input = new URL('./source.glb', import.meta.url);
const output = new URL('./kit.glb', import.meta.url);
const { doc, accessor } = await readGlb(input);
const meshes = sceneMeshes(doc, accessor);
const [airframe, gear, frontMount, portMount, starboardMount, shuttle] = meshes;
const pieces = new Map(Object.keys(parts).map((id) => [id, []]));
const remaining = new Set(meshes.flat());

function consume(triangles) {
  for (const triangle of triangles) assert(remaining.delete(triangle), 'Duplicate or unknown triangle');
}

function add(id, ...groups) {
  assert(pieces.has(id), 'Unknown part ' + id);
  for (const group of groups) {
    consume(group);
    pieces.get(id).push(...group);
  }
}

// Replace each cut face in the inventory with its fragments. Cap closed
// cross sections immediately so subsequent cuts also divide the end faces.
function cut(triangles, plane, normal) {
  consume(triangles);
  const halves = split(triangles, plane);
  if (normal) {
    halves[0].push(...cap(halves[0], plane, normal));
    halves[1].push(...cap(halves[1], plane, normal.clone().negate()));
  }
  for (const half of halves) for (const triangle of half) remaining.add(triangle);
  return halves;
}

const bounds = (triangles) => new Box3().setFromPoints(triangles.flat().map(({ p }) => p));
const sideOf = (x) => x > 0 ? 'l' : 'r'; // Nose points along +Z.
const alongX = new Vector3(1, 0, 0);
const alongZ = new Vector3(0, 0, 1);

// Weld split normals to recover fittings. Within the skin, indexed
// connectivity preserves the artist's seams between glass and frames.
const fittings = islands(airframe);
const panels = islands(fittings[0], (v) => v);
const orbiter = islands(shuttle, (v) => v);
assert.deepEqual([fittings.length, panels.length, orbiter.length], [58, 137, 184]);
const panel = (...indices) => indices.flatMap((i) => panels[i]);
const fitting = (...indices) => indices.flatMap((i) => fittings[i]);
const orb = (...indices) => indices.flatMap((i) => orbiter[i]);

for (const [side, frame, front, middle, rear] of [
  ['l', [12, 23, 24], 13, 38, 39],
  ['r', [11, 21, 22], 14, 41, 40],
]) {
  add('carrier-frame-' + side, panel(...frame));
  add('carrier-window-' + side + '-1', panels[front]);
  add('carrier-window-' + side + '-2', panels[middle]);
  add('carrier-window-' + side + '-3', panels[rear]);
}

const centre = (p) => p.x + 0.0013;
function halves(id, triangles) {
  const [right, left] = cut(triangles, centre, alongX);
  add(id + '-l', left);
  add(id + '-r', right);
}

// Keep the original wing roots and fuselage centreline. Break the barrel
// behind the upper deck, ahead of the tail taper and at the nose cone.
const skin = fittings[0].filter((triangle) => remaining.has(triangle));
const [wingR, rest] = cut(skin, (p) => centre(p) + 3.22, alongX);
const [body, wingL] = cut(rest, (p) => centre(p) - 3.22, alongX);
const [aft, midAndNose] = cut(body, (p) => p.z + 7, alongZ);
const [mid, nose] = cut(midAndNose, (p) => p.z - 15.5, alongZ);
const [forward, radome] = cut(nose, (p) => p.z - 26.8, alongZ);
const [barrel, deck] = cut(forward, (p) => p.y - 6.38, new Vector3(0, 1, 0));
halves('carrier-aft', aft);
halves('carrier-forward', barrel);
halves('carrier-deck', deck);
halves('carrier-radome', radome);
const fairing = panel(2, 54, 55, 56, 57, 95, 96, 97, 98, 99, 100, 113, 114, 133);
halves('carrier-belly', fairing);
halves('carrier-shell', mid.filter((triangle) => remaining.has(triangle)));
add('carrier-aft-l', fittings[10]);
add('carrier-aft-r', fittings[49]);
add('carrier-belly-l', fittings[50]);
add('carrier-belly-r', fittings[51]);

function carrierWing(side, triangles) {
  // The hinge lines sweep back at different angles. Take complete faces
  // along each hinge before cutting the fixed wing between the pylons.
  const groups = Object.groupBy(triangles, (triangle) => {
    const behind = (from, to, sweep, intercept) => triangle.every(({ p }) => {
      const x = Math.abs(p.x);
      return x >= from && x <= to && p.z + sweep * x < intercept;
    });
    if (behind(3.2, 8.89, 0.35, 3.36)) return 'inner';
    if (behind(10.19, 16.46, 0.68, 6.96)) return 'outer';
    if (behind(17.28, 22.14, 0.75, 7.5)) return 'aileron';
    return 'fixed';
  });
  add('flap-' + side + '-in', groups.inner);
  add('flap-' + side + '-out', groups.outer);
  add('aileron-' + side, groups.aileron);
  const outward = new Vector3(side === 'l' ? 1 : -1, 0, 0);
  const [inner, outboard] = cut(groups.fixed, (p) => Math.abs(p.x) - 10, outward);
  const [outer, tip] = cut(outboard, (p) => Math.abs(p.x) - 22.25, outward);
  add('carrier-wing-' + side, inner);
  add('carrier-outer-' + side, outer);
  add('carrier-tip-' + side, tip);
}
carrierWing('l', wingL);
carrierWing('r', wingR);
add('fairings-l-in', fitting(16, 19));
add('fairings-r-in', fitting(18, 20));
add('fairings-l-out', fitting(22, 24));
add('fairings-r-out', fitting(21, 23));
add('carrier-tip-l', fittings[43]);
add('carrier-tip-r', fittings[44]);
add('flap-l-out', fitting(52, 53, 54));
add('flap-r-out', fitting(55, 56, 57));

for (const [position, pylon, casing, fan, core] of [
  ['l-in', 13, 3, [25, 39, 45], [5, 33, 36]],
  ['l-out', 12, 4, [26, 40, 46], [8, 31, 35]],
  ['r-in', 14, 2, [27, 41, 47], [6, 32, 37]],
  ['r-out', 11, 1, [28, 42, 48], [7, 34, 38]],
]) {
  add('pylon-' + position, fittings[pylon]);
  add('engine-' + position, fittings[casing]);
  add('fan-' + position, fitting(...fan));
  add('exhaust-' + position, fitting(...core));
}

for (const triangle of fittings[9]) {
  const rudder = triangle.every(({ p }) => p.z + 0.585 * p.y < -18.5);
  add(rudder ? 'carrier-rudder' : 'carrier-fin', [triangle]);
}
for (const [side, index, root] of [['l', 17, 29], ['r', 15, 30]]) {
  add('stabilizer-' + side, fittings[root]);
  for (const triangle of fittings[index]) {
    const elevator = triangle.every(({ p }) => p.z + 0.497 * Math.abs(p.x) < -23.36 && Math.abs(p.x) < 8.75);
    add((elevator ? 'elevator-' : 'stabilizer-') + side, [triangle]);
  }
}

// Each tyre is a complete island touching the ground. All the smaller
// brake, axle and hub fittings stay with their respective wheel truck.
for (const group of islands(gear)) {
  const box = bounds(group);
  const { x, y, z } = box.getCenter(new Vector3());
  const side = sideOf(x);
  const tyre = box.min.y < 0.02;
  if (z > 14) {
    add(tyre ? 'tyre-nose-' + side : y < 0.8 ? 'axle-nose' : 'gear-nose', group);
    continue;
  }
  const wing = z > 1.6;
  const leg = (wing ? 'wing-' : 'body-') + side;
  if (tyre) {
    const axle = z > (wing ? 3 : 0.14) ? 'front' : 'rear';
    const wheel = Math.abs(x) > (wing ? 4.43 : 1.52) ? 'outer' : 'inner';
    add('tyre-' + leg + '-' + axle + '-' + wheel, group);
  } else {
    add((y < 0.95 ? 'bogie-' : 'strut-') + leg, group);
  }
}
add('mount-front', frontMount);
add('mount-l', portMount);
add('mount-r', starboardMount);

// The orbiter has one welded island. Follow its indexed panels for the
// recessed window surrounds, payload doors, pods and nested nozzle bells.
add('orbiter-frame-l', orb(93, 94, 95, 97, 98, 99, 123, 124, 125, 127, 128, 129));
add('orbiter-frame-r', orb(104, 105, 106, 108, 109, 110, 143, 144, 145, 147, 148, 149));
for (const [side, front, corner, rear] of [['l', 162, 163, 161], ['r', 175, 176, 174]]) {
  add('orbiter-window-' + side + '-1', orbiter[front]);
  add('orbiter-window-' + side + '-2', orbiter[corner]);
  add('orbiter-window-' + side + '-3', orbiter[rear]);
}
add('orbiter-door-l', orb(22, 23, 30, 31, 44, 53, 56, 58, 60));
add('orbiter-door-r', orb(24, 25, 33, 34, 45, 55, 57, 59, 61));
add('orbiter-pod-l', orb(4, 64, 66, 112, 114));
add('orbiter-pod-r', orb(5, 65, 68, 132, 134));
add('orbiter-oms-l', orb(37, 62, 113, 115, 116, 117, 118, 119, 120, 121, 152, 153, 154, 155, 156, 157, 158, 159));
add('orbiter-oms-r', orb(39, 63, 133, 135, 136, 137, 138, 139, 140, 141, 165, 166, 167, 168, 169, 170, 171, 172));
add('orbiter-engine-l', orb(6, 8, 17, 36));
add('orbiter-engine-r', orb(7, 9, 19, 38));
add('orbiter-engine-top', orb(14, 15, 16, 18, 26, 28, 47, 50));
add('orbiter-fin', orb(20, 21, 32, 35, 74, 75, 76, 77, 81, 83, 84, 86, 90, 91, 92, 101, 102, 103, 160, 173, 179, 181));
add('orbiter-rudder', orb(80, 82, 85, 87, 88, 89, 96, 107, 122, 126, 130, 142, 146, 150));
add('orbiter-flap', orb(46, 49, 78, 79));
add('orbiter-shell-l', orb(10, 42, 52));
add('orbiter-shell-r', orb(11, 43, 54));
add('orbiter-shield-l', orb(27, 40, 48, 67, 100, 131, 164));
add('orbiter-shield-r', orb(29, 41, 51, 69, 111, 151, 177));

function shuttleSide(side, upper, lower) {
  const span = (p) => Math.abs(p.x + 0.026);
  const root = (p) => span(p) - 1.98;
  const [body, top] = cut(upper, root);
  const [shield, bottom] = cut(lower, root);
  // The cabin and nose meet at existing rings of vertices. Leave the flat
  // underside intact all the way to the nose for painting the heat shield.
  for (const triangle of body) {
    if (triangle.every(({ p }) => p.z < -8.78)) add('orbiter-flap', [triangle]);
    else if (triangle.every(({ p }) => p.z > 5.85)) add('orbiter-nose-' + side, [triangle]);
    else if (triangle.every(({ p }) => p.z > 3.45)) add('orbiter-cabin-' + side, [triangle]);
    else add('orbiter-shell-' + side, [triangle]);
  }
  const [flap, tiles] = cut(shield, (p) => p.z + 8.784);
  add('orbiter-flap', flap);
  add('orbiter-shield-' + side, tiles);

  const hinge = (p) => p.z + 7.379;
  const [upperEdge, fixed] = cut(top, hinge);
  const [lowerEdge, underside] = cut(bottom, hinge);
  const [inner, outer] = cut([...upperEdge, ...lowerEdge], (p) => span(p) - 3.93);
  add('orbiter-wing-' + side, fixed);
  add('orbiter-lower-' + side, underside);
  add('elevon-in-' + side, inner);
  add('elevon-out-' + side, outer);
}
shuttleSide('l', orb(0, 12, 70, 72, 178, 182), orbiter[2]);
shuttleSide('r', orb(1, 13, 71, 73, 180, 183), orbiter[3]);

assert.equal(remaining.size, 0, 'Unassigned faces');
const ready = new Set();
for (const [id, triangles] of pieces) {
  assert(triangles.length, 'Empty part ' + id);
  for (const need of parts[id].needs) assert(ready.has(need), id + ' must follow ' + need);
  ready.add(id);
}
await writeKit({
  output, generator: 'Shuttle Carrier model kit', extras: doc.asset.extras,
  parts: pieces, origin: new Vector3(0, 7.4, 0), scale: 7.5,
});
