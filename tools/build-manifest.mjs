// Writes content/manifest.json. Run after adding, removing or changing anything in content/.
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { scanContent, toManifest } from './manifest-lib.mjs';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const entries = await scanContent(path.join(root, 'content'));
await fs.writeFile(path.join(root, 'content', 'manifest.json'), JSON.stringify(toManifest(entries), null, 2));
console.log(`content/manifest.json written (${entries.length} entries)`);
