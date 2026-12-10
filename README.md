# MOON OS (Noelle's PC, browser version)

A fictional desktop operating system that runs entirely in the browser: boot and login, a desktop with a high-resolution cinematic wallpaper, a compact dock and launcher, draggable windows, a simulated filesystem with a Recycle Bin, and five apps. Plain HTML, CSS and JavaScript (ES modules). **No dependencies and no build step required.** Works on desktop, tablet and phone. It never touches the visitor's real files.

## Run it locally

Node.js 18+ is only needed for the tiny dev server (no `npm install`):

```
npm start            # http://localhost:8080
```

Any static server works too (`python3 -m http.server`), but run `npm run manifest` first. ES modules do not load from `file://`; to open it without a server use the single-file build.

## Host it as a website

Upload these to any static host (GitHub Pages, Netlify, Cloudflare Pages, S3...):

```
index.html   css/   js/   assets/   content/   (including content/manifest.json)
```

Do not upload `tools/` or `tests/`. Run `npm run manifest` before uploading so `manifest.json` is current.

## Single-file build

```
npm run build:single      # -> dist/noelles-pc.html
```

One self-contained HTML file with all code, styles, wallpapers **and content** embedded (about 2.3 MB). Open it from disk or upload just that file. Re-run it after changing `content/`.

## Content (journal entries, images, documents)

Everything under `content/` appears in the simulated filesystem at the same path:

```
content/Desktop/            -> /Desktop   (files here also appear as desktop icons)
content/Documents/Journal/  -> /Documents/Journal
content/Pictures/           -> /Pictures
content/Downloads/          -> /Downloads
```

- **Journal entry:** put a `.txt` file in `content/Documents/Journal/`, then run `npm run manifest` (or just refresh when using `npm start`, which regenerates it).
- **Image:** `.png .jpg .jpeg .gif .webp .bmp .svg .avif` in `content/Pictures/` (or anywhere).
- **Documents:** `.txt .md .log .json .csv` open in the Text Editor. Other file types are listed and have Properties but no app opens them yet.
- Any folder structure is mirrored. Files starting with `.` are ignored. Sorting is natural (`Entry 2` before `Entry 10`). Dates come from the files.
- `content/Documents/Journal/Placeholder.txt` is a neutral placeholder; delete it when you have real entries.

## Using MOON OS

- **Launcher** (moon button in the dock, or the Applications shortcut): search apps *and files*, pinned apps, recents, places, power options. Arrow keys + Enter work in search; Esc closes.
- **Dock:** running apps show a gold indicator; click toggles minimize/restore; several windows of one app show a count and a window list.
- **System panel** (pill at the bottom right): date, live moon phase, brightness, Do not disturb, Reduce motion, 12/24-hour clock, online status and battery (where the browser provides it).
- **My Files:** folder tree, breadcrumbs (pencil = type a path), New folder, Open, Rename, Copy, Cut, Paste, Delete, Properties. Delete moves to the **Recycle Bin** (with an Undo notification); the bin supports Restore, Delete forever and Empty. Keys: Enter, F2, Delete, Ctrl+C/X/V, Backspace. On touch: tap selects, tap again opens.
- **Text Editor:** read-only reading view with soft line numbers, text size, wrap, "Open file". **Image Viewer:** image first, controls fade when idle; zoom, fit, 1:1, previous/next, arrow keys. **MOON Browser:** offline fictional pages with history. **Settings:** wallpaper (Dusk, Midnight, Dawn), text size, brightness, clock, motion, notifications, storage and reset.
- **Windows:** drag, resize from any edge/corner, minimize (flies to its dock icon), maximize/restore (or double-click the title bar), close. They stay inside the desktop area. On phones windows open full-screen; use restore to float one and drag it.

## What is saved

In the browser's `localStorage` (per browser and per site): folders and copies you create, renames, moves, Recycle Bin contents, deletions (deleted content stays deleted), settings, recents, and the open windows with their positions. Content files are always re-read from `content/`, so updating content never needs a reset. Saves happen shortly after a change and whenever the tab is hidden or closed. If the browser refuses storage, a message is shown. **Settings > Reset saved data** clears everything.

## Design system

- `css/tokens.css`: colours (midnight navy, charcoal, lunar gold `--gold`, slate `--slate`), type, radii, shadows, motion durations, `--dock-space`. Reduced motion (OS setting or Settings) switches animation off.
- `css/shell.css`: wallpaper, boot, login, desktop, dock, system panel, launcher, notifications. `css/windows.css`: window frames, controls, dialogs. `css/apps.css`: shared components (`.bar`, `.tbtn`, `.field`, `.statusbar`) and each app.
- `js/icons.js`: the icon set (monoline, 24px grid, `currentColor`). Add one by adding a path string; use `icon('name', size)`.
- `assets/wallpapers/`: the wallpaper images (`dusk`, `midnight`, `dawn`; each as `-landscape.jpg` 2560x1440, `-portrait.jpg` 1440x2560 and a `-thumb.jpg`). `js/wallpaper.js` picks landscape or portrait by screen shape and crops with `object-fit: cover`. To use your own artwork, replace those files (keep the names) or add a name to `WALLPAPER_NAMES` in `js/wallpaper.js`, `WALLPAPERS` in `js/settings.js` and the labels in `js/apps/settingsApp.js`.
- `tools/wallpaper-scene.html` + `tools/make_wallpapers.py`: the dev-only renderer that produced the images (a perspective night scene painted at full resolution). `python3 tools/make_wallpapers.py [dusk|midnight|dawn]` regenerates them (needs Playwright and Pillow). The website itself never uses these tools.
- There is no pixel-art rendering anywhere: no `image-rendering: pixelated`, no canvas, no low-resolution textures. Tests assert this.
- Apps: create `js/apps/yourApp.js` exporting `{ id, name, icon, desc, size, pinned, mount() }` and list it in `js/apps/index.js`.

## Tests

```
npm test                                   # filesystem logic (Node)
npm start &                                # then, with Playwright for Python installed:
python3 tests/ui_desktop.py http://localhost:8080/
python3 tests/ui_mobile.py  http://localhost:8080/
```
