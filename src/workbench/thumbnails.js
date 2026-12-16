import {
  Box3, Color, DirectionalLight, FrontSide, HemisphereLight, Mesh, MeshPhysicalMaterial, NoBlending,
  OrthographicCamera, Scene, SphereGeometry, SRGBColorSpace, Vector3, WebGLRenderTarget,
} from 'three';
import { materialProps } from './partMaterial.js';
import { partPaint } from './finishes.js';

// Share the workbench context, even while scrubbing the finish sliders.
function createSample(renderer, canvas) {
  const { width, height } = canvas;
  const ctx = canvas.getContext('2d');
  const pixels = new Uint8Array(width * height * 4);
  const image = ctx.createImageData(width, height);
  const scene = new Scene();
  const target = new WebGLRenderTarget(width, height);
  target.texture.colorSpace = SRGBColorSpace;
  const material = new MeshPhysicalMaterial();
  const mesh = new Mesh(undefined, material);
  const sky = new HemisphereLight('#f1f3e6', '#6d7975', 1.12);
  const lamp = new DirectionalLight('#fff4df', 2.25);
  lamp.position.set(3, 8, 6);
  const bounce = new DirectionalLight('#d9e7ee', 1.28);
  bounce.position.set(-6, 2, -4);
  scene.add(mesh, sky, lamp, bounce);
  const camera = new OrthographicCamera(-1, 1, 1, -1, 0.01, 40);
  function draw(geometry, paint, sphere = false) {
    const previousTarget = renderer.getRenderTarget();
    const previousColor = renderer.getClearColor(new Color());
    const previousAlpha = renderer.getClearAlpha();
    try {
      renderer.setRenderTarget(target);
      renderer.setClearColor(0, 0);
      mesh.geometry = geometry;
      const props = materialProps(paint);
      if (material.transparent !== props.transparent || material.onBeforeCompile !== props.onBeforeCompile) {
        material.needsUpdate = true;
      }
      material.setValues(props);
      if (sphere) {
        // ImageData expects straight alpha. Draw just the visible hemisphere.
        material.side = FrontSide;
        material.blending = NoBlending;
      }
      renderer.render(scene, camera);
      renderer.readRenderTargetPixels(target, 0, 0, width, height, pixels);
      const stride = width * 4;
      for (let row = 0; row < height; row++) {
        image.data.set(pixels.subarray(row * stride, (row + 1) * stride), (height - row - 1) * stride);
      }
      ctx.putImageData(image, 0, 0);
    } finally {
      renderer.setRenderTarget(previousTarget);
      renderer.setClearColor(previousColor, previousAlpha);
    }
  }
  return { draw, camera, dispose() { target.dispose(); material.dispose(); } };
}

export function paintPreview(renderer, canvas) {
  const sample = createSample(renderer, canvas);
  const sphere = new SphereGeometry(0.97, 64, 48);
  sample.camera.position.set(0, 0, 3);
  return {
    render(paint) { sample.draw(sphere, paint, true); },
    dispose() { sample.dispose(); sphere.dispose(); },
  };
}

export function renderThumbnails(renderer, parts, definitions, kit) {
  const canvas = document.createElement('canvas');
  const width = canvas.width = 192;
  const height = canvas.height = 144;
  const { draw, camera, dispose } = createSample(renderer, canvas);
  const thumbnails = {};

  try {
    for (const [id, part] of Object.entries(parts)) {
      const paint = partPaint(id, definitions[id], kit);
      camera.position.fromArray(definitions[id].thumbnailEye ?? [6, 5.3, 6.5]);
      camera.lookAt(0, 0, 0);
      camera.updateMatrixWorld();
      const projected = new Box3();
      const point = new Vector3();
      const positions = part.geometry.attributes.position;
      for (let i = 0; i < positions.count; i++) {
        projected.expandByPoint(point.fromBufferAttribute(positions, i).applyMatrix4(camera.matrixWorldInverse));
      }
      const center = projected.getCenter(new Vector3());
      const size = projected.getSize(new Vector3());
      const halfWidth = Math.max(size.x, size.y * width / height) * 0.54;
      const halfHeight = halfWidth * height / width;
      camera.left = center.x - halfWidth;
      camera.right = center.x + halfWidth;
      camera.bottom = center.y - halfHeight;
      camera.top = center.y + halfHeight;
      camera.updateProjectionMatrix();
      // Keep transparent parts discoverable at tray scale.
      draw(part.geometry, { ...paint, opacity: Math.max(0.48, paint.opacity) });
      thumbnails[id] = canvas.toDataURL('image/png');
    }
  } finally {
    dispose();
  }
  return thumbnails;
}
