import { VirtualFS } from './filesystem.js';
import { Dialogs } from './dialogs.js';
import * as settings from './settings.js';

// Starts applications and routes files to the application that handles them.
export class Launcher {
  constructor({ fs, wm, apps }) {
    this.fs = fs;
    this.wm = wm;
    this.apps = apps;
    this.byId = new Map(apps.map((a) => [a.id, a]));
    this.dialogs = new Dialogs(wm, fs);
    this.clipboard = null; // { mode: 'copy' | 'cut', path } shared by all Explorer windows
    this.toast = () => {}; // replaced by the desktop with the notification centre
  }

  launch(appId, params = {}, opts = {}) {
    const app = this.byId.get(appId);
    if (!app) throw new Error('Unknown application: ' + appId);
    const [width, height] = app.size;
    const win = this.wm.create({ appId, title: app.name, width, height, iconName: app.icon, ...opts });
    let instance;
    try {
      instance = app.mount({ win, body: win.body, fs: this.fs, launcher: this, wm: this.wm }, params) || {};
    } catch (err) {
      console.error(err);
      win.close();
      this.dialogs.alert('Error', app.name + ' could not be started.');
      return null;
    }
    win.getParams = instance.getParams || (() => ({}));
    win.onClose = instance.destroy || null;
    return win;
  }

  // True when the same thing was activated a moment ago (double-taps, double-clicks on slow machines).
  _duplicate(key) {
    const now = Date.now();
    const dup = this._last && this._last.key === key && now - this._last.at < 450;
    this._last = { key, at: now };
    return dup;
  }

  // User-initiated launch: remembers it as recent and re-uses single-instance apps (e.g. Settings).
  openApp(appId, params = {}) {
    const app = this.byId.get(appId);
    if (!app || this._duplicate('app:' + appId + JSON.stringify(params))) return null;
    settings.addRecent('app', appId);
    if (app.single) {
      const existing = this.wm.list().find((w) => w.appId === appId);
      if (existing) { existing.focus(); return existing; }
    }
    return this.launch(appId, params);
  }

  // Open a file or folder from the simulated filesystem.
  openPath(path) {
    const info = this.fs.stat(path);
    if (!info) {
      this.dialogs.alert('Not found', 'Cannot find ' + VirtualFS.normalize(path));
      return null;
    }
    if (info.type === 'folder') return this.launch('explorer', { path: info.path });
    if (this._duplicate('file:' + info.path)) return null;
    const app = this.apps.find((a) => a.handles && a.handles.includes(info.kind));
    if (!app) {
      this.dialogs.alert('Cannot open file', 'No application is available to open "' + info.name + '".');
      return null;
    }
    settings.addRecent('file', info.path);
    return this.launch(app.id, { path: info.path });
  }
}
