import assert from 'node:assert/strict';
import { Box3 } from 'three';
import { panels, prepareCar, select } from '../prepare-nissan.mjs';
import { keyAt, split } from '../prepare-utils.mjs';
import { parts } from './parts.js';

const source = new URL('./nissan_skyline_r34_gt-r.glb', import.meta.url);
const { groups, add, pair, corner, write } = await prepareCar(source, parts);
const [paint, lenses, lamps, grilles, glass, indicators, nissan, trim, chrome, black,
  reflectors, rubber, alloys, badges, red] = groups;
const body = panels(paint[0]);
const skin = (...ids) => select(body, ...ids);
assert.deepEqual([groups.length, paint.length, body.length, black.length], [15, 11, 269, 22]);

// The floor, arch liners and recessed panel gaps share a black material.
const floor = panels(black[0]);
add('underbody', floor[0], floor[25], floor[26], floor[49], floor[50]);
for (const i of [3, 4, 5, 6, 9, 10, 15, 16, 19, 20, 23, 24, 27, 28, 29, 30, 33, 34,
  35, 36, 38, 40, 41, 42, 44, 46, 47, 48]) add('arch-' + corner(floor[i]), floor[i]);
const exhaust = panels(chrome[0]);
add('silencer', exhaust[0], exhaust[1], exhaust[2], exhaust[5]);
add('tailpipe', exhaust[3], exhaust[4]);

pair('quarter', skin(7, 8, 25, 26, 36, 37, 47, 48, 90, 92, 100, 103, 107, 109, 120, 121,
  127, 134, 144, 150, 184, 185, 186, 190, 196, 197, 198, 202, 210, 215, 219, 224, 246, 249, 250, 253, 257, 264),
  select(floor, 13, 14));
add('fuel-trim', black[10]);
pair('skirt', skin(5, 6, 70, 71, 95, 98, 106, 108, 143, 149, 153, 154, 169, 174,
  188, 189, 200, 201, 213, 222, 254, 258, 261, 265), select(floor, 1, 2, 43, 45));
pair('extension', skin(23, 24, 38, 39, 91, 93, 110, 111, 155, 156, 170, 175,
  187, 199, 211, 214, 220, 223), select(floor, 7, 8, 17, 18, 21, 22, 31, 32, 37, 39));

// Each front wing continues into the windscreen pillar and roof rail.
pair('wing', skin(2, 3, 27, 28, 34, 35, 63, 67, 80, 82, 84, 85, 87, 89, 94, 97,
  124, 128, 131, 135, 137, 140, 160, 165, 192, 204, 212, 221, 225, 226, 227, 228, 248, 252),
  black[18], black[19], floor[11], floor[12]);
pair('repeater', indicators[3], indicators[4]);
pair('door', skin(12, 13, 14, 15, 54, 55, 61, 62, 112, 114, 116, 118, 125, 126, 132, 133,
  161, 166, 231, 232, 233, 234, 240, 241, 242, 243));
pair('handle', paint[3], paint[4]);
add('roof', skin(19, 45, 46));
add('bonnet', skin(0, 49, 51, 60, 66, 69, 146, 151), black[15]);
add('boot', paint[2], body[50]);
pair('surround', trim[0], trim[1]);
pair('door-glass', glass[2], glass[3]);
pair('quarter-glass', glass[6], glass[7]);
for (const housing of [paint[7], paint[8]]) {
  const [shell, mount, edge] = panels(housing);
  pair('mirror-mount', mount);
  pair('mirror', shell, edge);
}
pair('mirror-glass', glass[4], glass[5]);
add('front-seal', trim[3]);
add('windscreen', glass[1]);
add('rear-seal', trim[6]);
add('rear-glass', glass[0]);

add('front-bumper', skin(1, 9, 10, 11, 29, 30, 42, 43, 44, 52, 53, 64, 72, 73, 75, 76,
  102, 105, 115, 119, 122, 123, 129, 130, 142, 148, 167, 168, 172, 173, 180, 181, 193, 194,
  206, 207, 208, 209, 217, 218, 229, 238, 247, 251), black[16], black[17]);
add('lip', trim[2], black[20], black[21]);
add('surround', skin(22, 31, 58, 59, 136, 139, 145, 179));
add('grille-duct', black[6]);
add('grille', grilles[0]);
add('intake', black[7]);
add('intake-mesh', grilles[1]);
pair('vent', black[8], black[9]);
pair('vent-mesh', grilles[2], grilles[3]);
pair('indicator', indicators[0], indicators[1]);
pair('bezel', skin(32, 33, 78, 79, 147, 152, 237, 245));
pair('headlamp', select(trim, 4, 5, 7, 8, 9, 10, 11, 12, 13, 14), select(chrome, 15, 16, 17, 18, 19, 20));
pair('projector', select(chrome, 5, 6, 7, 8, 11, 12));
pair('reflector', select(reflectors, 0, 1, 2, 3, 5, 6));
pair('lens', ...lenses);
add('front-badge', badges[0]);
add('front-gtr', select(chrome, 1, 3, 9, 13));
add('front-r', red[0]);

add('rear-bumper', skin(4, 16, 17, 18, 56, 57, 83, 88, 96, 99, 101, 104, 113, 117, 158, 159,
  163, 164, 177, 178, 183, 191, 203, 205, 216, 230, 236, 239, 256, 259, 260, 263, 266, 267, 268));
pair('valance', paint[9], paint[10]);
pair('reverse', indicators[5], indicators[6]);
add('tail-panel', black[1]);
pair('lamp-panel', skin(20, 21, 40, 41, 65, 68, 74, 77, 81, 86, 138, 141, 157, 162, 171, 176,
  182, 195, 235, 244, 255, 262));
for (const [i, lamp] of lamps.entries()) {
  const [ring, recess, centre] = panels(lamp);
  const inner = i % 2 === 0;
  pair(inner ? 'inner-ring' : 'outer-ring', ring);
  pair(inner ? 'inner-lamp' : 'outer-lamp', recess, centre);
}
add('stop-light', indicators[2]);
add('nissan', ...nissan);
add('rear-badge', badges[1]);
add('rear-gtr', select(chrome, 2, 4, 10, 14));
add('rear-r', red[1]);

// The uprights join the underside of the wing at y = 1.091.
for (const triangle of paint[1]) {
  if (triangle.some(({ p }) => p.y < 1.0905)) pair('support', [triangle]);
  else add('spoiler', [triangle]);
}
pair('endplate', paint[5], paint[6]);
add('blade', reflectors[4]);

for (const group of black.slice(2, 6)) add('backing-' + corner(group), group);
for (const group of black.slice(11, 15)) add('barrel-' + corner(group), group);
for (const [i, group] of rubber.entries()) add((i < 4 ? 'tyre-' : 'barrel-') + corner(group), group);
for (const group of alloys) {
  const end = corner(group);
  const pieces = panels(group);
  assert.equal(pieces.length, 8);
  add('rim-' + end, pieces[0]);
  add('spokes-' + end, pieces[1]);
  add('hub-' + end, select(pieces, 2, 4, 5, 6));
  add('cap-' + end, pieces[3], pieces[7]);
}

// Recreate the repeating hexagonal mask as open mesh. Clip the rails to
// the original faces, preserving the bend around each side of the nose.
function honeycomb(faces) {
  const { min, max } = new Box3().setFromPoints(faces.flat().map(({ p }) => p));
  const r = 0.01;
  const h = Math.sqrt(3) * r / 2;
  const halfWidth = 0.00115;
  const centre = (min.x + max.x) / 2;
  const first = centre - 3 * r * Math.ceil((centre - min.x) / (3 * r));
  const mesh = [];
  function strip(triangles, distance, width) {
    const [, inside] = split(triangles, (p) => distance(p) + width);
    return split(inside, (p) => distance(p) - width)[0];
  }
  for (let row = 0; row * h < max.y - min.y + h; row++) {
    const y = min.y + row * h;
    const band = strip(faces, (p) => p.y - y - h / 2, h / 2);
    const bar = strip(faces, (p) => p.y - y, halfWidth);
    const start = first - 1.5 * r * (row % 2);
    for (let x = start; x < max.x + r; x += 3 * r) {
      mesh.push(...strip(bar, (p) => p.x - x, r / 2));
      for (const sign of [-1, 1]) {
        mesh.push(...strip(band, (p) => (p.x - x) * sign - r / 2 * (1 + (p.y - y) / h), halfWidth));
      }
    }
  }
  // Discard slivers that would collapse when the writer welds vertices.
  return mesh.filter((face) => new Set(face.map(({ p }) => keyAt(p, 1e6))).size === 3);
}

await write({ grille: honeycomb, 'intake-mesh': honeycomb, 'vent-mesh-l': honeycomb, 'vent-mesh-r': honeycomb });
