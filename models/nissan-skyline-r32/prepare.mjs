import assert from 'node:assert/strict';
import { Box3, Vector3 } from 'three';
import { islands, readGlb, sceneMeshes, writeKit } from '../prepare-utils.mjs';
import { parts } from './parts.js';

const { doc, accessor } = await readGlb(new URL('./nissan_skyline_r32_gt-r.glb', import.meta.url));
const meshes = sceneMeshes(doc, accessor);
const kit = new Map(Object.keys(parts).map((id) => [id, []]));

// The OBJ export merged objects by material. First weld coincident positions
// to recover fittings, then use the original index seams to separate panels.
const [
  reversing, indicatorBacks, rings, redBadge, chrome, glass, badgeInserts, badgeLetters,
  mirrors, seals, exhaust, indicators, centres, discs, calipers, interior, paint,
  lettering, black, plates, trim, alloys, tyres, plateBolts,
] = meshes.map((mesh) => islands(mesh));
const panels = (group) => islands(group, (vertex) => vertex);
const select = (groups, ...ids) => ids.flatMap((i) => groups[i]);
const body = panels(paint[0]);
const skin = (...ids) => select(body, ...ids);
assert.deepEqual([meshes.length, paint.length, body.length, trim.length], [24, 15, 299, 24]);

function add(id, ...groups) {
  for (const group of groups) kit.get(id).push(...group);
}

// The nose points down +Z, so the car's left side is +X. Keep whole faces
// on their original side, including the asymmetrical locks and badges.
function pair(id, ...groups) {
  for (const group of groups) {
    for (const triangle of group) {
      const left = triangle[0].p.x > 0;
      assert(triangle.every(({ p }) => (p.x > 0) === left), 'Crossing face in ' + id);
      kit.get(id + (left ? '-l' : '-r')).push(triangle);
    }
  }
}

function corner(group) {
  const { x, z } = group[0][0].p;
  return (z > 0 ? 'f' : 'r') + (x > 0 ? 'l' : 'r');
}

// Underbody, exhaust recess and the four arch liners. Four small painted
// patches complete the inner faces of the front wheel wells.
const floor = panels(black[0]);
for (const [i, group] of floor.entries()) {
  add([0, 9, 12].includes(i) ? 'underbody' : 'arch-' + corner(group), group);
}
for (const group of paint.slice(11)) add('arch-' + corner(group), group);
add('silencer', exhaust[0]);
add('tailpipe', exhaust[1]);

const cabin = panels(interior[0]);
add('floor', cabin[4], cabin[3]);
add('shelf', cabin[2]);
pair('speaker', interior[4], interior[5]);
add('bench', interior[7]);
add('dashboard', cabin[0]);
add('instruments', interior[6]);
add('column', interior[8]);
add('wheel', interior[1]);
pair('seat', interior[2], interior[3]);
pair('trim', select(cabin, 5, 6, 9, 11, 13, 15));
pair('card', select(cabin, 14, 16, 17, 18));
add('headlining', select(cabin, 1, 7, 8, 10, 12));

// Numbers in skin() identify size-sorted panels in this file's main paint
// island. Keep the thin folded edges and recesses with their outer panels.
pair('quarter', skin(2, 3, 45, 46, 57, 58, 73, 75, 76, 87, 82, 89, 94, 95, 96, 100,
  124, 127, 149, 167, 170, 178, 171, 179, 175, 183, 199, 220, 208, 229, 209, 230,
  233, 235, 249, 272, 250, 273, 283, 291));
add('fuel-flap', skin(15, 115));
pair('wing', skin(5, 6, 23, 24, 29, 30, 64, 67, 86, 93, 131, 151, 172, 180,
  212, 231, 213, 232, 238, 261, 252, 275, 284, 292));
pair('sill', skin(60, 65, 72, 74, 173, 181, 174, 182, 188, 190, 243, 266, 257, 280,
  259, 282, 285, 293, 286, 294, 287, 295, 288, 296, 289, 297));
pair('skirt', trim[5], trim[6]);
pair('door', skin(21, 22, 40, 44, 83, 90, 106, 111, 136, 156, 193, 214, 194, 215,
  200, 221, 237, 260, 244, 267, 245, 268, 246, 269, 247, 270));
pair('handle', skin(31, 32, 52, 56, 81, 88, 98, 102, 104, 105, 108, 112, 109, 113,
  134, 154, 135, 155, 197, 218, 198, 219, 242, 265), chrome[4], chrome[5], lettering[8]);
pair('badge', lettering[6], lettering[7], ...badgeInserts, ...badgeLetters);
pair('rail', skin(18, 19, 68, 70, 69, 71, 110, 114, 248, 271));
add('roof', skin(9, 41, 63));
add('bonnet', skin(1, 77, 148, 166, 176, 184, 192, 196, 217, 251, 274));
add('boot', skin(12, 20, 117, 120, 129, 150, 137, 189, 191, 202, 223, 203, 224, 290, 298), lettering[9]);

// The intake surround and lower lip share one plastic mesh. The three
// recessed openings on each side of the bumper are in the black mesh.
const chin = panels(trim[0]);
add('front-bumper', skin(0, 7, 8, 25, 26, 27, 34, 42, 35, 43, 47, 48, 49, 53,
  50, 54, 51, 55, 62, 66, 97, 101, 107, 116, 119, 118, 121, 132, 152, 133, 153,
  168, 169, 195, 216, 240, 263, 258, 281));
add('intake', select(chin, 3, 4, 5, 11, 14, 15, 16), black[6]);
pair('vent', ...black.slice(7, 13));
add('lip', select(chin, 0, 1, 2, 6, 7, 8, 9, 10, 12, 13, 17, 18, 19, 20, 21, 22, 23, 24));
add('grille-backing', ...black.slice(13));
add('grille', skin(36, 37, 38, 39, 78, 79, 80, 123, 126, 234, 236, 239, 262, 241, 264));
add('front-plate', plates[1], plateBolts[2], plateBolts[3]);
for (const lamp of [trim[1], trim[2]]) {
  const [headlamp, indicator] = panels(lamp);
  pair('headlamp', headlamp);
  pair('front-indicator', indicator);
}
pair('reflector', select(chrome, 0, 1, 14, 15, 16, 19, 20, 21));
pair('headlight-glass', glass[2], glass[3]);
pair('front-indicator', select(chrome, 2, 3, 17, 18, 22, 23, 24, 25));
pair('front-lens', indicators[0], indicators[1]);

add('rear-bumper', skin(4, 16, 17, 33, 177, 185, 210, 211, 253, 254, 255, 256, 276, 277, 278, 279));
add('valance', skin(13, 59, 61, 122, 130, 186, 187));
add('rear-plate', plates[0], plateBolts[0], plateBolts[1]);
add('tail-panel', skin(14, 84, 91, 147, 201, 222));
pair('lamp-panel', skin(10, 11, 85, 92, 99, 103, 125, 128, 138, 139, 140, 141, 142,
  143, 144, 145, 146, 157, 158, 159, 160, 161, 162, 163, 164, 165,
  204, 205, 206, 207, 225, 226, 227, 228), ...indicatorBacks);
pair('inner-lamp', select(chrome, 7, 9, 10, 12));
pair('outer-lamp', select(chrome, 6, 8, 11, 13));
pair('inner-lens', rings[1], rings[3], centres[0], centres[2]);
pair('outer-lens', rings[0], rings[2], centres[1], centres[3]);
pair('rear-indicator', indicators[2], indicators[3]);
pair('reverse', ...reversing);
add('skyline', ...paint.slice(4, 11));
add('nissan', select(lettering, 1, 2, 3, 4, 5, 11, 12));
add('gtr', lettering[0], lettering[10], ...redBadge);
const spoiler = panels(paint[1]);
pair('support', select(spoiler, 6, 7, 10, 11, 14, 15, 16, 17, 18, 19));
add('spoiler', select(spoiler, 0, 1, 2, 3, 4, 5, 8, 9, 12, 13, 20, 21));

pair('surround', trim[3], trim[4], seals[2], seals[3]);
pair('quarter-glass', glass[6], glass[7]);
pair('door-glass', glass[4], glass[5]);
pair('mirror-mount', trim[16], trim[17]);
pair('mirror', paint[2], paint[3]);
pair('mirror-glass', ...mirrors);
add('scuttle', black[1]);
add('front-seal', seals[1]);
add('windscreen', glass[1]);
add('wiper-l', select(trim, 8, 10, 11, 18, 19));
add('wiper-r', select(trim, 9, 12, 13, 20, 21));
add('rear-seal', seals[0], skin(28));
add('rear-glass', glass[0]);
add('rear-wiper', select(trim, 7, 14, 15, 22, 23));

// Match by position since the exporter orders the wheels rear-left first.
for (const group of discs) add('disc-' + corner(group), group);
for (const group of calipers) add('caliper-' + corner(group), group);
for (const group of [...tyres, ...black.slice(2, 6)]) add('tyre-' + corner(group), group);
for (const alloy of alloys) {
  const id = corner(alloy);
  const pieces = panels(alloy);
  assert.equal(pieces.length, 21);
  add('spokes-' + id, pieces[0]);
  add('rim-' + id, ...pieces.slice(1, 4));
  add('nuts-' + id, ...pieces.slice(5, 20));
  add('cap-' + id, pieces[4], pieces[20]);
}

// No new geometry, duplicated faces or discarded details. Also ensure that
// the rail order can be built and restored from a saved session.
const unused = new Set(meshes.flat());
const ready = new Set();
const bounds = new Box3();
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
const scale = (bounds.max.z - bounds.min.z) / 7.5;
const origin = bounds.getCenter(new Vector3());
origin.y = bounds.min.y + 1.04 * scale;
await writeKit({
  output: new URL('./kit.glb', import.meta.url), generator: 'Nissan Skyline R32 GT-R model kit',
  extras: doc.asset.extras, parts: kit, origin, scale,
});
