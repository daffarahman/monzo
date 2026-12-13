import assert from 'node:assert/strict';
import { PNG } from 'pngjs';
import { panels, prepareCar, select } from '../prepare-nissan.mjs';
import { parts } from './parts.js';

const source = new URL('./nissan_z_proto.glb', import.meta.url);
const { doc, image, meshes, groups, add, pair, corner, write } = await prepareCar(source, parts);
const [script, , glass, lenses, lamps, smoked, brakes, alloys, black, rubber, trim, grille, chrome, lights] = groups;
const body = panels(meshes[1]);
const skin = (...ids) => select(body, ...ids);
assert.deepEqual([groups.length, body.length, trim.length], [14, 197, 29]);

const floor = panels(black[0]);
add('underbody', floor[0], floor[1]);
for (const i of [2, 3, 6, 7, 8, 9, 10, 11, 12, 13, 16, 19]) add('arch-' + corner(floor[i]), floor[i]);
add('cabin', black[12]);
pair('seat', black[2], black[3]);
pair('exhaust', trim[9], trim[10]);
for (const tip of [chrome[2], chrome[3]]) {
  const [bore, sleeve, lip] = panels(tip);
  pair('exhaust', bore);
  pair('tip', sleeve, lip);
}

// Keep the folds of the sheet metal and the dark seams with their panels.
const seams = panels(black[1]);
pair('quarter', skin(0, 1, 12, 13, 54, 61, 121, 122, 132, 133, 137, 143));
add('fuel-trim', black[4]);
pair('skirt', trim[19], trim[20]);
pair('wing', skin(10, 11, 18, 19, 32, 34, 37, 40, 49, 56, 72, 73, 78, 79,
  87, 89, 92, 94, 96, 101, 113, 124, 135, 141),
  select(seams, 6, 7, 8, 9, 18, 22, 29, 36));
pair('door', skin(8, 9, 14, 16, 25, 27, 36, 39, 52, 59, 76, 77, 90, 91, 134, 140, 147, 160, 175, 176, 188, 189),
  select(seams, 0, 1, 2, 3, 4, 5, 14, 15, 16, 17, 20, 21, 24, 25, 26, 27, 28, 30, 31, 32, 33, 34, 35, 37, 38, 39));
pair('handle', skin(15, 17, 22, 23, 33, 35, 48, 50, 51, 55, 57, 58, 62, 63, 64, 65,
  70, 71, 74, 75, 80, 81, 84, 85, 93, 95, 97, 99, 100, 102, 104, 105, 106, 109, 112, 114, 115, 116,
  117, 118, 119, 123, 125, 126, 127, 128, 129, 130, 146, 148, 149, 150, 151, 159, 161, 162, 163, 164,
  178, 179, 191, 192), black[5], black[6]);
add('bonnet', skin(6, 7, 66, 67, 108, 111, 157, 158, 170, 171, 172, 183, 184, 185, 196),
  select(seams, 10, 11, 12, 13, 19, 23));

const top = panels(trim[0]);
add('roof', select(top, 0, 1, 10, 11, 14, 15, 44, 46), skin(136, 138, 142, 144));
add('pillars', select(top, 2, 3, 4, 5, 9, 13, 16, 17));
pair('surround', select(top, 6, 7, 18, 20, 22, 23, 24, 25, 26, 27, 28, 29, 30, 31, 32, 33,
  34, 35, 38, 39, 40, 41, 45, 47), trim[2], trim[3]);
pair('roof-rail', chrome[0], chrome[1]);
pair('badge-base', ...grille.slice(27));
pair('z-badge', select(chrome, 4, 5, 10, 11));
pair('quarter-glass', glass[4], glass[5]);
pair('door-glass', glass[1], glass[2]);
pair('mirror-mount', trim[23], trim[24]);
pair('mirror', trim[7], trim[8]);
pair('mirror-strip', chrome[12], chrome[13]);
pair('mirror-glass', chrome[14], chrome[15]);
add('scuttle', select(top, 8, 12, 19, 21, 36, 37, 42, 43), black[10], black[11]);
add('windscreen', glass[0]);
add('hatch', skin(20, 21, 28, 30, 174, 187));
add('rear-glass', glass[3]);
add('fairlady', script[0]);

add('front-bumper', skin(2, 3, 68, 69, 86, 88, 107, 110, 173, 180, 182, 186, 193, 195), black[8], black[9]);
add('lip', trim[13], skin(139, 145));
add('intake', black[7]);
add('bar', grille[0]);
pair('grille', ...grille.slice(1, 13), ...grille.slice(14, 26));
pair('duct', grille[13], grille[26]);
add('front-badge', chrome[7], chrome[9]);
add('front-lettering', select(lights, 2, 3, 5, 9, 14, 15, 17));
pair('headlamp', trim[4], trim[5]);
pair('projector', select(trim, 11, 12, 14, 15, 25, 26));
pair('running-light', select(trim, 21, 22, 27, 28), select(lights, 6, 7, 10, 11));
pair('lens', ...lenses);

add('rear-bumper', skin(4, 5, 24, 26, 29, 31, 38, 41, 42, 43, 44, 45, 46, 47, 53, 60, 82, 83, 98, 103, 120, 131,
  152, 153, 154, 155, 156, 165, 166, 167, 168, 169, 177, 181, 190, 194), floor[4], floor[5]);
add('valance', trim[1]);
add('diffuser', trim[16]);
pair('fin', trim[17], trim[18]);
add('tail-panel', trim[6]);
pair('tail-housing', select(floor, 14, 15, 17, 18), ...floor.slice(20));
pair('upper-lamp', select(lamps, 1, 3, 5, 7));
pair('lower-lamp', select(lamps, 0, 2, 4, 6));
pair('rear-lens', ...smoked);
add('rear-badge', chrome[6], chrome[8]);
add('rear-lettering', select(lights, 0, 1, 4, 8, 12, 13, 16));

for (const [i, group] of brakes.entries()) add((i < 4 ? 'disc-' : 'caliper-') + corner(group), group);
for (const [i, group] of rubber.entries()) add((i < 4 ? 'tyre-' : 'nuts-') + corner(group), group);
for (const [i, group] of alloys.entries()) {
  const end = corner(group);
  if (i < 4) add('hub-' + end, group);
  else if (i < 8) add('rim-' + end, group);
  else {
    const spokes = panels(group);
    add('cap-' + end, spokes[1], spokes[7]);
    add('spokes-' + end, ...spokes.filter((_, index) => index !== 1 && index !== 7));
  }
}

// The Fairlady lettering is a single transparent rectangle on the hatch.
// Trace each opaque run in its original UV plane so only the script is fitted.
function fairlady([[a, b], [, , d]]) {
  const { width, height, data } = PNG.sync.read(image(0));
  const cutoff = doc.materials[0].alphaCutoff * 255;
  const u = b.p.clone().sub(a.p).divideScalar(width);
  const v = d.p.clone().sub(a.p).divideScalar(height);
  const point = (x, y) => ({ p: a.p.clone().addScaledVector(u, x).addScaledVector(v, y), n: a.n });
  const faces = [];
  for (let y = 0; y < height; y++) {
    let start;
    for (let x = 0; x <= width; x++) {
      if (x < width && data[(y * width + x) * 4 + 3] >= cutoff) {
        start ??= x;
      } else if (start !== undefined) {
        const tl = point(start, y), tr = point(x, y), bl = point(start, y + 1), br = point(x, y + 1);
        faces.push([tl, tr, br], [tl, br, bl]);
        start = undefined;
      }
    }
  }
  return faces;
}

await write({ fairlady });
