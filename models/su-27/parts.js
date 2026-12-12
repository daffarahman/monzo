const port = [9, 3, 4];
const starboard = [-9, 3, 4];
const above = [2, 10, 5];
const below = [3, -8, 5];
const rear = [4, 3, -9];

const charcoal = { defaultColor: '#424950' };
const rubber = { defaultColor: '#292c31' };
const glass = { defaultColor: '#6594ad', defaultOpacity: 0.2 };
const white = { defaultColor: '#e8e7dd' };

function part(name, needs, thumbnailEye, finish) {
  return { name, needs, thumbnailEye, ...finish };
}

const body = {
  belly: part('Lower fuselage', [], [7, 9, 4]),
  'forward-belly': part('Forward belly panel', ['belly'], [8, 7, 4]),
  'nose-well': part('Nose wheel well', ['forward-belly'], below),
  cockpit: part('Cockpit tub', ['nose-well'], above),
  console: part('Instrument panel', ['cockpit'], [1, 4, -9], charcoal),
  seat: part('Pilot’s seat', ['cockpit'], [5, 5, 8], charcoal),
  'upper-body': part('Upper fuselage', ['seat', 'console'], [7, 9, 4]),
  'nose-panel': part('Forward fuselage', ['upper-body', 'forward-belly'], port),
  nose: part('Nose cone', ['nose-panel'], port, white),
  'windscreen-frame': part('Windscreen frame', ['nose-panel']),
  windscreen: part('Windscreen', ['windscreen-frame'], port, glass),
  'canopy-frame': part('Raised canopy frame', ['upper-body'], port),
  'canopy-front': part('Front canopy pane', ['canopy-frame'], port, glass),
  'canopy-rear': part('Rear canopy pane', ['canopy-frame'], starboard, glass),
  'dorsal-panel': part('Dorsal panel', ['upper-body'], above),
  'tail-cone': part('Tail cone', ['upper-body', 'belly'], [7, 5, -6]),
};

function nacelle(side, label, outside) {
  const housing = 'nacelle-' + side;
  const cowl = 'cowling-' + side;
  return {
    [housing]: part(label + ' engine nacelle', ['belly'], outside),
    [cowl]: part(label + ' rear cowling', [housing], outside, { defaultColor: '#858689' }),
    ['exhaust-' + side]: part(label + ' exhaust', [cowl], rear, charcoal),
  };
}

function wing(side, label, outside) {
  const lower = 'lower-wing-' + side;
  const upper = 'upper-wing-' + side;
  return {
    [lower]: part(label + ' lower wing', ['belly'], [side === 'l' ? 4 : -4, 9, 3]),
    [upper]: part(label + ' upper wing', [lower, 'upper-body'], above),
    ['leading-edge-' + side]: part(label + ' leading edge', [upper], above),
    ['flap-' + side]: part(label + ' trailing edge flap', [upper], above),
    ['wingtip-' + side]: part(label + ' wingtip', [upper], outside),
  };
}

function tail(side, label, outside) {
  const fin = 'fin-' + side;
  return {
    ['stabilizer-' + side]: part(label + ' stabilizer', ['upper-body'], above),
    ['lower-fin-' + side]: part(label + ' lower fin', ['belly'], [outside[0], -4, 4]),
    [fin]: part(label + ' vertical fin', ['upper-body'], outside),
    ['rudder-' + side]: part(label + ' rudder', [fin], outside),
    ['fin-cap-' + side]: part(label + ' fin cap', [fin], outside, white),
  };
}

function mainGear(side, label, outside) {
  const leg = 'leg-' + side;
  const hub = 'hub-' + side;
  const tyre = 'tyre-' + side;
  return {
    [leg]: part(label + ' landing strut', ['nacelle-' + side], outside),
    [hub]: part(label + ' wheel hub', [leg], outside),
    [tyre]: part(label + ' tyre', [hub], outside, rubber),
    ['rim-' + side]: part(label + ' wheel rim', [tyre], outside),
    ['front-door-' + side]: part(label + ' forward gear door', [leg], outside),
    ['rear-door-' + side]: part(label + ' rear gear door', [leg], outside),
  };
}

function missiles(side, label, outside) {
  const lower = 'lower-wing-' + side;
  const eye = [outside[0], -3, 3];
  return {
    ['missile-nacelle-' + side]: part(label + ' nacelle missile', ['nacelle-' + side], eye),
    ['missile-inner-' + side]: part(label + ' inner wing missile', [lower], eye),
    ['missile-outer-' + side]: part(label + ' outer wing missile', [lower], eye),
    ['missile-tip-' + side]: part(label + ' wingtip missile', ['wingtip-' + side], eye),
  };
}

const airframe = {
  ...body,
  ...nacelle('l', 'Port', port),
  ...nacelle('r', 'Starboard', starboard),
  ...wing('l', 'Port', port),
  ...wing('r', 'Starboard', starboard),
  ...tail('l', 'Port', port),
  ...tail('r', 'Starboard', starboard),
  ...mainGear('l', 'Port', port),
  ...mainGear('r', 'Starboard', starboard),
  'nose-leg': part('Nose landing strut', ['nose-well'], port),
  'nose-fork': part('Nose wheel fork', ['nose-leg'], starboard),
  'nose-hub': part('Nose wheel hub', ['nose-fork'], port),
  'nose-tyre': part('Nose tyre', ['nose-hub'], port, rubber),
  'nose-guard': part('Nose wheel mudguard', ['nose-tyre'], rear),
  'nose-door': part('Nose gear door', ['nose-leg'], starboard),
};

export const parts = {
  ...airframe,
  'missile-front': part('Forward centre missile', ['belly'], [9, -3, 3]),
  'missile-rear': part('Rear centre missile', ['belly'], [-9, -3, 3]),
  ...missiles('l', 'Port', port),
  ...missiles('r', 'Starboard', starboard),
  ladder: part('Boarding ladder', ['canopy-frame', 'tyre-l', 'tyre-r', 'nose-tyre'], [2, 4, 9], { defaultColor: '#c74636' }),
};

// Existing builds keep their progress, with the newly separated pieces in the tray.
for (const [id, definition] of Object.entries(parts)) {
  if (!id.startsWith('missile-')) definition.previousPart = id;
}
