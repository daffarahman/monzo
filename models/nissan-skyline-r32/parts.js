const front = [2, 3, 10];
const rear = [2, 3, -10];
const above = [3, 10, 5];
const left = [10, 3, 3];
const right = [-10, 3, 3];

const black = { defaultColor: '#292c31' };
const charcoal = { defaultColor: '#484b50' };
// Keep the source glass translucent so the cabin and reflectors stay visible.
const windowGlass = { defaultColor: '#344b5c', defaultOpacity: 0.33 };
const clearLens = { defaultColor: '#e0ecf1', defaultOpacity: 0.33 };
const amberLens = { defaultColor: '#ff830c', defaultOpacity: 0.25 };
const redLens = { defaultColor: '#ce2025', defaultOpacity: 0.25 };

function part(name, needs, thumbnailEye, finish) {
  return { name, needs, thumbnailEye, ...finish };
}

const chassis = {
  underbody: part('Underbody', [], [8, -9, 3], black),
  'arch-fl': part('Front left wheel well', ['underbody'], left, black),
  'arch-fr': part('Front right wheel well', ['underbody'], right, black),
  'arch-rl': part('Rear left wheel well', ['underbody'], left, black),
  'arch-rr': part('Rear right wheel well', ['underbody'], right, black),
  silencer: part('Exhaust silencer', ['underbody'], [6, -4, -8]),
  tailpipe: part('Tailpipe', ['silencer'], [7, 3, -6]),
};

const cabin = {
  floor: part('Cabin floor and rear bulkhead', ['underbody'], above, charcoal),
  shelf: part('Rear parcel shelf', ['floor'], above, charcoal),
  'speaker-l': part('Left rear speaker', ['shelf'], above, black),
  'speaker-r': part('Right rear speaker', ['shelf'], above, black),
  bench: part('Rear bench seat', ['floor'], front, charcoal),
  dashboard: part('Dashboard', ['floor'], rear, charcoal),
  instruments: part('Instrument binnacle', ['dashboard'], rear, black),
  column: part('Steering column', ['instruments'], right, black),
  wheel: part('Steering wheel', ['column'], rear, black),
  'seat-l': part('Front passenger seat', ['floor'], [6, 5, 8], charcoal),
  'seat-r': part('Driver’s seat', ['floor'], [-6, 5, 8], charcoal),
  'trim-l': part('Left rear cabin trim', ['shelf'], right, charcoal),
  'trim-r': part('Right rear cabin trim', ['shelf'], left, charcoal),
  'card-l': part('Left door card', ['dashboard'], right, charcoal),
  'card-r': part('Right door card', ['dashboard'], left, charcoal),
  headlining: part('Headlining', ['trim-l', 'trim-r', 'wheel', 'seat-l', 'seat-r', 'bench'], [3, -10, 5], charcoal),
};

function bodySide(side, label, eye) {
  const quarter = 'quarter-' + side;
  const wing = 'wing-' + side;
  const door = 'door-' + side;
  const sill = 'sill-' + side;
  return {
    [quarter]: part(label + ' rear quarter panel', ['arch-r' + side, 'trim-' + side], eye),
    [wing]: part(label + ' front wing', ['arch-f' + side], eye),
    [sill]: part(label + ' sill', [quarter, wing], eye),
    ['skirt-' + side]: part(label + ' side skirt', [sill], eye),
    [door]: part(label + ' door', [sill, 'card-' + side], eye),
    ['handle-' + side]: part(label + ' door handle and lock', [door], eye),
    ['badge-' + side]: part(label + ' GT badge', [wing], eye),
    ['rail-' + side]: part(label + ' roof rail and front pillar', [quarter, wing, 'headlining'], eye),
  };
}

const body = {
  ...bodySide('l', 'Left', left),
  ...bodySide('r', 'Right', right),
  'fuel-flap': part('Fuel filler flap', ['quarter-r'], right),
  roof: part('Roof panel', ['rail-l', 'rail-r'], above),
  bonnet: part('Bonnet', ['wing-l', 'wing-r', 'dashboard'], above),
  boot: part('Boot lid', ['quarter-l', 'quarter-r'], [4, 7, -8]),
};

function frontLights(side, label) {
  const eye = [side === 'l' ? 5 : -5, 2, 9];
  const housing = 'headlamp-' + side;
  const reflector = 'reflector-' + side;
  const indicator = 'front-indicator-' + side;
  return {
    [housing]: part(label + ' headlamp housing', ['front-bumper', 'wing-' + side], eye, black),
    [reflector]: part(label + ' headlamp reflectors', [housing], eye),
    ['headlight-glass-' + side]: part(label + ' headlamp lens', [reflector], eye, clearLens),
    [indicator]: part(label + ' front indicator housing', [housing], eye),
    ['front-lens-' + side]: part(label + ' front indicator lens', [indicator], eye, amberLens),
  };
}

const nose = {
  'front-bumper': part('Front bumper', ['wing-l', 'wing-r'], front),
  intake: part('Centre air intake', ['front-bumper'], front, black),
  'vent-l': part('Left bumper vents', ['front-bumper'], [6, 2, 9], black),
  'vent-r': part('Right bumper vents', ['front-bumper'], [-6, 2, 9], black),
  lip: part('Front spoiler lip', ['front-bumper'], [4, 5, 9], black),
  'grille-backing': part('Grille backing', ['front-bumper'], front, black),
  grille: part('Radiator grille', ['grille-backing', 'bonnet'], front),
  'front-plate': part('Front number plate', ['intake'], front),
  ...frontLights('l', 'Left'),
  ...frontLights('r', 'Right'),
};

function rearLights(side, label) {
  const panel = 'lamp-panel-' + side;
  const inner = 'inner-lamp-' + side;
  const outer = 'outer-lamp-' + side;
  return {
    [panel]: part(label + ' tail light panel', ['tail-panel', 'quarter-' + side], rear),
    [inner]: part(label + ' inner tail light reflector', [panel], rear),
    ['inner-lens-' + side]: part(label + ' inner tail light lens', [inner], rear, redLens),
    [outer]: part(label + ' outer tail light reflector', [panel], rear),
    ['outer-lens-' + side]: part(label + ' outer tail light lens', [outer], rear, redLens),
    ['rear-indicator-' + side]: part(label + ' rear indicator lens', [panel], rear, amberLens),
    ['reverse-' + side]: part(label + ' reversing light', ['rear-bumper'], rear),
  };
}

const tail = {
  'rear-bumper': part('Rear bumper', ['quarter-l', 'quarter-r'], rear),
  valance: part('Rear lower valance', ['rear-bumper'], [4, -4, -9]),
  'rear-plate': part('Rear number plate', ['rear-bumper'], rear),
  'tail-panel': part('Rear centre panel', ['rear-bumper', 'boot'], rear),
  ...rearLights('l', 'Left'),
  ...rearLights('r', 'Right'),
  skyline: part('Skyline lettering', ['tail-panel'], rear),
  nissan: part('Nissan badge', ['boot'], rear),
  gtr: part('GT-R badge', ['boot'], rear),
  'support-l': part('Left spoiler support', ['boot'], left),
  'support-r': part('Right spoiler support', ['boot'], right),
  spoiler: part('Rear spoiler', ['support-l', 'support-r'], [5, 5, -9]),
};

function windows(side, label, eye) {
  const surround = 'surround-' + side;
  const mount = 'mirror-mount-' + side;
  const mirror = 'mirror-' + side;
  return {
    [surround]: part(label + ' side window frame', ['door-' + side, 'rail-' + side], eye, black),
    ['quarter-glass-' + side]: part(label + ' rear quarter glass', [surround], eye, windowGlass),
    ['door-glass-' + side]: part(label + ' door glass', [surround], eye, windowGlass),
    [mount]: part(label + ' mirror mount', [surround], eye, black),
    [mirror]: part(label + ' mirror housing', [mount], eye),
    ['mirror-glass-' + side]: part(label + ' mirror glass', [mirror], rear),
  };
}

const glazing = {
  ...windows('l', 'Left', left),
  ...windows('r', 'Right', right),
  scuttle: part('Windscreen scuttle', ['bonnet'], above, black),
  'front-seal': part('Windscreen seal', ['scuttle', 'roof'], front, black),
  windscreen: part('Windscreen', ['front-seal'], front, windowGlass),
  'wiper-l': part('Left windscreen wiper', ['windscreen'], above, black),
  'wiper-r': part('Right windscreen wiper', ['windscreen'], above, black),
  'rear-seal': part('Rear window seal', ['roof', 'boot'], rear, black),
  'rear-glass': part('Rear window', ['rear-seal', 'speaker-l', 'speaker-r'], [2, 5, -9], windowGlass),
  'rear-wiper': part('Rear window wiper', ['rear-glass'], [2, 5, -9], black),
};

function wheel(corner, label, eye) {
  const disc = 'disc-' + corner;
  const caliper = 'caliper-' + corner;
  const tyre = 'tyre-' + corner;
  const rim = 'rim-' + corner;
  const spokes = 'spokes-' + corner;
  return {
    [disc]: part(label + ' brake disc', ['arch-' + corner], eye),
    [caliper]: part(label + ' brake caliper', [disc], eye),
    [tyre]: part(label + ' tyre', [caliper], eye, black),
    [rim]: part(label + ' outer rim', [tyre], eye),
    [spokes]: part(label + ' wheel spokes', [rim], eye),
    ['nuts-' + corner]: part(label + ' wheel nuts', [spokes], eye),
    ['cap-' + corner]: part(label + ' centre cap', [spokes], eye),
  };
}

export const parts = {
  ...chassis,
  ...cabin,
  ...body,
  ...nose,
  ...tail,
  ...glazing,
  ...wheel('fl', 'Front left', left),
  ...wheel('fr', 'Front right', right),
  ...wheel('rl', 'Rear left', left),
  ...wheel('rr', 'Rear right', right),
};
