// Boot and login screens.
import { formatTime, greeting } from './dom.js';
import * as settings from './settings.js';

export function show(name) {
  for (const screen of document.querySelectorAll('.screen')) screen.hidden = screen.id !== name;
}

// Resolves after the progress line finishes, or when the person taps / presses a key.
export function runBoot() {
  return new Promise((resolve) => {
    const fill = document.getElementById('boot-fill');
    let pct = 0;
    let finished = false;
    fill.style.width = '0%';
    const done = () => {
      if (finished) return;
      finished = true;
      clearInterval(timer);
      document.removeEventListener('keydown', done);
      document.removeEventListener('pointerdown', done);
      resolve();
    };
    const timer = setInterval(() => {
      pct += 3;
      fill.style.width = Math.min(pct, 100) + '%';
      if (pct >= 100) setTimeout(done, 250);
    }, 55);
    document.addEventListener('keydown', done);
    document.addEventListener('pointerdown', done);
  });
}

// Resolves when the person signs in (button, tap or Enter).
export function runLogin() {
  return new Promise((resolve) => {
    const button = document.getElementById('login-btn');
    const tick = () => {
      const d = new Date();
      document.getElementById('login-time').textContent = formatTime(d, settings.get('clock24'));
      document.getElementById('login-date').textContent = d.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' });
      document.getElementById('login-greet').textContent = greeting(d);
    };
    tick();
    const timer = setInterval(tick, 5000);
    const finish = () => {
      clearInterval(timer);
      document.removeEventListener('keydown', onKey);
      button.removeEventListener('click', finish);
      resolve();
    };
    const onKey = (e) => { if (e.key === 'Enter' && !e.repeat) finish(); };
    button.addEventListener('click', finish);
    document.addEventListener('keydown', onKey);
    button.focus();
  });
}
