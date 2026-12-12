import cover from './cover.png';
import geometry from './kit.glb?url';
import { parts } from './parts.js';

export default {
  slug: 'sopwith-camel',
  name: 'Sopwith Camel',
  description: 'Fit the open cockpit and rotary engine, then join the two sets of wings with struts and crossed rigging. Finish with the landing gear and wheel covers.',
  cover,
  coverAspect: 699 / 457,
  geometry,
  parts,
  partIds: Object.keys(parts),
  credit: {
    url: 'https://sketchfab.com/3d-models/sopwith-25ecc4a9887a44e79c282078db6f3275',
    author: 'stealth86',
    license: 'CC BY 4.0',
    licenseUrl: 'https://creativecommons.org/licenses/by/4.0/',
  },
};
