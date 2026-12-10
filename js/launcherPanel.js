// The MOON launcher: a floating panel (a full-height sheet on phones) with search, pinned apps,
// recents, places, a live moon phase and power options. Opens from the dock or the Applications icon.
import { el, clear, isTouch } from './dom.js';
import { icon, kindIcon } from './icons.js';
import { BIN, VirtualFS } from './filesystem.js';
import * as settings from './settings.js';

const PLACES = [['Documents', '/Documents', 'folder'], ['Pictures', '/Pictures', 'image'], ['Downloads', '/Downloads', 'folder'], ['Desktop', '/Desktop', 'folder'], ['Recycle Bin', BIN, 'trash']];

export class LauncherPanel {
  constructor({ fs, launcher, apps, onPower }) {
    this.fs = fs; this.launcher = launcher; this.apps = apps; this.onPower = onPower;
    this.root = document.getElementById('launcher');
    this.view = 'home';
    this.results = [];
    this.active = -1;
    this.onToggle = () => {};
    this._build();
    document.addEventListener('pointerdown', (e) => { if (this.isOpen && !e.target.closest('#launcher, #launcher-btn, .icon')) this.close(); });
    document.addEventListener('keydown', (e) => { if (this.isOpen && e.key === 'Escape') { if (!this.powerMenu.hidden) this.powerMenu.hidden = true; else this.close(); } });
  }

  get isOpen() { return !this.root.hidden; }

  _build() {
    this.search = el('input', { type: 'search', class: 'lp-search-input', placeholder: 'Search apps and files', 'aria-label': 'Search apps and files', autocomplete: 'off', spellcheck: 'false' });
    this.search.addEventListener('input', () => { this.active = 0; this._render(); });
    this.search.addEventListener('keydown', (e) => this._onKey(e));
    this.tabHome = el('button', { type: 'button', class: 'lp-tab', text: 'Home', onclick: () => this._setView('home') });
    this.tabApps = el('button', { type: 'button', class: 'lp-tab', text: 'All applications', onclick: () => this._setView('apps') });
    this.content = el('div', { class: 'lp-content' });
    this.rail = el('aside', { class: 'lp-rail' });
    this.powerMenu = el('div', { class: 'lp-power', hidden: true }, [
      ['Log off', 'logoff', 'user'], ['Restart', 'restart', 'reload'], ['Shut down', 'shutdown', 'power']
    ].map(([label, action, ico]) => el('button', { type: 'button', class: 'lp-row', onclick: () => { this.close(); this.onPower(action); } }, [icon(ico, 18), el('span', { text: label })])));
    const settingsBtn = el('button', { type: 'button', class: 'lp-iconbtn', title: 'Settings', 'aria-label': 'Settings', onclick: () => { this.close(); this.launcher.openApp('settings'); } }, [icon('gear', 20)]);
    const powerBtn = el('button', { type: 'button', class: 'lp-iconbtn', title: 'Power', 'aria-label': 'Power options', onclick: () => { this.powerMenu.hidden = !this.powerMenu.hidden; } }, [icon('power', 20)]);
    this.root.replaceChildren(
      el('header', { class: 'lp-head' }, [
        el('div', { class: 'lp-brand' }, [icon('launcher', 22, 'lp-mark'), el('span', { class: 'lp-word', text: 'MOON' }), el('span', { class: 'lp-os', text: 'OS' })]),
        el('button', { type: 'button', class: 'lp-close', 'aria-label': 'Close launcher', onclick: () => this.close() }, [icon('chevD', 22)])
      ]),
      el('label', { class: 'lp-search' }, [icon('search', 18), this.search]),
      el('div', { class: 'lp-tabs' }, [this.tabHome, this.tabApps]),
      el('div', { class: 'lp-body' }, [this.content, this.rail]),
      el('footer', { class: 'lp-foot' }, [
        el('div', { class: 'lp-user' }, [el('span', { class: 'lp-avatar' }, [icon('user', 18)]), el('span', { text: 'Noelle' })]),
        el('div', { class: 'lp-foot-actions' }, [settingsBtn, powerBtn]),
        this.powerMenu
      ])
    );
  }

  open(view = 'home') {
    this.view = view;
    this.search.value = '';
    this.active = -1;
    this.powerMenu.hidden = true;
    this.root.hidden = false;
    this.root.classList.remove('closing');
    this._render();
    this.onToggle(true);
    if (!isTouch()) this.search.focus();
  }

  close() {
    if (!this.isOpen) return;
    this.onToggle(false);
    if (settings.reducedMotion()) { this.root.hidden = true; return; }
    this.root.classList.add('closing');
    setTimeout(() => { if (this.root.classList.contains('closing')) { this.root.hidden = true; this.root.classList.remove('closing'); } }, 150);
  }

  toggle() { this.isOpen && !this.root.classList.contains('closing') ? this.close() : this.open('home'); }

  _setView(view) { this.view = view; this.search.value = ''; this._render(); }

  _run(fn) { this.close(); fn(); }

  _appTile(app) {
    return el('button', { type: 'button', class: 'lp-tile', onclick: () => this._run(() => this.launcher.openApp(app.id)) }, [
      el('span', { class: 'lp-tile-ico' }, [icon(app.icon, 24)]), el('span', { class: 'lp-tile-name', text: app.name })
    ]);
  }

  _row(ico, title, sub, fn, extra = '') {
    return el('button', { type: 'button', class: 'lp-row ' + extra, onclick: () => this._run(fn) }, [
      icon(ico, 20), el('span', { class: 'lp-row-text' }, [el('span', { class: 'lp-row-title', text: title }), sub ? el('span', { class: 'lp-row-sub', text: sub }) : null])
    ]);
  }

  _recent() {
    const out = [];
    for (const r of settings.get('recent')) {
      if (r.type === 'app') {
        const app = this.apps.find((a) => a.id === r.id);
        if (app) out.push({ ico: app.icon, title: app.name, sub: 'Application', run: () => this.launcher.openApp(app.id) });
      } else {
        const info = this.fs.stat(r.id);
        if (info && info.type === 'file') out.push({ ico: kindIcon(info.kind), title: info.name, sub: VirtualFS.parent(info.path), run: () => this.launcher.openPath(info.path) });
      }
      if (out.length >= 5) break;
    }
    return out;
  }

  _section(title, ...children) { return el('section', { class: 'lp-section' }, [el('h3', { class: 'lp-title', text: title }), ...children]); }

  _render() {
    this.tabHome.classList.toggle('on', this.view === 'home' && !this.search.value);
    this.tabApps.classList.toggle('on', this.view === 'apps' && !this.search.value);
    this.root.dataset.view = this.search.value.trim() ? 'search' : this.view;
    const q = this.search.value.trim();
    clear(this.content);
    this.results = [];
    if (q) this._renderSearch(q);
    else if (this.view === 'apps') {
      this.content.append(this._section('All applications', el('div', { class: 'lp-list' }, this.apps.map((app) =>
        this._row(app.icon, app.name, app.desc || '', () => this.launcher.openApp(app.id))))));
    } else {
      const recent = this._recent();
      this.content.append(
        this._section('Pinned', el('div', { class: 'lp-grid' }, this.apps.filter((a) => a.pinned).map((a) => this._appTile(a)))),
        this._section('Recent', recent.length
          ? el('div', { class: 'lp-list' }, recent.map((r) => this._row(r.ico, r.title, r.sub, r.run)))
          : el('p', { class: 'lp-empty', text: 'Nothing opened yet.' }))
      );
    }
    this._renderRail();
  }

  _renderSearch(q) {
    const ql = q.toLowerCase();
    const apps = this.apps.filter((a) => a.name.toLowerCase().includes(ql) || (a.desc || '').toLowerCase().includes(ql));
    const files = this.fs.search(q, 8);
    for (const a of apps) this.results.push({ ico: a.icon, title: a.name, sub: 'Application', run: () => this.launcher.openApp(a.id) });
    for (const f of files) this.results.push({ ico: kindIcon(f.kind), title: f.name, sub: VirtualFS.parent(f.path), run: () => this.launcher.openPath(f.path) });
    if (!this.results.length) { this.content.append(el('p', { class: 'lp-empty', text: 'No apps or files match "' + q + '".' })); return; }
    this.active = Math.min(Math.max(this.active, 0), this.results.length - 1);
    const rows = this.results.map((r, i) => this._row(r.ico, r.title, r.sub, r.run, i === this.active ? 'active' : ''));
    this.content.append(
      apps.length ? this._section('Applications', ...rows.slice(0, apps.length)) : null,
      files.length ? this._section('Files and folders', ...rows.slice(apps.length)) : null
    );
  }

  _renderRail() {
    this.rail.replaceChildren(
      this._section('Places', ...PLACES.map(([label, path, ico]) => this._row(ico === 'trash' && (this.fs.list(BIN) || []).length ? 'trashFull' : ico, label, '', () => this.launcher.openApp('explorer', { path }))))
    );
  }

  _onKey(e) {
    if (!this.results.length) { if (e.key === 'Enter' && !this.search.value.trim()) e.preventDefault(); return; }
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      this.active = (this.active + (e.key === 'ArrowDown' ? 1 : -1) + this.results.length) % this.results.length;
      this.content.querySelectorAll('.lp-row').forEach((row, i) => row.classList.toggle('active', i === this.active));
      const row = this.content.querySelectorAll('.lp-row')[this.active];
      if (row) row.scrollIntoView({ block: 'nearest' });
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const r = this.results[Math.max(0, this.active)];
      if (r) this._run(r.run);
    }
  }
}
