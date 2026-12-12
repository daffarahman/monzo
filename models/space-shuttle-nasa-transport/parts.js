const above = [2, 10, 5];
const below = [2, -10, 5];
const rear = [4, 3, -9];
const port = [9, 3, 4];
const sides = [
  ['l', 'Port', port],
  ['r', 'Starboard', [-9, 3, 4]],
];

export const parts = {};
function part(id, name, previousPart, needs, thumbnailEye) {
  parts[id] = { name, previousPart, needs, thumbnailEye };
}

function cockpit(prefix, side, label, parent, old, eye) {
  const frame = prefix + '-frame-' + side;
  part(frame, label + ' window frame', old, [parent], eye);
  const panes = prefix === 'carrier'
    ? ['windscreen', 'side window', 'rear window']
    : ['windscreen', 'corner window', 'side window'];
  panes.forEach((pane, i) => {
    const id = prefix + '-window-' + side + '-' + (i + 1);
    part(id, label + ' ' + pane, old, [frame], i === 0 ? [eye[0] / 3, 6, 9] : eye);
    parts[id].defaultColor = '#344b5c';
  });
}

const shells = ['carrier-shell-l', 'carrier-shell-r'];
const tail = ['carrier-aft-l', 'carrier-aft-r'];
const belly = ['carrier-belly-l', 'carrier-belly-r'];
for (const [side, label, eye] of sides) {
  const shell = 'carrier-shell-' + side;
  part(shell, label + ' centre fuselage', shell, side === 'l' ? [] : [shells[0]], eye);
}
for (const [side, label, eye] of sides) {
  const shell = 'carrier-shell-' + side;
  const forward = 'carrier-forward-' + side;
  const deck = 'carrier-deck-' + side;
  part('carrier-belly-' + side, label + ' belly fairing', shell, [shell], below);
  part('carrier-aft-' + side, label + ' aft fuselage', shell, [shell], eye);
  part(forward, label + ' forward fuselage', shell, [shell], eye);
  part('carrier-radome-' + side, label + ' nose cone', shell, [forward], eye);
  part(deck, label + ' upper deck', shell, [forward], eye);
  cockpit('carrier', side, label + ' cockpit', deck, shell, eye);
}

for (const [side, label, eye] of sides) {
  const inner = 'carrier-wing-' + side;
  const outer = 'carrier-outer-' + side;
  part(inner, label + ' inner wing', inner, shells, above);
  part(outer, label + ' outer wing', inner, [inner], above);
  part('carrier-tip-' + side, label + ' wingtip', inner, [outer], above);
  part('aileron-' + side, label + ' aileron', inner, [outer], above);
  for (const [station, name, wing] of [['in', 'inner', inner], ['out', 'outer', outer]]) {
    const position = side + '-' + station;
    const prefix = label + ' ' + name;
    const flap = 'flap-' + position;
    part(flap, prefix + ' flap', inner, [wing], above);
    part('fairings-' + position, prefix + ' flap fairings', inner, [flap], below);
    const engine = 'engine-' + position;
    part('pylon-' + position, prefix + ' engine pylon', engine, [wing], eye);
    part(engine, prefix + ' nacelle', engine, ['pylon-' + position], eye);
    part('fan-' + position, prefix + ' fan and spinner', engine, [engine], [2, 2, 9]);
    part('exhaust-' + position, prefix + ' engine exhaust', engine, [engine], rear);
  }
}

part('carrier-fin', 'Carrier tail fin', 'carrier-fin', tail, port);
part('carrier-rudder', 'Carrier rudder', 'carrier-fin', ['carrier-fin'], port);
for (const [side, label] of sides) {
  const stabilizer = 'stabilizer-' + side;
  part(stabilizer, label + ' stabilizer', stabilizer, tail, above);
  part('elevator-' + side, label + ' elevator', stabilizer, [stabilizer], above);
}

part('gear-nose', 'Nose gear strut', 'gear-nose', ['carrier-forward-l', 'carrier-forward-r']);
part('axle-nose', 'Nose axle and hubs', 'gear-nose', ['gear-nose']);
for (const [side, label, eye] of sides) {
  part('tyre-nose-' + side, label + ' nose tyre', 'gear-nose', ['axle-nose'], eye);
}
for (const [side, label, eye] of sides) {
  const old = 'gear-' + side;
  for (const location of ['body', 'wing']) {
    const leg = location + '-' + side;
    const prefix = label + ' ' + location + ' gear';
    part('strut-' + leg, prefix + ' strut', old, belly, eye);
    part('bogie-' + leg, prefix + ' bogie and hubs', old, ['strut-' + leg]);
    for (const axle of ['front', 'rear']) {
      for (const wheel of ['inner', 'outer']) {
        part('tyre-' + leg + '-' + axle + '-' + wheel, prefix + ' ' + axle + ' ' + wheel + ' tyre',
          old, ['bogie-' + leg], eye);
      }
    }
  }
}

const mounts = ['mount-front', 'mount-l', 'mount-r'];
part('mount-front', 'Forward shuttle mount', 'mounts', shells);
part('mount-l', 'Port rear shuttle mount', 'mounts', shells);
part('mount-r', 'Starboard rear shuttle mount', 'mounts', shells);

const orbiter = ['orbiter-shell-l', 'orbiter-shell-r'];
for (const [side, label, eye] of sides) {
  const body = 'orbiter-shell-' + side;
  part(body, label + ' shuttle fuselage', body, side === 'l' ? mounts : [orbiter[0]], eye);
}
for (const [side, label, eye] of sides) {
  const body = 'orbiter-shell-' + side;
  const cabin = 'orbiter-cabin-' + side;
  part('orbiter-shield-' + side, label + ' heat shield', body, [body], below);
  part(cabin, label + ' shuttle crew cabin', body, [body], eye);
  part('orbiter-nose-' + side, label + ' shuttle nose cap', body, [cabin], eye);
  cockpit('orbiter', side, label + ' shuttle', cabin, body, eye);
  part('orbiter-door-' + side, label + ' payload bay door', body, [body], eye);
  part('orbiter-pod-' + side, label + ' manoeuvring pod', body, [body], eye);
  part('orbiter-oms-' + side, label + ' manoeuvring nozzle', body, ['orbiter-pod-' + side], rear);
  part('orbiter-engine-' + side, label + ' main engine', body, [body], rear);
}
part('orbiter-engine-top', 'Upper main engine', orbiter[0], orbiter, rear);
part('orbiter-flap', 'Shuttle body flap', orbiter[0], orbiter, above);
for (const [side, label] of sides) {
  const wing = 'orbiter-wing-' + side;
  part(wing, label + ' delta wing upper skin', wing, orbiter, above);
  part('orbiter-lower-' + side, label + ' delta wing heat shield', wing, [wing], below);
  part('elevon-in-' + side, label + ' inner elevon', wing, [wing], above);
  part('elevon-out-' + side, label + ' outer elevon', wing, [wing], above);
}
part('orbiter-fin', 'Shuttle tail fin', 'orbiter-fin', orbiter, port);
part('orbiter-rudder', 'Shuttle rudder and speed brake', 'orbiter-fin', ['orbiter-fin'], port);
