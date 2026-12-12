import cover from './cover.png';
import geometry from './kit.glb?url';
import { parts } from './parts.js';

export default {
  slug: 'curtiss-p40',
  name: 'Curtiss P40B',
  description: 'Join the fuselage sections, fit nine panes into the canopy frames, and assemble each wing from its upper and lower skins. Finish with the landing gear, tyres and rims.',
  cover,
  coverAspect: 1082 / 727,
  geometry,
  parts,
  partIds: Object.keys(parts),
  credit: {
    url: 'https://sketchfab.com/3d-models/curtiss-p40-airplane-341cc6469d804f0594b0a977272e4b3a',
    author: 'Javier Martín Hidalgo',
    license: 'CC BY 4.0',
    licenseUrl: 'https://creativecommons.org/licenses/by/4.0/',
  },
};
