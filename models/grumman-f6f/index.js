import cover from './cover.png';
import geometry from './kit.glb?url';
import { parts } from './parts.js';

export default {
  slug: 'grumman-f6f',
  name: 'Grumman F6F-5 Hellcat',
  description: 'Build the cockpit and twin rows of radial engine cylinders. Fit the three propeller blades, join the wing panels and add six individual missiles beneath the wings.',
  cover,
  coverAspect: 800 / 523,
  geometry,
  parts,
  partIds: Object.keys(parts),
  credit: {
    url: 'https://sketchfab.com/3d-models/f6f-d64f29e7f1c144e6a0712ea12d83a91e',
    author: 'manilov.ap',
    license: 'CC BY 4.0',
    licenseUrl: 'https://creativecommons.org/licenses/by/4.0/',
  },
};
