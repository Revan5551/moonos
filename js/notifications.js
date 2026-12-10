// Small floating notification panels. Respects Do Not Disturb (unless force is set).
import { el } from './dom.js';
import { icon } from './icons.js';
import * as settings from './settings.js';

export class Notifications {
  constructor(container) { this.container = container; this.items = []; }

  // opts: { message, title?, icon?, actionLabel?, onAction?, timeout?, force? } -> dismiss function
  show({ message, title = '', icon: iconName = 'sparkle', actionLabel = '', onAction = null, timeout = 5200, force = false }) {
    if (settings.get('dnd') && !force) return () => {};
    let timer = null;
    const dismiss = () => {
      clearTimeout(timer);
      if (!toast.isConnected) return;
      this.items = this.items.filter((t) => t !== toast);
      if (settings.reducedMotion()) toast.remove();
      else { toast.classList.add('leaving'); setTimeout(() => toast.remove(), 200); }
    };
    const arm = () => { clearTimeout(timer); if (timeout) timer = setTimeout(dismiss, timeout); };
    const toast = el('div', { class: 'toast', role: 'status' }, [
      icon(iconName, 22, 'toast-ico'),
      el('div', { class: 'toast-text' }, [title ? el('strong', { text: title }) : null, el('span', { text: message })]),
      actionLabel ? el('button', { type: 'button', class: 'toast-action', text: actionLabel, onclick: () => { dismiss(); if (onAction) onAction(); } }) : null,
      el('button', { type: 'button', class: 'toast-close', 'aria-label': 'Dismiss', onclick: dismiss }, [icon('close', 14)])
    ]);
    toast.addEventListener('pointerenter', () => clearTimeout(timer));
    toast.addEventListener('pointerleave', arm);
    this.container.append(toast);
    this.items.push(toast);
    while (this.items.length > 3) { const old = this.items.shift(); old.remove(); }
    arm();
    return dismiss;
  }
}
