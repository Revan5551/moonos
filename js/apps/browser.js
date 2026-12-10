import { el, clear } from '../dom.js';
import { icon } from '../icons.js';
import { HOME_URL, normalizeUrl, resolveSite, fillPlaceholders } from '../sites.js';

export default {
  id: 'browser',
  name: 'MOON Browser',
  icon: 'moonSpark',
  desc: 'Browse the offline pages',
  size: [780, 520],
  pinned: true,

  mount({ win, body, launcher }, params) {
    let history = Array.isArray(params.history) ? params.history.filter((u) => typeof u === 'string').slice(-50) : [];
    let index = Number.isInteger(params.index) ? params.index : history.length - 1;
    if (!history.length) { history = [HOME_URL]; index = 0; }
    index = Math.min(Math.max(index, 0), history.length - 1);

    const b = (label, ico, fn) => el('button', { type: 'button', class: 'br-btn', 'aria-label': label, title: label, onclick: fn }, [icon(ico, 18)]);
    const backBtn = b('Back', 'arrowLeft', () => go(index - 1));
    const fwdBtn = b('Forward', 'arrowRight', () => go(index + 1));
    const reloadBtn = b('Reload', 'reload', () => render());
    const homeBtn = b('Home', 'home', () => navigate(HOME_URL));
    const historyBtn = b('History', 'history', showHistory);
    const urlInput = el('input', { type: 'text', class: 'br-url', spellcheck: 'false', autocomplete: 'off', autocapitalize: 'off', 'aria-label': 'Address' });
    urlInput.addEventListener('keydown', (e) => { if (e.key === 'Enter') navigate(urlInput.value); });
    urlInput.addEventListener('focus', () => urlInput.select());
    const view = el('div', { class: 'br-view' });
    body.append(el('div', { class: 'br-bar' }, [homeBtn, backBtn, fwdBtn, reloadBtn, el('div', { class: 'br-urlwrap' }, [icon('search', 16), urlInput]), historyBtn]), view);

    // Links and the search pill inside pages are routed through this fictional browser.
    view.addEventListener('click', (e) => {
      const a = e.target.closest('a');
      if (!a) return;
      e.preventDefault();
      const href = a.getAttribute('href');
      if (href && !href.startsWith('#')) navigate(href);
    });
    view.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && e.target.matches('input[data-nav]')) navigate(e.target.value);
    });

    function showHistory() {
      launcher.dialogs.choose({
        title: 'History', empty: 'No pages visited yet.',
        items: history.map((u, i) => ({ label: (resolveSite(u) ? resolveSite(u).title + ' - ' : '') + u, value: i })).reverse(),
        onPick: go
      });
    }

    function navigate(raw) {
      const url = normalizeUrl(raw);
      if (url !== history[index]) {
        history.splice(index + 1);
        history.push(url);
        if (history.length > 50) history.shift();
        index = history.length - 1;
      }
      render();
    }

    function go(i) {
      if (i < 0 || i >= history.length) return;
      index = i;
      render();
    }

    function render() {
      const url = history[index];
      const site = resolveSite(url);
      clear(view);
      if (site) {
        view.innerHTML = fillPlaceholders(site.html); // developer-authored strings from sites.js only
        win.setTitle(site.title + ' — MOON Browser');
      } else {
        view.append(el('div', { class: 'moon-doc' }, [
          el('h1', { text: "This site can't be reached" }),
          el('p', { text: url + ' is not available. This browser works offline and only shows pages defined in sites.js.' }),
          el('p', {}, [el('a', { href: HOME_URL, text: 'Go to the new tab page' })])
        ]));
        win.setTitle('Unavailable — MOON Browser');
      }
      view.scrollTop = 0;
      urlInput.value = url === HOME_URL ? '' : url;
      urlInput.placeholder = 'Search the web or enter an address';
      homeBtn.classList.toggle('on', url === HOME_URL);
      backBtn.disabled = index <= 0;
      fwdBtn.disabled = index >= history.length - 1;
      win.notifyChange();
    }

    render();
    return { getParams: () => ({ history, index }) };
  }
};
