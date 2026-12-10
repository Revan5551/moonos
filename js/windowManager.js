import { el, isNarrow } from './dom.js';
import { icon } from './icons.js';
import * as settings from './settings.js';

const MIN_W = 240;
const MIN_H = 140;
const DIRS = ['n', 's', 'e', 'w', 'ne', 'nw', 'se', 'sw'];
let nextId = 1;
let zTop = 1;
const animated = () => !settings.reducedMotion();

function track(target, startEvent, onMove, onEnd) {
  target.setPointerCapture(startEvent.pointerId);
  const end = () => {
    target.removeEventListener('pointermove', onMove);
    target.removeEventListener('pointerup', end);
    target.removeEventListener('pointercancel', end);
    try { target.releasePointerCapture(startEvent.pointerId); } catch (_) { /* already released */ }
    onEnd();
  };
  target.addEventListener('pointermove', onMove);
  target.addEventListener('pointerup', end);
  target.addEventListener('pointercancel', end);
}

class AppWindow {
  constructor(wm, opts) {
    this.wm = wm;
    this.id = nextId++;
    this.appId = opts.appId;
    this.title = opts.title || '';
    this.transient = !!opts.transient;
    this.resizable = opts.resizable !== false;
    this.minimized = false;
    this.maximized = false;
    this.closed = false;
    this.z = 0;
    this.getParams = () => ({});
    this.onClose = null;

    const area = wm.areaSize();
    const margin = isNarrow() ? 16 : 0;
    const w = Math.min(opts.width || 480, area.w - margin);
    const h = Math.min(opts.height || 320, area.h - margin);
    const cascade = (wm.windows.size % 8) * 28;
    this.bounds = { x: 48 + cascade, y: 28 + cascade, w, h };
    // On phones a restored (un-maximized) window leaves a margin so it can still be dragged around.
    if (isNarrow() && this.resizable) this.bounds = { x: Math.round(area.w * 0.06), y: Math.round(area.h * 0.06), w: Math.round(area.w * 0.88), h: Math.round(area.h * 0.86) };
    if (opts.center) this.bounds = { x: Math.round((area.w - w) / 2), y: Math.round((area.h - h) / 2), w, h };
    if (opts.bounds) this.bounds = { ...this.bounds, ...opts.bounds };

    this.iconEl = icon(opts.iconName || 'sparkle', 18, 'title-ico');
    this.titleEl = el('span', { class: 'title', text: this.title });
    const ctl = (cls, label, ico, fn) => el('button', { class: 'ctl ' + cls, type: 'button', title: label, 'aria-label': label, onclick: fn }, [icon(ico, 16)]);
    this.minBtn = ctl('min', 'Minimize', 'minus', () => this.minimize());
    this.maxBtn = ctl('max', 'Maximize', 'square', () => this.toggleMaximize());
    this.closeBtn = ctl('close', 'Close', 'close', () => this.close());
    this.titlebar = el('div', { class: 'titlebar' }, [this.iconEl, this.titleEl,
      el('div', { class: 'controls' }, [this.minBtn, ...(this.resizable ? [this.maxBtn] : []), this.closeBtn])]);
    this.body = el('div', { class: 'window-body' });
    this.el = el('div', { class: 'window', dataset: { app: this.appId, wid: String(this.id) } }, [this.titlebar, this.body]);

    if (this.resizable) {
      for (const dir of DIRS) {
        const handle = el('div', { class: 'handle h-' + dir, dataset: { dir } });
        handle.addEventListener('pointerdown', (e) => this._startResize(e, dir, handle));
        this.el.append(handle);
      }
    }
    this.el.addEventListener('pointerdown', () => this.focus(), true);
    this.titlebar.addEventListener('pointerdown', (e) => this._startDrag(e));
    this.titlebar.addEventListener('dblclick', (e) => {
      if (this.resizable && !e.target.closest('.controls')) this.toggleMaximize();
    });
  }

  _startDrag(e) {
    if (e.button !== 0 || e.target.closest('.controls') || this.maximized) return;
    e.preventDefault();
    const start = { px: e.clientX, py: e.clientY, x: this.bounds.x, y: this.bounds.y };
    track(this.titlebar, e,
      (ev) => this.setBounds({ x: start.x + ev.clientX - start.px, y: start.y + ev.clientY - start.py }),
      () => this.wm.emit('geometry'));
  }

  _startResize(e, dir, handle) {
    if (e.button !== 0 || this.maximized) return;
    e.preventDefault();
    const s = { px: e.clientX, py: e.clientY, ...this.bounds };
    track(handle, e, (ev) => {
      const dx = ev.clientX - s.px;
      const dy = ev.clientY - s.py;
      const area = this.wm.areaSize();
      let { x, y, w, h } = s;
      if (dir.includes('e')) w = s.w + dx;
      if (dir.includes('s')) h = s.h + dy;
      if (dir.includes('w')) { w = s.w - dx; x = s.x + dx; }
      if (dir.includes('n')) { h = s.h - dy; y = s.y + dy; }
      if (w < MIN_W) { if (dir.includes('w')) x -= MIN_W - w; w = MIN_W; }
      if (h < MIN_H) { if (dir.includes('n')) y -= MIN_H - h; h = MIN_H; }
      if (dir.includes('w') && x < 0) { w += x; x = 0; }
      if (dir.includes('n') && y < 0) { h += y; y = 0; }
      if (dir.includes('e') && x + w > area.w) w = area.w - x;
      if (dir.includes('s') && y + h > area.h) h = area.h - y;
      this.setBounds({ x, y, w, h });
    }, () => this.wm.emit('geometry'));
  }

  setTitle(text) {
    this.title = text;
    this.titleEl.textContent = text;
    this.wm.emit('title');
  }

  // Apps call this when their saved parameters changed (e.g. navigated to a new folder).
  notifyChange() { this.wm.emit('params'); }

  setBounds(b) {
    const area = this.wm.areaSize();
    let { x, y, w, h } = { ...this.bounds, ...b };
    w = Math.max(MIN_W, Math.min(w, area.w));
    h = Math.max(MIN_H, Math.min(h, area.h));
    x = Math.max(0, Math.min(x, area.w - w));
    y = Math.max(0, Math.min(y, area.h - h));
    this.bounds = { x: Math.round(x), y: Math.round(y), w: Math.round(w), h: Math.round(h) };
    this.applyBounds();
  }

  applyBounds() {
    const s = this.el.style;
    if (this.maximized) {
      const a = this.wm.areaSize();
      s.left = '0px'; s.top = '0px'; s.width = a.w + 'px'; s.height = a.h + 'px';
    } else {
      s.left = this.bounds.x + 'px'; s.top = this.bounds.y + 'px';
      s.width = this.bounds.w + 'px'; s.height = this.bounds.h + 'px';
    }
  }

  _snap() {
    if (!animated()) return;
    this.el.classList.add('snap');
    setTimeout(() => this.el.classList.remove('snap'), 280);
  }

  _setMaxIcon(name, label) {
    this.maxBtn.replaceChildren(icon(name, 16));
    this.maxBtn.title = label;
    this.maxBtn.setAttribute('aria-label', label);
  }

  maximize() {
    if (!this.resizable) return;
    this._snap();
    this.maximized = true;
    this.el.classList.add('maximized');
    this._setMaxIcon('restore', 'Restore');
    this.applyBounds();
    this.wm.emit('geometry');
  }

  unmaximize() {
    this._snap();
    this.maximized = false;
    this.el.classList.remove('maximized');
    this._setMaxIcon('square', 'Maximize');
    this.setBounds({});
    this.wm.emit('geometry');
  }

  toggleMaximize() { this.maximized ? this.unmaximize() : this.maximize(); }

  minimize() {
    if (this.minimized) return;
    this.minimized = true;
    if (this.wm.focused === this) { this.wm.focused = null; this.wm.focusTop(); }
    if (animated() && !this.el.hidden) {
      this.el.classList.remove('restoring');
      this.el.classList.add('minimizing');
      setTimeout(() => { this.el.classList.remove('minimizing'); if (this.minimized) this.el.hidden = true; }, 230);
    } else {
      this.el.hidden = true;
    }
    this.wm.emit('minimize');
  }

  focus() {
    const wasMinimized = this.minimized;
    if (this.wm.focused === this && !wasMinimized) return;
    this.minimized = false;
    if (wasMinimized && this.el.hidden) {
      this.el.hidden = false;
      if (animated()) {
        this.el.classList.remove('minimizing');
        this.el.classList.add('restoring');
        setTimeout(() => this.el.classList.remove('restoring'), 260);
      }
    } else {
      this.el.classList.remove('minimizing');
      this.el.hidden = false;
    }
    this.z = ++zTop;
    this.el.style.zIndex = String(this.z);
    this.wm.setFocused(this);
  }

  close(instant = false) {
    if (this.closed) return;
    this.closed = true;
    try { if (this.onClose) this.onClose(); } catch (err) { console.error(err); }
    this.wm.windows.delete(this.id);
    if (this.wm.focused === this) { this.wm.focused = null; this.wm.focusTop(); }
    if (!instant && animated() && !this.el.hidden) {
      this.el.classList.add('closing');
      this.el.style.pointerEvents = 'none';
      setTimeout(() => this.el.remove(), 180);
    } else {
      this.el.remove();
    }
    this.wm.emit('close');
  }
}

export class WindowManager {
  constructor(layer) {
    this.layer = layer;
    this.windows = new Map();
    this.listeners = new Set();
    this.focused = null;
    this.silent = false;
    window.addEventListener('resize', () => this.clampAll());
  }

  areaSize() {
    return {
      w: this.layer.clientWidth || window.innerWidth,
      h: this.layer.clientHeight || Math.max(0, window.innerHeight - 90)
    };
  }

  on(cb) { this.listeners.add(cb); }
  emit(kind) {
    if (this.silent) return;
    for (const cb of this.listeners) {
      try { cb(kind); } catch (err) { console.error(err); }
    }
  }

  batch(fn) {
    const prev = this.silent;
    this.silent = true;
    try { fn(); } finally { this.silent = prev; }
    this.emit('batch');
  }

  create(opts) {
    const win = new AppWindow(this, opts);
    this.windows.set(win.id, win);
    this.layer.append(win.el);
    win.setBounds({});
    if (opts.maximized || (isNarrow() && win.resizable)) { win.el.classList.add('maximized'); win.maximized = true; win._setMaxIcon('restore', 'Restore'); win.applyBounds(); }
    if (opts.minimized) {
      win.minimized = true;
      win.el.hidden = true;
      win.z = ++zTop;
      win.el.style.zIndex = String(win.z);
    } else {
      win.focus();
    }
    this.emit('open');
    return win;
  }

  list() { return [...this.windows.values()]; }

  setFocused(win) {
    this.focused = win;
    for (const w of this.windows.values()) w.el.classList.toggle('active', w === win);
    this.emit('focus');
  }

  focusTop() {
    let top = null;
    for (const w of this.windows.values()) if (!w.minimized && (!top || w.z > top.z)) top = w;
    if (top) this.setFocused(top);
  }

  clampAll() {
    for (const w of this.windows.values()) w.setBounds({});
  }

  closeAll() {
    this.batch(() => { for (const w of this.list()) w.close(true); });
  }

  // Dock behaviour: restore if minimized, minimize if already in front, otherwise bring to front.
  toggleFromTaskbar(win) {
    if (win.minimized) win.focus();
    else if (this.focused === win) win.minimize();
    else win.focus();
  }

  snapshot() {
    return {
      version: 1,
      windows: this.list()
        .filter((w) => !w.transient)
        .sort((a, b) => a.z - b.z)
        .map((w) => {
          let params = {};
          try { params = w.getParams() || {}; } catch (_) { /* keep empty */ }
          return { appId: w.appId, params, bounds: { ...w.bounds }, minimized: w.minimized, maximized: w.maximized };
        })
    };
  }
}
