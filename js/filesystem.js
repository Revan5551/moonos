// Simulated filesystem. It exists only in memory and in the browser's own storage.
//
// folder: { type:'folder', name, created, modified, source, children:{ name: node } }
// file:   { type:'file', name, ext, created, modified, size, encoding, content, src, source }
//   encoding: 'text' (content = string) | 'dataurl' (content = data: URL) | 'url' (src = URL) | 'none'
//   source:   'system' built-in folder | 'content' loaded from content/ on every start (never saved)
//             | 'user' created at runtime (saved)
// Deleting a content item records a "tombstone" path so it stays deleted after a reload.

export const BIN = '/Recycle Bin';
export const SYSTEM_FOLDERS = ['Desktop', 'Documents', 'Pictures', 'Downloads', 'Recycle Bin'];
export const TEXT_EXT = ['txt', 'md', 'log', 'json', 'csv'];
export const IMAGE_EXT = ['png', 'jpg', 'jpeg', 'gif', 'webp', 'bmp', 'svg', 'avif'];
const ENCODINGS = ['text', 'dataurl', 'url', 'none'];

const now = () => new Date().toISOString();

export function extOf(name) {
  const i = name.lastIndexOf('.');
  return i > 0 ? name.slice(i + 1).toLowerCase() : '';
}

function kindOf(node) {
  if (node.type === 'folder') return 'folder';
  if (IMAGE_EXT.includes(node.ext)) return 'image';
  if (TEXT_EXT.includes(node.ext)) return 'text';
  return 'file';
}

export function typeLabel(info) {
  if (info.kind === 'folder') return 'Folder';
  if (info.kind === 'text') return 'Text Document';
  if (info.kind === 'image') return 'Image';
  return info.ext ? info.ext.toUpperCase() + ' File' : 'File';
}

function newFolder(name, source = 'user', modified = now(), created = modified) {
  return { type: 'folder', name, created, modified, source, children: {} };
}

// Deep copy; everything in the copy belongs to the user.
function cloneNode(node, name, fresh) {
  const created = fresh ? now() : (node.created || node.modified);
  if (node.type === 'folder') {
    const folder = newFolder(name, 'user', node.modified, created);
    for (const child of Object.values(node.children)) folder.children[child.name] = cloneNode(child, child.name, fresh);
    return folder;
  }
  const copy = { ...node, name, ext: extOf(name), created, source: 'user' };
  delete copy.restoreTo; delete copy.deletedAt;
  return copy;
}

function compareInfo(a, b) {
  if (a.type !== b.type) return a.type === 'folder' ? -1 : 1;
  return a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' });
}

export class VirtualFS {
  constructor() {
    this.listeners = new Set();
    this.reset();
  }

  reset() {
    this.deleted = new Set();
    this.root = newFolder('', 'system');
    for (const name of SYSTEM_FOLDERS) this.root.children[name] = newFolder(name, 'system');
  }

  // ---- paths ----------------------------------------------------------------
  static parts(path) {
    const out = [];
    for (const p of String(path).split(/[\\/]+/)) {
      if (!p || p === '.') continue;
      if (p === '..') out.pop();
      else out.push(p);
    }
    return out;
  }
  static normalize(path) { return '/' + VirtualFS.parts(path).join('/'); }
  static join(base, name) { return VirtualFS.normalize(base + '/' + name); }
  static parent(path) { const p = VirtualFS.parts(path); p.pop(); return '/' + p.join('/'); }
  static basename(path) { const p = VirtualFS.parts(path); return p[p.length - 1] || ''; }
  // true when `path` is `ancestor` itself or lies inside it
  static isInside(path, ancestor) {
    const a = VirtualFS.parts(ancestor);
    const p = VirtualFS.parts(path);
    return a.length <= p.length && a.every((part, i) => part === p[i]);
  }

  // ---- reading --------------------------------------------------------------
  getNode(path) {
    let node = this.root;
    for (const part of VirtualFS.parts(path)) {
      if (node.type !== 'folder' || !Object.hasOwn(node.children, part)) return null;
      node = node.children[part];
    }
    return node;
  }

  _info(node, path) {
    return {
      name: node.name || 'This PC', path, type: node.type, kind: kindOf(node), ext: node.ext || '',
      created: node.created || node.modified, modified: node.modified, source: node.source,
      size: node.type === 'file' ? (node.size || 0) : null,
      restoreTo: node.restoreTo || '', deletedAt: node.deletedAt || ''
    };
  }

  stat(path) {
    const node = this.getNode(path);
    return node ? this._info(node, VirtualFS.normalize(path)) : null;
  }

  isFolder(path) { const n = this.getNode(path); return !!n && n.type === 'folder'; }

  list(path) {
    const node = this.getNode(path);
    if (!node || node.type !== 'folder') return null;
    const base = VirtualFS.normalize(path);
    return Object.values(node.children).map((c) => this._info(c, VirtualFS.join(base, c.name))).sort(compareInfo);
  }

  readFile(path) {
    const node = this.getNode(path);
    if (!node || node.type !== 'file') return null;
    return { ...this._info(node, VirtualFS.normalize(path)), content: node.content || '', src: node.src || '', encoding: node.encoding };
  }

  // Extra details for the Properties dialog.
  properties(path) {
    const node = this.getNode(path);
    if (!node) return null;
    const info = this._info(node, VirtualFS.normalize(path));
    if (node.type === 'folder') {
      let files = 0; let folders = 0; let size = 0;
      const walk = (f) => {
        for (const c of Object.values(f.children)) {
          if (c.type === 'folder') { folders++; walk(c); } else { files++; size += c.size || 0; }
        }
      };
      walk(node);
      Object.assign(info, { files, folders, totalSize: size, items: Object.keys(node.children).length });
    }
    return info;
  }

  uniqueName(dir, name, isFolder = false) {
    const parent = this.getNode(dir);
    if (!parent || parent.type !== 'folder' || !Object.hasOwn(parent.children, name)) return name;
    const dot = isFolder ? -1 : name.lastIndexOf('.');
    const base = dot > 0 ? name.slice(0, dot) : name;
    const tail = dot > 0 ? name.slice(dot) : '';
    for (let n = 2; ; n++) {
      const candidate = `${base} (${n})${tail}`;
      if (!Object.hasOwn(parent.children, candidate)) return candidate;
    }
  }

  // ---- changing -------------------------------------------------------------
  _checkName(name) {
    if (typeof name !== 'string' || !name.trim()) throw new Error('Please enter a name.');
    if (name.length > 255) throw new Error('That name is too long.');
    if (name === '.' || name === '..' || /[\\/:*?"<>|]/.test(name)) throw new Error('A name cannot be "." or ".." or contain \\ / : * ? " < > |');
    if (name !== name.trim() || /[. ]$/.test(name)) throw new Error('A name cannot start or end with a space, or end with a dot.');
  }

  _folder(path) {
    const node = this.getNode(path);
    if (!node || node.type !== 'folder') throw new Error('That folder no longer exists.');
    return node;
  }

  _source(path) {
    const parts = VirtualFS.parts(path);
    const name = parts.pop();
    if (!name) throw new Error('This operation is not available for the root.');
    const parent = this.getNode('/' + parts.join('/'));
    if (!parent || parent.type !== 'folder' || !Object.hasOwn(parent.children, name)) throw new Error('That item no longer exists.');
    return { parent, name, node: parent.children[name] };
  }

  _tombstone(node, path) {
    if (node.source === 'content') { this.deleted.add(path); return; } // covers everything below it
    if (node.type === 'folder') for (const c of Object.values(node.children)) this._tombstone(c, VirtualFS.join(path, c.name));
  }

  _detach(path) {
    const { parent, name, node } = this._source(path);
    if (node.source === 'system') throw new Error('System folders cannot be changed.');
    this._tombstone(node, VirtualFS.normalize(path));
    delete parent.children[name];
    parent.modified = now();
  }

  createFolder(dir, name) {
    const parent = this._folder(dir);
    this._checkName(name);
    if (Object.hasOwn(parent.children, name)) throw new Error(`"${name}" already exists here.`);
    parent.children[name] = newFolder(name);
    parent.modified = now();
    this._emit('user');
    return VirtualFS.join(dir, name);
  }

  mkdir(path) { return this.createFolder(VirtualFS.parent(path), VirtualFS.basename(path)); }

  writeFile(path, content, { encoding = 'text' } = {}) {
    const dir = VirtualFS.parent(path);
    const name = VirtualFS.basename(path);
    const parent = this._folder(dir);
    this._checkName(name);
    if (Object.hasOwn(parent.children, name) && parent.children[name].type === 'folder') throw new Error('A folder with that name exists.');
    const stamp = now();
    parent.children[name] = { type: 'file', name, ext: extOf(name), created: stamp, modified: stamp, size: content.length, encoding, content, src: '', source: 'user' };
    parent.modified = stamp;
    this._emit('user');
  }

  remove(path) {
    this._detach(path);
    this._emit('user');
  }

  rename(path, newName) {
    const { parent, name, node } = this._source(path);
    this._checkName(newName);
    if (node.source === 'system') throw new Error('System folders cannot be renamed.');
    if (newName === name) return VirtualFS.normalize(path);
    if (Object.hasOwn(parent.children, newName)) throw new Error(`"${newName}" already exists here.`);
    parent.children[newName] = cloneNode(node, newName, false);
    this._detach(path);
    this._emit('user');
    return VirtualFS.join(VirtualFS.parent(path), newName);
  }

  _checkDestination(from, toDir) {
    this._folder(toDir);
    if (VirtualFS.isInside(toDir, from)) throw new Error('A folder cannot be copied or moved into itself.');
  }

  copy(from, toDir) {
    const { node } = this._source(from);
    this._checkDestination(from, toDir);
    const dest = this._folder(toDir);
    const name = this.uniqueName(toDir, node.name, node.type === 'folder');
    dest.children[name] = cloneNode(node, name, true);
    dest.modified = now();
    this._emit('user');
    return VirtualFS.join(toDir, name);
  }

  move(from, toDir) {
    const { node } = this._source(from);
    if (node.source === 'system') throw new Error('System folders cannot be moved.');
    if (VirtualFS.parent(from) === VirtualFS.normalize(toDir)) return VirtualFS.normalize(from);
    this._checkDestination(from, toDir);
    const dest = this._folder(toDir);
    const name = this.uniqueName(toDir, node.name, node.type === 'folder');
    dest.children[name] = cloneNode(node, name, false);
    dest.modified = now();
    this._detach(from);
    this._emit('user');
    return VirtualFS.join(toDir, name);
  }

  // ---- search ---------------------------------------------------------------
  // Case-insensitive name search across the whole PC (the Recycle Bin is skipped).
  search(query, limit = 10) {
    const q = String(query || '').trim().toLowerCase();
    if (!q) return [];
    const hits = [];
    const walk = (folder, path) => {
      for (const child of Object.values(folder.children)) {
        const childPath = VirtualFS.join(path, child.name);
        if (childPath === BIN) continue;
        const at = child.name.toLowerCase().indexOf(q);
        if (at >= 0) hits.push({ info: this._info(child, childPath), rank: at === 0 ? 0 : 1 });
        if (child.type === 'folder') walk(child, childPath);
      }
    };
    walk(this.root, '/');
    return hits.sort((a, b) => a.rank - b.rank || compareInfo(a.info, b.info)).slice(0, limit).map((h) => h.info);
  }

  // ---- Recycle Bin ----------------------------------------------------------
  isInBin(path) { return VirtualFS.isInside(path, BIN) && VirtualFS.normalize(path) !== BIN; }

  // Moves an item into the Recycle Bin, remembering where it came from.
  trash(path) {
    const original = VirtualFS.normalize(path);
    if (VirtualFS.isInside(original, BIN)) throw new Error('That item is already in the Recycle Bin.');
    const result = this.move(original, BIN);
    const node = this.getNode(result);
    node.restoreTo = original;
    node.deletedAt = now();
    this._emit('user');
    return result;
  }

  // Puts a Recycle Bin item back where it was (recreating missing folders if needed).
  restore(path) {
    const { node, parent } = this._source(path);
    if (VirtualFS.parent(path) !== BIN || parent !== this.getNode(BIN)) throw new Error('Only items in the Recycle Bin can be restored.');
    const target = node.restoreTo || '/Documents/' + node.name;
    const dir = VirtualFS.parent(target);
    let walk = '';
    for (const part of VirtualFS.parts(dir)) {
      walk += '/' + part;
      if (!this.getNode(walk)) { const upper = VirtualFS.parent(walk); this._folder(upper).children[part] = newFolder(part); }
    }
    const result = this.move(path, dir);
    const restored = this.getNode(result);
    delete restored.restoreTo; delete restored.deletedAt;
    this._emit('user');
    return result;
  }

  emptyBin() {
    const bin = this.getNode(BIN);
    bin.children = {};
    bin.modified = now();
    this._emit('user');
  }

  // ---- persistence ----------------------------------------------------------
  serialize() {
    const ser = (n) => {
      if (n.type === 'file') return n.source === 'content' ? null : { ...n };
      const children = {};
      for (const [key, child] of Object.entries(n.children)) {
        const s = ser(child);
        if (s) children[key] = s;
      }
      if (n.source === 'content' && Object.keys(children).length === 0) return null;
      return { ...n, children };
    };
    return { version: 2, deleted: [...this.deleted], root: ser(this.root) };
  }

  load(data) {
    this.reset();
    if (!data || typeof data !== 'object') return;
    if (Array.isArray(data.deleted)) for (const p of data.deleted) if (typeof p === 'string') this.deleted.add(VirtualFS.normalize(p));
    const incoming = data.root;
    if (!incoming || incoming.type !== 'folder') return;
    const clean = (src, target) => {
      for (const [key, c] of Object.entries(src.children || {})) {
        if (!c || typeof c !== 'object') continue;
        try { this._checkName(key); } catch (_) { continue; }
        if (c.type === 'folder') {
          let folder = Object.hasOwn(target.children, key) ? target.children[key] : null;
          if (!folder) {
            const source = c.source === 'system' || c.source === 'content' ? c.source : 'user';
            folder = target.children[key] = newFolder(key, source, c.modified || now(), c.created || c.modified || now());
          }
          if (folder.type === 'folder') {
            folder.modified = c.modified || folder.modified;
            if (typeof c.restoreTo === 'string') { folder.restoreTo = c.restoreTo; folder.deletedAt = c.deletedAt || ''; }
            clean(c, folder);
          }
        } else if (c.type === 'file' && (typeof c.content === 'string' || typeof c.src === 'string')) {
          const content = typeof c.content === 'string' ? c.content : '';
          target.children[key] = {
            type: 'file', name: key, ext: extOf(key), created: c.created || c.modified || now(), modified: c.modified || now(),
            size: Number(c.size) || content.length, encoding: ENCODINGS.includes(c.encoding) ? c.encoding : (c.encoding === 'dataurl' ? 'dataurl' : 'text'),
            content, src: typeof c.src === 'string' ? c.src : '', source: 'user',
            ...(typeof c.restoreTo === 'string' ? { restoreTo: c.restoreTo, deletedAt: c.deletedAt || '' } : {})
          };
        }
      }
    };
    clean(incoming, this.root);
  }

  // Replace everything that came from content/ with a fresh copy.
  syncContent(entries) {
    const dead = (path) => {
      const parts = VirtualFS.parts(path);
      for (let i = 1; i <= parts.length; i++) if (this.deleted.has('/' + parts.slice(0, i).join('/'))) return true;
      return false;
    };
    const prune = (folder) => {
      for (const [key, child] of Object.entries(folder.children)) {
        if (child.type === 'file') {
          if (child.source === 'content') delete folder.children[key];
        } else {
          prune(child);
          if (child.source === 'content' && Object.keys(child.children).length === 0) delete folder.children[key];
        }
      }
    };
    prune(this.root);

    const sorted = [...entries].sort((a, b) => VirtualFS.parts(a.path).length - VirtualFS.parts(b.path).length);
    for (const e of sorted) {
      if (!e || typeof e.path !== 'string' || dead(e.path)) continue;
      const parts = VirtualFS.parts(e.path);
      const name = parts.pop();
      let parent = this.root;
      let ok = !!name;
      try { for (const part of [...parts, name]) this._checkName(part); } catch (_) { ok = false; }
      for (const part of ok ? parts : []) {
        let next = Object.hasOwn(parent.children, part) ? parent.children[part] : null;
        if (!next) next = parent.children[part] = newFolder(part, 'content');
        if (next.type !== 'folder') { ok = false; break; }
        parent = next;
      }
      if (!ok || Object.hasOwn(parent.children, name)) continue; // user data wins on collisions
      const modified = e.modified || now();
      if (e.type === 'folder') {
        parent.children[name] = newFolder(name, 'content', modified);
      } else {
        parent.children[name] = {
          type: 'file', name, ext: e.ext || extOf(name), created: modified, modified, size: e.size || 0,
          encoding: ENCODINGS.includes(e.encoding) ? e.encoding : 'none', content: e.content || '', src: e.src || '', source: 'content'
        };
      }
    }
    this._emit('content');
  }

  // ---- change events ----------------------------------------------------------
  onChange(cb) {
    this.listeners.add(cb);
    return () => this.listeners.delete(cb);
  }
  _emit(kind) {
    for (const cb of this.listeners) {
      try { cb(kind); } catch (err) { console.error(err); }
    }
  }
}
