import { createTrays } from '../models/trays.js';
import { copyKey, copyModel, labelKey, NAME_LIMIT, newCopy, orderKey, readCollection,
  readShelfOrder, selectionKey, validCopyId } from './collection.js';
import { EMPTY_KIT, mergeColors, normalizeKit, normalizePaints, normalizePlace, readPlace,
  readSavedColors, readSavedPaints, SAVED_COLORS_KEY, SAVED_PAINTS_KEY, storageKey } from './workbench/kit.js';
import { samePaint } from './workbench/finishes.js';

// Compare against the normalized structure without depending on JSON key order.
function same(a, b) {
  if (a === b) return true;
  if (!a || !b || typeof a !== 'object' || typeof b !== 'object' || Array.isArray(a) !== Array.isArray(b)) return false;
  const keys = Object.keys(a);
  return keys.length === Object.keys(b).length && keys.every((key) => Object.hasOwn(b, key) && same(a[key], b[key]));
}

function snapshot(collection) {
  const builds = [];
  for (const { model, id, name, angle, created, kit } of collection) {
    const { trays } = createTrays(model);
    const place = readPlace(model, trays);
    // An untouched box in the catalog must never overwrite another device's build.
    if (id === model.slug && !name && !angle && same(kit, EMPTY_KIT)
      && same(place, normalizePlace(model, trays))) continue;
    builds.push({ id, slug: model.slug, name, angle, created, kit: normalizeKit(model, kit), place });
  }
  return builds;
}

export function createSave({ collection, selectedId, order, savedColors, savedPaints }) {
  const ids = new Set(collection.map((item) => item.id));
  return {
    format: 'kito', version: 1, savedAt: Date.now(), selectedId,
    builds: snapshot(collection), order: [...new Set(order.filter((id) => ids.has(id)))],
    colors: mergeColors(savedColors), paints: normalizePaints(savedPaints),
  };
}

function check(valid) {
  if (!valid) throw new Error('This file is damaged or belongs to a different version of Kito.');
}

export function parseSave(text, models) {
  let file;
  try { file = JSON.parse(text); } catch { throw new Error('Choose a Kito save file (.json).'); }
  check(file?.format === 'kito' && file.version === 1 && Number.isSafeInteger(file.savedAt)
    && Number.isFinite(new Date(file.savedAt).getTime()) && Array.isArray(file.builds));
  const seen = new Set();
  const ids = new Set(models.map((model) => model.slug));
  for (const build of file.builds) {
    const model = models.find(({ slug }) => slug === build?.slug);
    check(model && typeof build.id === 'string' && !seen.has(build.id));
    const { id, slug, name, created, angle, kit, place } = build;
    check(validCopyId(slug, id));
    check(Number.isSafeInteger(created) && created >= 0 && created < Number.MAX_SAFE_INTEGER
      && typeof name === 'string' && name.length <= NAME_LIMIT && name.trim() === name
      && Number.isFinite(angle) && Math.abs(angle) < 360);
    check(same(kit, normalizeKit(model, kit)) && same(place, normalizePlace(model, createTrays(model).trays, place)));
    seen.add(id);
    ids.add(id);
  }
  check(ids.has(file.selectedId) && Array.isArray(file.order) && file.order.every((id) => ids.has(id))
    && new Set(file.order).size === file.order.length);
  check(same(file.colors, mergeColors(file.colors)) && same(file.paints, normalizePaints(file.paints)));
  return file;
}

export function previewSave(file, models) {
  const local = snapshot(readCollection(models));
  const byId = new Map(local.map((entry) => [entry.id, entry]));
  const changes = file.builds.filter((entry) => !same(entry, byId.get(entry.id)));
  const conflicts = changes.filter((entry) => byId.has(entry.id));
  return { file, local, changes, conflicts };
}

// localStorage has no transaction over multiple keys. Restore the previous
// values in reverse order if any individual write runs out of space.
function writeAll(entries) {
  const undo = [];
  try {
    for (const [key, value] of entries) {
      const previous = localStorage.getItem(key);
      if (previous === value) continue;
      localStorage.setItem(key, value);
      undo.push([key, previous]);
    }
  } catch {
    for (const [key, value] of undo.reverse()) {
      if (value === null) localStorage.removeItem(key);
      else localStorage.setItem(key, value);
    }
    throw new Error('Could not save the collection. Check browser storage and available space.');
  }
}

export function importSave({ file, local, changes, conflicts }, models, keepBoth = true) {
  const collection = readCollection(models);
  if (!same(local, snapshot(collection))) throw new Error('Your builds changed. Open the file again to review them.');
  const writes = [];
  const remap = new Map();
  for (const build of changes) {
    const base = models.find((model) => model.slug === build.slug);
    let { id, created } = build;
    if (keepBoth && conflicts.includes(build)) {
      const copy = newCopy(base, collection);
      collection.push(copy);
      remap.set(id, copy.id);
      id = copy.id;
      created = copy.created;
    }
    const key = storageKey(copyModel(base, id));
    const { slug, name, angle, kit, place } = build;
    writes.push([labelKey(id), JSON.stringify({ slug, name, angle, created })],
      [key, JSON.stringify(kit)], [key + ':place', JSON.stringify(place)]);
  }
  const order = new Set([...file.order.map((id) => remap.get(id) ?? id), ...readShelfOrder()]);
  const colors = mergeColors(readSavedColors(models), file.colors);
  const paints = readSavedPaints();
  for (const paint of file.paints) {
    if (!paints.some((p) => samePaint(p, paint))) paints.push(paint);
  }
  const selected = remap.get(file.selectedId) ?? file.selectedId;
  writes.push([orderKey, JSON.stringify([...order])], [SAVED_COLORS_KEY, JSON.stringify(colors)],
    [SAVED_PAINTS_KEY, JSON.stringify(paints)], [selectionKey, selected.split('.')[0]], [copyKey, selected]);
  writeAll(writes);
  return selected;
}
