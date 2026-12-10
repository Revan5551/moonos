// MOON OS icon set: one consistent monoline family (24px grid). Strokes use currentColor
// (gold by default); class "b" = slate accent, "fa" = soft fill, "fs" = solid fill.
const MOON = 'M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z';
const FOLDER = 'M3 7.5A1.5 1.5 0 0 1 4.5 6H9l2 2.2h8.5A1.5 1.5 0 0 1 21 9.7v8.8a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 18.5z';
const TRASH = '<path d="M4.5 7h15M9.5 7V4.8h5V7"/><path class="fa" d="M6.5 7l.9 12.2a1.6 1.6 0 0 0 1.6 1.5h6a1.6 1.6 0 0 0 1.6-1.5L17.5 7z"/><path d="M10.2 11v6M13.8 11v6"/>';
const WIFI = '<path d="M3 9.5a13 13 0 0 1 18 0M6 13a8.5 8.5 0 0 1 12 0M9 16.5a4 4 0 0 1 6 0"/><circle class="fs" cx="12" cy="19.7" r="1"/>';
const BELL = '<path d="M6 17.5h12l-1.4-2V11a4.6 4.6 0 0 0-9.2 0v4.5z"/><path d="M10 20a2.1 2.1 0 0 0 4 0"/>';

function gearPath(teeth = 8, outer = 9.4, inner = 7.2) {
  const pts = [];
  for (let i = 0; i < teeth; i++) {
    const c = (i * 2 * Math.PI) / teeth;
    for (const [da, r] of [[-0.3, inner], [-0.16, outer], [0.16, outer], [0.3, inner]]) pts.push([12 + Math.cos(c + da) * r, 12 + Math.sin(c + da) * r]);
  }
  return 'M' + pts.map(([x, y]) => x.toFixed(2) + ' ' + y.toFixed(2)).join('L') + 'z';
}

const PATHS = {
  moon: `<path class="fa" d="${MOON}"/>`,
  moonSpark: `<path class="fa" d="${MOON}" transform="translate(-1.2 1.2) scale(.92)"/><path class="fs" d="M18 2.6l.8 2 2 .8-2 .8-.8 2-.8-2-2-.8 2-.8z"/>`,
  launcher: `<circle cx="12" cy="12" r="9"/><g transform="translate(7.1 7.2) scale(.42)"><path class="fs" d="${MOON}"/></g>`,
  apps: '<circle class="fa" cx="8.6" cy="8.6" r="3.9"/><circle class="fa" cx="15.4" cy="8.6" r="3.9"/><circle class="fa" cx="8.6" cy="15.4" r="3.9"/><circle class="fa" cx="15.4" cy="15.4" r="3.9"/>',
  folder: `<path class="fa" d="${FOLDER}"/>`,
  folderPlus: `<path class="fa" d="${FOLDER}"/><path d="M12 11.5v5M9.5 14h5"/>`,
  doc: '<path class="fa" d="M7 3h6.5L19 8.5V19a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z"/><path d="M13.5 3v5.5H19M8.5 13h7M8.5 16.5h5"/>',
  file: '<path class="fa" d="M7 3h6.5L19 8.5V19a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z"/><path d="M13.5 3v5.5H19"/>',
  image: '<rect class="fa" x="3" y="4.5" width="18" height="15" rx="2.5"/><circle cx="8.5" cy="9.5" r="1.6"/><path class="b" d="M3.5 17l5-4.8 4 3.6 3-2.8 5 4.6"/>',
  gear: `<path class="fa" d="${gearPath()}"/><circle cx="12" cy="12" r="2.9"/>`,
  power: '<path d="M12 3.5v8"/><path d="M6.7 6.9a8 8 0 1 0 10.6 0"/>',
  search: '<circle cx="10.5" cy="10.5" r="6.5"/><path d="M15.5 15.5l5 5"/>',
  trash: TRASH,
  trashFull: TRASH + '<path class="b" d="M8.2 7L9 3.6h6L15.8 7"/>',
  wifi: WIFI,
  wifiOff: WIFI + '<path d="M4 4l16 16"/>',
  battery: '<rect x="2.5" y="8" width="16.5" height="8.5" rx="2.2"/><path d="M21.2 11v3"/><rect class="fs batt-fill" x="4.3" y="9.8" width="12.9" height="4.9" rx="1"/>',
  sparkle: '<path class="fs" d="M12 3l1.7 5.3L19 10l-5.3 1.7L12 17l-1.7-5.3L5 10l5.3-1.7z"/>',
  sun: '<circle class="fa" cx="12" cy="12" r="4"/><path d="M12 2.5v2.3M12 19.2v2.3M2.5 12h2.3M19.2 12h2.3M5.3 5.3l1.6 1.6M17.1 17.1l1.6 1.6M18.7 5.3l-1.6 1.6M6.9 17.1l-1.6 1.6"/>',
  bell: BELL,
  bellOff: BELL + '<path d="M4 4l16 16"/>',
  close: '<path d="M6.5 6.5l11 11M17.5 6.5l-11 11"/>',
  minus: '<path d="M6.5 12h11"/>',
  square: '<rect x="6.5" y="6.5" width="11" height="11" rx="2.2"/>',
  restore: '<rect x="5.5" y="9.5" width="9" height="9" rx="2"/><path d="M9.5 9.5V7.5a2 2 0 0 1 2-2h5a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/>',
  chevR: '<path d="M9 6l6 6-6 6"/>',
  chevL: '<path d="M15 6l-6 6 6 6"/>',
  chevD: '<path d="M6 9l6 6 6-6"/>',
  chevU: '<path d="M6 15l6-6 6 6"/>',
  arrowUp: '<path d="M12 19.5v-14M6.5 11L12 5.5 17.5 11"/>',
  arrowLeft: '<path d="M19.5 12h-14M11 6.5L5.5 12 11 17.5"/>',
  arrowRight: '<path d="M4.5 12h14M13 6.5l5.5 5.5-5.5 5.5"/>',
  copy: '<rect x="8.5" y="8.5" width="11" height="11" rx="2"/><path d="M15.5 8.5V6A1.5 1.5 0 0 0 14 4.5H6A1.5 1.5 0 0 0 4.5 6v8A1.5 1.5 0 0 0 6 15.5h2.5"/>',
  cut: '<circle cx="7" cy="17.5" r="2.5"/><circle cx="17" cy="17.5" r="2.5"/><path d="M8.7 15.7L18 4.5M15.3 15.7L6 4.5"/>',
  paste: '<rect x="5.5" y="5" width="13" height="15.5" rx="2"/><path d="M9 5V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v1M9 11h6M9 14.5h4"/>',
  pencil: '<path d="M4 20l1-4L16.5 4.5a2.1 2.1 0 0 1 3 3L8 19z"/><path d="M14.5 6.5l3 3"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5.5"/><circle class="fs" cx="12" cy="7.9" r=".7"/>',
  open: '<path d="M14 4h6v6M20 4l-8.5 8.5M18 14v4.5a1.5 1.5 0 0 1-1.5 1.5h-11A1.5 1.5 0 0 1 4 18.5v-11A1.5 1.5 0 0 1 5.5 6H10"/>',
  undo: '<path d="M4 12a8 8 0 1 1 2.6 5.9"/><path d="M4 6.5V12h5.5"/>',
  zoomIn: '<circle cx="10.5" cy="10.5" r="6.5"/><path d="M15.5 15.5l5 5M10.5 8v5M8 10.5h5"/>',
  zoomOut: '<circle cx="10.5" cy="10.5" r="6.5"/><path d="M15.5 15.5l5 5M8 10.5h5"/>',
  fit: '<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>',
  home: '<path class="fa" d="M4 11l8-7 8 7v8.5a.5.5 0 0 1-.5.5H15v-6H9v6H4.5a.5.5 0 0 1-.5-.5z"/>',
  reload: '<path d="M20 12a8 8 0 1 1-2.6-5.9"/><path d="M20 4.5V9h-4.5"/>',
  history: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
  lines: '<path d="M4 7h2M4 12h2M4 17h2M9.5 7H20M9.5 12H20M9.5 17H17"/>',
  wrap: '<path d="M4 6.5h16M4 12h11.5a3 3 0 0 1 0 6H12M13.5 15.8L11.5 18l2 2.2M4 17.5h4"/>',
  sidebar: '<rect x="3" y="4.5" width="18" height="15" rx="2.5"/><path d="M9.5 4.5v15"/>',
  user: '<circle cx="12" cy="8.5" r="3.8"/><path d="M4.5 20a7.5 7.5 0 0 1 15 0"/>',
  check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
  dot: '<circle class="fs" cx="12" cy="12" r="3"/>'
};

export const iconSvg = (name, size = 20) =>
  `<svg viewBox="0 0 24 24" width="${size}" height="${size}" aria-hidden="true" focusable="false">${PATHS[name] || ''}</svg>`;

// Returns <span class="ico"> with the SVG. Static strings only, so innerHTML is safe here.
export function icon(name, size = 20, cls = '') {
  const span = document.createElement('span');
  span.className = ('ico ' + cls).trim();
  span.innerHTML = iconSvg(name, size);
  return span;
}

export const hasIcon = (name) => Object.hasOwn(PATHS, name);
export const ICON_NAMES = Object.keys(PATHS);

const KIND_ICON = { folder: 'folder', text: 'doc', image: 'image', file: 'file' };
export const kindIcon = (kind) => KIND_ICON[kind] || 'file';
