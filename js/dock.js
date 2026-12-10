// The floating dock (launcher button + apps with running indicators) and the system panel
// (tray pill with network/battery/clock, plus the quick settings popover).
import { el, formatTime } from './dom.js';
import { icon } from './icons.js';
import { moonPhase } from './moon.js';
import * as settings from './settings.js';

function hideAnimated(node) {
  if (node.hidden) return;
  if (settings.reducedMotion()) { node.hidden = true; return; }
  node.classList.add('closing');
  setTimeout(() => { node.hidden = true; node.classList.remove('closing'); }, 150);
}

export class Dock {
  constructor({ wm, launcher, apps, panel }) {
    this.wm = wm; this.launcher = launcher; this.apps = apps; this.panel = panel;
    this.dockApps = document.getElementById('dock-apps');
    this.launcherBtn = document.getElementById('launcher-btn');
    this.winlist = document.getElementById('winlist');
    this.signature = '';
    this.itemById = new Map();

    this.launcherBtn.replaceChildren(icon('launcher', 24));
    this.launcherBtn.addEventListener('click', () => this.panel.toggle());
    this.panel.onToggle = (open) => this.launcherBtn.classList.toggle('open', open);
    wm.on(() => this.sync());
    document.addEventListener('pointerdown', (e) => { if (!this.winlist.hidden && !e.target.closest('#winlist, .dock-item')) this.closeList(); });
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape') this.closeList(); });
    this.sync();
  }

  windowsOf(appId) { return this.wm.list().filter((w) => w.appId === appId && !w.transient); }

  sync() {
    const running = new Set(this.wm.list().filter((w) => !w.transient).map((w) => w.appId));
    const shown = this.apps.filter((a) => a.pinned || running.has(a.id));
    const sig = shown.map((a) => a.id).join(',');
    if (sig !== this.signature) {
      this.signature = sig;
      this.itemById.clear();
      this.dockApps.replaceChildren(...shown.map((app) => {
        const item = el('button', { type: 'button', class: 'dock-item', 'aria-label': app.name, title: app.name, dataset: { label: app.name, app: app.id } }, [icon(app.icon, 22), el('span', { class: 'dot' })]);
        item.addEventListener('click', () => this.activate(app, item));
        this.itemById.set(app.id, item);
        return item;
      }));
    }
    for (const [id, item] of this.itemById) {
      const wins = this.windowsOf(id);
      item.classList.toggle('running', wins.length > 0);
      item.classList.toggle('focused', wins.some((w) => w === this.wm.focused && !w.minimized));
      item.classList.toggle('minimized', wins.length > 0 && wins.every((w) => w.minimized));
      item.dataset.count = String(wins.length);
    }
  }

  activate(app, item) {
    const wins = this.windowsOf(app.id);
    this.panel.close();
    if (wins.length === 0) { this.launcher.openApp(app.id); this.closeList(); return; }
    if (wins.length === 1) { this.closeList(); this.wm.toggleFromTaskbar(wins[0]); return; }
    this.showList(app, item, wins);
  }

  showList(app, item, wins) {
    const list = this.winlist;
    list.replaceChildren(
      ...wins.map((w) => el('button', { type: 'button', class: 'wl-row' + (w === this.wm.focused ? ' current' : ''), onclick: () => { this.closeList(); w.focus(); } }, [icon(app.icon, 16), el('span', { text: w.title })])),
      el('button', { type: 'button', class: 'wl-row wl-new', onclick: () => { this.closeList(); this.launcher.openApp(app.id); } }, [icon('folderPlus', 16), el('span', { text: 'New window' })])
    );
    list.hidden = false;
    list.classList.remove('closing');
    const r = item.getBoundingClientRect();
    list.style.left = Math.max(8, Math.min(window.innerWidth - list.offsetWidth - 8, r.left + r.width / 2 - list.offsetWidth / 2)) + 'px';
    list.style.bottom = (window.innerHeight - r.top + 10) + 'px';
  }

  closeList() { hideAnimated(this.winlist); }
}

// ---- System panel: tray pill + quick settings -----------------------------------------------
export class SystemPanel {
  constructor({ panel }) {
    this.launcherPanel = panel;
    this.tray = document.getElementById('tray');
    this.quick = document.getElementById('quick');
    this.battery = null;
    this.netIcon = el('span', { class: 'tray-net' });
    this.batIcon = el('span', { class: 'tray-bat' });
    this.batText = el('span', { class: 'tray-pct' });
    this.dndIcon = el('span', { class: 'tray-dnd' });
    this.timeEl = el('span', { class: 'tray-time' });
    this.dateEl = el('span', { class: 'tray-date' });
    this.tray.replaceChildren(this.dndIcon, this.netIcon, this.batIcon, this.batText, el('span', { class: 'tray-clock' }, [this.timeEl, this.dateEl]));
    this.tray.addEventListener('click', () => this.toggle());
    this.buildQuick();
    this.updateNet(); this.updateDnd();
    window.addEventListener('online', () => this.updateNet());
    window.addEventListener('offline', () => this.updateNet());
    settings.onChange((k) => { if (k === 'dnd') this.updateDnd(); this.syncQuick(); });
    if (navigator.getBattery) navigator.getBattery().then((b) => {
      this.battery = b;
      for (const ev of ['levelchange', 'chargingchange']) b.addEventListener(ev, () => this.updateBattery());
      this.updateBattery();
    }).catch(() => {});
    document.addEventListener('pointerdown', (e) => { if (!this.quick.hidden && !e.target.closest('#quick, #tray')) this.close(); });
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape') this.close(); });
  }

  tick(date) {
    this.timeEl.textContent = formatTime(date, settings.get('clock24'));
    this.dateEl.textContent = date.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });
    if (this.dateLine) this.dateLine.textContent = date.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' });
  }

  updateNet() {
    const on = navigator.onLine !== false;
    this.netIcon.replaceChildren(icon(on ? 'wifi' : 'wifiOff', 18));
    this.netIcon.title = on ? 'Online' : 'Offline';
    if (this.netText) this.netText.textContent = on ? 'Online' : 'Offline · MOON Browser pages still work';
  }

  updateDnd() {
    const on = settings.get('dnd');
    this.dndIcon.replaceChildren(on ? icon('bellOff', 16) : '');
    this.dndIcon.hidden = !on;
  }

  updateBattery() {
    const b = this.battery;
    if (!b) return;
    const pct = Math.round(b.level * 100);
    const ico = icon('battery', 20);
    const fill = ico.querySelector('.batt-fill');
    if (fill) fill.setAttribute('width', String(Math.max(1.5, 12.9 * b.level)));
    this.batIcon.replaceChildren(ico);
    this.batText.textContent = pct + '%' + (b.charging ? ' ⚡' : '');
    this.batIcon.hidden = false; this.batText.hidden = false;
    if (this.batLine) this.batLine.textContent = 'Battery ' + pct + '%' + (b.charging ? ' (charging)' : '');
  }

  buildQuick() {
    const q = this.quick;
    const phase = moonPhase();
    this.dateLine = el('div', { class: 'q-date' });
    const slider = el('input', { type: 'range', min: '40', max: '100', step: '1', class: 'range', 'aria-label': 'Brightness' });
    slider.addEventListener('input', () => settings.set('brightness', Number(slider.value)));
    this.slider = slider;
    const chip = (key, label, ico) => {
      const b = el('button', { type: 'button', class: 'q-chip', role: 'switch', 'aria-label': label, onclick: () => settings.set(key, !settings.get(key)) }, [icon(ico, 20), el('span', { text: label })]);
      b.dataset.key = key;
      return b;
    };
    this.chips = [chip('dnd', 'Do not disturb', 'bellOff'), chip('reduceMotion', 'Reduce motion', 'sparkle'), chip('clock24', '24-hour clock', 'history')];
    this.netText = el('div', { class: 'q-status' });
    this.batLine = el('div', { class: 'q-status', text: '' });
    q.replaceChildren(
      el('div', { class: 'q-head' }, [
        this.dateLine, el('div', { class: 'q-moon', text: 'Moon: ' + phase.name.toLowerCase() + ', ' + Math.round(phase.illumination * 100) + '% lit' })
      ]),
      el('label', { class: 'q-slider' }, [icon('sun', 18), slider]),
      el('div', { class: 'q-chips' }, this.chips),
      this.netText, this.batLine,
      el('button', { type: 'button', class: 'q-settings', onclick: () => { this.close(); this.launcherPanel.launcher.openApp('settings'); } }, [icon('gear', 18), el('span', { text: 'All settings' }), icon('chevR', 16)])
    );
    this.syncQuick();
    this.updateNet();
  }

  syncQuick() {
    this.slider.value = String(settings.get('brightness'));
    for (const c of this.chips) c.setAttribute('aria-checked', String(!!settings.get(c.dataset.key)));
    for (const c of this.chips) c.classList.toggle('on', !!settings.get(c.dataset.key));
  }

  toggle() {
    if (this.quick.hidden) { this.launcherPanel.close(); this.quick.hidden = false; this.quick.classList.remove('closing'); this.tray.classList.add('open'); this.syncQuick(); }
    else this.close();
  }

  close() { this.tray.classList.remove('open'); hideAnimated(this.quick); }
}
