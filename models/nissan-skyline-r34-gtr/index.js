import cover from './cover.png';
import geometry from './kit.glb?url';
import { parts } from './parts.js';

export default {
  slug: 'nissan-skyline-r34-gtr',
  category: 'car',
  name: 'Nissan Skyline R34 GT-R',
  description: 'Assemble the wide arches, honeycomb grilles and four round tail lights. Mount the rear wing on the boot lid and fit the GT-R badges front and rear.',
  cover,
  coverAspect: 1185 / 665,
  geometry,
  parts,
  partIds: Object.keys(parts),
  credit: {
    url: 'https://sketchfab.com/3d-models/nissan-skyline-r34-gt-r-ff8fb2251dfa4bb9979e7022c5a6666c',
    author: 'Lexyc16',
    license: 'CC BY 4.0',
    licenseUrl: 'https://creativecommons.org/licenses/by/4.0/',
  },
};
