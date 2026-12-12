import {
  Box3, Color, DirectionalLight, HemisphereLight, Mesh, MeshPhysicalMaterial,
  OrthographicCamera, Scene, SRGBColorSpace, Vector3, WebGLRenderTarget,
} from 'three';
import { plasticFinish } from './partMaterial.js';

export function renderThumbnails(renderer, parts, definitions) {
  const width = 192;
  const height = 144;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  const pixels = new Uint8Array(width * height * 4);
  const image = ctx.createImageData(width, height);
  const scene = new Scene();
  const target = new WebGLRenderTarget(width, height);
  target.texture.colorSpace = SRGBColorSpace;
  const material = new MeshPhysicalMaterial(plasticFinish);
  const mesh = new Mesh(undefined, material);
  const sky = new HemisphereLight('#f9fbf3', '#687774', 1.9);
  const lamp = new DirectionalLight('#fff4de', 3.1);
  lamp.position.set(2, 5, 6);
  const bounce = new DirectionalLight('#d0e6f0', 1.4);
  bounce.position.set(-4, 1, -3);
  scene.add(mesh, sky, lamp, bounce);
  const camera = new OrthographicCamera(-1, 1, 1, -1, 0.01, 40);
  const previousTarget = renderer.getRenderTarget();
  const previousColor = renderer.getClearColor(new Color());
  const previousAlpha = renderer.getClearAlpha();
  const thumbnails = {};

  try {
    renderer.setRenderTarget(target);
    renderer.setClearColor(0, 0);
    for (const [id, part] of Object.entries(parts)) {
      mesh.geometry = part.geometry;
      material.color.set(definitions[id].defaultColor ?? '#9caaa9');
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
      renderer.render(scene, camera);
      renderer.readRenderTargetPixels(target, 0, 0, width, height, pixels);
      const stride = width * 4;
      for (let row = 0; row < height; row++) {
        image.data.set(pixels.subarray(row * stride, (row + 1) * stride), (height - row - 1) * stride);
      }
      ctx.putImageData(image, 0, 0);
      thumbnails[id] = canvas.toDataURL('image/png');
    }
  } finally {
    renderer.setRenderTarget(previousTarget);
    renderer.setClearColor(previousColor, previousAlpha);
    target.dispose();
    material.dispose();
  }
  return thumbnails;
}
