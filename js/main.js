import { VirtualFS } from './filesystem.js';
import { WindowManager } from './windowManager.js';
import { Launcher } from './launcher.js';
import { Desktop } from './desktop.js';
import { apps } from './apps/index.js';
import { loadContent } from './content.js';
import { mountWallpaper } from './wallpaper.js';
import * as persist from './persistence.js';
import * as settings from './settings.js';
import { show, runBoot, runLogin } from './startup.js';
import { resetStoryMusic } from './storyMusic.js';

settings.init();
const wallpaper = mountWallpaper(document.getElementById('wallpaper'), settings.get('wallpaper'));
settings.onChange((key, value) => { if (key === 'wallpaper') wallpaper.set(value); });

const fs = new VirtualFS();

// Saved user changes first, then the files from content/ are merged underneath them.
async function loadFilesystem() {
  fs.load(persist.load('filesystem'));
  const { entries, error } = await loadContent();
  fs.syncContent(entries);
  if (error) {
    console.warn('Content could not be loaded:', error);
    desktop.notify('Content not loaded', 'Files from the content folder could not be loaded (' + error + '). Serve this folder over HTTP (npm start) or use the single-file build. Your saved data is unaffected.');
  }
}

// Only runtime changes are saved; content/ files are re-read on every start.
fs.onChange((kind) => { if (kind === 'user') persist.saveSoon('filesystem', () => fs.serialize()); });

const wm = new WindowManager(document.getElementById('windows'));
const launcher = new Launcher({ fs, wm, apps });
const desktop = new Desktop({ fs, wm, launcher, apps });
persist.onError(() => desktop.notify('Changes not saved',
  'This browser would not let the PC save data (storage may be full or disabled, for example in private browsing). Your changes will be lost when the page closes.'));

// Stop pinch-zoom on iOS Safari and accidental zoom on the desktop surface.
for (const type of ['gesturestart', 'gesturechange', 'gestureend']) document.addEventListener(type, (e) => e.preventDefault());
document.addEventListener('dblclick', (e) => { if (e.target.closest('#icons, #dock, #tray')) e.preventDefault(); });

async function main() {
  let fullBoot = true;
  for (;;) {
    if (fullBoot) {
      show('boot');
      await Promise.all([runBoot(), loadFilesystem(), wallpaper.ready()]);
    }
    show('login');
    await runLogin();
    show('desktop');
    const action = await desktop.run();
    if (action === 'shutdown') {
      persist.flushAll();
      show('off');
      setTimeout(() => location.reload(), 1100);
      return;
    }
    fullBoot = action === 'restart';
    if (fullBoot) resetStoryMusic();
  }
}

main().catch((err) => console.error('Fatal startup error', err));
