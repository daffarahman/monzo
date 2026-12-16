import assert from 'node:assert/strict';
import test from 'node:test';
import { createServer } from 'vite';
import { createTrays } from '../models/trays.js';
import { detachParts, EMPTY_KIT, readKit, readPlace, readProgress, readSavedPaints, removalGroup,
  SAVED_PAINTS_KEY, saveKit, savePaints, savePlace } from '../src/workbench/kit.js';
import { coating, FINISHES, paintPart, partPaint, validCoating } from '../src/workbench/finishes.js';
import { createHistory, editHistory } from '../src/workbench/history.js';
import { listenForTaps } from '../src/workbench/taps.js';

// Load the real catalog, including its image and geometry URL imports.
const vite = await createServer({ server: { middlewareMode: true, watch: null },
  appType: 'custom', optimizeDeps: { noDiscovery: true } });
const { models, findModel } = await vite.ssrLoadModule('/models/index.js').finally(() => vite.close());

for (const model of models) {
  test(model.slug + ' assigns every part exactly one tray slot in assembly order', () => {
    const { trays, codes } = createTrays(model);
    assert.ok(trays.length > 1 && trays.every(({ ids }) => ids.length > 0));
    assert.deepEqual(trays.flatMap(({ ids }) => ids), model.partIds);
    assert.equal(new Set(Object.values(codes)).size, model.partIds.length);
    for (const { letter, ids } of trays) {
      assert.equal(codes[ids[0]], letter + '01');
      assert.equal(codes[ids.at(-1)], letter + String(ids.length).padStart(2, '0'));
    }
  });
}

const skyline = findModel('nissan-skyline-r34-gtr');
const { trays, codes } = createTrays(skyline);
test('Skyline numbers match the six tray groups', () => {
  assert.deepEqual(trays.map((tray) => tray.ids.length), [7, 18, 16, 26, 27, 28]);
  assert.equal(codes.underbody, 'A01');
  assert.equal(codes.tailpipe, 'A07');
  assert.equal(codes['tyre-fl'], 'F03');
  assert.equal(codes['cap-rr'], 'F28');
});

test('removal follows all installed dependencies once, even across trays', () => {
  const full = skyline.partIds;
  assert.deepEqual(removalGroup(skyline, full, 'tyre-fl'),
    ['tyre-fl', 'rim-fl', 'spokes-fl', 'hub-fl', 'cap-fl']);
  assert.deepEqual(removalGroup(skyline, full, 'cap-fl'), ['cap-fl']);
  assert.deepEqual(removalGroup(skyline, full.slice(0, 5), 'tyre-fl'), []);
  assert.equal(removalGroup(skyline, full, 'underbody').length, full.length);
  const cascade = removalGroup(skyline, [...full].reverse(), 'boot');
  assert.equal(cascade.filter((id) => id === 'blade').length, 1);
  assert.ok(!cascade.includes('bonnet'));
  for (const model of models) {
    for (const part of model.partIds) {
      const group = removalGroup(model, model.partIds, part);
      const remaining = model.partIds.filter((id) => !group.includes(id));
      assert.ok(remaining.every((id) => model.parts[id].needs.every((need) => remaining.includes(need))));
    }
  }
});

test('a removal, paint change or full disassembly is undone as one edit', () => {
  const painted = { ...EMPTY_KIT, fitted: skyline.partIds, paint: { 'tyre-fl': '#129856' } };
  const remove = (kit) => detachParts(kit, removalGroup(skyline, kit.fitted, 'tyre-fl'));
  let state = createHistory(painted);
  const edit = (update) => { state = editHistory(state, { type: 'edit', update }); };
  const step = (type) => { state = editHistory(state, { type }); };
  edit(remove);
  const removed = state.kit;
  assert.equal(removed.fitted.length, painted.fitted.length - 5);
  assert.equal(removed.paint, painted.paint);
  edit(() => EMPTY_KIT);
  step('undo');
  assert.equal(state.kit, removed);
  step('undo');
  assert.equal(state.kit, painted);
  step('redo');
  assert.equal(state.kit, removed);
  edit((kit) => kit);
  assert.equal(state.future.length, 1);
  edit((kit) => ({ ...kit, paint: { ...kit.paint, underbody: '#eeeeee' } }));
  assert.equal(state.future.length, 0);
  step('undo');
  assert.equal(state.kit, removed);
});

test('rapid edits to one sticker property coalesce without merging unrelated changes', () => {
  let state = createHistory(EMPTY_KIT);
  for (const [time, group] of [[0, 'a:text'], [50, 'a:text'], [80, 'a:color'], [820, 'a:color']]) {
    state = editHistory(state, { type: 'edit', time, group, update: (kit) => ({ ...kit, decals: [{ time }] }) });
  }
  assert.equal(state.past.length, 3);
  assert.equal(state.past[1].kit.decals[0].time, 50);
  for (let i = 0; i < 200; i++) state = editHistory(state, { type: 'edit', update: (kit) => ({ ...kit }) });
  assert.equal(state.past.length, 150);
});

test('disassembly restores the saved place on undo without tracking ordinary camera moves', () => {
  const kit = { ...EMPTY_KIT, fitted: ['underbody'] };
  const place = { tray: 'F', spread: 23, scroll: { F: 0.36 } };
  const reset = { tray: 'A', spread: 0, scroll: {} };
  let state = editHistory(createHistory(kit), { type: 'edit', update: () => EMPTY_KIT, place });
  assert.equal(state.past.at(-1).place, place);
  state = editHistory(state, { type: 'undo', place: reset });
  assert.equal(state.kit, kit);
  assert.equal(state.future.at(-1).place, reset);
  state = editHistory(state, { type: 'redo', place });
  assert.equal(state.kit, EMPTY_KIT);
  assert.equal(state.past.at(-1).place, place);
});

test('two-finger and cancelled gestures never turn into taps or double-tap resets', () => {
  const canvas = new EventTarget();
  let taps = 0;
  let resets = 0;
  const dispose = listenForTaps(canvas, () => { taps++; return false; }, () => { resets++; });
  function pointer(type, x = 10, id = 1) {
    const event = Object.assign(new Event('pointer' + type), {
      pointerId: id, isPrimary: id === 1, button: 0, pointerType: 'touch', clientX: x, clientY: 5,
    });
    canvas.dispatchEvent(event);
  }
  pointer('down'); pointer('move', 50); pointer('up');
  pointer('down'); pointer('down', 40, 2); pointer('up', 40, 2); pointer('up');
  pointer('down'); pointer('cancel'); pointer('up');
  assert.equal(taps, 0);
  pointer('down'); pointer('up', 13);
  pointer('down'); pointer('up');
  assert.equal(taps, 2);
  assert.equal(resets, 1);
  dispose();
  pointer('down'); pointer('up');
  assert.equal(taps, 2);
});

function mockStorage(t) {
  const items = new Map();
  const original = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
    getItem: (key) => items.get(key) ?? null,
    setItem: (key, value) => items.set(key, value),
  } });
  t.after(() => {
    if (original) Object.defineProperty(globalThis, 'localStorage', original);
    else delete globalThis.localStorage;
  });
  return items;
}

test('workbench positions are independent of existing kit saves and other kits', (t) => {
  mockStorage(t);
  const kit = { fitted: ['underbody'], paint: { underbody: '#426784' },
    opacity: { underbody: 0.8 }, decals: [] };
  saveKit(skyline, kit);
  const place = readPlace(skyline, trays);
  assert.equal(place.spread, 0);
  assert.equal(place.tray, 'A');
  Object.assign(place, { spread: 21, tray: 'F', mode: 'stickers',
    view: { direction: [1, 0, 0], zoom: 0.8, target: [1.5, -0.2, 0] } });
  place.scroll.B = 0.6;
  place.scroll.F = 0.25;
  savePlace(skyline, place);
  assert.deepEqual(readKit(skyline), kit);
  assert.deepEqual(readPlace(skyline, trays), place);
  const other = findModel('nissan-z-proto');
  assert.equal(readPlace(other, createTrays(other).trays).spread, 0);
});

test('detached paint, opacity and stickers survive reopening, but unknown anchors do not', (t) => {
  mockStorage(t);
  const decal = { id: 'sticker', partId: 'arch-fl', shape: 'square', color: '#123456',
    orientation: [0, 0, 0, 1], center: [0.1, 0, 0], scale: 1 };
  const kit = { fitted: ['underbody'], paint: { 'arch-fl': '#def012' },
    opacity: { 'arch-fl': 0.45 }, decals: [decal] };
  saveKit(skyline, { ...kit, decals: [decal, { ...decal, id: 'bad', partId: 'missing' }] });
  assert.deepEqual(readKit(skyline), kit);
});

test('unusable settings fall back safely and never resume a live camera', (t) => {
  const items = mockStorage(t);
  const defaults = readPlace(skyline, trays);
  savePlace(skyline, { mode: 'photo', spread: -2, tray: 'J', scroll: { B: 'oops' },
    view: { direction: [0, 0, 0], zoom: -2, target: [0, 0, 0] } });
  assert.deepEqual(readPlace(skyline, trays), defaults);
  savePlace(skyline, { spread: 300, scroll: { A: 9 }, mode: 'paint' });
  const place = readPlace(skyline, trays);
  assert.equal(place.spread, 61);
  assert.equal(place.scroll.A, 1);
  assert.equal(place.mode, 'paint');
  items.set([...items.keys()][0], 'invalid json');
  assert.deepEqual(readPlace(skyline, trays), defaults);
});

test('all factory finishes are usable, with distinct materials and original glazing opacity', () => {
  for (const model of models) {
    for (const id of model.partIds) {
      const paint = partPaint(id, model.parts[id], EMPTY_KIT);
      assert.ok(validCoating(paint));
      assert.match(paint.color, /^#[0-9a-f]{6}$/i);
      assert.ok(paint.opacity > 0 && paint.opacity <= 1);
    }
  }
  for (const id of Object.keys(FINISHES)) assert.ok(validCoating(coating(id)));
  for (const [id, type] of Object.entries({ bonnet: 'metallic', 'tyre-fl': 'rubber', 'mirror-glass-l': 'chrome',
    underbody: 'matte', windscreen: 'glass', 'indicator-l': 'gloss' })) {
    assert.equal(partPaint(id, skyline.parts[id]).finish, type);
  }
  assert.equal(partPaint('windscreen', skyline.parts.windscreen).opacity, skyline.parts.windscreen.defaultOpacity);
});

test('changing only the finish or gloss is undoable and survives removal and reload', (t) => {
  mockStorage(t);
  const kit = { ...EMPTY_KIT, fitted: ['underbody'] };
  const factory = partPaint('underbody', skyline.parts.underbody, kit);
  const satin = { ...factory, ...coating('satin') };
  const custom = { ...satin, gloss: 24 };
  const edit = (paint) => ({ type: 'edit', update: (kit) => paintPart(kit, skyline, 'underbody', paint) });
  let state = createHistory(kit);
  assert.equal(editHistory(state, edit(factory)), state);
  state = editHistory(editHistory(state, edit(satin)), edit(custom));
  assert.equal(state.past.length, 2);
  assert.equal(editHistory(state, edit(custom)), state);
  const undo = editHistory(state, { type: 'undo' });
  assert.deepEqual(partPaint('underbody', skyline.parts.underbody, undo.kit), satin);
  const detached = detachParts(editHistory(undo, { type: 'redo' }).kit, ['underbody']);
  assert.equal(paintPart(detached, skyline, 'underbody', satin), detached);
  saveKit(skyline, detached);
  assert.deepEqual(partPaint('underbody', skyline.parts.underbody, readKit(skyline)), custom);
});

test('legacy and malformed finish records keep custom colors and opacity', (t) => {
  mockStorage(t);
  const legacy = { ...EMPTY_KIT, fitted: ['underbody'], paint: { underbody: '#216487' }, opacity: { underbody: 0.54 } };
  for (const finish of [undefined, { finish: 'constructor', gloss: 5 }, { finish: 'matte', gloss: 101 }]) {
    saveKit(skyline, { ...legacy, finishes: { underbody: finish, bonnet: coating('matte') } });
    const restored = readKit(skyline);
    assert.deepEqual(restored, legacy);
    assert.deepEqual(partPaint('underbody', skyline.parts.underbody, restored),
      { color: '#216487', opacity: 0.54, ...coating('plastic') });
  }
});

test('the shared palette keeps variants in order and ignores invalid records', (t) => {
  const storage = mockStorage(t);
  const matte = { color: '#2486bf', ...coating('matte'), opacity: 1 };
  const glass = { ...matte, ...coating('glass'), opacity: 0.3 };
  storage.set(SAVED_PAINTS_KEY, JSON.stringify([null, matte, { ...glass, opacity: 3 }, { ...glass, color: 'red' }]));
  assert.deepEqual(readSavedPaints(), [matte]);
  savePaints([glass, matte, glass]);
  assert.deepEqual(readSavedPaints(), [glass, matte]);
});

test('unboxing repeats at zero fitted parts even with a previous opening, paint or stickers', (t) => {
  const storage = mockStorage(t);
  const empty = { started: false, completed: false };
  assert.deepEqual(readProgress(skyline), empty);
  storage.set('model-kit:' + skyline.slug + ':v1:opened', 'true');
  const kit = { ...EMPTY_KIT, fitted: ['underbody'], paint: { underbody: '#345872' },
    decals: [{ id: 'stripe', partId: 'underbody', shape: 'square', color: '#ffffff',
      orientation: [0, 0, 0, 1], center: [0, 0, 0], scale: 1 }] };
  saveKit(skyline, kit);
  savePlace(skyline, { spread: 17 });
  assert.deepEqual(readProgress(skyline), { started: true, completed: false });
  const detached = detachParts(kit, ['underbody']);
  saveKit(skyline, detached);
  assert.deepEqual(readProgress(skyline), empty);
  assert.deepEqual(readKit(skyline), detached);
  assert.equal(readPlace(skyline, trays).spread, 17);
  saveKit(skyline, { ...kit, fitted: skyline.partIds });
  assert.deepEqual(readProgress(skyline), { started: true, completed: true });
  saveKit(skyline, EMPTY_KIT);
  assert.deepEqual(readProgress(skyline), empty);
});
