import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';

const Offline = createContext(null);
export const useOffline = () => useContext(Offline);

const supported = import.meta.env.PROD && window.isSecureContext
  && 'serviceWorker' in navigator && 'caches' in window;

export default function OfflineProvider({ children }) {
  const [online, setOnline] = useState(navigator.onLine);
  const [catalog, setCatalog] = useState(null);
  const [saved, setSaved] = useState(new Set());
  const [pending, setPending] = useState(null);
  const [error, setError] = useState('');
  const [failed, setFailed] = useState(false);
  const [prompt, setPrompt] = useState(null);
  const [installed, setInstalled] = useState(() =>
    window.matchMedia('(display-mode: standalone)').matches || !!navigator.standalone);

  const refresh = useCallback(async () => {
    if (!supported || !navigator.serviceWorker.controller) return;
    try {
      // Only an active worker with a complete shell can supply this inventory.
      const result = await (await fetch('/offline-kits.json')).json();
      const cache = await caches.open(result.kitCache);
      const keys = await cache.keys();
      setSaved(new Set(keys.map((key) => new URL(key.url).pathname)));
      setCatalog(result);
      setFailed(false);
    } catch {
      setCatalog(null);
      setSaved(new Set());
      setFailed(true);
    }
  }, []);

  useEffect(() => {
    const update = () => { setOnline(navigator.onLine); refresh(); };
    const onPrompt = (event) => { event.preventDefault(); setPrompt(event); };
    const onInstalled = () => { setInstalled(true); setPrompt(null); };
    window.addEventListener('online', update);
    window.addEventListener('offline', update);
    window.addEventListener('focus', update);
    window.addEventListener('beforeinstallprompt', onPrompt);
    window.addEventListener('appinstalled', onInstalled);
    if (supported) {
      navigator.serviceWorker.addEventListener('controllerchange', refresh);
      refresh();
      navigator.serviceWorker.register('/sw.js').then(({ installing }) => {
        installing?.addEventListener('statechange', () => {
          if (installing.state === 'redundant' && !navigator.serviceWorker.controller) setFailed(true);
        });
      }).catch(() => { if (!navigator.serviceWorker.controller) setFailed(true); });
    }
    return () => {
      window.removeEventListener('online', update);
      window.removeEventListener('offline', update);
      window.removeEventListener('focus', update);
      window.removeEventListener('beforeinstallprompt', onPrompt);
      window.removeEventListener('appinstalled', onInstalled);
      if (supported) navigator.serviceWorker.removeEventListener('controllerchange', refresh);
    };
  }, [refresh]);

  async function toggle(model) {
    const path = model.geometry;
    if (pending || !catalog?.kits[path]) return;
    setError('');
    setPending(path);
    try {
      const cache = await caches.open(catalog.kitCache);
      if (saved.has(path)) await cache.delete(path);
      else {
        // Integrity also rejects a host returning the SPA fallback for a missing model.
        const response = await fetch(path, { integrity: catalog.kits[path].integrity });
        if (!response.ok) throw new Error();
        await cache.put(path, response);
      }
      await refresh();
    } catch (err) {
      setError(err.name === 'QuotaExceededError' ? 'Storage is full. Remove a download and try again.'
        : 'Could not update ' + model.name + '. Check your connection and available storage.');
    } finally {
      setPending(null);
    }
  }

  let status = '';
  if (!supported) status = import.meta.env.DEV ? 'Offline kits are available in the production build.'
    : 'Offline kits need a supported browser on HTTPS.';
  else if (failed) status = 'Offline storage is unavailable. Check site permissions and reload while online.';
  else if (!catalog) status = 'Preparing Kito for offline play…';

  return <Offline.Provider value={{
    online, saved, pending, toggle, error, status, catalog, installed,
    install: prompt && (async () => { setPrompt(null); await prompt.prompt(); }),
  }}>{children}</Offline.Provider>;
}
