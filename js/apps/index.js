import explorer from './explorer.js';
import browser from './browser.js';
import textEditor from './textEditor.js';
import imageViewer from './imageViewer.js';
import settingsApp from './settingsApp.js';
import musicPlayer from './musicPlayer.js';

// To add an application: create a module with { id, name, icon, desc, size, pinned, mount() } and list it here.
// `handles` lists the file kinds it opens; `single: true` keeps one window; `pinned` puts it in the dock and launcher.
export const apps = [explorer, browser, textEditor, imageViewer, settingsApp, musicPlayer];
