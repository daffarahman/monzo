import assert from 'node:assert/strict';
import { Box3, Vector3 } from 'three';
import { islands, readGlb, sceneMeshes, writeKit } from '../prepare-utils.mjs';
import { parts } from './parts.js';

const { doc, accessor } = await readGlb(new URL('./su27.glb', import.meta.url));
// Drop the two viewer transforms. The original artwork is Y-up with its nose along +Z.
delete doc.nodes[0].matrix;
delete doc.nodes[1].matrix;
const meshes = sceneMeshes(doc, accessor);
assert.equal(meshes.length, 1206);
const kit = new Map(Object.keys(parts).map((id) => [id, []]));

// Mesh numbers refer to the source GLB, with inclusive ranges for consecutive details.
function range(first, last) {
  return Array.from({ length: last - first + 1 }, (_, i) => first + i);
}

function add(id, ...groups) {
  for (const index of groups.flat()) kit.get(id).push(...meshes[index]);
}

add('belly', 619, range(663, 667), range(669, 677), range(1103, 1109), range(1188, 1190));
add('forward-belly', 618, 633, 662);
add('nose-well', range(640, 661));
add('upper-body', 614, range(620, 625), 627, 628, 639, 668, range(678, 713), 456, 1186, 1187);
add('nose-panel', 615, 617, 626, range(629, 632), 634, 635, 638);
add('nose', 616, 636, 637, 1185);
add('dorsal-panel', range(602, 613));
add('tail-cone', range(1198, 1201));

// Keep the tiny switches with the panel or side consoles they sit on.
add('cockpit', 30, 31, range(45, 49), range(54, 56), range(181, 285), range(288, 307),
  range(314, 319), range(325, 331), 333, 334, range(349, 351), range(357, 364), range(374, 417),
  range(420, 423), range(430, 437), range(439, 441), range(443, 449), 462, range(485, 553),
  range(563, 565), 573, 574);
add('seat', 28, 29, range(38, 42), range(450, 455), 457, 458, range(463, 484), range(566, 572));
add('console', range(34, 37), 43, 44, range(50, 53), range(57, 179), 286, 287, range(308, 313),
  range(320, 324), 332, range(335, 348), range(352, 356), range(365, 373), 418, 419,
  range(424, 429), 438, 442, range(554, 562));

// Each pane has separate front and back faces in the source.
add('windscreen-frame', 33, 180, range(459, 461));
add('windscreen', 27, 32);
add('canopy-frame', range(714, 719), 722, range(725, 730));
add('canopy-front', 720, 723);
add('canopy-rear', 721, 724);
add('ladder', 838);

add('nacelle-l', 575, range(577, 580), range(586, 601), range(1114, 1117));
add('cowling-l', 576);
add('exhaust-l', range(581, 585));
add('nacelle-r', range(6, 26), range(1110, 1113));
add('cowling-r', 0);
add('exhaust-r', range(1, 5));

add('lower-wing-l', 1014, 1015, range(1202, 1205));
add('upper-wing-l', 1016);
add('leading-edge-l', 1017, 1018, 1020, 1021, 1024, 1030, 1031, 1033, 1034);
add('flap-l', 1019, 1022, 1023, 1035);
add('wingtip-l', range(1009, 1013));
add('lower-wing-r', 983, 984, range(992, 995), 1000, 1006);
add('upper-wing-r', 1007);
add('leading-edge-r', range(985, 989), range(1002, 1005));
add('flap-r', 998, 999, 1001, 1008);
add('wingtip-r', 990, 991, 996, 997);

// Each of the ten decorative models gets its own tray entry and paint surface.
add('missile-front', 1054);
add('missile-rear', 1055);
add('missile-nacelle-l', range(1151, 1184));
add('missile-nacelle-r', range(1118, 1150));
add('missile-inner-l', range(1046, 1053));
add('missile-inner-r', range(1038, 1045));
add('missile-outer-l', 1191);
add('missile-outer-r', 1037);
add('missile-tip-l', 1036);
add('missile-tip-r', 1192);

add('stabilizer-l', 1195, 1196);
add('stabilizer-r', 1193, 1194);
for (const fin of islands(meshes[1197])) {
  kit.get(fin[0][0].p.x > 0 ? 'lower-fin-l' : 'lower-fin-r').push(...fin);
}
add('fin-l', 911, 913, 914, 917, 918, range(920, 940), 942, 943);
add('rudder-l', 912, 941);
add('fin-cap-l', 910);
add('fin-r', range(946, 971), 973, 975);
add('rudder-r', 945, 972);
add('fin-cap-r', 944);

add('leg-l', range(1056, 1092), 1095, 1096, range(1100, 1102));
add('hub-l', 1094);
add('tyre-l', 1099);
add('rim-l', 1093, 1097, 1098);
add('front-door-l', range(731, 734));
add('rear-door-l', range(735, 738));
add('leg-r', range(855, 885), range(887, 891), 894, 895, range(898, 901));
add('hub-r', 892);
add('tyre-r', 886);
add('rim-r', 893, 896, 897);
add('front-door-r', range(902, 905));
add('rear-door-r', range(906, 909));
add('nose-leg', range(739, 795), 835, 836);
add('nose-fork', range(796, 820));
add('nose-hub', range(826, 834));
add('nose-tyre', 821);
add('nose-guard', range(822, 825), 837);
add('nose-door', range(839, 854));

// Leave the wings and fins clear for decals. Exclude the raised stars and their borders.
const starMeshes = new Set([915, 916, 919, 974, 976, ...range(977, 982), ...range(1025, 1029), 1032]);
const unused = new Set(meshes.filter((_, index) => !starMeshes.has(index)).flat());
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
const scale = (bounds.max.z - bounds.min.z) / 7.5;
const origin = bounds.getCenter(new Vector3());
origin.y = bounds.min.y + 1.04 * scale;
await writeKit({
  output: new URL('./kit.glb', import.meta.url), generator: 'Sukhoi Su-27 SM Flanker model kit',
  extras: doc.asset.extras, parts: kit, origin, scale,
});
