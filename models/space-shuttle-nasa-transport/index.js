import cover from './cover.png';
import geometry from './kit.glb?url';
import { parts } from './parts.js';

export default {
  slug: 'space-shuttle-nasa-transport',
  name: 'Space Shuttle & Nasa Transport',
  description: 'Build the Boeing 747 from its fuselage and cockpit windows to its flaps and 18 tyres. Mount the shuttle and fit its heat shields, payload bay doors and engines.',
  cover,
  coverAspect: 699 / 411,
  geometry,
  parts,
  partIds: Object.keys(parts),
  storageKey: 'shuttle-carrier-kit-v2',
  previousStorageKey: 'shuttle-carrier-kit-v1',
  // The new fin root, upper nozzle and body flap cross the old shell seams.
  // Keep the original GLB pivots for stickers on these three parts.
  previousPivots: {
    'orbiter-shell-l': [0.1285333, 0.3297252, -0.1295302],
    'orbiter-shell-r': [-0.1354667, 0.3297252, -0.1295283],
    'orbiter-fin': [-0.0034809, 0.7823135, -1.1788869],
  },
  credit: {
    url: 'https://sketchfab.com/3d-models/sca-shuttle-carrier-aircraft-nasa-747-boeing-ac50e8a37da14a1d9e59de4022ccc741',
    author: 'zairiq-zairiq-123-pixar-cars-bfdi',
    license: 'CC BY 4.0',
    licenseUrl: 'https://creativecommons.org/licenses/by/4.0/',
  },
};
