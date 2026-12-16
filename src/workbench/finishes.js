// Gloss is a user-facing 0–100 scale. Each coating has a different range
// of physical roughness, even at its shiniest setting.
export const FINISHES = {
  plastic:  { label: 'Plastic',  gloss: 55, rough: [0.71, 0.18], metal: 0, coat: 0.18 },
  matte:    { label: 'Matte',    gloss: 15, rough: [1, 0.62],    metal: 0, coat: 0 },
  satin:    { label: 'Satin',    gloss: 45, rough: [0.68, 0.32], metal: 0, coat: 0.08 },
  gloss:    { label: 'Gloss',    gloss: 85, rough: [0.46, 0.1],  metal: 0, coat: 0.9 },
  metallic: { label: 'Metallic', gloss: 78, rough: [0.6, 0.13],  metal: 0.65, coat: 0.78 },
  chrome:   { label: 'Chrome',   gloss: 96, rough: [0.32, 0.04], metal: 1, coat: 0.1 },
  rubber:   { label: 'Rubber',   gloss: 12, rough: [0.93, 0.52], metal: 0, coat: 0 },
  glass:    { label: 'Glass',    gloss: 94, rough: [0.38, 0.04], metal: 0, coat: 1 },
};

export function coating(finish = 'plastic', gloss = FINISHES[finish].gloss) {
  return { finish, gloss };
}

export function validCoating(value) {
  return typeof value?.finish === 'string' && Object.hasOwn(FINISHES, value.finish)
    && Number.isInteger(value.gloss) && value.gloss >= 0 && value.gloss <= 100;
}

export function factoryFinish(id, part) {
  if (Object.hasOwn(FINISHES, part.finish)) return part.finish;
  if (/tyre|seal/.test(id)) return 'rubber';
  if (/mirror-glass|reflector|tailpipe|^tip-[lr]$|^nissan$|gtr$|^z-badge/.test(id)) return 'chrome';
  if (part.defaultOpacity < 1 || /glass|window|lens|^windscreen$/.test(id)) return 'glass';
  if (/\b(rim|spokes|hub|disc|barrel|exhaust|silencer|engine|strut|fork|axle|fan)\b/.test(id)) return 'metallic';
  if (/^(arch|underbody|seat|cabin|intake|grille|cockpit|backing|duct)\b/.test(id)) return 'matte';
  if (/lamp|indicator|repeater|light|badge|caliper|ring/.test(id)) return 'gloss';
  return part.defaultColor ? 'satin' : 'plastic';
}

export function partPaint(id, part, kit) {
  // Preserve the original plastic coating on previously hand-painted pieces.
  const finish = kit?.finishes?.[id] ?? coating(kit?.paint?.[id] ? 'plastic' : factoryFinish(id, part));
  return {
    ...finish,
    color: kit?.paint?.[id] ?? part.defaultColor ?? (finish.finish === 'rubber' ? '#25292c' : '#a3a9aa'),
    opacity: kit?.opacity?.[id] ?? part.defaultOpacity ?? (finish.finish === 'glass' ? 0.4 : 1),
  };
}

export function samePaint(a, b) {
  return a.color === b.color && a.finish === b.finish && a.gloss === b.gloss && a.opacity === b.opacity;
}

export function paintPart(kit, model, id, brush) {
  if (!kit.fitted.includes(id) || samePaint(partPaint(id, model.parts[id], kit), brush)) return kit;
  return {
    ...kit,
    paint: { ...kit.paint, [id]: brush.color },
    opacity: { ...kit.opacity, [id]: brush.opacity },
    finishes: { ...kit.finishes, [id]: coating(brush.finish, brush.gloss) },
  };
}
