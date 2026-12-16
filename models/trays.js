// Each entry starts a tray at a named part in the kit's assembly order.
// The manual and the workbench share these codes. Saves still refer to mesh IDs.
const layouts = {
  'nissan-skyline-r34-gtr': [
    ['underbody', 'Underbody & exhaust'],
    ['quarter-l', 'Body panels'],
    ['surround-l', 'Windows & mirrors'],
    ['front-bumper', 'Front end & lights'],
    ['rear-bumper', 'Rear assembly & wing'],
    ['backing-fl', 'Wheels & tyres'],
  ],
  'nissan-z-proto': [
    ['underbody', 'Underbody & exhaust'],
    ['cabin', 'Interior & body panels'],
    ['surround-l', 'Windows & mirrors'],
    ['front-bumper', 'Front end & lights'],
    ['rear-bumper', 'Rear assembly'],
    ['disc-fl', 'Wheels & brakes'],
  ],
  'space-shuttle-nasa-transport': [
    ['carrier-shell-l', 'Carrier fuselage'],
    ['carrier-wing-l', 'Port wing & engines'],
    ['carrier-wing-r', 'Starboard wing & tail'],
    ['gear-nose', 'Carrier landing gear'],
    ['mount-front', 'Mounts & orbiter body'],
    ['orbiter-engine-top', 'Orbiter wings & tail'],
  ],
  'messerchmit-bf-109': [
    ['shell-l', 'Cockpit & fuselage'],
    ['lower-wing-l', 'Wings'],
    ['cowling', 'Nose & propeller'],
    ['strut-l', 'Landing gear'],
  ],
  'curtiss-p40': [
    ['shell-l', 'Fuselage & canopy'],
    ['chin', 'Nose & propeller'],
    ['lower-wing-l', 'Wings'],
    ['tail-cone', 'Tail assembly'],
    ['strut-l', 'Landing gear'],
  ],
  'sopwith-camel': [
    ['shell-l', 'Fuselage & cockpit'],
    ['tailplane', 'Tail assembly'],
    ['engine', 'Engine & propeller'],
    ['lower-wing-l', 'Lower wings & struts'],
    ['centre-wing', 'Upper wings & rigging'],
    ['gear-l', 'Landing gear'],
  ],
  'grumman-f6f': [
    ['shell-l', 'Cockpit & fuselage'],
    ['firewall', 'Engine & propeller'],
    ['inner-wing-l', 'Wings'],
    ['fin', 'Tail assembly'],
    ['leg-l', 'Landing gear'],
    ['pylon-l', 'Wing accessories'],
  ],
  'su-27': [
    ['belly', 'Cockpit & fuselage'],
    ['nacelle-l', 'Engines'],
    ['lower-wing-l', 'Wings'],
    ['stabilizer-l', 'Tail assembly'],
    ['leg-l', 'Landing gear'],
    ['missile-front', 'Accessories'],
  ],
};

export function createTrays({ slug, partIds }) {
  const layout = layouts[slug] ?? [[partIds[0], 'Parts']];
  const starts = layout.map(([id]) => partIds.indexOf(id));
  const codes = {};
  const trays = layout.map(([, name], index) => {
    const letter = String.fromCharCode(65 + index);
    const ids = partIds.slice(starts[index], starts[index + 1]);
    ids.forEach((id, slot) => { codes[id] = letter + String(slot + 1).padStart(2, '0'); });
    return { letter, name, ids };
  });
  return { trays, codes };
}
