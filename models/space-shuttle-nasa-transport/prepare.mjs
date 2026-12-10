import { cap, islands, readGlb, split, writeKit } from '../prepare-utils.mjs';
import { Box3, Matrix3, Matrix4, Vector3 } from 'three';

const input = new URL('./source.glb', import.meta.url);
const output = new URL('./kit.glb', import.meta.url);
const { doc, accessor } = await readGlb(input);
const origin = new Vector3(0, 7.4, 0);
const scale = 7.5;
const parts = new Map();

function collect(index, parent, meshes) {
  const node = doc.nodes[index];
  const matrix = parent.clone().multiply(node.matrix ? new Matrix4().fromArray(node.matrix) : new Matrix4());
  if (node.mesh !== undefined) {
    const primitive = doc.meshes[node.mesh].primitives[0];
    const positions = accessor(primitive.attributes.POSITION);
    const normals = accessor(primitive.attributes.NORMAL);
    const normalMatrix = new Matrix3().getNormalMatrix(matrix);
    const vertices = Array.from({ length: positions.length / 3 }, (_, i) => ({
      p: new Vector3().fromArray(positions, i * 3).applyMatrix4(matrix),
      n: new Vector3().fromArray(normals, i * 3).applyNormalMatrix(normalMatrix),
    }));
    const indices = accessor(primitive.indices);
    const mirrored = matrix.determinant() < 0;
    meshes[node.mesh] = Array.from({ length: indices.length / 3 }, (_, i) => {
      const a = i * 3;
      return [vertices[indices[a]], vertices[indices[a + (mirrored ? 2 : 1)]], vertices[indices[a + (mirrored ? 1 : 2)]]];
    });
  }
  for (const child of node.children ?? []) collect(child, matrix, meshes);
}

const centroid = (triangle) => triangle.reduce((sum, v) => sum.add(v.p), new Vector3()).divideScalar(3);

function add(id, triangles, cuts = []) {
  if (!parts.has(id)) parts.set(id, { triangles: [], cuts });
  parts.get(id).triangles.push(...triangles);
}

function sliceAirframe(triangles, prefix, centerX, rootWidth, finCut) {
  const leftCut = (p) => p.x - centerX + rootWidth;
  const rightCut = (p) => p.x - centerX - rootWidth;
  const centerCut = (p) => p.x - centerX;
  const rightward = new Vector3(1, 0, 0);
  const leftward = new Vector3(-1, 0, 0);
  const source = finCut ? split(triangles, finCut) : [triangles];
  if (finCut) add('orbiter-fin', source[1], [[finCut, new Vector3(0, -1, 0.10).normalize()]]);
  const [leftWing, centerAndRight] = split(source[0], leftCut);
  const [center, rightWing] = split(centerAndRight, rightCut);
  const [left, right] = split(center, centerCut);
  const lowerFin = finCut ? [[finCut, new Vector3(0, 1, -0.10).normalize()]] : [];
  // The aircraft points toward +Z, so port is +X when looking forward.
  add(prefix + '-wing-r', leftWing, [[leftCut, rightward]]);
  add(prefix + '-wing-l', rightWing, [[rightCut, leftward]]);
  add(prefix + '-shell-r', left, [[leftCut, leftward], [centerCut, rightward], ...lowerFin]);
  add(prefix + '-shell-l', right, [[rightCut, rightward], [centerCut, leftward], ...lowerFin]);
}

const meshes = [];
for (const root of doc.scenes[0].nodes) collect(root, new Matrix4(), meshes);

const [carrierSkin, ...fittings] = islands(meshes[0]);
sliceAirframe(carrierSkin, 'carrier', -0.0013, 3.22);
sliceAirframe(meshes[5], 'orbiter', -0.026, 1.98, (p) => p.y - 11.80 - 0.10 * (p.z + 8));

for (const group of fittings) {
  const box = new Box3().setFromPoints(group.flatMap((triangle) => triangle.map(({ p }) => p)));
  const { x, y, z } = box.getCenter(new Vector3());
  const side = x < 0 ? 'r' : 'l';
  if (y > 9 && z < -15) add('carrier-fin', group);
  else if (z < -18 && Math.abs(x) > 0.6) add('stabilizer-' + side, group);
  else if (Math.abs(Math.abs(x) - 9.63) < 0.5) add('engine-' + side + '-in', group);
  else if (Math.abs(Math.abs(x) - 17.12) < 0.5) add('engine-' + side + '-out', group);
  else if (Math.abs(x) > 3.22) add('carrier-wing-' + side, group);
  else add('carrier-shell-' + side, group);
}

for (const triangle of meshes[1]) {
  const { x, z } = centroid(triangle);
  add(z > 14 ? 'gear-nose' : x < 0 ? 'gear-r' : 'gear-l', [triangle]);
}
add('mounts', [...meshes[2], ...meshes[3], ...meshes[4]]);

const meshesByPart = new Map();
for (const [id, { triangles, cuts }] of parts) {
  meshesByPart.set(id, [...triangles, ...cuts.flatMap(([plane, normal]) => cap(triangles, plane, normal))]);
}
await writeKit({
  output, generator: 'Shuttle Carrier model kit', extras: doc.asset.extras,
  parts: meshesByPart, origin, scale,
});
