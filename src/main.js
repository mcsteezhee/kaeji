// Entry point: first render, resume after the AI app, splash, service worker.
import './app/events.js'; // registers every tap, change and submit handler
import { initAndroid } from './app/android.js';
import { state } from './lib/store.js';
import { render } from './app/render.js';
import { $, rt, ui } from './app/state.js';
import { topBar } from './app/top-bar.js';
import { openFoodAI } from './features/food/ai-flow.js';
import { greet } from './features/pet/pet.js';
import { openTarget } from './features/food/target.js';
import { resumeWorkout } from './features/training/actions.js';
import { resumeDescribe } from './features/training/describe.js';

render();
// Came back from the AI app (or iOS restarted kaeji meanwhile)? Pick up at the paste step.
export const resumeAI = () => {
  const at = state.ui.aiPendingAt;
  if (at && Date.now() - at < 45 * 60e3 && !$('#sheets').classList.contains('on')) { ui.aiView = null; openFoodAI(); return; }
  const tt = state.ui.tPendingAt;
  if (tt && Date.now() - tt < 45 * 60e3 && !$('#sheets').classList.contains('on')) { ui.tab = 'food'; render(); openTarget('ai'); }
};
resumeAI();
if (!$('#sheets').classList.contains('on')) resumeWorkout(); // closed in the middle of a workout: straight back to it
if (!$('#sheets').classList.contains('on')) resumeDescribe(); // or while the AI looked up a new exercise's muscles
greet();
initAndroid();
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') setTimeout(resumeAI, 50); });

// Launch splash: CSS runs the animation; this only lets a tap skip it and removes it afterwards.
export const splash = $('#splash');
if (splash) {
  const done = () => { splash.classList.add('gone'); topBar(); };
  splash.addEventListener('animationend', (e) => { if (e.target === splash) done(); });
  splash.addEventListener('pointerdown', done);
  setTimeout(done, 2700);
}

// The store apps carry their own files, so only the website needs the service worker.
if ('serviceWorker' in navigator && !window.Capacitor && (location.protocol === 'https:' || location.hostname === 'localhost')) {
  const hadController = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.register('/sw.js');
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!hadController) return;
    if (rt.manualUpdate || !$('#sheets').classList.contains('on')) location.reload();
    else { rt.updateReady = true; render(); }
  });
}
