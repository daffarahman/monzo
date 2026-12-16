# Kito

Kito is a browser-based 3D model kit workbench built with React, Three.js and React Three Fiber.

## Run locally

Use `pnpm install` and `pnpm dev` for development. Run `node --test` for the test suite.

To test installation and offline play, run `pnpm build` and then `pnpm preview`. Open the preview address in a regular browser window. Only production builds register the service worker. The development and preview ports have separate saves, so transfer a save file if you want to continue an existing build.

## Play anywhere

- Open **Play anywhere → Offline kits** on the main menu. Choose **Install Kito** for the browser prompt or installation instructions.
- While connected, tap a kit to download it. Wait for the **Offline** mark before disconnecting. All copies of that kit share one download. You can also manage the download under **My Collections → Kit info**. Removing a download leaves your builds intact.
- To move progress, open **Play anywhere → Save files → Export save**. Transfer the JSON file to the next device. Choose **Import save**, review the changes and confirm. Each transfer is a snapshot. Export again after building on the other device.
- The file includes kit copies, fitted parts, paint, stickers, saved palettes, display settings, the selected build, manual spread, tray and 3D view. Download the 3D models separately on each device. Live camera access and undo history stay in the current session.
- Import adds missing builds and combines palettes. If the same build differs, Kito keeps both versions by default. Choose **Replace** only if you want the file's version to overwrite the matching local builds. Export a backup before clearing site data or changing browsers.

## Hosting

Serve the contents of `dist/` at the root of an [HTTPS origin or a local loopback address](https://developer.mozilla.org/en-US/docs/Web/Progressive_web_apps/Guides/Making_PWAs_installable). Route direct visits to `/build`, `/my-collections`, `/my-collections/:id` and `/hobby-room` to `index.html`. Serve `sw.js` as JavaScript with revalidation enabled. Keep the built files byte-for-byte intact because offline caching checks their hashes.

The worker caches the app, shared artwork and lazy workbench code on first load. Full model files are opt-in. [Worker updates](https://web.dev/articles/service-worker-lifecycle) take effect after the previous tabs and app windows close. Unchanged models stay downloaded across updates. A revised model needs a new download.
