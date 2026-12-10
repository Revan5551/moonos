// npm test  (plain Node, no dependencies)
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { VirtualFS } from '../js/filesystem.js';
import { scanContent, toManifest } from '../tools/manifest-lib.mjs';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
let passed = 0;
async function test(name, fn) { await fn(); passed++; console.log('ok  -', name); }

const entries = toManifest(await scanContent(path.join(root, 'content'))).entries
  .map((e) => (e.encoding === 'text' ? { ...e, content: 'text of ' + e.path } : { ...e, src: 'content' + e.path }));
const fresh = () => { const fs = new VirtualFS(); fs.syncContent(entries); return fs; };
const reload = (fs) => { const f2 = new VirtualFS(); f2.load(JSON.parse(JSON.stringify(fs.serialize()))); f2.syncContent(entries); return f2; };

await test('system folders and content structure', () => {
  const fs = fresh();
  assert.deepEqual(fs.list('/').map((e) => e.name), ['Desktop', 'Documents', 'Downloads', 'Pictures', 'Recycle Bin']);
  assert.ok(fs.stat('/Documents/Journal'));
  assert.equal(fs.stat('/Pictures/placeholder.svg').kind, 'image');
  assert.equal(fs.readFile('/Pictures/placeholder.svg').encoding, 'url');
});

await test('paths: normalisation, traversal, isInside', () => {
  assert.equal(VirtualFS.normalize('/Documents/../../x/./y'), '/x/y');
  assert.equal(VirtualFS.parent('/a'), '/');
  assert.ok(VirtualFS.isInside('/a/b/c', '/a/b'));
  assert.ok(!VirtualFS.isInside('/a/bc', '/a/b'));
});

await test('createFolder validates names and detects duplicates', () => {
  const fs = fresh();
  assert.equal(fs.createFolder('/Documents', 'Notes'), '/Documents/Notes');
  assert.throws(() => fs.createFolder('/Documents', 'Notes'), /already exists/);
  for (const bad of ['', '  ', 'a/b', 'a:b', '..', 'x.', ' x']) assert.throws(() => fs.createFolder('/Documents', bad), Error, bad);
  assert.throws(() => fs.createFolder('/Nope', 'x'), /no longer exists/);
});

await test('uniqueName', () => {
  const fs = fresh();
  fs.writeFile('/Documents/a.txt', 'x'); fs.writeFile('/Documents/a (2).txt', 'x');
  assert.equal(fs.uniqueName('/Documents', 'a.txt'), 'a (3).txt');
  assert.equal(fs.uniqueName('/Documents', 'v1.2', true), 'v1.2');
});

await test('copy file and folder (deep), originals untouched', () => {
  const fs = fresh();
  const copy = fs.copy('/Documents/Journal/Placeholder.txt', '/Downloads');
  assert.equal(copy, '/Downloads/Placeholder.txt');
  assert.equal(fs.readFile(copy).content, 'text of /Documents/Journal/Placeholder.txt');
  assert.equal(fs.copy('/Documents/Journal/Placeholder.txt', '/Downloads'), '/Downloads/Placeholder (2).txt');
  fs.copy('/Documents/Journal', '/Downloads');
  assert.ok(fs.stat('/Downloads/Journal/Placeholder.txt'));
  assert.ok(fs.stat('/Documents/Journal/Placeholder.txt'));
  assert.throws(() => fs.copy('/Documents', '/Documents/Journal'), /into itself/);
});

await test('rename and move keep content; invalid cases throw', () => {
  const fs = fresh();
  const p = fs.rename('/Documents/Journal/Placeholder.txt', 'Renamed.txt');
  assert.equal(p, '/Documents/Journal/Renamed.txt');
  assert.equal(fs.stat('/Documents/Journal/Placeholder.txt'), null);
  assert.throws(() => fs.rename('/Documents', 'Docs'), /System folders/);
  assert.throws(() => fs.rename('/Documents/Journal', 'bad/name'), Error);
  fs.writeFile('/Documents/x.txt', 'x');
  assert.throws(() => fs.rename('/Documents/x.txt', 'Journal'), /already exists/);
  assert.equal(fs.move('/Documents/x.txt', '/Downloads'), '/Downloads/x.txt');
  assert.equal(fs.stat('/Documents/x.txt'), null);
  assert.throws(() => fs.move('/Documents/gone.txt', '/Downloads'), /no longer exists/);
});

await test('deleting content survives reload (tombstones); user data persists', () => {
  const fs = fresh();
  fs.remove('/Documents/Journal/Placeholder.txt');
  fs.createFolder('/Documents', 'Mine');
  fs.copy('/Pictures/placeholder.svg', '/Documents/Mine');
  const f2 = reload(fs);
  assert.equal(f2.stat('/Documents/Journal/Placeholder.txt'), null);
  assert.ok(f2.stat('/Documents/Mine/placeholder.svg'));
  assert.equal(f2.readFile('/Documents/Mine/placeholder.svg').src, 'content/Pictures/placeholder.svg');
});

await test('renaming/moving content leaves no ghost at the old path after reload', () => {
  const fs = fresh();
  fs.rename('/Documents/Journal/Placeholder.txt', 'Mine.txt');
  fs.move('/Pictures/placeholder.svg', '/Downloads');
  const f2 = reload(fs);
  assert.equal(f2.stat('/Documents/Journal/Placeholder.txt'), null);
  assert.ok(f2.stat('/Documents/Journal/Mine.txt'));
  assert.equal(f2.stat('/Pictures/placeholder.svg'), null);
  assert.ok(f2.stat('/Downloads/placeholder.svg'));
});

await test('new content added later still appears; deleting a content folder hides its children', () => {
  const fs = fresh();
  fs.remove('/Documents/Journal');
  const more = [...entries, { path: '/Documents/Journal/New.txt', type: 'file', ext: 'txt', encoding: 'text', content: 'n', size: 1 }, { path: '/Documents/Other.txt', type: 'file', ext: 'txt', encoding: 'text', content: 'o', size: 1 }];
  const f2 = new VirtualFS(); f2.load(JSON.parse(JSON.stringify(fs.serialize()))); f2.syncContent(more);
  assert.equal(f2.stat('/Documents/Journal'), null);
  assert.ok(f2.stat('/Documents/Other.txt'));
});

await test('removed content files vanish; user files survive; system folders cannot be removed', () => {
  const fs = fresh();
  fs.writeFile('/Documents/mine.txt', 'keep');
  fs.syncContent([]);
  assert.equal(fs.stat('/Documents/Journal'), null);
  assert.equal(fs.readFile('/Documents/mine.txt').content, 'keep');
  assert.throws(() => fs.remove('/Documents'), /System folders/);
  assert.throws(() => fs.remove('/Recycle Bin'), /System folders/);
  assert.throws(() => fs.remove('/'), Error);
});

await test('properties for files and folders', () => {
  const fs = fresh();
  fs.writeFile('/Documents/a.txt', 'abc'); fs.createFolder('/Documents', 'F'); fs.writeFile('/Documents/F/b.txt', '12345');
  const p = fs.properties('/Documents/F');
  assert.equal(p.files, 1); assert.equal(p.totalSize, 5);
  assert.equal(fs.properties('/Documents/a.txt').size, 3);
  assert.equal(fs.properties('/nope'), null);
});

await test('load tolerates garbage and old formats', () => {
  const fs = new VirtualFS();
  fs.load({ deleted: [5, '/x'], root: { type: 'folder', children: { 'a/b': { type: 'file', content: 'x' }, ok: { type: 'file', content: 'y', encoding: 'bogus' }, n: null } } });
  assert.equal(fs.readFile('/ok').content, 'y');
  fs.load('garbage'); fs.load(null);
  assert.equal(fs.list('/').length, 5);
});

await test('search finds apps-free file names, skips the Recycle Bin', () => {
  const fs = fresh();
  fs.writeFile('/Documents/Notes.txt', 'x');
  assert.deepEqual(fs.search('notes').map((e) => e.path), ['/Documents/Notes.txt']);
  assert.ok(fs.search('place').some((e) => e.path === '/Documents/Journal/Placeholder.txt'));
  fs.trash('/Documents/Notes.txt');
  assert.equal(fs.search('notes').length, 0);
  assert.deepEqual(fs.search(''), []);
});

await test('Recycle Bin: trash, restore, purge, empty, survives reload', () => {
  const fs = fresh();
  const binPath = fs.trash('/Documents/Journal/Placeholder.txt');
  assert.equal(binPath, '/Recycle Bin/Placeholder.txt');
  assert.equal(fs.stat('/Documents/Journal/Placeholder.txt'), null);
  assert.equal(fs.stat(binPath).restoreTo, '/Documents/Journal/Placeholder.txt');
  assert.throws(() => fs.trash(binPath), /already in the Recycle Bin/);
  const f2 = reload(fs);
  assert.ok(f2.stat('/Recycle Bin/Placeholder.txt'));
  assert.equal(f2.stat('/Documents/Journal/Placeholder.txt'), null);
  assert.equal(f2.restore('/Recycle Bin/Placeholder.txt'), '/Documents/Journal/Placeholder.txt');
  assert.equal(f2.readFile('/Documents/Journal/Placeholder.txt').restoreTo, '');
  f2.createFolder('/Documents', 'Tmp'); f2.writeFile('/Documents/Tmp/a.txt', 'a');
  const t = f2.trash('/Documents/Tmp');
  f2.remove('/Documents/Journal');
  assert.equal(f2.restore(t), '/Documents/Tmp');
  assert.ok(f2.stat('/Documents/Tmp/a.txt'));
  const again = f2.trash('/Documents/Tmp');
  f2.emptyBin();
  assert.equal(f2.stat(again), null);
  assert.equal(f2.list('/Recycle Bin').length, 0);
});

console.log(`\n${passed} tests passed`);
