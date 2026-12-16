import {
  AmbientLight, Box2, Color, DirectionalLight, DoubleSide, EdgesGeometry,
  LineBasicMaterial, LineSegments, Mesh, MeshPhongMaterial, OrthographicCamera,
  Scene, SRGBColorSpace, Triangle, Vector2, Vector3, WebGLRenderTarget,
} from 'three';

const WIDTH = 512;
const HEIGHT = 608;

// Work in the plane of the illustration, independent of the player's orbit and zoom.
function projectedBounds(mesh, camera) {
  const box = new Box2();
  const vertices = mesh.geometry.attributes.position;
  const point = new Vector3();
  for (let i = 0; i < vertices.count; i++) {
    point.fromBufferAttribute(vertices, i).add(mesh.position).applyMatrix4(camera.matrixWorldInverse);
    box.expandByPoint(point);
  }
  return box;
}

// Aim at the supporting surface. A wing's own pivot, for example, is out in empty space.
function attachmentPoint(center, supports) {
  const result = center.clone();
  const triangle = new Triangle();
  const point = new Vector3();
  let closest = Infinity;
  for (const { geometry, position } of supports) {
    const local = center.clone().sub(position);
    const { index, attributes } = geometry;
    for (let i = 0; i < index.count; i += 3) {
      triangle.setFromAttributeAndIndices(attributes.position, index.getX(i), index.getX(i + 1), index.getX(i + 2));
      triangle.closestPointToPoint(local, point);
      const distance = point.distanceToSquared(local);
      if (distance < closest) {
        closest = distance;
        result.copy(point).add(position);
      }
    }
  }
  return result;
}

function separatePiece(body, piece, destination, camera) {
  const box = projectedBounds(piece, camera);
  const size = box.getSize(new Vector2());
  const span = body.getSize(new Vector2());
  const unit = Math.max(span.x, span.y);
  // Magnify small fittings so even a window pane is identifiable on the small spread.
  const scale = Math.max(1, unit * 0.25 / Math.max(size.x, size.y));
  size.multiplyScalar(scale);
  const gap = unit * 0.16;
  const center = body.getCenter(new Vector2());
  const to = new Vector2().copy(destination.applyMatrix4(camera.matrixWorldInverse));
  const vertical = Math.max(span.y + gap + size.y, Math.max(span.x, size.x) * HEIGHT / WIDTH);
  const horizontal = Math.max(Math.max(span.y, size.y), (span.x + gap + size.x) * HEIGHT / WIDTH);
  const axis = vertical <= horizontal ? 'y' : 'x';
  const cross = axis === 'x' ? 'y' : 'x';
  const pivot = piece.position.clone().applyMatrix4(camera.matrixWorldInverse);
  const approach = pivot[axis] - to[axis];
  const sign = Math.abs(approach) > unit * 0.04 ? Math.sign(approach) : to[axis] >= center[axis] ? 1 : -1;
  const offset = Math.max(0, (span[cross] - size[cross]) / 2);
  const loose = center.clone();
  loose[axis] += sign * ((span[axis] + size[axis]) / 2 + gap);
  loose[cross] += Math.max(-offset, Math.min(offset, to[cross] - center[cross]));
  const delta = loose.clone().sub(box.getCenter(new Vector2()).sub(pivot).multiplyScalar(scale));
  piece.position.set(delta.x, delta.y, pivot.z).applyMatrix4(camera.matrixWorld);
  piece.scale.setScalar(scale);
  body.union(box.setFromCenterAndSize(loose, size));
  const from = loose.clone();
  from[axis] -= sign * (size[axis] / 2 + gap * 0.06);
  return { from, to };
}

function drawArrow(ctx, { from, to }, camera) {
  const pixels = WIDTH / (camera.right - camera.left);
  const direction = to.clone().sub(from);
  const length = direction.length() * pixels;
  ctx.save();
  ctx.translate((from.x - camera.left) * pixels, (camera.top - from.y) * pixels);
  ctx.rotate(Math.atan2(-direction.y, direction.x));
  ctx.beginPath();
  ctx.moveTo(0, -2);
  ctx.lineTo(length - 18, -2);
  ctx.lineTo(length - 21, -9);
  ctx.lineTo(length, 0);
  ctx.lineTo(length - 21, 9);
  ctx.lineTo(length - 18, 2);
  ctx.lineTo(0, 2);
  ctx.closePath();
  ctx.strokeStyle = '#fff';
  ctx.lineWidth = 5;
  ctx.lineJoin = 'round';
  ctx.stroke();
  ctx.fillStyle = '#252626';
  ctx.fill();
  ctx.restore();
}

function printPage(pixels, arrow, view) {
  const page = document.createElement('canvas');
  page.width = WIDTH;
  page.height = HEIGHT;
  const ctx = page.getContext('2d');
  const image = ctx.createImageData(WIDTH, HEIGHT);
  const stride = WIDTH * 4;
  for (let row = 0; row < HEIGHT; row++) {
    image.data.set(pixels.subarray(row * stride, (row + 1) * stride), (HEIGHT - row - 1) * stride);
  }
  ctx.putImageData(image, 0, 0);
  if (arrow) drawArrow(ctx, arrow, view);
  return page;
}

export function createManualDiagrams(model, { meshes, renderer }) {
  const scene = new Scene();
  scene.background = new Color(0xffffff);
  const camera = new OrthographicCamera(-1, 1, 1, -1, 0.01, 60);
  const lamp = new DirectionalLight(0xffffff, 2.4);
  lamp.position.set(-4, 7, 5);
  camera.add(lamp, lamp.target);
  scene.add(camera, new AmbientLight(0xfffefa, 1.6));
  const paper = new WebGLRenderTarget(WIDTH, HEIGHT, { samples: 4 });
  paper.texture.colorSpace = SRGBColorSpace;
  const finish = { side: DoubleSide, specular: 0x242424, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 };
  const assembled = new MeshPhongMaterial({ ...finish, color: 0xbbb9b3 });
  const loose = new MeshPhongMaterial({ ...finish, color: 0x666662 });
  const ink = new LineBasicMaterial({ color: 0x383734 });
  const pieces = model.partIds.map((id) => {
    const mesh = new Mesh(meshes[id].geometry, assembled);
    scene.add(mesh);
    return mesh;
  });
  const cache = new Map();

  function render(step, preload = false) {
    const id = model.partIds[step];
    const definition = model.parts[id];
    const adding = step > 0 && step < pieces.length;
    // Use the kit's preferred side but keep a three-quarter view of the assembly.
    const eye = adding ? definition.thumbnailEye : null;
    // Look into the open fuselage while the cockpit is still accessible.
    const openShell = step <= model.partIds.indexOf('shell-r');
    const side = openShell || (eye?.[0] ?? meshes[id]?.position.x) < -0.05 ? -1 : 1;
    camera.position.set(7 * side, eye?.[1] < 0 ? -6 : 6, eye?.[2] < 0 ? -8 : 8);
    if (eye && !openShell) camera.position.lerp(new Vector3(...eye), 0.55);
    camera.position.setLength(20);
    camera.lookAt(0, 0, 0);
    camera.updateMatrixWorld();

    const bounds = new Box2();
    pieces.forEach((piece, index) => {
      piece.visible = index <= step;
      if (!piece.visible) return;
      if (!piece.children.length) piece.add(new LineSegments(new EdgesGeometry(piece.geometry, 34), ink));
      piece.position.copy(meshes[model.partIds[index]].position);
      piece.scale.setScalar(1);
      piece.material = adding && index === step ? loose : assembled;
      if (piece.material === assembled) bounds.union(projectedBounds(piece, camera));
    });
    let arrow;
    if (adding) {
      const destination = attachmentPoint(meshes[id].position, definition.needs.map((part) => meshes[part]));
      arrow = separatePiece(bounds, pieces[step], destination, camera);
    }
    const center = bounds.getCenter(new Vector2());
    const size = bounds.getSize(new Vector2());
    const halfWidth = Math.max(size.x, size.y * WIDTH / HEIGHT) * 0.565;
    camera.left = center.x - halfWidth;
    camera.right = center.x + halfWidth;
    camera.top = center.y + halfWidth * HEIGHT / WIDTH;
    camera.bottom = center.y - halfWidth * HEIGHT / WIDTH;
    camera.updateProjectionMatrix();

    const previous = renderer.getRenderTarget();
    const pixels = new Uint8Array(WIDTH * HEIGHT * 4);
    try {
      renderer.setRenderTarget(paper);
      renderer.render(scene, camera);
      if (preload) {
        const { left, right, top } = camera;
        const read = renderer.readRenderTargetPixelsAsync(paper, 0, 0, WIDTH, HEIGHT, pixels);
        // Three keeps the pack buffer bound while it waits. Release the binding so
        // a rapid turn can read a different page synchronously on the same context.
        const gl = renderer.getContext();
        gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
        return read.then(() => printPage(pixels, arrow, { left, right, top }));
      }
      renderer.readRenderTargetPixels(paper, 0, 0, WIDTH, HEIGHT, pixels);
    } finally {
      renderer.setRenderTarget(previous);
    }
    return printPage(pixels, arrow, camera);
  }

  function remember(step, page) {
    cache.delete(step);
    cache.set(step, page);
    if (cache.size > 8) cache.delete(cache.keys().next().value);
    return page;
  }

  return {
    page(step) {
      return remember(step, cache.get(step) ?? render(step));
    },
    // Prepare adjacent pages without waiting on the GPU during a pointer gesture.
    async preload(steps, signal) {
      for (const step of steps) {
        if (signal.aborted) return;
        if (cache.has(step)) continue;
        let page;
        try {
          page = await render(step, true);
        } catch (error) {
          // Closing a workbench can release WebGL while the readback is pending.
          if (signal.aborted || renderer.getContext().isContextLost()) return;
          throw error;
        }
        if (!signal.aborted) remember(step, page);
      }
    },
    dispose() {
      for (const piece of pieces) piece.children[0]?.geometry.dispose();
      for (const resource of [assembled, loose, ink, paper]) resource.dispose();
      cache.clear();
    },
  };
}
