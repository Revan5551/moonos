import { el } from '../dom.js';
import { icon } from '../icons.js';
import { VirtualFS } from '../filesystem.js';

const MIN_ZOOM = 0.1;
const MAX_ZOOM = 8;
const IDLE_MS = 2800;

export default {
  id: 'imageviewer',
  name: 'Image Viewer',
  icon: 'image',
  desc: 'View pictures',
  size: [680, 500],
  pinned: true,
  handles: ['image'],

  mount({ win, body, fs, launcher }, params) {
    let path = null;
    let mode = 'fit';   // 'fit' or 'zoom'
    let scale = 1;
    let idleTimer = null;

    const btn = (label, ico, fn, cls = '') => el('button', { type: 'button', class: 'iv-btn ' + cls, 'aria-label': label, title: label, onclick: fn }, [ico]);
    const openBtn = btn('Open image', icon('open', 20), () => launcher.dialogs.pickFile({
      title: 'Open image', kinds: ['image'], startPath: path ? VirtualFS.parent(path) : '/Pictures', onPick: load
    }));
    const prevBtn = btn('Previous image', icon('chevL', 26), () => step(-1), 'iv-nav iv-prev');
    const nextBtn = btn('Next image', icon('chevR', 26), () => step(1), 'iv-nav iv-next');
    const zoomOut = btn('Zoom out', icon('zoomOut', 20), () => zoomBy(1 / 1.25));
    const zoomIn = btn('Zoom in', icon('zoomIn', 20), () => zoomBy(1.25));
    const fitBtn = btn('Fit to window', icon('fit', 20), () => { mode = 'fit'; apply(); });
    const actualBtn = btn('Actual size', el('span', { class: 'glyph', text: '1:1' }), () => { mode = 'zoom'; scale = 1; apply(); });
    const zoomLabel = el('span', { class: 'zoom-label' });
    const img = el('img', { alt: '' });
    img.hidden = true;
    const message = el('p', { class: 'stage-msg', text: 'Open an image to view it here.' });
    const stage = el('div', { class: 'iv-stage' }, [img, message]);
    const caption = el('div', { class: 'iv-cap iv-ui' });
    const bar = el('div', { class: 'iv-bar iv-ui' }, [openBtn, el('span', { class: 'iv-sep' }), zoomOut, zoomLabel, zoomIn, fitBtn, actualBtn]);
    const root = el('div', { class: 'iv' }, [stage, caption, prevBtn, nextBtn, bar]);
    prevBtn.classList.add('iv-ui'); nextBtn.classList.add('iv-ui');
    body.append(root);

    const natural = () => ({ w: img.naturalWidth || 300, h: img.naturalHeight || 200 });
    const fitScale = () => {
      const { w, h } = natural();
      return Math.min(1, Math.max(50, stage.clientWidth - 32) / w, Math.max(50, stage.clientHeight - 32) / h);
    };

    function wake() {
      root.classList.remove('idle');
      clearTimeout(idleTimer);
      if (path && !img.hidden) idleTimer = setTimeout(() => root.classList.add('idle'), IDLE_MS);
    }
    root.addEventListener('pointermove', wake);
    root.addEventListener('pointerdown', wake);
    root.addEventListener('keydown', (e) => {
      wake();
      if (e.key === 'ArrowRight') step(1);
      else if (e.key === 'ArrowLeft') step(-1);
      else if (e.key === '+' || e.key === '=') zoomBy(1.25);
      else if (e.key === '-') zoomBy(1 / 1.25);
      else if (e.key === '0') { mode = 'fit'; apply(); }
    });
    root.tabIndex = 0;

    function apply() {
      const loaded = !!path && !img.hidden;
      for (const b of [zoomOut, zoomIn, fitBtn, actualBtn]) b.disabled = !loaded;
      if (!loaded) { zoomLabel.textContent = ''; return; }
      const s = mode === 'fit' ? fitScale() : scale;
      img.style.width = Math.max(1, Math.round(natural().w * s)) + 'px';
      zoomLabel.textContent = Math.round(s * 100) + '%';
      fitBtn.classList.toggle('on', mode === 'fit');
      caption.textContent = VirtualFS.basename(path) + '  ·  ' + (img.naturalWidth || '?') + ' × ' + (img.naturalHeight || '?');
    }

    function zoomBy(factor) {
      if (!path || img.hidden) return;
      const current = mode === 'fit' ? fitScale() : scale;
      mode = 'zoom';
      scale = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, current * factor));
      apply();
    }

    stage.addEventListener('wheel', (e) => { if (e.ctrlKey) { e.preventDefault(); zoomBy(e.deltaY < 0 ? 1.1 : 1 / 1.1); } }, { passive: false });
    stage.addEventListener('click', (e) => { if (e.target === stage || e.target === img) { if (root.classList.contains('idle')) wake(); } });
    img.addEventListener('dblclick', () => { if (mode === 'fit') { mode = 'zoom'; scale = 1; } else mode = 'fit'; apply(); });
    img.addEventListener('load', apply);
    img.addEventListener('error', () => showMessage('This image could not be displayed.'));
    const observer = new ResizeObserver(() => { if (mode === 'fit') apply(); });
    observer.observe(stage);

    function showMessage(text) {
      img.hidden = true;
      message.hidden = false;
      message.textContent = text;
      caption.textContent = '';
      root.classList.remove('idle');
      apply();
    }

    const siblings = () => (path ? (fs.list(VirtualFS.parent(path)) || []).filter((e) => e.kind === 'image') : []);

    function step(delta) {
      const list = siblings();
      if (list.length < 2) return;
      const i = list.findIndex((e) => e.path === path);
      load(list[(i + delta + list.length) % list.length].path);
    }

    function updateNav() {
      const many = siblings().length > 1;
      prevBtn.hidden = !many;
      nextBtn.hidden = !many;
    }

    function load(p) {
      const file = fs.readFile(p);
      if (!file) { showMessage('File not found: ' + p); return; }
      if (file.kind !== 'image') { showMessage('Not an image file: ' + file.name); return; }
      path = file.path;
      mode = 'fit';
      img.hidden = false;
      message.hidden = true;
      img.src = file.src || file.content;
      win.setTitle(file.name + ' — Image Viewer');
      updateNav();
      apply();
      wake();
      win.notifyChange();
    }

    const unsubscribe = fs.onChange(() => {
      if (path && !fs.readFile(path)) showMessage('This file was deleted or moved.');
      updateNav();
    });

    updateNav();
    apply();
    if (params.path) load(params.path);
    return { getParams: () => (path ? { path } : {}), destroy: () => { unsubscribe(); observer.disconnect(); clearTimeout(idleTimer); } };
  }
};
