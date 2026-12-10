// System settings + recents, saved through persistence.js. Everything else reads from here.
import * as persist from './persistence.js';

const DEFAULTS = { clock24: true, reduceMotion: false, dnd: false, brightness: 100, wallpaper: 'dusk', textSize: 'normal', recent: [] };
const WALLPAPERS = ['dusk', 'midnight', 'dawn'];
const TEXT_SIZES = ['small', 'normal', 'large'];
let data = { ...DEFAULTS };
const listeners = new Set();

function sanitize(raw) {
  const out = { ...DEFAULTS };
  if (!raw || typeof raw !== 'object') return out;
  for (const k of ['clock24', 'reduceMotion', 'dnd']) if (typeof raw[k] === 'boolean') out[k] = raw[k];
  if (Number.isFinite(raw.brightness)) out.brightness = Math.min(100, Math.max(40, Math.round(raw.brightness)));
  if (WALLPAPERS.includes(raw.wallpaper)) out.wallpaper = raw.wallpaper;
  if (TEXT_SIZES.includes(raw.textSize)) out.textSize = raw.textSize;
  if (Array.isArray(raw.recent)) out.recent = raw.recent.filter((r) => r && (r.type === 'app' || r.type === 'file') && typeof r.id === 'string').slice(0, 8);
  return out;
}

export function reducedMotion() {
  return data.reduceMotion || (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
}

function applyToPage() {
  const root = document.documentElement;
  root.dataset.motion = reducedMotion() ? 'reduced' : 'full';
  root.dataset.text = data.textSize;
  const dimmer = document.getElementById('dimmer');
  if (dimmer) dimmer.style.opacity = String(((100 - data.brightness) / 100) * 0.75);
}

export function init() {
  data = sanitize(persist.load('settings'));
  applyToPage();
}

export const get = (key) => data[key];

export function set(key, value) {
  if (!Object.hasOwn(DEFAULTS, key)) return;
  data = sanitize({ ...data, [key]: value });
  persist.saveSoon('settings', () => data);
  applyToPage();
  for (const cb of listeners) { try { cb(key, data[key]); } catch (err) { console.error(err); } }
}

export function onChange(cb) { listeners.add(cb); return () => listeners.delete(cb); }

// type 'app' (id = app id) or 'file' (id = path); newest first, no duplicates.
export function addRecent(type, id) {
  set('recent', [{ type, id, at: Date.now() }, ...data.recent.filter((r) => !(r.type === type && r.id === id))].slice(0, 8));
}

export function reset() { data = { ...DEFAULTS }; applyToPage(); }
