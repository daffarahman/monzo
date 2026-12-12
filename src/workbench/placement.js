import { Box3, Ray, Triangle, Vector3 } from 'three';
import { ConvexHull } from 'three/addons/math/ConvexHull.js';

export function createFitCheck() {
  const localRay = new Ray();
  const bounds = new Box3();
  const face = new Triangle();
  const hit = new Vector3();
  const hulls = new WeakMap();

  return (ray, part, tolerance, fitAcrossGaps) => {
    const { geometry, position } = part;
    const limit = tolerance * tolerance;
    // The pointer holds the part at its pivot, which can be in empty space.
    if (ray.distanceSqToPoint(position) <= limit) return true;

    localRay.copy(ray).origin.sub(position);
    if (!localRay.intersectsBox(bounds.copy(geometry.boundingBox).expandByScalar(tolerance))) return false;

    // Use both sides of the actual surface and allow near misses along thin edges.
    const { index, attributes } = geometry;
    const { a, b, c } = face;
    for (let i = 0; i < index.count; i += 3) {
      face.setFromAttributeAndIndices(attributes.position, index.getX(i), index.getX(i + 1), index.getX(i + 2));
      if (localRay.intersectTriangle(a, b, c, false, hit)
        || localRay.distanceSqToSegment(a, b) <= limit || localRay.distanceSqToSegment(b, c) <= limit
        || localRay.distanceSqToSegment(c, a) <= limit) return true;
    }

    // Bridge the gaps in open frames without accepting the corners of the whole box.
    if (!fitAcrossGaps) return false;
    if (!hulls.has(part)) hulls.set(part, new ConvexHull().setFromObject(part));
    return hulls.get(part).intersectsRay(ray);
  };
}
