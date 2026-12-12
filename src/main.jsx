import React, { lazy, Suspense, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource/inter/latin-400.css';
import '@fontsource/inter/latin-500.css';
import '@fontsource/inter/latin-600.css';
import '@fontsource/inter/latin-700.css';
import { findModel, models } from '../models/index.js';
import MainMenu from './menu/MainMenu.jsx';
import Collections from './menu/Collections.jsx';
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

function App() {
  const [url, setUrl] = useState(() => new URL(window.location.href));
  const [selection, setSelection] = useState(readSelection);
  const path = url.pathname.replace(/\/$/, '');
  const building = path === '/build';
  const collectionRoute = /^\/my-collections(?:\/([^/]+))?$/.exec(path);
  const inCollections = collectionRoute !== null;
  const collectionModel = inCollections ? findModel(collectionRoute[1]) : undefined;
  const requested = building && findModel(url.searchParams.get('model'));
  const model = requested || selection;

  useEffect(() => {
    const followHistory = () => setUrl(new URL(window.location.href));
    window.addEventListener('popstate', followHistory);
    return () => window.removeEventListener('popstate', followHistory);
  }, []);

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

  if (building) {
    return (
      <Suspense fallback={<main aria-busy="true" aria-label={model.name} />}>
        <Workbench key={model.slug} model={model} onBack={() => navigate('/')} />
      </Suspense>
    );
  }
  if (inCollections) {
    return <Collections models={models} selected={selection} detail={collectionModel}
      onNavigate={navigate} onSelect={selectModel} onBack={() => backTo(collectionModel ? collectionsPath : '/')} />;
  }
  return <MainMenu model={selection} onCollections={() => navigate(collectionsPath)}
    onBuild={() => navigate(buildUrl(selection))} />;
}

createRoot(document.getElementById('root')).render(<App />);
