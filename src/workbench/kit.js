import { clampScale, DECAL_SHAPES, readStickerText } from './decals.js';

export const PRIMER = '#a3a9aa';
export const WHITE = '#ffffff';
export const SAVED_COLORS_KEY = 'monzo:saved-colors';

export function missingParts(model, id, fitted) {
  return model.parts[id].needs.filter((need) => !fitted.includes(need));
}

export function nextPart(model, fitted) {
  return model.partIds.find((id) => !fitted.includes(id) && missingParts(model, id, fitted).length === 0);
}

const storageKey = (model) => model.storageKey ?? 'model-kit:' + model.slug + ':v1';
const hexColor = /^#[0-9a-f]{6}$/i;
export const EMPTY_KIT = { fitted: [], paint: {}, opacity: {}, decals: [] };

function readStored(key) {
  try {
    return JSON.parse(localStorage.getItem(key));
  } catch {
    return null;
  }
}

function mergeColors(...palettes) {
  const customColors = palettes.filter(Array.isArray).flat()
    .filter((color) => typeof color === 'string' && hexColor.test(color))
    .map((color) => color.toLowerCase());
  return [...new Set([WHITE, ...customColors])];
}

export function readSavedColors(models) {
  const shared = readStored(SAVED_COLORS_KEY);
  if (Array.isArray(shared)) return mergeColors(shared);

  const keys = models.flatMap((model) => [storageKey(model), model.previousStorageKey]).filter(Boolean);
  return mergeColors(...keys.map((key) => readStored(key)?.savedColors));
}

export function saveSavedColors(colors) {
  try {
    const stored = readStored(SAVED_COLORS_KEY);
    const merged = JSON.stringify(mergeColors(stored, colors));
    if (merged !== JSON.stringify(stored)) localStorage.setItem(SAVED_COLORS_KEY, merged);
  } catch {
    // Swatches remain available in the app when storage is disabled.
  }
}

function isVector(value, length) {
  return Array.isArray(value) && value.length === length && value.every(Number.isFinite);
}

function readDecals(decals, fitted) {
  if (!Array.isArray(decals)) return [];
  const ids = new Set();
  return decals.filter((decal) => {
    if (!decal || typeof decal.id !== 'string' || ids.has(decal.id) || !fitted.includes(decal.partId)
      || typeof decal.shape !== 'string' || (decal.shape === 'text' ? !readStickerText(decal.text) : !Object.hasOwn(DECAL_SHAPES, decal.shape))
      || typeof decal.color !== 'string' || !hexColor.test(decal.color)
      || !isVector(decal.center, 3) || !isVector(decal.orientation, 4)
      || Math.abs(Math.hypot(...decal.orientation) - 1) > 0.001) return false;
    ids.add(decal.id);
    return true;
  }).map((decal) => ({ ...decal, color: decal.color.toLowerCase(), scale: clampScale(decal.scale),
    ...(decal.shape === 'text' && { text: readStickerText(decal.text) }) }));
}

export function readKit(model) {
  try {
    let saved = JSON.parse(localStorage.getItem(storageKey(model)));
    if (!saved && model.previousStorageKey) {
      const old = JSON.parse(localStorage.getItem(model.previousStorageKey));
      if (Array.isArray(old?.fitted)) {
        const children = model.partIds.filter((id) => old.fitted.includes(model.parts[id].previousPart));
        saved = {
          fitted: children,
          paint: Object.fromEntries(children.map((id) => [id, old.paint?.[model.parts[id].previousPart]])),
          opacity: Object.fromEntries(children.map((id) => [id, old.opacity?.[model.parts[id].previousPart]])),
          // Resolve part-local sticker positions when the new meshes have loaded.
          previousDecals: old.decals,
        };
      }
    }
    if (!Array.isArray(saved?.fitted)) return EMPTY_KIT;
    const fitted = [];
    for (const id of model.partIds) {
      if (saved.fitted.includes(id) && missingParts(model, id, fitted).length === 0) fitted.push(id);
    }
    const paint = Object.fromEntries(fitted.filter((id) => hexColor.test(saved.paint?.[id])).map((id) => [id, saved.paint[id]]));
    const opacity = Object.fromEntries(fitted.map((id) => [id, saved.opacity?.[id]])
      .filter(([, value]) => Number.isFinite(value) && value >= 0 && value <= 1));
    const kit = { fitted, paint, opacity, decals: readDecals(saved.decals, fitted) };
    const previousDecals = readDecals(saved.previousDecals, fitted.map((id) => model.parts[id].previousPart));
    if (previousDecals.length) kit.previousDecals = previousDecals;
    return kit;
  } catch {
    return EMPTY_KIT;
  }
}

export function saveKit(model, kit) {
  try {
    const key = storageKey(model);
    // Keep old swatches if the shared palette could not be written yet.
    const legacyColors = Array.isArray(readStored(SAVED_COLORS_KEY)) ? null : readStored(key)?.savedColors;
    const saved = Array.isArray(legacyColors) ? { ...kit, savedColors: legacyColors } : kit;
    localStorage.setItem(key, JSON.stringify(saved));
  } catch {
    // The workbench works for the current session when storage is disabled.
  }
}
