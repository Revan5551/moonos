// Small in-page dialogs (browser alert/confirm/prompt are avoided: they are awkward on phones).
import { el, formatDate, formatSize } from './dom.js';
import { icon, kindIcon } from './icons.js';
import { VirtualFS } from './filesystem.js';
import * as persist from './persistence.js';

export class Dialogs {
  constructor(wm, fs) { this.wm = wm; this.fs = fs; }

  _window(title, width, height, resizable = false) {
    return this.wm.create({ appId: 'dialog', title, width, height, resizable, transient: true, center: true, iconName: 'sparkle' });
  }

  alert(title, message) {
    const win = this._window(title, 340, 170);
    const ok = el('button', { type: 'button', text: 'OK', onclick: () => win.close() });
    win.body.append(el('div', { class: 'dialog-body' }, [el('p', { text: message }), el('div', { class: 'dialog-buttons' }, [ok])]));
    ok.focus();
    return win;
  }

  confirm({ title, message, okLabel = 'OK', onYes }) {
    const win = this._window(title, 340, 180);
    const yes = el('button', { type: 'button', text: okLabel, onclick: () => { win.close(); onYes(); } });
    win.body.append(el('div', { class: 'dialog-body' }, [
      el('p', { text: message }),
      el('div', { class: 'dialog-buttons' }, [yes, el('button', { type: 'button', text: 'Cancel', onclick: () => win.close() })])
    ]));
    yes.focus();
    return win;
  }

  // onSubmit(value) returns an error message to keep the dialog open, or nothing to close it.
  prompt({ title, label, value = '', okLabel = 'OK', onSubmit }) {
    const win = this._window(title, 360, 200);
    const input = el('input', { type: 'text', value, spellcheck: 'false', autocomplete: 'off', 'aria-label': label });
    const message = el('p', { class: 'dialog-error' });
    const submit = () => {
      let error;
      try { error = onSubmit(input.value); } catch (err) { error = err.message; }
      if (error) { message.textContent = error; input.focus(); } else win.close();
    };
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') submit();
      if (e.key === 'Escape') win.close();
    });
    win.body.append(el('div', { class: 'dialog-body' }, [
      el('label', { text: label }), input, message,
      el('div', { class: 'dialog-buttons' }, [
        el('button', { type: 'button', text: okLabel, onclick: submit }),
        el('button', { type: 'button', text: 'Cancel', onclick: () => win.close() })
      ])
    ]));
    setTimeout(() => { input.focus(); input.select(); }, 0);
    return win;
  }

  // rows: [[label, value], ...]
  info(title, rows) {
    const win = this._window(title, 360, 320, true);
    const table = el('table', { class: 'info' }, rows.map(([k, v]) => el('tr', {}, [el('th', { text: k }), el('td', { text: v })])));
    win.body.append(el('div', { class: 'dialog-scroll' }, [table]), el('div', { class: 'dialog-buttons pad' }, [el('button', { type: 'button', text: 'Close', onclick: () => win.close() })]));
    return win;
  }

  // items: [{ label, value }]
  choose({ title, items, empty = 'Nothing to show.', onPick }) {
    const win = this._window(title, 360, 360, true);
    const list = el('div', { class: 'grow picker-list' }, items.length
      ? items.map((it) => el('button', { type: 'button', class: 'picker-row', text: it.label, onclick: () => { win.close(); onPick(it.value); } }))
      : [el('p', { class: 'picker-empty', text: empty })]);
    win.body.append(list);
    return win;
  }

  // Simple file chooser for Text Editor / Image Viewer. kinds: ['text'] or ['image'].
  pickFile({ title = 'Open file', kinds, startPath = '/', onPick }) {
    const win = this._window(title, 360, 420, true);
    let cwd = this.fs.isFolder(startPath) ? VirtualFS.normalize(startPath) : '/';
    const pathEl = el('span', { class: 'grow-x path-label' });
    const up = el('button', { type: 'button', text: 'Up', onclick: () => { cwd = VirtualFS.parent(cwd); render(); } });
    const list = el('div', { class: 'grow picker-list' });
    win.body.append(el('div', { class: 'toolbar' }, [up, pathEl]), list);

    function render() {
      if (!self.fs.isFolder(cwd)) cwd = '/';
      const entries = (self.fs.list(cwd) || []).filter((e) => e.type === 'folder' || kinds.includes(e.kind));
      pathEl.textContent = cwd;
      up.disabled = cwd === '/';
      list.replaceChildren(...(entries.length ? entries.map((e) => el('button', {
        type: 'button', class: 'picker-row k-' + e.kind,
        onclick: () => { if (e.type === 'folder') { cwd = e.path; render(); } else { win.close(); onPick(e.path); } }
      }, [icon(kindIcon(e.kind), 18), el('span', { text: e.name })])) : [el('p', { class: 'picker-empty', text: 'No matching files in this folder.' })]));
    }
    const self = this;
    render();
    return win;
  }
}

export function propertyRows(fs, path) {
  const p = fs.properties(path);
  if (!p) return null;
  const origin = { system: 'Built-in folder', content: 'Content folder (shipped with this PC)', user: 'Created on this PC' }[p.source] || '';
  const rows = [['Name', p.name], ['Type', p.kind === 'folder' ? 'Folder' : p.kind === 'text' ? 'Text document' : p.kind === 'image' ? 'Image' : (p.ext ? p.ext.toUpperCase() + ' file' : 'File')], ['Location', VirtualFS.parent(p.path)]];
  if (p.type === 'folder') {
    rows.push(['Contains', `${p.files} ${p.files === 1 ? 'file' : 'files'}, ${p.folders} ${p.folders === 1 ? 'folder' : 'folders'}`], ['Size', formatSize(p.totalSize)]);
  } else {
    rows.push(['Size', `${formatSize(p.size)} (${p.size} bytes)`]);
  }
  rows.push(['Created', formatDate(p.created)], ['Modified', formatDate(p.modified)], ['Origin', origin]);
  return rows;
}

// Shared by Settings: clears everything this PC saved in the browser, then reloads.
export function resetSavedData(dialogs) {
  dialogs.confirm({
    title: 'Reset saved data', okLabel: 'Reset',
    message: 'Delete everything saved by this PC in this browser (created folders, copies, Recycle Bin, settings and window layout) and start fresh?',
    onYes: () => { persist.clearAll(); location.reload(); }
  });
}
