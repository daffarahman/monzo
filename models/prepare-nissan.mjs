import assert from 'node:assert/strict';
import { Box3, Vector3 } from 'three';
import { islands, readGlb, sceneMeshes, writeKit } from './prepare-utils.mjs';

// Both OBJ exports merge objects by material. Weld coincident positions to
// recover fittings, then use index seams for panels within a fitting.
export const panels = (triangles) => islands(triangles, (vertex) => vertex);
export const select = (list, ...indices) => indices.flatMap((index) => list[index]);

export async function prepareCar(source, parts) {
  const { doc, accessor, image } = await readGlb(source);
  const meshes = sceneMeshes(doc, accessor);
  const unused = new Set(meshes.flat());
  const bounds = new Box3();
  for (const triangle of unused) {
    for (const { p } of triangle) bounds.expandByPoint(p);
  }
  const origin = bounds.getCenter(new Vector3());
  const scale = (bounds.max.z - bounds.min.z) / 7.5;
  origin.y = bounds.min.y + 1.04 * scale;
  const kit = new Map(Object.keys(parts).map((id) => [id, []]));

  function add(id, ...groups) {
    for (const group of groups) kit.get(id).push(...group);
  }

  // The noses point down +Z. Use the centre of each car, since neither
  // exporter placed the centreline at x = 0.
  function pair(id, ...groups) {
    for (const group of groups) {
      for (const triangle of group) {
        const left = triangle.some(({ p }) => p.x > origin.x + 1e-6);
        assert(!left || triangle.every(({ p }) => p.x >= origin.x - 1e-6), 'Crossing face in ' + id);
        kit.get(id + (left ? '-l' : '-r')).push(triangle);
      }
    }
  }

  function corner(group) {
    const { x, z } = group[0][0].p;
    return (z > origin.z ? 'f' : 'r') + (x > origin.x ? 'l' : 'r');
  }

  async function write(cutouts = {}) {
    const ready = new Set();
    for (const [id, triangles] of kit) {
      assert(triangles.length, 'Empty part ' + id);
      for (const need of parts[id].needs) assert(ready.has(need), id + ' must follow ' + need);
      ready.add(id);
      for (const triangle of triangles) assert(unused.delete(triangle), 'Duplicate or unexpected face in ' + id);
    }
    assert.equal(unused.size, 0, 'Unassigned source faces');

    // The kit uses plain paintable plastic. Cut the masked surfaces to
    // shape only after accounting for every face of the original models.
    for (const [id, cut] of Object.entries(cutouts)) {
      const faces = cut(kit.get(id));
      assert(faces.length, 'Empty cutout ' + id);
      kit.set(id, faces);
    }
    const extras = doc.asset.extras;
    await writeKit({
      output: new URL('./kit.glb', source), generator: extras.title + ' model kit',
      extras, parts: kit, origin, scale,
    });
  }

  return { doc, image, meshes, groups: meshes.map((mesh) => islands(mesh)), add, pair, corner, write };
}
