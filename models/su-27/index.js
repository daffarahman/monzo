import cover from './cover.png';
import geometry from './kit.glb?url';
import { parts } from './parts.js';

export default {
  slug: 'su-27',
  name: 'Sukhoi Su-27 SM Flanker',
  description: 'Build the cockpit beneath a raised canopy, then fit the swept wings and twin tail fins. Finish the parked Flanker with its landing gear and boarding ladder.',
  cover,
  coverAspect: 558 / 358,
  geometry,
  parts,
  partIds: Object.keys(parts),
  storageKey: 'model-kit:su-27:v2',
  previousStorageKey: 'model-kit:su-27:v1',
  // The seven split meshes changed centre. Restore existing decals from their old pivots.
  previousPivots: {
    belly: [-0.0002321, -0.3830543, -0.3570566],
    'nacelle-l': [0.3876788, -0.4886457, -0.7567655],
    'nacelle-r': [-0.3868740, -0.4886457, -0.7567655],
    'lower-wing-l': [1.5979801, -0.3017779, -1.1124919],
    'lower-wing-r': [-1.6045956, -0.3028662, -1.1124919],
    'wingtip-l': [2.4663793, -0.2383193, -1.6080008],
    'wingtip-r': [-2.4663793, -0.2383193, -1.6080008],
  },
  credit: {
    url: 'https://sketchfab.com/3d-models/su27-1e4d5f1551a94e75b407bb5119fca8c2',
    author: 'manilov.ap',
    license: 'CC BY 4.0',
    licenseUrl: 'https://creativecommons.org/licenses/by/4.0/',
  },
};
