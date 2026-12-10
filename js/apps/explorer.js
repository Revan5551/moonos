import { el, isTouch, formatDate, formatSize } from '../dom.js';
import { icon, kindIcon } from '../icons.js';
import { VirtualFS, BIN, typeLabel } from '../filesystem.js';
import { propertyRows } from '../dialogs.js';

// [label, action, icon, needs, modes]; needs: none | sel | bintop | bin
const BUTTONS = [
  ['New folder', 'new', 'folderPlus', 'none', ['normal']], ['Open', 'open', 'open', 'sel', ['normal', 'bin']],
  ['Rename', 'rename', 'pencil', 'sel', ['normal']], ['Copy', 'copy', 'copy', 'sel', ['normal']], ['Cut', 'cut', 'cut', 'sel', ['normal']],
  ['Paste', 'paste', 'paste', 'clip', ['normal']], ['Delete', 'delete', 'trash', 'sel', ['normal']],
  ['Restore', 'restore', 'undo', 'bintop', ['bin']], ['Delete forever', 'purge', 'trash', 'bintop', ['bin']], ['Empty bin', 'empty', 'trashFull', 'binfull', ['bin']],
  ['Properties', 'properties', 'info', 'sel', ['normal', 'bin']]
];

export default {
  id: 'explorer',
  name: 'My Files',
  icon: 'folder',
  desc: 'Browse folders and files',
  size: [760, 480],
  pinned: true,

  mount({ win, body, fs, launcher }, params) {
    const dialogs = launcher.dialogs;
    const history = [];
    let index = -1;
    let selected = null;
    let editingPath = false;
    const expanded = new Set(['/']);
    const current = () => history[index];
    const inBin = () => VirtualFS.isInside(current(), BIN);
    const fail = (err) => dialogs.alert('Cannot complete that action', err && err.message ? err.message : String(err));
    const selInfo = () => (selected ? fs.stat(selected) : null);

    const actions = {
      new() {
        dialogs.prompt({
          title: 'New folder', label: 'Folder name:', okLabel: 'Create', value: fs.uniqueName(current(), 'New folder', true),
          onSubmit: (v) => { try { select(fs.createFolder(current(), v.trim())); } catch (err) { return err.message; } }
        });
      },
      open() { const info = selInfo(); if (info) open(info); },
      rename() {
        const info = selInfo();
        if (!info) return;
        dialogs.prompt({
          title: 'Rename', label: 'New name:', okLabel: 'Rename', value: info.name,
          onSubmit: (v) => { try { select(fs.rename(info.path, v.trim())); } catch (err) { return err.message; } }
        });
      },
      copy() { const info = selInfo(); if (info) { launcher.clipboard = { mode: 'copy', path: info.path }; refreshBar(); } },
      cut() { const info = selInfo(); if (info) { launcher.clipboard = { mode: 'cut', path: info.path }; refreshBar(); } },
      paste() {
        const clip = launcher.clipboard;
        if (!clip || inBin()) return;
        try {
          if (!fs.stat(clip.path)) { launcher.clipboard = null; refreshBar(); throw new Error('The copied item no longer exists.'); }
          const result = clip.mode === 'copy' ? fs.copy(clip.path, current()) : fs.move(clip.path, current());
          if (clip.mode === 'cut') launcher.clipboard = null;
          select(result);
        } catch (err) { fail(err); }
      },
      // Delete moves to the Recycle Bin (with Undo); nothing is lost until the bin is emptied.
      delete() {
        const info = selInfo();
        if (!info) return;
        try {
          const binPath = fs.trash(info.path);
          selected = null;
          render();
          launcher.toast({
            icon: 'trash', message: `Moved "${info.name}" to the Recycle Bin`, actionLabel: 'Undo',
            onAction: () => { try { fs.restore(binPath); } catch (err) { fail(err); } }
          });
        } catch (err) { fail(err); }
      },
      restore() {
        const info = selInfo();
        if (!info) return;
        try {
          const back = fs.restore(info.path);
          selected = null;
          launcher.toast({ icon: 'undo', message: `Restored "${info.name}"`, actionLabel: 'Show', onAction: () => navigate(VirtualFS.parent(back)) });
        } catch (err) { fail(err); }
      },
      purge() {
        const info = selInfo();
        if (!info) return;
        dialogs.confirm({
          title: 'Delete forever', okLabel: 'Delete forever',
          message: `Permanently delete "${info.name}"? This cannot be undone.`,
          onYes: () => { try { fs.remove(info.path); selected = null; render(); } catch (err) { fail(err); } }
        });
      },
      empty() {
        dialogs.confirm({
          title: 'Empty Recycle Bin', okLabel: 'Empty',
          message: 'Permanently delete everything in the Recycle Bin? This cannot be undone.',
          onYes: () => { fs.emptyBin(); selected = null; render(); }
        });
      },
      properties() {
        const rows = selected && propertyRows(fs, selected);
        if (!rows) { fail(new Error('That item no longer exists.')); return; }
        const info = fs.stat(selected);
        if (info.restoreTo) rows.splice(3, 0, ['Original location', info.restoreTo]);
        dialogs.info(VirtualFS.basename(selected) + ' - Properties', rows);
      }
    };

    // ---- layout ----
    const sideBtn = el('button', { type: 'button', class: 'tbtn xp-sidebtn', 'aria-label': 'Folders', title: 'Folders', onclick: () => { root.classList.toggle('side-open'); } }, [icon('sidebar', 18)]);
    const backBtn = el('button', { type: 'button', class: 'tbtn', 'aria-label': 'Back', title: 'Back', onclick: () => go(index - 1) }, [icon('arrowLeft', 18)]);
    const fwdBtn = el('button', { type: 'button', class: 'tbtn', 'aria-label': 'Forward', title: 'Forward', onclick: () => go(index + 1) }, [icon('arrowRight', 18)]);
    const upBtn = el('button', { type: 'button', class: 'tbtn', 'aria-label': 'Up', title: 'Up one level', onclick: () => navigate(VirtualFS.parent(current())) }, [icon('arrowUp', 18)]);
    const crumbs = el('div', { class: 'crumbs' });
    const pathInput = el('input', { type: 'text', class: 'field xp-path', spellcheck: 'false', autocomplete: 'off', 'aria-label': 'Path' });
    pathInput.hidden = true;
    pathInput.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') { setEditing(false); return; }
      if (e.key !== 'Enter') return;
      const target = VirtualFS.normalize(pathInput.value);
      if (fs.isFolder(target)) { setEditing(false); navigate(target); } else { status.textContent = 'Folder not found: ' + target; }
    });
    pathInput.addEventListener('blur', () => setTimeout(() => setEditing(false), 120));
    const editBtn = el('button', { type: 'button', class: 'tbtn', 'aria-label': 'Edit path', title: 'Type a path', onclick: () => setEditing(!editingPath) }, [icon('pencil', 16)]);
    const buttons = new Map(BUTTONS.map(([label, key, ico, needs, modes]) => [key, {
      needs, modes,
      node: el('button', { type: 'button', class: 'tbtn', 'aria-label': label, title: label, onclick: () => actions[key]() }, [icon(ico, 18), el('span', { class: 'lbl', text: label })])
    }]));
    const actionBar = el('div', { class: 'bar xp-actions' }, [...buttons.values()].map((b) => b.node));
    const side = el('nav', { class: 'xp-side', 'aria-label': 'Folders' });
    const headCells = ['Name', 'Type', 'Modified', 'Size'].map((h) => el('th', { text: h }));
    const tbody = el('tbody');
    const emptyMsg = el('p', { class: 'xp-empty' });
    const list = el('div', { class: 'xp-list' }, [el('table', { class: 'files' }, [el('thead', {}, [el('tr', {}, headCells)]), tbody]), emptyMsg]);
    const status = el('div', { class: 'statusbar' });
    const scrim = el('div', { class: 'xp-scrim', onclick: () => root.classList.remove('side-open') });
    const root = el('div', { class: 'xp' }, [
      el('div', { class: 'bar' }, [sideBtn, backBtn, fwdBtn, upBtn, el('div', { class: 'pathbar' }, [crumbs, pathInput, editBtn])]),
      actionBar,
      el('div', { class: 'xp-main' }, [side, scrim, list]),
      status
    ]);
    body.append(root);

    root.addEventListener('pointerdown', () => refreshBar(), true);
    root.addEventListener('keydown', (e) => {
      if (e.target instanceof HTMLInputElement) return;
      const mod = e.ctrlKey || e.metaKey;
      const k = e.key.toLowerCase();
      if (k === 'backspace' && current() !== '/') navigate(VirtualFS.parent(current()));
      else if (k === 'delete' && selected) (inBin() ? actions.purge : actions.delete)();
      else if (k === 'f2' && selected && !inBin()) actions.rename();
      else if (mod && k === 'c' && selected && !inBin()) actions.copy();
      else if (mod && k === 'x' && selected && !inBin()) actions.cut();
      else if (mod && k === 'v') actions.paste();
      else return;
      e.preventDefault();
    });

    // ---- navigation ----
    function setEditing(on) {
      editingPath = on;
      pathInput.hidden = !on;
      crumbs.hidden = on;
      if (on) { pathInput.value = current(); pathInput.focus(); pathInput.select(); }
    }

    function existingFolder(path) {
      let p = path;
      while (p !== '/' && !fs.isFolder(p)) p = VirtualFS.parent(p);
      return p;
    }

    function expandTo(path) {
      let walk = '';
      expanded.add('/');
      for (const part of VirtualFS.parts(VirtualFS.parent(path))) { walk += '/' + part; expanded.add(walk); }
    }

    function navigate(path) {
      const target = VirtualFS.normalize(path);
      if (!fs.isFolder(target)) { status.textContent = 'Folder not found: ' + target; return; }
      root.classList.remove('side-open');
      if (target === current()) { render(); return; }
      history.splice(index + 1);
      history.push(target);
      index = history.length - 1;
      selected = null;
      render();
      win.notifyChange();
    }

    function go(i) {
      if (i < 0 || i >= history.length) return;
      index = i;
      history[index] = existingFolder(history[index]);
      selected = null;
      render();
      win.notifyChange();
    }

    function open(info) {
      if (info.type === 'folder') navigate(info.path);
      else launcher.openPath(info.path);
    }

    // ---- rendering ----
    function treeRows(path, depth) {
      const rows = [];
      const info = fs.stat(path);
      const kids = (fs.list(path) || []).filter((e) => e.type === 'folder');
      const isOpen = expanded.has(path);
      const ico = path === BIN ? ((fs.list(BIN) || []).length ? 'trashFull' : 'trash') : path === '/' ? 'launcher' : 'folder';
      const row = el('div', { class: 'tr' + (path === current() ? ' current' : ''), role: 'treeitem', tabindex: '0', dataset: { path } }, [
        el('span', { class: 'chev' + (kids.length ? '' : ' none'), onclick: (e) => { e.stopPropagation(); isOpen ? expanded.delete(path) : expanded.add(path); renderTree(); } }, kids.length ? [icon(isOpen ? 'chevD' : 'chevR', 14)] : []),
        icon(ico, 18), el('span', { class: 'tr-name', text: info ? info.name : path })
      ]);
      row.style.paddingLeft = 6 + depth * 14 + 'px';
      row.addEventListener('click', () => navigate(path));
      row.addEventListener('keydown', (e) => { if (e.key === 'Enter') navigate(path); });
      rows.push(row);
      if (isOpen) for (const k of kids) rows.push(...treeRows(k.path, depth + 1));
      return rows;
    }
    function renderTree() { side.replaceChildren(...treeRows('/', 0)); }

    function renderCrumbs() {
      const parts = VirtualFS.parts(current());
      const items = [{ label: 'This PC', path: '/' }];
      let walk = '';
      for (const p of parts) { walk += '/' + p; items.push({ label: p, path: walk }); }
      crumbs.replaceChildren(...items.flatMap((it, i) => {
        const last = i === items.length - 1;
        const b = el('button', { type: 'button', class: 'crumb' + (last ? ' last' : ''), text: it.label, onclick: () => navigate(it.path) });
        return i === 0 ? [b] : [icon('chevR', 12, 'crumb-sep'), b];
      }));
      crumbs.scrollLeft = crumbs.scrollWidth;
    }

    function refreshBar() {
      const info = selInfo();
      const bin = inBin();
      const mode = bin ? 'bin' : 'normal';
      const topLevel = !!info && VirtualFS.parent(info.path) === BIN;
      const hasItems = (fs.list(BIN) || []).length > 0;
      for (const { needs, modes, node } of buttons.values()) {
        node.hidden = !modes.includes(mode);
        node.disabled = needs === 'sel' ? !info : needs === 'clip' ? !launcher.clipboard : needs === 'bintop' ? !topLevel : needs === 'binfull' ? !hasItems : false;
      }
      const clip = launcher.clipboard;
      const entries = fs.list(current()) || [];
      let text = info ? `${info.name}  ·  ${typeLabel(info)}${info.size === null ? '' : '  ·  ' + formatSize(info.size)}` : entries.length + (entries.length === 1 ? ' item' : ' items');
      if (clip && !bin) text += `  ·  ${clip.mode === 'copy' ? 'Copied' : 'Cut'}: ${VirtualFS.basename(clip.path)}`;
      status.textContent = text;
    }

    function select(path) {
      selected = path;
      for (const tr of tbody.children) {
        const on = tr.dataset.path === path;
        tr.classList.toggle('selected', on);
        if (on) tr.scrollIntoView({ block: 'nearest' });
      }
      refreshBar();
    }

    function render() {
      const path = existingFolder(current());
      history[index] = path;
      expandTo(path);
      const bin = inBin();
      const entries = fs.list(path) || [];
      if (selected && !fs.stat(selected)) selected = null;
      headCells[1].textContent = bin ? 'Original location' : 'Type';
      headCells[2].textContent = bin ? 'Deleted' : 'Modified';
      tbody.replaceChildren(...entries.map((info) => {
        const tr = el('tr', { class: 'row k-' + info.kind + (info.path === selected ? ' selected' : ''), tabindex: '0', dataset: { path: info.path } }, [
          el('td', { class: 'nm' }, [icon(kindIcon(info.kind), 20), el('span', { text: info.name })]),
          el('td', { class: 'ty', text: bin ? (info.restoreTo ? VirtualFS.parent(info.restoreTo) : '') : typeLabel(info) }),
          el('td', { class: 'dt', text: formatDate(bin && info.deletedAt ? info.deletedAt : info.modified) }),
          el('td', { class: 'num', text: info.size === null ? '' : formatSize(info.size) })
        ]);
        // Mouse: click selects, double-click opens. Touch: tap selects, tapping the selected item opens it.
        tr.addEventListener('click', () => { const again = selected === info.path; select(info.path); if (isTouch() && again) open(info); });
        tr.addEventListener('dblclick', () => { if (!isTouch()) open(info); }); // touch opens from click; a double-tap must not open twice
        tr.addEventListener('keydown', (e) => { if (e.key === 'Enter') open(info); });
        return tr;
      }));
      emptyMsg.hidden = entries.length > 0;
      emptyMsg.textContent = bin ? 'The Recycle Bin is empty.' : 'This folder is empty.';
      pathInput.value = path;
      backBtn.disabled = index <= 0;
      fwdBtn.disabled = index >= history.length - 1;
      upBtn.disabled = path === '/';
      renderTree();
      renderCrumbs();
      refreshBar();
      win.setTitle((VirtualFS.basename(path) || 'This PC') + ' — My Files');
    }

    history.push(params.path && fs.isFolder(params.path) ? VirtualFS.normalize(params.path) : '/');
    index = 0;
    render();
    const unsubscribe = fs.onChange(render);
    return { getParams: () => ({ path: current() }), destroy: unsubscribe };
  }
};
