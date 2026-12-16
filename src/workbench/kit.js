import { clampScale, DECAL_SHAPES, readStickerText } from './decals.js';
import { coating, samePaint, validCoating } from './finishes.js';

export const PRIMER = '#a3a9aa';
export const WHITE = '#ffffff';
export const SAVED_COLORS_KEY = 'monzo:saved-colors';
export const SAVED_PAINTS_KEY = 'kito:saved-paints';

export function missingParts(model, id, fitted) {
  return model.parts[id].needs.filter((need) => !fitted.includes(need));
}

export function nextPart(model, fitted) {
  return model.partIds.find((id) => !fitted.includes(id) && missingParts(model, id, fitted).length === 0);
}

export function removalGroup(model, fitted, id) {
  if (!fitted.includes(id)) return [];
  const removed = new Set([id]);
  // Traverse installed dependants, including branches that meet again.
  for (const parent of removed) {
    for (const part of fitted) {
      if (model.parts[part].needs.includes(parent)) removed.add(part);
    }
  }
  return [...removed];
}

export function detachParts(kit, ids) {
  const removed = new Set(ids);
  return { ...kit, fitted: kit.fitted.filter((id) => !removed.has(id)) };
}

export const storageKey = (model) => model.storageKey ?? 'model-kit:' + model.slug + ':v1';
const hexColor = /^#[0-9a-f]{6}$/i;
export const EMPTY_KIT = { fitted: [], paint: {}, opacity: {}, decals: [] };

function readStored(key) {
  try {
    return JSON.parse(localStorage.getItem(key));
  } catch {
    return null;
  }
}

export function readSavedPaints() {
  return normalizePaints(readStored(SAVED_PAINTS_KEY));
}

export function normalizePaints(paints) {
  if (!Array.isArray(paints)) return [];
  return paints.filter((p) => validCoating(p) && typeof p.color === 'string' && hexColor.test(p.color)
    && Number.isFinite(p.opacity) && p.opacity >= 0 && p.opacity <= 1)
    .map(({ color, finish, gloss, opacity }) => ({ color: color.toLowerCase(), finish, gloss, opacity }));
}

export function savePaints(paints) {
  const merged = [];
  for (const paint of [...paints, ...readSavedPaints()]) {
    if (!merged.some((p) => samePaint(p, paint))) merged.push(paint);
  }
  try {
    localStorage.setItem(SAVED_PAINTS_KEY, JSON.stringify(merged));
  } catch {
    // The shared palette still works in memory for the current session.
  }
}

export function readProgress(model, kit = readKit(model)) {
  const count = kit.fitted.length;
  return { started: count > 0, completed: count === model.partIds.length };
}

export function mergeColors(...palettes) {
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

// Keep frequent view changes separate from the potentially much larger model save.
export function readPlace(model, trays) {
  return normalizePlace(model, trays, readStored(storageKey(model) + ':place'));
}

export function normalizePlace(model, trays, saved) {
  const { mode, spread, tray, scroll, view } = saved ?? {};
  const validView = isVector(view?.target, 3) && view.target.every((n) => Math.abs(n) < 100)
    && isVector(view.direction, 3) && Math.abs(Math.hypot(...view.direction) - 1) < 0.001
    && Number.isFinite(view.zoom) && view.zoom > 0 && view.zoom <= 2;
  return {
    mode: ['paint', 'stickers'].includes(mode) ? mode : 'build',
    spread: Number.isInteger(spread) ? Math.max(0, Math.min(spread, Math.ceil(model.partIds.length / 2))) : 0,
    tray: trays.some(({ letter }) => letter === tray) ? tray : trays[0].letter,
    scroll: Object.fromEntries(trays.map(({ letter }) => {
      const value = scroll?.[letter];
      return [letter, Number.isFinite(value) ? Math.min(1, Math.max(0, value)) : 0];
    })),
    view: validView ? { target: view.target, direction: view.direction, zoom: view.zoom } : null,
  };
}

export function savePlace(model, place) {
  try {
    localStorage.setItem(storageKey(model) + ':place', JSON.stringify(place));
  } catch {
    // Browsing and camera movement still work without storage.
  }
}

function readDecals(decals, partIds) {
  if (!Array.isArray(decals)) return [];
  const ids = new Set();
  return decals.filter((decal) => {
    if (!decal || typeof decal.id !== 'string' || ids.has(decal.id) || !partIds.includes(decal.partId)
      || typeof decal.shape !== 'string' || (decal.shape === 'text' ? !readStickerText(decal.text) : !Object.hasOwn(DECAL_SHAPES, decal.shape))
      || typeof decal.color !== 'string' || !hexColor.test(decal.color)
      || !isVector(decal.center, 3) || !isVector(decal.orientation, 4)
      || Math.abs(Math.hypot(...decal.orientation) - 1) > 0.001) return false;
    ids.add(decal.id);
    return true;
  }).map(({ id, partId, shape, color, center, orientation, scale, text }) => ({
    id, partId, shape, color: color.toLowerCase(), center, orientation, scale: clampScale(scale),
    ...(shape === 'text' && { text: readStickerText(text) }),
  }));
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
    return normalizeKit(model, saved);
  } catch {
    return EMPTY_KIT;
  }
}

export function normalizeKit(model, saved) {
  if (!Array.isArray(saved?.fitted)) return EMPTY_KIT;
  const fitted = [];
  for (const id of model.partIds) {
    if (saved.fitted.includes(id) && missingParts(model, id, fitted).length === 0) fitted.push(id);
  }
  // Finishes and sticker anchors belong to their pieces, even in the tray.
  const paint = Object.fromEntries(model.partIds.filter((id) => typeof saved.paint?.[id] === 'string'
    && hexColor.test(saved.paint[id])).map((id) => [id, saved.paint[id]]));
  const opacity = Object.fromEntries(model.partIds.map((id) => [id, saved.opacity?.[id]])
    .filter(([, value]) => Number.isFinite(value) && value >= 0 && value <= 1));
  const kit = { fitted, paint, opacity, decals: readDecals(saved.decals, model.partIds) };
  const finishes = Object.keys(paint).filter((id) => validCoating(saved.finishes?.[id]));
  if (finishes.length) kit.finishes = Object.fromEntries(finishes.map((id) => {
    const { finish, gloss } = saved.finishes[id];
    return [id, coating(finish, gloss)];
  }));
  const previousDecals = readDecals(saved.previousDecals, fitted.map((id) => model.parts[id].previousPart).filter(Boolean));
  if (previousDecals.length) kit.previousDecals = previousDecals;
  return kit;
}

export function saveKit(model, kit) {
  try {
    const key = storageKey(model);
    // Keep old swatches if the shared palette could not be written yet.
    const legacyColors = Array.isArray(readStored(SAVED_COLORS_KEY)) ? null : readStored(key)?.savedColors;
    const saved = Array.isArray(legacyColors) ? { ...kit, savedColors: legacyColors } : kit;
    localStorage.setItem(key, JSON.stringify(saved));
    return true;
  } catch {
    return false;
  }
}
