// Story-triggered music state. This is intentionally in-memory only:
// a MOON OS restart resets it, while closing/reopening apps does not.
const playerAudios = new Set();
const listeners = new Set();
let phase = 'idle'; // idle | final-document | permanent
let permanentAudio = null;

function emit() {
  for (const listener of listeners) {
    try { listener(phase); } catch (error) { console.error(error); }
  }
}

export function subscribeStoryMusic(listener) {
  listeners.add(listener);
  listener(phase);
  return () => listeners.delete(listener);
}

export function isStoryMusicLocked() {
  return phase !== 'idle';
}

export function registerPlayerAudio(audio) {
  playerAudios.add(audio);
  if (phase !== 'idle') audio.pause();
  return () => playerAudios.delete(audio);
}

function stopPlayerMusic() {
  for (const audio of playerAudios) {
    audio.pause();
    try { audio.currentTime = 0; } catch (_) { /* metadata may not be loaded */ }
  }
}

export function openFinalStoryDocument() {
  if (phase === 'permanent') return;
  phase = 'final-document';
  stopPlayerMusic();
  emit();
}

export function closeFinalStoryDocument() {
  if (phase !== 'final-document') return;
  phase = 'permanent';
  stopPlayerMusic();
  permanentAudio = new Audio(new URL('../assets/music/slowsnow.mp3', import.meta.url).href);
  permanentAudio.loop = true;
  permanentAudio.preload = 'auto';
  permanentAudio.volume = 0.8;
  permanentAudio.play().catch((error) => {
    console.warn('slowsnow could not start. Check assets/music/slowsnow.mp3 and browser audio permissions.', error);
  });
  emit();
}

export function resetStoryMusic() {
  if (permanentAudio) {
    permanentAudio.pause();
    permanentAudio.removeAttribute('src');
    permanentAudio.load();
    permanentAudio = null;
  }
  phase = 'idle';
  emit();
}
