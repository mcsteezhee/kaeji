// While a rest or a held set is timed: the screen stays on, and there are beeps.
import { state } from '../../lib/store.js';

let audio = null, lock = null, asking = false;

// Browsers only allow sound after a tap, so ticking a set gets it ready.
export function readySound() {
  if (!state.profile.restAlert) return;
  try {
    if (navigator.audioSession) navigator.audioSession.type = 'ambient'; // music from another app plays on
    audio ||= new AudioContext();
    if (audio.state !== 'running') audio.resume().catch(() => {});
  } catch { audio = null; } // no sound here: the card and the message still say it
}
// notes: [when, how high, how long], in seconds.
function play(notes) {
  if (audio?.state !== 'running') return;
  for (const [at, high, long] of notes) {
    const o = audio.createOscillator(), g = audio.createGain(), t = audio.currentTime + at;
    o.frequency.value = high;
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.35, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + long);
    o.connect(g).connect(audio.destination); o.start(t); o.stop(t + long + 0.02);
  }
  setTimeout(() => { if (!state.live?.restEnd && !state.live?.hold) audio.suspend().catch(() => {}); }, 1500); // nothing left to play
}
export function beep() {
  navigator.vibrate?.([140, 90, 140]);
  play([[0, 880, 0.16], [0.22, 880, 0.16], [0.44, 1175, 0.4]]);
}
// A set that is held: each second of getting ready, the start, and the time of last time.
const HOLD = { ready: [[0, 880, 0.1]], go: [[0, 1175, 0.4]], goal: [[0, 880, 0.16], [0.22, 1175, 0.4]] };
export function holdSound(what) {
  if (!state.profile.restAlert) return;
  if (what !== 'ready') navigator.vibrate?.(what === 'go' ? 140 : [140, 90, 140]);
  play(HOLD[what]);
}
// Called with every tick of the clock. The browser lets go of the lock by itself when Kaeji is left.
export async function keepAwake(on) {
  if (!on) { lock?.release().catch(() => {}); lock = null; return; }
  if (asking || (lock && !lock.released) || !navigator.wakeLock) return;
  asking = true;
  try { lock = await navigator.wakeLock.request('screen'); } catch { lock = { released: false, release: async () => {} }; } // refused, as on low battery: not asked again for this rest
  asking = false;
}
