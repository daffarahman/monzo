const port = [9, 3, 4];
const starboard = [-9, 3, 4];
const underside = [-2, -8, 4];
const above = [3, 9, 6];

function part(name, needs, thumbnailEye) {
  return { name, needs, thumbnailEye };
}

const fuselage = {
  'shell-l': part('Port fuselage half', [], port),
  'shell-r': part('Starboard fuselage half', ['shell-l'], starboard),
  'aft-r': part('Starboard aft fuselage', ['shell-r'], starboard),
  'aft-l': part('Port aft fuselage', ['shell-l'], port),
  belly: part('Fuselage belly panel', ['aft-l', 'aft-r'], [8, 10, 1]),
};

const canopy = {
  'windscreen-frame': part('Windscreen frame', ['shell-l', 'shell-r']),
  windscreen: part('Windscreen', ['windscreen-frame']),
  'rear-frame': part('Rear canopy frame', ['aft-l', 'aft-r']),
  'quarter-l': part('Port rear window', ['rear-frame'], port),
  'quarter-r': part('Starboard rear window', ['rear-frame'], starboard),
  'canopy-frame': part('Sliding canopy frame', ['windscreen-frame', 'rear-frame']),
  'front-glass-l': part('Port forward canopy pane', ['canopy-frame'], port),
  'front-glass-r': part('Starboard forward canopy pane', ['canopy-frame'], starboard),
  'roof-front': part('Forward roof pane', ['canopy-frame'], above),
  'rear-glass-l': part('Port aft canopy pane', ['canopy-frame'], port),
  'rear-glass-r': part('Starboard aft canopy pane', ['canopy-frame'], starboard),
  'roof-rear': part('Aft roof pane', ['canopy-frame'], above),
};

const nose = {
  chin: part('Lower cowling', ['belly']),
  'intake-duct': part('Chin intake duct', ['chin']),
  'intake-divider': part('Intake divider', ['intake-duct']),
  'cowl-flaps': part('Cowl flaps', ['chin'], [2, 5, -9]),
  'cowl-l': part('Port cowling panel', ['chin'], port),
  'cowl-r': part('Starboard cowling panel', ['chin'], starboard),
  'exhaust-l': part('Port exhaust stacks', ['cowl-l'], port),
  'exhaust-r': part('Starboard exhaust stacks', ['cowl-r'], starboard),
  'upper-cowl': part('Upper cowling', ['cowl-l', 'cowl-r'], above),
  scoop: part('Upper air scoop', ['upper-cowl']),
  'nose-ring': part('Nose ring', ['scoop', 'intake-divider']),
  'spinner-plate': part('Propeller backplate', ['nose-ring']),
  spinner: part('Propeller spinner', ['spinner-plate']),
  'blade-l': part('Port propeller blade', ['spinner'], [1, 2, 9]),
  'blade-r': part('Starboard propeller blade', ['spinner'], [-1, 2, 9]),
  'blade-bottom': part('Lower propeller blade', ['spinner'], [1, 2, 9]),
};

function wing(side, label) {
  const lower = 'lower-wing-' + side;
  const upper = 'upper-wing-' + side;
  const well = 'wheel-well-' + side;
  return {
    [lower]: part(label + ' lower wing', ['belly'], [-1, 10, -4]),
    [well]: part(label + ' wheel well', [lower], underside),
    [upper]: part(label + ' upper wing', [well], above),
    ['wingtip-' + side]: part(label + ' wingtip', [upper], above),
    ['aileron-' + side]: part(label + ' aileron', [upper], above),
    ['flap-bay-' + side]: part(label + ' flap recess', [upper], underside),
    ['flap-' + side]: part(label + ' split flap', ['flap-bay-' + side], [1, 6, -9]),
  };
}

const tail = {
  'tail-cone': part('Tail cone and wheel well', ['aft-l', 'aft-r'], port),
  fin: part('Vertical fin', ['tail-cone'], port),
  rudder: part('Rudder', ['fin'], port),
  'stabilizer-l': part('Port stabilizer', ['tail-cone'], above),
  'elevator-l': part('Port elevator', ['stabilizer-l'], above),
  'stabilizer-r': part('Starboard stabilizer', ['tail-cone'], above),
  'elevator-r': part('Starboard elevator', ['stabilizer-r'], above),
};

function landingGear(side, label, outside) {
  const strut = 'strut-' + side;
  const leg = 'leg-' + side;
  const hub = 'hub-' + side;
  const tyre = 'tyre-' + side;
  return {
    [strut]: part(label + ' upper landing strut', ['wheel-well-' + side]),
    [leg]: part(label + ' lower landing leg', [strut]),
    ['links-' + side]: part(label + ' scissor links', [leg], outside),
    [hub]: part(label + ' inner wheel hub', [leg], outside),
    [tyre]: part(label + ' tyre', [hub], outside),
    ['rim-' + side]: part(label + ' outer rim and bolts', [tyre], outside),
  };
}

export const parts = {
  ...fuselage,
  ...canopy,
  ...nose,
  ...wing('l', 'Port'),
  ...wing('r', 'Starboard'),
  ...tail,
  ...landingGear('l', 'Port', port),
  ...landingGear('r', 'Starboard', starboard),
  'tail-strut': part('Tailwheel strut and links', ['tail-cone']),
  'tail-fork': part('Tailwheel fork', ['tail-strut']),
  'tail-hub': part('Tailwheel hub', ['tail-fork'], port),
  'tail-tyre': part('Tailwheel tyre', ['tail-hub'], port),
  'tail-door-l': part('Port tailwheel door', ['tail-cone'], port),
  'tail-door-r': part('Starboard tailwheel door', ['tail-cone'], starboard),
};
