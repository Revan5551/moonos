// MOON OS wallpaper: high-resolution photographic-style images (assets/wallpapers), cropped responsively with
// object-fit: cover. Landscape (2560x1440) and portrait (1440x2560) versions are chosen by screen shape.
// The single-file build embeds the images in window.NOELLE_ASSETS; otherwise they load from assets/.
export const WALLPAPER_NAMES = ['dusk', 'midnight', 'dawn'];

const assetUrl = (path) => (window.NOELLE_ASSETS && window.NOELLE_ASSETS[path]) || path;
export const wallpaperUrl = (name, kind) => assetUrl(`assets/wallpapers/${name}-${kind}.jpg`);

export function wallpaperThumb(name, label) {
  const img = new Image();
  img.className = 'wp-thumb'; img.alt = label || ''; img.decoding = 'async'; img.draggable = false;
  img.src = wallpaperUrl(name, 'thumb');
  return img;
}

export function mountWallpaper(container, name = 'dusk') {
  let current = name;
  let ready = Promise.resolve();
  let timer = null;
  const kind = () => (window.innerHeight > window.innerWidth * 1.05 ? 'portrait' : 'landscape');

  function show() {
    const url = wallpaperUrl(current, kind());
    if (container.dataset.src === url) return ready;
    container.dataset.src = url;
    container.dataset.name = current;
    container.dataset.kind = kind();
    const img = new Image();
    img.className = 'wp-img'; img.alt = ''; img.decoding = 'async'; img.draggable = false;
    ready = new Promise((resolve) => {
      img.onload = () => {
        img.classList.add('on');
        for (const old of container.querySelectorAll('.wp-img')) if (old !== img) { old.classList.remove('on'); setTimeout(() => old.remove(), 700); }
        resolve();
      };
      img.onerror = () => { container.dataset.src = ''; resolve(); };
    });
    img.src = url;
    container.append(img);
    return ready;
  }

  window.addEventListener('resize', () => { clearTimeout(timer); timer = setTimeout(show, 150); });
  show();
  return { set(n) { current = n; return show(); }, ready: () => ready };
}
