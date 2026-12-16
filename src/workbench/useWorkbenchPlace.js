import { useCallback, useLayoutEffect, useRef, useState } from 'react';
import { readPlace, savePlace } from './kit.js';

export default function useWorkbenchPlace(model, trays, viewModel) {
  const [initial] = useState(() => readPlace(model, trays));
  const [mode, setMode] = useState(viewModel ? 'menu' : initial.mode);
  const [spread, setSpread] = useState(initial.spread);
  const [tray, setTray] = useState(initial.tray);
  const [revision, setRevision] = useState(0);
  const latest = useRef(initial);
  const timer = useRef(null);

  const flush = useCallback(() => {
    clearTimeout(timer.current);
    timer.current = null;
    savePlace(model, latest.current);
  }, [model]);

  // Orbit and scroll events can arrive every frame. Keep them off the React
  // render path and flush any pending position even when the tab is closed.
  const remember = useCallback((changes) => {
    latest.current = { ...latest.current, ...changes };
    clearTimeout(timer.current);
    timer.current = setTimeout(flush, 180);
  }, [flush]);
  const saveView = useCallback((view) => remember({ view }), [remember]);
  const saveScroll = useCallback((letter, position) => {
    remember({ scroll: { ...latest.current.scroll, [letter]: position } });
  }, [remember]);
  const getScroll = useCallback((letter) => latest.current.scroll[letter] ?? 0, []);

  useLayoutEffect(() => {
    // Never restart the device camera on reload, or forget the tool when
    // the player passes through the tools menu on their way home.
    const tool = mode === 'photo' || mode === 'menu' ? latest.current.mode : mode;
    remember({ mode: tool, spread, tray });
  }, [mode, spread, tray, remember]);

  useLayoutEffect(() => {
    const savePending = () => { if (timer.current !== null) flush(); };
    const onVisibility = () => { if (document.hidden) savePending(); };
    window.addEventListener('pagehide', savePending);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.removeEventListener('pagehide', savePending);
      document.removeEventListener('visibilitychange', onVisibility);
      savePending();
    };
  }, [flush]);

  function resetPlace(place) {
    remember({ view: place?.view ?? null, scroll: place?.scroll ?? {} });
    setSpread(place?.spread ?? 0);
    setTray(place?.tray ?? trays[0].letter);
    setRevision((value) => value + 1);
  }

  return { mode, setMode, spread, setSpread, tray, setTray, resetPlace, revision, getPlace: () => latest.current,
    initialView: initial.view, saveView, getScroll, saveScroll };
}
