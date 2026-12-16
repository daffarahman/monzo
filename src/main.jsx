import React, { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource/inter/latin-400.css';
import '@fontsource/inter/latin-500.css';
import '@fontsource/inter/latin-600.css';
import '@fontsource/inter/latin-700.css';
import { models } from '../models/index.js';
import MainMenu from './menu/MainMenu.jsx';
import BoxOpening from './menu/BoxOpening.jsx';
import HobbyRoom from './room/HobbyRoom.jsx';
import OfflineProvider, { useOffline } from './offline/OfflineProvider.jsx';
import { buildUrl, collectionsPath, newCopy, readCollection, readSelection, readShelfOrder, rememberSelection, roomUrl, saveCopy, saveShelfOrder } from './collection.js';
import { SAVED_COLORS_KEY, SAVED_PAINTS_KEY, readProgress, readSavedColors, readSavedPaints, saveKit, savePaints, saveSavedColors } from './workbench/kit.js';
import { samePaint } from './workbench/finishes.js';
import './style.css';
import './menu/menu.css';

const Workbench = lazy(() => import('./workbench/Workbench.jsx'));
const collectionRoute = /^\/(?:hobby-room|my-collections(?:\/([^/]+))?)\/?$/;

function BuildSession({ item, origin, ...props }) {
  const { model, kit } = item;
  const { online, saved, status, catalog } = useOffline();
  // A loaded workbench stays usable when the player loses the connection.
  const [admitted, setAdmitted] = useState(online || saved.has(model.geometry));
  useEffect(() => {
    if (online || saved.has(model.geometry)) setAdmitted(true);
  }, [online, saved, model.geometry]);
  // Check once per visit. Removing the last part must leave Undo accessible.
  const [opening, setOpening] = useState(() => !!origin || !kit.fitted.length);
  const finishOpening = useCallback(() => setOpening(false), []);
  if (!admitted) return <main className="offline-build">
    <h1>{model.name}</h1>
    <p role="status">{catalog ? 'Connect to open this kit. For offline play, download it from Play anywhere on the main menu.' : status}</p>
    <button type="button" className="room-button" onClick={props.onBack}>Back</button>
  </main>;
  return <>
    <Suspense fallback={<main aria-busy="true" aria-label={model.name} />}>
      <Workbench item={item} opening={opening} {...props} />
    </Suspense>
    {opening && <BoxOpening model={model} origin={origin} onFinish={finishOpening} />}
  </>;
}

function App() {
  const [url, setUrl] = useState(() => new URL(window.location.href));
  const [collection, setCollection] = useState(() => readCollection(models));
  const [order, setOrder] = useState(readShelfOrder);
  const [selectedId, setSelectedId] = useState(() => readSelection(collection).id);
  const [sessionOnly, setSessionOnly] = useState(false);
  const [imported, setImported] = useState(false);
  const [viewModel, setViewModel] = useState(false);
  const [savedColors, setSavedColors] = useState(() => readSavedColors(models));
  const [savedPaints, setSavedPaints] = useState(readSavedPaints);
  const [origin, setOrigin] = useState(null);
  const returnShelf = useRef(null);
  const path = url.pathname.replace(/\/$/, '');
  const building = path === '/build';
  const room = collectionRoute.exec(path);
  const from = window.history.state?.from ?? '';
  const fromRoom = collectionRoute.test(from.split('?')[0]);
  const slug = url.searchParams.get('model');
  const copy = url.searchParams.get('copy') ?? slug;
  const requested = building && collection.find((entry) => entry.id === copy && entry.model.slug === slug);
  const selected = collection.find((entry) => entry.id === selectedId) ?? collection[0];
  const item = requested || selected;
  const { model } = item;
  const focused = room && collection.find((entry) => entry.id === (room[1] ?? url.searchParams.get('item')));

  useEffect(() => {
    const followHistory = () => {
      if (returnShelf.current) {
        window.history.replaceState(window.history.state, '', returnShelf.current);
        returnShelf.current = null;
      }
      setOrigin(null);
      setViewModel(false);
      setUrl(new URL(window.location.href));
    };
    window.addEventListener('popstate', followHistory);
    return () => window.removeEventListener('popstate', followHistory);
  }, []);

  useEffect(() => {
    function syncColors(event) {
      if (event.key === SAVED_PAINTS_KEY) setSavedPaints(readSavedPaints());
      if (event.key !== SAVED_COLORS_KEY) return;
      const colors = readSavedColors(models);
      setSavedColors((previous) => colors.every((color) => previous.includes(color))
        ? previous : [...new Set([...previous, ...colors])]);
    }
    window.addEventListener('storage', syncColors);
    return () => window.removeEventListener('storage', syncColors);
  }, []);

  useEffect(() => { saveSavedColors(savedColors); }, [savedColors]);

  useEffect(() => {
    if (sessionOnly) return;
    function refresh(event) {
      if (event.key?.endsWith(':place') || event.key === 'monzo:current-model' || event.key === 'kito:current-copy') return;
      const fresh = readCollection(models);
      setOrder(readShelfOrder());
      // Never replace an active editor's history with a change from another tab.
      setCollection(building ? fresh.map((entry) => entry.id === item.id ? item : entry) : fresh);
    }
    window.addEventListener('storage', refresh);
    return () => window.removeEventListener('storage', refresh);
  }, [building, item, sessionOnly]);

  useEffect(() => {
    if (building && !requested) {
      window.history.replaceState(null, '', copy ? collectionsPath : buildUrl(selected));
      setUrl(new URL(window.location.href));
      return;
    }
    if (requested) setSelectedId(requested.id);
    rememberSelection(item);
  }, [building, copy, item.id]);

  useEffect(() => {
    document.title = focused ? focused.model.name : room ? 'My Collections' : building ? model.name : 'Kito — 3D Model Kits';
  }, [focused, path, model.name]);

  function navigate(to, replace = false) {
    if (replace) window.history.replaceState(window.history.state, '', to);
    else window.history.pushState({ from: url.pathname + url.search }, '', to);
    setUrl(new URL(window.location.href));
  }

  function backTo(to) {
    if (from === to) window.history.back();
    else if (fromRoom && collectionRoute.test(to.split('?')[0])) {
      // The player may have cycled to another box or moved a build to a new shelf.
      returnShelf.current = to;
      window.history.back();
    } else navigate(to, true);
  }

  function selectModel(entry) {
    setSelectedId(entry.id);
    navigate('/', true);
  }

  function openBuild(entry, boxOrigin = null) {
    setOrigin(boxOrigin);
    setViewModel(readProgress(entry.model, entry.kit).completed);
    navigate(buildUrl(entry), !!focused && fromRoom);
  }

  function addCopy(base, build) {
    const entry = newCopy(base, collection);
    if (!saveCopy(entry)) setSessionOnly(true);
    setCollection((previous) => {
      const index = previous.findLastIndex((item) => item.model.slug === base.slug);
      return previous.toSpliced(index + 1, 0, entry);
    });
    if (build) openBuild(entry);
    else backTo(roomUrl(entry));
  }

  function updateDisplay(entry, nextOrder) {
    if (!saveCopy(entry)) setSessionOnly(true);
    if (nextOrder) {
      if (!saveShelfOrder(nextOrder)) setSessionOnly(true);
      setOrder(nextOrder);
    }
    setCollection((previous) => previous.map((old) => old.id === entry.id ? entry : old));
  }

  const saveBuild = useCallback((id, model, kit) => {
    if (!saveKit(model, kit)) setSessionOnly(true);
    setCollection((previous) => previous.map((old) => old.id === id ? { ...old, kit } : old));
  }, []);

  function saveColor(color) {
    setSavedColors((previous) => previous.includes(color) ? previous : [...previous, color]);
  }

  function savePaint(paint) {
    saveColor(paint.color);
    if (savedPaints.some((p) => samePaint(p, paint))) return;
    const next = [paint, ...savedPaints];
    setSavedPaints(next);
    savePaints(next);
  }

  function afterImport(id) {
    setCollection(readCollection(models));
    setOrder(readShelfOrder());
    setSavedColors(readSavedColors(models));
    setSavedPaints(readSavedPaints());
    setSelectedId(id);
    setImported(true);
  }

  useEffect(() => {
    if (!imported) return;
    const timer = setTimeout(() => setImported(false), 3500);
    return () => clearTimeout(timer);
  }, [imported]);

  let screen;
  if (building && requested) {
    screen = <BuildSession key={item.id} item={item} origin={origin} viewModel={viewModel} onSaveBuild={saveBuild}
      savedColors={savedColors} onSaveColor={saveColor} savedPaints={savedPaints} onSavePaint={savePaint}
      onDisplay={() => fromRoom ? backTo(roomUrl(item)) : navigate(roomUrl(item))}
      onBack={() => backTo(fromRoom ? roomUrl(item) : '/')} />;
  } else if (room) {
    screen = <HobbyRoom collection={collection} selected={selected} detail={focused} order={order} params={url.searchParams}
      onNavigate={navigate} onBuild={openBuild} onSelect={selectModel} onAdd={addCopy} onUpdate={updateDisplay}
      onBack={backTo} />;
  } else {
    screen = <MainMenu item={selected} onCollections={() => navigate(collectionsPath)}
      game={{ collection, selectedId: selected.id, order, savedColors, savedPaints, sessionOnly }}
      onImport={afterImport} imported={imported}
      onView={(base) => navigate(roomUrl(base.slug === selected.model.slug ? selected :
        collection.find((entry) => entry.id === base.slug), { focus: true }))}
      onBuild={(origin) => openBuild(selected, origin)} />;
  }
  return <>{screen}{sessionOnly && <div className="save-warning" role="alert">
    Browser storage is unavailable. Changes will last only in this tab.
  </div>}</>;
}

createRoot(document.getElementById('root')).render(<OfflineProvider><App /></OfflineProvider>);
