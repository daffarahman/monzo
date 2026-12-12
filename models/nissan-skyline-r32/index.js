import cover from './cover.png';
import geometry from './kit.glb?url';
import { parts } from './parts.js';

export default {
  slug: 'nissan-skyline-r32',
  name: 'Nissan Skyline R32 GT-R',
  description: 'Build the right-hand-drive cabin, fit the body panels and glaze the six windows. Assemble the four round tail lights, rear spoiler and each wheel down to its centre cap.',
  cover,
  coverAspect: 1177 / 775,
  geometry,
  parts,
  partIds: Object.keys(parts),
  credit: {
    url: 'https://sketchfab.com/3d-models/nissan-skyline-r32-gt-r-8810e677eca543a6b840cf67dd064aa4',
    author: 'Lexyc16',
    license: 'CC BY-NC 4.0',
    licenseUrl: 'https://creativecommons.org/licenses/by-nc/4.0/',
  },
};
