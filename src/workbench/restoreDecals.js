import { Box3, Triangle, Vector3 } from 'three';

// The old part pivot was the center of its assembled bounding box. Recover that
// point from the child meshes, then attach each sticker to the closest surface.
export function restoreDecals(kit, definitions, meshes) {
  if (!kit.previousDecals) return kit;
  const { previousDecals, ...restored } = kit;
  const decals = [];
  const face = new Triangle();
  const closest = new Vector3();
  for (const decal of previousDecals) {
    const children = Object.entries(meshes).filter(([id]) => definitions[id].previousPart === decal.partId);
    const bounds = new Box3();
    for (const [, mesh] of children) bounds.union(mesh.geometry.boundingBox.clone().translate(mesh.position));
    const world = bounds.getCenter(new Vector3()).add(new Vector3().fromArray(decal.center));
    let bestDistance = Infinity;
    let owner;
    for (const [id, mesh] of children) {
      if (!kit.fitted.includes(id)) continue;
      const local = world.clone().sub(mesh.position);
      const { attributes, index, boundingBox } = mesh.geometry;
      if (boundingBox.distanceToPoint(local) ** 2 > bestDistance) continue;
      for (let i = 0; i < index.count; i += 3) {
        face.a.fromBufferAttribute(attributes.position, index.getX(i));
        face.b.fromBufferAttribute(attributes.position, index.getX(i + 1));
        face.c.fromBufferAttribute(attributes.position, index.getX(i + 2));
        const distance = face.closestPointToPoint(local, closest).distanceToSquared(local);
        if (distance < bestDistance) {
          bestDistance = distance;
          owner = { ...decal, partId: id, center: local.toArray() };
        }
      }
    }
    if (owner) decals.push(owner);
  }
  return { ...restored, decals: [...decals, ...restored.decals] };
}
