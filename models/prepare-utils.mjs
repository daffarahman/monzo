import { readFile, writeFile } from 'node:fs/promises';
import { Box3, Matrix3, Matrix4, ShapeUtils, Vector2, Vector3 } from 'three';

export async function readGlb(input) {
  const source = await readFile(input);
  const jsonEnd = 20 + source.readUInt32LE(12);
  const doc = JSON.parse(source.subarray(20, jsonEnd));
  const originalBin = source.subarray(jsonEnd + 8);

  function accessor(index) {
    const { bufferView, byteOffset = 0, componentType, count, type } = doc.accessors[index];
    const view = doc.bufferViews[bufferView];
    const shape = { SCALAR: 1, VEC3: 3, VEC4: 4, MAT4: 16 }[type];
    const ArrayType = { 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array }[componentType];
    return new ArrayType(originalBin.buffer, originalBin.byteOffset + (view.byteOffset ?? 0) + byteOffset, count * shape);
  }
  function image(index) {
    const { byteOffset = 0, byteLength } = doc.bufferViews[doc.images[index].bufferView];
    return originalBin.subarray(byteOffset, byteOffset + byteLength);
  }
  return { doc, accessor, image };
}

// Bake the node transforms of static, single-primitive meshes into their vertices.
export function sceneMeshes(doc, accessor) {
  const meshes = [];
  function collect(index, parent) {
    const node = doc.nodes[index];
    const matrix = parent.clone();
    if (node.matrix) matrix.multiply(new Matrix4().fromArray(node.matrix));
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
    for (const child of node.children ?? []) collect(child, matrix);
  }
  for (const root of doc.scenes[doc.scene ?? 0].nodes) collect(root, new Matrix4());
  return meshes;
}

export const keyAt = (position, resolution = 1500) => position.toArray().map((v) => Math.round(v * resolution)).join(',');

export function islands(triangles, vertexKey = ({ p }) => keyAt(p)) {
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
    for (const vertex of triangle) {
      const key = vertexKey(vertex);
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

const epsilon = 1e-6;

export function split(triangles, plane) {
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
export function cap(triangles, plane, normal) {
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

// Keep each mesh in its assembled pose, with a local pivot for independent manipulation.
export async function writeKit({ output, generator, extras, parts, origin, scale }) {
  const kit = {
    asset: { version: '2.0', generator, extras },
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

  for (const [name, triangles] of parts) {
    const verts = triangles.flat();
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
  await writeFile(output, Buffer.concat([header, json, binHeader, binary]));
}
