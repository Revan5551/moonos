// Pages available in the fictional, offline MOON Browser. Add an entry to make a new "site".
// Keys are lowercase "host" or "host/path" with no protocol. Links inside `html` use plain href
// values such as href="help.local". {{greeting}} and {{date}} are filled in when a page is shown;
// an <input data-nav> navigates to whatever is typed into it when Enter is pressed.
import { iconSvg } from './icons.js';

export const HOME_URL = 'start.local';

const tile = (href, ico, label) => `<a class="moon-tile" href="${href}">${iconSvg(ico, 30)}<span>${label}</span></a>`;

export const sites = {
  'start.local': {
    title: 'New tab',
    html: `<div class="moon-start">
      <div class="moon-logo">${iconSvg('moonSpark', 46)}<span>MOON</span></div>
      <div class="moon-date">{{date}}</div>
      <h1 class="moon-greet">{{greeting}}</h1>
      <p class="moon-sub">Where would you like to go?</p>
      <div class="moon-searchpill">${iconSvg('search', 22)}<input data-nav type="text" placeholder="Enter an address, e.g. help.local" spellcheck="false" autocomplete="off" autocapitalize="off" aria-label="Enter an address"></div>
      <div class="moon-tiles">${tile('help.local', 'info', 'Help')}${tile('about.local', 'moon', 'About MOON OS')}${tile('about:blank', 'file', 'Blank page')}</div>
    </div>`
  },
  'help.local': {
    title: 'Help',
    html: `<div class="moon-doc"><h1>Help</h1>
      <p>This browser works offline. It shows the pages defined in <code>js/sites.js</code>; anything else is reported as unreachable.</p>
      <p>To add a page, add an entry to the <code>sites</code> object with a title and an HTML string, then link to it with a plain <code>href</code>.</p>
      <p><a href="start.local">Back to the new tab page</a></p></div>`
  },
  'about.local': {
    title: 'About MOON OS',
    html: `<div class="moon-doc"><h1>About MOON OS</h1>
      <p>MOON OS is a browser-based desktop. Everything you see, including the files, windows and this page, lives inside your browser; nothing touches your real files.</p>
      <p><a href="start.local">Back to the new tab page</a></p></div>`
  },
  'about:blank': { title: 'Blank page', html: '' }
};

export function normalizeUrl(raw) {
  let url = String(raw || '').trim();
  if (!url) return HOME_URL;
  if (/^about:/i.test(url)) return url.toLowerCase();
  url = url.replace(/^[a-z][a-z0-9+.-]*:\/\//i, '');
  url = url.replace(/[?#].*$/, '');
  url = url.replace(/\/+$/, '');
  return url.toLowerCase() || HOME_URL;
}

export function resolveSite(url) {
  return Object.hasOwn(sites, url) ? sites[url] : null;
}

// Fills the {{...}} placeholders in a page.
export function fillPlaceholders(html, date = new Date()) {
  const h = date.getHours();
  const word = h < 5 ? 'night.' : h < 12 ? 'morning.' : h < 18 ? 'afternoon.' : h < 22 ? 'evening.' : 'night.';
  const dateText = date.toLocaleDateString('en-US', { weekday: 'long' }).toUpperCase() + ' · ' + date.getDate() + ' ' + date.toLocaleDateString('en-US', { month: 'long' }).toUpperCase() + ' ' + date.getFullYear();
  return html.replace(/\{\{greeting\}\}/g, `Good <span class="gold">${word}</span>`).replace(/\{\{date\}\}/g, dateText);
}
