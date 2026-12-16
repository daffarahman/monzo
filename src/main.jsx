import React, { lazy, Suspense, useCallback, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource/inter/latin-400.css';
import '@fontsource/inter/latin-500.css';
import '@fontsource/inter/latin-600.css';
import '@fontsource/inter/latin-700.css';
import { findModel, models } from '../models/index.js';
import MainMenu from './menu/MainMenu.jsx';
import BoxOpening from './menu/BoxOpening.jsx';
import Collections from './menu/Collections.jsx';
import { SAVED_COLORS_KEY, SAVED_PAINTS_KEY, readProgress, readSavedColors, readSavedPaints, savePaints, saveSavedColors } from './workbench/kit.js';
import { samePaint } from './workbench/finishes.js';
import './style.css';
import './menu/menu.css';

const Workbench = lazy(() => import('./workbench/Workbench.jsx'));
const selectionKey = 'monzo:current-model';
const collectionsPath = '/my-collections';
const buildUrl = (model) => '/build?' + new URLSearchParams({ model: model.slug });

function readSelection() {
  try {
    return findModel(localStorage.getItem(selectionKey)) ?? models[0];
  } catch {
    return models[0];
  }
}

function BuildSession({ model, origin, ...props }) {
  // Check once per visit. Removing the last part must leave Undo accessible.
  const [opening, setOpening] = useState(() => !!origin || !readProgress(model).started);
  const finishOpening = useCallback(() => setOpening(false), []);
  return <>
    <Suspense fallback={<main aria-busy="true" aria-label={model.name} />}>
      <Workbench model={model} opening={opening} {...props} />
    </Suspense>
    {opening && <BoxOpening model={model} origin={origin} onFinish={finishOpening} />}
  </>;
}

function App() {
  const [url, setUrl] = useState(() => new URL(window.location.href));
  const [selection, setSelection] = useState(readSelection);
  const [viewModel, setViewModel] = useState(false);
  const [savedColors, setSavedColors] = useState(() => readSavedColors(models));
  const [savedPaints, setSavedPaints] = useState(readSavedPaints);
  const [origin, setOrigin] = useState(null);
  const path = url.pathname.replace(/\/$/, '');
  const building = path === '/build';
  const collectionRoute = /^\/my-collections(?:\/([^/]+))?$/.exec(path);
  const inCollections = collectionRoute !== null;
  const collectionModel = inCollections ? findModel(collectionRoute[1]) : undefined;
  const requested = building && findModel(url.searchParams.get('model'));
  const model = requested || selection;

  useEffect(() => {
    const followHistory = () => {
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
    if (building && !requested) {
      window.history.replaceState(null, '', buildUrl(model));
      setUrl(new URL(window.location.href));
    }
    if (requested) setSelection(requested);
    try {
      localStorage.setItem(selectionKey, model.slug);
    } catch {
      // Selection still works in memory when browser storage is unavailable.
    }
  }, [building, requested, model]);

  useEffect(() => {
    document.title = collectionModel?.name ?? (inCollections ? 'My Collections' : model.name);
  }, [collectionModel, inCollections, model.name]);

  function navigate(to, replace = false) {
    if (replace) window.history.replaceState(null, '', to);
    else window.history.pushState({ from: path || '/' }, '', to);
    setUrl(new URL(window.location.href));
  }

  function backTo(to) {
    if (window.history.state?.from === to) window.history.back();
    else navigate(to, true);
  }

  function selectModel(nextModel) {
    setSelection(nextModel);
    navigate('/', true);
  }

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

  if (building) {
    return <BuildSession key={model.slug} model={model} origin={origin} viewModel={viewModel}
      savedColors={savedColors} onSaveColor={saveColor} savedPaints={savedPaints} onSavePaint={savePaint}
      onBack={() => navigate('/')} />;
  }
  if (inCollections) {
    return <Collections models={models} selected={selection} detail={collectionModel}
      onNavigate={navigate} onSelect={selectModel} onBack={() => backTo(collectionModel ? collectionsPath : '/')} />;
  }
  return <MainMenu model={selection} onCollections={() => navigate(collectionsPath)}
    onBuild={(completed, origin) => {
      setOrigin(origin);
      setViewModel(completed);
      navigate(buildUrl(selection));
    }} />;
}

createRoot(document.getElementById('root')).render(<App />);
