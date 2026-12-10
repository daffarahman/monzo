import { Box3, Matrix3, Matrix4, Plane, Quaternion, Vector3 } from 'three';
import { cap, islands, readGlb, split, writeKit } from '../prepare-utils.mjs';

const { doc, accessor } = await readGlb(new URL('./messershmit_bf-109.glb', import.meta.url));
const parts = new Map();
const world = [];
const centerline = new Plane(new Vector3(0, 1, 0));

function add(id, triangles) {
  if (!parts.has(id)) parts.set(id, []);
  parts.get(id).push(...triangles);
}

function pose(index, parent) {
  const node = doc.nodes[index];
  const local = node.matrix ? new Matrix4().fromArray(node.matrix) : new Matrix4().compose(
    new Vector3(...(node.translation ?? [])), new Quaternion(...(node.rotation ?? [])),
    new Vector3(...(node.scale ?? [1, 1, 1])),
  );
  world[index] = parent.clone().multiply(local);
  for (const child of node.children ?? []) pose(child, world[index]);
}

// The source faces +X. Put the grounded aircraft nose-forward in the workbench (+Z).
for (const root of doc.scenes[doc.scene].nodes) pose(root, new Matrix4().makeRotationY(-Math.PI / 2));

// These bounds describe the original mesh islands in bind space (+X nose, +Y port, +Z up).
function identifyPart(material, joint, box) {
  const { min, max } = box;
  if (material === 'Glass_Mat') return 'canopy-glass';
  if (joint.startsWith('Rotor_')) return 'spinner';
  if (joint.startsWith('Blades_')) {
    if (min.z > 120) return 'blade-top';
    return min.y > 0 ? 'blade-l' : 'blade-r';
  }
  if (joint.startsWith('Gear_L_')) return 'gear-l';
  if (joint.startsWith('Gear_R_')) return 'gear-r';
  if (min.x > 18 && max.x < 149 && min.z > 205 && max.z < 248) return 'canopy-frame';
  if (min.x > -356 && max.x < -315 && max.z < 200) return 'tail-gear';
  if (max.x < -285 && min.z > 234 && max.z < 249) return min.y + max.y > 0 ? 'stabilizer-l' : 'stabilizer-r';
  const span = Math.max(-min.y, max.y);
  if (min.x > 0 && max.x < 260 && max.z < 190 && (span > 37 || max.x < 26)
    && !(min.x > 240 && span < 45)) return wingPanel(box);
  if (min.x > 240 && min.z > 140 && max.z < 154 && span < 40) return min.y > 0 ? 'exhaust-l' : 'exhaust-r';
  if (min.x > 264 && max.x < 314 && min.y > 34 && min.z > 162) return 'intake';
  if (min.x > 196) return 'cowling';
  return 'fuselage';
}

function wingPanel({ min, max }) {
  // Only the continuous lower skin spans both sides of the aircraft.
  if (min.y < -490 && max.y > 490) return 'lower-wing';
  const side = max.y + min.y > 0 ? 'l' : 'r';
  const inner = Math.min(Math.abs(min.y), Math.abs(max.y));
  const outer = Math.max(Math.abs(min.y), Math.abs(max.y));
  if (inner > 280 && outer < 444 && max.x < 130) return 'aileron-' + side;
  if (inner > 118 && outer < 283 && max.x < 110) return 'flap-' + side;
  if (inner > 51 && outer < 119 && max.x < 147) return 'radiator-' + side;
  if (outer > 490 || (outer < 28 && max.x < 26)) return 'upper-wing-' + side;
  return 'lower-wing-' + side;
}

for (const node of doc.nodes.filter((node) => node.skin !== undefined)) {
  const skin = doc.skins[node.skin];
  const inverseBind = accessor(skin.inverseBindMatrices);
  const joints = skin.joints.map((id, i) => {
    const matrix = world[id].clone().multiply(new Matrix4().fromArray(inverseBind, 16 * i));
    if (doc.nodes[id].name.startsWith('Body_')) centerline.set(new Vector3(0, 1, 0), 0).applyMatrix4(matrix);
    return { name: doc.nodes[id].name, matrix, normal: new Matrix3().getNormalMatrix(matrix) };
  });
  for (const primitive of doc.meshes[node.mesh].primitives) {
    const material = doc.materials[primitive.material].name;
    if (material === 'Fake_Blades_Mat') continue; // Animated propeller blur cards.
    const positions = accessor(primitive.attributes.POSITION);
    const normals = accessor(primitive.attributes.NORMAL);
    const jointIds = accessor(primitive.attributes.JOINTS_0);
    const indices = accessor(primitive.indices);
    // Each source vertex is weighted to one joint. Bake its rest pose for the static kit.
    const vertices = Array.from({ length: positions.length / 3 }, (_, i) => {
      const joint = joints[jointIds[4 * i]];
      const source = new Vector3().fromArray(positions, 3 * i);
      return {
        source, joint: joint.name, p: source.clone().applyMatrix4(joint.matrix),
        n: new Vector3().fromArray(normals, 3 * i).applyNormalMatrix(joint.normal),
      };
    });
    const triangles = Array.from({ length: indices.length / 3 }, (_, i) =>
      [vertices[indices[3 * i]], vertices[indices[3 * i + 1]], vertices[indices[3 * i + 2]]]);
    for (const island of islands(triangles, (vertex) => vertex)) {
      const box = new Box3().setFromPoints(island.flat().map((v) => v.source));
      const part = identifyPart(material, island[0][0].joint, box);
      if (part === 'lower-wing') {
        for (const triangle of island) {
          const port = triangle.reduce((sum, v) => sum + v.source.y, 0) > 0;
          add(port ? 'lower-wing-l' : 'lower-wing-r', [triangle]);
        }
      } else {
        add(part, island);
      }
    }
  }
}

function takeIslands(id) {
  const surfaces = islands(parts.get(id));
  parts.delete(id);
  return surfaces.map((triangles) => ({
    triangles, box: new Box3().setFromPoints(triangles.flat().map((v) => v.source)),
  }));
}

// Weld UV seams first to recover each wheel, door and strut. The tyre has its own
// indexed surface inside the wheel, separate from the rim and hub details.
for (const side of ['l', 'r']) {
  for (const { triangles, box } of takeIslands('gear-' + side)) {
    if (box.min.z < 10) {
      for (const patch of islands(triangles, (v) => v)) {
        const isTyre = patch.some((triangle) => triangle.some((v) => v.source.z < 10));
        add((isTyre ? 'tyre-' : 'hub-') + side, patch);
      }
    } else {
      const isDoor = box.max.x - box.min.x > 40;
      add((isDoor ? 'gear-door-' : 'strut-') + side, triangles);
    }
  }
}
for (const { triangles, box } of takeIslands('tail-gear')) {
  add(box.min.z < 150 ? 'tailwheel' : 'tail-fork', triangles);
}

// Split the exterior along the aircraft's own symmetry plane in its parked pose.
// The cockpit insert and radio aerial can be fitted intact.
const shell = [];
for (const { triangles, box } of takeIslands('fuselage')) {
  if (box.min.x > 20 && box.max.x > 190 && box.min.z > 160) add('cockpit', triangles);
  else if (box.min.z > 235 && box.max.z > 290) add('aerial', triangles);
  else shell.push(...triangles);
}
const cut = (point) => centerline.distanceToPoint(point);
const [starboard, port] = split(shell, cut);
add('shell-r', [...starboard, ...cap(starboard, cut, centerline.normal)]);
add('shell-l', [...port, ...cap(port, cut, centerline.normal.clone().negate())]);

const bounds = new Box3();
for (const triangles of parts.values()) {
  for (const triangle of triangles) for (const { p } of triangle) bounds.expandByPoint(p);
}
const scale = (bounds.max.x - bounds.min.x) / 7.5;
const origin = bounds.getCenter(new Vector3());
origin.y = bounds.min.y + scale * 1.04;
await writeKit({
  output: new URL('./kit.glb', import.meta.url), generator: 'Messerschmitt Bf 109 model kit',
  extras: doc.asset.extras, parts, origin, scale,
});
