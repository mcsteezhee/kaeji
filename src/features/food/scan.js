// The barcode scanner inside the Search tab: a strip of camera under the search box. The picture is read on the phone (lib/barcode.js)
// and never leaves it; only the barcode's number is looked up (online.js). Something added from its label is kept on the phone.
import { I } from '../../components/icons.js';
import { $, esc, ui } from '../../app/state.js';
import { fullCode, readPicture } from '../../lib/barcode.js';
import { state } from '../../lib/store.js';
import { askBarcode } from './online.js';

const EVERY = 110, GONE = 1500, ZOOM = 1.5, STUCK = 10; // ms between looks; ms out of view before the same barcode counts again; held further away, a packet is sharper; looks at the same picture before it counts as frozen
export const canScan = () => !!navigator.mediaDevices?.getUserMedia;

// ui.scan: { said: what the line at the top says, miss?: { code, why }, off?: why there is no camera }
let video = null, stream = null, timer = 0, last = '', seenAt = 0, before = '', turn = false, same = 0, shown = [], found = () => {};
const canvas = document.createElement('canvas');

// onFood(food, code): a product was found. mine: one of the user's own, added from its label.
export function startScan(onFood) {
  found = onFood; ui.scan = { said: 'Point at a barcode' }; last = before = ''; seenAt = 0;
}
export function stopScan() {
  clearTimeout(timer); stream?.getTracks().forEach((t) => t.stop());
  stream = null; if (video) video.srcObject = null;
  video = null; ui.scan = null;
}

export const scanLine = () => `<div class="lf-q lf-scanning">${I.scan}<span id="scSaid" role="status">${ui.scan.said}</span><button type="button" data-act="scanStop" aria-label="Stop scanning">${I.x}</button></div>
  <div class="sc-cam" id="scCam"><button type="button" class="sc-light" data-act="scanLight" aria-label="Light" aria-pressed="false" hidden>${I.torch}</button></div>`;
export const scanMiss = () => {
  const m = ui.scan?.miss; if (!m) return '';
  return m.why === 'missing' ? `<h3>This one isn’t in kaeji yet</h3><p>Barcode ${esc(m.code)}. Add it once from the label, and your next scan finds it.</p>
      <div class="sc-do"><button type="button" class="dark" data-act="scanAdd">Add from the label</button><button type="button" data-act="scanSearch">Search by name</button></div>`
    : `<h3>Couldn’t look it up</h3><p>Check your internet, then scan it again. Or add it from the label.</p>
      <div class="sc-do"><button type="button" class="dark" data-act="scanAgain">Try again</button><button type="button" data-act="scanAdd">Add from the label</button></div>`;
};

// Puts the camera in the strip that was just drawn, and turns it on the first time.
export async function mountScan() {
  const box = $('#scCam'), scan = ui.scan; if (!box || !scan) return;
  if (!video) {
    video = Object.assign(document.createElement('video'), { muted: true, playsInline: true, autoplay: true });
    video.setAttribute('playsinline', ''); video.setAttribute('aria-hidden', 'true');
    box.prepend(video); // on the page before the camera is connected, or its picture can freeze
    try {
      const got = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1080 } } });
      if (ui.scan !== scan) { got.getTracks().forEach((t) => t.stop()); return; } // closed while it was asked
      stream = got; connect(); look();
    } catch (e) {
      if (ui.scan !== scan) return;
      scan.off = e.name === 'NotAllowedError' ? 'kaeji isn’t allowed to use the camera. You can allow it in your phone’s settings.' : 'The camera didn’t start. Close this and try again.';
    }
  }
  const now = $('#scCam'); if (!now) return;
  if (scan.off) { now.innerHTML = `<p>${scan.off}</p>`; return; }
  if (video.parentElement !== now) { now.prepend(video); if (stream) connect(); } // the sheet was drawn again
  const track = stream?.getVideoTracks()[0]; $('.sc-light').hidden = !track?.getCapabilities?.().torch;
}
function connect() { video.srcObject = null; video.srcObject = stream; video.play().catch(() => {}); same = 0; }
// A camera's picture is never twice exactly the same. When it is for a second, it froze, and is connected again.
function frozen({ data }) {
  let sum = 0; for (let i = 0; i < data.length; i += 388) sum = (sum * 31 + data[i] + data[i + 1]) | 0;
  same = sum === shown[+turn] ? same + 1 : 0; shown[+turn] = sum;
  return same >= STUCK;
}
export async function scanLight(b) {
  const on = b.getAttribute('aria-pressed') !== 'true';
  try { await stream.getVideoTracks()[0].applyConstraints({ advanced: [{ torch: on }] }); b.setAttribute('aria-pressed', on); } catch { b.hidden = true; }
}

// What the strip shows, as a picture. Every other look is turned a quarter, for a barcode that runs up the side of a can.
function picture(box) {
  const vw = video.videoWidth, vh = video.videoHeight; if (!vw || !vh) return null;
  const k = Math.max(box.clientWidth / vw, box.clientHeight / vh) * ZOOM, w = Math.round(box.clientWidth / k), h = Math.round(box.clientHeight / k);
  canvas.width = turn ? h : w; canvas.height = turn ? w : h;
  const c = canvas.getContext('2d', { willReadFrequently: true });
  if (turn) { c.translate(h, 0); c.rotate(Math.PI / 2); }
  c.drawImage(video, (vw - w) / 2, (vh - h) / 2, w, h, 0, 0, w, h);
  return c.getImageData(0, 0, canvas.width, canvas.height);
}
function look() {
  clearTimeout(timer); if (!ui.scan || !stream) return;
  const box = $('#scCam');
  if (!box || ui.sheet !== 'foodList') { stopScan(); return; } // the sheet was closed, or shows something else
  const p = video.readyState >= 2 && picture(box), code = p && readPicture(p), now = Date.now();
  if (p && frozen(p)) connect();
  if (code) {
    if (code === last) seenAt = now;
    else if (code === before) { last = code; seenAt = now; before = ''; gotCode(code); } // read the same twice
    else before = code;
  } else { turn = !turn; if (last && now - seenAt > GONE) last = ''; }
  timer = setTimeout(look, EVERY);
}

async function gotCode(code) {
  const scan = ui.scan, mine = state.scanned?.[fullCode(code)];
  scan.miss = null; drawMiss();
  if (mine) { lit(); say('Scan the next one'); found({ raw: { ...mine, src: 'manual' } }, code); return; }
  say('Looking it up…');
  const food = await askBarcode(fullCode(code));
  if (ui.scan !== scan || last !== code && last) return; // closed, or on to the next one
  say('Scan the next one');
  if (food) { lit(); found({ food }, code); return; }
  scan.miss = { code, why: food === null ? 'missing' : 'offline' };
  drawMiss();
}
export const scanAgain = () => { const { code } = ui.scan.miss; gotCode(code); };
function say(text) { ui.scan.said = text; const e = $('#scSaid'); if (e) e.textContent = text; }
function lit() { const b = $('#scCam'); if (!b) return; b.classList.remove('lit'); void b.offsetWidth; b.classList.add('lit'); }
function drawMiss() {
  const e = $('#scMiss'); if (!e) return;
  e.innerHTML = scanMiss(); $('.sheet.lf').classList.toggle('missed', !!ui.scan.miss);
  if (ui.scan.miss) $('.lf-body').scrollTop = 0;
}
// Out of sight, the camera is off.
document.addEventListener('visibilitychange', () => { if (document.hidden && stream) { stopScan(); $('[data-act="scanStop"]')?.click(); } });
