import assert from 'node:assert/strict';
import { Box3, Vector3 } from 'three';
import { islands, readGlb, split, writeKit } from '../prepare-utils.mjs';
import { parts } from './parts.js';

const { doc, accessor } = await readGlb(new URL('./curtiss_p40_airplane.glb', import.meta.url));
const meshes = new Map(Object.keys(parts).map((id) => [id, []]));
function add(id, ...groups) {
  for (const group of groups) meshes.get(id).push(...group);
}

// Both primitives share one local space. The two export rotations cancel and
// the common translation drops out when we centre the finished kit.
function readMesh(mesh) {
  const [primitive] = mesh.primitives;
  const positions = accessor(primitive.attributes.POSITION);
  const normals = accessor(primitive.attributes.NORMAL);
  const indices = accessor(primitive.indices);
  const vertices = Array.from({ length: positions.length / 3 }, (_, i) => ({
    p: new Vector3().fromArray(positions, 3 * i),
    n: new Vector3().fromArray(normals, 3 * i),
  }));
  return Array.from({ length: indices.length / 3 }, (_, i) =>
    [vertices[indices[i * 3]], vertices[indices[i * 3 + 1]], vertices[indices[i * 3 + 2]]]);
}

const [airframe, glazing] = doc.meshes.map(readMesh);
// Weld UV seams to find whole fittings, then use indexed connectivity within
// the main island to recover the artist's individual panels. Panel and fitting
// numbers below refer to these two size-sorted lists in this particular GLB.
const fittings = islands(airframe);
const panels = islands(fittings[0], (v) => v);
const panes = islands(glazing);
assert.deepEqual([fittings.length, panels.length, panes.length], [137, 99, 9]);
const panel = (...ids) => ids.flatMap((id) => panels[id]);
const fitting = (...ids) => ids.flatMap((id) => fittings[id]);

// The aircraft is parked nose-up. Measure stations along the spinner axis
// and heights perpendicular to it while retaining the original parked pose.
const pitch = Math.asin(0.23991436);
const station = ({ y, z }) => -y * Math.sin(pitch) - z * Math.cos(pitch);
const height = ({ y, z }) => y * Math.cos(pitch) - z * Math.sin(pitch);
const side = ({ x }) => x > 0 ? 'l' : 'r';
function halves(id, triangles) {
  const [right, left] = split(triangles, (p) => p.x);
  add(id + '-r', right);
  add(id + '-l', left);
}

// Follow the existing rings of vertices around the nose and behind the
// cockpit. Keeping complete faces preserves the curved wing-root cutouts.
const skin = Object.groupBy(panels[0], (triangle) => {
  if (triangle.every(({ p }) => station(p) < 146)) {
    if (triangle.every(({ p }) => height(p) > 29)) {
      return triangle.every(({ p }) => Math.abs(p.x) < 7) ? 'scoop' : 'upper';
    }
    return triangle.every(({ p }) => height(p) < 7.1) ? 'chin' : 'cheeks';
  }
  if (triangle.every(({ p }) => station(p) > 299)) return 'aft';
  return triangle.every(({ p }) => height(p) < 0) ? 'belly' : 'shell';
});
halves('shell', skin.shell);
halves('aft', skin.aft);
halves('cowl', skin.cheeks);
add('belly', skin.belly);
add('chin', skin.chin);
add('upper-cowl', skin.upper);
add('scoop', skin.scoop);
add('intake-duct', panel(23, 62));
add('intake-divider', fittings[45]);
add('cowl-flaps', panel(79, 80, 91, 92));
add('cowl-l', panel(20, 21, 24, 25, 63));
add('cowl-r', panel(26, 27, 29, 30, 64));
for (const stack of fittings.slice(13, 27)) add('exhaust-' + side(stack[0][0].p), stack);
add('nose-ring', panel(6, 19));
add('spinner-plate', panel(17, 18));
add('spinner', panel(3, 14, 15, 16, 56, 57, 58));
add('blade-l', fittings[10]);
add('blade-r', fittings[11]);
add('blade-bottom', fittings[12]);

// Keep the narrow sill strips with their respective fuselage halves.
for (const triangle of panel(7, 8, 12)) {
  const depths = triangle.map(({ p }) => station(p));
  if (triangle.every(({ p }) => height(p) < 38) && Math.min(...depths) > 211 && Math.max(...depths) < 281) {
    add('shell-' + side(triangle[0].p), [triangle]);
  } else if (Math.max(...depths) < 216) add('windscreen-frame', [triangle]);
  else if (Math.min(...depths) > 249) add('rear-frame', [triangle]);
  else add('canopy-frame', [triangle]);
}
const windowIds = [
  'windscreen', 'quarter-l', 'quarter-r', 'front-glass-l', 'rear-glass-l',
  'roof-rear', 'roof-front', 'front-glass-r', 'rear-glass-r',
];
panes.forEach((pane, i) => add(windowIds[i], pane));

// Take the rounded ends off both skins along the last full spanwise rib.
function wingSkin(id, surface) {
  const suffix = side(surface[0][0].p);
  for (const triangle of surface) {
    const tip = triangle.every(({ p }) => Math.abs(p.x) > 264);
    add((tip ? 'wingtip' : id) + '-' + suffix, [triangle]);
  }
}
wingSkin('upper-wing', panels[1]);
wingSkin('upper-wing', panels[2]);
wingSkin('lower-wing', panels[4]);
wingSkin('lower-wing', panels[5]);
add('upper-wing-l', panel(51, 78), fitting(29, 30, 31, 41));
add('upper-wing-r', panel(55, 90), fitting(32, 33, 34, 42));
add('lower-wing-l', panel(33, 52, 97));
add('lower-wing-r', panel(34, 54, 98));
add('wheel-well-l', panel(22, 60), fittings[66]);
add('wheel-well-r', panel(28, 61), fittings[75]);
add('aileron-l', fittings[48]);
add('aileron-r', fittings[49]);
add('flap-bay-l', panel(44, 45, 46, 65));
add('flap-bay-r', panel(39, 40, 47, 68));
add('flap-l', panel(36, 37, 38, 66));
add('flap-r', panel(41, 42, 43, 67));
// Each lowered flap has a matching row of flatter ribs in the recess above.
for (const rib of fittings.slice(85)) {
  const heights = rib.flat().map(({ p }) => height(p));
  const lowered = Math.max(...heights) - Math.min(...heights) > 5;
  add((lowered ? 'flap-' : 'flap-bay-') + side(rib[0][0].p), rib);
}

add('tail-cone', panel(9, 10, 35, 48, 49, 59, 73, 85));
add('fin', panel(31, 32, 69, 71, 74, 75, 86, 87));
add('rudder', fittings[5]);
add('stabilizer-l', panel(11, 50, 81, 82, 83, 84));
add('stabilizer-r', panel(13, 53, 93, 94, 95, 96));
add('elevator-l', fittings[43]);
add('elevator-r', fittings[44]);
add('tail-door-l', panel(70, 76, 77));
add('tail-door-r', panel(72, 88, 89));
add('tail-strut', fitting(4, 39, 40, 52, 62, 63, 64, 65, 84));
add('tail-fork', fitting(46, 47, 53));

// The tyre is the continuous tread surface. Welding the remaining rings
// independently recovers the two faces of each wheel without slicing a rim.
function wheel(triangles) {
  const [tyre, ...rings] = islands(triangles, (v) => v);
  const faces = islands(rings.flat());
  assert.equal(faces.length, 2);
  return { tyre, faces };
}
const tailwheel = wheel(fittings[1]);
add('tail-tyre', tailwheel.tyre);
add('tail-hub', ...tailwheel.faces);
for (const index of [2, 3]) {
  const { tyre, faces } = wheel(fittings[index]);
  const suffix = side(tyre[0][0].p);
  add('tyre-' + suffix, tyre);
  for (const face of faces) {
    const outer = Math.abs(face[0][0].p.x) > 58;
    add((outer ? 'rim-' : 'hub-') + suffix, face);
  }
}
add('strut-l', fittings[8]);
add('strut-r', fittings[9]);
add('leg-l', fittings[6]);
add('leg-r', fittings[7]);
add('links-l', fitting(35, 36, 50, 54, 55, 56, 57));
add('links-r', fitting(37, 38, 51, 58, 59, 60, 61));
add('hub-l', fittings[27]);
add('hub-r', fittings[28]);
add('rim-l', fittings.slice(67, 75).flat());
add('rim-r', fittings.slice(76, 84).flat());

// Every part must consist entirely of original faces, each used exactly once.
const unused = new Set([...airframe, ...glazing]);
const bounds = new Box3();
const ready = new Set();
for (const [id, triangles] of meshes) {
  assert(triangles.length > 0, 'Empty part ' + id);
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
  output: new URL('./kit.glb', import.meta.url), generator: 'Curtiss P40B model kit',
  extras: doc.asset.extras, parts: meshes, origin, scale,
});
