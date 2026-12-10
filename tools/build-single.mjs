// Bundles the whole site into ONE self-contained HTML file (code, styles and content embedded) that also
// works when opened straight from disk or uploaded as a single file:   npm run build:single [output.html]
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { scanContent, IMAGE_MIME } from './manifest-lib.mjs';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
// Dependencies must come before the modules that import them.
const ORDER = ['dom', 'icons', 'moon', 'filesystem', 'persistence', 'settings', 'content', 'wallpaper', 'windowManager', 'dialogs', 'notifications',
  'sites', 'launcher', 'apps/explorer', 'apps/textEditor', 'apps/imageViewer', 'apps/browser', 'apps/settingsApp', 'apps/index',
  'dock', 'launcherPanel', 'desktop', 'startup', 'main'];
const key = (p) => p.replace(/^.*\//, '').replace(/\.js$/, '');

function transform(source) {
  const names = [];
  const body = source
    .replace(/import\s+\*\s+as\s+(\w+)\s+from\s+'([^']+)';/g, (_, a, p) => `const ${a} = __M["${key(p)}"];`)
    .replace(/import\s+(\w+)\s+from\s+'([^']+)';/g, (_, a, p) => `const ${a} = __M["${key(p)}"].default;`)
    .replace(/import\s*\{([^}]*)\}\s*from\s+'([^']+)';/g, (_, list, p) =>
      `const {${list.split(',').map((x) => x.trim()).filter(Boolean).map((x) => x.replace(/\s+as\s+/, ': ')).join(', ')}} = __M["${key(p)}"];`)
    .replace(/export default /g, '__E.default = ')
    .replace(/export const (\w+) =/g, 'const $1 = __E.$1 =')
    .replace(/export (async function|function|class) (\w+)/g, (_, kind, name) => { names.push(name); return `${kind} ${name}`; });
  return body + names.map((n) => `\n__E.${n} = ${n};`).join('');
}

const entries = [];
for (const e of await scanContent(path.join(root, 'content'))) {
  const { abs, ...rest } = e;
  if (e.type === 'file' && e.encoding === 'text') rest.content = fs.readFileSync(abs, 'utf8').replace(/^\uFEFF/, '');
  else if (e.type === 'file' && e.encoding === 'url') {
    rest.encoding = 'dataurl';
    rest.content = `data:${IMAGE_MIME[e.ext]};base64,${fs.readFileSync(abs).toString('base64')}`;
  }
  entries.push(rest);
}

const bundle = ORDER.map((m) => `__M["${key(m)}"] = (function () { const __E = {};\n${transform(fs.readFileSync(path.join(root, 'js', m + '.js'), 'utf8'))}\nreturn __E; })();`).join('\n\n');
const assets = {};
const wpDir = path.join(root, 'assets', 'wallpapers');
if (fs.existsSync(wpDir)) for (const f of fs.readdirSync(wpDir)) if (/\.(jpe?g|png|webp)$/i.test(f)) assets[`assets/wallpapers/${f}`] = `data:${f.endsWith('.png') ? 'image/png' : f.endsWith('.webp') ? 'image/webp' : 'image/jpeg'};base64,${fs.readFileSync(path.join(wpDir, f)).toString('base64')}`;
const script = `window.NOELLE_CONTENT = ${JSON.stringify(entries).replace(/</g, '\\u003c')};\nwindow.NOELLE_ASSETS = ${JSON.stringify(assets)};\nconst __M = {};\n${bundle}`;

const source = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const hrefs = [...source.matchAll(/<link rel="stylesheet" href="([^"]+)">/g)].map((m) => m[1]);
const css = hrefs.map((href) => fs.readFileSync(path.join(root, href), 'utf8')).join('\n');
let placed = false;
const html = source
  .replace(/\s*<meta http-equiv="Content-Security-Policy"[^>]*>/, '')
  .replace(/\s*<link rel="stylesheet" href="[^"]+">/g, () => { if (placed) return ''; placed = true; return `\n  <style>\n${css}\n  </style>`; })
  .replace(/<script type="module"[^>]*><\/script>/, () => `<script>\n${script}\n</script>`);

const target = process.argv[2] || path.join(root, 'dist', 'noelles-pc.html');
fs.mkdirSync(path.dirname(target), { recursive: true });
fs.writeFileSync(target, html);
console.log('Wrote', target, (html.length / 1024).toFixed(0) + ' KB');
