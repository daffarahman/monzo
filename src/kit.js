import { DECAL_SHAPES } from './decals.js';

const carrierShells = ['carrier-shell-l', 'carrier-shell-r'];
const orbiterShells = ['orbiter-shell-l', 'orbiter-shell-r'];

export const PARTS = {
  'carrier-shell-l': { name: 'Port fuselage', needs: [] },
  'carrier-shell-r': { name: 'Starboard fuselage', needs: [carrierShells[0]] },
  'carrier-wing-l': { name: 'Port wing', needs: carrierShells },
  'carrier-wing-r': { name: 'Starboard wing', needs: carrierShells },
  'engine-l-in': { name: 'Port inner engine', needs: ['carrier-wing-l'] },
  'engine-l-out': { name: 'Port outer engine', needs: ['carrier-wing-l'] },
  'engine-r-in': { name: 'Starboard inner engine', needs: ['carrier-wing-r'] },
  'engine-r-out': { name: 'Starboard outer engine', needs: ['carrier-wing-r'] },
  'carrier-fin': { name: 'Carrier tail fin', needs: carrierShells },
  'stabilizer-l': { name: 'Port stabilizer', needs: carrierShells },
  'stabilizer-r': { name: 'Starboard stabilizer', needs: carrierShells },
  'gear-nose': { name: 'Nose gear', needs: carrierShells },
  'gear-l': { name: 'Port main gear', needs: carrierShells },
  'gear-r': { name: 'Starboard main gear', needs: carrierShells },
  mounts: { name: 'Shuttle mounts', needs: carrierShells },
  'orbiter-shell-l': { name: 'Port shuttle shell', needs: ['mounts'] },
  'orbiter-shell-r': { name: 'Starboard shuttle shell', needs: ['mounts', orbiterShells[0]] },
  'orbiter-wing-l': { name: 'Port delta wing', needs: orbiterShells },
  'orbiter-wing-r': { name: 'Starboard delta wing', needs: orbiterShells },
  'orbiter-fin': { name: 'Shuttle tail fin', needs: orbiterShells },
};

export const IDS = Object.keys(PARTS);
export const GROUPS = [
  { name: '747 carrier', parts: IDS.slice(0, 14), showHeading: false },
  { name: 'Shuttle', parts: IDS.slice(14) },
];
export const PRIMER = '#a3a9aa';

export function missingParts(id, fitted) {
  return PARTS[id].needs.filter((need) => !fitted.includes(need));
}

export function nextPart(fitted) {
  return IDS.find((id) => !fitted.includes(id) && missingParts(id, fitted).length === 0);
}

const storageKey = 'shuttle-carrier-kit-v1';
const hexColor = /^#[0-9a-f]{6}$/i;
export const EMPTY_KIT = { fitted: [], paint: {}, savedColors: [], decals: [] };

function isVector(value, length) {
  return Array.isArray(value) && value.length === length && value.every(Number.isFinite);
}

function readDecals(decals, fitted) {
  if (!Array.isArray(decals)) return [];
  const ids = new Set();
  return decals.filter((decal) => {
    if (!decal || typeof decal.id !== 'string' || ids.has(decal.id) || !fitted.includes(decal.partId)
      || typeof decal.shape !== 'string' || !Object.hasOwn(DECAL_SHAPES, decal.shape)
      || typeof decal.color !== 'string' || !hexColor.test(decal.color)
      || !isVector(decal.center, 3) || !isVector(decal.orientation, 4)
      || Math.abs(Math.hypot(...decal.orientation) - 1) > 0.001) return false;
    ids.add(decal.id);
    return true;
  });
}

export function readKit() {
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey));
    if (!Array.isArray(saved?.fitted)) return EMPTY_KIT;
    const fitted = [];
    for (const id of IDS) {
      if (saved.fitted.includes(id) && missingParts(id, fitted).length === 0) fitted.push(id);
    }
    const paint = Object.fromEntries(fitted.filter((id) => hexColor.test(saved.paint?.[id])).map((id) => [id, saved.paint[id]]));
    const savedColors = Array.isArray(saved.savedColors)
      ? [...new Set(saved.savedColors.filter((color) => typeof color === 'string' && hexColor.test(color)).map((color) => color.toLowerCase()))]
      : [];
    return { fitted, paint, savedColors, decals: readDecals(saved.decals, fitted) };
  } catch {
    return EMPTY_KIT;
  }
}

export function saveKit(kit) {
  try {
    localStorage.setItem(storageKey, JSON.stringify(kit));
  } catch {
    // The workbench works for the current session when storage is disabled.
  }
}
