// Snapshots share unchanged arrays and records. Never store meshes, DOM events
// or camera gestures in history, and only persist the current kit.
const LIMIT = 150;

export function createHistory(kit) {
  return { kit, past: [], future: [] };
}

export function editHistory(state, action) {
  const { past, kit, future } = state;
  switch (action.type) {
    case 'undo':
    case 'redo': {
      const undo = action.type === 'undo';
      const previous = (undo ? past : future).at(-1);
      if (!previous) return state;
      // Only disassembly resets the booklet, tray positions and orbit.
      const entry = { kit, place: previous.place && action.place };
      return {
        kit: previous.kit,
        past: undo ? past.slice(0, -1) : [...past, entry],
        future: undo ? [...future, entry] : future.slice(0, -1),
      };
    }
    case 'restore': {
      // Legacy sticker migration happens once the meshes load. It is not an edit.
      const restored = action.update(kit);
      if (restored === kit) return state;
      const migrate = (entry) => ({ ...entry, kit: action.update(entry.kit) });
      return { ...state, kit: restored, past: past.map(migrate), future: future.map(migrate) };
    }
    case 'edit': {
      const next = action.update(kit);
      if (kit === next) return state;
      const { group, time } = action;
      const merge = group && group === state.group && time - state.time < 700;
      return {
        past: merge ? past : [...past.slice(1 - LIMIT), { kit, place: action.place }],
        kit: next, future: [], group, time,
      };
    }
    default: return state;
  }
}
