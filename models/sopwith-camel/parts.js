const port = [9, 3, 4];
const starboard = [-9, 3, 4];
const above = [2, 10, 5];
const front = [2, 2, 9];

function part(name, needs, thumbnailEye) {
  return { name, needs, thumbnailEye };
}

const fuselage = {
  'shell-l': part('Port fuselage panel', [], port),
  belly: part('Fuselage floor', ['shell-l'], above),
  cockpit: part('Cockpit insert', ['belly'], above),
  'shell-r': part('Starboard fuselage panel', ['cockpit'], starboard),
  decking: part('Rear fuselage decking', ['shell-r'], above),
  'lower-nose': part('Lower nose panel', ['shell-r'], [3, -6, 7]),
  'nose-l': part('Port nose panel', ['lower-nose'], port),
  'nose-r': part('Starboard nose panel', ['lower-nose'], starboard),
  'hatch-l': part('Port access hatch', ['nose-l'], port),
  'hatch-r': part('Starboard access hatch', ['nose-r'], starboard),
  'upper-nose': part('Upper nose panel', ['nose-l', 'nose-r'], above),
};

const tail = {
  tailplane: part('Tailplane', ['decking'], above),
  fin: part('Vertical fin', ['tailplane'], port),
  rudder: part('Rudder', ['fin'], port),
  'elevator-l': part('Port elevator', ['tailplane'], above),
  'elevator-r': part('Starboard elevator', ['tailplane'], above),
  'tail-brace-l': part('Port tail bracing', ['fin'], front),
  'tail-brace-r': part('Starboard tail bracing', ['fin'], front),
  'elevator-cables': part('Elevator cables', ['elevator-l', 'elevator-r'], above),
};

const engine = {
  engine: part('Rotary engine', ['upper-nose'], front),
  'engine-fittings': part('Engine fittings', ['engine'], front),
  'prop-hub': part('Propeller hub and shaft', ['engine-fittings']),
  cowling: part('Engine cowling', ['prop-hub']),
  propeller: part('Two-blade propeller', ['cowling'], front),
};

function lowerWing(side, label, outside) {
  const wing = 'lower-wing-' + side;
  return {
    [wing]: part(label + ' lower wing', ['nose-' + side], above),
    ['lower-aileron-' + side]: part(label + ' lower aileron', [wing], [2, -8, 5]),
    ['front-strut-' + side]: part(label + ' front interplane strut', [wing], outside),
    ['rear-strut-' + side]: part(label + ' rear interplane strut', [wing], outside),
    ['front-cabane-' + side]: part(label + ' front cabane strut', ['upper-nose'], front),
    ['rear-cabane-' + side]: part(label + ' rear cabane strut', ['decking'], front),
  };
}

const centre = {
  'centre-wing': part('Upper wing centre section',
    ['front-cabane-l', 'front-cabane-r', 'rear-cabane-l', 'rear-cabane-r'], above),
  'centre-brace': part('Centre cross bracing', ['centre-wing'], front),
  'cabane-brace-l': part('Port cabane bracing', ['centre-wing'], port),
  'cabane-brace-r': part('Starboard cabane bracing', ['centre-wing'], starboard),
};

function upperWing(side, label, outside) {
  const wing = 'upper-wing-' + side;
  return {
    [wing]: part(label + ' upper wing', ['centre-wing', 'front-strut-' + side, 'rear-strut-' + side], above),
    ['upper-aileron-' + side]: part(label + ' upper aileron', [wing], above),
    ['strut-brace-' + side]: part(label + ' interplane bracing', [wing], outside),
    ['front-wires-' + side]: part(label + ' forward wing rigging', [wing], front),
    ['rear-wires-' + side]: part(label + ' aft wing rigging', [wing], front),
  };
}

function wheel(side, label, outside) {
  const hub = 'hub-' + side;
  const tyre = 'tyre-' + side;
  return {
    [hub]: part(label + ' inner wheel hub', ['axle'], outside),
    [tyre]: part(label + ' tyre', [hub], outside),
    ['rim-' + side]: part(label + ' outer wheel cover', [tyre], outside),
  };
}

export const parts = {
  ...fuselage,
  ...tail,
  ...engine,
  ...lowerWing('l', 'Port', port),
  ...lowerWing('r', 'Starboard', starboard),
  ...centre,
  ...upperWing('l', 'Port', port),
  ...upperWing('r', 'Starboard', starboard),
  'gear-l': part('Port landing gear strut', ['lower-nose'], port),
  'gear-r': part('Starboard landing gear strut', ['lower-nose'], starboard),
  axle: part('Wheel axle', ['gear-l', 'gear-r']),
  'gear-brace': part('Landing gear bracing', ['axle'], front),
  ...wheel('l', 'Port', port),
  ...wheel('r', 'Starboard', starboard),
};
