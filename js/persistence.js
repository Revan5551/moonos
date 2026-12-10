// Saving to the browser's localStorage (private to this site). Changes are saved shortly after
// they happen and immediately when the page is hidden or closed, so a refresh never loses data.
const PREFIX = 'noelles-pc:v1:';
const timers = new Map();
const pending = new Map();
let errorHandler = null;
let reported = false;

function store() {
  try { return window.localStorage; } catch (_) { return null; }
}

export function onError(cb) { errorHandler = cb; }

export function load(key) {
  try {
    const raw = store().getItem(PREFIX + key);
    return raw ? JSON.parse(raw) : null;
  } catch (err) {
    console.warn('Could not read saved data:', key, err.message);
    return null;
  }
}

function write(key, data) {
  try {
    store().setItem(PREFIX + key, JSON.stringify(data));
  } catch (err) {
    if (!reported) { reported = true; if (errorHandler) errorHandler(err); }
  }
}

function flushKey(key) {
  clearTimeout(timers.get(key));
  timers.delete(key);
  const getData = pending.get(key);
  if (!getData) return;
  pending.delete(key);
  write(key, getData());
}

// getData runs when the save happens, so it always writes the latest state.
export function saveSoon(key, getData, delay = 300) {
  pending.set(key, getData);
  clearTimeout(timers.get(key));
  timers.set(key, setTimeout(() => flushKey(key), delay));
}

export function flushAll() {
  for (const key of [...pending.keys()]) flushKey(key);
}

export function clearAll() {
  for (const t of timers.values()) clearTimeout(t);
  timers.clear();
  pending.clear();
  try {
    const s = store();
    for (const k of Object.keys(s)) if (k.startsWith(PREFIX)) s.removeItem(k);
  } catch (_) { /* nothing to clear */ }
}

window.addEventListener('pagehide', flushAll);
window.addEventListener('beforeunload', flushAll);
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') flushAll(); });
