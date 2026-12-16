import { EMPTY_KIT, readKit, readProgress } from './workbench/kit.js';

const prefix = 'kito:copy:';
export const selectionKey = 'monzo:current-model';
export const copyKey = 'kito:current-copy';
export const orderKey = 'kito:display-order';
export const labelKey = (id) => prefix + id;
export const NAME_LIMIT = 36;

export function validCopyId(slug, id) {
  return id === slug || (id.startsWith(slug + '.') && /^[\d-]+$/.test(id.slice(slug.length + 1)));
}

// The original copy keeps its old save, including any pending part migrations.
// Every additional copy has its own kit and :place keys, even before its first fit.
export function copyModel(model, id) {
  if (id === model.slug) return model;
  return { ...model, storageKey: 'kito:kit:' + id, previousStorageKey: undefined };
}

export function newCopy(model, collection) {
  const id = model.slug + '.' + crypto.getRandomValues(new Uint32Array(4)).join('-');
  const previous = collection.findLast((item) => item.model.slug === model.slug);
  const number = previous.number + 1;
  // Keep the order stable after a reload, even on a low-resolution clock.
  const created = Math.max(Date.now(), previous.created + 1);
  return { id, model: copyModel(model, id), number, created, name: '', angle: 0, kit: EMPTY_KIT };
}

export function saveCopy({ id, model, created, name, angle }) {
  try {
    localStorage.setItem(labelKey(id), JSON.stringify({ slug: model.slug, created, name, angle }));
    return true;
  } catch {
    return false;
  }
}

function readLabels() {
  const labels = new Map();
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (!key?.startsWith(prefix)) continue;
      const id = key.slice(prefix.length);
      try {
        const data = JSON.parse(localStorage.getItem(key));
        if (typeof data?.slug !== 'string' || !Number.isSafeInteger(data.created)) continue;
        if (!validCopyId(data.slug, id)) continue;
        labels.set(id, { id, slug: data.slug, created: data.created,
          name: typeof data.name === 'string' ? data.name.trim().slice(0, NAME_LIMIT) : '',
          angle: Number.isFinite(data.angle) ? data.angle % 360 : 0 });
      } catch {
        // Ignore a damaged label without losing access to the rest of the room.
      }
    }
  } catch {
    // The default kits are also available without browser storage.
  }
  return labels;
}

export function readCollection(models) {
  const labels = readLabels();
  const copies = [...labels.values()].filter((entry) => entry.id !== entry.slug)
    .sort((a, b) => a.created - b.created || a.id.localeCompare(b.id));
  return models.flatMap((base) => {
    const first = labels.get(base.slug) ?? { id: base.slug, created: 0, name: '', angle: 0 };
    return [first, ...copies.filter((entry) => entry.slug === base.slug)].map(({ id, name, created, angle }, i) => {
      const model = copyModel(base, id);
      return { id, name, created, angle, number: i + 1, model, kit: readKit(model) };
    });
  });
}

export function readSelection(collection) {
  try {
    const slug = localStorage.getItem(selectionKey);
    const id = localStorage.getItem(copyKey);
    return collection.find((entry) => entry.id === id && entry.model.slug === slug)
      ?? collection.find((entry) => entry.id === slug) ?? collection[0];
  } catch {
    return collection[0];
  }
}

export function rememberSelection(item) {
  try {
    localStorage.setItem(selectionKey, item.model.slug);
    localStorage.setItem(copyKey, item.id);
  } catch {
    // Selection is retained in React for this session.
  }
}

export function displayArea({ model, kit }) {
  const { started, completed } = readProgress(model, kit);
  if (!started) return 'shelf';
  if (!completed) return 'bench';
  return 'display';
}

export function readShelfOrder() {
  try {
    const ids = JSON.parse(localStorage.getItem(orderKey));
    if (Array.isArray(ids)) return ids.filter((id) => typeof id === 'string');
  } catch {
    // Use catalog order until the player arranges the display.
  }
  return [];
}

export function saveShelfOrder(ids) {
  try {
    localStorage.setItem(orderKey, JSON.stringify(ids));
    return true;
  } catch {
    return false;
  }
}

export function shelves(collection, order) {
  // Keep every box on the shelf, even when its build is on the bench or on display.
  const groups = { shelf: collection, bench: [], display: [] };
  for (const item of collection) {
    const area = displayArea(item);
    if (area !== 'shelf') groups[area].push(item);
  }
  // Unplaced new builds follow the player's arranged models.
  const ranks = new Map(order.map((id, index) => [id, index]));
  const rank = (item) => ranks.get(item.id) ?? order.length;
  groups.display.sort((a, b) => rank(a) - rank(b));
  return groups;
}

export function moveBuild(display, item, position) {
  const ids = display.map((entry) => entry.id).filter((id) => id !== item.id);
  ids.splice(position, 0, item.id);
  return ids;
}

export function buildUrl({ model, id }) {
  const params = new URLSearchParams({ model: model.slug });
  if (id !== model.slug) params.set('copy', id);
  return '/build?' + params;
}

export const collectionsPath = '/my-collections';

export function roomUrl(item, { area = displayArea(item), focus = false } = {}) {
  const params = new URLSearchParams({ area, [focus ? 'item' : 'show']: item.id });
  return collectionsPath + '?' + params;
}

export function shelfPage(items, id, size) {
  const position = Math.max(0, items.findIndex((item) => item.id === id));
  const page = Math.floor(position / size);
  const pages = Math.ceil(items.length / size);
  return {
    page, pages,
    visible: items.slice(page * size, (page + 1) * size),
    adjacent(step) {
      if (pages < 2) return;
      return items[((page + step + pages) % pages) * size];
    },
  };
}
