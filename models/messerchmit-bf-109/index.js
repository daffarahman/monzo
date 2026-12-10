import cover from './cover.png';
import geometry from './kit.glb?url';

const shells = ['shell-l', 'shell-r'];
const wingView = [3, 9, 6.5];

function part(name, previousPart, needs, thumbnailEye) {
  return { name, previousPart, needs, thumbnailEye };
}

const airframe = {
  'shell-l': part('Port fuselage half', 'fuselage', [], [9, 5.3, 6.5]),
  cockpit: part('Cockpit insert', 'fuselage', ['shell-l']),
  'shell-r': part('Starboard fuselage half', 'fuselage', ['cockpit'], [-9, 5.3, 6.5]),
  'stabilizer-l': part('Port stabilizer', 'stabilizer-l', shells),
  'stabilizer-r': part('Starboard stabilizer', 'stabilizer-r', shells),
  'canopy-frame': part('Canopy frame', 'canopy', shells),
  'canopy-glass': part('Canopy glazing', 'canopy', ['canopy-frame']),
  aerial: part('Radio mast and aerial', 'fuselage', shells),
};

function wing(side, label) {
  const old = 'wing-' + side;
  const lower = 'lower-wing-' + side;
  const upper = 'upper-wing-' + side;
  return {
    [lower]: part(label + ' lower wing', old, shells, [3, -8, 6.5]),
    [upper]: part(label + ' upper wing', old, [lower], wingView),
    ['flap-' + side]: part(label + ' flap', old, [upper], wingView),
    ['aileron-' + side]: part(label + ' aileron', old, [upper], wingView),
    ['radiator-' + side]: part(label + ' underwing radiator', old, [lower]),
  };
}

const nose = {
  cowling: part('Engine cowling', 'cowling', shells),
  'exhaust-l': part('Port exhaust stacks', 'cowling', ['cowling'], [8, 1, -6]),
  'exhaust-r': part('Starboard exhaust stacks', 'cowling', ['cowling'], [-8, 1, -6]),
  intake: part('Air intake', 'cowling', ['cowling']),
  spinner: part('Propeller spinner', 'propeller', ['cowling']),
  'blade-top': part('Upper propeller blade', 'propeller', ['spinner'], [0, 2, 9]),
  'blade-l': part('Port propeller blade', 'propeller', ['spinner']),
  'blade-r': part('Starboard propeller blade', 'propeller', ['spinner']),
};

function landingGear(side, label) {
  const old = 'gear-' + side;
  const strut = 'strut-' + side;
  const hub = 'hub-' + side;
  const outside = [side === 'l' ? 9 : -9, 2, 4];
  return {
    [strut]: part(label + ' landing strut', old, ['lower-wing-' + side]),
    [hub]: part(label + ' wheel hub', old, [strut], outside),
    ['tyre-' + side]: part(label + ' tyre', old, [hub]),
    ['gear-door-' + side]: part(label + ' gear door', old, [strut], outside),
  };
}

const parts = {
  ...airframe,
  ...wing('l', 'Port'),
  ...wing('r', 'Starboard'),
  ...nose,
  ...landingGear('l', 'Port'),
  ...landingGear('r', 'Starboard'),
  'tail-fork': part('Tailwheel fork', 'tailwheel', shells),
  tailwheel: part('Tailwheel', 'tailwheel', ['tail-fork']),
};

export default {
  slug: 'messerchmit-bf-109',
  name: 'Messerschmitt Bf 109',
  description: 'Assemble the Bf 109 from the cockpit out, with a three-blade propeller and separate flaps, ailerons, and landing gear.',
  cover,
  coverAspect: 800 / 509,
  geometry,
  parts,
  partIds: Object.keys(parts),
  storageKey: 'model-kit:messerchmit-bf-109:v2',
  previousStorageKey: 'model-kit:messerchmit-bf-109:v1',
  credit: {
    url: 'https://sketchfab.com/3d-models/messershmit-bf-109-5ce084da6b1f4ebbbf4a26416ccffd3c',
    author: 'adamero33susuwu33',
    license: 'CC BY 4.0',
    licenseUrl: 'https://creativecommons.org/licenses/by/4.0/',
  },
};
