import { DataTexture, DataUtils, DoubleSide, EquirectangularReflectionMapping, HalfFloatType,
  LinearFilter, RGBAFormat } from 'three';
import { FINISHES } from './finishes.js';

// A small linear HDR panorama with ceiling diffusers, a dark horizon and a
// warm work surface. Three prefilters it once per renderer for all finishes.
let studio;
function studioMap() {
  if (studio) return studio;
  const width = window.matchMedia('(pointer: coarse)').matches ? 256 : 512;
  const height = width / 2;
  const data = new Uint16Array(width * height * 4);
  const strip = (v, center, extent) => Math.max(0, Math.min(1, (extent - Math.abs(v - center)) * 180 + 0.5));
  for (let y = 0; y < height; y++) {
    const v = (y + 0.5) / height;
    const ambient = v < 0.49 ? 0.16 + 0.25 * v : 0.09 + (v - 0.49) * 0.92;
    for (let x = 0; x < width; x++) {
      const u = (x + 0.5) / width;
      const ceiling = strip(v, 0.77, 0.042) * (strip(u, 0.24, 0.15) + strip(u, 0.69, 0.19));
      const windowLight = strip(v, 0.585, 0.095) * (strip(u, 0.35, 0.037) + strip(u, 0.405, 0.012));
      const rim = strip(v, 0.55, 0.11) * (strip(u, 0.84, 0.022) + strip(u, 0.1, 0.014));
      const light = ceiling * 6 + windowLight * 3 + rim * 5;
      const offset = (y * width + x) * 4;
      data[offset] = DataUtils.toHalfFloat(ambient + light + windowLight * 0.5);
      data[offset + 1] = DataUtils.toHalfFloat(ambient + light);
      data[offset + 2] = DataUtils.toHalfFloat(ambient * (v < 0.5 ? 0.85 : 1.12) + light + rim);
      data[offset + 3] = 0x3c00;
    }
  }
  studio = new DataTexture(data, width, height, RGBAFormat, HalfFloatType);
  studio.mapping = EquirectangularReflectionMapping;
  studio.minFilter = studio.magFilter = LinearFilter;
  studio.needsUpdate = true;
  return studio;
}

// Retain reflections at grazing angles as the tint clears, without rendering
// another full scene for refraction. Opacity 0 must still hide the whole part.
function shadeGlass(shader) {
  shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>', `
    float edge = pow(1.0 - saturate(dot(normal, geometryViewDir)), 5.0);
    float glint = saturate(max3(outgoingLight - totalDiffuse));
    float clearFraction = 1.0 - diffuseColor.a;
    outgoingLight = max(vec3(0.0), outgoingLight - totalDiffuse * clearFraction * 0.85);
    diffuseColor.a += clearFraction * saturate(diffuseColor.a * 3.0) * max(edge, glint);
    #include <opaque_fragment>
  `);
}

function standardShading() {}

export function materialProps({ color, finish, gloss, opacity }) {
  const { rough, metal, coat } = FINISHES[finish];
  const roughness = rough[0] + (rough[1] - rough[0]) * gloss / 100;
  const glass = finish === 'glass';
  return {
    color, side: DoubleSide, metalness: metal, roughness,
    clearcoat: coat, clearcoatRoughness: Math.max(0.04, roughness * 0.58),
    envMap: studioMap(), envMapIntensity: glass ? 1.55 : metal ? 1.18 : 0.65,
    ior: glass ? 1.52 : finish === 'rubber' ? 1.39 : 1.47,
    specularIntensity: finish === 'matte' ? 0.35 : finish === 'rubber' ? 0.52 : 1,
    transparent: opacity < 1, opacity, depthWrite: opacity >= 1,
    forceSinglePass: glass, onBeforeCompile: glass ? shadeGlass : standardShading,
  };
}
