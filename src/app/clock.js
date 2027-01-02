// The phone's own switch for 24-hour time. A web page can't see it, so the iOS and Android apps say it in window.kaejiClock24
// (SceneDelegate.swift, MainActivity.java), at the start and each time kaeji is opened again. In a browser the language decides.
import { setClock } from '../lib/eaten.js';
import { render } from './render.js';

const read = () => setClock(window.kaejiClock24);
export function initClock() {
  read();
  window.addEventListener('kaejiclock', () => { if (read()) render(); });
}
