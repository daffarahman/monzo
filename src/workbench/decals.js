export const DECAL_SHAPES = {
  square: { label: 'Square', width: 0.38, height: 0.38 },
  rectangle: { label: 'Rectangle', width: 0.58, height: 0.30 },
  stripe: { label: 'Stripe', width: 1.02, height: 0.12 },
  circle: { label: 'Circle', width: 0.39, height: 0.39, round: true },
  oval: { label: 'Oval', width: 0.58, height: 0.32, round: true },
  ring: { label: 'Ring', width: 0.44, height: 0.44, round: true },
  triangle: { label: 'Triangle', width: 0.43, height: 0.39, points: [[50, 0], [100, 100], [0, 100]] },
  diamond: { label: 'Diamond', width: 0.39, height: 0.47, points: [[50, 0], [100, 50], [50, 100], [0, 50]] },
  trapezoid: { label: 'Trapezoid', width: 0.53, height: 0.32, points: [[22, 0], [78, 0], [100, 100], [0, 100]] },
  parallelogram: { label: 'Slant', width: 0.54, height: 0.32, points: [[25, 0], [100, 0], [75, 100], [0, 100]] },
  pentagon: { label: 'Pentagon', width: 0.44, height: 0.42, points: [[50, 0], [100, 38], [81, 100], [19, 100], [0, 38]] },
  hexagon: { label: 'Hexagon', width: 0.46, height: 0.40, points: [[25, 0], [75, 0], [100, 50], [75, 100], [25, 100], [0, 50]] },
  octagon: { label: 'Octagon', width: 0.41, height: 0.41, points: [[29, 0], [71, 0], [100, 29], [100, 71], [71, 100], [29, 100], [0, 71], [0, 29]] },
  star: { label: 'Star', width: 0.47, height: 0.45, points: [[50, 0], [65, 33], [100, 38], [74, 63], [81, 100], [50, 82], [19, 100], [26, 63], [0, 38], [35, 33]] },
  spark: { label: 'Spark', width: 0.38, height: 0.48, points: [[50, 0], [65, 36], [100, 50], [65, 64], [50, 100], [35, 64], [0, 50], [35, 36]] },
  cross: { label: 'Cross', width: 0.43, height: 0.43, points: [[34, 0], [66, 0], [66, 34], [100, 34], [100, 66], [66, 66], [66, 100], [34, 100], [34, 66], [0, 66], [0, 34], [34, 34]] },
  arrow: { label: 'Arrow', width: 0.62, height: 0.37, points: [[0, 29], [53, 29], [53, 0], [100, 50], [53, 100], [53, 71], [0, 71]] },
  chevron: { label: 'Chevron', width: 0.47, height: 0.35, points: [[0, 36], [50, 0], [100, 36], [100, 76], [50, 40], [0, 76]] },
  bolt: { label: 'Bolt', width: 0.35, height: 0.49, points: [[53, 0], [100, 0], [67, 40], [100, 40], [26, 100], [41, 57], [0, 57]] },
  shield: { label: 'Shield', width: 0.42, height: 0.47, points: [[50, 0], [100, 12], [92, 60], [78, 81], [50, 100], [22, 81], [8, 60], [0, 12]] },
  pennant: { label: 'Pennant', width: 0.58, height: 0.34, points: [[0, 0], [100, 50], [0, 100]] },
  heart: { label: 'Heart', width: 0.45, height: 0.41, points: [[50, 19], [30, 0], [14, 0], [0, 17], [0, 40], [18, 65], [50, 100], [82, 65], [100, 40], [100, 17], [86, 0], [70, 0]] },
};

export const MAX_STICKER_TEXT = 32;
export const STICKER_TEXT_FONT = 'bold 64px Arial, sans-serif';
const TEXT_MASK_PADDING = 6;
let textContext;

export const DECAL_DEPTH = 0.34;
export const MIN_SCALE = 0.2;
export const MAX_SCALE = 4;

export function clampScale(scale) {
  return Number.isFinite(scale) ? Math.max(MIN_SCALE, Math.min(scale, MAX_SCALE)) : 1;
}

export function readStickerText(value) {
  return typeof value === 'string' && value.length <= MAX_STICKER_TEXT ? value.trim() : '';
}

export function measureStickerText(text) {
  if (!textContext) {
    textContext = document.createElement('canvas').getContext('2d');
    textContext.font = STICKER_TEXT_FONT;
  }
  const metrics = textContext.measureText(text);
  const left = TEXT_MASK_PADDING + Math.ceil(metrics.actualBoundingBoxLeft);
  const baseline = TEXT_MASK_PADDING + Math.ceil(metrics.actualBoundingBoxAscent);
  const width = Math.max(2 * TEXT_MASK_PADDING, left + Math.ceil(metrics.actualBoundingBoxRight) + TEXT_MASK_PADDING);
  const height = Math.max(2 * TEXT_MASK_PADDING, baseline + Math.ceil(metrics.actualBoundingBoxDescent) + TEXT_MASK_PADDING);
  return { width, height, left, baseline };
}

export function decalSize({ shape, text, scale = 1 }) {
  if (shape === 'text') {
    const { width, height } = measureStickerText(text);
    const unitsPerPixel = Math.min(1.8 / width, 0.36 / height) * scale;
    return { width: width * unitsPerPixel, height: height * unitsPerPixel };
  }
  const { width, height } = DECAL_SHAPES[shape];
  return { width: width * scale, height: height * scale };
}

// Coordinates are measured from the center, with up positive and edges at ±0.5.
export function insideDecal(shape, x, y) {
  if (Math.abs(x) > 0.5 || Math.abs(y) > 0.5) return false;
  const definition = DECAL_SHAPES[shape];
  if (definition?.round) {
    const radiusSquared = x * x + y * y;
    return radiusSquared <= 0.25 && (shape !== 'ring' || radiusSquared >= 0.09);
  }
  const points = definition?.points;
  if (!points) return true;
  const px = (x + 0.5) * 100;
  const py = (0.5 - y) * 100;
  let inside = false;
  for (let index = 0, previous = points.length - 1; index < points.length; previous = index++) {
    const [Ax, Ay] = points[previous];
    const [Bx, By] = points[index];
    if ((Ay > py) !== (By > py) && px < Ax + (Bx - Ax) * (py - Ay) / (By - Ay)) inside = !inside;
  }
  return inside;
}
