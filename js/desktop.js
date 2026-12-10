import { el, clear, isTouch, formatTime, greeting } from './dom.js';
import { icon, kindIcon } from './icons.js';
import { BIN } from './filesystem.js';
import * as persist from './persistence.js';
import * as settings from './settings.js';
import { Dock, SystemPanel } from './dock.js';
import { LauncherPanel } from './launcherPanel.js';
import { Notifications } from './notifications.js';

// Desktop shortcuts. "Applications" opens the launcher's application list.
const SHORTCUTS = [
  { key: 'files', label: 'My Files', icon: () => 'folder', open: (d) => d.launcher.openApp('explorer') },
  { key: 'browser', label: 'MOON Browser', icon: () => 'moonSpark', open: (d) => d.launcher.openApp('browser') },
  { key: 'apps', label: 'Applications', icon: () => 'apps', open: (d) => d.panel.open('apps') },
  { key: 'bin', label: 'Recycle Bin', icon: (d) => ((d.fs.list(BIN) || []).length ? 'trashFull' : 'trash'), open: (d) => d.launcher.openApp('explorer', { path: BIN }) }
];

export class Desktop {
  constructor({ fs, wm, launcher, apps }) {
    this.fs = fs; this.wm = wm; this.launcher = launcher; this.apps = apps;
    this.running = false;
    this.resolveRun = null;
    this.selected = null;
    this.notices = [];
    this.iconsEl = document.getElementById('icons');
    this.cwTime = document.getElementById('cw-time');
    this.cwDate = document.getElementById('cw-date');

    this.notifications = new Notifications(document.getElementById('toasts'));
    launcher.toast = (opts) => this.notifications.show(opts);
    this.panel = new LauncherPanel({ fs, launcher, apps, onPower: (action) => this._finish(action) });
    this.dock = new Dock({ wm, launcher, apps, panel: this.panel });
    this.system = new SystemPanel({ panel: this.panel });

    fs.onChange(() => { if (this.running) this.renderIcons(); });
    wm.on(() => { if (this.running) persist.saveSoon('desktop', () => this.wm.snapshot()); });
    settings.onChange((k) => { if (k === 'clock24') this._tick(); });
    document.getElementById('desktop').addEventListener('pointerdown', (e) => {
      if (e.target.id === 'desktop' || e.target.id === 'icons' || e.target.id === 'clock-widget') {
        this.selected = null;
        for (const b of this.iconsEl.children) b.classList.remove('selected');
      }
    });
    setInterval(() => this._tick(), 1000);
    this._tick();
  }

  // Shows the desktop until the user logs off, restarts or shuts down; resolves with that action.
  async run() {
    const saved = persist.load('desktop');
    this.running = true;
    this.renderIcons();
    this.dock.sync();
    this._restore(saved);
    for (const [title, message] of this.notices.splice(0)) this.launcher.dialogs.alert(title, message);
    const hour = new Date().getHours();
    this.notifications.show({ icon: hour >= 6 && hour < 18 ? 'sun' : 'moon', message: greeting() + ', Noelle.', timeout: 4200 });
    return new Promise((resolve) => { this.resolveRun = resolve; });
  }

  // Message the person must acknowledge (errors); shown now or as soon as the desktop is up.
  notify(title, message) {
    if (this.running) this.launcher.dialogs.alert(title, message);
    else this.notices.push([title, message]);
  }

  async _finish(action) {
    if (!this.running) return;
    this.panel.close(); this.system.close(); this.dock.closeList();
    this.running = false;
    const snapshot = this.wm.snapshot();
    persist.saveSoon('desktop', () => snapshot);
    persist.flushAll();
    this.wm.closeAll();
    this.dock.sync();
    const resolve = this.resolveRun;
    this.resolveRun = null;
    if (resolve) resolve(action);
  }

  _restore(saved) {
    if (!saved || !Array.isArray(saved.windows)) return;
    this.wm.batch(() => {
      for (const w of saved.windows.slice(0, 20)) {
        if (!w || !this.launcher.byId.has(w.appId)) continue;
        try {
          this.launcher.launch(w.appId, w.params && typeof w.params === 'object' ? w.params : {}, { bounds: w.bounds, minimized: !!w.minimized, maximized: !!w.maximized });
        } catch (err) { console.error('Could not restore window', err); }
      }
    });
  }

  _tick() {
    const d = new Date();
    this.cwTime.textContent = formatTime(d, settings.get('clock24'));
    this.cwDate.textContent = d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' }) + '  ·  ' + d.toLocaleDateString(undefined, { weekday: 'short' });
    this.system.tick(d);
  }

  renderIcons() {
    const items = SHORTCUTS.map((s) => ({ key: 'sc:' + s.key, ico: s.icon(this), label: s.label, open: () => s.open(this) }));
    for (const info of this.fs.list('/Desktop') || []) {
      items.push({ key: 'file:' + info.path, ico: kindIcon(info.kind), label: info.name, open: () => this.launcher.openPath(info.path) });
    }
    if (!items.some((i) => i.key === this.selected)) this.selected = null;
    clear(this.iconsEl);
    for (const item of items) {
      const btn = el('button', { type: 'button', class: 'icon' + (item.key === this.selected ? ' selected' : ''), dataset: { key: item.key } }, [
        icon(item.ico, 34, 'lg'),
        el('span', { class: 'label', text: item.label })
      ]);
      btn.addEventListener('click', (e) => { e.stopPropagation(); this._select(item.key); if (isTouch()) item.open(); });
      btn.addEventListener('dblclick', () => { if (!isTouch()) item.open(); });
      btn.addEventListener('keydown', (e) => { if (e.key === 'Enter') item.open(); });
      this.iconsEl.append(btn);
    }
  }

  _select(key) {
    this.selected = key;
    for (const b of this.iconsEl.children) b.classList.toggle('selected', b.dataset.key === key);
    this.panel.close(); this.system.close();
  }
}
