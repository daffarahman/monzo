import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { Box3, Matrix3, Matrix4, ShapeUtils, Vector2, Vector3 } from 'three';

const input = new URL('../sca_shuttle_carrier_aircraft_nasa_747_boeing.glb', import.meta.url);
const output = new URL('../public/kit/', import.meta.url);
const source = await readFile(input);
const jsonEnd = 20 + source.readUInt32LE(12);
const doc = JSON.parse(source.subarray(20, jsonEnd));
const originalBin = source.subarray(jsonEnd + 8);
const origin = new Vector3(0, 7.4, 0);
const scale = 7.5;
const epsilon = 1e-6;
const parts = new Map();

function accessor(index) {
  const { bufferView, byteOffset = 0, componentType, count, type } = doc.accessors[index];
  const view = doc.bufferViews[bufferView];
  const shape = type === 'VEC3' ? 3 : 1;
  const ArrayType = { 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array }[componentType];
  return new ArrayType(originalBin.buffer, originalBin.byteOffset + (view.byteOffset ?? 0) + byteOffset, count * shape);
}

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

const keyAt = (position, resolution = 1500) => position.toArray().map((v) => Math.round(v * resolution)).join(',');
const centroid = (triangle) => triangle.reduce((sum, v) => sum.add(v.p), new Vector3()).divideScalar(3);

// UV seams duplicate vertices in the 747 mesh. Weld only for finding connected islands.
function islands(triangles) {
  const owners = new Map();
  const parent = triangles.map((_, index) => index);
  function root(index) {
    while (index !== parent[index]) {
      parent[index] = parent[parent[index]];
      index = parent[index];
    }
    return index;
  }
  triangles.forEach((triangle, index) => {
    for (const { p } of triangle) {
      const key = keyAt(p);
      if (owners.has(key)) parent[root(index)] = root(owners.get(key));
      else owners.set(key, index);
    }
  });
  const groups = new Map();
  triangles.forEach((triangle, index) => {
    const id = root(index);
    if (!groups.has(id)) groups.set(id, []);
    groups.get(id).push(triangle);
  });
  return [...groups.values()].sort((a, b) => b.length - a.length);
}

function split(triangles, plane) {
  const sides = [[], []];
  for (const triangle of triangles) {
    const distances = triangle.map(({ p }) => plane(p));
    const positive = distances.some((d) => d > epsilon);
    const negative = distances.some((d) => d < -epsilon);
    if (!positive || !negative) {
      sides[positive ? 1 : 0].push(triangle);
      continue;
    }
    const polygons = [[], []];
    for (let i = 0; i < 3; i++) {
      const d = distances[i];
      const v = triangle[i];
      if (d <= epsilon) polygons[0].push(v);
      if (d >= -epsilon) polygons[1].push(v);
      const next = (i + 1) % 3;
      const dNext = distances[next];
      if ((d > epsilon && dNext < -epsilon) || (d < -epsilon && dNext > epsilon)) {
        const t = d / (d - dNext);
        const edge = { p: v.p.clone().lerp(triangle[next].p, t), n: v.n.clone().lerp(triangle[next].n, t).normalize() };
        for (const polygon of polygons) polygon.push(edge);
      }
    }
    polygons.forEach((polygon, side) => {
      for (let i = 1; i < polygon.length - 1; i++) sides[side].push([polygon[0], polygon[i], polygon[i + 1]]);
    });
  }
  return sides;
}

// Close planar cuts with flat faces where the source gives us a closed boundary.
function cap(triangles, plane, normal) {
  const edges = new Map();
  const points = new Map();
  for (const triangle of triangles) {
    for (let i = 0; i < 3; i++) {
      const a = triangle[i].p;
      const b = triangle[(i + 1) % 3].p;
      if (Math.abs(plane(a)) > epsilon || Math.abs(plane(b)) > epsilon) continue;
      const from = keyAt(a, 10000);
      const to = keyAt(b, 10000);
      if (from === to) continue;
      const key = [from, to].sort().join('|');
      if (edges.has(key)) edges.delete(key);
      else edges.set(key, [from, to]);
      points.set(from, a);
      points.set(to, b);
    }
  }
  const neighbors = new Map();
  for (const [a, b] of edges.values()) {
    if (!neighbors.has(a)) neighbors.set(a, new Set());
    if (!neighbors.has(b)) neighbors.set(b, new Set());
    neighbors.get(a).add(b);
    neighbors.get(b).add(a);
  }
  const u = (Math.abs(normal.y) > 0.8 ? new Vector3(1, 0, 0) : new Vector3(0, 1, 0)).cross(normal).normalize();
  const v = normal.clone().cross(u);
  const visited = new Set();
  const faces = [];
  for (const start of neighbors.keys()) {
    if (visited.has(start)) continue;
    const loop = [];
    let node = start;
    let previous;
    while (node && !visited.has(node)) {
      visited.add(node);
      loop.push(points.get(node));
      const options = neighbors.get(node);
      const next = options.size === 2 ? [...options].find((id) => id !== previous) : undefined;
      previous = node;
      node = next;
    }
    if (node !== start || loop.length < 3) continue;
    const contour = loop.map((p) => new Vector2(p.dot(u), p.dot(v)));
    for (const face of ShapeUtils.triangulateShape(contour, [])) {
      const triangle = face.map((id) => ({ p: loop[id], n: normal }));
      const [a, b, c] = triangle.map(({ p }) => p);
      if (b.clone().sub(a).cross(c.clone().sub(a)).dot(normal) < 0) triangle.reverse();
      faces.push(triangle);
    }
  }
  return faces;
}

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

// Each glTF node stays in the original assembled pose. Mesh vertices use the part's
// bounding-box center as a pivot so sprues and the loose-part preview can move it.
const kit = {
  asset: { version: '2.0', generator: 'Shuttle Carrier model kit', extras: doc.asset.extras },
  scene: 0,
  scenes: [{ nodes: [] }],
  nodes: [],
  meshes: [],
  accessors: [],
  bufferViews: [],
  buffers: [{ byteLength: 0 }],
};
const buffers = [];

function writeAccessor(values, type, componentType, target, bounds) {
  const buffer = Buffer.from(values.buffer);
  const padding = (4 - buffer.length % 4) % 4;
  const view = kit.bufferViews.push({
    buffer: 0,
    byteOffset: kit.buffers[0].byteLength,
    byteLength: buffer.length,
    target,
  }) - 1;
  kit.buffers[0].byteLength += buffer.length + padding;
  buffers.push(buffer, Buffer.alloc(padding));
  return kit.accessors.push({
    bufferView: view, componentType, count: values.length / (type === 'VEC3' ? 3 : 1), type,
    ...(bounds && { min: bounds.min.toArray(), max: bounds.max.toArray() }),
  }) - 1;
}

for (const [name, { triangles, cuts }] of parts) {
  const verts = [...triangles, ...cuts.flatMap(([plane, normal]) => cap(triangles, plane, normal))].flat();
  const box = new Box3().setFromPoints(verts.map(({ p }) => p));
  const pivot = box.getCenter(new Vector3());
  const unique = new Map();
  const points = [];
  const normals = [];
  const indices = verts.map(({ p, n }) => {
    const key = keyAt(p, 1e6) + '|' + keyAt(n, 1e5);
    if (!unique.has(key)) {
      unique.set(key, points.length);
      points.push(p.clone().sub(pivot).divideScalar(scale));
      normals.push(...n.toArray());
    }
    return unique.get(key);
  });
  const position = writeAccessor(new Float32Array(points.flatMap((p) => p.toArray())), 'VEC3', 5126, 34962, new Box3().setFromPoints(points));
  const normal = writeAccessor(new Float32Array(normals), 'VEC3', 5126, 34962);
  const indexData = points.length > 65535 ? new Uint32Array(indices) : new Uint16Array(indices);
  const indexAccessor = writeAccessor(indexData, 'SCALAR', indexData.BYTES_PER_ELEMENT === 4 ? 5125 : 5123, 34963);
  const mesh = kit.meshes.push({ name, primitives: [{ attributes: { POSITION: position, NORMAL: normal }, indices: indexAccessor }] }) - 1;
  const index = kit.nodes.push({ name, mesh, translation: pivot.sub(origin).divideScalar(scale).toArray() }) - 1;
  kit.scenes[0].nodes.push(index);
  console.log(name.padEnd(17), triangles.length, 'triangles');
}

const data = Buffer.from(JSON.stringify(kit));
const json = Buffer.concat([data, Buffer.alloc((4 - data.length % 4) % 4, 0x20)]);
const binary = Buffer.concat(buffers);
const header = Buffer.alloc(20);
header.write('glTF', 0);
header.writeUInt32LE(2, 4);
header.writeUInt32LE(28 + json.length + binary.length, 8);
header.writeUInt32LE(json.length, 12);
header.write('JSON', 16);
const binHeader = Buffer.alloc(8);
binHeader.writeUInt32LE(binary.length, 0);
binHeader.write('BIN\0', 4);
await mkdir(output, { recursive: true });
await writeFile(new URL('shuttle-carrier-kit.glb', output), Buffer.concat([header, json, binHeader, binary]));
