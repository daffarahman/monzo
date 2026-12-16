import {
  above, amber, black, charcoal, chassis, clear, frame, front, left, part, rear, red, right, sides, silver, wheels,
} from '../nissan-parts.js';

const blue = { defaultColor: '#1168c6', finish: 'metallic' };
const blueFrame = { ...blue, fitAcrossGaps: true };
const alloy = { defaultColor: '#969ea6', fitAcrossGaps: true };
const mesh = { ...charcoal, fitAcrossGaps: true };
const ring = { ...red, fitAcrossGaps: true };
// This exterior model has no cabin behind the smoked windows.
const glass = { defaultColor: '#273745', defaultOpacity: 0.98 };

const body = {
  ...chassis,
  silencer: part('Exhaust silencer', ['underbody'], [6, -4, -8], black),
  tailpipe: part('Tailpipe', ['silencer'], [6, 2, -8], alloy),
  ...sides((s, label, eye) => ({
    ['quarter-' + s]: part(label + ' rear quarter panel', ['arch-r' + s], eye, blue),
    ['skirt-' + s]: part(label + ' side skirt', ['quarter-' + s], eye, blue),
    ['extension-' + s]: part(label + ' skirt extension', ['skirt-' + s, 'arch-f' + s], eye, blue),
    ['wing-' + s]: part(label + ' front wing and roof rail', ['arch-f' + s, 'quarter-' + s], eye, blueFrame),
    ['repeater-' + s]: part(label + ' side repeater', ['wing-' + s], eye, amber),
    ['door-' + s]: part(label + ' door', ['wing-' + s, 'skirt-' + s], eye, blue),
    ['handle-' + s]: part(label + ' door handle', ['door-' + s], eye, blue),
  })),
  'fuel-trim': part('Fuel filler surround', ['quarter-r'], right, frame),
  roof: part('Roof panel', ['wing-l', 'wing-r'], above, blue),
  bonnet: part('Bonnet', ['wing-l', 'wing-r'], above, blue),
  boot: part('Boot lid', ['quarter-l', 'quarter-r'], [4, 7, -8], blue),
};

const glazing = {
  ...sides((s, label, eye, nose, tail) => ({
    ['surround-' + s]: part(label + ' side window frame', ['door-' + s, 'roof'], eye, frame),
    ['door-glass-' + s]: part(label + ' door glass', ['surround-' + s], eye, glass),
    ['quarter-glass-' + s]: part(label + ' rear quarter glass', ['surround-' + s], eye, glass),
    ['mirror-mount-' + s]: part(label + ' mirror mount', ['surround-' + s], eye, blue),
    ['mirror-' + s]: part(label + ' mirror housing', ['mirror-mount-' + s], nose, blue),
    ['mirror-glass-' + s]: part(label + ' mirror glass', ['mirror-' + s], tail, silver),
  })),
  'front-seal': part('Windscreen seal', ['bonnet', 'roof'], front, frame),
  windscreen: part('Windscreen', ['front-seal'], front, glass),
  'rear-seal': part('Rear window seal', ['roof', 'boot'], rear, frame),
  'rear-glass': part('Rear window', ['rear-seal'], [2, 5, -9], glass),
};

const nose = {
  'front-bumper': part('Front bumper', ['wing-l', 'wing-r'], front, blueFrame),
  lip: part('Front spoiler lip', ['front-bumper'], [4, 5, 9], black),
  surround: part('Grille surround', ['front-bumper', 'bonnet'], front, blueFrame),
  'grille-duct': part('Grille duct', ['surround'], front, black),
  grille: part('Upper honeycomb grille', ['grille-duct'], front, mesh),
  intake: part('Centre air intake', ['front-bumper'], front, black),
  'intake-mesh': part('Centre intake mesh', ['intake'], front, mesh),
  ...sides((s, label, eye, view) => ({
    ['vent-' + s]: part(label + ' brake duct', ['front-bumper'], view, black),
    ['vent-mesh-' + s]: part(label + ' duct mesh', ['vent-' + s], view, mesh),
    ['indicator-' + s]: part(label + ' front indicator', ['front-bumper'], view, amber),
    ['bezel-' + s]: part(label + ' headlamp bezel', ['front-bumper', 'wing-' + s], view, blueFrame),
    ['headlamp-' + s]: part(label + ' headlamp housing', ['bezel-' + s], view, black),
    ['projector-' + s]: part(label + ' headlamp barrels', ['headlamp-' + s], view, mesh),
    ['reflector-' + s]: part(label + ' headlamp reflectors', ['projector-' + s], view, silver),
    ['lens-' + s]: part(label + ' headlamp lens', ['reflector-' + s], view, clear),
  })),
  'front-badge': part('Front badge backing', ['grille'], front, black),
  'front-gtr': part('Front GT-R emblem', ['front-badge'], front, silver),
  'front-r': part('Front R insert', ['front-gtr'], front, red),
};

const tail = {
  'rear-bumper': part('Rear bumper', ['quarter-l', 'quarter-r'], rear, blue),
  'tail-panel': part('Rear panel backing', ['boot', 'rear-bumper'], rear, black),
  ...sides((s, label, eye, nose, view) => ({
    ['valance-' + s]: part(label + ' rear valance', ['rear-bumper'], view, blue),
    ['reverse-' + s]: part(label + ' reversing light', ['rear-bumper'], view, silver),
    ['lamp-panel-' + s]: part(label + ' tail light panel', ['tail-panel', 'quarter-' + s], view, blueFrame),
    ['inner-ring-' + s]: part(label + ' inner tail light ring', ['lamp-panel-' + s], view, ring),
    ['inner-lamp-' + s]: part(label + ' rear indicator', ['inner-ring-' + s], view, amber),
    ['outer-ring-' + s]: part(label + ' outer tail light ring', ['lamp-panel-' + s], view, ring),
    ['outer-lamp-' + s]: part(label + ' outer tail light centre', ['outer-ring-' + s], view, { defaultColor: '#921325' }),
  })),
  'stop-light': part('Centre brake light', ['boot'], rear, red),
  nissan: part('Nissan badge', ['boot'], rear, silver),
  'rear-badge': part('Rear badge backing', ['boot'], rear, black),
  'rear-gtr': part('Rear GT-R emblem', ['rear-badge'], rear, silver),
  'rear-r': part('Rear R insert', ['rear-gtr'], rear, red),
  'support-l': part('Left spoiler support', ['boot'], left, blue),
  'support-r': part('Right spoiler support', ['boot'], right, blue),
  spoiler: part('Rear wing', ['support-l', 'support-r'], [4, 5, -9], blue),
  'endplate-l': part('Left wing endplate', ['spoiler'], left, blue),
  'endplate-r': part('Right wing endplate', ['spoiler'], right, blue),
  blade: part('Rear wing blade', ['endplate-l', 'endplate-r'], [4, 5, -9], charcoal),
};

function wheel(id, label, eye) {
  return {
    ['backing-' + id]: part(label + ' wheel backing', ['arch-' + id], eye, black),
    ['barrel-' + id]: part(label + ' wheel barrel', ['backing-' + id], eye, charcoal),
    ['tyre-' + id]: part(label + ' tyre', ['barrel-' + id], eye, frame),
    ['rim-' + id]: part(label + ' outer rim', ['tyre-' + id], eye, alloy),
    ['spokes-' + id]: part(label + ' wheel spokes', ['rim-' + id], eye, alloy),
    ['hub-' + id]: part(label + ' hub ring', ['spokes-' + id], eye, alloy),
    ['cap-' + id]: part(label + ' centre cap', ['hub-' + id], eye, silver),
  };
}

export const parts = { ...body, ...glazing, ...nose, ...tail, ...wheels(wheel) };
