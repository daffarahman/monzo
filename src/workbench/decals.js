export const DECAL_SHAPES = {
  square: { label: 'Square', width: 0.38, height: 0.38 },
  rectangle: { label: 'Rectangle', width: 0.58, height: 0.30 },
  stripe: { label: 'Stripe', width: 1.02, height: 0.12 },
  circle: { label: 'Circle', width: 0.39, height: 0.39 },
  triangle: { label: 'Triangle', width: 0.43, height: 0.39 },
  diamond: { label: 'Diamond', width: 0.39, height: 0.47 },
};

export const DECAL_DEPTH = 0.34;

// Coordinates are measured from the center, with up positive and edges at ±0.5.
export function insideDecal(shape, x, y) {
  if (Math.abs(x) > 0.5 || Math.abs(y) > 0.5) return false;
  if (shape === 'circle') return x * x + y * y <= 0.25;
  if (shape === 'triangle') return Math.abs(x) <= (0.5 - y) / 2;
  if (shape === 'diamond') return Math.abs(x) + Math.abs(y) <= 0.5;
  return true;
}
