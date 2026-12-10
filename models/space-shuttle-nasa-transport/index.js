import cover from './cover.png';
import geometry from './kit.glb?url';

const carrierShells = ['carrier-shell-l', 'carrier-shell-r'];
const orbiterShells = ['orbiter-shell-l', 'orbiter-shell-r'];

const parts = {
  'carrier-shell-l': { thumbnailEye: [9, 5.3, 6.5], name: 'Port fuselage', needs: [] },
  'carrier-shell-r': { thumbnailEye: [9, 5.3, 6.5], name: 'Starboard fuselage', needs: [carrierShells[0]] },
  'carrier-wing-l': { thumbnailEye: [3, 9, 6.5], name: 'Port wing', needs: carrierShells },
  'carrier-wing-r': { thumbnailEye: [3, 9, 6.5], name: 'Starboard wing', needs: carrierShells },
  'engine-l-in': { name: 'Port inner engine', needs: ['carrier-wing-l'] },
  'engine-l-out': { name: 'Port outer engine', needs: ['carrier-wing-l'] },
  'engine-r-in': { name: 'Starboard inner engine', needs: ['carrier-wing-r'] },
  'engine-r-out': { name: 'Starboard outer engine', needs: ['carrier-wing-r'] },
  'carrier-fin': { name: 'Carrier tail fin', needs: carrierShells },
  'stabilizer-l': { thumbnailEye: [3, 9, 6.5], name: 'Port stabilizer', needs: carrierShells },
  'stabilizer-r': { thumbnailEye: [3, 9, 6.5], name: 'Starboard stabilizer', needs: carrierShells },
  'gear-nose': { name: 'Nose gear', needs: carrierShells },
  'gear-l': { name: 'Port main gear', needs: carrierShells },
  'gear-r': { name: 'Starboard main gear', needs: carrierShells },
  mounts: { name: 'Shuttle mounts', needs: carrierShells },
  'orbiter-shell-l': { thumbnailEye: [9, 5.3, 6.5], name: 'Port shuttle shell', needs: ['mounts'] },
  'orbiter-shell-r': { thumbnailEye: [9, 5.3, 6.5], name: 'Starboard shuttle shell', needs: ['mounts', orbiterShells[0]] },
  'orbiter-wing-l': { thumbnailEye: [3, 9, 6.5], name: 'Port delta wing', needs: orbiterShells },
  'orbiter-wing-r': { thumbnailEye: [3, 9, 6.5], name: 'Starboard delta wing', needs: orbiterShells },
  'orbiter-fin': { name: 'Shuttle tail fin', needs: orbiterShells },
};

const partIds = Object.keys(parts);

export default {
  slug: 'space-shuttle-nasa-transport',
  name: 'Space Shuttle & Nasa Transport',
  description: 'Build the Space Shuttle and the Boeing 747 that carried it, from the carrier’s landing gear to the orbiter’s delta wings.',
  cover,
  coverAspect: 699 / 411,
  geometry,
  parts,
  partIds,
  // Reuse the storage key from the original single-model workbench.
  storageKey: 'shuttle-carrier-kit-v1',
  credit: {
    url: 'https://sketchfab.com/3d-models/sca-shuttle-carrier-aircraft-nasa-747-boeing-ac50e8a37da14a1d9e59de4022ccc741',
    author: 'zairiq-zairiq-123-pixar-cars-bfdi',
    license: 'CC BY 4.0',
    licenseUrl: 'https://creativecommons.org/licenses/by/4.0/',
  },
};
