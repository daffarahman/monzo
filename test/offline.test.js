import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { runInNewContext } from 'node:vm';

const source = readFileSync(new URL('../src/offline/worker.js', import.meta.url), 'utf8');
const origin = 'https://kito.test';
const glb = '/assets/kit-current.glb';
const shell = { '/index.html': 'hash-a', '/assets/workbench.js': 'hash-b' };

function worker() {
  const events = {};
  const removed = [];
  const assets = new Map();
  const caches = {
    keys: async () => ['other-app', 'kito-app-old', 'kito-app-current', 'kito-kits-v1'],
    delete: async (key) => removed.push(key),
    match: async (path, { cacheName }) => assets.get(cacheName + path),
    open: async (name) => ({
      addAll: async (requests) => {
        for (const request of requests) assets.set(name + request.url, request.integrity);
      },
      keys: async () => [glb, '/assets/kit-old.glb'].map((path) => ({ url: origin + path })),
      delete: async (request) => removed.push(request.url),
    }),
  };
  runInNewContext(source, {
    self: { location: { origin }, addEventListener: (name, handler) => events[name] = handler,
      clients: { claim: async () => {} } },
    version: 'current', shell, kits: { [glb]: { bytes: 430 } }, caches, URL, Response,
    Request: class { constructor(url, { integrity }) { this.url = url; this.integrity = integrity; } },
    fetch: async ({ url }) => 'network ' + url,
  });
  const dispatch = (type, request) => {
    let result;
    const capture = (promise) => { result = promise; };
    events[type]({ request, waitUntil: capture, respondWith: capture });
    return result;
  };
  const get = (path, mode = 'cors', method = 'GET') => dispatch('fetch', { url: new URL(path, origin).href, mode, method });
  return { dispatch, get, assets, removed };
}

test('installation caches the shared app, while kit geometry is opt-in', async () => {
  const { dispatch, get, assets } = worker();
  await dispatch('install');
  assert.equal(assets.size, 2);
  assert.equal(await get('/assets/workbench.js'), 'hash-b');
  const { kits, kitCache } = await (await get('/offline-kits.json')).json();
  assert.equal(kits[glb].bytes, 430);
  assert.equal(await get(glb), 'network ' + origin + glb);
  assert.equal(assets.size, 2);
  assets.set(kitCache + glb, 'downloaded');
  assert.equal(await get(glb), 'downloaded');
});

test('only Kito navigations fall back to the cached app', async () => {
  const { dispatch, get } = worker();
  await dispatch('install');
  for (const path of ['/', '/build?model=test&copy=test.2', '/my-collections?area=bench', '/hobby-room/', '/my-collections/test']) {
    assert.equal(await get(path, 'navigate'), 'hash-a');
  }
  assert.equal(get('/build'), undefined);
  assert.equal(get('/api/private', 'navigate'), undefined);
  assert.equal(get('/assets/workbench.js', 'cors', 'POST'), undefined);
  assert.equal(get('https://another.test/build', 'navigate'), undefined);
});

test('activation only deletes stale Kito shells and superseded downloads', async () => {
  const { dispatch, removed } = worker();
  await dispatch('activate');
  assert.deepEqual(removed, ['kito-app-old', origin + '/assets/kit-old.glb']);
});
