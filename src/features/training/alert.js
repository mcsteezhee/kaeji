// While a rest counts down: the screen stays on, and at the end there are three beeps.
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
export function beep() {
  navigator.vibrate?.([140, 90, 140]);
  if (audio?.state !== 'running') return;
  [0, 0.22, 0.44].forEach((at, i) => {
    const o = audio.createOscillator(), g = audio.createGain(), t = audio.currentTime + at, long = i === 2 ? 0.4 : 0.16;
    o.frequency.value = i === 2 ? 1175 : 880;
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.35, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + long);
    o.connect(g).connect(audio.destination); o.start(t); o.stop(t + long + 0.02);
  });
  setTimeout(() => { if (!state.live?.restEnd) audio.suspend().catch(() => {}); }, 1500); // nothing left to play
}
// Called with every tick of the clock. The browser lets go of the lock by itself when Kaeji is left.
export async function keepAwake(on) {
  if (!on) { lock?.release().catch(() => {}); lock = null; return; }
  if (asking || (lock && !lock.released) || !navigator.wakeLock) return;
  asking = true;
  try { lock = await navigator.wakeLock.request('screen'); } catch { lock = { released: false, release: async () => {} }; } // refused, as on low battery: not asked again for this rest
  asking = false;
}
