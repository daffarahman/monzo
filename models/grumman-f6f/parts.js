const port = [9, 3, 4];
const starboard = [-9, 3, 4];
const above = [2, 10, 5];
const below = [3, -8, 5];
const front = [2, 3, 9];

const glass = { defaultColor: '#739ead', defaultOpacity: 0.22 };
const interior = { defaultColor: '#737861' };
const charcoal = { defaultColor: '#424950' };
const metal = { defaultColor: '#858689' };
const openFrame = { fitAcrossGaps: true };
const tyre = { defaultColor: '#292c31', fitAcrossGaps: true };
const exhaust = { ...charcoal, fitAcrossGaps: true };

function part(name, needs, thumbnailEye, options) {
  return { name, needs, thumbnailEye, ...options };
}

const fuselage = {
  'shell-l': part('Port fuselage half', [], port),
  cockpit: part('Cockpit tub', ['shell-l'], above, interior),
  bulkhead: part('Rear cockpit bulkhead', ['cockpit'], front, interior),
  seat: part('Seat', ['bulkhead'], [5, 5, 8], charcoal),
  stick: part('Control stick', ['cockpit'], starboard, charcoal),
  panel: part('Instrument panel', ['cockpit'], [1, 4, -9], charcoal),
  'shell-r': part('Starboard fuselage half', ['seat', 'stick', 'panel'], starboard),
  belly: part('Belly panel', ['shell-r'], below),
  spine: part('Fuselage spine', ['shell-r'], above),
  'tail-cone': part('Tail cone', ['belly', 'spine'], port),
  'forward-deck': part('Forward deck', ['shell-r'], above),
  'canopy-frame': part('Canopy frame', ['spine', 'forward-deck'], port, openFrame),
  windscreen: part('Windscreen', ['canopy-frame'], front, glass),
  'front-glass-l': part('Port windscreen pane', ['canopy-frame'], port, glass),
  'front-glass-r': part('Starboard windscreen pane', ['canopy-frame'], starboard, glass),
  'rear-glass-l': part('Port canopy windows', ['canopy-frame'], port, glass),
  'rear-glass-r': part('Starboard canopy windows', ['canopy-frame'], starboard, glass),
  roof: part('Canopy roof', ['canopy-frame'], above, glass),
};

const nose = {
  firewall: part('Engine firewall', ['belly', 'forward-deck'], front, metal),
  crankcase: part('Engine crankcase', ['firewall'], port, metal),
  'engine-rear': part('Rear cylinder bank', ['crankcase'], front, charcoal),
  'engine-front': part('Front cylinder bank', ['engine-rear'], front, charcoal),
  'exhaust-l': part('Port exhaust stacks', ['firewall'], [8, -5, 5], exhaust),
  'exhaust-r': part('Starboard exhaust stacks', ['firewall'], [-8, -5, 5], exhaust),
  chin: part('Lower cowling', ['engine-front', 'exhaust-l', 'exhaust-r'], below, openFrame),
  intake: part('Chin intake', ['chin'], [3, -3, 9], metal),
  'cowl-l': part('Port cowling panel', ['chin'], port),
  'cowl-r': part('Starboard cowling panel', ['chin'], starboard),
  'upper-cowl': part('Upper cowling', ['cowl-l', 'cowl-r'], above),
  'nose-ring': part('Nose ring', ['upper-cowl', 'intake'], front, openFrame),
  'prop-hub': part('Propeller hub', ['nose-ring'], port, metal),
  'blade-l': part('Port propeller blade', ['prop-hub'], front, charcoal),
  'blade-r': part('Starboard propeller blade', ['prop-hub'], front, charcoal),
  'blade-bottom': part('Lower propeller blade', ['prop-hub'], [-5, 4, 9], charcoal),
  spinner: part('Propeller cap', ['blade-l', 'blade-r', 'blade-bottom'], front),
};

function wing(side, label, sign) {
  const inner = 'inner-wing-' + side;
  const outer = 'outer-wing-' + side;
  const top = [sign * 3, 9, 4];
  return {
    [inner]: part(label + ' inner wing', ['belly'], top),
    ['well-' + side]: part(label + ' wheel well', [inner], [sign * 3, -9, 4]),
    ['leading-edge-' + side]: part(label + ' leading edge inserts', [inner], [sign * 5, 4, 8], metal),
    [outer]: part(label + ' outer wing', [inner], top),
    ['flap-' + side]: part(label + ' flap', [inner, outer], [sign * 3, 8, -5]),
    ['aileron-' + side]: part(label + ' aileron', [outer], [sign * 3, 8, -5]),
    ['wingtip-' + side]: part(label + ' wingtip', [outer], top),
  };
}

const tail = {
  fin: part('Vertical fin', ['tail-cone'], port),
  rudder: part('Rudder', ['fin'], port),
  'stabilizer-l': part('Port stabilizer', ['tail-cone'], above),
  'elevator-l': part('Port elevator', ['stabilizer-l'], [3, 9, -4]),
  'stabilizer-r': part('Starboard stabilizer', ['tail-cone'], above),
  'elevator-r': part('Starboard elevator', ['stabilizer-r'], [-3, 9, -4]),
  aerial: part('Aerial and masts', ['fin', 'spine'], [2, 1, 9], metal),
  hook: part('Tail hook', ['tail-cone'], [9, -3, -3], metal),
};

function gear(side, label, outside) {
  const leg = 'leg-' + side;
  const hub = 'hub-' + side;
  return {
    [leg]: part(label + ' landing strut', ['well-' + side], outside, metal),
    [hub]: part(label + ' wheel hub', [leg], outside),
    ['tyre-' + side]: part(label + ' tyre', [hub], outside, tyre),
    ['door-' + side]: part(label + ' gear door', [leg], [-outside[0], 3, 4]),
  };
}

function underwing(side, label, sign) {
  const pylon = 'pylon-' + side;
  const wing = 'outer-wing-' + side;
  const eye = [sign * 9, -3, 4];
  return {
    [pylon]: part(label + ' pylon', ['inner-wing-' + side], eye),
    ['store-' + side]: part(label + ' inner store', [pylon], eye, interior),
    ['missile-inner-' + side]: part(label + ' inner missile', [wing], eye),
    ['missile-middle-' + side]: part(label + ' middle missile', [wing], eye),
    ['missile-outer-' + side]: part(label + ' outer missile', [wing], eye),
  };
}

export const parts = {
  ...fuselage,
  ...nose,
  ...wing('l', 'Port', 1),
  ...wing('r', 'Starboard', -1),
  probe: part('Wingtip probe', ['wingtip-r'], starboard, metal),
  ...tail,
  ...gear('l', 'Port', port),
  ...gear('r', 'Starboard', starboard),
  'tail-strut': part('Tailwheel strut', ['tail-cone'], port, metal),
  'tail-hub': part('Tailwheel hub and fork', ['tail-strut'], starboard),
  'tail-tyre': part('Tailwheel tyre', ['tail-hub'], port, tyre),
  ...underwing('l', 'Port', 1),
  ...underwing('r', 'Starboard', -1),
};
