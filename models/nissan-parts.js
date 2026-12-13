export const front = [2, 3, 10];
export const rear = [2, 3, -10];
export const above = [3, 10, 5];
export const below = [4, -9, 3];
export const left = [10, 3, 3];
export const right = [-10, 3, 3];
export const black = { defaultColor: '#24282d' };
export const charcoal = { defaultColor: '#444a51' };
export const silver = { defaultColor: '#c4c9ce' };
export const clear = { defaultColor: '#c7e5fc', defaultOpacity: 0.28 };
export const amber = { defaultColor: '#ff8a16' };
export const red = { defaultColor: '#e12330' };
export const frame = { ...black, fitAcrossGaps: true };

export function part(name, needs, thumbnailEye, options) {
  return { name, needs, thumbnailEye, ...options };
}

export function sides(makeParts) {
  return {
    ...makeParts('l', 'Left', left, [5, 2, 9], [5, 2, -9]),
    ...makeParts('r', 'Right', right, [-5, 2, 9], [-5, 2, -9]),
  };
}

export const chassis = {
  underbody: part('Underbody', [], below, black),
  'arch-fl': part('Front left wheel well', ['underbody'], left, black),
  'arch-fr': part('Front right wheel well', ['underbody'], right, black),
  'arch-rl': part('Rear left wheel well', ['underbody'], left, black),
  'arch-rr': part('Rear right wheel well', ['underbody'], right, black),
};

export function wheels(makeWheel) {
  return {
    ...makeWheel('fl', 'Front left', left),
    ...makeWheel('fr', 'Front right', right),
    ...makeWheel('rl', 'Rear left', left),
    ...makeWheel('rr', 'Rear right', right),
  };
}
