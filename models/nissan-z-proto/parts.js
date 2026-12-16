import {
  above, black, charcoal, chassis, clear, frame, front, part, rear, red, right, sides, silver, wheels,
} from '../nissan-parts.js';

const yellow = { defaultColor: '#ffdf12', finish: 'metallic' };
const glass = { defaultColor: '#314857', defaultOpacity: 0.73 };
const alloy = { defaultColor: '#636970', fitAcrossGaps: true };
const white = { defaultColor: '#f5faff' };

const base = {
  ...chassis,
  ...sides((s, label, eye, nose, tail) => ({
    ['exhaust-' + s]: part(label + ' exhaust pipe', ['underbody'], tail, black),
    ['tip-' + s]: part(label + ' exhaust tip', ['exhaust-' + s], tail, { ...silver, fitAcrossGaps: true }),
  })),
  cabin: part('Cabin shelf', ['underbody'], above, black),
  'seat-l': part('Left seat back', ['cabin'], [5, 4, 8], charcoal),
  'seat-r': part('Right seat back', ['cabin'], [-5, 4, 8], charcoal),
};

const body = {
  ...sides((s, label, eye) => ({
    ['quarter-' + s]: part(label + ' rear quarter and sill', ['arch-r' + s], eye, yellow),
    ['skirt-' + s]: part(label + ' side skirt', ['quarter-' + s], eye, black),
    ['wing-' + s]: part(label + ' front wing', ['arch-f' + s], eye, yellow),
    ['door-' + s]: part(label + ' door', ['quarter-' + s, 'wing-' + s], eye, yellow),
    ['handle-' + s]: part(label + ' door handle', ['door-' + s], eye, silver),
  })),
  'fuel-trim': part('Fuel filler surround', ['quarter-r'], right, frame),
  bonnet: part('Bonnet', ['wing-l', 'wing-r'], above, yellow),
  pillars: part('Roof pillars and hatch surround', ['quarter-l', 'quarter-r', 'seat-l', 'seat-r'], [6, 6, -6], frame),
  roof: part('Roof panel', ['pillars'], above, black),
  ...sides((s, label, eye, nose, tail) => ({
    ['surround-' + s]: part(label + ' side window frame', ['pillars', 'door-' + s], eye, frame),
    ['roof-rail-' + s]: part(label + ' roof rail', ['roof', 'surround-' + s], eye, silver),
    ['badge-base-' + s]: part(label + ' pillar badge backing', ['quarter-' + s], eye, black),
    ['z-badge-' + s]: part(label + ' Z badge', ['badge-base-' + s], eye, silver),
    ['quarter-glass-' + s]: part(label + ' quarter glass', ['surround-' + s], eye, glass),
    ['door-glass-' + s]: part(label + ' door glass', ['surround-' + s], eye, glass),
    ['mirror-mount-' + s]: part(label + ' mirror mount', ['surround-' + s], eye, black),
    ['mirror-' + s]: part(label + ' mirror housing', ['mirror-mount-' + s], nose, black),
    ['mirror-strip-' + s]: part(label + ' mirror strip', ['mirror-' + s], eye, silver),
    ['mirror-glass-' + s]: part(label + ' mirror glass', ['mirror-' + s], tail, silver),
  })),
  scuttle: part('Windscreen scuttle', ['bonnet', 'pillars'], above, black),
  windscreen: part('Windscreen', ['scuttle', 'roof'], front, glass),
  hatch: part('Rear hatch panel', ['pillars', 'roof'], [3, 7, -8], yellow),
  'rear-glass': part('Hatch glass', ['hatch'], [2, 6, -9], glass),
  fairlady: part('Fairlady Z script', ['hatch'], [-3, 9, -5], frame),
};

const nose = {
  'front-bumper': part('Front bumper', ['wing-l', 'wing-r'], front, { ...yellow, fitAcrossGaps: true }),
  lip: part('Front spoiler lip', ['front-bumper'], [4, 5, 9], black),
  intake: part('Air intake backing', ['front-bumper'], front, black),
  bar: part('Grille crossbar', ['intake'], front, charcoal),
  ...sides((s, label, eye, view) => ({
    ['grille-' + s]: part(label + ' grille insert', ['bar'], view, { ...charcoal, fitAcrossGaps: true }),
    ['duct-' + s]: part(label + ' lower intake', ['bar'], view, charcoal),
    ['headlamp-' + s]: part(label + ' headlamp housing', ['wing-' + s, 'front-bumper'], view, black),
    ['projector-' + s]: part(label + ' headlamp projectors', ['headlamp-' + s], view, alloy),
    ['running-light-' + s]: part(label + ' running lights', ['headlamp-' + s], view, { ...white, fitAcrossGaps: true }),
    ['lens-' + s]: part(label + ' headlamp lens', ['projector-' + s, 'running-light-' + s], view, clear),
  })),
  'front-badge': part('Front badge backing', ['front-bumper'], [2, 7, 9], black),
  'front-lettering': part('Front Nissan emblem', ['front-badge'], [2, 7, 9], white),
};

const tail = {
  'rear-bumper': part('Rear bumper', ['quarter-l', 'quarter-r'], rear, yellow),
  valance: part('Rear valance', ['rear-bumper'], rear, black),
  diffuser: part('Rear diffuser', ['valance'], [4, -4, -9], black),
  'tail-panel': part('Rear light panel', ['rear-bumper', 'hatch'], rear, black),
  ...sides((s, label, eye, nose, view) => ({
    ['fin-' + s]: part(label + ' diffuser extension', ['diffuser'], view, black),
    ['tail-housing-' + s]: part(label + ' tail light housing', ['tail-panel'], view, black),
    ['upper-lamp-' + s]: part(label + ' upper tail light', ['tail-housing-' + s], view, red),
    ['lower-lamp-' + s]: part(label + ' lower tail light', ['tail-housing-' + s], view, red),
    ['rear-lens-' + s]: part(label + ' smoked tail light lens', ['upper-lamp-' + s, 'lower-lamp-' + s], view,
      { ...black, defaultOpacity: 0.18 }),
  })),
  'rear-badge': part('Rear badge backing', ['tail-panel'], rear, black),
  'rear-lettering': part('Rear Nissan emblem', ['rear-badge'], rear, white),
};

function wheel(id, label, eye) {
  return {
    ['disc-' + id]: part(label + ' brake disc', ['arch-' + id], eye, { defaultColor: '#85898e' }),
    ['caliper-' + id]: part(label + ' brake caliper', ['disc-' + id], eye, red),
    ['tyre-' + id]: part(label + ' tyre', ['caliper-' + id], eye, frame),
    ['rim-' + id]: part(label + ' wheel rim', ['tyre-' + id], eye, alloy),
    ['hub-' + id]: part(label + ' hub', ['rim-' + id], eye, alloy),
    ['nuts-' + id]: part(label + ' wheel nuts', ['hub-' + id], eye, { ...silver, fitAcrossGaps: true }),
    ['spokes-' + id]: part(label + ' wheel spokes', ['hub-' + id], eye, alloy),
    ['cap-' + id]: part(label + ' centre cap', ['spokes-' + id], eye, silver),
  };
}

export const parts = { ...base, ...body, ...nose, ...tail, ...wheels(wheel) };
