// Shared by the manifest, server and single-file build tools (Node only; not part of the website).
import fs from 'node:fs/promises';
import path from 'node:path';

export const TEXT_EXT = new Set(['txt', 'md', 'log', 'json', 'csv']);
export const IMAGE_MIME = {
  png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp',
  bmp: 'image/bmp', svg: 'image/svg+xml', avif: 'image/avif'
};

async function walk(dir, rel, out) {
  let entries;
  try { entries = await fs.readdir(dir, { withFileTypes: true }); } catch (_) { return; }
  for (const ent of entries) {
    if (ent.name.startsWith('.') || ent.isSymbolicLink() || ent.name === 'manifest.json' && rel.length === 0) continue;
    const abs = path.join(dir, ent.name);
    const parts = [...rel, ent.name];
    const vpath = '/' + parts.join('/');
    const stat = await fs.stat(abs);
    const modified = stat.mtime.toISOString();
    if (ent.isDirectory()) {
      out.push({ path: vpath, type: 'folder', modified });
      await walk(abs, parts, out);
    } else if (ent.isFile()) {
      const dot = ent.name.lastIndexOf('.');
      const ext = dot > 0 ? ent.name.slice(dot + 1).toLowerCase() : '';
      const encoding = TEXT_EXT.has(ext) ? 'text' : IMAGE_MIME[ext] ? 'url' : 'none';
      out.push({ path: vpath, type: 'file', ext, size: stat.size, modified, encoding, abs });
    }
  }
}

// Returns entries (with an extra `abs` field for tools) sorted by path.
export async function scanContent(dir) {
  const out = [];
  await walk(dir, [], out);
  return out.sort((a, b) => a.path.localeCompare(b.path));
}

export const toManifest = (entries) => ({
  version: 1,
  generated: new Date().toISOString(),
  entries: entries.map(({ abs, ...rest }) => rest)
});
