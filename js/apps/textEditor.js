import { el } from '../dom.js';
import { icon } from '../icons.js';
import { VirtualFS } from '../filesystem.js';
import { openFinalStoryDocument, closeFinalStoryDocument } from '../storyMusic.js';

const MAX_GUTTER_LINES = 4000; // beyond this, line numbers are skipped to keep huge files fast

export default {
  id: 'texteditor',
  name: 'Text Editor',
  icon: 'doc',
  desc: 'Read text documents',
  size: [620, 480],
  pinned: true,
  handles: ['text'],

  mount({ win, body, fs, launcher }, params) {
    let path = null;
    let shown = '';
    let fontSize = Math.min(32, Math.max(12, Number(params.size) || 17));
    let wrap = params.wrap !== false;
    let numbers = params.numbers !== false;
    let finalStoryDocumentActive = false;
    const FINAL_STORY_PATH = '/Documents/Journal/06 - Snow Angels.txt';

    const tb = (label, ico, fn) => el('button', { type: 'button', class: 'tbtn', 'aria-label': label, title: label, onclick: fn }, [ico]);
    const openBtn = tb('Open file', icon('open', 18), () => launcher.dialogs.pickFile({
      title: 'Open text file', kinds: ['text'], startPath: path ? VirtualFS.parent(path) : '/Documents', onPick: load
    }));
    const smaller = tb('Smaller text', el('span', { class: 'glyph', text: 'A−' }), () => setSize(fontSize - 1));
    const larger = tb('Larger text', el('span', { class: 'glyph big', text: 'A+' }), () => setSize(fontSize + 1));
    const wrapBtn = tb('Wrap lines', icon('wrap', 18), () => { wrap = !wrap; applyView(); win.notifyChange(); });
    const numBtn = tb('Line numbers', icon('lines', 18), () => { numbers = !numbers; applyView(); win.notifyChange(); });
    const nameLabel = el('span', { class: 'path-label', text: 'No file open' });
    const reader = el('div', { class: 'reader', tabindex: '0', role: 'document', 'aria-label': 'File contents' });
    const scroll = el('div', { class: 'te-scroll' }, [reader]);
    const empty = el('p', { class: 'te-empty', text: 'Open a text file to read it here.' });
    const status = el('div', { class: 'statusbar' });
    body.append(el('div', { class: 'bar te-bar' }, [openBtn, nameLabel, smaller, larger, wrapBtn, numBtn]), el('div', { class: 'te-wrap' }, [scroll, empty]), status);

    reader.addEventListener('keydown', (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'a') { e.preventDefault(); const sel = window.getSelection(); sel.selectAllChildren(reader); }
    });

    function applyView() {
      reader.style.setProperty('--te-size', fontSize + 'px');
      reader.classList.toggle('nowrap', !wrap);
      reader.classList.toggle('nonum', !numbers || reader.dataset.big === '1');
      wrapBtn.classList.toggle('on', wrap);
      numBtn.classList.toggle('on', numbers);
    }
    function setSize(n) { fontSize = Math.min(32, Math.max(12, n)); applyView(); win.notifyChange(); }

    function describe(text) {
      const lines = text.length ? text.split('\n').length : 0;
      status.textContent = `${lines} ${lines === 1 ? 'line' : 'lines'}  ·  ${text.length} characters  ·  read-only`;
    }

    function show(text) {
      const lines = text.split('\n');
      reader.dataset.big = lines.length > MAX_GUTTER_LINES ? '1' : '0';
      const frag = document.createDocumentFragment();
      lines.forEach((line, i) => frag.append(el('div', { class: 'ln' }, [el('span', { class: 'no', text: String(i + 1) }), el('span', { class: 'tx', text: line })])));
      reader.replaceChildren(frag);
      empty.hidden = true;
      applyView();
      describe(text);
    }

    function showError(message) {
      reader.replaceChildren();
      empty.hidden = false;
      empty.textContent = message;
      status.textContent = '';
    }

    function load(p) {
      const normalizedPath = VirtualFS.normalize(p);
      if (finalStoryDocumentActive && normalizedPath !== FINAL_STORY_PATH) {
        finalStoryDocumentActive = false;
        closeFinalStoryDocument();
      }
      const file = fs.readFile(p);
      if (!file) { showError('File not found: ' + p); return; }
      if (file.kind !== 'text') { showError('Not a text file: ' + file.name); return; }
      path = file.path;
      if (path === FINAL_STORY_PATH && !finalStoryDocumentActive) {
        finalStoryDocumentActive = true;
        openFinalStoryDocument();
      }
      shown = file.content;
      show(file.content);
      scroll.scrollTop = 0;
      nameLabel.textContent = file.name;
      win.setTitle(file.name + ' — Text Editor');
      win.notifyChange();
    }

    const unsubscribe = fs.onChange(() => {
      if (!path) return;
      const file = fs.readFile(path);
      if (!file) { showError('This file was deleted or moved: ' + path); shown = ''; return; }
      if (file.content !== shown) { shown = file.content; show(file.content); }
    });

    applyView();
    empty.hidden = false;
    if (params.path) load(params.path);
    return {
      getParams: () => ({ path, size: fontSize, wrap, numbers }),
      destroy() {
        unsubscribe();
        if (finalStoryDocumentActive) {
          finalStoryDocumentActive = false;
          closeFinalStoryDocument();
        }
      }
    };
  }
};
