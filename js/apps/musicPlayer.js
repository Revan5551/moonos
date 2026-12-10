import { el } from '../dom.js';
import { icon } from '../icons.js';
import { registerPlayerAudio, subscribeStoryMusic, isStoryMusicLocked } from '../storyMusic.js';

const TRACKS = [
  { title: 'findher', note: 'Personal collection', file: 'findher.mp3' },
  { title: 'A Town Called Hometown', artist: 'Deltarune', file: 'hometown.mp3' },
  { title: 'On Little Cat Feet', artist: 'OneShot', file: 'on-little-cat-feet.mp3' },
  { title: 'By Your Side.', artist: 'OMORI', file: 'by-your-side.mp3' },
  { title: "It's Raining Somewhere Else", artist: 'Undertale', file: 'its-raining-somewhere-else.mp3' },
  { title: 'Holland, 1945', artist: 'Neutral Milk Hotel', file: 'holland1945.mp3' }
];

const audioUrl = (file) => new URL('../../assets/music/' + file, import.meta.url).href;

export default {
  id: 'music',
  name: 'Music Player',
  icon: 'music',
  desc: 'A small personal music library',
  size: [560, 500],
  pinned: true,
  single: true,

  mount({ win, body }) {
    let current = 0;
    const audio = new Audio();
    audio.preload = 'metadata';
    const unregisterAudio = registerPlayerAudio(audio);
    const title = el('div', { class: 'mp-now-title', text: TRACKS[0].title });
    const artist = el('div', { class: 'mp-now-artist', text: TRACKS[0].artist || TRACKS[0].note });
    const status = el('div', { class: 'mp-status', text: 'Choose a track to begin' });
    const playBtn = el('button', { type: 'button', class: 'mp-control mp-play', 'aria-label': 'Play', title: 'Play' }, [icon('play', 20)]);
    const prevBtn = el('button', { type: 'button', class: 'mp-control', 'aria-label': 'Previous track', title: 'Previous track' }, [icon('skipBack', 18)]);
    const nextBtn = el('button', { type: 'button', class: 'mp-control', 'aria-label': 'Next track', title: 'Next track' }, [icon('skipForward', 18)]);
    const seek = el('input', { type: 'range', class: 'mp-seek', min: '0', max: '1000', value: '0', 'aria-label': 'Track position' });
    const elapsed = el('span', { class: 'mp-time', text: '0:00' });
    const duration = el('span', { class: 'mp-time', text: '0:00' });
    const volume = el('input', { type: 'range', class: 'mp-volume', min: '0', max: '1', step: '0.01', value: '0.8', 'aria-label': 'Volume' });
    const list = el('div', { class: 'mp-list', role: 'list' });
    const rows = [];
    const controls = [prevBtn, playBtn, nextBtn, seek, volume];
    let storyLocked = isStoryMusicLocked();
    let permanentRow = null;
    function applyStoryLock(phase) {
      storyLocked = phase !== 'idle';
      controls.forEach((control) => { control.disabled = storyLocked; });
      rows.forEach((row) => { row.disabled = storyLocked; });
      if (phase === 'permanent') {
        // Make the system song visible in the library, even though its audio is
        // intentionally owned by storyMusic.js and cannot be controlled here.
        if (!permanentRow) {
          permanentRow = el('div', { class: 'mp-track is-current permanent-track', role: 'listitem' }, [
            el('span', { class: 'mp-track-number', text: '07' }),
            el('span', { class: 'mp-track-info' }, [
              el('strong', { text: 'slowsnow' }),
              el('small', { text: 'MOON OS · System track' })
            ]),
            icon('lock', 15)
          ]);
          list.append(permanentRow);
        }
        title.textContent = 'slowsnow';
        artist.textContent = 'MOON OS · System track';
        status.textContent = 'Now playing · Locked';
        playBtn.replaceChildren(icon('lock', 20));
        playBtn.setAttribute('aria-label', 'Locked');
        elapsed.textContent = '—';
        duration.textContent = '—';
        seek.value = '0';
      } else if (phase === 'final-document') {
        status.textContent = 'Playback suspended';
      } else {
        status.textContent = audio.src ? (audio.paused ? 'Ready' : 'Now playing') : 'Choose a track to begin';
      }
    }
    const unsubscribeStoryMusic = subscribeStoryMusic(applyStoryLock);

    function time(seconds) {
      if (!Number.isFinite(seconds)) return '0:00';
      return Math.floor(seconds / 60) + ':' + String(Math.floor(seconds % 60)).padStart(2, '0');
    }
    function sync() {
      playBtn.replaceChildren(icon(audio.paused ? 'play' : 'pause', 20));
      playBtn.setAttribute('aria-label', audio.paused ? 'Play' : 'Pause');
      elapsed.textContent = time(audio.currentTime);
      duration.textContent = time(audio.duration);
      seek.value = String(audio.duration ? Math.round(audio.currentTime / audio.duration * 1000) : 0);
      rows.forEach((row, i) => row.classList.toggle('is-current', i === current));
    }
    function load(index, autoplay = false) {
      if (storyLocked) return;
      current = (index + TRACKS.length) % TRACKS.length;
      const track = TRACKS[current];
      audio.pause();
      audio.src = audioUrl(track.file);
      title.textContent = track.title;
      artist.textContent = track.artist || track.note || '';
      status.textContent = 'Ready';
      sync();
      if (autoplay) {
        audio.play().then(() => { status.textContent = 'Now playing'; sync(); })
          .catch(() => { status.textContent = 'Could not play this file. Check that ' + track.file + ' exists in assets/music.'; });
      }
    }
    TRACKS.forEach((track, i) => {
      const row = el('button', { type: 'button', class: 'mp-track', role: 'listitem', onclick: () => load(i, true) }, [
        el('span', { class: 'mp-track-number', text: String(i + 1).padStart(2, '0') }),
        el('span', { class: 'mp-track-info' }, [
          el('strong', { text: track.title }),
          el('small', { text: track.artist || track.note || 'Local audio file' })
        ]),
        icon('play', 15)
      ]);
      rows.push(row);
      list.append(row);
    });
    playBtn.addEventListener('click', () => {
      if (storyLocked) return;
      if (!audio.src) load(current, false);
      if (audio.paused) audio.play().then(() => { status.textContent = 'Now playing'; sync(); })
        .catch(() => { status.textContent = 'Audio file missing or unsupported. Add ' + TRACKS[current].file + ' to assets/music.'; });
      else audio.pause();
      sync();
    });
    prevBtn.addEventListener('click', () => { if (!storyLocked) load(current - 1, true); });
    nextBtn.addEventListener('click', () => { if (!storyLocked) load(current + 1, true); });
    seek.addEventListener('input', () => { if (!storyLocked && audio.duration) audio.currentTime = Number(seek.value) / 1000 * audio.duration; });
    volume.addEventListener('input', () => { if (!storyLocked) audio.volume = Number(volume.value); });
    audio.volume = 0.8;
    audio.addEventListener('timeupdate', sync);
    audio.addEventListener('loadedmetadata', sync);
    audio.addEventListener('play', sync);
    audio.addEventListener('pause', sync);
    audio.addEventListener('ended', () => { if (!storyLocked) load(current + 1, true); });
    audio.addEventListener('error', () => { status.textContent = 'File not found or unsupported: ' + TRACKS[current].file; });
    body.append(el('div', { class: 'mp-app' }, [
      el('div', { class: 'mp-header' }, [
        el('div', { class: 'mp-eyebrow', text: 'MOON AUDIO' }),
        el('div', { class: 'mp-heading', text: 'Your music' }),
        el('div', { class: 'mp-subheading', text: 'A quiet place for the songs you keep.' })
      ]),
      el('section', { class: 'mp-now' }, [
        el('div', { class: 'mp-disc' }, [icon('music', 30)]),
        el('div', { class: 'mp-now-meta' }, [title, artist, status]),
        el('div', { class: 'mp-timeline' }, [elapsed, seek, duration]),
        el('div', { class: 'mp-controls' }, [prevBtn, playBtn, nextBtn]),
        el('div', { class: 'mp-volume-row' }, [icon('volume2', 16), volume])
      ]),
      el('div', { class: 'mp-section-title', text: 'LIBRARY · 06 TRACKS' }),
      list
    ]));
    load(0, false);
    win.setTitle('Music Player');
    return { destroy() { unsubscribeStoryMusic(); unregisterAudio(); audio.pause(); audio.removeAttribute('src'); audio.load(); } };
  }
};
