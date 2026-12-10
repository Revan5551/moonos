import { el } from '../dom.js';
import { icon } from '../icons.js';
import { moonPhase } from '../moon.js';
import { wallpaperThumb, WALLPAPER_NAMES } from '../wallpaper.js';
import { resetSavedData } from '../dialogs.js';
import * as settings from '../settings.js';

const WALLPAPER_LABELS = { dusk: 'Dusk', midnight: 'Midnight', dawn: 'Dawn' };

export default {
  id: 'settings',
  name: 'Settings',
  icon: 'gear',
  desc: 'Appearance, motion and storage',
  size: [560, 560],
  pinned: true,
  single: true,

  mount({ win, body, fs, launcher }) {
    const syncers = [];
    const group = (title, ...rows) => el('section', { class: 'st-group' }, [el('h3', { text: title }), ...rows]);
    const row = (label, hint, control) => el('div', { class: 'st-row' }, [el('div', { class: 'st-label' }, [el('span', { text: label }), hint ? el('small', { text: hint }) : null]), control]);

    const toggle = (key) => {
      const b = el('button', { type: 'button', class: 'sw', role: 'switch', 'aria-label': key, onclick: () => settings.set(key, !settings.get(key)) }, [el('span', { class: 'knob' })]);
      syncers.push(() => b.setAttribute('aria-checked', String(!!settings.get(key))));
      return b;
    };
    const segmented = (key, options) => {
      const wrap = el('div', { class: 'seg', role: 'radiogroup' }, options.map(([value, label]) => el('button', { type: 'button', role: 'radio', text: label, dataset: { value }, onclick: () => settings.set(key, value) })));
      syncers.push(() => { for (const b of wrap.children) b.setAttribute('aria-checked', String(settings.get(key) === b.dataset.value)); });
      return wrap;
    };
    const slider = el('input', { type: 'range', class: 'range', min: '40', max: '100', 'aria-label': 'Brightness' });
    slider.addEventListener('input', () => settings.set('brightness', Number(slider.value)));
    syncers.push(() => { slider.value = String(settings.get('brightness')); });

    const thumbs = el('div', { class: 'wp-grid', role: 'radiogroup', 'aria-label': 'Wallpaper' }, WALLPAPER_NAMES.map((name) =>
      el('button', { type: 'button', class: 'wp-choice', role: 'radio', 'aria-label': WALLPAPER_LABELS[name] + ' wallpaper', dataset: { value: name }, onclick: () => settings.set('wallpaper', name) }, [wallpaperThumb(name, WALLPAPER_LABELS[name]), el('span', { text: WALLPAPER_LABELS[name] })])));
    syncers.push(() => { for (const b of thumbs.children) b.setAttribute('aria-checked', String(settings.get('wallpaper') === b.dataset.value)); });

    const usage = el('span', { class: 'st-usage' });
    const phase = moonPhase();
    const refreshUsage = () => {
      const json = JSON.stringify(fs.serialize());
      const bytes = new Blob([json]).size;
      usage.textContent = (bytes < 1024 ? bytes + ' B' : (bytes / 1024).toFixed(1) + ' KB') + ' of changes saved in this browser';
    };

    body.append(el('div', { class: 'st' }, [
      group('Appearance', el('div', { class: 'st-wallpaper' }, [el('span', { class: 'st-sub', text: 'Wallpaper' }), thumbs]),
        row('Text size', '', segmented('textSize', [['small', 'Small'], ['normal', 'Normal'], ['large', 'Large']])),
        row('Brightness', 'Dims the whole screen', slider)),
      group('Clock and motion', row('24-hour clock', 'Used by the desktop, login and system panel', toggle('clock24')),
        row('Reduce motion', 'Turns off window and panel animations', toggle('reduceMotion'))),
      group('Notifications', row('Do not disturb', 'Hides notification panels', toggle('dnd'))),
      group('Storage', row('Saved data', '', usage),
        el('div', { class: 'st-actions' }, [el('button', { type: 'button', class: 'st-danger', onclick: () => resetSavedData(launcher.dialogs) }, [icon('trash', 18), el('span', { text: 'Reset saved data…' })])])),
      group('About', el('div', { class: 'st-about' }, [icon('launcher', 32), el('div', {}, [el('strong', { text: 'MOON OS' }), el('div', { class: 'st-sub', text: "Noelle's PC · version 2.1" })]), el('div', { class: 'st-sub', text: 'Moon: ' + phase.name.toLowerCase() })]))
    ]));

    const sync = () => { for (const fn of syncers) fn(); };
    sync();
    refreshUsage();
    const off = settings.onChange(sync);
    const offFs = fs.onChange(refreshUsage);
    win.setTitle('Settings');
    return { destroy: () => { off(); offFs(); } };
  }
};
