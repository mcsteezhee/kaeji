// Walks through the main screens in WebKit, the engine Safari and the iOS app use, on an iPhone-sized page.
// Run with `npm run screens` (once before: npx playwright install webkit). The Android and iOS shells are not covered.
import { after, afterEach, before, beforeEach, test as every } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { isDeepStrictEqual } from 'node:util';
import { devices, webkit } from 'playwright';

const PORT = process.env.SCREENS_PORT || 8799, URL_ = `http://localhost:${PORT}/`;
let server, browser, context, page, errors;

// SCREENS_PART=2/4 runs the second of four parts, which GitHub does side by side. Each test goes to the part with the least
// to do so far, going by the seconds in times.json (one that is not in there counts as 2), so every test is in exactly one part.
const [part, parts] = (process.env.SCREENS_PART ?? '1/1').split('/').map(Number);
if (!(Number.isInteger(part) && Number.isInteger(parts) && part >= 1 && part <= parts)) throw new Error(`SCREENS_PART should be like 2/4, not ${process.env.SCREENS_PART}`);
const TIMES = JSON.parse(readFileSync(new URL('times.json', import.meta.url), 'utf8')), busy = Array(parts).fill(0);
const test = (name, ...args) => {
  const to = busy.indexOf(Math.min(...busy)); busy[to] += TIMES[name] ?? 2;
  if (to === part - 1) every(name, ...args);
};

const key = (back = 0) => { const d = new Date(); d.setDate(d.getDate() - back); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
// Made-up data: five weeks of weigh-ins, a tape reading each week and two meals a day.
function demo() {
  const entries = {}, food = {};
  for (let i = 0; i < 35; i++) {
    entries[key(i)] = { w: 78 + i * 0.05, ...(i % 7 === 0 && { neck: 38, waist: 85 + i * 0.05 }) };
    food[key(i)] = [
      { id: `a${i}`, meal: 'breakfast', name: 'Kaya toast with two soft boiled eggs and kopi', g: 200, kcal: 420, p: 15, c: 50, f: 16, src: 'manual' },
      { id: `b${i}`, meal: 'lunch', name: 'Chicken rice', g: 350, kcal: 600, p: 30, c: 75, f: 20, src: 'manual' },
    ];
  }
  return { v: 1, profile: { sex: 'male', height: 175, age: 30, kcalGoal: 2100 }, entries, food, meals: [], foodEdits: {}, ui: {} };
}

// Changes the data under the app, for the next time it opens. The page that is left may not save its own over it: the blob does so at moments of its own.
const put = (change, arg) => page.evaluate(([f, a]) => { const s = JSON.parse(localStorage.getItem('kaeji:v1')); localStorage.setItem('kaeji:v1', JSON.stringify((0, eval)(`(${f})`)(s, a) || s)); Storage.prototype.setItem = () => {}; }, [String(change), arg]);
const stored = () => page.evaluate(() => JSON.parse(localStorage.getItem('kaeji:v1')));
// Home and Trends are at the bottom, Settings is the gear at the top, and Calories opens from its card on Home.
const tab = async (t) => {
  if (t === 'settings') { await page.locator('header').getByRole('button', { name: 'Settings' }).click(); return; }
  await page.locator(`.nav [data-tab="${t === 'food' ? 'home' : t}"]`).click();
  if (t === 'food') await page.getByRole('button', { name: /^Open (Calories|Kilojoules)$/ }).click();
};
// The Log food sheet, from the + button or from a meal's own + on the Food page, on one of its tabs.
const logTab = (t) => page.getByRole('tab', { name: t }).click();
const openLogFood = async (t) => { await page.locator('.nav-fab').click(); await page.locator('[data-pm="foodLog"]').click(); if (t) await logTab(t); };
const tick = async (name, q = name) => { await page.locator('#flQ').fill(q); await page.locator('.lf-tap', { hasText: name }).first().click(); await page.locator('.lf-row.open', { hasText: name }).waitFor(); };
const said = (text) => page.locator('#toast.on', { hasText: text }).waitFor();
const no = (s) => +s.replace(/\D/g, '');
const total = async () => no(await page.locator('#lfTotal').textContent());
const goLog = () => page.locator('#lfGo').click();
const kcalOf = (list) => list.reduce((a, x) => a + x.kcal, 0);
// What sticks out of the Log food sheet, is cut off, or is too low for a thumb.
const misfits = () => page.locator('.sheet.lf').evaluate((s) => [...s.querySelectorAll('button, a, input:not([type="date"]), textarea, .lf-when > *')].filter((e) => {
  const r = e.getBoundingClientRect(); return r.width && (r.left < -14 || r.right > innerWidth + 1 || (e.matches('button, a') && e.scrollWidth > e.clientWidth + 1 && !e.querySelector('.lf-l') && getComputedStyle(e, '::before').content === 'none'));
}).map((e) => e.id || e.className || e.dataset.act).concat(s.scrollWidth > s.clientWidth + 1 ? ['the sheet'] : [], s.querySelector('.lf-foot').getBoundingClientRect().bottom > innerHeight + 1 ? ['the bottom'] : []));
// #app clips whatever sticks out, so the page itself never gets wider: measure the content. Parts that scroll sideways are fine.
const tooWide = () => page.evaluate(() => [...document.querySelectorAll('.view *')].filter((e) => {
  if (e.getBoundingClientRect().right <= innerWidth + 1) return false;
  for (let p = e.parentElement; p && !p.matches('.view'); p = p.parentElement) if (getComputedStyle(p).overflowX !== 'visible') return false;
  return true;
}).map((e) => `${e.tagName} ${e.getAttribute('class') || ''}`).slice(0, 5));
// The opening plays for almost three seconds: a tap skips it, as it does for anyone. Its own tests don't use this.
const skipOpening = async () => { await page.locator('#splash').dispatchEvent('pointerdown'); await page.locator('#splash.gone').waitFor({ state: 'attached' }); };
const reopen = async () => { await page.reload(); await skipOpening(); };
// The blob is switched off in the app. Its tests switch it on for themselves, so the code still works on the day it comes back.
const blobOn = () => page.route('**/features/pet/pet.js', async (r) => {
  const res = await r.fetch(), code = await res.text(), on = code.replace('const BLOB = false;', 'const BLOB = true;');
  assert.notEqual(on, code, 'the switch in pet.js'); await r.fulfill({ response: res, body: on });
});
async function open(data) {
  if (data) await context.addInitScript((s) => { if (!localStorage.getItem('kaeji:v1')) localStorage.setItem('kaeji:v1', s); }, JSON.stringify(data));
  await page.goto(URL_);
  await skipOpening();
}

before(async () => {
  server = spawn(process.execPath, ['scripts/serve.mjs'], { env: { ...process.env, PORT }, stdio: ['ignore', 'pipe', 'inherit'] });
  await new Promise((ok, no) => { server.stdout.once('data', ok); server.once('exit', () => no(new Error(`the preview server did not start on port ${PORT}`))); });
  browser = await webkit.launch();
});
after(async () => { await browser?.close(); server?.kill(); });
beforeEach(async () => {
  context = await browser.newContext({ ...devices['iPhone 13'], serviceWorkers: 'block' });
  context.setDefaultTimeout(8000);
  await context.route('**/rest/v1/rpc/*', (r) => r.abort()); // never the real food database: as if it didn't answer
  page = await context.newPage();
  errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
});
afterEach(async () => { await context.close(); assert.deepEqual(errors, [], 'errors on the page'); });

const pick = (n) => page.getByRole('checkbox', { name: n, exact: true });
const start = () => page.getByRole('button', { name: 'Start', exact: true }).click();
const unit = (row, u) => page.getByRole('group', { name: `${row} in` }).getByRole('button', { name: u });
// Everything on the first page that a thumb can't hit well, or that sticks out.
const obBad = () => page.locator('.ob').evaluate((o) => [...o.querySelectorAll('button, small, b, h1')].filter((e) => { const r = e.getBoundingClientRect(); return r.left < 0 || r.right > innerWidth + 1 || (e.matches('button') && r.height < 44); }).map((e) => e.textContent || e.ariaLabel));

test('a new user picks everything, and the units follow', async () => {
  await open();
  assert.ok(await page.getByRole('button', { name: 'Start', exact: true }).isDisabled(), 'nothing is picked yet');
  assert.equal(await page.locator('.ob-u').count(), 0, 'no units before something is picked');
  await page.getByRole('button', { name: 'Select all' }).click();
  await page.getByText('All picked').waitFor();
  assert.deepEqual(await page.locator('.ob-u [aria-pressed="true"]').allTextContents(), ['kg', 'cm', 'kcal', 'kg']);
  await unit('Weight', 'pounds').click();
  assert.deepEqual(await page.locator('.ob-u [aria-pressed="true"]').allTextContents(), ['lb', 'in', 'kcal', 'lb'], 'the tape and the gym follow the weight');
  await unit('Training', 'kilograms').click(); await unit('Body fat', 'centimetres').click(); await unit('Calories', 'kilojoules').click();
  assert.deepEqual(await page.locator('.ob-u [aria-pressed="true"]').allTextContents(), ['lb', 'cm', 'kJ', 'kg']);
  for (const [width, height] of [[390, 844], [320, 568]]) {
    await page.setViewportSize({ width, height });
    assert.deepEqual(await obBad(), [], `at ${width} wide`);
  }
  const how = await page.locator('[data-ob-how]').elementHandle();
  await page.locator('[data-ob-how]').selectOption('device');
  assert.ok(await how.evaluate((e) => e.isConnected), 'the drop-down stays: a new one with the focus opens its menu again on an iPhone');
  await page.getByText('Body fat by scale or scan').waitFor();
  assert.equal(await page.getByRole('group', { name: 'Body fat in' }).count(), 0, 'a scale has nothing to measure in cm');
  assert.deepEqual(await obBad(), [], 'scale or scan at 320 wide');
  await page.locator('[data-ob-how]').selectOption('full');
  assert.deepEqual(await page.locator('.ob-u [aria-pressed="true"]').allTextContents(), ['lb', 'cm', 'kJ', 'kg'], 'cm is back in its place');
  await start(); await page.locator('.nav').waitFor();
  const { profile: p } = await stored();
  assert.deepEqual([p.trackMode, p.units, p.lenUnit, p.gymUnit, p.energyUnit, p.picks.length], ['full', 'imperial', 'cm', 'kg', 'kJ', 4]);
  for (const t of ['Log your first weigh-in', 'Set up your first routine', 'Kilojoules']) await page.getByRole('heading', { name: t }).waitFor();
  assert.equal(await page.locator('.also').count(), 0);
  assert.deepEqual(await tooWide(), []);
  await reopen(); await page.locator('.nav').waitFor(); // it doesn't ask again
});

test('someone who only trains is not asked to weigh in, and can add the rest later', async () => {
  await open();
  await pick('Training').click(); await page.getByText('1 picked').waitFor();
  await pick('Calories').click(); await pick('Calories').click();
  await start();
  await page.getByRole('heading', { name: 'Set up your first routine' }).waitFor();
  assert.equal(await page.locator('.day, .kcal-today').count(), 0);
  await page.locator('.also').getByRole('button', { name: 'Calories' }).click();
  await page.getByRole('heading', { name: 'Calories', exact: true, level: 1 }).waitFor();
  await turnTo('Today');
  await page.locator('.also').getByRole('button', { name: 'Weight' }).click();
  await page.locator('form[data-form="log"] [name="w"]').fill('70');
  await page.locator('#wsGo').click(); await said('Logged');
  await page.getByText('Weight this week').waitFor();
  assert.deepEqual(await page.locator('.also b').allTextContents(), ['Calories']);
  await page.locator('.first').getByRole('button', { name: 'New routine' }).click(); await page.locator('#trName').waitFor();
  assert.equal((await stored()).routines.length, 1);
});

test('the first weigh-in: tap a day, and sex and height are asked once, with the first body fat', async () => {
  await open();
  await pick('Body fat').click(); await start();
  await page.setViewportSize({ width: 320, height: 568 });
  assert.deepEqual(await tooWide(), []);
  assert.equal(await page.locator('.first .day').count(), 7);
  await page.locator('.first .day.today').click();
  const f = page.locator('form[data-form="log"]');
  await f.locator('[name="w"]').fill('72.4');
  if (await page.locator('.ws-add').isVisible()) await page.locator('.ws-add').click(); // on other days than the measurement day
  assert.equal(await f.locator('[name="neck"]').count(), 0, 'what to measure depends on the sex');
  await f.getByRole('button', { name: 'Female' }).click();
  assert.equal(await f.locator('[name="w"]').inputValue(), '72.4', 'what was typed is still there');
  for (const [k, v] of [['neck', '32'], ['waist', '72'], ['hip', '98']]) { await f.locator(`.ws-row[data-k="${k}"]`).click({ position: { x: 40, y: 20 } }); await f.locator(`[name="${k}"]`).fill(v); }
  await page.getByText('Add your height to see your body fat').waitFor();
  await f.locator('[name="height"]').fill('165');
  await page.locator('.ws-fat mark').waitFor();
  await page.locator('#wsGo').click(); await said('Logged');
  await page.locator('.hero').getByRole('heading', { name: /% body fat$/ }).waitFor();
  const st = await stored();
  assert.deepEqual([st.profile.sex, st.profile.height, st.entries[key()].w, st.entries[key()].height], ['female', 165, 72.4, undefined]);
  await page.locator('.day.today').click();
  await page.getByRole('button', { name: 'Sex: Female. Change' }).waitFor();
  assert.equal(await page.locator('.ws-two').isVisible(), false, 'asked once');
});

test('the sex is kept with Save, can be put right, and is asked again once the only body fat is deleted', async () => {
  await open();
  await pick('Body fat').click(); await start();
  await page.setViewportSize({ width: 320, height: 568 });
  const f = page.locator('form[data-form="log"]'), sex = (n) => f.locator('.ws-two').getByRole('button', { name: n, exact: true });
  const openIt = async () => { await page.locator('.day.today').click(); if (await page.locator('.ws-add').isVisible()) await page.locator('.ws-add').click(); };
  const type = async (k, v) => { await f.locator(`.ws-row[data-k="${k}"]`).click({ position: { x: 40, y: 20 } }); await f.locator(`[name="${k}"]`).fill(v); };
  await openIt();
  assert.deepEqual(await tooWide(), []);
  assert.ok(await sex('Male').evaluate((e) => e.getBoundingClientRect().bottom < document.querySelector('.lf-foot').getBoundingClientRect().top), 'the question is in view');
  await f.getByRole('button', { name: 'How to measure' }).click(); await page.getByRole('heading', { name: 'The US Navy method' }).waitFor();
  await page.locator('.learn').getByRole('button', { name: 'Got it' }).click();
  await sex('Male').click();
  await page.locator('.lf-x').click();
  assert.equal((await stored())?.profile?.sex ?? null, null, 'closing keeps nothing');
  await openIt();
  assert.equal(await sex('Male').getAttribute('aria-pressed'), 'false');
  await sex('Male').click();
  await type('w', '72.4'); await type('neck', '32'); await type('waist', '72');
  await f.locator('[name="height"]').fill('165');
  await sex('Female').click();
  assert.deepEqual(await f.evaluate((e) => ['w', 'neck', 'waist', 'height'].map((k) => e[k].value)), ['72.4', '32', '72', '165'], 'what was typed stays');
  await type('hip', '98'); await page.locator('.ws-fat mark').waitFor();
  await page.locator('#wsGo').click(); await said('Logged');
  assert.deepEqual((({ sex: s, height }) => [s, height])((await stored()).profile), ['female', 165]);
  await page.locator('.day.today').click();
  await f.getByRole('button', { name: 'Sex: Female. Change' }).click();
  assert.equal(await sex('Female').getAttribute('aria-pressed'), 'true');
  page.once('dialog', (d) => d.accept());
  await page.locator('.lf-del').click(); await said('Entry deleted');
  await openIt();
  assert.ok(await sex('Female').isVisible(), 'asked again');
  assert.equal(await sex('Female').getAttribute('aria-pressed'), 'true', 'with the last answer marked');
});

test('the opening screen ends on the whole logo and the name, in the middle of the phone', async () => {
  await page.goto(URL_);
  const r = await page.evaluate(() => { // stopped just before it lifts away
    const el = document.querySelector('#splash'); el.classList.remove('gone');
    for (const a of document.getAnimations()) if (a.effect.target.closest?.('#splash')) { a.pause(); a.currentTime = 1900; }
    const k = el.querySelector('.sp-full').getBoundingClientRect(), i = [...el.querySelectorAll('.sp-word > span')].at(-1).getBoundingClientRect();
    return { left: k.left, right: innerWidth - i.right, wide: k.width, shown: [...el.querySelectorAll('.sp-full, .sp-word > span')].map((e) => +getComputedStyle(e).opacity) };
  });
  assert.ok(r.wide > 40 && r.left > 0 && Math.abs(r.left - r.right) < 14, JSON.stringify(r));
  assert.ok(r.shown.every((o) => o === 1), JSON.stringify(r));
});

test('the opening screen lifts away by itself', async () => {
  await page.goto(URL_);
  assert.ok(await page.locator('#splash:not(.gone)').isVisible(), 'it starts by itself');
  await page.locator('#splash.gone').waitFor({ state: 'attached', timeout: 5000 });
  assert.ok(await page.locator('#splash').isHidden());
});

test('the kg box in the logo is lime, light and dark', async () => {
  await open();
  const box = () => page.locator('.wm .tm').first().evaluate((e) => [getComputedStyle(e).backgroundColor, getComputedStyle(e).color]);
  const lime = ['rgb(188, 255, 0)', 'rgb(17, 17, 17)'];
  assert.deepEqual(await box(), lime);
  await page.evaluate((s) => localStorage.setItem('kaeji:v1', s), JSON.stringify({ v: 1, entries: {}, ui: { theme: 'dark' } })); await reopen(); await page.locator('html[data-theme="dark"] .ob').waitFor();
  assert.deepEqual(await box(), lime);
});

test('Home stays as it was for someone from before the first page had picks', async () => {
  const data = demo(); data.entries = {}; data.food = {}; delete data.profile.kcalGoal;
  await open(data);
  await page.getByRole('heading', { name: 'Log your first weigh-in' }).waitFor();
  await page.locator('.kcal-today').waitFor();
  assert.equal(await page.locator('.also').count(), 0);
  assert.equal(await page.getByText('Set up your first routine').count(), 0);
});

test('every tab opens and fits the screen', async () => {
  await open(demo());
  for (const [t, text] of [['home', 'Weight this week'], ['food', 'Daily goal'], ['trends', 'Measurements'], ['settings', 'Your data']]) {
    await tab(t);
    await page.locator('#app').getByText(text).first().waitFor();
    assert.deepEqual(await tooWide(), [], `${t} is wider than the screen`);
  }
});

test('before the first body-fat reading, the pill at the top asks for it', async () => {
  const data = demo(); Object.values(data.entries).forEach((e) => { delete e.neck; delete e.waist; });
  await open(data);
  const line = page.locator('.hero').getByRole('button', { name: 'See your level' });
  assert.equal(await line.locator('.h-lv .on').count(), 0);
  await line.click(); await page.locator('.sheet').waitFor();
  const as = async (mode) => { await put((s, m) => { s.profile.trackMode = m; }, mode); await open(); };
  await as('device'); await line.waitFor();
  await page.setViewportSize({ width: 320, height: 568 });
  assert.deepEqual(await tooWide(), []);
  await as('weight'); assert.equal(await line.count(), 0);
});

test('protein, carbs and fat each have a colour of their own, not the black of the calories', async () => {
  const data = demo(); Object.assign(data.profile, { pGoal: 120, cGoal: 200, fGoal: 60 });
  await open(data); await tab('food');
  const colours = await page.locator('.mac-bar i').evaluateAll((l) => l.map((e) => getComputedStyle(e).backgroundColor));
  assert.deepEqual(colours, ['rgb(0, 150, 122)', 'rgb(196, 125, 0)', 'rgb(122, 90, 240)']);
});

test('Food opens from its card on Home without a calorie goal too, and Today is one tap away', async () => {
  const data = demo();
  delete data.profile.kcalGoal;
  await open(data);
  await page.locator('.kcal-today').click();
  await page.getByRole('heading', { name: 'Calories', exact: true, level: 1 }).waitFor();
  await page.locator('.set-target').getByText('Set a calorie goal').waitFor();
  assert.equal(await page.locator('#sheets.on').count(), 0);
  assert.equal(await page.locator('.nav-b.on').innerText(), 'Home'); // Food belongs to Home
  await turnTo('Today');
  await page.locator('.view-home').waitFor();
});

// A finger from x0 to x1, at the height of an element or in the middle of the screen. It lets go after ms.
const swipe = async (x0, x1, { on, dy = 0, ms = 0, hold } = {}) => {
  await page.evaluate(async ([a, b, sel, down, wait, keep]) => {
    const r = sel && document.querySelector(sel).getBoundingClientRect(), y = r ? r.top + r.height / 2 : innerHeight / 2, el = document.elementFromPoint(a, y);
    const send = (type, k) => el.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, pointerId: 7, isPrimary: true, pointerType: 'touch', button: type === 'pointermove' ? -1 : 0, clientX: a + (b - a) * k, clientY: y + down * k }));
    send('pointerdown', 0);
    for (let i = 1; i <= 8; i++) { send('pointermove', i / 8); if (wait) await new Promise((ok) => { setTimeout(ok, wait / 8); }); }
    if (!keep) send('pointerup', 1);
  }, [x0, x1, on, dy, ms, hold]);
  if (!hold) await settled();
};
const settled = () => page.waitForFunction(() => !document.querySelector('.pg-on, .pg-next, .bk-under'));
const turnTo = async (name) => { await page.locator('.pgt').getByRole('button', { name, exact: true }).click(); await settled(); };
const openPage = async () => [await page.locator('.pgt [aria-current="page"]').innerText(), await page.locator('.pgs > main').count()];

// The blob keeps its own touches, and it can stand where the finger goes down.
const noBlob = () => ({ ...demo(), ui: { pet: { off: true } } });
test('Today, Calories and Training are a swipe apart, and nothing is past the ends', async () => {
  await open(noBlob());
  const names = await page.locator('.pgt nav button').evaluateAll((l) => l.map((e) => { const r = e.getBoundingClientRect(); return { h: r.height, mid: r.left + r.width / 2 }; }));
  assert.ok(names.every((n) => n.h >= 44), 'big enough for a thumb'); assert.ok(Math.abs(names[1].mid - 195) < 1, 'in the middle');
  for (const [a, b, want] of [[300, 90, 'Calories'], [300, 90, 'Training'], [300, 90, 'Training'], [90, 300, 'Calories'], [90, 300, 'Today'], [90, 300, 'Today']]) { await swipe(a, b); assert.deepEqual(await openPage(), [want, 1]); }
  await swipe(300, 230, { ms: 400 }); assert.deepEqual(await openPage(), ['Today', 1], 'short and slow: it goes back');
  await swipe(300, 220, { dy: 200 }); assert.deepEqual(await openPage(), ['Today', 1], 'up and down is scrolling');
  await swipe(8, 300); await swipe(385, 90); assert.deepEqual(await openPage(), ['Today', 1], 'the edges are Safari’s');
  await turnTo('Training'); await page.locator('.tr-p-home').waitFor(); await turnTo('Today'); assert.deepEqual(await openPage(), ['Today', 1]);
});

test('the black block under the names shrinks away on the way to Food, and is whole again when the swipe is taken back', async () => {
  await open(noBlob());
  const tall = () => page.locator('.band').evaluate((e) => e.offsetHeight), h = await tall();
  await swipe(300, 100, { hold: true });
  const mid = await tall(); assert.ok(mid < h - 30 && mid > 20, `${mid} of ${h}`); assert.equal(await page.locator('.pgs > main').count(), 2);
  await page.evaluate(() => document.dispatchEvent(new PointerEvent('pointercancel', { pointerId: 7, isPrimary: true })));
  await settled(); assert.equal(await tall(), h); assert.equal(await page.locator('.hero').count(), 1);
  await swipe(300, 90); assert.equal(await tall(), 0); assert.equal(await page.locator('.hero').count(), 0);
});

// Everything Today can have at the top: the data, the number with its label, the pill, how many parts the bar has, the small lines and,
// where screen readers hear something else, the digits.
const gymDays = (...back) => ({ routines: [{ id: 'r1', name: 'Back day', exs: [{ ex: 'lat-pulldown', sets: 3, rest: 90, note: '' }] }], workouts: Object.fromEntries(back.map((b) => [key(b), [{ id: `w${b}`, routine: 'r1', name: 'Back day', secs: 60, note: '', exs: [{ ex: 'lat-pulldown', name: 'Lat pulldown', note: '', sets: [{ w: 60, r: 8 }] }] }]])) });
const only = (picks, more, profile) => { const d = { ...noBlob(), entries: {}, food: {}, ...more }; delete d.profile.kcalGoal; Object.assign(d.profile, { ready: true, picks, trackMode: 'weight' }, profile); return d; };
const noTape = () => { const d = noBlob(); Object.values(d.entries).forEach((e) => { delete e.neck; delete e.waist; }); return d; };
const TOP = [
  ['body fat', () => noBlob(), /^16\.\d % body fat$/, 'Fitness', 2, /this week.*since/],
  ['weight with a goal', () => { const d = noTape(); Object.assign(d.profile, { trackMode: 'weight', goalW: 75 }); return d; }, /^78\.\d kg weekly average$/, /^3\.\d kg to go$/, 2, /vs last week.*since/],
  ['weight', () => { const d = noTape(); d.profile.trackMode = 'weight'; return d; }, /weekly average$/, 'Set a goal', 0, /vs last week/],
  ['no body fat yet', noTape, /weekly average$/, 'See your level', 0, /vs last week/],
  ['food', () => only(['food'], { food: demo().food }, { kcalGoal: 2100 }), /^1,080 kcal left today$/, '35 days', 2, /1,020 eaten.*2,100 goal/],
  ['too much food', () => only(['food'], { food: demo().food }, { kcalGoal: 900 }), /^120 kcal over today$/, '35 days', 1, /1,020 eaten.*900 goal/],
  ['food without a goal', () => only(['food'], { food: demo().food }), /^1,020 kcal eaten today$/, 'Set a goal', 0, /35 days in a row/],
  ['gym', () => only(['gym'], gymDays(0)), /^1 +workout this week$/, 'Back day', 7, /1 set/],
  ['food and gym', () => only(['food', 'gym'], { food: demo().food, ...gymDays(0) }, { kcalGoal: 2100 }), /left today$/, '35 days', 2, /1,020 eaten.*1 workout this week/],
  ['nothing yet', () => only(['food']), /^Day 1$/, 'Add food', 0, /Your numbers show up here/, '0 kcal'],
  ['nothing yet, for weight', () => only(['weight']), /^Day 1$/, 'Add weight', 0, /Your numbers show up here/, '0.0 kg'],
  ['nothing yet, for body fat', () => only(['bf', 'gym']), /^Day 1$/, 'Add weight', 0, /Your numbers show up here/, '0.0 kg'],
  ['nothing yet, for the gym', () => only(['gym']), /^Day 1$/, 'New routine', 0, /Your numbers show up here/, '0'],
  ['the first body fat', () => { const d = noBlob(); d.entries = { [key()]: d.entries[key()] }; return d; }, /^16\.\d % body fat$/, 'Fitness', 2, /^First reading\. Changes show from the next one\.$/],
  ['food without a goal or a streak', () => only(['food', 'gym'], { food: { [key(9)]: demo().food[key(9)] }, ...gymDays(0) }), /^0 kcal eaten today$/, 'Set a goal', 0, /^Set a goal to see what’s left\. ?1 workout this week$/],
  ['food, nothing left', () => only(['food'], { food: demo().food }, { kcalGoal: 1020 }), /^0 kcal left today$/, '35 days', 1, /1,020 eaten.*1,020 goal/],
  ['no workouts this week', () => only(['gym'], gymDays(9)), /^0 +workouts this week$/, 'Back day', 7, /0 sets/],
  ['a workout is running', () => only(['gym'], { ...gymDays(0), live: { id: 'l', home: true, routine: 'r1', name: 'Back day', note: '', exs: [{ ex: 'lat-pulldown', name: 'Lat pulldown', note: '', keep: '', rest: 90, sets: [{ w: null, r: null, done: false }] }], start: Date.now() - 6e4, pausedAt: null, pausedMs: 0, restEnd: null, open: 0, at: null } }), /^1 +workout this week$/, null, 7, /1 set/],
];
// The number at the top as it is drawn, with its unit.
const drawn = (hero) => hero.locator('.h-num').evaluate((e) => [e.querySelector('.h-dg').dataset.n, e.querySelector('small')?.textContent].filter(Boolean).join(' '));
for (const [name, data, num, pill, bars, line, digits] of TOP) test(`the top of Today: ${name}`, async () => {
  await open(data());
  const hero = page.locator('.band .hero'), text = async (l) => (await l.textContent()).trim();
  for (const units of [{}, { units: 'imperial', energyUnit: 'kJ', decimals: 2 }]) {
    if (units.units) { await put((s, u) => { Object.assign(s.profile, u); }, units); await open(); } else {
      assert.match(await text(hero.locator('h2')), num); assert.match(await text(hero.locator('.h-line')), line);
      assert.equal(await drawn(hero), digits ?? (await text(hero.locator('h2'))).replace(',', '').split(/ +/).slice(0, /\d +w/.test(await text(hero.locator('h2'))) ? 1 : 2).join(' '), 'the digits say the same');
      assert.equal(await page.locator('.band').evaluate((e) => Math.round(e.getBoundingClientRect().bottom)), name === 'food without a goal or a streak' ? 152 : bars ? 152 : 136);
      if (pill === null) assert.equal(await hero.locator('.h-pill').count(), 0); else { const p = await text(hero.locator('.h-pill')); if (pill instanceof RegExp) assert.match(p, pill); else assert.equal(p, pill); }
      assert.equal(await hero.locator('.h-bar i').count(), bars);
      assert.equal(await page.locator('.kcal-today').filter({ hasText: 'Eaten today' }).count(), /food/.test(name) ? 1 : 0, 'the meals are there in place of the calories');
    }
    for (const width of [390, 375, 320]) {
      await page.setViewportSize({ width, height: 700 });
      const bad = await hero.evaluate((h) => {
        const r = (e) => e.getBoundingClientRect(), $ = (q) => h.querySelector(q), words = (e) => { const g = document.createRange(); g.selectNodeContents(e); return r(g); };
        const dg = $('.h-dg'), box = r(dg), n = r($('.h-num').lastElementChild), pill = $('.h-pill'), b = pill && r(pill), lab = words($('.h-lab')), lines = [...$('.h-line').children].map(words), in44 = (y) => document.elementFromPoint(b.left + 20, y) === pill;
        return [Math.min(b?.left ?? innerWidth, ...lines.filter((l) => l.top < n.bottom).map((l) => l.left)) - n.right < 8 && 'the number has no room', n.left < box.right && $('.h-num').children.length > 1 && 'the unit is on the digits',
          box.height !== 46 && 'the digits are cut', box.width / dg.viewBox.baseVal.width * 36 < 28 && 'the digits are too small', lab.bottom > r($('.h-two')).bottom + 1 && 'the label is low',
          lines.some((l) => l.left < lab.right + 8 && l.bottom > lab.top + 1) && 'the label is on the lines', b && lines.some((l) => l.top < b.bottom) && 'the lines are on the pill',
          [b, ...lines].some((l) => l && l.right > innerWidth - 17) && 'too wide', b && !(in44(b.top - 7) && in44(b.bottom + 7)) && 'too small for a thumb'].filter(Boolean);
      });
      assert.deepEqual([...bad, ...await tooWide()], [], `${width} wide, ${JSON.stringify(units)}`);
    }
  }
});

test('the level at the top opens the same sheet as before', async () => {
  await open(noBlob());
  await page.locator('.hero').getByRole('button', { name: 'Level: Fitness' }).click();
  await page.locator('.sheet').getByRole('heading', { name: 'Body-fat categories' }).waitFor();
});

test('what shows at the top is chosen in Settings', async () => {
  await open(noBlob()); await tab('settings');
  const pickOf = (n) => page.locator('.tp').getByRole('radio', { name: new RegExp(`^${n}`) });
  assert.ok(await pickOf('Automatic').isChecked()); assert.ok(await pickOf('Workouts').isDisabled(), 'nothing logged');
  await pickOf('Calories left').check(); await said('Saved');
  assert.match(await page.locator('.tp-see h2').textContent(), /left today/);
  assert.equal((await stored()).profile.top, 'food');
  await tab('home'); assert.match(await page.locator('.band h2').textContent(), /left today/);
  await page.getByRole('heading', { name: 'Eaten today' }).waitFor();
  await tab('settings'); await pickOf('Automatic').check(); await tab('home');
  assert.match(await page.locator('.band h2').textContent(), /body fat/);
});

// Everything the number says, one after another, until it stands still. And where its unit was meanwhile, and how high the block.
const watchTop = () => page.evaluate(() => { window.tops = []; window.places = new Set(); let was; const f = () => { const e = document.querySelector('.band .h-dg'), u = e?.nextElementSibling; if (e && e.dataset.n !== was) window.tops.push(was = e.dataset.n); if (e && !document.querySelector('.pg-on')) window.places.add(`${u ? Math.round(u.getBoundingClientRect().left) : ''} ${document.querySelector('.band').offsetHeight}`); requestAnimationFrame(f); }; f(); });
const weigh = async (w, k = 'w') => { await page.locator('.day.today').click(); if (k !== 'w' && await page.locator('.ws-add').isVisible()) await page.locator('.ws-add').click(); await page.locator(`.ws-row[data-k="${k}"]`).click({ position: { x: 40, y: 20 } }); await page.locator(`form[data-form="log"] [name="${k}"]`).fill(w); };
test('the number moves once after logging, and not when the app opens, on another page or with reduced motion', async () => {
  const data = noTape(); data.profile.trackMode = 'weight';
  const count = () => page.evaluate(() => window.tops.length), rest = () => page.waitForTimeout(2300);
  await open(data); await watchTop(); await turnTo('Calories'); await turnTo('Today'); await rest();
  assert.equal(await count(), 1, 'nothing was logged');
  await weigh('77'); await page.locator('#wsGo').click(); await rest();
  const n = await count(); assert.ok(n > 6, `${n} numbers`);
  assert.equal(await drawn(page.locator('.band .hero')), (await page.locator('.band h2').textContent()).split(' ').slice(0, 2).join(' '), 'it ends on the right one');
  assert.equal(await page.evaluate(() => window.places.size), 1, 'nothing jumps');
  await turnTo('Calories'); await turnTo('Today'); await rest(); assert.equal(await count(), n, 'only once');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await weigh('76'); await page.locator('#wsGo').click(); await rest(); assert.ok(await count() <= n + 1);
});

test('a workout switches the digit at the top once, while its day fills in', async () => {
  const data = only(['gym'], gymDays(0)); data.routines[0].exs[0].sets = 1; await open(data); await watchTop();
  await page.locator('.hero').getByRole('button', { name: 'Start Back day' }).click(); const go = page.locator('.th-go');
  await go.click(); await go.click(); await act('trSave').click(); await said('Workout saved'); // done, then finish
  if (!await page.locator('.view-home').count()) await page.locator('.nav [data-tab="home"]').click();
  await page.waitForFunction(() => window.tops.at(-1) === '2'); await page.waitForTimeout(700);
  assert.deepEqual(await page.evaluate(() => window.tops), ['1', '2']); assert.equal(await page.locator('.hero .h-bar [style]').count(), 0, 'the day is full');
  assert.match(await page.locator('.band h2').textContent(), /^2 +workouts this week$/);
});

test('the first body fat takes the top, says so once, and Change goes to the setting', async () => {
  await open(noTape());
  await weigh('38', 'neck'); await page.locator('form[data-form="log"] [name="waist"]').fill('85');
  await page.locator('#wsGo').click(); await said('Body fat now shows at the top');
  assert.match(await page.locator('.band h2').textContent(), /body fat/);
  await page.locator('#toast').getByRole('button', { name: 'Change' }).click();
  await page.locator('.tp').getByRole('radio', { name: 'Automatic' }).waitFor();
  assert.equal((await stored()).ui.topSaid, true);
});

test('the names stay at the top while scrolling, also on the next page', async () => {
  await open(noBlob());
  await page.evaluate(() => window.scrollTo(0, 700));
  const top = (sel) => page.locator(sel).evaluate((e) => Math.round(e.getBoundingClientRect().top));
  assert.equal(await top('.pgt'), 0);
  await swipe(300, 90); assert.deepEqual([await openPage(), await top('.pgt'), await top('.view-food')], [['Calories', 1], 0, 48]);
});

test('only Today is black at the top; Food, Gym and the other pages have their own colour up there', async () => {
  await open(noBlob());
  const look = () => page.evaluate(() => { const row = document.querySelector('.pgt, .top'), c = (e, p) => getComputedStyle(e, p).backgroundColor; return { row: c(row), clock: c(document.body, '::after'), page: c(document.body), stone: getComputedStyle(document.documentElement).getPropertyValue('--stone').trim(), meta: document.querySelector('meta[name="theme-color"]').content, date: getComputedStyle(row.querySelector('.hdate') || row).visibility }; });
  const settle = () => page.waitForFunction(() => !document.getAnimations().some((a) => a.playState === 'running' && a.transitionProperty));
  // The colours fade, and a fade can begin a moment after the page has turned: it looks again until they are right, for two seconds at most.
  const shows = async (pick, want) => {
    let l, end = Date.now() + 2000;
    do { await settle(); l = await look(); if (isDeepStrictEqual(pick(l), want(l))) return; await page.waitForTimeout(50); } while (Date.now() < end);
    assert.deepEqual(pick(l), want(l));
  };
  await shows((l) => [l.row, l.clock, l.meta, l.date], () => ['rgb(17, 17, 17)', 'rgb(17, 17, 17)', '#111111', 'visible']);
  await turnTo('Calories'); await shows((l) => [l.row, l.clock, l.meta, l.date], (l) => [l.page, l.page, '#f0f0f0', 'hidden']);
  await turnTo('Training'); await shows((l) => [l.row, l.clock, l.meta, l.date], (l) => ['rgb(220, 220, 219)', 'rgb(220, 220, 219)', l.stone, 'visible']);
  await tab('trends'); await shows((l) => [l.clock, l.meta], (l) => [l.page, '#f0f0f0']);
  await tab('home'); await swipe(300, 60, { hold: true }); assert.equal(await page.locator('.pgt').getAttribute('data-top'), 'page', 'it changes halfway');
  await page.evaluate(() => document.dispatchEvent(new PointerEvent('pointercancel', { pointerId: 7, isPrimary: true })));
  await settled(); assert.equal(await page.locator('.pgt').getAttribute('data-top'), 'ink');
});

test('the date, the names and the gear fit beside each other on the narrowest phone', async () => {
  await page.setViewportSize({ width: 320, height: 568 }); await open(noBlob());
  const at = await page.evaluate(() => ['.hdate', '.pgt nav', '.pgt .icon-btn'].map((s) => { const r = document.querySelector(s).getBoundingClientRect(); return [r.left, r.right]; }));
  assert.ok(at[0][0] >= 0 && at[0][1] <= at[1][0] && at[1][1] <= at[2][0] && at[2][1] <= 320, JSON.stringify(at));
});

test('on Food, a food and an empty meal keep their own swipe', async () => {
  await open(demo()); await turnTo('Calories');
  await page.locator('.fi').first().scrollIntoViewIfNeeded();
  await swipe(300, 60, { on: '.fi' }); await said('Removed'); assert.deepEqual(await openPage(), ['Calories', 1]);
  assert.equal((await stored()).food[key()].length, 1);
});

test('Sources and credits is at the bottom of Settings, starts with HPB’s notice, and fits the narrowest phone', async () => {
  await open(demo()); await page.setViewportSize({ width: 320, height: 640 }); await tab('settings');
  assert.equal(await page.locator('.view-settings a[href*="hpb.gov.sg"]').count(), 0, 'only in one place'); assert.match(await page.locator('.view-settings > :last-child, .view-settings .src-go').last().textContent(), /Sources and credits.*HPB/);
  await page.getByRole('button', { name: /^Sources and credits/ }).click(); const s = page.getByRole('dialog', { name: 'Sources and credits' }), first = s.locator('.src-i').first();
  assert.match(await first.textContent(), /SG FoodID\) accessed on \d+ \w+ \d{4} from Health Promotion Board.*not endorsed/s); assert.equal(await first.getByRole('link', { name: 'Terms of use' }).getAttribute('target'), '_blank');
  for (const name of ['US Navy formula', 'Body-fat categories', 'Mifflin-St Jeor', 'Exercise list', 'Body figure']) assert.equal(await s.locator('h4', { hasText: name }).count(), 1, name);
  assert.deepEqual(await s.evaluate((e) => [e.scrollWidth > e.clientWidth + 1, [...e.querySelectorAll('.src *')].filter((x) => x.getBoundingClientRect().right > innerWidth).length, [...e.querySelectorAll('.src a')].filter((x) => x.offsetHeight < 44).length]), [false, 0, 0]);
  await s.getByRole('button', { name: 'Close' }).click(); assert.equal(await page.locator('#sheets.on').count(), 0); await page.locator('.view-settings').waitFor();
});
test('the gear opens Settings from every page, and the arrow goes back to Home', async () => {
  await open(demo());
  for (const from of ['home', 'trends', 'food']) {
    await tab(from);
    await tab('settings');
    await page.locator('.view-settings').waitFor();
    assert.equal(await page.locator('.nav-b.on').count(), 0);
    await page.getByRole('button', { name: 'Back to Home' }).click();
    await page.locator('.view-home').waitFor();
  }
});

test('Period is coming soon: tapping it or sliding onto it does nothing', async () => {
  await open(demo());
  const fab = page.locator('.nav-fab'), menu = page.locator('.nav.pm-on'), mid = async (l) => { const b = await l.boundingBox(); return [b.x + b.width / 2, b.y + b.height / 2]; };
  const nothing = async (why) => { assert.equal(await page.locator('#sheets.on').count(), 0, why); assert.equal(await page.locator('.view-home').count(), 1, why); };
  for (const name of ['Period']) {
    const o = page.locator('.pm-o', { hasText: name });
    await fab.click();
    await menu.waitFor();
    assert.match(await o.innerText(), /Coming soon/);
    assert.ok(await o.isDisabled());
    await page.waitForTimeout(300); // the menu has stopped moving
    const at = await mid(o);
    await page.mouse.click(...at);
    await nothing(`tapped ${name}`);
    assert.equal(await menu.count(), 1, 'a tap on it leaves the menu open');
    await page.keyboard.press('Escape');
    assert.equal(await menu.count(), 0);
    await page.mouse.move(...await mid(fab));
    await page.mouse.down();
    await page.mouse.move(...await mid(page.locator('.pm-o', { hasText: 'Weight' })), { steps: 4 });
    assert.equal(await page.locator('.pm-o.hot').count(), 1); // sliding works, on the ones that do
    await page.mouse.move(...at, { steps: 4 });
    assert.equal(await page.locator('.pm-o.hot').count(), 0, `${name} lit up`);
    await page.mouse.up();
    await nothing(`slid onto ${name}`);
    assert.equal(await menu.count(), 0);
  }
});

test('the floating buttons do not overlap, and the open + menu fits the smallest phone', async () => {
  await page.setViewportSize({ width: 320, height: 568 });
  await open(demo());
  const box = (s) => page.locator(s).boundingBox(), group = await box('.nav-g'), fab = await box('.nav-fab');
  assert.ok(group.x >= 0 && group.x + group.width + 8 <= fab.x, 'Home and Trends touch the +');
  assert.ok(fab.x + fab.width <= 320 && fab.y + fab.height <= 568);
  await page.locator('.nav-fab').click();
  await page.waitForTimeout(300);
  const all = await page.locator('.pm-o').evaluateAll((l) => l.map((e) => { const r = e.getBoundingClientRect(); return { name: e.innerText.split('\n')[0], x: r.left, y: r.top, right: r.right, bottom: r.bottom, cut: e.scrollWidth > e.clientWidth }; }));
  assert.deepEqual([...all].sort((a, b) => b.y - a.y).map((o) => o.name), ['Food', 'Weight', 'Training', 'Period']); // from the bottom up
  for (const o of all) assert.ok(o.x >= 0 && o.y >= 0 && o.right <= 320 && o.bottom <= fab.y && !o.cut, `${o.name} does not fit`);
});

test('the fields are big enough that iOS does not zoom in', async () => {
  await open(demo());
  const small = () => page.evaluate(() => [...document.querySelectorAll('input:not([type=checkbox], [type=radio], [type=file]), textarea, select')]
    .filter((e) => e.offsetParent && parseFloat(getComputedStyle(e).fontSize) < 16).map((e) => e.id || e.name || e.className));
  await tab('settings');
  assert.deepEqual(await small(), []);
  await tab('home');
  await page.locator('[data-act="log"]').first().click();
  assert.deepEqual(await small(), []);
});

test('logging a weight', async () => {
  await open(demo());
  await page.locator('[data-act="log"]').first().click();
  await page.locator('.sheet [name="w"]').fill('76.4');
  await page.locator('.sheet form').getByRole('button', { name: 'Save' }).click();
  await page.locator('#sheets:not(.on)').waitFor({ state: 'attached' });
  assert.ok(Object.values((await stored()).entries).some((e) => e.w === 76.4));
});

// The weight sheet: its form, and the tape measurements in it whatever day the tests run on.
const openWeight = async () => { await page.locator('.nav-fab').click(); await page.locator('[data-pm="log"]').click(); return page.locator('form[data-form="log"]'); };
const openTape = async (form) => { const b = form.getByRole('button', { name: 'Add tape measurements' }); if (await b.isVisible()) await b.click(); else await form.locator('.ws-open[data-k="neck"]').click(); };
// Slides the scale by dx px. flick: lets go while still moving.
const slide = async (dx, flick) => {
  const r = await page.locator('.ws-scale').boundingBox(), y = r.y + 50, x = r.x + r.width / 2;
  await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(x + Math.sign(dx) * 4, y);
  for (let i = 1; i <= 8; i++) { await page.mouse.move(x + Math.sign(dx) * 4 + dx * i / 8, y); if (flick) await page.waitForTimeout(8); }
  if (!flick) await page.waitForTimeout(120);
  await page.mouse.up();
};

test('the weight slides 0.1 a line, or 0.01 with two decimals, and stops on a line', async () => {
  for (const [decimals, gap, want] of [[1, 13, '78.3'], [2, 11, '78.03']]) {
    const data = demo(); data.profile.decimals = decimals; data.ui = { pet: { off: true } }; data.entries[key()].w = 78;
    await page.goto(URL_); await put((_, d) => d, data); await open();
    const w = (await openWeight()).locator('[name="w"]');
    await slide(-gap * 3); await page.waitForTimeout(500);
    assert.equal(await w.inputValue(), want);
    await slide(-60, true); await page.waitForTimeout(2200);
    const after = await w.inputValue();
    assert.ok(+after > +want + 60 / gap / 10 ** decimals, `a flick glides on: ${after}`);
    assert.match(after, decimals === 1 ? /^\d+\.\d$/ : /^\d+\.\d\d$/);
    await w.fill('77.94'); // typing isn't tied to the lines
    await page.locator('#wsGo').click(); await page.locator('#sheets:not(.on)').waitFor({ state: 'attached' });
    assert.equal((await stored()).entries[key()].w, 77.94);
  }
});

test('measurement day: one scale for weight, neck and waist, and a grey number counts once it is tapped', async () => {
  const data = demo(); data.ui = { pet: { off: true } }; data.profile.measureFreq = 'daily'; delete data.entries[key()];
  await open(data);
  const form = await openWeight(), val = (n) => form.locator(`[name="${n}"]`).inputValue();
  assert.equal(await page.locator('#wsGo').isDisabled(), true);
  assert.deepEqual([await val('w'), await val('neck')], ['', '']);
  await slide(-13); await page.waitForTimeout(400);
  assert.equal(await page.locator('.ws-scale').count(), 1);
  await form.locator('.ws-open[data-k="neck"]').click();
  await form.locator('[name="neck"]').click(); // last time's number, kept
  assert.equal(await val('neck'), '38.0');
  await form.locator('.ws-open[data-k="waist"]').click();
  await slide(13 * 5); await page.waitForTimeout(400);
  await page.locator('#preview mark').waitFor();
  // a unit is switched: what was slid is converted, not read as inches
  const cm = +await val('waist');
  await form.locator('.ws-row.on .ubtn').click();
  assert.ok(Math.abs(+await val('waist') - cm / 2.54) < 0.06);
  await form.getByPlaceholder('Add a note (optional)').fill('Late dinner');
  await page.locator('#wsGo').click(); await page.locator('#sheets:not(.on)').waitFor({ state: 'attached' });
  const e = (await stored()).entries[key()];
  assert.deepEqual([e.neck, e.waist, e.note], [38, cm, 'Late dinner']); assert.ok(e.w > 77 && e.w < 80);
});

test('the weight sheet fits the smallest phones, in pounds with two decimals', async () => {
  const data = demo(); data.ui = { pet: { off: true } }; data.profile = { ...data.profile, sex: 'female', units: 'imperial', decimals: 2, measureFreq: 'daily' };
  for (const e of Object.values(data.entries)) { e.w = 102.33; if (e.neck) e.hip = 98; }
  await page.setViewportSize({ width: 320, height: 568 }); await open(data);
  const form = await openWeight(); await page.waitForTimeout(400); // it slides in
  for (const k of ['w', 'neck', 'waist', 'hip']) {
    if (k !== 'w') await form.locator(`.ws-open[data-k="${k}"]`).click();
    assert.deepEqual(await misfits(), [], k);
    assert.equal(await form.locator(`[name="${k}"]`).evaluate((e) => e.scrollWidth > e.clientWidth + 1), false, `${k} is cut off`);
  }
  await form.getByRole('button', { name: /^Height/ }).click();
  assert.deepEqual(await misfits(), [], 'height');
});

test('closing How to measure goes back to the weight, with what was typed', async () => {
  const data = demo(); data.ui = { pet: { off: true } }; // its level-up show would cover the sheet
  await open(data);
  await page.locator('.nav-fab').click(); await page.locator('[data-pm="log"]').click();
  const form = page.locator('form[data-form="log"]');
  await form.locator('[name="w"]').fill('77.4');
  await openTape(form);
  await form.locator('[name="neck"]').fill('37.5');
  for (const close of [() => page.locator('.sheet').getByRole('button', { name: 'Close' }).click(), () => page.keyboard.press('Escape'), () => page.getByRole('button', { name: 'Log measurements' }).click()]) {
    await form.getByRole('button', { name: 'How to measure' }).click();
    await page.locator('.sheet').getByText('The cheapest way to estimate body fat').waitFor();
    await close();
    assert.equal(await form.locator('[name="w"]').inputValue(), '77.4');
    assert.equal(await form.locator('[name="neck"]').inputValue(), '37.5');
  }
  await page.locator('.sheet').getByRole('button', { name: 'Close' }).click(); // from the weight itself it closes
  await page.locator('#sheets:not(.on)').waitFor({ state: 'attached' });
});

test('logging food from an AI reply', async () => {
  await open(demo());
  await tab('food');
  await page.locator('[data-act="mealAdd"][data-meal="dinner"]').click();
  await logTab('Your AI');
  await page.getByRole('button', { name: 'I already have a reply' }).click();
  await page.locator('#aiReply').fill('KAEJI {"items":[{"name":"Laksa","g":500,"kcal":590,"p":25,"c":60,"f":28}]}');
  await page.locator('.ai-food', { hasText: 'Laksa' }).getByText('590').waitFor();
  await page.locator('[data-act="draftSave"]').click();
  await said('Dinner was 590. 490 left today.');
  await page.locator('.logged').getByText('Laksa').waitFor();
  assert.equal((await stored()).food[key()].at(-1).kcal, 590);
  // the list doesn't call it AI, as it isn't kaeji's; tapping the food says where the numbers came from
  const from = page.locator('.sheet').getByText('From your AI’s reply');
  assert.doesNotMatch(await page.locator('.logged .fi', { hasText: 'Laksa' }).innerText(), /\bAI\b/);
  await page.locator('.logged .fi', { hasText: 'Laksa' }).click();
  await from.waitFor();
  await page.locator('.sheet').getByRole('button', { name: 'Close' }).click();
  await page.locator('#sheets:not(.on)').waitFor({ state: 'attached' });
  await page.locator('.logged .fi', { hasText: 'Chicken rice' }).click(); // typed in by hand
  await page.locator('.sheet').getByText('Chicken rice').first().waitFor();
  assert.equal(await from.count(), 0);
});

test('the week\'s weights fit five digits on the smallest iPhone, and open their day', async () => {
  const data = demo();
  data.profile.decimals = 2;
  for (let i = 0; i < 35; i++) data.entries[key(i)].w = 100.23 + i * 0.05;
  await page.setViewportSize({ width: 320, height: 568 });
  await open(data);
  assert.deepEqual(await tooWide(), []);
  const over = await page.evaluate(() => [...document.querySelectorAll('.day.has .ds')].filter((e) => {
    const r = document.createRange(); r.selectNodeContents(e);
    return r.getBoundingClientRect().width > e.parentElement.getBoundingClientRect().width - 4; // room between two numbers
  }).map((e) => e.textContent));
  assert.deepEqual(over, []);
  await page.locator('.day.today').click();
  assert.equal(await page.locator('.sheet [name="date"]').inputValue(), key());
});

test('a missed day in the week is a + that fills it in, and the average follows', async () => {
  const data = demo(); data.profile.weekStart = (new Date().getDay() + 1) % 7; // the week ends today, so all seven days can be filled in
  delete data.entries[key(3)]; delete data.entries[key()];
  await open(data);
  const day = (n) => page.locator(`.week .day[data-date="${key(n)}"]`), avg = page.locator('.week .card-h p');
  assert.deepEqual([await day(3).locator('.ds').textContent(), await day(0).locator('.ds').textContent(), await day(1).locator('.ds').textContent()], ['+', '+', '78.05']);
  assert.match(await page.locator('.dl-w .gap').getAttribute('d'), /^M250 [\d.]+L450 [\d.]+$/, 'dashed from the day before to the day after');
  const was = await avg.textContent();
  await day(3).click({ position: { x: 20, y: 90 } }); // on the line, where there is no point
  assert.equal(await page.locator('.sheet [name="date"]').inputValue(), key(3));
  let asked = ''; page.once('dialog', (d) => { asked = d.message(); d.accept(); });
  await page.locator('.sheet [name="w"]').fill('90'); await page.locator('#wsGo').click(); await said('Logged');
  assert.match(asked, /^90\.0 kg on .*, and 78\.\d+ kg on .*\. Is that right\?$/, 'a weight far from the days around it');
  assert.equal(await day(3).locator('.ds').textContent(), '90.0');
  assert.equal(await page.locator('.dl-w .gap').getAttribute('d'), '');
  assert.notEqual(await avg.textContent(), was);
});

// Trends: demo() with eight workouts of six exercises, and two training cycles.
function trendy() {
  const data = demo(), ex = (id, w, r = 5) => ({ ex: id, sets: [{ w, r }, { w, r }] });
  data.workouts = Object.fromEntries(Array.from({ length: 8 }, (_, i) => [key(i * 4), [{ id: `t${i}`, name: 'Day', start: 0, end: 1, unit: 'kg', exs: [ex('ex-0025', 90 - i), ex('ex-0043', 120 - i * 2), ex('ex-0032', 150 - i), ex('ex-0198', 70 - i), ex('ex-0652', 0, 12 - i), { ...ex('ex-0577', 9 - Math.floor(i / 2)), unit: 'none' }] }]]));
  data.trainCycles = [{ id: 'now', name: 'Peaking', start: key(20), end: key(-7) }, { id: 'open', name: 'Base', start: key(34), end: key(21) }];
  return data;
}
const anSwitch = (name) => page.getByRole('switch', { name: `${name} on the chart`, exact: true });
// Opens or closes a list on Trends.
const unfold = (name) => page.locator('.an-fold h2 button', { hasText: name }).click();
test('Trends: switches put lines over each other, the finger reads a day, and a tap picks a line', async () => {
  await open(trendy()); await tab('trends');
  await page.locator('#anHero', { hasText: 'Weight, 7-day average' }).waitFor();
  assert.equal(await page.locator('.an-sw').count(), 0, 'the lists are closed at first'); await unfold('Measurements'); await unfold('Lifts');
  await page.waitForFunction(() => [...document.querySelectorAll('.an-fold .ic')].every((e) => getComputedStyle(e).transform === 'matrix(-1, 0, 0, -1, 0, 0)')); // the arrows point up
  const at = anSwitch('Bench press'); await at.scrollIntoViewIfNeeded(); const y = (await at.boundingBox()).y; await at.click();
  assert.ok(Math.abs((await at.boundingBox()).y - y) < 2, 'the switch stays under the finger'); assert.equal(await at.getAttribute('aria-checked'), 'true');
  for (const n of ['Body fat', 'Machine chest press']) await anSwitch(n).click();
  assert.deepEqual(await page.locator('.an-tb .an-n > b').allTextContents(), ['Weight', 'Body fat', 'Bench press'], 'body and lifts are on one chart');
  assert.deepEqual(await page.locator('.an-lane .an-n > b').allTextContents(), ['Machine chest press'], 'a level has a row of its own');
  assert.equal(await page.getByRole('button', { name: 'In kg' }).count(), 0, 'body fat is no weight'); await page.evaluate(() => scrollTo(0, 0));
  const plot = page.locator('.an-plot'), b = await plot.boundingBox(), when = page.locator('[data-live="when"]'), press = page.locator('.an-tb .an-r', { hasText: 'Bench press' }), high = async () => (await press.boundingBox()).height;
  assert.equal(await when.textContent(), 'Latest'); assert.equal(await press.locator('.an-v').textContent(), '90 kg × 5'); const overall = await press.locator('small').last().locator('b').textContent(), was = await high();
  await page.mouse.move(b.x + 200, b.y + 90); await page.mouse.down(); await page.mouse.move(b.x + 290, b.y + 90, { steps: 4 });
  await page.waitForFunction(() => /^(Mon|Tue|Wed|Thu|Fri|Sat|Sun) \d+ \w+$/.test(document.querySelector('[data-live="when"]').textContent)); const one = await when.textContent();
  assert.match(await press.locator('.an-v').textContent(), /^8\d kg × 5$/, 'what was lifted that day'); assert.match(await press.textContent(), /: [+−]?\d+\.\d% by then/);
  assert.ok((await press.textContent()).includes(`${overall} overall, to today`), 'the whole change stays'); assert.equal(await high(), was, 'nothing moves under the finger');
  await page.mouse.move(b.x + 20, b.y + 90); await page.waitForFunction((d) => document.querySelector('[data-live="when"]').textContent !== d, one);
  await page.mouse.up(); await page.mouse.move(2, 2); await page.locator('.an-cur').waitFor({ state: 'hidden' }); assert.equal(await page.locator('.an-tb .dim').count(), 0, 'reading a day picks nothing');
  const end = await page.locator('.an-e', { hasText: 'pts' }).boundingBox();
  await page.mouse.click(end.x + 5, end.y + 6); await page.locator('.an-tb [aria-pressed="true"]', { hasText: 'Body fat' }).waitFor(); assert.equal(await page.locator('.an-tb .dim').count(), 2);
  await page.locator('.an-tb button', { hasText: 'Body fat' }).click(); assert.equal(await page.locator('.an-tb .dim').count(), 0);
  await page.getByRole('button', { name: 'As rows' }).click(); assert.equal(await page.locator('.an-lane').count(), 4); await page.getByRole('button', { name: 'Overlay' }).click();
  await reopen(); await tab('trends'); assert.deepEqual(await page.locator('.an-fold small').allTextContents(), ['Weight, Body fat', 'Bench press, Machine chest press'], 'closed, a list says what is on');
  await unfold('Measurements'); await unfold('Lifts'); assert.equal(await page.locator('.an-sw[aria-checked="true"]').count(), 4, 'it is remembered');
  for (const s of await page.locator('.an-sw[aria-checked="true"]').evaluateAll((l) => l.map((e) => e.dataset.k))) await page.locator(`.an-sw[data-k="${s}"]`).click();
  await page.locator('#anHero', { hasText: 'Weight' }).waitFor(); // never nothing at all
  assert.deepEqual(await tooWide(), []); assert.deepEqual(errors, []);
});
test('Trends: a line by itself keeps its colour, and only the weight is black', async () => {
  const data = trendy(); data.ui = { ...data.ui, theme: 'light' }; await open(data); await tab('trends');
  const line = () => page.evaluate(() => ['.an-line', '.an-end'].map((q) => getComputedStyle(document.querySelector(`#anCharts ${q}`)).stroke));
  const only = async (name, text) => { await page.getByRole('button', { name: `Show only ${name}`, exact: true }).click(); await page.locator('#anHero', { hasText: text }).waitFor(); return line(); };
  await page.locator('#anHero', { hasText: 'Weight' }).waitFor(); const ink = 'rgb(17, 17, 17)', blue = 'rgb(31, 95, 191)', pink = 'rgb(168, 22, 79)';
  assert.deepEqual(await line(), [ink, ink]); await unfold('Measurements'); await unfold('Lifts');
  assert.deepEqual(await only('Bench press', 'estimated 1-rep max'), [blue, blue], 'as in the logbook');
  assert.deepEqual(await only('Body fat', 'Body fat'), [pink, pink]); assert.deepEqual(await only('Weight', '7-day average'), [ink, ink]); assert.deepEqual(errors, []);
});
test('Trends: many lines stay on one chart, with one line of numbers each, until rows are asked for', async () => {
  const data = trendy(), add = ['ex-0027', 'ex-0031', 'ex-0091', 'ex-0334', 'ex-0585']; for (const [i, [w]] of Object.values(data.workouts).entries()) for (const [n, ex] of add.entries()) w.exs.push({ ex, sets: [{ w: 60 + n * 5 - i, r: 8 }] });
  await open(data); await tab('trends'); await unfold('Measurements'); await anSwitch('Body fat').click(); await unfold('Lifts'); await page.locator('[data-act="anMore"]').click();
  for (const k of ['ex-0025', 'ex-0043', 'ex-0032', 'ex-0198', ...add]) await page.locator(`.an-sw[data-k^="${k}"]`).click();
  const rows = page.locator('.an-tb .an-r'); assert.equal(await rows.count(), 11); assert.equal(await page.locator('.an-lane').count(), 0);
  const look = await rows.evaluateAll((l) => l.map((e) => ({ high: e.offsetHeight, over: e.scrollWidth > e.clientWidth, c: getComputedStyle(e.querySelector('.an-dash')).backgroundColor, m: e.querySelector('.an-m').textContent })));
  assert.ok(look.every((r) => r.high < 45 && !r.over && /^[+−]?\d+\.\d(%| pts)$/.test(r.m)), JSON.stringify(look)); assert.equal(new Set(look.map((r) => r.c)).size, 11, 'no two in the same colour');
  const ends = await page.locator('.an-e').evaluateAll((l) => l.map((e) => parseFloat(e.style.top))); assert.ok(ends.every((y, i) => y >= 0 && (!i || y > ends[i - 1] + 10)), `the numbers at the ends stay apart: ${ends}`);
  await page.getByRole('button', { name: 'As rows' }).click(); assert.equal(await page.locator('.an-lane').count(), 11); await page.getByRole('button', { name: 'Overlay' }).click(); assert.equal(await rows.count(), 11);
  assert.deepEqual(await tooWide(), []); assert.deepEqual(errors, []);
});
test('Trends: weights in kg or lb over each other, and a lift logged in the other unit as it was typed', async () => {
  const data = trendy(); Object.values(data.workouts).forEach(([w], i) => { if (i === 0) Object.assign(w.exs[0], { unit: 'lb', sets: [{ w: 77.1107, r: 6 }] }); });
  await open(data); await tab('trends'); await unfold('Lifts'); await anSwitch('Bench press').click();
  const press = page.locator('.an-tb .an-r', { hasText: 'Bench press' }); assert.match(await press.locator('.an-v').textContent(), /^170 lb × 677\.1 kg$/);
  await page.getByRole('button', { name: 'In kg' }).click(); assert.match(await page.locator('.an-y').last().textContent(), /^\d+ kg$/); assert.equal(await page.locator('.an-zero').count(), 0);
  assert.ok((await page.locator('.an-e').allTextContents()).every((t) => /^\d+\.\d$/.test(t)));
  await put((s) => { s.profile.units = 'imperial'; s.profile.gymUnit = 'kg'; }); await reopen(); await tab('trends'); // body weight in lb, the gym in kg
  const ends = (await page.locator('.an-e').allTextContents()).map(Number); assert.ok(ends.every((v) => v > 150 && v < 260), `both in lb: ${ends}`);
  await page.getByRole('button', { name: 'In %' }).click(); await page.getByRole('button', { name: 'In lb' }).waitFor(); assert.ok((await page.locator('.an-e').allTextContents()).every((t) => t.endsWith('%'))); assert.deepEqual(errors, []);
});
test('Trends: lifts are found by a search and by routine, also with long names', async () => {
  const data = trendy(), long = 'Pull and posterior chain with extra arms (for workout '; for (const [i, id] of ['ex-0027', 'ex-0031', 'ex-0091', 'ex-0334'].entries()) for (const [w] of Object.values(data.workouts)) w.exs.push({ ex: id, sets: [{ w: 20 + i, r: 8 }] });
  const plan = (id, name, exs) => ({ id, name, exs: exs.map((ex) => ({ ex, sets: 3 })) }); data.routines = [plan('b', `${long}B)`, ['ex-0032', 'ex-0025']), plan('a', `${long}A)`, ['ex-0032', 'ex-0198']), plan('p', 'Push', ['ex-0025'])]; data.workouts[key()][0].routine = 'a';
  await open(data); await tab('trends'); await unfold('Lifts'); const names = () => page.locator('.an-lift .an-rn').allTextContents(), tabs = page.locator('.an-tabs button');
  assert.deepEqual(await tabs.allTextContents(), ['All', 'Pull and… (for workout B)', 'Pull and… (for workout A)', 'Push', 'Other'], 'in the order of the Routines list'); assert.equal((await names()).length, 8);
  await page.getByRole('button', { name: 'Show all 10 lifts' }).click(); assert.equal((await names()).length, 10);
  await tabs.nth(1).click(); assert.deepEqual((await names()).sort(), ['Bench press', 'Deadlift']); await page.getByText(`${long}B)`, { exact: true }).waitFor();
  await anSwitch('Deadlift').click(); await tabs.nth(2).click(); assert.equal((await names())[0], 'Deadlift', 'what is on is at the top');
  await tabs.last().click(); await page.waitForFunction(() => { const r = [...document.querySelectorAll('.an-tabs button')].at(-1).getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth; }); // the picked one slides into sight
  const q = page.locator('#anQ'); await q.click(); await page.keyboard.type('bench pr'); assert.deepEqual(await names(), ['Bench press'], 'a search looks in every routine');
  assert.equal(await page.evaluate(() => document.activeElement.id), 'anQ', 'the keyboard stays up'); assert.equal(await tabs.first().getAttribute('aria-pressed'), 'true');
  await q.fill('<b>zz'); await page.getByText('No lift called “<b>zz” in your workouts.').waitFor(); await q.fill(''); assert.deepEqual(await tooWide(), []); assert.deepEqual(errors, []);
});
test('Trends: a machine in two gyms is two lines, or one', async () => {
  const data = trendy(); data.gyms = [{ id: 'g1', name: 'City gym' }, { id: 'g2', name: 'A gym with a very long name <b' }]; data.machines = []; Object.values(data.workouts).forEach(([w], i) => { w.gym = i % 2 ? 'g1' : 'g2'; });
  await open(data); await tab('trends'); await unfold('Lifts'); const city = 'Lat pulldown, City gym', names = () => page.locator('.an-tb .an-n > b').allTextContents();
  for (const n of [city, 'Lat pulldown, A gym with a very long name <b']) await anSwitch(n).click();
  assert.equal(await page.getByRole('button', { name: 'In kg' }).count(), 0, 'two machines don’t compare'); assert.equal(await page.locator('.an-sep').count(), 0);
  assert.equal(await anSwitch('Bench press').count(), 1, 'a barbell is the same everywhere');
  await page.getByRole('button', { name: `Show only ${city}`, exact: true }).click(); await page.getByRole('heading', { name: 'Lat pulldown', exact: true }).waitFor(); assert.deepEqual((await names()).sort(), ['A gym with a very long name <b', 'City gym']);
  const pick = (t) => page.getByRole('group', { name: 'Separate for each gym' }).getByRole('button', { name: t }); assert.equal(await pick('On').getAttribute('aria-pressed'), 'true'); assert.equal(await page.locator('.an-did').count(), 4);
  await pick('Off').click(); await page.locator('#anHero', { hasText: 'Lat pulldown' }).waitFor(); assert.equal(await anSwitch('Lat pulldown').getAttribute('aria-checked'), 'true'); assert.match(await page.locator('#anHero h3').textContent(), /: 70 kg × 5, (City gym|A gym)/);
  const before = (await stored()).workouts; await reopen(); await tab('trends'); assert.equal(await pick('Off').getAttribute('aria-pressed'), 'true', 'it is remembered'); assert.deepEqual(await tooWide(), []);
  await pick('On').click(); assert.equal((await names()).length, 2); assert.deepEqual((await stored()).workouts, before, 'nothing that was logged changes'); assert.deepEqual(errors, []);
});
test('Trends: the dates are beside the gear, with a start, an end and the training cycles', async () => {
  await open(trendy()); await tab('trends');
  const when = page.locator('.top .an-when'); await when.click(); const sheet = page.getByRole('dialog', { name: 'Dates' });
  const set = (k, d) => page.locator(`#anI-${k}`).evaluate((e, v) => { e.value = v; e.dispatchEvent(new Event('change', { bubbles: true })); }, d);
  await page.locator('#anI-from').evaluate((e) => { e.dataset.same = '1'; }); await set('from', key(13));
  assert.equal(await page.locator('#anLen').textContent(), '2 weeks'); assert.equal(await page.locator('#anI-from[data-same]').count(), 1, 'the wheel on an iPhone stays open');
  await set('to', key(20)); assert.equal(await page.locator('#anLen').textContent(), '1 week'); // an end before the start takes the start along
  await sheet.getByRole('button', { name: /Base/ }).click(); assert.equal(await sheet.getByRole('button', { name: /Base/ }).getAttribute('aria-pressed'), 'true');
  await page.getByRole('button', { name: 'Done' }).click(); assert.match(await when.textContent(), /^Base/); await page.locator('.an-x', { hasText: 'Week 1' }).waitFor();
  await page.locator('.an-chips button', { hasText: '1M' }).click(); await page.locator('.an-chips button', { hasText: 'Cycle' }).click();
  assert.match(await when.textContent(), /^PeakingWeek 3 of 4$/); assert.deepEqual(errors, []);
});
test('Trends: the first weigh-in, and someone who never weighs in', async () => {
  const data = trendy(), first = { ...demo(), entries: { [key()]: { w: 74.5 } }, food: {} };
  await open(first); await tab('trends'); await page.locator('.an-note', { hasText: 'Your first weigh-in' }).waitFor(); assert.equal(await page.getByText('Training cycles').count(), 0);
  await put((s, w) => { s.entries = {}; s.workouts = w; }, data.workouts); await reopen(); await tab('trends');
  await page.locator('#anHero', { hasText: 'estimated 1-rep max' }).waitFor(); assert.equal(await page.getByRole('heading', { name: 'Measurements' }).count(), 0);
  await put((s) => { s.workouts = {}; }); await reopen(); await tab('trends'); await page.getByText('Nothing to show yet').waitFor(); assert.deepEqual(errors, []);
});

test('a goal weight starts on the day it is set, and moving it on the way keeps the start', async () => {
  const data = noTape(); data.profile.trackMode = 'weight'; // from about 79.6 down to about 78
  await open(data);
  const pill = page.locator('.hero .h-pill'), filled = page.locator('.hero .h-bar .on');
  const set = async (kg) => { await pill.click(); await page.locator('.sheet [name="g"]').fill(kg); await page.getByRole('button', { name: 'Save goal' }).click(); await said('Goal saved'); };
  await set('79');
  assert.match(await pill.textContent(), /^(0\.\d|1\.0) kg to go$/, 'not reached by what was lost before');
  assert.equal(await filled.count(), 0, 'an empty bar');
  const { goalWFrom: from } = (await stored()).profile;
  assert.ok(from > 77.9 && from < 78.3, `from now: ${from}`);
  assert.match(await page.locator('.mv [data-act="goalW"]').textContent(), /^Goal: 79 kg0% of the way$/);
  await set('80');
  assert.equal((await stored()).profile.goalWFrom, from, 'moved further');
  await set('75');
  assert.equal(await filled.count(), 0, 'the other direction starts again');
  await pill.click(); await page.getByRole('button', { name: 'Remove goal' }).click(); await said('Goal removed');
  assert.equal((await stored()).profile.goalWFrom, null);
  await tab('settings'); await page.locator('[data-set="goalW"]').fill('79'); await page.locator('[data-set="goalW"]').blur(); await said('Saved');
  assert.equal((await stored()).profile.goalWFrom, from, 'from Settings too');
});

// What's moving: four months of everything. Bench press began later than the rest.
function moving(more = {}, profile = {}) {
  const data = { ...noBlob(), entries: {}, food: {}, workouts: {} }, ex = (id, w) => ({ ex: id, sets: [{ w, r: 5 }] });
  for (let i = 0; i < 120; i++) { data.entries[key(i)] = { w: 76 + i * 0.05, ...(i % 7 === 3 && { neck: 38, waist: 82 + i * 0.05 }) }; data.food[key(i)] = [{ id: `m${i}`, meal: 'lunch', name: 'Fish soup', g: 300, kcal: 500, p: i ? 100 : 20, c: 40, f: 10 }]; }
  for (let i = 0; i < 30; i++) data.workouts[key(i * 4)] = [{ id: `w${i}`, routine: null, name: 'Day', secs: 60, unit: 'kg', exs: [ex('ex-0043', 120 - i), ...(i < 12 ? [ex('ex-0025', 90 - i)] : []), ex('ex-0032', 150), ex('ex-0198', 60), ex('ex-0652', 0)].filter((e) => e.sets[0].w || i < 3) }];
  Object.assign(data.profile, { goalBF: 14 }, profile); return Object.assign(data, more);
}
const pins = (...ids) => ({ ui: { ...noBlob().ui, home: { pins: ids } } }), BENCH = 'lift:ex-0025', mvRows = () => page.locator('.mv-r, .mv-s').evaluateAll((l) => l.map((e) => e.querySelector('b').textContent));
const mvPin = (name) => page.locator('#mvList').getByRole('button', { name: new RegExp(`^${name}`) });
const mvDay = async (day) => { await page.locator('#mvDate').fill(day); await page.locator('#mvDate').dispatchEvent('change'); };
test('What’s moving: a goal, a body change and a lift, and a pin, a fold and a date are there after a restart', async () => {
  await open(moving()); const first = await mvRows(); assert.equal(first.length, 3); assert.match(first[0], /^14% body fat around \d+ \w+/); assert.match(first[1], /down [\d.]+ /); assert.match(first[2], /^(Squat|Bench press) up [\d.]+ kg$/);
  const trends = (await stored()).ui.range;
  await act('mvEdit').click(); assert.equal(await page.locator('.mv-top [aria-pressed="true"]').textContent(), '3M');
  const low = await page.locator('.mv-sheet').evaluate((s) => [...s.querySelectorAll('button, .mv-day')].filter((e) => e.getBoundingClientRect().height < 43.9).map((e) => e.textContent)); assert.deepEqual(low, [], 'big enough for a thumb');
  await mvPin('Bench press').click(); assert.equal(await mvPin('Bench press').getAttribute('aria-pressed'), 'true');
  await act('mvFold', '[data-k="lift"]').click(); assert.equal(await mvPin('Bench press').count(), 0);
  const input = await page.locator('#mvDate').elementHandle(); await mvDay(key(40)); assert.ok(await input.evaluate((e) => e.isConnected), 'the calendar would close with a new one');
  const day = await page.locator('#mvDay').textContent(); await page.getByRole('button', { name: 'Done' }).click();
  const check = async () => { assert.match((await mvRows())[0], /^Bench press up/); assert.equal(await page.locator('.mv-h > span').textContent(), `since ${day}`); assert.match(await page.locator('.hero .h-line').textContent(), new RegExp(`since ${day}$`)); };
  await check(); await reopen(); await check();
  await act('mvEdit').click(); assert.equal(await page.locator('.mv-day.on').count(), 1); assert.equal(await act('mvFold', '[data-k="lift"]').getAttribute('aria-expanded'), 'false');
  assert.equal((await stored()).ui.range, trends, 'Trends keeps its dates'); await page.getByRole('button', { name: 'Done' }).click();
  await tab('trends'); await act('anRange', '[data-v="1m"]').click(); await tab('home'); await check();
});
test('What’s moving: a date stays a week away from today, and goes no further than the first entry', async () => {
  await open(moving()); await act('mvEdit').click(); const from = async () => (await stored()).ui.home.from;
  await mvDay(key(0)); assert.equal(await from(), key(7));
  await mvDay(''); assert.equal(await page.locator('#mvDate').inputValue(), key(7), 'cleared: the date stays');
  await mvDay('2001-01-01'); assert.equal(await page.locator('#mvDate').inputValue(), key(119));
  await act('mvRange', '[data-v="1y"]').click(); assert.equal(await page.locator('#mvDate').inputValue(), key(119)); assert.equal(await page.locator('.mv-day.on').count(), 0);
});
test('What’s moving: four are slim, eight are cut to six, and all of it fits the narrowest phone', async () => {
  await page.setViewportSize({ width: 320, height: 568 }); await open(moving(pins('goal:bf', 'body:w', BENCH, 'food:protein', 'gone:x')));
  assert.deepEqual(await mvRows(), ['Goal: 14% fat', 'Weight', 'Bench press', 'Protein']); assert.match(await page.locator('.mv-s').nth(3).textContent(), /100g ?a day$/); assert.match(await page.locator('.mv-s').nth(2).textContent(), /^Bench presssince /);
  assert.deepEqual(await tooWide(), []); await act('mvEdit').click();
  await act('mvAll', '[data-k="body"]').click(); await act('mvAll', '[data-k="lift"]').click(); assert.equal(await act('mvAll', '[data-k="lift"]').textContent(), 'Unpin all'); assert.equal(await act('mvAll', '[data-k="more"]').textContent(), 'Pin all');
  await page.getByRole('button', { name: 'Done' }).click(); assert.equal((await mvRows()).length, 6); const more = act('mvMore'), n = +(await more.textContent()).match(/^Show all (\d+)$/)[1];
  await more.click(); assert.equal((await mvRows()).length, n); assert.deepEqual(await tooWide(), []); await more.click(); assert.equal((await mvRows()).length, 6);
  await act('mvEdit').click(); await act('mvAll', '[data-k="lift"]').click(); assert.ok(!(await stored()).ui.home.pins.some((id) => id.startsWith('lift:'))); assert.ok((await stored()).ui.home.pins.includes('body:w'), 'only that group');
});
test('What’s moving: the goal’s line edits the goal, and what is looked at in Trends is added to Home', async () => {
  await open(moving()); await page.locator('.mv [data-act="goal"]').click(); await page.getByRole('heading', { name: 'Body-fat goal' }).waitFor(); await page.getByRole('button', { name: 'Remove goal' }).click(); await said('Goal removed'); assert.equal((await mvRows()).length, 2);
  await tab('trends'); await act('anHome').click(); await said('Added to Home'); assert.equal(await act('anHome').count(), 0); assert.deepEqual((await stored()).ui.home.pins, ['body:w']);
  await page.locator('#toast button').click(); await act('anHome').waitFor(); assert.deepEqual((await stored()).ui.home.pins, []);
  await unfold('Measurements'); await page.locator('.an-ffmi').waitFor();
});
test('What’s moving isn’t there in the first weeks, and has what someone does log', async () => {
  const few = moving(); for (const k of ['entries', 'food', 'workouts']) few[k] = Object.fromEntries(Object.entries(few[k]).filter(([d]) => d > key(15)));
  await open(few); assert.equal(await page.locator('.mv').count(), 0);
  const as = async (drop) => { await put((_, d) => d, moving(drop)); await reopen(); await page.locator('.nav').waitFor(); return mvRows(); };
  assert.deepEqual(await as({ entries: {}, workouts: {} }), ['Protein: 100 g a day']);
  assert.equal((await as({ entries: {}, food: {} })).length, 1); assert.equal((await as({ workouts: {}, food: {} })).length, 2);
});
test('the week’s title never runs into its average, and its points stay on the line with larger text', async () => {
  await page.setViewportSize({ width: 320, height: 568 }); await open(moving());
  for (let i = 0; i < 3; i++) {
    const [h, p] = await page.locator('.week .card-h').evaluate((e) => ['h2', 'p'].map((q) => { const r = document.createRange(); r.selectNodeContents(e.querySelector(q)); return r.getBoundingClientRect(); }).map((r) => [r.left, r.right]));
    assert.ok(h[1] <= p[0], `${i} weeks back`); await act('stripShift').first().click();
  }
  const top = () => page.locator('.days').evaluate((e) => e.querySelector('.dp').getBoundingClientRect().top - e.getBoundingClientRect().top), was = await top();
  await page.addStyleTag({ content: '.day .dw { font-size: 16px !important; line-height: 20px !important; }' }); assert.equal(await top(), was);
});
test('the calories have protein, carbs and fat under them, unless the food only has calories', async () => {
  const data = demo(); data.profile.pGoal = 150; await open(data); const card = page.locator('.kcal-today');
  assert.deepEqual(await card.locator('.kt-m b').allTextContents(), ['45 of 150 g', '125 g', '36 g']);
  await put((s, d) => { delete s.profile.kcalGoal; delete s.profile.pGoal; s.food[d] = [{ id: 'x', meal: 'lunch', name: 'Soup', kcal: 300 }]; }, key()); await open();
  assert.equal(await card.locator('.kt-m, .kt-bar').count(), 0); assert.match(await card.textContent(), /300kcal eaten\s*$/);
});
test('the US Navy method is there for a scale too, and its button switches to the tape', async () => {
  const data = demo(); data.profile.trackMode = 'device'; await open(data); await page.locator('.ln-card').click(); await page.getByRole('button', { name: 'Measure with a tape instead' }).click(); await said('Body fat from the tape');
  assert.equal((await stored()).profile.trackMode, 'full'); await page.locator('#toast button').click(); assert.equal((await stored()).profile.trackMode, 'device');
  await tab('settings'); await page.locator('[data-act="bfTips"]').click(); await page.getByRole('heading', { name: 'Steady body-fat readings' }).waitFor();
});

test('the weight card goes back to earlier weeks, and forward to this one', async () => {
  await page.setViewportSize({ width: 320, height: 568 });
  await open(demo());
  const title = page.locator('.week h2'), first = page.locator('.day').first(), now = await first.getAttribute('data-date');
  await page.getByRole('button', { name: 'Previous week' }).click();
  assert.equal(await title.textContent(), 'Weight last week');
  assert.equal((new Date(now) - new Date(await first.getAttribute('data-date'))) / 864e5, 7);
  assert.equal(await page.locator('.day.has').count(), 7);
  assert.deepEqual(await tooWide(), []);
  for (let i = 0; i < 9 && await page.getByRole('button', { name: 'Previous week' }).isEnabled(); i++) await page.getByRole('button', { name: 'Previous week' }).click();
  assert.ok(await page.locator('.day.has').count() > 0, 'stops at the first week with an entry');
  while (await page.getByRole('button', { name: 'Next week' }).count()) await page.getByRole('button', { name: 'Next week' }).click();
  assert.equal(await title.textContent(), 'Weight this week');
  await page.locator('.day.today').click(); // today opens it, logged or not
  await page.locator('.sheet [name="w"]').waitFor();
});

test('food can be logged to yesterday from the sheet, and what was typed stays', async () => {
  const data = demo(); data.ui = { ...data.ui, pet: { off: true } }; // its level-up show would cover the sheet
  await open(data);
  await tab('food');
  await openLogFood('Search');
  await page.getByRole('button', { name: 'Enter manually' }).click();
  await page.locator('.sheet [name="name"]').fill('Oats');
  const day = async () => (await page.locator('#logDay').textContent()).split(',')[0];
  assert.equal(await day(), 'Today');
  assert.equal(await page.locator('.log-pick input').getAttribute('max'), key()); // no day to come
  await page.locator('.log-pick input').fill(key(3)); // the calendar
  assert.notEqual(await day(), 'Yesterday');
  await page.locator('.log-pick input').fill(key(1));
  assert.equal(await day(), 'Yesterday');
  assert.equal(await page.locator('.sheet [name="name"]').inputValue(), 'Oats');
  await page.locator('.sheet [name="kcal"]').fill('300');
  await page.locator('.sheet').getByRole('button', { name: /^Add to/ }).click();
  await goLog();
  await said('left yesterday.');
  await page.locator('.logged').getByText('Oats').waitFor(); // from the Food page it stays there, on the same day
  const { food } = await stored();
  assert.equal(food[key(1)].at(-1).name, 'Oats');
  assert.ok(!food[key()].some((x) => x.name === 'Oats'));
});

test('the AI steps fit the narrowest phone, whichever AI is picked', async () => {
  await page.setViewportSize({ width: 320, height: 568 });
  const data = demo();
  data.ui = { ...data.ui, pet: { off: true } }; // its level-up show would cover the sheet
  await open(data);
  await openLogFood('Your AI');
  const ais = page.locator('.sheet .ai-names button');
  await page.locator('[data-act-change="lfMeal"]').selectOption('breakfast'); // the longest meal, on the longest day
  await page.locator('.log-pick input').fill(key(4));
  for (let i = 0; i < await ais.count(); i++) {
    await ais.nth(i).click();
    assert.deepEqual(await misfits(), [], await ais.nth(i).textContent());
    assert.equal(await page.locator('.sheet').getByRole('button', { name: 'Copy', exact: true }).count(), 1); // for a chat they already have
  }
  await page.locator('.log-pick input').fill(key());
  // Copy alone stays in kaeji and waits for the reply
  await ais.first().click();
  await page.locator('[data-act-change="lfMeal"]').selectOption('lunch'); // the meal follows the clock, and snacks "were"
  await page.locator('#aiWeights').fill('eggs');
  await page.evaluate(() => Object.defineProperty(navigator, 'clipboard', { value: { writeText: async (t) => { window.copied = t; } } }));
  await page.locator('.sheet').getByRole('button', { name: 'Copy', exact: true }).click();
  await said('Copied. Paste it into any chat');
  assert.match(await page.evaluate(() => window.copied), /\nLunch today was eggs\n/);
  await page.getByPlaceholder('Paste the reply').waitFor();
});

test('a meal can be copied from another meal or day, and undone', async () => {
  const data = demo();
  data.food[key(1)][0].name = 'Laksa'; data.food[key(1)][0].kcal = 590;
  await page.setViewportSize({ width: 320, height: 568 });
  await open(data);
  await tab('food');
  assert.deepEqual(await tooWide(), []);
  const dinner = async () => (await stored()).food[key()].filter((x) => x.meal === 'dinner').map((x) => x.name);
  const what = page.locator('#copyWhat'), go = page.locator('#copyGo'), row = (name) => page.locator('.whl').getByRole('button', { name, exact: true });
  await page.getByRole('button', { name: 'Copy a meal to dinner' }).click();
  await what.getByText('Chicken rice').waitFor(); // starts on today's lunch
  await row('Dinner').click();
  await what.getByText('the meal you are copying to').waitFor();
  assert.ok(await go.isDisabled());
  await row('Yesterday').click();
  await what.getByText('Nothing logged').waitFor();
  assert.ok(await go.isDisabled());
  await page.locator('.whl[data-key="meal"]').evaluate((w) => { w.scrollTop = 0; }); // turned by hand, to breakfast
  await what.getByText('Laksa').waitFor();
  await go.click();
  assert.deepEqual(await dinner(), ['Laksa']);
  await page.locator('#toast').getByRole('button', { name: 'Undo' }).click();
  assert.deepEqual(await dinner(), []);
  assert.equal((await stored()).food[key()].length, 2);
});

test('extra burn adds to the bonus, not the daily goal, and can be edited, moved and undone', async () => {
  await page.setViewportSize({ width: 320, height: 568 });
  await open(demo());
  await tab('food');
  const num = async (sel) => +(await page.locator(sel).first().textContent()).replace(/[^\d]/g, '') * ((await page.locator('.wk-bonus.over').count()) && sel.startsWith('.wk') ? -1 : 1);
  const before = await num('.wk-bonus b'), left = await page.locator('.ring').first().textContent();
  const add = page.locator('.wk-burn');
  assert.equal(await add.innerText(), 'Extra burn');
  assert.equal(await page.locator('.logged').getByText('Extra burn').count(), 0); // only once there is some
  assert.equal(await page.locator('.wk-split').count(), 0);
  await add.click();
  await page.getByRole('button', { name: 'Add to bonus' }).click();
  await page.locator('#toast').getByText('Enter the calories').waitFor(); // empty
  await page.getByRole('button', { name: 'More', exact: true }).click();
  assert.equal(await page.locator('.sheet [name="kcal"]').inputValue(), '50');
  await page.locator('.sheet [name="kcal"]').click(); // picks the 50, so typing replaces it
  await page.keyboard.type('320');
  assert.equal(await page.locator('.sheet [name="kcal"]').inputValue(), '320');
  assert.equal(await page.locator('.sheet [name="kcal"]').evaluate((el) => getComputedStyle(el).fontSize), '46px');
  await page.getByRole('button', { name: 'Less', exact: true }).click(); // to the next 50
  await page.locator('.sheet [name="note"]').fill('Long run');
  await page.getByRole('button', { name: 'Add to bonus' }).click();
  await page.locator('.logged').getByText('Long run').waitFor();
  assert.equal(await num('.wk-bonus b'), before + 300);
  assert.equal(await page.locator('.ring').first().textContent(), left);
  await page.locator('.wk-bonus summary').click();
  await page.getByText('burned 300 kcal extra').waitFor();
  await page.getByText('on top of your usual week, like a long run').waitFor(); // the ? says what extra burn is
  assert.equal(await add.innerText(), 'Extra burn');
  const [q, eb] = await Promise.all(['.wk-q', '.wk-burn span'].map((x) => page.locator(x).boundingBox()));
  assert.ok(q.x + q.width < eb.x, 'the ? and Extra burn overlap');
  const parts = (await page.locator('.wk-split span').allTextContents()).map((t) => +t.replace('−', '-').replace(/[^\d-]/g, ''));
  assert.equal(parts[1], 300);
  assert.equal(parts[0] + parts[1], await num('.wk-bonus b')); // food and burn add up to the bonus
  assert.deepEqual(await tooWide(), []);
  await page.locator('.logged').getByText('Long run').click();
  await page.locator('.sheet [name="kcal"]').fill('450');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  assert.equal(await num('.wk-bonus b'), before + 450);
  await page.locator('.logged').getByText('Long run').click();
  await page.locator('.sheet').getByRole('button', { name: 'Delete' }).click();
  assert.equal(await num('.wk-bonus b'), before);
  assert.equal(await add.innerText(), 'Extra burn');
  await page.locator('#toast').getByRole('button', { name: 'Undo' }).click();
  assert.equal(await num('.wk-bonus b'), before + 450);
  await add.click(); // another day, from the same sheet
  await page.locator('.sheet [name="kcal"]').fill('100');
  await page.locator('.log-day').getByRole('button', { name: 'Previous day' }).click();
  assert.equal(await page.locator('.sheet [name="kcal"]').inputValue(), '100');
  await page.getByRole('button', { name: 'Add to bonus' }).click();
  assert.equal((await stored()).burn[key(1)][0].kcal, 100);
});

test('the blob is switched off: not on Home, not after logging, and no switch in Settings', async () => {
  await open(demo());
  await page.waitForTimeout(1500); assert.equal(await page.locator('#pet').count(), 0, 'it would be there after a second');
  await openLogFood('Search'); await tick('Banana'); await goLog(); await page.locator('#toast.on').waitFor(); assert.ok((await stored()).food[key()].some((x) => x.name === 'Banana'));
  await page.waitForTimeout(1500); assert.equal(await page.locator('#pet, [class^="pet-"], .pb').count(), 0, 'no cheering either');
  await tab('settings'); await page.locator('[data-act="theme"]').first().waitFor();
  assert.equal(await page.locator('.pet-set, [data-act="pet"]').count(), 0);
});

test('the blob is only on Home', async () => {
  await blobOn();
  await open(demo());
  await page.locator('#pet').waitFor({ state: 'attached' });
  await tab('settings');
  assert.equal(await page.locator('#pet').count(), 0);
  for (const t of ['food', 'trends']) { await tab(t); await page.waitForTimeout(1200); assert.equal(await page.locator('#pet').count(), 0, t); }
  await tab('home');
  await page.locator('#pet').waitFor({ state: 'attached' });
  await openTraining(); assert.equal(await page.locator('#pet, .tr .pb').count(), 0);
});

test('searching the food list', async () => {
  await open(demo());
  await tab('food');
  await page.locator('[data-act="mealAdd"]').first().click();
  await logTab('Search');
  assert.equal(await page.locator('#flQ:focus').count(), 0); // the keyboard waits for a tap
  await page.locator('#flQ').fill('laksa');
  await page.locator('#flRes').getByText('Laksa', { exact: true }).first().waitFor();
});

test('the food database adds matches, and only gets the words typed', async () => {
  const sent = [];
  const extra = { id: 'usda-123', name: 'Laksa crisps', serving: '1 packet', g: 60, u: null, kcal: 310, p: 4, c: 36, f: 17 };
  await context.route('**/rest/v1/rpc/search_foods', (r) => { sent.push(r.request().postDataJSON()); return r.fulfill({ json: [extra] }); });
  await open(demo()); await openLogFood('Search');
  await page.locator('#flQ').fill('laksa');
  const row = page.locator('#flRes .lf-row', { hasText: 'Laksa crisps' });
  await row.waitFor();
  assert.doesNotMatch(await page.locator('#flRes .lf-row').first().textContent(), /crisps/); // the phone's own come first
  assert.match(await row.textContent(), /US/); // says where it is from
  assert.deepEqual(sent, [{ q: 'laksa', max_rows: 100 }]);
  await row.locator('.lf-tap').click();
  await page.locator('.lf-row.open', { hasText: 'Laksa crisps' }).waitFor();
  assert.equal(await page.locator('#flKcal').inputValue(), '310');
});

test('packaged products are below the basic foods, and first when their brand is typed', async () => {
  const sent = [], pack = { id: 'off-7613035833', name: 'Weetabix Original', brand: 'Weetabix', serving: '1 serving', g: 37.5, u: null, kcal: 136, p: 4.5, c: 26, f: 0.8 };
  await context.route('**/rest/v1/rpc/search_products', (r) => { sent.push(r.request().postDataJSON()); return r.fulfill({ json: [pack] }); });
  await open(demo()); await openLogFood('Search');
  await page.locator('#flQ').fill('weetabix');
  await page.locator('#flRes .lf-row', { hasText: 'Weetabix Original' }).waitFor(); // also when the basic foods don't answer
  assert.equal(await page.locator('#flRes a').count(), 0, 'the credit is in Settings only');
  const near = await page.evaluate(async () => (await import('/src/lib/foods.js')).countryOf(Intl.DateTimeFormat().resolvedOptions().timeZone, (await import('/src/data/zones.js')).ZONES));
  assert.deepEqual(sent, [{ q: 'weetabix', max_rows: 20, ...(near && { near }) }], 'the words and the country, nothing else');
  await page.locator('#flRes .lf-tap', { hasText: 'Weetabix Original' }).click();
  await page.locator('.lf-row.open', { hasText: 'Weetabix Original' }).waitFor();
  assert.equal(await page.locator('#flKcal').inputValue(), '136');
});

test('slow packaged products never hold up the basic foods, and are added when they come', async () => {
  const food = (id, name, more) => ({ id, name, serving: '1 cup', g: 100, u: null, kcal: 100, p: 1, c: 1, f: 1, ...more });
  let answer; const held = new Promise((r) => { answer = r; });
  await context.route('**/rest/v1/rpc/search_foods', (r) => r.fulfill({ json: [food('usda-1', 'Quorbel soup')] }));
  await context.route('**/rest/v1/rpc/search_products', async (r) => { await held; await r.fulfill({ json: [food('off-1', 'Acme Quorbel chips', { brand: 'Acme' })] }); });
  await open(demo()); await openLogFood('Search');
  await page.locator('#flQ').fill('quorbel');
  await page.locator('#flRes .lf-row', { hasText: 'Quorbel soup' }).waitFor({ timeout: 3000 });
  assert.equal(await page.locator('#flRes .lf-row', { hasText: 'Acme' }).count(), 0);
  await page.locator('#flRes .lf-tap', { hasText: 'Quorbel soup' }).click(); // ticking meanwhile doesn't call them off
  await page.locator('.lf-row.open', { hasText: 'Quorbel soup' }).waitFor();
  answer();
  await page.locator('#flRes .lf-row', { hasText: 'Acme Quorbel chips' }).waitFor({ timeout: 3000 });
  assert.equal(await page.locator('#flRes .lf-row').first().innerText().then((t) => t.includes('Quorbel soup')), true);
});

// A camera that shows a barcode, drawn on a canvas (window.showCode), as there is none in the test.
const fakeCamera = () => context.addInitScript(() => {
  const L = ['0001101', '0011001', '0010011', '0111101', '0100011', '0110001', '0101111', '0111011', '0110111', '0001011'], R = L.map((s) => s.replace(/./g, (c) => 1 - c)), G = R.map((s) => [...s].reverse().join(''));
  const FIRST = ['LLLLLL', 'LLGLGG', 'LLGGLG', 'LLGGGL', 'LGLLGG', 'LGGLLG', 'LGGGLL', 'LGLGLG', 'LGLGGL', 'LGGLGL'];
  const c = document.createElement('canvas'), g = c.getContext('2d'); c.width = 1080; c.height = 1920; let code = '', n = 0;
  window.showCode = (x) => { code = x; };
  setInterval(() => {
    g.fillStyle = `rgb(20 ${100 + (n++ % 2)} 60)`; g.fillRect(0, 0, 1080, 1920); if (!code) return;
    g.fillStyle = '#fff'; g.fillRect(330, 880, 420, 160); g.fillStyle = '#111';
    [...`101${[...code.slice(1, 7)].map((d, i) => (FIRST[code[0]][i] === 'L' ? L : G)[d]).join('')}01010${[...code.slice(7)].map((d) => R[d]).join('')}101`].forEach((b, i) => { if (b === '1') g.fillRect(397.5 + i * 3, 895, 3, 130); });
  }, 40);
  Object.defineProperty(navigator, 'mediaDevices', { configurable: true, value: { getUserMedia: async () => { window.cam = c.captureStream(25); return window.cam; } } });
});

test('the barcode scanner: a packet is ticked, and one that isn\'t known is kept from its label', async () => {
  const sent = [], milo = { id: 'off-9556001330994', name: 'Nestlé Milo Iced Energy', brand: null, serving: '1 serving', g: 250, u: 'ml', kcal: 140, p: 3.8, c: 22.5, f: 3.8 };
  await fakeCamera();
  await context.route('**/rest/v1/rpc/find_barcode', (r) => { const b = r.request().postDataJSON(); sent.push(b); return r.fulfill({ json: b.code === '9556001330994' ? [milo] : [] }); });
  await open(demo()); await openLogFood('Search');
  await page.locator('#flQ').fill('ri'); assert.equal(await page.locator('.lf-scan').isVisible(), false); // the cross is there instead
  await page.locator('[data-act="lfClear"]').click();
  await page.locator('.lf-scan').click();
  await page.locator('#scSaid', { hasText: 'Point at a barcode' }).waitFor();
  await page.evaluate(() => window.showCode('9556001330994'));
  await page.locator('.lf-row.open', { hasText: 'Milo Iced Energy' }).waitFor();
  const clear = async (sel) => assert.ok(await page.evaluate((x) => document.querySelector(x).getBoundingClientRect().top >= document.querySelector('.lf-find').getBoundingClientRect().bottom - 1, sel), `${sel} is behind the camera`);
  await clear('.lf-row.open');
  assert.equal(await page.locator('#flKcal').inputValue(), '140'); assert.match(await page.locator('.lf-g').innerText(), /ml/);
  assert.deepEqual(sent, [{ code: '9556001330994' }], 'the number, nothing else');
  if (process.env.SCAN_SHOTS) await page.screenshot({ path: `${process.env.SCAN_SHOTS}/found.png` });
  await page.evaluate(() => window.showCode('8888082168519'));
  await page.locator('#scMiss', { hasText: 'isn’t in kaeji yet' }).waitFor(); await clear('#scMiss h3');
  if (process.env.SCAN_SHOTS) await page.screenshot({ path: `${process.env.SCAN_SHOTS}/missing.png` });
  await page.locator('[data-act="scanAdd"]').click();
  await page.locator('#writeIn [name="name"]').fill('Corner shop bun'); await page.locator('#writeIn [name="kcal"]').fill('210');
  await page.waitForFunction(() => window.cam.getTracks()[0].readyState === 'ended'); // the camera is off
  await page.locator('.lf-go').click();
  await page.locator('#flRes', { hasText: 'Corner shop bun' }).waitFor();
  assert.equal((await stored()).scanned['8888082168519'].kcal, 210);
  await page.locator('#flRes .lf-off').first().click(); await page.locator('.lf-scan').click();
  await page.locator('.lf-row.open', { hasText: 'Corner shop bun' }).waitFor(); // from the phone this time
  assert.equal(sent.length, 2);
  await page.locator('.lf-x').click();
  await page.waitForFunction(() => window.cam.getTracks()[0].readyState === 'ended');
});

test('the barcode scanner says so when the camera isn\'t allowed, and closes again', async () => {
  await context.addInitScript(() => Object.defineProperty(navigator, 'mediaDevices', { configurable: true, value: { getUserMedia: async () => { throw new DOMException('no', 'NotAllowedError'); } } }));
  await open(demo()); await openLogFood('Search');
  await page.locator('.lf-scan').click();
  await page.locator('#scCam', { hasText: 'isn’t allowed' }).waitFor();
  await page.locator('[data-act="scanStop"]').click();
  await page.locator('#flQ').waitFor();
});

test('kilojoules: goals and food are shown and typed in kJ, and saved in kcal', async () => {
  const data = demo(); data.ui = { ...data.ui, pet: { off: true } }; // its level-up show would cover the sheet
  await open(data);
  await tab('settings');
  await page.locator('[data-act="unit"][data-v="kJ"]').click();
  assert.equal((await stored()).profile.kcalGoal, 2100); // switching changes nothing that was saved
  const goal = page.locator('[data-set="kcalGoal"]');
  assert.equal(await goal.inputValue(), '8786');
  await goal.fill('8700'); await goal.blur();
  assert.equal(await goal.inputValue(), '8700');
  assert.deepEqual(await tooWide(), []);
  await tab('food');
  const [g, eaten, left] = (await page.locator('.budget b').allTextContents()).map((t) => +t.replace(/,/g, ''));
  assert.deepEqual([g, eaten, left], [8700, 4268, 8700 - 4268]);
  assert.deepEqual(await tooWide(), []);
  await page.locator('[data-act="mealAdd"][data-meal="dinner"]').click();
  await logTab('Search');
  assert.match(await page.locator('#lfLeft').textContent(), /^4,432 kJ left$/);
  await page.getByRole('button', { name: 'Enter manually' }).click();
  await page.locator('.sheet [name="name"]').fill('Oats');
  await page.locator('.sheet [name="kcal"]').fill('500');
  await page.locator('.sheet').getByRole('button', { name: 'Add to dinner' }).click();
  assert.equal(await total(), 500);
  await goLog();
  await said('Dinner was 500. 3,932 left today.');
  await page.locator('.logged .fi', { hasText: 'Oats' }).getByText('500', { exact: true }).waitFor();
  assert.equal((await stored()).food[key()].at(-1).kcal, 119.5);
  assert.equal(await page.locator('#app').getByText('kcal').count(), 0);
  await page.locator('#wkChart').getByText('Energy').first().waitFor();
});

test('two foods from Search are logged together, and Undo takes back only those', async () => {
  const data = demo(); data.ui = { pet: { off: true } }; // its level-up show would cover the sheet
  await open(data);
  await openLogFood('Search');
  await page.locator('[data-act-change="lfMeal"]').selectOption('lunch');
  await tick('Laksa');
  assert.equal(await page.locator('#flQ').inputValue(), 'Laksa'); // ticking keeps the search
  const one = await total();
  await tick('Kopi O');
  assert.equal(await page.locator('.lf-row.open').count(), 1);
  // servings, grams and calories follow each other
  await page.locator('[data-act="lfStep"][data-d="1"]').click();
  assert.equal(await page.locator('#flN').inputValue(), '2');
  const grams = no(await page.locator('#flGrams').inputValue()), kcal = no(await page.locator('#flKcal').inputValue());
  assert.equal(await total(), one + kcal);
  await page.locator('#flGrams').fill(String(grams / 2));
  assert.equal(await page.locator('#flN').inputValue(), '1');
  await page.locator('#flKcal').fill(String(kcal));
  assert.equal(await page.locator('#flN').inputValue(), '2');
  const sum = await total();
  assert.equal(await page.locator('#lfLeft').textContent(), sum > 1080 ? `${(sum - 1080).toLocaleString('en')} kcal over` : `${(1080 - sum).toLocaleString('en')} kcal left`);
  // closing and switching tabs keep the ticks
  await page.locator('.sheet').getByRole('button', { name: 'Close' }).click();
  assert.equal((await stored()).food[key()].length, 2);
  await openLogFood('Saved'); await logTab('Search');
  assert.equal(await page.locator('.lf-row.on').count(), 2);
  await page.locator('[data-act-change="lfMeal"]').selectOption('lunch');
  await goLog();
  await said(`Lunch is now ${(600 + sum).toLocaleString('en')}.`);
  await page.locator('.nav [data-tab="home"].on').waitFor(); // started on Home, so it ends there
  const food = (await stored()).food[key()];
  assert.deepEqual(food.slice(2).map((x) => [x.name, x.meal, x.src, !!x.fid]), [['Laksa', 'lunch', 'list', true], ['Kopi O', 'lunch', 'list', true]]);
  assert.match(await page.locator('section', { has: page.getByRole('button', { name: /^Open (Calories|Kilojoules)$/ }) }).last().innerText(), new RegExp(`${Math.abs(2100 - kcalOf(food)).toLocaleString('en')}\\s*kcal ${kcalOf(food) > 2100 ? 'over' : 'left'}`));
  await page.locator('#toast').getByRole('button', { name: 'Undo' }).click();
  assert.deepEqual((await stored()).food[key()].map((x) => x.id), ['a0', 'b0']);
  await openLogFood();
  assert.equal(await page.locator('.lf-row.on').count(), 0);
});

test('ticked foods stay on top while searching for something else', async () => {
  const data = demo(); data.ui = { pet: { off: true } }; // its level-up show would cover the sheet
  await open(data);
  await openLogFood('Search');
  const names = () => page.locator('#flRes .lf-row .lf-l b').allTextContents(), label = page.locator('#lfLab');
  await tick('Laksa'); await tick('Kopi O', 'kopi');
  // the last one ticked first, then only what matches, without the ticked one twice
  assert.deepEqual((await names()).slice(0, 2), ['Kopi O', 'Laksa']);
  assert.ok((await names()).slice(2).every((n) => !['Kopi O', 'Laksa'].includes(n)));
  assert.equal(await label.textContent(), 'Ticked');
  assert.match(await page.locator('.lf-more').textContent(), /^\d+ more match(es)?$/);
  // nothing found: the ticked ones are still there
  await page.locator('#flQ').fill('zzz');
  await page.getByText('Not on the list.').waitFor();
  assert.deepEqual(await names(), ['Kopi O', 'Laksa']);
  // the recent ones are back once the search is cleared
  await page.getByRole('button', { name: 'Clear the search' }).click();
  assert.equal(await page.locator('#flQ').inputValue(), '');
  assert.deepEqual((await names()).slice(0, 2), ['Kopi O', 'Laksa']);
  await page.getByRole('button', { name: 'Take off Laksa' }).click();
  assert.equal((await names())[0], 'Kopi O');
  assert.equal(await page.locator('.lf-row.on').count(), 1);
});

test('tapping an amount selects all of it, so typing replaces it', async () => {
  const data = demo(); data.ui = { pet: { off: true } }; // its level-up show would cover the sheet
  await open(data);
  await openLogFood('Search');
  await tick('Laksa');
  const kcal = no(await page.locator('#flKcal').inputValue());
  for (const id of ['#flKcal', '#flGrams', '#flN']) {
    const box = page.locator(id);
    for (let i = 0; i < 2; i++) { // the second tap is on the box being typed in
      await box.click();
      assert.deepEqual(await box.evaluate((e) => [e.selectionStart, e.selectionEnd === e.value.length && e.value.length > 0]), [0, true], id);
    }
  }
  await page.keyboard.type('1,2');
  assert.equal(await page.locator('#flN').inputValue(), '1,2');
  assert.equal(no(await page.locator('#flKcal').inputValue()), Math.round(kcal * 1.2));
  await page.getByRole('button', { name: 'More' }).click();
  assert.equal(await page.locator('#flN').inputValue(), '2');
});

test('Your AI is one page to write on, and its words get smaller as there are more', async () => {
  const data = demo(); data.ui = { pet: { off: true } }; // its level-up show would cover the sheet
  await open(data);
  await openLogFood('Your AI');
  const words = page.locator('#aiWeights'), size = () => words.evaluate((e) => parseFloat(getComputedStyle(e).fontSize));
  const area = await page.locator('.ai-page').boundingBox();
  await page.mouse.click(area.x + area.width / 2, area.y + area.height - 12); // the blank space at the bottom
  assert.ok(await words.evaluate((e) => e === document.activeElement));
  // the arrows change the day, and the next day waits for tomorrow
  const next = page.getByRole('button', { name: 'Next day' });
  assert.ok(await next.isDisabled());
  await page.getByRole('button', { name: 'Previous day' }).click();
  assert.equal(await page.locator('#logDay').textContent(), 'Yesterday');
  await next.click();
  assert.equal(await page.locator('#logDay').textContent(), 'Today');
  const sizes = [];
  for (const n of [10, 50, 120, 400]) { await words.fill('nasi lemak '.repeat(40).slice(0, n)); sizes.push(await size()); }
  assert.deepEqual(sizes, [35, 28, 22, 18]);
  // the reply is pasted by a tap anywhere on its page
  await page.getByRole('button', { name: 'I already have a reply' }).click();
  await page.evaluate(() => Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { readText: async () => 'no foods in here' } }));
  const page2 = await page.locator('.ai-page').boundingBox();
  await page.mouse.click(page2.x + page2.width / 2, page2.y + page2.height - 20);
  await page.locator('#aiOut .warn').waitFor();
  assert.equal(await page.locator('#aiReply').inputValue(), 'no foods in here');
  await page.getByRole('button', { name: 'Clear', exact: true }).click();
  assert.deepEqual([await page.locator('#aiReply').inputValue(), await page.locator('#aiOut .warn').count()], ['', 0]);
});

test('Home calls its card Calories', async () => {
  await open(demo());
  await page.locator('.kcal-today').getByRole('heading', { name: 'Calories' }).waitFor();
});

test('a food comes off the sheet with its box, or below half a serving', async () => {
  const data = demo(); data.ui = { ...data.ui, pet: { off: true } }; // its level-up show would cover the sheet
  await open(data);
  await openLogFood('Search');
  await tick('Laksa');
  await page.locator('.lf-row.open').waitFor();
  // so does tapping its box, with its amount open or closed. Tapping the name only opens and closes the amount
  const laksa = page.locator('.lf-tap', { hasText: 'Laksa' }).first(), off = page.getByRole('button', { name: 'Take off Laksa' });
  await off.click();
  assert.equal(await page.locator('.lf-row.on').count(), 0);
  assert.equal(await total(), 0);
  await tick('Laksa');
  // the box has a tick at any amount, and a dash without one. A closed row says how many, unless it is one
  const ticked = off.locator('svg'), row = page.locator('.lf-row.on');
  await page.locator('#flN').fill('');
  assert.deepEqual([await ticked.count(), await off.innerText()], [0, '–']);
  await page.locator('#flN').fill('0.75');
  assert.deepEqual([await ticked.count(), await row.locator('.lf-times').count()], [1, 0]);
  await laksa.click();
  assert.deepEqual([await ticked.count(), await row.locator('.lf-times').innerText()], [1, '× 0.75']);
  await laksa.click(); await page.locator('#flN').fill('1'); await laksa.click();
  assert.deepEqual([await ticked.count(), await row.locator('.lf-times').count()], [1, 0]);
  assert.deepEqual([await page.locator('.lf-row.on').count(), await page.locator('.lf-row.open').count()], [1, 0]);
  await off.click();
  assert.equal(await page.locator('.lf-row.on').count(), 0);
  await tick('Laksa');
  // an emptied amount is asked for, from the Saved tab too
  await tick('Kopi O');
  await page.locator('#flN').fill('');
  await logTab('Saved'); await goLog();
  await said('Choose how much');
  await page.getByRole('tab', { name: 'Search', selected: true }).waitFor();
  await page.locator('#flN').fill('1');
  await page.locator('[data-act="lfStep"][data-d="-1"]').click();
  await page.getByRole('button', { name: 'Take it off' }).click();
  await page.locator('.lf-tap', { hasText: 'Laksa' }).click();
  await page.locator('[data-act="lfStep"][data-d="-1"]').click();
  assert.equal(await page.locator('#flN').inputValue(), '0.5');
  await page.getByRole('button', { name: 'Take it off' }).click();
  assert.equal(await page.locator('.lf-row.on').count(), 0);
  assert.equal(await page.locator('#lfGo').isVisible(), false); // the Log button comes with the first tick
});

test('a food that is not on the list is written in and logged, with the blob off too', async () => {
  const data = demo(); data.ui = { pet: { off: true }, foodMode: 'manual' }; // Manually is gone: it opens Search
  await open(data);
  await openLogFood();
  await page.getByRole('tab', { name: 'Search', selected: true }).waitFor();
  assert.equal((await stored()).ui.foodMode, 'list');
  await page.locator('[data-act-change="lfMeal"]').selectOption('snack');
  await page.locator('#flQ').fill('mum’s zzcurry');
  await page.getByRole('button', { name: 'Enter “mum’s zzcurry” manually' }).click();
  assert.equal(await page.locator('.sheet [name="name"]').inputValue(), 'Mum’s zzcurry');
  await page.getByRole('button', { name: 'Add to snacks' }).click();
  await said('Add the calories');
  await page.locator('.sheet [name="kcal"]').fill('320');
  await page.getByRole('button', { name: 'Add to snacks' }).click();
  assert.equal(await total(), 320);
  await goLog();
  await said('Snacks were 320. 760 left today.');
  const last = (await stored()).food[key()].at(-1);
  assert.match(last.t, /^\d\d:\d\d$/); delete last.t; // when it was logged
  assert.deepEqual({ ...last, id: '' }, { id: '', name: 'Mum’s zzcurry', g: null, kcal: 320, p: 0, c: 0, f: 0, meal: 'snack', src: 'manual' });
  assert.equal(await page.locator('#pet').count(), 0);
  await page.locator('#toast').getByRole('button', { name: 'Undo' }).click();
  assert.equal((await stored()).food[key()].length, 2);
});

test('a saved meal and a searched food are logged together', async () => {
  const data = demo(); data.profile.kcalGoal = null; data.ui = { pet: { off: true } }; // its level-up show would cover the sheet
  data.meals = [{ id: 'm1', name: 'Usual', items: [{ name: 'Toast', g: 60, kcal: 200, p: 5, c: 30, f: 6 }, { name: 'Egg', g: 50, kcal: 70, p: 6, c: 0, f: 5 }] }];
  await open(data);
  await openLogFood('Saved');
  await page.locator('[data-act-change="lfMeal"]').selectOption('dinner');
  await page.locator('.lf-tap', { hasText: 'Usual' }).click();
  assert.equal(await total(), 270);
  assert.equal(await page.locator('#lfLeft').textContent(), ''); // no goal
  await logTab('Search');
  await tick('Laksa');
  const sum = await total();
  assert.ok(sum > 270);
  await goLog();
  await said(`Dinner was ${sum.toLocaleString('en')}. ${(1020 + sum).toLocaleString('en')} eaten today.`);
  assert.deepEqual((await stored()).food[key()].slice(2).map((x) => [x.name, x.src]), [['Toast', 'saved'], ['Egg', 'saved'], ['Laksa', 'list']]);
});

const usual = () => [{ id: 'm1', name: 'Usual', items: [{ name: 'Toast', g: 60, kcal: 200, p: 5, c: 30, f: 6 }, { name: 'Kopi O', g: 250, kcal: 48, p: 0.3, c: 11.8, f: 0, fid: 'gone' }, { name: 'Egg', g: 50, kcal: 70, p: 6, c: 0, f: 5 }] }];
const row = (name) => page.locator('.lf-row', { hasText: name }).first();
const names = async () => (await stored()).meals.map((m) => [m.name, ...m.items.map((x) => x.name)]);
const answer = (yes, asked = []) => { page.once('dialog', (d) => { asked.push(d.message()); return yes ? d.accept() : d.dismiss(); }); return asked; };

test('a saved meal is changed on one page: its name, its foods and how much', async () => {
  const data = demo(); data.ui = { pet: { off: true } }; data.meals = usual();
  await open(data);
  await openLogFood('Search'); await page.locator('#flQ').fill('laksa');
  await logTab('Saved');
  const edit = () => page.getByRole('button', { name: 'Edit Usual' }).click();
  // saving without a change keeps every number as it was
  await edit();
  assert.deepEqual(await page.locator('.lf-row.on .lf-l b').allTextContents(), ['Toast', 'Kopi O', 'Egg']);
  await page.getByRole('button', { name: 'Save meal' }).click(); await said('Saved');
  assert.deepEqual((await stored()).meals, usual());
  await edit();
  await page.locator('#svName').fill('Weekday breakfast');
  await row('Egg').locator('.lf-tap').click();
  await page.locator('#flN').fill('2');
  assert.equal(await total(), 388);
  assert.match(await page.locator('#svSum').innerText(), /3 foods\s*Protein 17 g\s*Carbs 42 g\s*Fat 16 g/);
  await page.getByRole('button', { name: 'Take off Kopi O' }).click();
  await tick('Laksa');
  assert.equal(await page.locator('#lfLab').textContent(), 'In this meal');
  await page.getByRole('button', { name: 'Save meal' }).click(); await said('Saved');
  assert.deepEqual(await names(), [['Weekday breakfast', 'Toast', 'Egg', 'Laksa']]);
  const [, egg, laksa] = (await stored()).meals[0].items;
  assert.deepEqual([egg.kcal, egg.g, !!laksa.fid], [140, 100, true]);
  // what was being searched for in Log food is still there, and nothing was ticked in it
  await logTab('Search');
  assert.equal(await page.locator('#flQ').inputValue(), 'laksa');
  assert.equal(await page.locator('.lf-row.on').count(), 0);
});

test('leaving a changed saved meal asks first, and Delete removes it', async () => {
  const data = demo(); data.ui = { pet: { off: true } }; data.meals = usual();
  await open(data);
  await openLogFood('Saved');
  const back = page.getByRole('button', { name: 'Back to Saved' }), edit = () => page.getByRole('button', { name: 'Edit Usual' }).click();
  await edit(); await back.click(); // nothing changed: no question
  await edit();
  for (const name of ['Toast', 'Kopi O', 'Egg']) await page.getByRole('button', { name: `Take off ${name}` }).click();
  assert.equal(await page.locator('#lfGo').isVisible(), false); // an empty meal can't be saved, but it can be deleted
  let asked = answer(false); await page.locator('.lf-x').click();
  assert.deepEqual(asked, ['Leave without saving this meal?']);
  await page.locator('#svName').waitFor();
  answer(true); await back.click();
  await page.locator('.lf-tap', { hasText: 'Usual' }).waitFor();
  assert.deepEqual((await stored()).meals, usual());
  await edit(); asked = answer(true); await page.getByRole('button', { name: 'Delete' }).click();
  await said('Deleted');
  assert.deepEqual(asked, ['Delete “Usual”?']);
  assert.deepEqual((await stored()).meals, []);
});

test('a new saved meal waits when it is closed, takes a food entered manually, and needs a name', async () => {
  const data = demo(); data.ui = { pet: { off: true } };
  await open(data);
  await openLogFood('Saved');
  await page.getByRole('button', { name: 'New saved meal' }).click();
  assert.equal(await page.locator('.lf-foot').isVisible(), false);
  await row('Chicken rice').locator('.lf-tap').click();
  await page.locator('.lf-x').click();
  await openLogFood('Search');
  assert.equal(await page.locator('.lf-row.on').count(), 0); // it isn't ticked for logging
  await logTab('Saved'); await page.getByRole('button', { name: 'New saved meal' }).click();
  await page.locator('.lf-row.on', { hasText: 'Chicken rice' }).waitFor();
  await page.locator('#flQ').fill('mum’s soup');
  await page.locator('[data-act="lfWrite"]').click();
  await page.locator('.sheet [name="kcal"]').fill('90');
  await page.getByRole('button', { name: 'Add to meal' }).click();
  assert.equal(await total(), 690);
  await page.getByRole('button', { name: 'Save meal' }).click(); await said('Give the meal a name');
  await page.locator('#svName:focus').fill('Gym day');
  await page.getByRole('button', { name: 'Save meal' }).click(); await said('Saved');
  assert.deepEqual(await names(), [['Gym day', 'Chicken rice', 'Mum’s soup']]);
});

test('a logged meal is saved from Calories, and a food’s own numbers can be corrected in it', async () => {
  const data = demo(); data.ui = { pet: { off: true } };
  await open(data);
  await tab('food');
  await page.getByRole('button', { name: 'More for lunch' }).click(); await page.getByRole('button', { name: 'Save as meal' }).click();
  assert.equal(await page.locator('#svName').inputValue(), 'Lunch');
  await tick('Laksa');
  await page.getByRole('button', { name: 'Numbers off?' }).click();
  await page.locator('.sheet [name="kcal"]').fill('500');
  await page.locator('.sheet').getByRole('button', { name: 'Save', exact: true }).click();
  await said('Changed for this entry only');
  assert.equal(await total(), 1100);
  await page.getByRole('button', { name: 'Save meal' }).click();
  await said('Find it under Saved');
  assert.deepEqual((await stored()).meals[0].items.map((x) => [x.name, x.kcal]), [['Chicken rice', 600], ['Laksa', 500]]);
  assert.deepEqual((await stored()).foodEdits, {});
});

test('a logged food is changed on the same kind of page', async () => {
  const data = demo(); data.ui = { pet: { off: true } };
  await open(data);
  await tab('food');
  const it = async (n = 1) => (await stored()).food[key()][n];
  const openIt = () => page.locator('.logged .fi', { hasText: 'Chicken rice' }).click();
  await openIt();
  await page.locator('#flN').fill('1.5');
  assert.equal(await total(), 900);
  await page.locator('[data-act-change="lfMeal"]').selectOption('dinner');
  await page.locator('#lfGo').click(); await said('Updated');
  let x = await it(); assert.deepEqual([x.kcal, x.g, x.meal, x.src, x.p], [900, 525, 'dinner', 'manual', 45]);
  await openIt();
  await page.getByRole('button', { name: 'Numbers off?' }).click();
  await page.locator('.sheet [name="name"]').fill('Chicken rice, large');
  await page.locator('.sheet [name="kcal"]').fill('950');
  await page.locator('[data-act-change="lfMeal"]').selectOption('lunch');
  await page.locator('.sheet').getByRole('button', { name: 'Save' }).click(); await said('Updated');
  x = await it(); assert.deepEqual([x.name, x.kcal, x.meal, x.g], ['Chicken rice, large', 950, 'lunch', 525]);
  await openIt(); await page.getByRole('button', { name: 'Delete', exact: true }).click(); await said('Removed Chicken rice, large');
  assert.equal((await stored()).food[key()].length, 1);
  await page.locator('#toast').getByRole('button', { name: 'Undo' }).click();
  assert.equal((await stored()).food[key()].length, 2);
});

test('the saved meal page and its forms fit the narrowest phone', async () => {
  await page.setViewportSize({ width: 320, height: 568 });
  const data = demo(); data.ui = { pet: { off: true } }; data.meals = usual(); data.meals[0].items[0].kcal = 12345;
  await open(data);
  await openLogFood('Saved');
  await page.getByRole('button', { name: 'Edit Usual' }).click();
  await page.locator('#svName').fill('A long name for a very big Sunday lunch!');
  await page.locator('#svName').blur();
  assert.ok(await page.locator('#svSum').evaluate((e) => e.scrollWidth <= e.clientWidth + 1));
  assert.deepEqual(await misfits(), []);
  await tick('Laksa'); assert.deepEqual(await misfits(), []);
  await page.getByRole('button', { name: 'Numbers off?' }).click(); assert.deepEqual(await misfits(), []);
  await page.getByLabel('Remember for next time').click();
  assert.ok(await page.locator('[name="keep"]').isChecked());
  await page.locator('.sheet').getByRole('button', { name: 'Back' }).click();
  await page.locator('[data-act="lfWrite"]').click(); assert.deepEqual(await misfits(), []);
  await page.locator('.lf-x').click(); await page.locator('#flQ').waitFor(); // back to the meal, not out of it
});

test('a new user starts on Search, with a hint', async () => {
  await open({ ...demo(), entries: { [key()]: { w: 78 } }, food: {} });
  await openLogFood();
  await page.getByRole('tab', { name: 'Search', selected: true }).waitFor();
  await page.locator('.sheet').getByText('Type a food or drink.').waitFor();
});

test('the AI’s foods can be fixed, taken off, and added to from Search', async () => {
  const data = demo(); data.ui = { ...data.ui, pet: { off: true } }; // its level-up show would cover the sheet
  await open(data);
  await openLogFood('Your AI');
  await page.locator('[data-act-change="lfMeal"]').selectOption('dinner');
  // Clear is there once something was typed, and can be undone
  const words = page.locator('#aiWeights'), clear = page.getByRole('button', { name: 'Clear what you typed' });
  assert.equal(await clear.isVisible(), false);
  await words.fill('laksa'); await clear.click();
  assert.deepEqual([await words.inputValue(), (await stored()).ui.aiWeights, await clear.isVisible()], ['', '', false]);
  assert.ok(await words.evaluate((e) => e === document.activeElement));
  await page.locator('#toast').getByRole('button', { name: 'Undo' }).click();
  assert.deepEqual([await words.inputValue(), (await stored()).ui.aiWeights], ['laksa', 'laksa']);
  await page.locator('#aiWeights').fill('laksa and a drink');
  await page.getByRole('button', { name: 'See the prompt' }).click();
  await page.locator('.ai-pre').getByText('Dinner today was laksa and a drink').waitFor();
  await page.locator('.sheet').getByRole('button', { name: 'Back' }).click();
  await page.getByRole('button', { name: 'I already have a reply' }).click();
  const prompt = await page.evaluate(async () => (await import('/src/features/food/model.js')).PROMPT);
  await page.locator('#aiReply').fill(prompt); // still on the clipboard when nothing else was copied
  await page.getByText('That is Kaeji’s prompt').waitFor();
  await page.locator('#aiReply').fill('KAEJI {"items":[{"name":"Laksa","g":500,"kcal":590,"p":25,"c":60,"f":28,"note":"with coconut milk"},{"name":"Milo","g":250,"kcal":180,"p":5,"c":30,"f":4},{"name":"Cake","g":80,"kcal":300,"p":3,"c":40,"f":14}]}');
  await page.locator('.ai-food', { hasText: 'Cake' }).click();
  await page.getByRole('button', { name: 'Not mine' }).click();
  await page.locator('.ai-food', { hasText: 'Laksa' }).click();
  await page.getByText('with coconut milk').waitFor();
  await page.locator('.ai-nums [data-k="kcal"]').fill('600');
  assert.equal(await page.locator('#aiTotal').textContent(), '780');
  await page.getByRole('button', { name: 'I had something else too' }).click();
  await page.locator('.lf-row.on').nth(1).waitFor(); // the food list loads the first time
  assert.equal(await page.locator('.lf-row.on').count(), 2);
  assert.equal(await total(), 780);
  await tick('Banana');
  await goLog();
  await said('Dinner was');
  const { food, ui } = await stored();
  assert.deepEqual(food[key()].slice(2).map((x) => [x.name, x.kcal, x.src, x.note]), [['Laksa', 600, 'ai', 'with coconut milk'], ['Milo', 180, 'ai', undefined], ['Banana', food[key()].at(-1).kcal, 'list', undefined]]);
  assert.deepEqual([ui.aiReply, ui.aiWeights, ui.aiPendingAt], ['', '', null]);
});

// A day with times: two breakfast foods at once and a later one, a lunch where one has no time, and snacks without any.
const timedDay = () => {
  const f = (id, meal, name, kcal, t) => ({ id, meal, name, g: 100, kcal, p: 5, c: 10, f: 4, src: 'manual', ...(t && { t }) });
  return { ...noBlob(), food: { [key()]: [f('kopi', 'breakfast', 'Kopi C', 92, '09:30'), f('toast', 'breakfast', 'Kaya toast', 290, '08:10'), f('egg', 'breakfast', 'Eggs', 143, '08:10'), f('rice', 'lunch', 'Chicken rice', 607, '12:40'), f('tea', 'lunch', 'Iced tea', 90), f('nana', 'snack', 'Banana', 105)], [key(1)]: [f('old', 'dinner', 'Laksa', 590, '19:00')] } };
};
const mealCard = (name) => page.locator('.fg', { has: page.getByRole('heading', { name, exact: true }) });
const timesIn = (name) => mealCard(name).locator('.fi-at span').allTextContents();
const today = async () => Object.fromEntries((await stored()).food[key()].map((x) => [x.name, x.t]));

test('each meal is a card, with the time its foods were eaten said once', async () => {
  await open(timedDay()); await tab('food');
  assert.equal(await page.locator('.logged > .card').count(), 4); assert.equal(await page.locator('.fg.none').count(), 1);
  assert.deepEqual(await mealCard('Breakfast').locator('.fi-t').allTextContents(), ['Kaya toast', 'Eggs', 'Kopi C']);
  const b = await timesIn('Breakfast'); assert.equal(b.length, 2); assert.match(b[0], /^0?8:10/); assert.match(b[1], /^0?9:30/);
  assert.equal((await timesIn('Lunch'))[1], '–'); assert.deepEqual(await timesIn('Snacks'), [], 'no room kept without times');
  assert.deepEqual(await tooWide(), []);
  // the time beside two foods changes both, and the list follows once the picker is closed
  const at = mealCard('Breakfast').locator('.fi-at input').first(); await at.fill('10:15'); await at.blur(); await said('Time changed');
  assert.deepEqual(await mealCard('Breakfast').locator('.fi-t').allTextContents(), ['Kopi C', 'Kaya toast', 'Eggs']);
  let t = await today(); assert.deepEqual([t['Kaya toast'], t.Eggs, t['Kopi C']], ['10:15', '10:15', '09:30']);
  await page.locator('#toast').getByRole('button', { name: 'Undo' }).click(); t = await today(); assert.deepEqual([t['Kaya toast'], t.Eggs], ['08:10', '08:10']);
  // a food on its own: tap it
  await page.locator('.fi', { hasText: 'Eggs' }).click(); await page.getByLabel('Time eaten', { exact: true }).fill('08:45'); await goSave(); await said('Updated');
  t = await today(); assert.deepEqual([t['Kaya toast'], t.Eggs], ['08:10', '08:45']);
  await page.locator('.fi', { hasText: 'Banana' }).click(); await page.getByText('Add time').waitFor(); await page.locator('#flN').fill('2'); await goSave(); await said('Updated');
  assert.equal((await today()).Banana, undefined, 'changing how much adds no time');
  await page.locator('.fi', { hasText: 'Chicken rice' }).click(); await page.locator('.lf-step').last().click(); await goSave(); await said('Updated');
  assert.equal((await today())['Chicken rice'], '12:40', 'and takes none away');
});
const goSave = () => page.locator('#lfGo').click();

test('food gets the time it is logged, but none on an earlier day or from the day it is copied from', async () => {
  await open(timedDay()); await tab('food');
  const now = () => page.evaluate(() => new Date().toTimeString().slice(0, 5)), near = async (t, was) => assert.ok(t >= was && t <= await now(), `${t}, from ${was}`);
  let was = await now();
  await mealCard('Dinner').getByRole('button', { name: 'Repeat dinner' }).dispatchEvent('click'); await said('Repeated dinner'); await near((await today()).Laksa, was);
  await page.getByRole('button', { name: 'Add to snacks' }).click(); await logTab('Search'); was = await now();
  assert.equal(await page.locator('.sheet input[type="time"]').count(), 0, 'nothing to fill in while logging');
  await tick('Kopi O'); await goLog(); await said('Snacks are now'); await near((await today())['Kopi O'], was);
  await page.getByRole('button', { name: 'Previous day' }).click(); await page.getByRole('button', { name: 'Add to lunch' }).click(); await tick('Kopi O'); await goLog(); await said('Lunch was');
  assert.equal((await stored()).food[key(1)].find((x) => x.name === 'Kopi O').t, undefined);
});

test('the ••• of a meal saves, copies or deletes it', async () => {
  await open(timedDay()); await tab('food'); page.on('dialog', (d) => d.accept());
  const more = () => page.getByRole('button', { name: 'More for breakfast' }).click();
  await more(); assert.deepEqual(await page.locator('.mm-row').allInnerTexts(), ['Save as meal', 'Copy another meal to breakfast', 'Delete all of breakfast']);
  await page.getByRole('button', { name: 'Copy another meal' }).click(); await page.locator('#copyWhat').waitFor(); await page.getByRole('button', { name: 'Close' }).click();
  await more(); await page.getByRole('button', { name: 'Delete all' }).click(); await said('Breakfast deleted');
  assert.equal(await page.locator('.sheet').count(), 0); assert.equal(await mealCard('Breakfast').locator('.fi').count(), 0);
  await page.locator('#toast').getByRole('button', { name: 'Undo' }).click(); assert.equal(await mealCard('Breakfast').locator('.fi').count(), 3);
  await page.getByRole('button', { name: 'Copy a meal to dinner' }).click(); await page.locator('#copyWhat').waitFor();
});

test('in the food search the box is on the right, and a ticked food shows its calories can be changed', async () => {
  await open(timedDay()); await openLogFood('Search'); await page.locator('#flQ').fill('laksa');
  const r = await page.locator('.lf-row').first().evaluate((e) => [e.querySelector('.lf-k'), e.querySelector('.lf-box'), e.closest('.lf-body')].map((x) => x.getBoundingClientRect().right));
  assert.ok(r[0] < r[1] && r[1] > r[2] - 24, `${r}`);
  assert.equal(await page.locator('.lf-row .lf-kc, .lf-row .lf-k .ic').count(), 0);
  await page.locator('.lf-tap').first().click(); const kc = page.locator('.lf-kc'); await kc.locator('.ic').click();
  assert.equal(await page.evaluate(() => document.activeElement.id), 'flKcal', 'the pencil puts the cursor in the number');
  const box = await page.locator('.lf-row.open .lf-off').boundingBox(), n = await kc.boundingBox(); assert.ok(n.x + n.width <= box.x);
  await page.locator('.lf-row.open .lf-tap').click(); await page.locator('.lf-row.on .lf-k .ic').waitFor();
});

test('the Log food sheet fits the narrowest phone', async () => {
  await page.setViewportSize({ width: 320, height: 568 });
  const data = demo(); data.ui = { pet: { off: true } };
  await open(data);
  await openLogFood('Search');
  await page.locator('.log-pick input').fill(key(1)); // the longest day
  assert.deepEqual(await misfits(), []);
  // entering a food manually stays in reach below the search box, however long the list or the name
  const byHand = page.locator('[data-act="lfWrite"]');
  for (const q of ['a', 'a very long name for a home cooked dish that is not here']) {
    await page.locator('#flQ').fill(q);
    await page.locator('.lf-body').evaluate((b) => { b.scrollTop = b.scrollHeight; });
    await byHand.click({ trial: true });
    assert.ok(await byHand.evaluate((b) => b.getBoundingClientRect().height < 52 && b.scrollWidth <= b.clientWidth + 1));
    assert.deepEqual(await misfits(), []);
  }
  await tick('Economic beehoon (other vegetables, luncheon meat, fried egg)'); // the longest name on the list
  await page.locator('.lf-amt').waitFor();
  assert.deepEqual(await misfits(), []);
  await page.locator('#flN').fill('12.75');
  assert.deepEqual(await misfits(), []);
  await page.locator('.lf-row.open .lf-tap').click(); // closed, the long name takes up to three lines, with how many beside it
  assert.equal(await page.locator('.lf-row.on .lf-times').innerText(), '× 12.75');
  assert.ok(await page.locator('.lf-row.on .lf-l').evaluate((l) => l.scrollWidth <= l.clientWidth + 1 && l.clientHeight < 70 && l.querySelector('b').clientWidth > 60));
  await logTab('Your AI');
  await page.getByRole('button', { name: 'I already have a reply' }).click();
  await page.locator('#aiReply').fill('KAEJI {"items":[{"name":"Roasted chicken rice with extra chilli","g":363,"kcal":1643,"p":129.7,"c":184.1,"f":120.9},{"name":"Kopi O","g":250,"kcal":78,"p":1,"c":18,"f":0}]}');
  await page.locator('.ai-food').first().click();
  await page.getByRole('button', { name: 'Not mine' }).waitFor();
  assert.deepEqual(await misfits(), []);
  assert.deepEqual(await page.locator('.ai-nums input').evaluateAll((l) => l.filter((e) => e.scrollWidth > e.clientWidth + 1).map((e) => e.dataset.k)), []);
});

test('dark mode stays on after a restart', async () => {
  await open(demo());
  await tab('settings'); await page.locator('[data-act="theme"][data-v="dark"]').click();
  await page.locator('html[data-theme="dark"]').waitFor();
  await reopen();
  await page.locator('html[data-theme="dark"]').waitFor();
});

// The blob picks its moves at random, so this uses the same random numbers every time, and only asks that it takes a
// few walks. The clock stands still at noon, or the blob would fall asleep. Its rests are shorter; its moves run at normal speed.
// Without a body fat the block at the top has no bar. With one, the blob has no room to stand between the two columns.
const noBar = () => { const d = demo(); Object.values(d.entries).forEach((e) => { delete e.neck; delete e.waist; }); return d; };
test('the blob walks instead of only popping up', async () => {
  await blobOn();
  const noon = new Date(); noon.setHours(12, 0, 0, 0);
  await page.clock.setFixedTime(noon);
  await page.addInitScript(() => {
    let n = 7; Math.random = () => (n = (n * 16807) % 2147483647) / 2147483647;
    const later = window.setTimeout; window.setTimeout = (f, ms, ...a) => later(f, ms >= 3900 && ms <= 9000 ? ms / 20 : ms, ...a);
    window.walks = 0; window.walking = false;
    new MutationObserver((list) => list.forEach(({ target: t }) => { if (t.id === 'pet' && t.classList.contains('walk') !== window.walking) { window.walking = !window.walking; window.walks += window.walking; } }))
      .observe(document, { subtree: true, childList: true, attributes: true, attributeFilter: ['class'] });
  });
  await open(noBar());
  await page.waitForFunction(() => window.walks >= 3, null, { timeout: 40000 });
});

// With nothing logged the first card starts right under the names, and they are drawn over the blob.
test('the blob does not stand behind the names at the top', async () => {
  await blobOn();
  await page.addInitScript(() => { Math.random = () => 0; }); // it takes the first spot there is
  await page.setViewportSize({ width: 375, height: 667 });
  await open({ v: 1, profile: { sex: 'male', height: 175, ready: true }, entries: {}, food: {}, meals: [], ui: {} });
  await page.locator('#pet:not([hidden])').waitFor();
  const [blob, names] = await Promise.all(['#pet', '.pgt'].map((s) => page.locator(s).boundingBox()));
  assert.ok(blob.y >= names.y + names.height, `the blob is at ${blob.y}, the names end at ${names.y + names.height}`);
});

// Puts it to sleep, then redraws the page in several ways. It may never be seen awake, nor leave.
test('the blob sleeps on when the day or the chart changes, or the page scrolls', async () => {
  await blobOn();
  await page.addInitScript(() => {
    let n = 7919; Math.random = () => (n = (n * 16807) % 2147483647) / 2147483647;
    const RealDate = Date, noon = new RealDate(); noon.setHours(12, 0, 0, 0);
    window.skew = noon - RealDate.now(); // the clock starts at noon, and can be put forward
    window.Date = class extends RealDate { constructor(...a) { if (a.length) super(...a); else super(RealDate.now() + window.skew); } static now() { return RealDate.now() + window.skew; } };
    const later = window.setTimeout; window.setTimeout = (f, ms, ...a) => later(f, ms >= 3900 ? ms / 15 : ms, ...a);
  });
  await open({ ...noBar(), food: {}, ui: { pet: { visit: key(0), praised: key(0) } } }); // nothing to celebrate, which would keep it up
  await page.locator('#pet:not([hidden])').waitFor();
  await page.evaluate(() => { window.skew += 70e3; }); // long enough without a tap to nod off
  await page.locator('#pet:not([hidden]) :is(.pb-bed, .pb-doze)').waitFor();
  await page.evaluate(() => {
    window.skew += 130e3; window.woke = 0; window.left = 0; // now it sleeps until something wakes it
    const look = () => { const e = document.querySelector('#pet:not([hidden])'); if (!e) window.left++; else if (!e.querySelector('.pb-bed, .pb-doze')) window.woke++; requestAnimationFrame(look); };
    requestAnimationFrame(look);
  });
  for (const press of ['[data-act="stripShift"][data-n="1"]', '[data-act="stripShift"][data-n="-1"]']) {
    await page.locator(press).evaluate((b) => b.click());
    await page.waitForTimeout(900);
    assert.deepEqual(await page.evaluate(() => [window.woke, window.left]), [0, 0], `after ${press}`);
  }
  await page.evaluate(() => window.scrollBy(0, 900));
  await page.waitForTimeout(1500);
  assert.deepEqual(await page.evaluate(() => [window.woke, window.left]), [0, 0], 'after scrolling away');
  await page.locator('#pet .pet-b').dispatchEvent('pointerup', { bubbles: true }); // a tap does wake it
  await page.waitForFunction(() => window.woke > 0);
});

/* ---------- Training ---------- */
const act = (a, more = '') => page.locator(`[data-act="${a}"]${more}`);
const openTraining = async () => { await page.locator('.nav-fab').click(); await page.locator('[data-pm="training"]').click(); await page.locator('.tr h1', { hasText: 'Training' }).waitFor(); };
const LAT = 'ex-0198', RDL = 'ex-0085', SQUAT = 'ex-0043';
const sets = (w, ...reps) => reps.map((r) => ({ w, r }));
// Back day a week and two weeks ago, and Legs yesterday.
function trained(more = {}) {
  const w = (id, routine, name, exs) => ({ id, routine, name, gym: null, secs: 3480, note: '', exs: exs.map(([ex, n, s]) => ({ ex, name: n, note: '', sets: s })) });
  return { ...demo(),
    routines: [{ id: 'r1', name: 'Back day', exs: [{ ex: LAT, sets: 2, rest: 120, note: '' }, { ex: RDL, sets: 2, rest: 180, note: '' }] }, { id: 'r2', name: 'Legs', exs: [{ ex: SQUAT, sets: 3, rest: 120, note: '' }] }],
    workouts: {
      [key(14)]: [w('w1', 'r1', 'Back day', [[LAT, 'Lat pulldown', sets(47.5, 10, 9)]])],
      [key(7)]: [w('w2', 'r1', 'Back day', [[LAT, 'Lat pulldown', sets(50, 10, 8)], [RDL, 'Romanian deadlift', sets(90, 8, 7)]])],
      [key(1)]: [w('w3', 'r2', 'Legs', [[SQUAT, 'Squat', sets(85, 6, 6, 6)]])],
    }, ...more };
}
const onlyToday = () => page.locator('[data-form="trChanged"] .tr-btn'); // Save workout, where Only today is chosen at first
const inBook = (name) => page.locator('.tr-bk', { hasText: name }); // an exercise in the logbook, and its days, the latest first
const daysOf = (name) => inBook(name).locator('.tr-ln').evaluateAll((l) => l.map((e) => [...e.children].slice(1).map((c) => (c.querySelector('.tr-run') ? [...c.querySelectorAll('.tr-run')].map((x) => x.textContent).join(' ') : c.textContent)).join(' ')));
const routine = (id) => page.locator('[data-tr-book]').selectOption(id); // in the logbook
const tickSet = (a, b) => act('trTick', `[data-a="${a}"][data-b="${b}"]`).click();
const padType = async (...keys) => { for (const k of keys) await act('padKey', `[data-k="${k}"]`).click(); };
const inSet = (a, b, f) => act('trPad', `[data-a="${a}"][data-b="${b}"][data-f="${f}"]`);

// Taps everything a new user can see, each time from the same start: a tap must show something. A page opened behind Home counts as nothing.
const NEW = { all: ['Weight', 'Body fat', 'Calories', 'Training'], weight: ['Weight'], food: ['Calories'], gym: ['Training'] };
const seen = () => page.evaluate(async () => {
  const { ui } = await import('/src/app/state.js'), all = document.body.cloneNode(true);
  all.querySelectorAll('[class*="pet"], script, #splash').forEach((e) => e.remove());
  return { html: all.innerHTML, y: scrollY, picker: window.picker || 0, hidden: !!ui.tr && ui.tab !== 'training' };
});
const taps = () => page.evaluate(() => [...document.querySelectorAll('.sheet, body')].at(-1).querySelectorAll('button').values().toArray()
  .map((e, i) => ({ i, e, name: (e.ariaLabel || e.textContent).trim().replace(/\s+/g, ' ') }))
  .filter(({ e }) => e.checkVisibility() && !e.disabled && !e.closest('[inert], #toast') && !e.matches('[aria-current], [aria-pressed="true"], [aria-selected="true"]')).map(({ i, name }) => ({ i, name })));
async function deadTaps() {
  const from = await page.evaluate(() => localStorage.getItem('kaeji:v1')), dead = [];
  const again = async () => { await put((_, d) => JSON.parse(d), from); await reopen(); await page.locator('.nav').waitFor({ state: 'attached' }); };
  await again(); const list = await taps();
  for (const { i, name } of list) {
    const was = await seen(); await page.evaluate((n) => [...document.querySelectorAll('.sheet, body')].at(-1).querySelectorAll('button')[n].click(), i); await page.waitForTimeout(250);
    const now = await seen(); if (now.hidden || (was.html === now.html && was.y === now.y && was.picker === now.picker)) dead.push(name);
    await again();
  }
  return { dead, tapped: list.length };
}
for (const [who, picks] of Object.entries(NEW)) {
  test(`every button works right after the first page: ${who}`, async () => {
    await context.addInitScript(() => { HTMLInputElement.prototype.showPicker = HTMLInputElement.prototype.click = function () { window.picker = (window.picker || 0) + 1; }; });
    await open(); for (const n of picks) await pick(n).click();
    await start(); await page.locator('.nav').waitFor();
    const home = await deadTaps(); assert.deepEqual(home.dead, [], 'on Home'); assert.ok(home.tapped > 6, `${home.tapped} buttons`);
    if (who !== 'gym') return;
    await put((s) => { s.routines = [{ id: 'r1', name: 'Push', exs: [] }]; });
    assert.deepEqual((await deadTaps()).dead, [], 'on Home, with a routine that is still empty');
  });
}

test('a first day from the first page on: weight, food, a workout, a restart, and everything back from a backup', async () => {
  page.on('dialog', (d) => d.accept());
  await open(); await page.getByRole('button', { name: 'Select all' }).click(); await start();
  await page.getByRole('button', { name: 'Add a past week' }).click(); await page.getByRole('button', { name: 'Save week' }).click(); await said('Nothing filled in yet'); await page.locator('.sheet .icon-btn[data-act="closeSheet"]').click();
  await page.locator('.first .day.today').click(); await page.locator('form[data-form="log"] [name="w"]').fill('80'); await page.locator('#wsGo').click(); await said('Logged');
  await openLogFood(); await tick('Chicken rice'); await goLog(); await page.locator('.sheet').waitFor({ state: 'detached' }); assert.equal((await stored()).food[key()].length, 1);
  await tab('home'); await page.locator('.nav [data-tab="home"]').click(); await page.getByRole('button', { name: 'New routine' }).click(); await page.locator('#trName').fill('Push');
  await act('trPick').click(); await page.locator('#trQ').fill('dumbbell bench press'); await page.locator('.tr-pk .tr-tap', { has: page.getByText('Dumbbell bench press', { exact: true }) }).click(); await page.getByRole('button', { name: 'Add 1 exercise' }).click();
  await page.getByRole('button', { name: 'Start workout' }).click(); await tickSet(0, 0); await padType('2', '5'); await act('padGo').click(); await padType('1', '0'); await act('padGo').click();
  await reopen(); assert.equal((await stored()).live.exs[0].sets[0].w, 25, 'closing the app keeps the workout');
  await act('trFinish').first().click(); assert.match(await page.locator('.tr-big').textContent(), /500kg in total/);
  await page.getByRole('button', { name: 'Save workout' }).click(); if (await onlyToday().isVisible()) await onlyToday().click(); await said('Workout saved');
  for (const t of ['trends', 'home', 'settings']) { await tab(t); assert.deepEqual(await tooWide(), [], t); }
  const had = await stored(); assert.deepEqual([had.entries[key()].w, had.workouts[key()].length, had.routines.length], [80, 1, 1]);
  await page.locator('[data-act="backup"]').first().click(); const [file] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Download backup' }).click()]);
  await page.locator('[data-act="erase"]').click(); await page.getByRole('button', { name: 'Start', exact: true }).waitFor(); // as new
  await page.getByRole('button', { name: 'Select all' }).click(); await start(); await tab('settings'); await page.getByRole('button', { name: 'Import or restore' }).click();
  await page.locator('.sheet input[type="file"]').setInputFiles(await file.path().then((path) => ({ name: 'kaeji.json', mimeType: 'application/json', buffer: readFileSync(path) })));
  await page.locator('[data-act="importGo"]').click(); await said('Restored'); const now = await stored(); for (const k of ['entries', 'food', 'workouts', 'routines']) assert.deepEqual(now[k], had[k], k);
});

test('the first routine can be made and filled from Home', async () => {
  const data = { ...demo(), entries: {}, routines: [], workouts: {} }; data.profile.picks = ['weight', 'gym'];
  await open(data); const card = page.locator('.card.first', { has: page.locator('.tr-btn') }), title = () => page.locator('.tr-h h1').textContent();
  await card.getByRole('button', { name: 'New routine' }).click(); assert.equal(await title(), 'New routine'); await act('trBack').click();
  assert.equal((await stored()).routines.length, 0); await card.getByRole('button', { name: 'New routine' }).click(); // nothing was put in, so it's gone and Home still offers it
  await page.locator('#trName').fill('Push'); await act('trBack').click();
  await card.getByRole('button', { name: 'Add exercises' }).click(); await page.locator('#trQ').waitFor(); await act('trTickEx').first().click(); await page.getByRole('button', { name: 'Add 1 exercise' }).click();
  assert.equal(await title(), 'Edit routine'); assert.equal(await page.locator('.tr-re').count(), 1); await act('trBack').click();
  await page.locator('.th').getByRole('button', { name: 'Start', exact: true }).waitFor(); const { routines } = await stored(); assert.deepEqual([routines.length, routines[0].name, routines[0].exs.length], [1, 'Push', 1]);
});

test('a first routine is made, logged and saved, and Undo opens the workout again', async () => {
  await open(demo());
  await openTraining();
  assert.equal(await page.locator('.nav [data-tab="home"]').getAttribute('aria-current'), 'true');
  await page.getByRole('button', { name: 'New routine' }).click();
  await page.locator('#trName').fill('Push <b>day</b>');
  await page.getByRole('button', { name: 'Add exercises' }).click();
  await page.locator('#trQ').fill('bench press');
  await page.locator('.tr-pk', { hasText: 'Bench press' }).first().locator('.tr-tap').click();
  await page.locator('#trQ').fill('plank');
  await page.locator('.tr-pk .tr-tap', { has: page.getByText('Weighted plank', { exact: true }) }).click();
  await page.getByRole('button', { name: 'Add 2 exercises' }).click();
  await act('trSets', '[data-i="0"][data-n="-1"]').click();
  await act('trSets', '[data-i="1"][data-n="-1"]').click(); await act('trSets', '[data-i="1"][data-n="-1"]').click();
  await page.getByRole('button', { name: 'Start workout' }).click();
  assert.equal(await page.locator('.tr-h h1').textContent(), 'Push <b>day</b>');
  // Nothing to go by yet: the tick opens the pad. Next, then Done, which ticks it.
  await tickSet(0, 0);
  await padType('6', '0'); await act('padStep', '[data-n="2.5"]').click(); await act('padGo').click();
  await padType('8'); await act('padGo').click();
  assert.equal(await inSet(0, 0, 'w').textContent(), '62.5');
  await page.locator('.tr-bar').waitFor();
  assert.match(await page.locator('[data-rest]').textContent(), /^(2:00|1:5\d)$/);
  await act('trRestBy', '[data-n="15"]').click(); assert.match(await page.locator('[data-rest]').textContent(), /^2:1\d$/);
  await page.getByRole('button', { name: 'Skip', exact: true }).click(); assert.equal(await page.locator('.tr-bar').count(), 0);
  assert.equal(await inSet(0, 1, 'w').textContent(), '62.5'); // offered again
  await tickSet(0, 1);
  // After the last set the exercise stays open, until Next. A plank is held for seconds.
  await page.locator('.tr-ex.open[data-ex="0"]').waitFor(); await act('trNext').click();
  await page.locator('.tr-ex.open[data-ex="1"]').waitFor();
  await inSet(1, 0, 'n').click(); await padType('4', '5'); await act('padGo').click();
  await page.getByRole('button', { name: 'Finish workout' }).click();
  await page.locator('#trHow').fill('Good one');
  await page.getByRole('button', { name: 'Save workout' }).click();
  assert.equal(await page.locator('.sheet').count(), 0); // sets were changed on the routine itself, so there is nothing to ask
  await said('Workout saved');
  let st = await stored();
  assert.equal(st.live, null);
  const [w] = st.workouts[key()];
  assert.deepEqual(w.exs.map((e) => e.sets), [[{ w: 62.5, r: 8 }, { w: 62.5, r: 8 }], [{ w: 0, t: 45 }]]);
  assert.equal(w.note, 'Good one');
  await page.locator('#toast button').click();
  await page.locator('.tr-p-log').waitFor();
  st = await stored(); assert.ok(st.live); assert.equal(st.workouts[key()], undefined);
});

test('last time is beside today, and a reload in the middle of a workout carries on', async () => {
  await open(trained());
  await openTraining();
  assert.equal(await page.locator('.tr-up h2').textContent(), 'Back day'); // done longest ago
  await page.getByRole('button', { name: 'Start workout' }).click();
  assert.equal(await act('trCopy', '[data-a="0"][data-b="0"]').textContent(), '50 × 10');
  await tickSet(0, 0);
  await inSet(0, 1, 'w').click(); await act('padStep', '[data-n="5"]').click();
  await page.waitForTimeout(1100);
  await reopen();
  await page.locator('.sheet.tr-pad').waitFor(); // it was open on the second set
  await page.keyboard.press('Escape');
  assert.equal(await page.locator('.tr-lh .tr-s').textContent(), '1 of 4 sets');
  assert.notEqual(await page.locator('.tr-lh [data-clock]').textContent(), '0:00');
  await page.locator('.tr-bar').waitFor();
  assert.equal((await stored()).live.at, null);
  // Leaving keeps it running, and the + menu says so.
  await act('trBack').click(); await page.getByRole('button', { name: 'Continue workout' }).waitFor();
  await tab('home'); await page.locator('.nav-fab').click();
  assert.match(await page.locator('[data-pm="training"]').innerText(), /Back day, 0:\d\d/);
  await page.locator('[data-pm="training"]').click();
  // Another one can't start beside it.
  await page.locator('.tr-rt', { hasText: 'Legs' }).click(); await page.getByRole('button', { name: 'Start workout' }).click();
  await page.locator('.sheet', { hasText: 'Back day is still going' }).getByRole('button', { name: 'Continue Back day' }).click();
  await page.locator('.tr-p-log').waitFor();
  await act('trFinish').click();
  await page.getByText('3 sets aren’t ticked, so they count as skipped.').waitFor();
  await act('trSave').click(); await onlyToday().click(); await said('Workout saved');
  const st = await stored(); assert.equal(st.workouts[key()][0].exs.length, 1); assert.equal(st.routines[0].exs.length, 2);
});

test('nothing ticked can be discarded, and a changed workout asks once about its routine', async () => {
  await open(trained());
  await openTraining(); await page.getByRole('button', { name: 'Start workout' }).click();
  await act('trFinish').click(); await page.getByRole('button', { name: 'Discard workout' }).click();
  await said('Workout discarded'); assert.equal((await stored()).live, null);
  await page.getByRole('button', { name: 'Start workout' }).click();
  await tickSet(0, 0); await act('trAddSet').click();
  await act('trSwap').click(); await page.locator('#trQ').fill('pull-up'); await page.locator('.tr-pk .tr-tap').first().click();
  await act('trFinish').click(); await act('trDrop').click(); await page.locator('.sheet', { hasText: '1 set won’t be saved.' }).getByRole('button', { name: 'Keep it' }).click();
  await act('trDrop').click(); await page.locator('.sheet').getByRole('button', { name: 'Discard workout' }).click();
  await said('Workout discarded'); assert.equal((await stored()).live, null);
  await page.locator('#toast button').click(); await page.getByRole('button', { name: 'Continue workout' }).click();
  let st = await stored(); // the ticked set stays where it was done, the two others go to the new exercise
  assert.deepEqual(st.live.exs.map((e) => e.sets.length), [1, 2, 2]);
  await act('trFinish').click(); await act('trSave').click();
  await page.locator('.sheet', { hasText: 'Keep today’s changes?' }).getByText('Change Back day').click(); await onlyToday().click();
  await said('Workout saved'); st = await stored();
  assert.deepEqual(st.routines[0].exs.map((e) => e.sets), [1, 2, 2]);
  await page.locator('#toast button').click(); await page.locator('.tr-p-log').waitFor();
  assert.deepEqual((await stored()).routines[0].exs.map((e) => e.sets), [2, 2]);
});

test('an exercise in a routine is swapped, moved and given another rest without removing it', async () => {
  await open(trained());
  await openTraining(); await act('trRoutine', '.tr-btn2').click();
  const exs = async () => (await stored()).routines[0].exs.map((e) => [e.ex, e.sets, e.rest]);
  await act('trReEdit', '[data-i="0"]').click(); await act('trReRest', '[data-v="90"]').click();
  assert.equal(await act('trReRest', '[data-v="90"]').getAttribute('aria-pressed'), 'true');
  await act('trReSwap').click();
  assert.equal(await page.locator('.tr-h h1').textContent(), 'Instead of lat pulldown');
  assert.equal(await page.locator('.tr-chips [aria-pressed="true"]').first().textContent(), 'Back'); // the same part of the body
  await page.locator('#trQ').fill('pull-up'); await page.locator('.tr-pk .tr-tap').first().click();
  await said('instead of Lat pulldown');
  const [[ex, ...rest], other] = await exs();
  assert.notEqual(ex, LAT); assert.deepEqual(rest, [2, 90]); assert.deepEqual(other, [RDL, 2, 180]);
  await page.locator('#toast button').click(); assert.deepEqual(await exs(), [[LAT, 2, 90], [RDL, 2, 180]]);
  await act('trSort').click(); await page.locator('.tr-grip').first().focus(); await page.keyboard.press('ArrowDown'); await act('trSort').click();
  assert.deepEqual((await exs()).map(([x]) => x), [RDL, LAT]);
  // Its name and muscles are changed from here too, also by copying them from another exercise.
  await act('trReEdit', '[data-i="1"]').click(); await act('trReInfo').click();
  await page.locator('#trEx').fill('My pulldown'); await act('trCopyFrom').click();
  await page.locator('#trQ').fill('bench press'); await act('trCopyPick').first().click(); await said('Muscles copied from');
  assert.equal(await page.locator('#trEx').inputValue(), 'My pulldown');
  await act('trSaveEx').click(); await page.locator('.tr-re', { hasText: 'My pulldown' }).waitFor();
  assert.deepEqual((await stored()).exEdits[LAT].main, ['mid-chest', 'lower-chest']);
  await act('trReEdit', '[data-i="1"]').click(); await act('trRemove').click();
  assert.deepEqual((await exs()).map(([x]) => x), [RDL]);
});

test('what was done instead before is offered first, two taps away', async () => {
  await open(trained());
  await openTraining(); await page.getByRole('button', { name: 'Start workout' }).click();
  await act('trSwap').click(); await page.locator('.tr-h h1', { hasText: 'Instead of lat pulldown' }).waitFor(); // never swapped: the whole list
  await page.locator('#trQ').fill('pull-up'); const id = await page.locator('.tr-pk .tr-tap').first().getAttribute('data-id'); await page.locator('.tr-pk .tr-tap').first().click(); await said('instead of Lat pulldown');
  await act('trSwap').click(); await page.locator('.sheet', { hasText: 'What Back day asks for' }).waitFor(); assert.equal(await page.locator('#toast.on').count(), 0); // and back again
  await act('trSwapTo', `[data-id="${LAT}"]`).click(); await page.locator('.tr-ex.open', { hasText: 'Lat pulldown' }).waitFor();
  assert.equal((await stored()).live.exs[0].instead, undefined);
  await put((s, [ex, d, lat]) => { s.live = null; s.workouts[d][0].exs[0] = { ex, name: 'Pull-up', note: '', sets: [{ w: 0, r: 8 }, { w: 0, r: 7 }], instead: { ex: lat, name: 'Lat pulldown' } }; }, [id, key(14), LAT]);
  await reopen();
  await openTraining(); await page.getByRole('button', { name: 'Start workout' }).click(); await act('trSwap').click();
  const sheet = page.locator('.sheet', { hasText: 'What you did before' }); assert.match(await sheet.locator('.tr-usual').innerText(), /Once, on /);
  await act('trSwapAll').click(); await page.locator('#trQ').waitFor(); await act('trBack').click();
  await act('trSwap').click(); await act('trSwapTo').click(); await said('instead of Lat pulldown');
  await page.locator('#toast button').click(); await page.locator('.tr-ex.open', { hasText: 'Lat pulldown' }).waitFor();
  await act('trSwap').click(); await act('trSwapTo').click(); await tickSet(0, 0); await tickSet(0, 1);
  await act('trFinish').click(); await act('trSave').click(); await said('Workout saved'); // a usual swap is only for the day: no question
  const st = await stored(); assert.equal(st.routines[0].exs[0].ex, LAT); assert.equal(st.workouts[key()][0].exs[0].instead.ex, LAT);
});

test('a workout that was different is saved as a new routine', async () => {
  await open(trained());
  await openTraining(); await page.getByRole('button', { name: 'Start workout' }).click();
  await act('trAddSet').click(); for (const b of [0, 1, 2]) await tickSet(0, b);
  await act('trFinish').first().click(); await act('trSave').click();
  const sheet = page.locator('.sheet', { hasText: 'Today: 1 more set of Lat pulldown.' }), name = page.locator('#trNewName');
  await sheet.waitFor(); assert.equal(await name.isVisible(), false);
  await sheet.getByText('Save as a new routine').click(); assert.equal(await name.inputValue(), 'Back day 2');
  for (const [width, height] of [[320, 460], [390, 664]]) {
    await page.setViewportSize({ width, height }); await sheet.getByText('Only today').click(); await sheet.getByText('Save as a new routine').click(); assert.deepEqual(await trMisfits(), []);
    const b = await onlyToday().boundingBox(); assert.ok(b.y + b.height <= height, 'Save is below the screen');
  }
  // The phone's keyboard, by hand: the name and Save stay above it, and the next page starts at its top.
  const keyboard = (h) => page.evaluate((kb) => { const v = window.visualViewport; Object.defineProperty(v, 'height', { configurable: true, get: () => innerHeight - kb }); v.dispatchEvent(new Event('resize')); }, h);
  await name.focus(); await keyboard(300); await page.waitForTimeout(600);
  const box = await name.boundingBox(), top = (await page.locator('.sheet').boundingBox()).y, go = await onlyToday().boundingBox(); assert.ok(box.y >= top && go.y + go.height <= 364, 'the name or Save is under the keyboard');
  await name.fill(' '); await onlyToday().click(); await said('Give it a name'); assert.ok((await stored()).live);
  await name.fill('Long <b>back</b> day'); await name.press('Enter'); await said('Workout and Long <b>back</b> day saved');
  await keyboard(0); await page.waitForTimeout(600); assert.equal(await page.evaluate(() => scrollY), 0);
  let st = await stored(); const [r, made, legs] = st.routines, [w] = st.workouts[key()];
  assert.deepEqual([r.name, made.name, legs.name], ['Back day', 'Long <b>back</b> day', 'Legs']); assert.deepEqual([r.exs[0].sets, made.exs[0].sets, made.exs[1].ex], [2, 3, RDL]);
  assert.deepEqual([w.routine, w.name], [made.id, made.name]);
  await page.locator('.tr', { hasText: 'Long <b>back</b> day' }).waitFor();
  await page.locator('#toast button').click(); await page.locator('.tr-p-log').waitFor(); st = await stored();
  assert.equal(st.routines.length, 2); assert.equal(st.live.name, 'Back day'); assert.equal(st.workouts[key()], undefined);
});

test('an exercise swapped for one day says so in the logbook, and the routine stays', async () => {
  await open(trained());
  await openTraining(); await page.getByRole('button', { name: 'Start workout' }).click();
  await act('trSwap').click(); await page.locator('#trQ').fill('pull-up'); await page.locator('.tr-pk .tr-tap').first().click();
  await said('instead of Lat pulldown');
  await page.locator('.tr-ex.open', { hasText: 'Instead of Lat pulldown' }).waitFor();
  await tickSet(0, 0); if (await page.locator('.sheet').count()) { await padType('8'); await act('padGo').click(); }
  await act('trFinish').click(); await page.locator('.tr-fr', { hasText: 'Instead of Lat pulldown' }).waitFor();
  await act('trSave').click(); await onlyToday().click(); await said('Workout saved');
  const st = await stored(); assert.equal(st.workouts[key()][0].exs[0].instead.ex, LAT); assert.equal(st.routines[0].exs[0].ex, LAT);
  await act('trTab', '[data-p="book"]').click(); await routine('r1');
  // The other one has no place of its own: it is on the line of the day it was done in place of this one.
  assert.deepEqual(await page.locator('.tr-bk h3 button').allTextContents(), ['Lat pulldown', 'Romanian deadlift']);
  const swap = inBook('Lat pulldown').locator('.tr-lsw').first(); assert.match(await swap.innerText(), /pull-up[\s\S]*8 reps/i);
  for (const width of [320, 390]) { await page.setViewportSize({ width, height: 700 }); assert.deepEqual(await trMisfits(), []); assert.deepEqual(await tooWide(), []); }
  // With warm-ups shown it still has the room of both columns, on a narrow phone too.
  await put((s) => { s.ui.warmUps = true; for (const l of Object.values(s.workouts)) for (const w of l) for (const e of w.exs) if (!e.instead) e.warm = [{ w: 20, r: 10 }]; }); await reopen(); await openTraining(); await act('trTab', '[data-p="book"]').click(); await routine('r1');
  await page.setViewportSize({ width: 320, height: 700 }); await page.locator('.tr-bk.warm .tr-lsw').first().waitFor(); assert.ok((await page.locator('.tr-bk.warm .tr-lsw .tr-ldid').first().boundingBox()).width > 150); assert.deepEqual(await trMisfits(), []); await page.setViewportSize({ width: 390, height: 700 });
  await swap.click(); await page.locator('.tr-p-lift h1', { hasText: /pull-up/i }).waitFor(); await act('trBack').click();
  await act('trView', '[data-v="days"]').click(); await act('trPast').first().click(); await page.locator('.tr-past', { hasText: 'Instead of Lat pulldown' }).waitFor();
});

test('a note shows today only, in this routine or everywhere', async () => {
  const data = trained(); data.routines[0].exs[0].ex = 'ex-1350'; // a machine row
  data.workouts[key(7)][0].exs[0] = { ex: 'ex-1350', name: 'Seated row', note: 'Seat on 4', sets: sets(55, 9, 8) };
  await open(data);
  await openTraining(); await page.getByRole('button', { name: 'Start workout' }).click();
  await act('trNote').click();
  await page.locator('.tr-old', { hasText: 'Seat on 4' }).waitFor();
  await page.locator('.sheet textarea').fill('Chest up <i>'); await page.locator('.sheet').getByRole('button', { name: 'Save' }).click();
  const notes = async () => { const { live, routines, exNotes } = await stored(); assert.equal(live.exs[0].keep, routines[0].exs[0].note); return [live.exs[0].note, live.exs[0].keep, exNotes['ex-1350'] || '']; };
  const write = async (text, where) => { if (text != null) await page.locator('.sheet textarea').fill(text); if (where) await page.locator(`.sheet [name="where"][value="${where}"]`).check(); await page.locator('.sheet').getByRole('button', { name: 'Save' }).click(); };
  assert.deepEqual(await notes(), ['Chest up <i>', '', '']); // today's, unless it is asked to stay
  await act('trNote', '[data-of="note"]').click(); await write(null, 'keep');
  assert.deepEqual(await notes(), ['', 'Chest up <i>', '']);
  assert.equal(await act('trNote').textContent(), 'This routine Chest up <i>');
  await act('trNote').click(); await write(null, 'all'); assert.deepEqual(await notes(), ['', '', 'Chest up <i>']);
  assert.equal(await act('trNote').textContent(), 'Everywhere Chest up <i>');
  // Once the sets are done there is a button for today's, and the other one stays.
  await tickSet(0, 0); await tickSet(0, 1);
  await page.getByRole('button', { name: 'Add note' }).click(); assert.equal(await page.locator('.sheet textarea').inputValue(), ''); await write('Tired');
  assert.deepEqual(await notes(), ['Tired', '', 'Chest up <i>']);
  await page.getByRole('button', { name: 'Edit note' }).click(); await write('Tired, slept badly');
  await act('trNote', '[data-of="all"]').click(); await write('');
  assert.deepEqual(await notes(), ['Tired, slept badly', '', '']);
  await act('trFinish').first().click(); await act('trSave').click(); await said('Workout saved');
  assert.equal((await stored()).workouts[key()][0].exs[0].note, 'Tired, slept badly');
});

test('a note for everywhere shows in another routine, when added and when swapped in', async () => {
  const data = trained({ exNotes: { [LAT]: 'Seat 4, wide grip', [RDL]: 'Flat shoes' } }); data.routines[1].exs.push({ ex: RDL, sets: 2, rest: 60, note: 'Light here' });
  await open(data); await openTraining(); await act('trRoutine', '[data-id="r2"]').first().click();
  await page.locator('.tr-re-note', { hasText: 'Flat shoes' }).waitFor();
  await page.getByRole('button', { name: 'Start workout' }).click(); await act('trOpenEx', '[data-a="1"]').click();
  assert.deepEqual(await act('trNote').allTextContents(), ['Everywhere Flat shoes', 'This routine Light here']);
  // Swapped in for the squat, it brings its own note.
  await act('trOpenEx', '[data-a="0"]').click(); await act('trSwap').click(); await act('trGroup', '[data-v=""]').click(); await page.locator('#trQ').fill('lat pulldown'); await act('trSwapPick', `[data-id="${LAT}"]`).click();
  assert.deepEqual(await act('trNote').allTextContents(), ['Everywhere Seat 4, wide grip']);
  // One that is only there for today can't keep a note in the routine.
  await act('trNote').click(); assert.deepEqual(await page.locator('.sheet [name="where"]').evaluateAll((l) => l.map((x) => x.value)), ['note', 'all']); await page.keyboard.press('Escape');
  await act('trPick').click(); await page.locator('#trQ').fill('bench press'); const add = act('trTickEx').first(), id = await add.getAttribute('data-id'); await add.click(); await act('trAdd').click();
  await act('trOpenEx', '[data-a="2"]').click(); await act('trNote').click();
  await page.locator('.sheet textarea').fill('Feet flat'); await page.locator('.sheet [value="all"]').check(); await page.locator('.sheet').getByRole('button', { name: 'Save' }).click();
  assert.equal((await stored()).exNotes[id], 'Feet flat'); await page.locator('.tr-note', { hasText: 'Everywhere Feet flat' }).waitFor();
});

test('a sheet makes room for the phone’s keyboard, and the page is where it was after', async () => {
  await open(trained()); await openTraining(); await page.getByRole('button', { name: 'Start workout' }).click();
  // There is no keyboard here, so the part above it is made smaller by hand.
  const keyboard = (h) => page.evaluate((kb) => { const v = window.visualViewport; Object.defineProperty(v, 'height', { configurable: true, get: () => innerHeight - kb }); v.dispatchEvent(new Event('resize')); }, h);
  // The sheet slides in, and is fitted once more 450 ms after a box gets the cursor (fitKeyboard). A tap before that can land beside its button.
  const settled = () => page.waitForTimeout(700);
  const fits = async (sel, h) => { await settled(); const b = await page.locator(sel).boundingBox(), s = await page.locator('.sheet').boundingBox(), end = await page.evaluate(() => innerHeight) - h; assert.ok(b.y >= s.y && b.y + b.height <= end, `${sel} is under the keyboard`); assert.ok(s.y >= 0 && s.y + s.height <= end + 1, 'the sheet is under the keyboard'); };
  await act('trGym').click(); await keyboard(400); await fits('#trPn0', 400);
  for (let i = 2; i < 5; i++) { await act('trPlaceMore').click(); await fits(`#trPn${i}`, 400); }
  await page.locator('#trPn0').fill('One'); await page.locator('#trPn1').fill('Two'); await keyboard(0); await page.locator('.sheet').getByRole('button', { name: 'Save' }).click();
  await page.keyboard.press('Escape'); await settled(); await page.evaluate(() => scrollTo(0, 60)); await act('trNote').click(); const y = await page.evaluate(() => scrollY);
  await page.locator('.sheet textarea').focus(); await keyboard(400); await fits('.sheet textarea', 400); await page.evaluate(() => scrollTo(0, 0)); // as iOS moves it
  await page.locator('.sheet').getByRole('button', { name: 'Save' }).click(); await keyboard(0); await page.waitForTimeout(600);
  assert.equal(await page.evaluate(() => scrollY), y); assert.equal(await page.evaluate(() => document.documentElement.style.getPropertyValue('--kb')), '');
});

test('one more set after the last, in the workout and on Home, starts with the weight just used', async () => {
  await open(trained());
  await openTraining(); await page.getByRole('button', { name: 'Start workout' }).click();
  await inSet(0, 0, 'w').click(); await act('padStep', '[data-n="5"]').click(); await act('padGo').click(); await act('padGo').click(); await tickSet(0, 1);
  await page.getByRole('button', { name: 'Another set' }).click();
  assert.equal(await inSet(0, 2, 'w').textContent(), '55'); assert.equal(await page.locator('.tr-after').count(), 0);
  await tickSet(0, 2); await page.getByRole('button', { name: 'Next: Romanian deadlift' }).click();
  await page.locator('.tr-ex.open[data-ex="1"]').waitFor();
  await tickSet(1, 0); await tickSet(1, 1);
  await act('trBack').click(); await tab('home'); const card = page.locator('.th');
  assert.match(await card.innerText(), /All 5 sets done/);
  await page.getByRole('button', { name: 'Another set of Romanian deadlift' }).click();
  assert.match(await card.innerText(), /Romanian deadlift[\s\S]*Set 3 of 3|Romanian deadlift[\s\S]*Next: set 3 of 3/);
  await page.locator('.th-go').click(); assert.match(await card.innerText(), /All 6 sets done/);
  await page.locator('.th-go').click(); await act('trSave').click(); await onlyToday().click(); await said('Workout saved');
  assert.deepEqual((await stored()).workouts[key()][0].exs.map((e) => e.sets.length), [3, 3]);
});

test('a set is skipped and a note written on Home, and a routine has notes that show every time', async () => {
  await page.setViewportSize({ width: 320, height: 568 });
  await open(trained()); const card = page.locator('.th'), go = page.locator('.th-go'), live = async () => (await stored()).live;
  await openTraining(); await act('trRoutine', '.tr-btn2').click(); await act('trReEdit', '[data-i="1"]').click(); await act('trReNote').click();
  await page.locator('.sheet textarea').fill('Flat <b>shoes</b>'); assert.equal(await page.locator('.sheet [value="all"]').isChecked(), true); await page.locator('.sheet [value="keep"]').check(); await page.locator('.sheet').getByRole('button', { name: 'Save' }).click();
  await page.locator('.tr-re-note', { hasText: 'Flat <b>shoes</b>' }).waitFor(); assert.deepEqual(await trMisfits(), []);
  await act('trBack').click(); await turnTo('Today');
  await go.click(); await go.click();
  await page.getByRole('button', { name: 'Skip set 2' }).click(); await said('Lat pulldown, set 2 skipped');
  assert.deepEqual((await live()).exs.map((e) => e.sets.length), [1, 2]);
  await page.locator('#toast button').click(); assert.deepEqual((await live()).exs.map((e) => e.sets.length), [2, 2]);
  await page.getByRole('button', { name: 'Skip set 2' }).click();
  assert.match(await card.innerText(), /Romanian deadlift[\s\S]*Lat pulldown done/);
  await page.getByRole('button', { name: 'Add note for Lat pulldown' }).click(); await page.locator('.sheet textarea').fill('Elbow hurt'); await page.locator('.sheet').getByRole('button', { name: 'Save' }).click();
  await page.getByRole('button', { name: 'Edit note for Lat pulldown' }).waitFor();
  assert.deepEqual((await live()).exs.map((e) => [e.note, e.keep]), [['Elbow hurt', ''], ['', 'Flat <b>shoes</b>']]);
  await page.locator('#toast button').click(); // the set comes back, and the note stays
  assert.deepEqual((await live()).exs.map((e) => [e.note, e.sets.length]), [['Elbow hurt', 2], ['', 2]]);
  await page.getByRole('button', { name: 'Skip set 2' }).click();
  // Both sets of the other one, from the whole workout: then it isn't part of today.
  await act('trLog').click(); await act('trOpenEx', '[data-a="1"]').click(); await page.locator('.tr-note', { hasText: 'Flat <b>shoes</b>' }).waitFor();
  assert.deepEqual(await trMisfits(), []);
  for (let i = 0; i < 2; i++) await page.getByRole('button', { name: 'Skip set 1' }).click();
  assert.deepEqual([(await live()).exs.length, (await live()).restEnd], [1, null]);
  await act('trFinish').first().click(); await act('trSave').click(); await onlyToday().click(); await said('Workout saved');
  const st = await stored(); assert.deepEqual(st.workouts[key()][0].exs.map((e) => [e.note, e.sets.length]), [['Elbow hurt', 1]]); assert.deepEqual(st.routines[0].exs.map((e) => e.sets), [2, 2]);
});

test('the card on Home shows the same set last time, and finishes a workout with sets left', async () => {
  await page.setViewportSize({ width: 320, height: 568 });
  await open(trained()); const card = page.locator('.th'), go = page.locator('.th-go'), last = card.locator('.th-nums .th-s');
  await go.click(); assert.equal(await last.textContent(), 'Last time 50 × 10');
  await go.click(); assert.equal(await last.textContent(), 'Last time 50 × 8'); await page.locator('.th-rest').waitFor();
  const end = card.getByRole('button', { name: 'Finish workout' }); assert.ok(await end.evaluate((e) => e.offsetHeight) >= 44, 'big enough for a thumb');
  assert.deepEqual(await tooWide(), []);
  await end.click(); await act('trSave').click(); await onlyToday().click(); await said('Workout saved');
  const st = await stored(); assert.equal(st.live, null); assert.deepEqual(st.workouts[key()][0].exs.map((e) => e.sets.length), [1]);
});

test('earlier weeks are looked through, and a day opens its workout', async () => {
  const data = trained(), w = data.workouts[key(14)][0]; data.workouts[key(14)] = [w, { ...w, id: 'w1b', name: 'Evening <b>arms</b>' }];
  await open(data); await openTraining();
  const title = page.locator('.tr-wk-h h2'), prev = act('trWeek', '[aria-label="Previous week"]'), next = act('trWeek', '[aria-label="Next week"]'), on = (n) => act('trDay', `[data-date="${key(n)}"]`);
  assert.equal(await title.textContent(), 'This week'); assert.equal(await next.count(), 0);
  await prev.click(); assert.equal(await title.textContent(), 'Last week');
  await on(7).click(); await page.locator('.tr-p-session .tr-past', { hasText: 'Romanian deadlift' }).waitFor();
  await act('trBack').click(); assert.equal(await title.textContent(), 'Last week'); // where it was left
  await prev.click(); assert.equal(await prev.isDisabled(), true); // nothing was done before that
  await on(14).click(); await page.locator('.sheet .tr-row', { hasText: 'Evening <b>arms</b>' }).click();
  assert.equal(await page.locator('.tr-p-session .tr-ht .tr-s').textContent(), 'Evening <b>arms</b>'); assert.equal(await page.locator('.sheet').count(), 0);
  await act('trBack').click(); await next.click(); await next.click(); assert.equal(await title.textContent(), 'This week');
});

test('Training opens on the body with what is next in red, and a muscle can be tapped on it', async () => {
  await open(trained());
  await openTraining();
  const hero = page.locator('.tr-hero');
  assert.equal(await hero.locator('h2').textContent(), 'Back day');
  assert.deepEqual(await hero.locator('.fg-main').evaluateAll((l) => l.map((e) => e.getAttribute('href')).sort()), ['#fg-glute-max', '#fg-lats']);
  for (const [label, date] of await page.locator('.tr-week .did button').evaluateAll((l) => l.map((e) => [e.getAttribute('aria-label'), e.querySelector('b').textContent]))) assert.match(label, new RegExp(`\\b${date} `), 'a day with a workout keeps its date');
  for (const f of ['front', 'front-red', 'back', 'back-red']) assert.equal(await page.evaluate((u) => fetch(u).then((r) => r.headers.get('content-type')), `/assets/body/${f}.webp`), 'image/webp');
  await page.locator('[data-act="trTab"][data-p="muscles"]').click();
  await page.getByText('BodyParts3D, © The Database Center for Life Science').waitFor();
  const box = await page.locator('.tr-map .fig').nth(1).boundingBox(); // the back: its left lat
  await page.mouse.click(box.x + box.width * 0.33, box.y + box.height * 0.32);
  assert.equal(await page.locator('.tr-h h1').textContent(), 'Lats');
});

test('the finer muscles can be tapped on the body, also the ones under the traps, and aren’t named as missed', async () => {
  await open(trained()); await openTraining(); await page.locator('[data-act="trTab"][data-p="muscles"]').click();
  assert.doesNotMatch(await page.locator('.tr-missed').textContent(), /tibialis|serratus|neck|hip flexors/i);
  for (const [side, x, y, name] of [[0, 0.355, 0.81, 'Tibialis'], [0, 0.315, 0.285, 'Serratus'], [0, 0.454, 0.157, 'Front of neck'], [1, 0.448, 0.219, 'Rhomboids'], [1, 0.155, 0.41, 'Forearm extensors']]) {
    const box = await page.locator('.tr-map .fig').nth(side).boundingBox(); await page.mouse.click(box.x + box.width * x, box.y + box.height * y);
    assert.equal(await page.locator('.tr-h h1').textContent(), name); assert.ok(await page.locator('.tr-b .tr-row').count() > 1, name); await page.locator('[data-act="trBack"]').click();
  }
});

test('Training shows the front and the back when a routine has main muscles on both, else one side', async () => {
  const at = async (...ids) => {
    await put((s, exs) => { s.routines = [{ id: 'r1', name: 'Workout A', exs }]; }, ids.map((ex) => ({ ex, sets: 2, rest: 120, note: '' })));
    await reopen(); await openTraining();
    return page.locator('.tr-body .fig').evaluateAll((l) => l.map((f) => f.querySelector('use').getAttribute('href')));
  };
  await open(trained());
  const both = ['#fg-front', '#fg-back'];
  for (const [ids, sides] of [[['ex-0596', SQUAT, LAT], both], [['ex-0596', LAT], both], [[SQUAT], both], [[LAT, RDL], ['#fg-back']], [['ex-0596'], ['#fg-front']]]) {
    assert.deepEqual(await at(...ids), sides, ids.join());
    const boxes = await page.locator('.tr-body .fig').evaluateAll((l) => l.map((f) => { const r = f.getBoundingClientRect(); return [Math.round(r.left), Math.round(r.right), Math.round(r.top)]; }));
    assert.ok(boxes[0][0] >= 0 && boxes.at(-1)[1] <= page.viewportSize().width, 'it fits');
    if (sides === both) assert.ok(boxes[0][1] <= boxes[1][0] + 1 && boxes[0][2] === boxes[1][2], 'side by side');
  }
});

test('the muscles of a listed exercise can be changed, seen on the figure, and put back', async () => {
  await open(trained());
  await openTraining(); await act('trRoutine', '.tr-btn2').click(); await act('trPick').click();
  await page.locator('#trQ').fill('squat'); await act('trGuide').first().click();
  const name = await page.locator('.tr-h h1').textContent();
  await act('trEdit').click();
  const calves = page.locator('.tr-parts [data-id="calves"], .tr-parts [data-id="gastrocnemius"]').first();
  const part = await calves.count() ? calves : page.locator('.tr-parts button').last();
  const id = await part.getAttribute('data-id'), lit = () => page.locator(`.figs use[href="#fg-${id}"]`).first().getAttribute('class');
  while (await lit() !== 'fg-main') await part.click();
  await act('trSaveEx').click(); await said('Saved');
  assert.equal(await lit(), 'fg-main');
  assert.equal(Object.keys((await stored()).exEdits).length, 1);
  await act('trEdit').click(); await page.getByRole('button', { name: 'Back to the original' }).click();
  assert.deepEqual((await stored()).exEdits, {});
  assert.equal(await page.locator('.tr-h h1').textContent(), name);
  // One that is not on the list, from what was searched.
  const lat = page.locator('.tr-parts [data-id="lats"]');
  await act('trBack').click(); await page.locator('#trQ').fill('Zzyx press'); await page.getByRole('button', { name: 'Create it' }).click();
  assert.equal(await page.locator('#trEx').inputValue(), 'Zzyx press');
  await act('trSaveEx').click(); await said('Pick at least one main muscle');
  // Its muscles can come from another one, without losing what is typed.
  await act('trKit', '[data-v="Cable"]').click();
  await act('trCopyFrom').click(); await page.locator('#trQ').fill('lat pulldown');
  await act('trCopyPick', `[data-id="${LAT}"]`).click(); await said('Muscles copied from Lat pulldown');
  assert.equal(await page.locator('#trEx').inputValue(), 'Zzyx press');
  assert.equal(await lat.getAttribute('class'), 'main');
  await page.locator('#toast button').click(); assert.equal(await lat.getAttribute('class'), '');
  await act('trCopyFrom').click(); await page.locator('#trQ').fill('lat pulldown'); await act('trCopyPick', `[data-id="${LAT}"]`).click();
  await act('trSaveEx').click();
  const [own] = (await stored()).exOwn; assert.deepEqual([own.name, own.kit, own.main, own.help.length], ['Zzyx press', 'Cable', ['lats'], 4]);
  await page.getByRole('button', { name: 'Add 1 exercise' }).click();
  await page.locator('.tr-re', { hasText: 'Zzyx press' }).waitFor();
});

test('the logbook has a line for each day, and a name opens the lift', async () => {
  await open(trained());
  await openTraining(); await page.getByRole('button', { name: 'Start workout' }).click();
  for (const [a, b] of [[0, 0], [0, 1]]) await tickSet(a, b);
  await act('trFinish').click(); await act('trSave').click(); await said('Workout saved');
  await act('trTab', '[data-p="book"]').click();
  await routine('r1');
  assert.deepEqual(await daysOf('Lat pulldown'), ['50 × 10, 8', '50 × 10, 8 Best', '47.5 × 10, 9']); // the latest first, and today is the same weight and reps
  assert.match(await inBook('Lat pulldown').locator('.tr-gain').textContent(), /^\+2\.5 kg since /); assert.equal(await inBook('Romanian deadlift').locator('.tr-gain').count(), 0); // done once
  assert.deepEqual(await daysOf('Romanian deadlift'), ['skipped', '90 × 8, 7 Best']); // not part of the day two weeks ago
  await act('trLift', `[data-id="${LAT}"]`).click();
  const big = (t) => page.locator('#trNow p').first().filter({ hasText: t }).waitFor(), chart = await page.locator('#trChart .an-plot').boundingBox(); await big(/^50kg$/);
  await page.mouse.move(chart.x + 20, chart.y + 60); await page.mouse.down(); await big(/^47\.5kg$/); await page.mouse.up(); await page.mouse.move(5, 5); await big(/^50kg$/); // only while it is held
  await act('trLiftBy', '[data-v="all"]').click(); await big(/^900kg$/); assert.equal(await act('trLiftSpan').count(), 0, 'no dates in the first month');
  await act('trBack').click();
  await act('trLift', `[data-id="${RDL}"]`).click(); assert.equal(await page.locator('#trChart').count(), 0); await page.locator('#trNow', { hasText: 'First workout' }).waitFor(); // once: no line yet
  await act('trBack').click();
  // The spreadsheet has a line for every set.
  await act('trExport').click();
  const [file] = await Promise.all([page.waitForEvent('download'), act('trCsv').click()]);
  const text = await (await import('node:fs/promises')).readFile(await file.path(), 'utf8');
  assert.equal(text.trim().split('\n').length, 1 + 2 + 4 + 3 + 2);
});

test('an extra exercise is only on its own day in the logbook, and the best is marked, also when it is further back', async () => {
  const data = trained(), day = (n, w, more = []) => { data.workouts[key(n)] = [{ id: `d${n}`, routine: 'r1', name: 'Back day', secs: 60, note: '', exs: [{ ex: LAT, name: 'Lat pulldown', note: '', sets: sets(w, 10) }, ...more] }]; };
  data.workouts = {}; day(28, 50); day(21, 52.5, [{ ex: SQUAT, name: 'Squat', note: '', sets: sets(60, 5) }]); day(14, 55); day(7, 52.5); day(2, 57.5);
  await open(data); await openTraining(); await act('trTab', '[data-p="book"]').click();
  assert.deepEqual(await daysOf('Lat pulldown'), ['57.5 × 10 Best', '52.5 × 10', '55 × 10', '52.5 × 10']); assert.equal(await act('trCell', '.tr-far').count(), 0);
  assert.match(await inBook('Squat').innerText(), /Added that day/); assert.deepEqual(await daysOf('Squat'), ['60 × 5 Best']);
  await act('trOlder').first().click(); assert.ok((await daysOf('Lat pulldown')).every((x) => !/Best/.test(x))); // it doesn't move to an older page
  const far = act('trCell', '.tr-far').first(); assert.match(await far.innerText(), /^Best\s*57\.5 × 10, \d/); await far.click(); assert.match(await page.locator('.sheet').innerText(), /57\.5/);
});

test('the logbook and the muscles are tabs of a running workout, and Back goes where it was opened', async () => {
  await page.setViewportSize({ width: 320, height: 568 });
  const data = trained(); data.routines[0].exs[0].rest = 1; data.routines[0].exs[1].rest = 180;
  await open(data); await page.locator('.th-go').click();
  for (const home of [true, false]) {
    if (home) await act('trLog').click(); else { await openTraining(); await page.getByRole('button', { name: 'Continue workout' }).click(); }
    await page.locator('.tr-p-log').waitFor(); assert.deepEqual(await trMisfits(), []);
    if (home) { await act('trOpenEx', '[data-a="1"]').click(); await tickSet(1, 0); await page.locator('.tr-bar').waitFor(); }
    for (const p of ['book', 'muscles', 'book']) {
      await act('trTab', `[data-p="${p}"]`).click(); await page.locator(`.tr-p-${p} .tr-lh [data-clock]`).waitFor();
      assert.deepEqual(await trMisfits(), []); assert.equal(await page.locator('.nav').count(), 0); assert.equal(await page.locator('.tr-bar').count(), 1); // the rest goes on
    }
    assert.equal(await page.locator('.tr-which > b').textContent(), 'Back day'); // what is being done now
    await act('trCell').first().click(); await act('trPast').click(); await act('trBack').click(); await act('trTab', '[data-p="log"]').click(); await page.locator('.tr-p-log').waitFor();
    await act('trTab', '[data-p="book"]').click(); await act('trBack').click();
    await page.locator(home ? '.view-home' : '.tr-p-home').waitFor();
  }
  await page.getByRole('button', { name: 'Continue workout' }).click(); await act('trTab', '[data-p="book"]').click(); await act('trFinish').click();
  await act('trSave').click(); await page.getByText('Change Back day').click(); await onlyToday().click(); await said('Workout saved');
  assert.deepEqual((await stored()).routines[0].exs.map((e) => e.sets), [2, 1]); // one was ticked, the other exercise was not started
});

// Two cycles: one that ended ten days ago with the older workout, and one going on now.
const cycled = () => { const data = trained({ trainCycles: [{ id: 'c2', name: 'Winter <b>strength</b>', start: key(9), end: key(-46) }, { id: 'c1', name: 'Autumn', start: key(37), end: key(10) }] }); const w = data.workouts[key(7)][0]; w.note = 'Slept badly'; w.exs[0].note = 'Straps slipped'; return data; };
const toBook = async () => { await openTraining(); await page.locator('.tr-tabs [data-p="book"]').click(); };
const title = () => page.locator('.tr-title h2').textContent();

test('the logbook opens on the training cycle of today, and its name switches to another or to all', async () => {
  await open(cycled()); await toBook();
  const lat = async () => (await daysOf('Lat pulldown')).map((x) => x.split(' ')[0]);
  assert.equal(await title(), 'Winter <b>strength</b>'); assert.match(await page.locator('.tr-sub').textContent(), /^Week 2 of 8, until /);
  await routine('r1'); assert.deepEqual(await lat(), ['50']);
  await act('trCycles').click(); assert.match(await page.locator('.cy-row').first().innerText(), /Now, week 2 of 8\. 2 workouts/);
  await act('trCycle', '[data-id="c1"]').click(); assert.equal(await title(), 'Autumn'); assert.deepEqual(await lat(), ['47.5']); assert.equal(await inBook('Lat pulldown').locator('.tr-ln .tr-best').count(), 1); // the best of that cycle
  await act('trCycles').click(); await act('trCycle', '[data-id="all"]').click(); assert.equal(await title(), 'All workouts'); await routine('r1'); assert.deepEqual(await lat(), ['50', '47.5']);
});

test('in a cycle the gain counts from its first workout, also when that is off the screen', async () => {
  const data = trained({ trainCycles: [{ id: 'c1', name: 'Base', start: key(40), end: null }] }), w = data.workouts[key(14)][0]; data.workouts = {};
  [[45, 60], [38, 40], [30, 42.5], [22, 45], [14, 47.5], [7, 50], [1, 50]].forEach(([n, kg]) => { data.workouts[key(n)] = [{ ...w, id: `g${n}`, exs: [{ ex: LAT, name: 'Lat pulldown', note: '', sets: sets(kg, 10) }] }]; });
  await page.setViewportSize({ width: 320, height: 568 }); await open(data); await toBook();
  const gained = () => page.locator('.tr-gain').textContent(), up = () => page.locator('.tr-gain b').evaluate((e) => e.classList.contains('up'));
  assert.match(await gained(), /^\+10 kg since /); assert.equal(await up(), true); assert.deepEqual(await trMisfits(), []); await act('trOlder').first().click(); assert.match(await gained(), /^\+10 kg since /);
  await act('trCycles').click(); await act('trCycle', '[data-id="all"]').click(); assert.match(await gained(), /^\+5 kg since /); // the ones on the page
  await act('trOlder').first().click(); assert.match(await gained(), /^−15 kg since /); assert.equal(await up(), false);
});

test('the Gym page offers a training cycle under the routines, then has it beside This week, also with a long name', async () => {
  await page.setViewportSize({ width: 320, height: 568 }); await open(trained()); await openTraining();
  const now = page.locator('.tr-cy'), offer = page.locator('.tr-cy-new');
  assert.equal(await now.count(), 0); assert.ok((await offer.boundingBox()).y > (await page.locator('.tr-rt').last().boundingBox()).y); assert.equal(await page.locator('.tr-rt .fig').count(), await page.locator('.tr-rt').count());
  assert.deepEqual(await trMisfits(), []);
  await act('trCycleNew').click(); await page.locator('#cyName').fill('Winter <b>strength</b> and powerlifting'); await act('trCycleSave').click(); await said('Saved');
  assert.equal(await offer.count(), 0); assert.equal(await now.locator('b').textContent(), 'Winter <b>strength</b> and powerlifting'); assert.equal(await now.locator('.tr-s').textContent(), 'Week 1 of 8');
  assert.ok((await now.boundingBox()).height >= 44); assert.equal(await now.locator('b').evaluate((e) => e.scrollWidth > e.clientWidth && e.offsetHeight < 24), true, 'cut on one line'); assert.deepEqual(await tooWide(), []);
  await act('trWeek', '[aria-label="Previous week"]').click(); assert.equal(await now.count(), 0); await act('trWeek', '[aria-label="Next week"]').click(); // only beside the week it is about
  await now.click(); assert.equal(await title(), 'Winter <b>strength</b> and powerlifting'); assert.equal(await offer.count(), 0);
});

test('the Gym page has a line to every training cycle, also when all of them are over', async () => {
  const data = cycled(); data.trainCycles = [{ id: 'c2', name: 'Winter', start: key(30), end: key(3) }, { id: 'c1', name: 'Autumn', start: key(60), end: key(31) }];
  await page.setViewportSize({ width: 320, height: 568 }); await open(data); await openTraining();
  const all = page.locator('.tr-cys');
  assert.match(await all.innerText(), /Training cycles\s*2 so far/); assert.equal(await page.locator('.tr-cy-new').count(), 0); assert.equal(await page.locator('.tr-cy').count(), 0);
  assert.ok((await all.boundingBox()).height >= 44); assert.deepEqual(await trMisfits(), []); assert.deepEqual(await tooWide(), []);
  await all.click(); assert.equal(await page.locator('.cy-row').count(), 3); await act('trBack').click(); await all.waitFor(); // and back
  await all.click(); await act('trCycle', '[data-id="c1"]').click(); assert.equal(await title(), 'Autumn'); // one of them opens the logbook on it
  await page.locator('.tr-tabs [data-p="home"]').click(); await all.click(); await act('trCycleNew').click(); await page.locator('#cyName').fill('Spring'); await act('trCycleSave').click(); await said('Saved');
  assert.match(await all.innerText(), /3 so far/); assert.equal(await page.locator('.tr-cy b').textContent(), 'Spring');
});

test('the next workout has the training cycle of today beside its title, which opens the logbook', async () => {
  const name = 'Winter <b>strength</b> and powerlifting', card = page.locator('.th'), line = card.locator('.th-cy'), high = async () => (await card.boundingBox()).height;
  await page.setViewportSize({ width: 320, height: 568 }); await open(trained()); await card.waitFor(); assert.equal(await line.count(), 0); const before = await high();
  await put((s, c) => { s.trainCycles = [c]; }, { id: 'c1', name, start: key(9), end: key(-46) }); await open(); await line.waitFor();
  assert.equal(await line.locator('span').textContent(), 'week 2 of 8'); assert.ok((await line.boundingBox()).height >= 44); assert.ok(Math.abs(await high() - before) < 1, 'no higher'); assert.ok(await line.locator('b').isHidden(), 'no room for its name');
  await page.setViewportSize({ width: 390, height: 844 }); assert.equal(await line.locator('b').textContent(), `${name},`);
  assert.equal(await line.locator('b').evaluate((e) => e.scrollWidth > e.clientWidth), true, 'cut'); assert.deepEqual(await tooWide(), []);
  await line.click(); assert.equal(await title(), name);
});

test('a number in the logbook opens its sets and notes, and the note can be changed there', async () => {
  await open(cycled()); await toBook(); await routine('r1');
  const cell = (ex) => page.locator(`.tr-ln[data-ex="${ex}"]`), sheet = page.locator('.sheet');
  assert.equal(await cell(LAT).locator('.tr-dot').count(), 1); assert.match(await cell(LAT).getAttribute('aria-label'), /50 kg × 10, 8, your best, has a note/);
  await cell(LAT).click(); assert.match(await sheet.innerText(), /50\s*kg\s*10 reps[\s\S]*8 reps[\s\S]*Straps slipped[\s\S]*About the whole workout\s*Slept badly/);
  await sheet.evaluate((e) => Promise.all(e.getAnimations().map((x) => x.finished))); assert.deepEqual(await trMisfits(), []);
  await act('trCellNote').click(); await sheet.locator('textarea').fill('Chalk <i>next</i> time'); await sheet.getByRole('button', { name: 'Save' }).click();
  await sheet.getByText('Chalk <i>next</i> time').waitFor(); assert.equal((await stored()).workouts[key(7)][0].exs[0].note, 'Chalk <i>next</i> time');
  await act('trPast').last().click(); await page.locator('.tr-p-session').waitFor(); assert.equal(await sheet.count(), 0); await act('trBack').click();
  await act('trView', '[data-v="days"]').click();
  assert.deepEqual(await page.locator('.tr-days h2').allTextContents(), ['Week 2', 'Week 1']); assert.match(await page.locator('.tr-days').last().innerText(), /Back day\s*58 min\s*Slept badly\s*Lat pulldown\s*50 × 10, 8\s*Chalk <i>next<\/i> time\s*Romanian deadlift\s*90 × 8, 7/);
  await page.locator('.tr-days button').last().click(); await page.locator('.tr-p-session').waitFor(); await act('trBack').click(); await page.locator('.tr-days').first().waitFor(); // back to the same view
});

test('a training cycle lasts some weeks, until a date or without an end, and can be changed and deleted', async () => {
  const cycles = async () => (await stored()).trainCycles.map((c) => [c.name, c.start, c.end]), day = (k) => page.locator(`[data-cy-day="${k}"]`);
  await page.setViewportSize({ width: 320, height: 568 }); await open(trained()); await toBook(); assert.equal(await title(), 'All workouts');
  const make = async () => { if (await act('trCycles').count()) await act('trCycles').click(); await act('trCycleNew').click(); }; // the first one is made straight from the logbook
  await make(); await act('trCycleSave').click(); await said('Give it a name'); await page.locator('#cyName').fill('Base');
  assert.deepEqual(await trMisfits(), []);
  await day('start').fill(key(20)); await act('trCycleLen', '[data-n="1"]').click(); assert.equal(await page.locator('[data-cy="len"]').textContent(), '9 weeks');
  assert.match(await page.locator('[data-cy="has"]').textContent(), /3 so far/);
  await act('trCycleKind', '[data-v="open"]').click(); assert.deepEqual(await trMisfits(), []); await act('trCycleSave').click(); await said('Saved');
  assert.equal(await title(), 'Base'); assert.deepEqual(await cycles(), [['Base', key(20), null]]); assert.match(await page.locator('.tr-sub').textContent(), /^Week 3, since /);
  // The next one ends it. This one lasts until a date, and never ends before it starts.
  await make(); await page.locator('#cyName').fill('Peak'); await day('start').fill(key(8)); await act('trCycleKind', '[data-v="date"]').click(); assert.deepEqual(await trMisfits(), []);
  await day('end').fill(key(9)); assert.equal(await day('end').inputValue(), key(8)); await day('end').fill(key(-3)); assert.equal(await page.locator('[data-cy="also"]').textContent(), '1 week and 5 days');
  await act('trCycleSave').click(); await said('Base now ends'); assert.deepEqual(await cycles(), [['Peak', key(8), key(-3)], ['Base', key(20), key(9)]]);
  await act('trCycles').click(); await act('trCycleEdit').first().click(); assert.equal(await act('trCycleKind', '[aria-pressed="true"]').textContent(), 'Until a date');
  await page.locator('#cyName').fill('Taper'); await act('trCycleSave').click(); await page.locator('.cy-row', { hasText: 'Taper' }).waitFor();
  await act('trCycleEdit').first().click(); await act('trCycleDel').click(); await said('Its workouts stay'); assert.equal((await cycles()).length, 1); assert.equal(Object.keys((await stored()).workouts).length, 3);
  await page.locator('#toast button').click(); assert.equal((await cycles()).length, 2);
});

test('an exercise in a routine is swiped away as a food is, in a slim pill, and Undo puts it back', async () => {
  await open(trained()); await openTraining(); await act('trRoutine', '.tr-btn2').click();
  const exs = async () => (await stored()).routines[0].exs.map((e) => e.ex);
  await page.locator('.tr-re').first().scrollIntoViewIfNeeded();
  await swipe(300, 250, { on: '.tr-re' }); assert.deepEqual(await exs(), [LAT, RDL], 'a short one goes back'); assert.equal(await page.locator('.sheet').count(), 0);
  await swipe(300, 60, { on: '.tr-re', hold: true }); assert.equal(await page.locator('.tr-resw .fi-rev').first().evaluate((e) => e.offsetHeight), 32); await page.evaluate(() => document.querySelector('.tr-re').dispatchEvent(new PointerEvent('pointercancel', { bubbles: true, pointerId: 7 })));
  await swipe(300, 60, { on: '.tr-re' }); await said('Lat pulldown removed'); assert.deepEqual(await exs(), [RDL]); assert.equal(await page.locator('.tr-p-routine').count(), 1);
  await page.locator('#toast button').click(); assert.deepEqual(await exs(), [LAT, RDL]);
});

// One of your own, in Back day and not in Legs.
const withOwn = () => { const d = trained({ exOwn: [{ id: 'own-1', name: 'Zzyx pull', kit: 'Cable', main: ['lats'], help: [], count: 'wr' }] }); d.routines[0].exs.push({ ex: 'own-1', sets: 2, rest: 60, note: '' }); return d; };
test('your own exercise is swiped away on the list, one from the list is not, and Undo puts it back everywhere', async () => {
  await open(withOwn()); await openTraining(); await act('trRoutine', '.tr-btn2').click(); await act('trPick').click();
  const has = async () => { const s = await stored(); return [s.exOwn.length, s.routines[0].exs.length]; }, row = page.locator('.tr-pk', { hasText: 'Zzyx pull' });
  assert.match(await row.textContent(), /Yours\. /); assert.equal(await page.locator('.tr-pk', { hasText: 'Yours.' }).count(), 1); assert.equal(await page.locator('.tr-pkl .fi-sw').count(), 1);
  const at = '.tr-pk[data-own]';
  await swipe(300, 250, { on: at }); assert.deepEqual(await has(), [1, 3], 'a short one goes back');
  await swipe(300, 60, { on: at, hold: true }); assert.equal(await page.locator('.tr-pkl .fi-rev').evaluate((e) => e.offsetHeight), 32); await page.evaluate((q) => document.querySelector(q).dispatchEvent(new PointerEvent('pointercancel', { bubbles: true, pointerId: 7 })), at);
  await swipe(300, 60, { on: '.tr-pk:not([data-own])' }); assert.deepEqual(await has(), [1, 3]); assert.equal(await page.locator('#toast.on').count(), 0);
  await swipe(300, 60, { on: at }); await said('Zzyx pull deleted'); assert.deepEqual(await has(), [0, 2]); assert.equal(await page.locator('.tr-p-pick').count(), 1, 'the list stays open'); assert.equal(await row.count(), 0);
  await page.locator('#toast button').click(); assert.deepEqual(await has(), [1, 3]); await row.waitFor();
});
test('your own exercise is deleted from its sheet in a routine, which one from the list does not offer', async () => {
  await open(withOwn()); await openTraining(); await act('trRoutine', '.tr-btn2').click();
  await act('trReEdit', '[data-i="0"]').click(); await act('trRemove').waitFor(); assert.equal(await act('trDelEx').count(), 0); await page.locator('.sheet .tr-x').click();
  await act('trReEdit', '[data-i="2"]').click(); await act('trDelEx').click(); await said('Zzyx pull deleted');
  assert.equal(await page.locator('#sheets.on').count(), 0); assert.equal(await page.locator('.tr-p-routine .tr-re').count(), 2); assert.equal((await stored()).exOwn.length, 0);
  await page.locator('#toast button').click(); assert.equal(await page.locator('.tr-p-routine .tr-re').count(), 3);
});
test('while swapping, your own can only be swiped away when it is not in that routine', async () => {
  await open(withOwn()); await openTraining(); await act('trRoutine', '.tr-btn2').click();
  await act('trReEdit', '[data-i="2"]').click(); await act('trReSwap').click(); await page.locator('#trQ').fill('zzyx'); await page.locator('.tr-pk', { hasText: 'Already in' }).waitFor(); assert.equal(await page.locator('.tr-pkl .fi-sw').count(), 0);
});

// The iOS app and the Home Screen: kaeji has the edge of the screen for itself.
const onHomeScreen = () => context.addInitScript(() => Object.defineProperty(navigator, 'standalone', { configurable: true, value: true }));
const trPage = () => page.evaluate(() => /tr-p-(\w+)/.exec(document.querySelector('#app main').className)?.[1] || document.querySelector('#app main').className);
test('from the left edge every page with an arrow is swiped back, with the one before it underneath', async () => {
  await onHomeScreen(); await open(withOwn()); await openTraining(); await act('trRoutine', '.tr-btn2').click();
  await page.evaluate(() => window.scrollTo(0, 120)); const y = await page.evaluate(() => scrollY); assert.ok(y > 0);
  await act('trPick').click(); await act('trGuide').first().click(); assert.equal(await trPage(), 'guide');
  await swipe(120, 330); assert.equal(await trPage(), 'guide', 'only from the edge'); await swipe(8, 60, { ms: 400 }); assert.equal(await trPage(), 'guide', 'short and slow: it stays');
  await swipe(8, 200, { dy: 300 }); assert.equal(await trPage(), 'guide', 'up and down is scrolling');
  await swipe(8, 300); assert.equal(await trPage(), 'pick');
  const foot = () => page.locator('#app .tr-foot').evaluate((e) => { const r = e.getBoundingClientRect(); return [r.left, r.top, r.width, r.height].map(Math.round); }), still = await foot();
  await swipe(8, 208, { hold: true });
  const [x, ...rest] = await foot(); assert.deepEqual([x, ...rest], [still[0] + 192, ...still.slice(1)], 'the button at the bottom comes along');
  const under = await page.evaluate(() => { const u = document.querySelector('.bk-under'); return [!!u.querySelector('.tr-p-routine'), u.querySelector('.bk-in').scrollTop, u.querySelectorAll('.tr-re').length]; }); assert.deepEqual(under, [true, y, 3]);
  await page.evaluate(() => document.dispatchEvent(new PointerEvent('pointercancel', { pointerId: 7, isPrimary: true }))); await settled();
  assert.equal(await trPage(), 'pick'); assert.deepEqual(await foot(), still); assert.equal(await page.evaluate(() => document.documentElement.classList.contains('bk') || document.querySelector('#app').style.translate), '');
  await swipe(8, 300); assert.deepEqual([await trPage(), await page.evaluate(() => scrollY)], ['routine', y]);
  await swipe(8, 300); assert.equal(await trPage(), 'home'); await page.locator('.pgt').waitFor();
  await page.locator('header').getByRole('button', { name: 'Settings' }).click(); await swipe(8, 300); assert.match(await trPage(), /view-home/); assert.equal(await page.locator('.nav').count(), 1);
});
test('swiped back from a changed form it asks first, and an empty new routine is gone', async () => {
  await onHomeScreen(); await open(withOwn()); await openTraining(); await act('trRoutine', '.tr-btn2').click();
  await act('trReEdit', '[data-i="2"]').click(); await act('trReInfo').click(); await page.locator('#trEx').fill('Other name');
  let asked = 0, yes = false; page.on('dialog', (d) => { asked++; return yes ? d.accept() : d.dismiss(); });
  await swipe(8, 300); assert.deepEqual([asked, await trPage(), await page.locator('#trEx').inputValue()], [1, 'edit', 'Other name']);
  yes = true; await swipe(8, 300); assert.deepEqual([asked, await trPage(), (await stored()).exOwn[0].name], [2, 'routine', 'Zzyx pull']);
  await swipe(8, 300); await act('trNew').first().click(); assert.equal(await trPage(), 'routine'); await swipe(8, 200, { hold: true });
  assert.equal(await page.locator('.bk-under', { hasText: 'Untitled' }).count(), 0); await page.evaluate(() => document.dispatchEvent(new PointerEvent('pointerup', { pointerId: 7, isPrimary: true, clientX: 300 }))); await settled();
  assert.deepEqual([await trPage(), (await stored()).routines.length], ['home', 2]);
});
test('a running workout is swiped back and goes on, and in Safari the edge stays Safari’s', async () => {
  await open(trained()); await openTraining(); await act('trRoutine', '.tr-btn2').click(); await swipe(8, 300); assert.equal(await trPage(), 'routine');
  await page.evaluate(() => Object.defineProperty(navigator, 'standalone', { configurable: true, value: true }));
  await act('trStart').click(); assert.equal(await trPage(), 'log'); await swipe(8, 300); assert.equal(await trPage(), 'routine'); assert.ok((await stored()).live);
  await act('trBack').click(); await act('trTab', '[data-p="book"]').click(); await act('trLift', `[data-id="${LAT}"]`).click(); await page.locator('#trChart svg').first().waitFor();
  await act('trGuide').first().click(); await swipe(8, 200, { hold: true }); assert.ok(await page.locator('.bk-under #trChart svg').count(), 'its chart is drawn underneath');
  await page.evaluate(() => document.dispatchEvent(new PointerEvent('pointerup', { pointerId: 7, isPrimary: true, clientX: 300 }))); await settled(); assert.equal(await trPage(), 'lift'); await page.locator('#app #trChart svg').first().waitFor();
});

const FACE = 'KAEJI EXERCISE\nName: Face pull\nMain: Rear delts, Middle traps\nHelping: Rhomboids, Diaphragm\nWith: Cable\nCount: Weight and reps\nMain words: pull a rope to my face\nHelping words: elbows high';
const clipboard = (text) => page.evaluate((t) => { window.clip = t; Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async (x) => { window.clip = x; }, readText: async () => { if (window.clip == null) throw new Error('refused'); return window.clip; } } }); }, text);
const toCreate = async () => { await openTraining(); await act('trRoutine', '.tr-btn2').click(); await act('trPick').click(); };

test('your own exercise starts with its name, and your own AI can fill in the muscles', async () => {
  await open(trained()); await clipboard(''); await toCreate();
  await page.getByRole('button', { name: 'Create', exact: true }).click();
  assert.equal(await page.locator('.tr-h h1').textContent(), 'Create exercise'); assert.deepEqual(await page.locator('.tr-b > .tr-lab').allTextContents(), ['Name', 'Done with', 'What you count', 'How do you do it?', 'Muscles', 'The weight you enter is']);
  await page.locator('#trEx').fill('Rope to face'); await act('trKit', '[data-v="Dumbbells"]').click(); await act('trPer', '[data-v="side"]').click();
  await act('trAskAI').click(); const copies = page.locator('.say-btns');
  assert.match(await page.locator('#trSay').getAttribute('placeholder'), /^For example: /); assert.equal(await page.locator('#trSay').inputValue(), ''); assert.ok(await copies.evaluate((e) => e.inert), 'the example can’t be sent');
  assert.ok(await page.locator('#trSay').evaluate((e) => e.scrollHeight <= e.clientHeight + 1), 'the whole example shows');
  await page.locator('#trSay').fill('Standing at the cable, I pull a rope to my face with my elbows high.'); assert.ok(!await copies.evaluate((e) => e.inert));
  assert.equal(await act('trSayGo').getAttribute('href'), 'https://chatgpt.com/'); assert.deepEqual(await trMisfits(), []);
  await act('trSayAI', '[data-v="other"]').click(); assert.equal(await act('trSayGo').count(), 0); await act('trSayAI', '[data-v="claude"]').click();
  await act('trSayCopy').click(); await said('Copied');
  assert.match(await page.evaluate(() => window.clip), /I pull a rope to my face[^]*I call it "Rope to face"[^]*Rear delts[^]*KAEJI EXERCISE/);
  await act('trSayPaste').click(); await page.getByRole('alert').filter({ hasText: 'Kaeji’s own prompt. Copy the reply Claude' }).waitFor();
  // iOS closed kaeji meanwhile: it comes back to the same place, with the form and the routine behind it.
  await reopen(); await clipboard(`It is a face pull.\n\n${FACE}`); await act('trSayPaste').click();
  await said('Kaeji doesn’t have Diaphragm'); await page.locator('.tr-sum', { hasText: 'Rear delts, middle traps. Helped by rhomboids.' }).waitFor();
  assert.equal(await page.locator('#trEx').inputValue(), 'Rope to face', 'your name stays'); assert.match(await act('trPer', '[aria-pressed="true"]').textContent(), /^One, each side/); assert.deepEqual(await trMisfits(), []);
  await act('trSaveEx').click(); await page.getByRole('button', { name: 'Add 1 exercise' }).click(); await page.locator('.tr-re', { hasText: 'Rope to face' }).waitFor();
  const s = await stored(), [own] = s.exOwn; assert.deepEqual([own.name, own.kit, own.main, own.help, own.count], ['Rope to face', 'Dumbbells', ['rear-delts', 'mid-traps'], ['rhomboids'], 'side']);
  assert.equal(s.routines[0].exs.at(-1).ex, own.id); assert.equal(s.ui.exAsk, undefined);
});

test('a reply can be pasted by hand on a small screen, and the words changed', async () => {
  await page.setViewportSize({ width: 320, height: 568 });
  await open(trained()); await clipboard(''); await toCreate(); await page.locator('#trQ').fill('zzyx pull'); await page.getByRole('button', { name: 'Create it' }).click();
  assert.equal(await page.locator('#trEx').inputValue(), 'zzyx pull'); await page.locator('#trEx').fill(''); await act('trAskAI').click(); assert.deepEqual(await trMisfits(), []);
  await page.locator('#trSay').fill('Standing at the cable, I pull a rope to my face.'); assert.deepEqual(await trMisfits(), []);
  await page.evaluate(() => document.addEventListener('click', (e) => { if (e.target.closest('a')) e.preventDefault(); })); // don't really open it
  await act('trSayGo').click(); await act('trSayPaste').waitFor(); assert.doesNotMatch(await page.evaluate(() => window.clip), /I call it/);
  await act('trBack').click(); assert.match(await page.locator('#trSay').inputValue(), /^Standing/); // back to the words
  await act('trSayCopy').click(); await clipboard(null); await act('trSayPaste').click(); await page.locator('#trReply').fill('hello'); await page.getByRole('alert').waitFor(); assert.deepEqual(await trMisfits(), []);
  await page.locator('#trReply').fill(FACE); await page.locator('.tr-sum', { hasText: 'Rear delts' }).waitFor(); assert.equal(await page.locator('#trEx').inputValue(), 'Face pull', 'without a name, it gets the one in the reply'); assert.deepEqual(await trMisfits(), []);
  await page.locator('.tr-parts [data-id="lats"]').click(); await act('trSaveEx').click();
  await page.getByRole('button', { name: 'Add 1 exercise' }).waitFor(); assert.deepEqual((await stored()).exOwn[0].main, ['rear-delts', 'mid-traps', 'lats']);
  await act('trBack').click(); await page.locator('.tr-re').first().waitFor();
});

test('other equipment can be named, for your own exercise and for one from the list', async () => {
  await page.setViewportSize({ width: 320, height: 568 }); const kit = page.locator('#trKitName'), long = '<b>Sandbag</b> of sixty kilos';
  await open(trained()); await toCreate(); await page.locator('#trQ').fill('zzyx push'); await page.getByRole('button', { name: 'Create it' }).click();
  assert.equal(await kit.count(), 0); await act('trKit', '[data-v="Other"]').click(); assert.match(await kit.getAttribute('placeholder'), /^What is it/); assert.deepEqual(await trMisfits(), []);
  await kit.fill(long); await act('trWay', '[data-v="1"]').click(); await act('trKit', '[data-v="Other"]').click(); assert.equal(await kit.inputValue(), long, 'it stays while the rest is chosen');
  await page.locator('.tr-parts [data-id="lats"]').click(); await act('trSaveEx').click(); assert.match(await page.locator('.tr-pk', { hasText: 'zzyx push' }).textContent(), /<b>Sandbag<\/b> of sixty kilos, lats/); assert.deepEqual(await trMisfits(), []);
  await page.locator('#trQ').fill('sandbag of sixty'); await page.locator('.tr-pk', { hasText: 'zzyx push' }).waitFor();
  const [own] = (await stored()).exOwn; assert.deepEqual([own.kit, own.sided], [long, true]);
  await page.getByRole('button', { name: 'Muscles for zzyx push' }).click(); assert.deepEqual(await trMisfits(), []); await act('trEdit').click(); assert.equal(await kit.inputValue(), long); await act('trKit', '[data-v="Cable"]').click(); assert.equal(await kit.count(), 0); await act('trSaveEx').click(); assert.equal((await stored()).exOwn[0].kit, 'Cable');
  await act('trBack').click(); await act('trBack').click(); await act('trReEdit').first().click(); await act('trReInfo').click(); const id = (await stored()).routines[0].exs[0].ex;
  await act('trKit', '[data-v="Other"]').click(); await kit.fill('Rings'); await act('trSaveEx').click(); await said('Saved'); assert.equal((await stored()).exEdits[id].kit, 'Rings');
  await page.getByRole('button', { name: 'Start workout' }).click(); await page.locator('.tr-ex.open', { hasText: 'Rings' }).waitFor(); assert.deepEqual(await trMisfits(), []);
});

// What doesn't fit, once a sheet has come up.
const placed = async () => { await page.evaluate(() => Promise.all(document.getAnimations().filter((a) => a.effect.getComputedTiming().iterations !== Infinity).map((a) => a.finished.catch(() => {})))); return trMisfits(); };
test('a second gym is named in a workout, and machines start with the weights of the gym that is chosen', async () => {
  await page.setViewportSize({ width: 320, height: 640 }); const place = page.locator('.tr-gym .tr-place'), was = act('trCopy', '[data-a="0"][data-b="0"]'), start = () => page.getByRole('button', { name: 'Start workout' }).click();
  await open(trained()); assert.equal(await page.locator('.th-pl').count(), 0); await openTraining(); await start(); assert.equal(await place.count(), 0); assert.deepEqual(await placed(), []);
  await page.getByRole('button', { name: 'Train at another gym?' }).click(); assert.equal(await page.locator('#trPn0').getAttribute('placeholder'), 'Near the office');
  const saveIt = () => page.locator('.sheet').getByRole('button', { name: 'Save', exact: true }).click();
  await saveIt(); await said('Name both gyms'); await page.locator('#trPn0').fill('Office'); await saveIt(); await page.locator('#trPn1').fill('office'); await saveIt(); await said('the same name');
  await page.locator('#trPn1').fill('A gym with a very long name <b>'); await page.getByRole('button', { name: 'Add another' }).click(); await page.locator('#trPn2').fill('Third'); assert.deepEqual(await placed(), []); await saveIt();
  assert.deepEqual((await stored()).gyms.map((g) => g.name), ['Office', 'A gym with a very long name <b', 'Third']); assert.deepEqual(await placed(), []);
  await page.getByRole('button', { name: 'Rename Third' }).click(); assert.equal(await act('trPlaceDrop').count(), 2); await act('trPlaceDrop').last().click(); await saveIt(); assert.equal((await stored()).gyms.length, 2);
  // One added by mistake can go again, and then nothing shows about gyms.
  await page.getByRole('button', { name: /^Rename A gym/ }).click(); await act('trPlaceDrop').click(); await saveIt(); assert.equal(await page.locator('.sheet').count(), 0); assert.equal(await place.count(), 0); assert.equal((await stored()).gyms.length, 1);
  await page.getByRole('button', { name: 'Train at another gym?' }).click(); await page.locator('#trPn1').fill('A gym with a very long name <b>'); await saveIt();
  await act('trPlacePick').nth(1).click(); assert.match(await place.textContent(), /very long/); assert.equal(await page.evaluate(() => scrollY), 0); assert.deepEqual(await placed(), []);
  assert.equal(await was.textContent(), 'New'); assert.match(await page.locator('.tr-first').textContent(), /^First time here. Office: 50 kg × 10$/); assert.equal(await inSet(0, 0, 'w').textContent(), '–');
  await inSet(0, 0, 'w').click(); await padType('8', '0'); await act('padGo').click(); await padType('6'); await act('padGo').click();
  await act('trOpenEx', '[data-a="1"]').click(); assert.equal(await act('trCopy', '[data-a="1"][data-b="0"]').textContent(), '90 × 8'); // a barbell weighs the same everywhere
  await act('trFinish').click(); assert.equal(await page.locator('.tr-best').count(), 0); await act('trSave').click(); if (await onlyToday().count()) await onlyToday().click(); await said('Workout saved');
  const d = await stored(), w = Object.values(d.workouts).flat().at(-1); assert.equal(w.gym, d.gyms[1].id);
  // On Home it goes on in that gym, until another is chosen there.
  await page.evaluate(async () => (await import('/src/features/training/pages.js')).goBack()); assert.match(await page.locator('.th-pl').textContent(), /very long/);
  await page.locator('.th-pl .tr-place').click(); await act('trPlacePick').first().click(); assert.equal(await page.locator('.th-pl').textContent(), 'Office');
  await act('trNextUp').click(); await act('trNextPick', '[data-id="r1"]').click(); await page.locator('.th-go').click(); await page.locator('.th-live .th-pl', { hasText: 'Office' }).waitFor(); assert.match(await page.locator('.th-nums').textContent(), /Last time 50 × 10/);
  await page.locator('.th-pl .tr-place').click(); await act('trPlacePick').nth(1).click(); assert.match(await page.locator('.th-nums').textContent(), /Last time 80 × 6/); assert.equal(await page.evaluate(async () => (await import('/src/app/state.js')).ui.tr), null); // still only on Home
  // The chart shows one gym, and another when it is picked. A saved workout can be put right.
  await page.locator('.th-live .th-top').click(); await page.evaluate(async (id) => (await import('/src/features/training/pages.js')).go({ p: 'lift', id }), LAT);
  assert.match(await act('trLiftAt').textContent(), /very long/); assert.equal(await page.locator('.tr-lr').count(), 1); await act('trLiftAt').click(); assert.deepEqual(await placed(), []); await act('trLiftPick').first().click(); assert.equal(await page.locator('.tr-lr').count(), 2); assert.deepEqual(await placed(), []);
  const date = Object.keys(d.workouts).sort().at(-1); await page.evaluate(async ([date, id]) => (await import('/src/features/training/pages.js')).go({ p: 'session', date, id }), [date, w.id]);
  await place.click(); await act('trPlacePick').first().click(); assert.equal(await place.textContent(), 'Office'); assert.equal((await stored()).workouts[date].at(-1).gym, d.gyms[0].id);
});

test('two machines in one gym each keep their own weights, also with only one gym', async () => {
  await page.setViewportSize({ width: 320, height: 640 }); const machine = page.locator('.tr-ex.open .tr-place'), was = act('trCopy', '[data-a="0"][data-b="0"]');
  await open(trained()); await openTraining(); await page.getByRole('button', { name: 'Start workout' }).click(); assert.equal(await machine.count(), 0);
  await act('trMore', '[data-a="0"]').click(); assert.match(await act('trMachine').textContent(), /Add another machine/); assert.equal(await page.locator('.sheet [data-act="trPer"]').count(), 3); assert.deepEqual(await placed(), []); await act('trMachine').click();
  await page.locator('#trPn0').fill('By the window'); await page.locator('#trPn1').fill('Technogym'); await page.locator('#trPn1').press('Enter');
  assert.match(await act('trPlacePick').first().textContent(), /By the windowLast time 50 kg × 10/); await act('trPlacePick').nth(1).click();
  assert.equal(await machine.textContent(), 'Technogym'); assert.equal(await was.textContent(), 'New'); assert.match(await page.locator('.tr-first').textContent(), /on this one. By the window: 50/); assert.deepEqual(await placed(), []);
  await inSet(0, 0, 'w').click(); await padType('4', '0'); await act('padGo').click(); await padType('9'); await act('padGo').click();
  await machine.click(); await act('trPlacePick').first().click(); assert.equal(await was.textContent(), '50 × 10'); await machine.click(); await act('trPlacePick').nth(1).click();
  await act('trMore', '[data-a="0"]').click(); assert.match(await act('trMachine', '.tr-row').textContent(), /^MachineTechnogym/); await page.locator('.sheet .tr-x').click();
  await act('trOpenEx', '[data-a="1"]').click(); await act('trMore', '[data-a="1"]').click(); assert.equal(await page.locator('.sheet [data-act="trMachine"]').count(), 0); await page.locator('.sheet .tr-x').click(); // a barbell
  await act('trFinish').click(); await act('trSave').click(); if (await onlyToday().count()) await onlyToday().click(); await said('Workout saved');
  const d = await stored(), w = Object.values(d.workouts).flat().at(-1); assert.equal(w.exs[0].machine, d.machines[1].id); assert.equal(w.gym, undefined);
  await page.evaluate(async (id) => (await import('/src/features/training/pages.js')).go({ p: 'lift', id }), LAT); assert.equal(await act('trLiftAt').textContent(), 'Technogym');
  await act('trLiftAt').click(); await page.getByRole('button', { name: 'All machines' }).click(); assert.equal(await page.locator('.tr-lr').count(), 3); assert.equal(await act('trLiftAt').textContent(), 'All machines'); assert.match(await page.locator('#trNow').textContent(), /Technogym/);
});

test('how an exercise is done is asked in a routine, and only then left and right', async () => {
  const exs = ['ex-0577', 'ex-1425', 'ex-1760', 'ex-0289'].map((ex) => ({ ex, sets: 2, rest: 0, note: '' })); // machine chest press, single-leg press, goblet squat, dumbbell bench press
  await open({ ...demo(), routines: [{ id: 'r1', name: 'Pull', exs }] }); await openTraining(); await act('trRoutine', '.tr-btn2').click();
  const sheet = (i) => act('trReEdit').nth(i).click(), way = (v) => act('trWay', `[data-v="${v}"]`), sides = act('trSides', '[data-v="1"]'), close = () => page.locator('.tr-x').click();
  await sheet(0); assert.equal(await way('').getAttribute('aria-pressed'), 'true'); assert.equal(await sides.count(), 0, 'both hands on one machine');
  await way('1').click(); await sides.click(); assert.equal(await act('trSides', '[aria-pressed="true"]').textContent(), 'On'); assert.deepEqual(await trMisfits(), []); await close();
  await sheet(1); assert.equal(await way('1').getAttribute('aria-pressed'), 'true'); assert.equal(await sides.count(), 1); await close();
  await sheet(2); assert.equal(await sides.count(), 0, 'one dumbbell in both hands'); await act('trPer', '[data-v="side"]').click(); assert.equal(await sides.count(), 1); await close();
  await sheet(3); assert.equal(await sides.count(), 1); await close();
  assert.deepEqual((await stored()).exEdits, { 'ex-0577': { sided: true, sides: 'L' }, 'ex-1760': { count: 'side' } });
  await page.getByRole('button', { name: 'Start workout' }).click(); assert.equal(await page.locator('.tr-ex.open .tr-pair').count(), 2, 'the workout has left and right');
  await act('trMore').click(); await way('').click(); assert.equal(await sides.count(), 0); await close();
  assert.equal(await page.locator('.tr-pair').count(), 0, 'off again, in the running workout too'); assert.deepEqual((await stored()).exEdits, { 'ex-1760': { count: 'side' } });
});

test('what a weight stands for is asked, and follows the equipment until it is said', async () => {
  await page.setViewportSize({ width: 320, height: 568 });
  await open(trained()); await openTraining(); await act('trRoutine', '.tr-btn2').click(); await act('trPick').click(); await page.locator('#trQ').fill('Zzyx squat'); await page.getByRole('button', { name: 'Create it' }).click();
  const on = () => act('trPer', '[aria-pressed="true"]').textContent(), own = async () => { const [{ count, per }] = (await stored()).exOwn; return [count, per]; };
  assert.equal(await on(), 'Total'); await act('trKit', '[data-v="Dumbbells"]').click(); assert.match(await on(), /^Two/); assert.equal(await page.getByText('The weight you enter is').count(), 0);
  await act('trCount', '[data-v="r"]').click(); assert.equal(await act('trPer').count(), 0); await act('trCount', '[data-v="wr"]').click();
  await act('trPer', '[data-v="side"]').click(); assert.match(await on(), /^One, each side/); assert.deepEqual(await trMisfits(), []); await act('trPer', '[data-v="total"]').click(); assert.match(await on(), /^One30/);
  await page.locator('.tr-parts [data-id="lats"]').click(); await act('trSaveEx').click(); assert.deepEqual(await own(), ['wr', 'total']);
  await page.getByRole('button', { name: 'Muscles for Zzyx squat' }).click(); await act('trEdit').click(); assert.match(await on(), /^One/);
  await act('trPer', '[data-v="hand"]').click(); await act('trSaveEx').click(); assert.deepEqual(await own(), ['wr', undefined]);
  await act('trEdit').click(); await act('trKit', '[data-v="Machine"]').click(); await act('trWay', '[data-v="1"]').click(); await act('trCount', '[data-v="wr"]').click(); assert.equal(await on(), 'Each side'); await act('trPer', '[data-v="total"]').click(); assert.equal(await act('trWay', '[aria-pressed="true"]').textContent(), 'One side at a time'); await act('trPer', '[data-v="side"]').click(); await act('trSaveEx').click(); assert.deepEqual([...await own(), (await stored()).exOwn[0].sided], ['wr', undefined, true]);
});

test('both dumbbells are in the total, and a lift can be set to one or two while logging', async () => {
  const exs = [['ex-0289', 'Dumbbell bench press', 30, 10], ['ex-1760', 'Goblet squat', 24, 12]], sets = (w, r) => [{ w, r }];
  await open({ ...demo(), routines: [{ id: 'r1', name: 'Push', exs: exs.map(([ex]) => ({ ex, sets: 1, rest: 0, note: '' })) }],
    workouts: { [key(7)]: [{ id: 'w1', routine: 'r1', name: 'Push', secs: 0, note: '', exs: exs.map(([ex, name, w, r]) => ({ ex, name, note: '', sets: sets(w, r) })) }] } });
  await openTraining(); await page.getByRole('button', { name: 'Start workout' }).click();
  const col = () => page.locator('.tr-ex.open .tr-cols').textContent(), unit = page.locator('.tr-ub'), all = () => page.locator('.tr-big').textContent();
  assert.match(await col(), /kg each/); await act('trTick', '[data-a="0"]').click();
  await act('trOpenEx', '[data-a="1"]').click(); assert.doesNotMatch(await col(), /each/); await act('trTick', '[data-a="1"]').click();
  await act('trFinish').first().click(); assert.match(await all(), /888kg in total/); // 2 × 30 × 10 + 24 × 12
  assert.match(await page.locator('.tr-fr').nth(0).textContent(), /Two dumbbells, 60 kg together/); assert.doesNotMatch(await page.locator('.tr-fr').nth(1).textContent(), /together/);
  await act('trBack').click(); await act('trPad', '[data-a="1"][data-f="w"]').click(); assert.equal(await unit.textContent(), 'kg, one dumbbell');
  await unit.click(); assert.deepEqual(await page.locator('.tr-um button').allTextContents(), ['kg', 'lb', 'No unit', 'One dumbbell', 'Two dumbbells', 'One, each side']);
  await act('padPer', '[data-v="hand"]').click(); assert.equal(await unit.textContent(), 'kg, each hand'); assert.deepEqual((await stored()).exEdits, { 'ex-1760': { per: 'hand' } });
  await act('padGo').click(); await act('padGo').click(); await act('trFinish').first().click(); assert.match(await all(), /1,176kg in total/);
  await act('trBack').click(); await act('trPad', '[data-a="1"][data-f="w"]').click(); await unit.click(); await act('padPer', '[data-v="side"]').click(); assert.equal(await unit.textContent(), 'kg, each side'); assert.deepEqual(await trMisfits(), []);
  await unit.click(); assert.equal(await act('padPer', '[aria-pressed="true"]').textContent(), 'One, each side'); await act('padPer', '[data-v="total"]').click(); assert.equal(await unit.textContent(), 'kg, one dumbbell'); await unit.click(); await act('padPer', '[data-v="side"]').click(); // and back again
  await act('padGo').click(); await act('padGo').click(); assert.doesNotMatch(await col(), /side|each/); await act('trFinish').first().click(); assert.match(await all(), /1,176kg in total/); assert.match(await page.locator('.tr-fr').nth(1).textContent(), /Both sides counted/);
});

test('how many kettlebells or cables is asked, in the sheet, the form and while logging', async () => {
  await page.setViewportSize({ width: 320, height: 640 });
  const exs = [['ex-0549', 'Kettlebell swing', 16, 10], ['ex-1345', 'Kettlebell two-arm row', 16, 10], ['ex-0227', 'Cable fly', 15, 10], ['ex-0198', 'Lat pulldown', 50, 10]];
  await open({ ...demo(), routines: [{ id: 'r1', name: 'Mix', exs: exs.map(([ex]) => ({ ex, sets: 1, rest: 0, note: '' })) }],
    workouts: { [key(7)]: [{ id: 'w1', routine: 'r1', name: 'Mix', secs: 0, note: '', exs: exs.map(([ex, name, w, r]) => ({ ex, name, note: '', sets: [{ w, r }] })) }] } });
  await openTraining(); await act('trRoutine', '.tr-btn2').click();
  const on = () => act('trPer', '[aria-pressed="true"]').textContent(), sides = act('trSides', '[data-v="1"]'), unit = page.locator('.tr-ub'), close = () => page.locator('.tr-x').click();
  for (const [i, q, said, apart] of [[0, 'How many kettlebells?', /^One30/, 0], [1, 'How many kettlebells?', /^Two/, 1], [2, 'How many cables?', /^Two/, 1], [3, 'How many cables?', /^One30/, 0]]) {
    await act('trReEdit').nth(i).click(); await page.getByRole('heading', { name: q }).waitFor(); assert.match(await on(), said); assert.equal(await sides.count(), apart); assert.equal(await act('trWay').count(), 0); assert.deepEqual(await placed(), []); await close();
  }
  await page.getByRole('button', { name: 'Start workout' }).click(); for (const i of [0, 1, 2, 3]) { await act('trOpenEx', `[data-a="${i}"]`).click().catch(() => {}); await act('trTick', `[data-a="${i}"]`).click(); }
  await act('trFinish').first().click(); assert.match(await page.locator('.tr-big').textContent(), /1,280kg in total/); // 160 + 320 + 300 + 500
  const line = (i) => page.locator('.tr-fr').nth(i).textContent(); assert.match(await line(1), /Two kettlebells, 32 kg together/); assert.match(await line(2), /Two cables, 30 kg together/); assert.doesNotMatch(await line(3), /together/);
  await act('trBack').click(); await act('trPad', '[data-a="3"][data-f="w"]').click(); assert.equal(await unit.textContent(), 'kg, one cable'); await unit.click();
  assert.deepEqual(await page.locator('.tr-um button').allTextContents(), ['kg', 'lb', 'No unit', 'One cable', 'Two cables', 'One, each side']); assert.deepEqual(await placed(), []);
  await act('padPer', '[data-v="hand"]').click(); assert.equal(await unit.textContent(), 'kg, each hand'); assert.deepEqual((await stored()).exEdits, { 'ex-0198': { per: 'hand' } });
  await act('padGo').click(); await act('padGo').click(); await act('trOpenEx', '[data-a="0"]').click(); await act('trPad', '[data-a="0"][data-f="w"]').click(); assert.equal(await unit.textContent(), 'kg, one kettlebell'); assert.ok(await unit.locator('span').evaluate((e) => e.scrollWidth <= e.clientWidth), 'not cut off on the narrowest phone');
});

test('left and right can be logged apart, in either order, and show in the history', async () => {
  await page.setViewportSize({ width: 320, height: 640 });
  const row = 'ex-0292', name = 'One-arm dumbbell row';
  await open({ ...demo(), routines: [{ id: 'r1', name: 'Back', exs: [{ ex: row, sets: 2, rest: 60, note: '' }] }],
    workouts: { [key(7)]: [{ id: 'w1', routine: 'r1', name: 'Back', secs: 0, note: '', exs: [{ ex: row, name, note: '', sets: [{ w: 20, r: 9 }, { w: 20, r: 8 }] }] }] } });
  await openTraining(); await page.getByRole('button', { name: 'Start workout' }).click();
  const side = (b, k) => act('trTick', `[data-b="${b}"][data-side="${k}"]`), live = async () => (await stored()).live, all = () => page.locator('.tr-big').textContent();
  assert.equal(await act('trTick').count(), 2); // off at first
  await act('trMore').click(); await act('trSides', '[data-v="1"]').click(); assert.equal(await act('trSides', '[aria-pressed="true"]').textContent(), 'On'); await page.locator('.tr-x').click();
  assert.equal(await act('trTick').count(), 4); assert.deepEqual(await trMisfits(), []); assert.match(await act('trCopy').first().textContent(), /^Left20 × 9$/);
  await side(0, 'R').click(); let L = await live(); assert.equal(L.restEnd, null); assert.equal(L.exs[0].sets[0].done, false); assert.deepEqual((await stored()).exEdits, { [row]: { sides: 'R' } });
  await act('trSkipSet').click(); assert.equal(await act('trTick').count(), 3); await page.locator('#toast button').click(); assert.equal(await act('trTick').count(), 4); // only the left was skipped, and is back
  await act('trPad', '[data-b="0"][data-side="L"][data-f="n"]').click(); assert.match(await page.locator('.sheet.tr-pad .tr-sh').textContent(), /Set 1, left, last time 20 × 9/);
  await padType('1', '0'); await act('padGo').click(); L = await live(); assert.ok(L.restEnd); assert.deepEqual([L.exs[0].sets[0].done, L.exs[0].sets[0].r], [true, 9]);
  await page.locator('.tr-bar').getByRole('button', { name: 'Skip' }).click(); await act('trBack').click(); await page.locator('[data-tab="home"]').first().click();
  assert.equal(await page.locator('.th-go').textContent(), 'Right done'); await page.locator('.th-go').click(); assert.equal(await page.locator('.th-go').textContent(), 'Left done'); await page.locator('.th-go').click();
  await page.locator('.th-go').click(); assert.match(await all(), /2sets700kg in total/); // 20 × (10 + 9 + 8 + 8)
  assert.match(await page.locator('.tr-fr').textContent(), /Left 10, \d\. Right 9, \d/); await act('trSave').click();
  await page.waitForFunction(() => !JSON.parse(localStorage.getItem('kaeji:v1')).live); await openTraining(); await act('trTab', '[data-p="book"]').click();
  assert.match(await act('trCell').first().innerText(), /L\s*20 × 10, \d[\s\S]*R\s*20 × 9, \d/); await act('trCell').first().click(); assert.match(await page.locator('.tr-did').textContent(), /Left20 × 10Right20 × 9/);
  await act('trPast').last().click(); assert.equal(await page.locator('.tr-past.apart .tr-set.mine').count(), 4); assert.deepEqual(await trMisfits(), []);
  await act('trPad', '[data-b="0"][data-side="R"][data-f="n"]').click(); await padType('1', '2'); await act('padGo').click();
  const [w] = (await stored()).workouts[key()]; assert.deepEqual([w.exs[0].sets[0].r, w.exs[0].sets[0].R.r], [10, 12]); // the left is the weaker one now
});

test('on Home, a workout can start with the right', async () => {
  await open(trained({ exEdits: { [LAT]: { sides: 'L' } } })); await page.locator('.th-go').click();
  if (await act('trFirst').count() === 0) { await act('trExs').click(); await act('trGoEx').filter({ hasText: 'Lat pulldown' }).click(); }
  assert.match(await act('trFirst').textContent(), /left first/); await act('trFirst').click(); assert.match(await act('trFirst').textContent(), /right first/);
  assert.equal(await page.locator('.th-go').textContent(), 'Right done'); await page.locator('.th-go').click(); assert.equal(await act('trFirst').count(), 0); assert.equal(await page.locator('.th-go').textContent(), 'Left done');
});

// Lat pulldown in kg, leg curl in lb the last two times, and a fly on a machine that says nothing.
function mixed() {
  const lb = (w) => +(w / 2.2046226218).toFixed(4), ex = (id, name, w, unit) => ({ ex: id, name, note: '', ...(unit && { unit }), sets: [10, 9].map((r) => ({ w, r })) });
  const w = (id, a, b, bu, c) => [{ id, routine: 'r1', name: 'Full Body', secs: 3000, note: '', unit: 'kg', exs: [ex('ex-0198', 'Lat pulldown', a), ex('ex-0599', 'Leg curl', b, bu), ex('ex-0596', 'Machine fly', c, 'none')] }];
  return { ...demo(), routines: [{ id: 'r1', name: 'Full Body', exs: ['ex-0198', 'ex-0599', 'ex-0596'].map((id) => ({ ex: id, sets: 2, rest: 0, note: '' })) }],
    workouts: { [key(16)]: w('w1', 50, 40, null, 6), [key(9)]: w('w2', 55, lb(80), 'lb', 7), [key(2)]: w('w3', 57.5, lb(95), 'lb', 7) } };
}

test('each exercise can be in kg, lb or no unit, and starts as it was last time', async () => {
  await open(mixed()); await openTraining(); await page.getByRole('button', { name: 'Start workout' }).click();
  const pad = (a, b = 0) => act('trPad', `[data-a="${a}"][data-b="${b}"][data-f="w"]`), steps = () => act('padStep').allTextContents(), unit = page.locator('.tr-ub');
  await pad(0).click(); assert.equal(await unit.textContent(), 'kg, one cable'); assert.deepEqual(await steps(), ['−5', '−2.5', '−1.25', '+1.25', '+2.5', '+5']);
  await padType('8', '0'); await unit.click(); assert.deepEqual(await page.locator('.tr-um button').allTextContents(), ['kg', 'lb', 'No unit', 'One cable', 'Two cables', 'One, each side']);
  const at = await page.locator('.sheet.tr-pad h2').boundingBox(); await page.mouse.click(at.x + 9, at.y + 9); assert.equal(await page.locator('.tr-um').count(), 0); assert.equal(await page.locator('.sheet.tr-pad').count(), 1); // a tap beside it only closes the menu
  await unit.click(); await act('padUnit', '[data-v="lb"]').click();
  assert.equal(await page.locator('.tr-box b').first().textContent(), '80'); assert.deepEqual(await steps(), ['−10', '−5', '−2.5', '+2.5', '+5', '+10']);
  await act('padGo').click(); await act('padGo').click();
  let e = (await stored()).live.exs[0]; assert.deepEqual([e.unit, e.sets[0].w, e.sets[0].r], ['lb', 36.2874, 10]);
  assert.equal(await pad(0, 1).textContent(), '80'); assert.match(await page.locator('.tr-ex.open .tr-cols').textContent(), /lb/); assert.match(await page.locator('.tr-was').first().textContent(), /^57.5 kg × 10$/);
  await act('trOpenEx', '[data-a="1"]').click(); assert.equal(await pad(1).textContent(), '95'); await act('trTick', '[data-a="1"][data-b="0"]').click();
  await act('trOpenEx', '[data-a="2"]').click(); assert.equal(await pad(2).textContent(), '7'); await pad(2).click(); assert.deepEqual([await unit.textContent(), await steps()], ['No unit', ['−2', '−1', '+1', '+2']]);
  await act('padGo').click(); await act('padGo').click(); await act('trFinish').first().click();
  assert.match(await page.locator('.tr-big').textContent(), /794kg in total.*no unit aren’t included/); // (80 + 95) lb × 10
  assert.match(await page.locator('.tr-fr').nth(0).textContent(), /80 lb × 10/);
  await act('trSave').click(); await onlyToday().click(); await page.waitForFunction(() => !JSON.parse(localStorage.getItem('kaeji:v1')).live);
  const w = (await stored()).workouts[key()][0]; e = w.exs; assert.deepEqual([w.unit, ...e.map((x) => x.unit)], ['kg', 'lb', 'lb', 'none']);
});

test('the logbook, an exercise over time and a past workout say which unit, and Settings has the gym’s', async () => {
  await open(mixed()); await openTraining(); await act('trTab', '[data-p="book"]').click();
  const row = (n) => page.locator('.tr-bk').nth(n), cells = async (n) => (await row(n).locator('.tr-run').allTextContents()).map((x) => x.split(' ×')[0]);
  assert.deepEqual(await cells(0), ['57.5', '55', '50']); assert.deepEqual(await cells(1), ['95 lb', '80 lb', '40']); assert.match(await row(2).locator('h3').textContent(), /no unit/); assert.deepEqual(await cells(2), ['7', '7', '6']);
  assert.deepEqual(await row(1).locator('.tr-ln').evaluateAll((l) => l.map((x) => !!x.querySelector('.tr-best'))), [true, false, false]); // 80 lb is less than 40 kg
  await act('trLift', '[data-id="ex-0599"]').click(); assert.match(await page.locator('#trNow').textContent(), /^\s*43.09kg/); assert.deepEqual(await page.locator('.tr-lr > b').allTextContents(), ['95 lb', '80 lb', '40 kg']);
  await act('trBack').click(); await act('trCell').first().click(); await act('trPast').click(); await page.locator('.tr-past').first().waitFor();
  await act('trPad', '[data-a="0"][data-b="0"][data-f="w"]').click(); await page.locator('.tr-ub').click(); await act('padUnit', '[data-v="none"]').click(); await act('padGo').click(); await act('padGo').click();
  let e = (await stored()).workouts[key(2)][0].exs[0]; assert.deepEqual([e.unit, e.sets.map((s) => s.w)], ['none', [57.5, 57.5]]);
  await act('trBack').click(); assert.deepEqual(await cells(0), ['57.5', '55', '50']); assert.match(await row(0).locator('.tr-ln').first().textContent(), /no unit/); assert.equal(await row(0).locator('.tr-ln .tr-best').count(), 1);
  await tab('settings'); await page.locator('[data-u="gym"][data-v="lb"]').click();
  const p = (await stored()).profile; assert.equal(p.gymUnit, 'lb'); assert.equal(await page.locator('[data-u="mass"][data-v="kg"]').getAttribute('aria-pressed'), 'true');
  await tab('home'); await openTraining(); await act('trTab', '[data-p="book"]').click(); assert.deepEqual(await cells(1), ['95', '80', '40 kg']); assert.match(await page.locator('.tr-hint').textContent(), /in lb unless/);
});

test('an imported workout without a time shows no minutes, and a timed one does', async () => {
  const data = trained(), [timed] = data.workouts[key(14)]; data.workouts = { [key(14)]: [timed], [key(7)]: [{ ...timed, id: 'imported', secs: 0 }] };
  await open(data); await openTraining(); await act('trTab', '[data-p="book"]').click();
  const see = async (day) => { await day.click(); await act('trPast').click(); };
  await see(act('trCell').first()); await page.locator('.tr-big', { hasText: 'sets' }).waitFor();
  assert.doesNotMatch(await page.locator('.tr-big').textContent(), /minute/);
  await act('trBack').click(); await see(act('trCell').last()); await page.locator('.tr-big', { hasText: '58minutes' }).waitFor();
});

// A year of one workout a week, with a break from May to November, and a cycle that began five weeks ago.
function comeback() {
  const data = trained({ trainCycles: [{ id: 'c1', name: 'Winter <b>block', start: key(37), end: null }] }), w = Object.values(data.workouts)[0][0]; data.workouts = {}; data.live = null;
  [[360, 80], [300, 85], [220, 90], [42, 70], [35, 72.5], [28, 75], [21, 77.5], [14, 80]].forEach(([n, kg]) => { data.workouts[key(n)] = [{ ...w, id: `k${n}`, exs: [{ ex: 'ex-0025', name: 'Bench press', note: '', sets: sets(kg, 5) }] }]; });
  return data;
}
test('a row in the logbook has a small chart, and opens the exercise in the same dates', async () => {
  await page.setViewportSize({ width: 320, height: 640 }); await open(comeback()); await openTraining(); await page.getByRole('button', { name: 'Logbook', exact: true }).click();
  const on = () => act('trLiftSpan', '[aria-pressed="true"]').textContent(), rows = () => page.locator('.tr-lr').count(), heading = () => page.locator('.tr-b > .tr-h2').textContent();
  const small = page.locator('.tr-bk-h .an-sp'), r = await small.boundingBox(), line = (q) => page.locator(q).first().evaluate((e) => getComputedStyle(e).stroke), blue = 'rgb(31, 95, 191)'; // as lifts on Trends
  assert.ok(r.width > 50); assert.equal(await line('.tr-bk-h .an-sp path'), blue); await page.mouse.click(r.x + 20, r.y + 10); await page.locator('#trChart svg').first().waitFor(); // the whole row is one button
  assert.deepEqual([await line('#trChart .an-line'), await line('#trChart .an-end')], [blue, blue]);
  assert.equal(await on(), 'Cycle'); assert.equal(await rows(), 4); assert.equal(await heading(), 'Winter <b>block, 4 workouts'); assert.deepEqual(await trMisfits(), []); assert.deepEqual(await tooWide(), []);
  await act('trLiftSpan', '[data-v="all"]').click(); assert.equal(await rows(), 8); assert.equal(await heading(), 'Every session'); await page.locator('.tr-lift .an-note', { hasText: 'a break' }).waitFor();
  assert.deepEqual(await page.locator('.tr-lr').evaluateAll((l) => l.map((e) => (e.querySelector('.tr-best')?.textContent || '').replace(/ since .+/, ' since'))), ['Best since', 'Best since', 'Best since', 'Best since', '', 'New best', 'New best', '']);
  await act('trLiftSpan', '[data-v="1m"]').click(); assert.equal(await rows(), 3); await act('trLiftBy', '[data-v="max"]').click(); assert.equal(await on(), '1M', 'the dates stay'); assert.deepEqual(await tooWide(), []); assert.deepEqual(errors, []);
});
test('an exercise can be laid over the weight, by its heaviest set', async () => {
  await page.setViewportSize({ width: 320, height: 640 }); await open(comeback()); await openTraining(); await page.getByRole('button', { name: 'Logbook', exact: true }).click(); await act('trLift').first().click(); await act('trCompare').click();
  await page.locator('.an-tb .an-n > b').nth(1).waitFor(); assert.deepEqual(await page.locator('.an-tb .an-n > b').allTextContents(), ['Weight', 'Bench press']);
  const by = (t) => page.getByRole('group', { name: 'Lifts by' }).getByRole('button', { name: t }); assert.equal(await by('Heaviest set').getAttribute('aria-pressed'), 'true'); assert.match(await page.locator('.an-tb .an-v').nth(1).textContent(), /^80 kg × 5/); assert.deepEqual(await tooWide(), []);
  await by('Total').click(); await page.locator('.an-note', { hasText: 'weight times reps' }).waitFor(); assert.match(await page.locator('.an-tb .an-v').nth(1).textContent(), /^[\d,]+ kg$/);
  await reopen(); await tab('trends'); assert.equal(await by('Total').getAttribute('aria-pressed'), 'true', 'it is remembered'); await page.getByText('Your highest estimated 1-rep max').waitFor(); assert.deepEqual(errors, []);
});
// An assisted pull-up that needed less help each week, with one bad day, and a weight for most days.
function assisted(ex = 'ex-0017', over = {}) {
  const data = trained(over), w = Object.values(data.workouts)[0][0]; data.workouts = {}; data.live = null;
  [[60, 35], [50, 30], [40, 37.5], [21, 25], [14, 22.5], [7, 20]].forEach(([n, kg]) => { data.workouts[key(n)] = [{ ...w, id: `k${n}`, routine: 'r1', exs: [{ ex, name: 'Assisted', note: '', sets: sets(kg, 8) }] }]; });
  data.routines = [{ id: 'r1', name: 'Back', exs: [{ ex, sets: 1, rest: 0, note: '' }] }]; return data;
}
test('on an assisted machine, less help is better: the logbook, the exercise, Trends and the finish page', async () => {
  const data = assisted(); await page.setViewportSize({ width: 320, height: 640 }); await open(data); await openTraining(); await page.getByRole('button', { name: 'Logbook', exact: true }).click();
  const bk = page.locator('.tr-bk'); assert.match(await bk.locator('.tr-gain').textContent(), /^17\.5 kg less help since/); assert.match(await bk.locator('.tr-ln', { hasText: 'Best' }).textContent(), /20 × 8/); assert.deepEqual(await tooWide(), []);
  await act('trLift').click(); const big = (t) => page.locator('#trNow p').first().filter({ hasText: t }).waitFor(); await big(/^20kg help$/); assert.match(await page.locator('#trNow .an-d').textContent(), /^15 kg less/);
  const ys = (await page.locator('#trChart .an-y').allTextContents()).map(Number), tops = await page.locator('#trChart .an-y').evaluateAll((l) => l.map((e) => e.getBoundingClientRect().top)); assert.ok(ys.length > 1 && ys.every((v, i) => v >= 0 && (!i || (v < ys[i - 1]) === (tops[i] < tops[i - 1]))), `less help is higher: ${ys}`);
  assert.deepEqual(await page.locator('.tr-lr').evaluateAll((l) => l.map((e) => !!e.querySelector('.tr-best'))), [true, true, true, false, true, false]); assert.deepEqual(await trMisfits(), []); assert.deepEqual(await tooWide(), []);
  await act('trLiftBy', '[data-v="net"]').click(); await page.locator('#trNow h3', { hasText: /kg, minus 20 kg of help/ }).waitFor(); const [, had] = /: ([\d.]+) kg, minus/.exec(await page.locator('#trNow h3').textContent()); await big(new RegExp(`^${+(had - 20).toFixed(2)}kg$`)); assert.deepEqual(await tooWide(), []);
  await act('trCompare').click(); assert.deepEqual(await page.locator('.an-tb .an-n > b').allTextContents(), ['Weight', 'Assisted pull-up']); await page.locator('.an-note', { hasText: 'your weight minus the help' }).waitFor(); assert.match(await page.locator('.an-tb .an-v').nth(1).textContent(), new RegExp(`^${+(had - 20).toFixed(2)} kg × 8`));
  await page.evaluate(async () => { const T = await import('/src/lib/training.js'), { state, save } = await import('/src/lib/store.js'), { go } = await import('/src/features/training/pages.js'); state.live = T.startWorkout(state, state.routines[0], Date.now() - 6e5, 'w9'); Object.assign(state.live.exs[0].sets[0], { w: 17.5, r: 8, done: true }); save(); const { ui } = await import('/src/app/state.js'); ui.tab = 'training'; go({ p: 'finish' }); });
  const row = page.locator('.tr-fr'); assert.match(await row.textContent(), /New best.*17\.5 × 8.*2\.5 kg less$/); assert.equal(await row.locator('.up').count(), 1); assert.doesNotMatch(await page.locator('.tr-big').textContent(), /in total.*kg|kg in total/); assert.deepEqual(await trMisfits(), []); assert.deepEqual(errors, []);
});
test('a band that helps has no “You lifted”, and isn’t in Trends', async () => {
  await open(assisted('ex-0970')); await openTraining(); await page.getByRole('button', { name: 'Logbook', exact: true }).click(); await act('trLift').click();
  await page.locator('#trNow', { hasText: 'kg help' }).waitFor(); assert.equal(await act('trLiftBy').count(), 0); assert.equal(await act('trCompare').count(), 0); assert.deepEqual(errors, []);
});
test('an exercise can say that its weight helps, also later', async () => {
  const data = assisted('own-1', { exOwn: [{ id: 'own-1', name: 'Assisted pistol squat', kit: 'Machine', main: ['glute-max'], help: [], count: 'wr' }] }); await page.setViewportSize({ width: 320, height: 640 }); await open(data); await openTraining(); await page.getByRole('button', { name: 'Logbook', exact: true }).click();
  assert.match(await page.locator('.tr-gain').textContent(), /^−17\.5 kg/); await act('trLift').click(); await act('trGuide').click(); await act('trEdit').click();
  const row = page.locator('.tr-helps'), on = row.getByRole('button', { name: 'On' }); assert.equal(await on.getAttribute('aria-pressed'), 'false'); await on.click(); assert.equal(await on.getAttribute('aria-pressed'), 'true'); await row.getByText('your best is the least help').waitFor(); assert.deepEqual(await trMisfits(), []); assert.deepEqual(await tooWide(), []);
  await act('trKit', '[data-v="Barbell"]').click(); assert.equal(await row.count(), 0, 'a barbell never helps'); await act('trKit', '[data-v="Machine"]').click(); await act('trCount', '[data-v="r"]').click(); assert.equal(await row.count(), 0); await act('trCount', '[data-v="wr"]').click();
  await act('trSaveEx').click(); await said('Saved'); assert.equal((await stored()).exOwn[0].helps, true); await act('trBack').click(); await page.locator('#trNow', { hasText: 'kg help' }).waitFor(); assert.match(await page.locator('#trNow .an-d').textContent(), /15 kg less/);
  await act('trGuide').click(); await act('trEdit').click(); await row.getByRole('button', { name: 'Off' }).click(); await act('trSaveEx').click(); await said('Saved'); assert.equal((await stored()).exOwn[0].helps, undefined); assert.deepEqual(errors, []);
});
test('a finished workout after a break says since when it is the best', async () => {
  const data = comeback(); data.routines = [{ id: 'r1', name: 'Chest', exs: [{ ex: 'ex-0025', sets: 1, rest: 0, note: '' }] }]; data.live = null; await open(data);
  await page.evaluate(async () => { const T = await import('/src/lib/training.js'), { state, save } = await import('/src/lib/store.js'), { go } = await import('/src/features/training/pages.js'); state.live = T.startWorkout(state, state.routines[0], Date.now() - 6e5, 'w9'); Object.assign(state.live.exs[0].sets[0], { w: 85, r: 5, done: true }); save(); const { ui } = await import('/src/app/state.js'); ui.tab = 'training'; go({ p: 'finish' }); });
  assert.match(await page.locator('.tr-fr .tr-best').textContent(), /^Best since \d+ \w+/); assert.equal(await page.locator('.tr-fr .tr-best').count(), 1); assert.deepEqual(await trMisfits(), []);
});

test('the dates under a lift stay apart, also for workouts of last year', async () => {
  const data = trained(); data.workouts = {};
  for (let i = 0; i < 6; i++) data.workouts[key(400 - i * 7)] = [{ id: `o${i}`, routine: 'r1', name: 'Back day', gym: null, secs: 0, note: '', exs: [{ ex: LAT, name: 'Lat pulldown', note: '', sets: sets(50 + i, 8) }] }];
  await page.setViewportSize({ width: 320, height: 568 });
  await open(data); await openTraining(); await act('trTab', '[data-p="book"]').click(); await act('trLift').first().click();
  assert.equal(await act('trLiftSpan', '[aria-pressed="true"]').textContent(), 'All'); // nothing in the last three months
  const at = await page.locator('#trChart .an-x span').evaluateAll((l) => l.map((e) => { const r = document.createRange(); r.selectNodeContents(e); return r.getBoundingClientRect(); }).map((r) => [r.left, r.right]));
  assert.ok(at.length >= 4);
  at.forEach(([left], i) => assert.ok(!i || left > at[i - 1][1], `label ${i + 1} runs into the one before it`));
});

test('the logbook opens on every routine, and says when an exercise was done in another one', async () => {
  const data = trained(); data.workouts[key(3)] = [{ ...data.workouts[key(1)][0], id: 'w4', exs: [{ ex: LAT, name: 'Lat pulldown', note: '', sets: sets(55, 6) }] }];
  await open(data); await openTraining(); await act('trTab', '[data-p="book"]').click();
  assert.equal(await page.locator('[data-tr-book] option').first().textContent(), 'All routines'); assert.equal(await page.locator('[data-tr-book]').inputValue(), '');
  assert.deepEqual(await page.locator('.tr-bk h3 button').allTextContents(), ['Squat', 'Lat pulldown', 'Romanian deadlift'], 'the one done last first');
  assert.deepEqual((await daysOf('Lat pulldown')).length, 3); assert.match(await inBook('Lat pulldown').locator('.tr-ln').first().innerText(), /55 × 6\s*on Legs/); assert.equal(await page.getByText('on Legs').count(), 1); assert.equal(await page.getByText('on Back day').count(), 0);
  for (const width of [320, 390]) { await page.setViewportSize({ width, height: 700 }); assert.deepEqual(await trMisfits(), []); assert.deepEqual(await tooWide(), []); }
  await routine('r1'); assert.equal((await daysOf('Lat pulldown')).length, 2); await routine(''); assert.equal((await daysOf('Lat pulldown')).length, 3);
});

test('routines are put in another order by dragging, or with the keys', async () => {
  const data = trained(); data.routines.push({ id: 'r3', name: 'Arms', exs: [] });
  await open(data); await openTraining(); const order = async () => (await stored()).routines.map((x) => x.id).join(), grip = (i) => page.locator('.tr-grip').nth(i);
  await act('trSort').click(); assert.equal(await grip(0).getAttribute('aria-label'), 'Move Back day, 1 of 3'); await grip(2).scrollIntoViewIfNeeded();
  assert.equal(await grip(0).evaluate((e) => getComputedStyle(e).touchAction), 'none', 'or a finger scrolls the page');
  const a = await grip(0).boundingBox(), c = await grip(2).boundingBox(), x = a.x + 20;
  await page.mouse.move(x, a.y + 20); await page.mouse.down(); await page.mouse.move(x, c.y + 30, { steps: 6 }); assert.equal(await order(), 'r1,r2,r3', 'not before it is let go'); await page.mouse.up(); assert.equal(await order(), 'r2,r3,r1');
  assert.equal(await trPage(), 'home', 'the page is not turned'); await grip(2).focus(); await page.keyboard.press('ArrowUp'); assert.equal(await order(), 'r2,r1,r3'); await page.keyboard.press('ArrowUp'); assert.equal(await order(), 'r1,r2,r3'); await page.keyboard.press('ArrowUp'); assert.equal(await order(), 'r1,r2,r3');
  assert.deepEqual(await tooWide(), []); await act('trSort').click(); assert.equal(await page.locator('.tr-grip').count(), 0); assert.deepEqual(errors, []);
});

const dragTo = async (from, to) => { const g = page.locator('.tr-grip'), a = await g.nth(from).boundingBox(), c = await g.nth(to).boundingBox(); await page.mouse.move(a.x + 20, a.y + 20); await page.mouse.down(); await page.mouse.move(a.x + 20, c.y + 22, { steps: 6 }); await page.mouse.up(); };
test('the exercises of a routine are dragged into another order, and a single one has nothing to reorder', async () => {
  const data = trained(); data.routines[0].exs.push({ ex: SQUAT, sets: 1, rest: 60, note: 'Slow' }); await open(data); await openTraining(); const order = async () => (await stored()).routines[0].exs.map((e) => [e.ex, e.sets].join());
  await act('trRoutine', '[data-id="r1"]').last().click(); await act('trSort').click(); assert.equal(await act('trSets').count(), 0); await page.locator('.tr-sort-t').scrollIntoViewIfNeeded();
  await dragTo(2, 0); assert.deepEqual(await order(), [`${SQUAT},1`, `${LAT},2`, `${RDL},2`]); assert.match(await page.locator('.tr-so').first().innerText(), /Squat\s*1 set$/); assert.equal((await stored()).routines[0].exs[0].note, 'Slow');
  for (const width of [320, 390]) { await page.setViewportSize({ width, height: 700 }); assert.deepEqual(await trMisfits(), []); assert.deepEqual(await tooWide(), []); }
  await act('trSort').click(); assert.equal(await act('trSets').count(), 6); await act('trReEdit').first().click(); assert.equal(await page.locator('.sheet').getByText(/^Move /).count(), 0); await page.locator('.sheet .tr-x').click();
  await act('trBack').click(); await act('trRoutine', '[data-id="r2"]').last().click(); await page.getByRole('heading', { name: 'Exercises' }).waitFor(); assert.equal(await act('trSort').count(), 0); assert.deepEqual(errors, []);
});

test('a running workout is put in another order, and the exercise that is open stays open', async () => {
  const data = trained(); data.routines[0].exs.push({ ex: SQUAT, sets: 3, rest: 60, note: '' }); await open(data); await openTraining(); await act('trRoutine', '[data-id="r1"]').last().click(); await act('trStart').click(); await tickSet(0, 0);
  await act('trMore').first().click(); await act('trOrder').click(); const sheet = page.locator('.sheet'); assert.match(await sheet.locator('.tr-so').first().innerText(), /Lat pulldown\s*1 of 2 sets/); await sheet.evaluate((e) => Promise.all(e.getAnimations().map((x) => x.finished)));
  assert.equal(await page.locator('.tr-grip').first().evaluate((e) => getComputedStyle(e).touchAction), 'none', 'or a finger scrolls the sheet');
  await dragTo(0, 2); const L = (await stored()).live; assert.deepEqual(L.exs.map((e) => e.ex), [RDL, SQUAT, LAT]); assert.equal(L.open, 2); assert.equal(L.exs[2].sets[0].done, true); assert.equal(await sheet.locator('.tr-so').last().locator('b').textContent(), 'Lat pulldown');
  await page.setViewportSize({ width: 320, height: 300 }); await sheet.evaluate((e) => { e.scrollTop = 999; }); assert.ok((await sheet.getByRole('button', { name: 'Done' }).boundingBox()).y >= (await sheet.boundingBox()).y, 'Done stays in sight'); await page.setViewportSize({ width: 390, height: 700 });
  await sheet.getByRole('button', { name: 'Done' }).click(); assert.equal(await sheet.count(), 0); await page.locator('.tr-ex.open', { hasText: 'Lat pulldown' }).waitFor(); assert.deepEqual((await stored()).routines[0].exs.map((e) => e.ex), [LAT, RDL, SQUAT], 'the routine stays'); assert.deepEqual(errors, []);
});

test('in every routine, earlier days come four at a time for one exercise', async () => {
  const data = trained(), day = (n, ex, name, w) => { data.workouts[key(n)] = [{ id: `d${n}`, routine: ex === LAT ? 'r1' : 'r2', name: 'x', secs: 60, note: '', exs: [{ ex, name, note: '', sets: sets(w, 8) }] }]; };
  data.workouts = {}; for (let i = 0; i < 9; i++) day(2 + i * 7, LAT, 'Lat pulldown', 60 - i); for (let i = 0; i < 4; i++) day(3 + i * 7, SQUAT, 'Squat', 80);
  await open(data); await openTraining(); await act('trTab', '[data-p="book"]').click(); const n = async (x) => (await daysOf(x)).length, more = page.getByRole('button', { name: 'Show earlier, Lat pulldown' });
  assert.deepEqual([await n('Lat pulldown'), await n('Squat'), await act('trEarly').count()], [4, 4, 1]); const y = await page.evaluate(() => scrollY); await more.click(); assert.deepEqual([await n('Lat pulldown'), await n('Squat')], [8, 4]); assert.equal(await page.evaluate(() => scrollY), y, 'the page stays where it was');
  await more.click(); assert.equal(await n('Lat pulldown'), 9); assert.equal(await act('trEarly').count(), 0); await routine('r1'); assert.equal(await n('Lat pulldown'), 4); assert.equal(await act('trEarly').count(), 0); assert.deepEqual(errors, []);
});

test('when a workout was, and how long, can be added, changed and emptied', async () => {
  await open(trained()); await openTraining(); await act('trTab', '[data-p="book"]').click(); await act('trView', '[data-v="days"]').click();
  await act('trPast').first().click(); await page.getByRole('button', { name: 'Add the time' }).click(); const at = page.locator('.sheet input[type="time"]'), min = page.locator('#trMin'), put_ = () => page.locator('.sheet').getByRole('button', { name: 'Save' }).click(), w = async () => (await stored()).workouts[key(1)][0];
  assert.equal(await min.inputValue(), '58'); await at.fill('18:40'); await min.fill('9999'); await put_(); await said('Minutes: a whole number'); await min.fill('64'); await put_();
  assert.deepEqual([(await w()).began, (await w()).secs], ['18:40', 3840]); await page.getByRole('button', { name: /^Started 0?(6:40|18:40)/ }).waitFor();
  await act('trBack').click(); assert.match(await act('trPast').first().innerText(), /Legs\s*(18:40|0?6:40.pm), 1 hr 4 min/i);
  await act('trPast').first().click(); await act('trTime').click(); await at.fill(''); await min.fill(''); await put_(); assert.equal('began' in await w(), false); assert.equal((await w()).secs, 0);
});

test('a past workout is filled in, survives a restart, and lands on its own day', async () => {
  await open(trained()); await openTraining(); await act('trTab', '[data-p="book"]').click(); await act('trView', '[data-v="days"]').click();
  await act('trPastNew').click(); const sheet = page.locator('.sheet'); assert.equal(await sheet.locator('[name="date"]').inputValue(), key(1)); assert.equal(await sheet.locator('[name="date"]').getAttribute('max'), key());
  for (const width of [320, 390]) { await page.setViewportSize({ width, height: 700 }); assert.ok(await sheet.evaluate((s) => s.scrollWidth <= s.clientWidth + 1), `${width}`); }
  await sheet.locator('[name="date"]').fill(key(4)); await sheet.getByText('Back day', { exact: true }).click(); await sheet.locator('[name="began"]').fill('07:15'); await sheet.getByRole('button', { name: 'Fill in the sets' }).click();
  const num = (a, b, f) => act('trPad', `[data-a="${a}"][data-b="${b}"][data-f="${f}"]`), tk = (a, b) => act('trPastTick', `[data-a="${a}"][data-b="${b}"]`);
  assert.equal(await trPage(), 'past'); assert.equal(await num(0, 0, 'w').textContent(), '50'); assert.equal(await num(0, 1, 'n').textContent(), '8');
  await act('trPastSave').click(); await said('Tick the sets you did first');
  await tk(0, 0).click(); await num(0, 1, 'w').click(); await padType('5', '5'); await act('padGo').click(); await act('padGo').click(); assert.equal(await tk(0, 1).getAttribute('aria-pressed'), 'true');
  for (const width of [320, 390]) { await page.setViewportSize({ width, height: 700 }); assert.deepEqual(await trMisfits(), []); assert.deepEqual(await tooWide(), []); }
  await reopen(); await openTraining(); await act('trTab', '[data-p="book"]').click(); await act('trView', '[data-v="days"]').click(); await page.getByRole('button', { name: /^Continue / }).click();
  assert.equal((await stored()).workouts[key(4)], undefined); await act('trPastSave').click(); await said('Workout saved on'); const s = await stored(), [w] = s.workouts[key(4)];
  assert.equal(s.ui.past, undefined); assert.equal(s.live ?? null, null); assert.deepEqual([w.began, w.secs, w.routine, 'date' in w], ['07:15', 0, 'r1', false]); assert.deepEqual(w.exs.map((e) => e.sets), [[{ w: 50, r: 10 }, { w: 55, r: 8 }]]);
  await page.locator('#toast button').click(); const u = await stored(); assert.equal(u.workouts[key(4)], undefined); assert.ok(u.ui.past); // what was filled in is not lost
  await page.getByRole('button', { name: /^Continue / }).click(); await act('trPastDrop').click(); await said('Workout discarded'); assert.equal((await stored()).ui.past, undefined);
  await act('trPastNew').click(); await sheet.getByRole('button', { name: 'Fill in the sets' }).click(); await act('trBack').click(); assert.equal((await stored()).ui.past, undefined, 'nothing was ticked'); assert.deepEqual(errors, []);
});

test('a past workout: left and right, a machine, another unit and an added exercise', async () => {
  const data = trained({ exEdits: { [LAT]: { sides: 'L' } }, machines: [{ id: 'm1', name: 'Old', of: 'Cable', gym: null }, { id: 'm2', name: 'New', of: 'Cable', gym: null }] });
  for (const d of [14, 7]) Object.assign(data.workouts[key(d)][0].exs[0], { machine: 'm2', unit: 'lb', sets: [{ w: 45.3592, r: 8, L: { w: 45.3592, r: 9 }, R: { w: 45.3592, r: 8 } }] });
  await open(data); await openTraining(); await act('trTab', '[data-p="book"]').click(); await act('trView', '[data-v="days"]').click();
  await act('trPastNew').click(); await page.locator('.sheet').getByText('Back day', { exact: true }).click(); await page.getByRole('button', { name: 'Fill in the sets' }).click();
  const at = (a, b, s, more) => `[data-a="${a}"][data-b="${b}"][data-side="${s}"]${more || ''}`;
  assert.match(await act('trMachine').textContent(), /New/); assert.equal(await act('trPad', at(0, 0, 'L', '[data-f="w"]')).textContent(), '100'); assert.equal(await act('trPad', at(0, 0, 'R', '[data-f="n"]')).textContent(), '8');
  for (const width of [320, 390]) { await page.setViewportSize({ width, height: 700 }); assert.deepEqual(await trMisfits(), []); assert.deepEqual(await tooWide(), []); }
  await act('trPastTick', at(0, 0, 'L')).click(); await act('trPastTick', at(0, 0, 'R')).click(); await act('trPad', at(0, 1, 'L', '[data-f="n"]')).click(); await padType('6'); await act('padGo').click(); assert.equal(await act('trPastTick', at(0, 1, 'L')).getAttribute('aria-pressed'), 'true');
  await act('trPick').click(); await page.locator('#trQ').fill('squat'); await page.locator('.tr-pk .tr-tap').first().click(); await page.getByRole('button', { name: 'Add 1 exercise' }).click(); assert.equal(await trPage(), 'past');
  await act('trPastTick', '[data-a="2"][data-b="0"]').click(); await act('trPastSave').click(); await said('Workout saved on'); const w = (await stored()).workouts[key(1)].find((x) => x.routine === 'r1');
  assert.deepEqual([w.exs.length, w.exs[0].machine, w.exs[0].unit, w.exs[0].sets.length], [2, 'm2', 'lb', 2]); assert.deepEqual([w.exs[0].sets[0].L, w.exs[0].sets[0].R].map((s) => s.r), [9, 8]); assert.deepEqual(w.exs[1].sets, [{ w: 85, r: 6 }]); assert.deepEqual(errors, []);
});

test('a saved workout can be changed and deleted, and undone', async () => {
  await open(trained());
  await openTraining(); await act('trTab', '[data-p="book"]').click(); await routine('r1');
  await act('trCell').first().click(); await act('trPast').click();
  await act('trPad', '[data-a="0"][data-b="0"][data-f="w"]').click(); await padType('5', '2', '.', '5'); await act('padGo').click(); await act('padGo').click();
  await act('trPastAdd', '[data-a="1"]').click();
  await act('trPastSet', '[data-a="0"][data-b="1"]').click();
  await page.locator('#trPastHow').fill('Late, but done');
  await act('trPastNote', '[data-a="1"]').click(); await page.keyboard.type('Grip slipped');
  let [w] = (await stored()).workouts[key(7)];
  assert.deepEqual(w.exs.map((e) => e.sets), [sets(52.5, 10), sets(90, 8, 7, 7)]); assert.equal(w.note, 'Late, but done'); assert.deepEqual(w.exs.map((e) => e.note), ['', 'Grip slipped']);
  await page.getByRole('button', { name: 'Delete workout' }).click();
  await said('Workout deleted'); assert.equal((await stored()).workouts[key(7)], undefined);
  await page.locator('#toast button').click(); [w] = (await stored()).workouts[key(7)]; assert.equal(w.id, 'w2');
});

test('Muscles shows what was trained and what was not, and each one has its exercises', async () => {
  await open(trained());
  await openTraining(); await act('trTab', '[data-p="muscles"]').click();
  assert.match(await page.locator('.tr-missed').innerText(), /^Not trained: .*rotator cuff/);
  await act('trParts', '[data-v="Back"]').click();
  const sets7 = await page.locator('.tr-mrow', { hasText: 'Lats' }).locator('b').textContent();
  assert.equal(sets7, '0'); // Back day was a week ago to the day
  await act('trSpan', '[data-v="28"]').click();
  assert.equal(await page.locator('.tr-mrow', { hasText: 'Lats' }).locator('b').textContent(), '4');
  await page.locator('.tr-mrow', { hasText: 'Lats' }).click();
  await page.locator('.tr-row', { hasText: 'Lat pulldown' }).first().click();
  await page.locator('.tr-h h1', { hasText: 'Lat pulldown' }).waitFor();
});

test('Muscles: the groups with their share, and helping muscles can be left out, on Trends too', async () => {
  await open(trained()); await openTraining(); await act('trTab', '[data-p="muscles"]').click(); await act('trSpan', '[data-v="28"]').click();
  const pcts = async () => (await page.locator('.tr-gr b').allTextContents()).map((t) => parseInt(t)), yes = act('trHelpCount', '[data-v="1"]'), none = act('trHelpCount', '[data-v=""]');
  const all = await pcts(); assert.equal(all.length, 11); assert.equal(all.reduce((a, b) => a + b, 0), 100); assert.deepEqual(all, [...all].sort((a, b) => b - a)); assert.equal(await yes.getAttribute('aria-pressed'), 'true');
  for (const width of [320, 390]) { await page.setViewportSize({ width, height: 700 }); assert.deepEqual(await trMisfits(), []); assert.deepEqual(await tooWide(), []); }
  await act('trParts', '[data-v="Arms"]').click(); const arms = page.locator('.tr-mrow', { hasText: 'Biceps' }).locator('b'); assert.equal(await arms.textContent(), '2');
  await none.click(); assert.equal(await arms.textContent(), '0'); assert.equal((await pcts()).reduce((a, b) => a + b, 0), 100); assert.match(await page.locator('.tr-missed').innerText(), /^Not trained directly: /);
  await act('trMuscle', '[data-id="biceps"].tr-row').click(); assert.match(await page.locator('.tr-big').innerText(), /^0\s*sets/); await act('trBack').click();
  await reopen(); await openTraining(); await act('trTab', '[data-p="muscles"]').click(); assert.equal(await none.getAttribute('aria-pressed'), 'true', 'it is remembered');
  await tab('trends'); await unfold('Lifts'); await page.locator('.an-sw').first().click(); await page.getByText('Muscles that only help aren’t counted.').waitFor(); assert.deepEqual(errors, []);
});

const pickOut = (name) => page.locator('.tr-xr').filter({ hasText: name }), outDone = () => page.locator('.sheet').getByRole('button', { name: 'Done' }).click();
test('only one exercise of a saved workout is excluded: the others still count', async () => {
  const data = trained(), last = structuredClone(data.workouts[key(7)][0]); data.workouts[key(3)] = [{ ...last, id: 'w9' }]; const [a, b] = last.exs, w9 = async () => (await stored()).workouts[key(3)][0];
  await open(data); await toBook(); await act('trView', '[data-v="days"]').click(); await act('trPast', '[data-id="w9"]').click(); await act('trOut').click(); await page.locator('.sheet').evaluate((e) => Promise.all(e.getAnimations().map((x) => x.finished)));
  for (const width of [320, 390]) { await page.setViewportSize({ width, height: 700 }); assert.deepEqual(await trMisfits(), []); assert.deepEqual(await tooWide(), []); }
  const row = page.locator(`.tr-xr[data-id="${a.ex}"]`); await row.click(); assert.equal(await row.getAttribute('aria-pressed'), 'true'); assert.equal(await pickOut('Whole workout').getAttribute('aria-pressed'), 'false'); await outDone();
  assert.match(await act('trOut').innerText(), /1 exercise$/); assert.deepEqual((await w9()).exs.map((e) => !!e.out), last.exs.map((e) => e === a)); await act('trBack').click();
  const day = act('trPast', '[data-id="w9"]'); assert.equal(await day.locator('.tr-out').count(), 1); assert.match(await day.locator('.tr-dx.is-out').innerText(), /Excluded/);
  for (const width of [320, 390]) { await page.setViewportSize({ width, height: 700 }); assert.deepEqual(await trMisfits(), []); assert.deepEqual(await tooWide(), []); }
  await act('trView', '[data-v="out"]').click(); assert.equal(await act('trPast').count(), 1); assert.equal(await page.locator('.tr-dx').count(), 1); assert.ok(b);
  await act('trPast').click(); await act('trOut').click(); await pickOut('Whole workout').click(); await row.click(); await outDone(); assert.deepEqual((await w9()).exs.map((e) => !!e.out), last.exs.map((e) => e !== a)); assert.equal('out' in (await w9()), false); assert.deepEqual(errors, []);
});

test('an easy workout is excluded before it is saved: no comparison, and the next one offers the numbers from before', async () => {
  await open(trained()); await openTraining(); await act('trStart', '[data-id="r1"]').click(); await inSet(0, 0, 'w').click(); await padType('2', '0'); await act('padGo').click(); await act('padGo').click(); await act('trFinish').first().click();
  await page.getByText('Best set, against last time').waitFor(); assert.match(await page.locator('.tr-fr').first().innerText(), /Down 30 kg/); assert.match(await act('trOut').innerText(), /No$/);
  await act('trOut').click(); await pickOut('Whole workout').click(); await outDone(); assert.match(await act('trOut').innerText(), /Whole workout$/); assert.equal(await page.locator('.tr-h2').textContent(), 'Best set'); assert.doesNotMatch(await page.locator('.tr-fr').first().innerText(), /Down|best/);
  for (const width of [320, 390]) { await page.setViewportSize({ width, height: 700 }); assert.deepEqual(await trMisfits(), []); assert.deepEqual(await tooWide(), []); }
  await act('trSave').click(); if (await onlyToday().count()) await onlyToday().click(); await said('Workout saved'); assert.equal((await stored()).workouts[key()][0].out, true);
  await act('trStart', '[data-id="r1"]').or(act('trRoutine', '[data-id="r1"].tr-rt')).first().click(); if (await trPage() === 'routine') await page.getByRole('button', { name: 'Start workout' }).click();
  assert.equal(await inSet(0, 0, 'w').textContent(), '50'); assert.deepEqual(errors, []);
});

test('a saved workout is excluded and counted again, and the logbook has a view for them', async () => {
  const data = trained(); data.workouts[key(3)] = [{ ...structuredClone(data.workouts[key(7)][0]), id: 'w9', note: 'Hotel gym' }]; data.workouts[key(3)][0].exs[0].sets = sets(70, 5);
  await open(data); await toBook(); await routine('r1'); assert.match((await daysOf('Lat pulldown'))[0], /70 × 5 Best/); assert.equal(await act('trView', '[data-v="out"]').count(), 0);
  await act('trView', '[data-v="days"]').click(); await act('trPast', '[data-id="w9"]').click(); await act('trOut').click(); await pickOut('Whole workout').click(); await outDone(); assert.equal((await stored()).workouts[key(3)][0].out, true); assert.deepEqual(await trMisfits(), []); await act('trBack').click();
  assert.match(await act('trPast', '[data-id="w9"]').innerText(), /Excluded/); const out = act('trView', '[data-v="out"]');
  for (const width of [320, 360, 390]) { await page.setViewportSize({ width, height: 700 }); assert.deepEqual(await trMisfits(), []); assert.deepEqual(await tooWide(), []); }
  await act('trView', '[data-v="side"]').click(); assert.deepEqual(await daysOf('Lat pulldown'), ['70 × 5 Excluded', '50 × 10, 8 Best', '47.5 × 10, 9']); assert.match(await inBook('Lat pulldown').locator('.tr-gain').innerText(), /\+2.5 kg/);
  await act('trLift', `[data-id="${LAT}"]`).click(); assert.match(await page.locator('.tr-lr').first().innerText(), /70[\s\S]*Excluded/); assert.match(await page.locator('#trNow').innerText(), /^50/); await act('trBack').click();
  await out.click(); assert.equal(await act('trPast').count(), 1); assert.match(await act('trPast').innerText(), /Back day[\s\S]*Hotel gym[\s\S]*Lat pulldown[\s\S]*70 × 5/); assert.deepEqual(await tooWide(), []);
  await act('trPast').click(); await act('trOut').click(); await pickOut('Whole workout').click(); await outDone(); assert.equal('out' in (await stored()).workouts[key(3)][0], false); await act('trBack').click();
  assert.equal(await out.count(), 0); assert.equal(await act('trView', '[data-v="days"]').getAttribute('aria-pressed'), 'true'); assert.equal(await act('trPast').count(), 4); assert.deepEqual(errors, []);
});
test('an exercise that was only ever done in an excluded workout still opens', async () => {
  const data = trained(); data.workouts[key(1)][0].out = true; await open(data); await toBook(); await act('trLift', `[data-id="${SQUAT}"]`).click();
  assert.match(await page.locator('.tr-lr').innerText(), /85 kg[\s\S]*Excluded/); assert.equal(await page.locator('.tr-lift').count(), 0); await act('trBack').click(); await tab('trends'); assert.deepEqual(errors, []);
});

// What sticks out sideways, or is too low for a thumb, in Training and its sheets.
const trMisfits = () => page.evaluate(() => [...document.querySelectorAll('.tr *, .sheet *')].filter((e) => {
  const r = e.getBoundingClientRect(); if (!r.width || e.closest('svg') || e.classList.contains('tr-rest') || e.classList.contains('tr-tog')) return false; // those two have a larger area around them
  const b = getComputedStyle(e, '::before'), more = b.content !== 'none' && b.position === 'absolute' ? Math.max(0, -parseFloat(b.top)) + Math.max(0, -parseFloat(b.bottom)) : 0; // a small one can have a taller area to tap
  if (e.matches('button, input:not([type="checkbox"], [type="radio"]), textarea') && r.height + more < 43.5 && !e.classList.contains('tr-hb')) return true;
  if (r.right <= innerWidth + 1 && r.left >= -1) return false;
  for (let p = e.parentElement; p && !p.matches('.tr, .sheet'); p = p.parentElement) if (getComputedStyle(p).overflowX !== 'visible') return false;
  return true;
}).map((e) => `${e.tagName} ${e.className} ${Math.round(e.getBoundingClientRect().height)}`).slice(0, 5));
test('Home shows the week and what is next, and the card becomes the workout', async () => {
  await page.setViewportSize({ width: 320, height: 568 });
  await open(trained());
  const where = () => page.locator('.view-home > .card').evaluateAll((l) => l.map((e) => e.className.split(' ')[1])), card = page.locator('.th'), go = page.locator('.th-go');
  let at = await where(); assert.equal(at.indexOf('th'), at.indexOf('week') - 1);
  assert.match(await card.innerText(), /Next workout[\s\S]*Back day[\s\S]*Last time: Lat pulldown 50 kg × 10/);
  // Another routine than the one suggested.
  await act('trNextUp').click(); await act('trNextPick', '[data-id="r2"]').click();
  assert.match(await card.innerText(), /Legs/); await reopen(); assert.match(await card.innerText(), /Legs/);
  await act('trNextUp').click(); await act('trNextPick', '[data-id="r1"]').click();
  await go.click(); at = await where(); assert.equal(at[0], 'th'); // up to the top
  assert.match(await card.innerText(), /Lat pulldown[\s\S]*Set 1 of 2/); assert.match(await page.locator('.th-num').innerText(), /50\s*kg ×\s*10/);
  // The second exercise first, then back to the one that was left.
  await act('trExs').click(); await act('trGoEx', '[data-a="1"]').click(); assert.match(await card.innerText(), /Romanian deadlift/);
  await go.click(); assert.match(await card.innerText(), /Next: set 2 of 2/); assert.match(await page.locator('.th [data-rest]').textContent(), /^(3:00|2:5\d)$/);
  await act('trPause').first().click(); assert.match(await card.innerText(), /Paused at set 2/); await page.getByRole('button', { name: 'Resume' }).click();
  // Its rest, by a chip and by the plus. It is kept for the routine.
  await act('trRestNow').click(); await act('trRestAdd', '[data-n="5"]').click(); assert.equal(await page.locator('.tr-own-t b').textContent(), '3:05');
  await act('trRestSet', '[data-v="60"]').click(); assert.match(await page.locator('.th [data-rest]').textContent(), /^(1:00|0:5\d)$/);
  assert.equal((await stored()).routines[0].exs[1].rest, 60);
  await reopen(); await page.locator('.th-rest').waitFor(); // still on Home
  await page.getByRole('button', { name: 'Skip', exact: true }).click(); await go.click(); await page.getByRole('button', { name: 'Skip', exact: true }).click();
  assert.match(await card.innerText(), /Lat pulldown/); assert.equal(await page.locator('.th-prog .on').count(), 2);
  // Into the whole workout and straight back.
  await act('trLog').click(); await page.locator('.tr-p-log').waitFor(); await act('trBack').click(); await card.waitFor();
  await page.locator('.th-num').click(); await act('padStep', '[data-n="5"]').click(); await act('padGo').click(); await act('padGo').click();
  await page.getByRole('button', { name: 'Skip', exact: true }).click(); await go.click();
  assert.match(await card.innerText(), /All 4 sets done/); assert.equal(await page.locator('.th-rest').count(), 0); // no rest after the last
  await go.click(); await page.getByRole('button', { name: 'Save workout' }).click(); await said('Workout saved');
  const st = await stored(); assert.equal(st.workouts[key()][0].exs[0].sets[0].w, 55); assert.equal(st.ui.next, undefined);
});

test('the end of a rest is heard and seen, and the rest timer can be off', async () => {
  await page.addInitScript(() => { window.beeps = 0; const start = OscillatorNode.prototype.start; OscillatorNode.prototype.start = function (...a) { window.beeps++; return start.apply(this, a); }; });
  const soon = trained(); soon.routines[0].exs[0].rest = 1;
  await open(soon); await page.locator('.th-go').click(); await page.locator('.th-go').click();
  await page.getByText('Rest is over').waitFor(); assert.equal(await page.evaluate(() => window.beeps), 3); assert.equal(await page.locator('.th-go').textContent(), 'Set done');
  await tab('settings'); const set = page.locator('.card', { hasText: 'Rest timer' });
  await set.locator('select').selectOption('90'); let st = await stored(); assert.deepEqual(st.routines.map((r) => r.exs.map((e) => e.rest)), [[1, 180], [90]]);
  await act('trRestOpt', '[data-k="restAlert"][data-v="0"]').click(); await act('trRestOpt', '[data-k="restOn"][data-v="0"]').click(); assert.equal(await set.locator('select').count(), 0);
  await tab('home'); await page.locator('.th-go').click(); assert.equal(await page.locator('.th-rest').count(), 0); assert.match(await page.locator('.th').innerText(), /Romanian deadlift/);
  st = await stored(); assert.deepEqual([st.profile.restOn, st.profile.restAlert, st.live.restEnd], [false, false, null]);
});

test('old workouts are imported from Settings, Training, and Muscles shows them under All time', async () => {
  const old = trained(), w = old.workouts[key(7)][0]; old.workouts = { [key(340)]: [w] }; old.entries = { [key(3)]: { w: 60 } }; old.profile.height = 150;
  const file = (name, text) => ({ name, mimeType: 'application/json', buffer: Buffer.from(text) }), pick = (f) => page.locator('.sheet input[type="file"]').setInputFiles(f);
  await page.setViewportSize({ width: 320, height: 568 });
  await open(demo()); assert.equal(await page.locator('.th').count(), 0); // Home has no card for who doesn't train
  await tab('settings');
  await page.locator('.card', { hasText: '0 workouts saved' }).getByRole('button', { name: 'Import workouts' }).click();
  await pick(file('a.json', 'date,weight')); await page.getByText('That isn’t a Kaeji file.').waitFor();
  await pick(file('b.json', JSON.stringify({ app: 'kaeji', entries: {} }))); await page.getByText('There are no workouts in that file.').waitFor();
  await pick(file('c.json', JSON.stringify({ app: 'kaeji', ...old })));
  await page.locator('.sheet input[name="rpart"]').first().waitFor({ state: 'attached' }); // the file is read first
  assert.deepEqual(await page.locator('.sheet input[name="rpart"]').evaluateAll((l) => l.map((e) => e.value)), ['workouts', 'routines']); // not the weights or the profile in it
  await page.getByRole('button', { name: 'Import selected' }).click(); await said('Imported workouts, routines and exercises');
  const st = await stored(); assert.equal(st.profile.height, 175); assert.notEqual(st.entries[key(3)].w, 60); assert.equal(st.routines.length, 2);
  await page.locator('.card', { hasText: '1 workout saved' }).waitFor();
  await tab('home'); await openTraining(); await act('trTab', '[data-p="muscles"]').click();
  assert.equal(await act('trSpan', '[aria-pressed="true"]').textContent(), 'All time'); await act('trParts', '[data-v="Back"]').click();
  assert.equal(await page.locator('.tr-mrow', { hasText: 'Lats' }).locator('b').textContent(), '2');
  assert.deepEqual(await trMisfits(), []);
  await page.locator('.tr-mrow', { hasText: 'Lats' }).click(); await page.getByText('sets in all').waitFor(); await act('trBack').click();
  await act('trSpan', '[data-v="28"]').click(); await page.getByText('No workouts in this time yet.').waitFor();
});

for (const theme of ['light', 'dark']) {
  test(`every page of Training fits the narrowest phone, ${theme}, with long names in pounds`, async () => {
    await page.setViewportSize({ width: 320, height: 568 });
    const LONG = 'Pull and posterior chain with extra arms at the end, Thursdays', data = trained({ ui: { theme } });
    data.profile.units = 'imperial'; data.routines[0].name = LONG; data.routines[0].exs[0].note = 'Verylongwordwithoutanyspaces'.repeat(12);
    data.workouts[key(7)][0].name = LONG; data.workouts[key(7)][0].exs[0].sets = sets(102.0583, 12, 10);
    await open(data); await openTraining();
    const fits = async (what) => assert.deepEqual(await trMisfits(), [], what), sheet = async (b, what) => { await b.click(); await page.locator('.sheet').waitFor(); await page.waitForTimeout(350); await fits(what); await page.keyboard.press('Escape'); await page.locator('#sheets:not(.on)').waitFor({ state: 'attached' }); };
    await fits('home'); await act('trWeek').first().click(); await fits('an earlier week');
    await act('trRoutine', '.tr-btn2').click(); await fits('routine');
    await act('trPick').click(); await fits('pick');
    await act('trGroup', '[data-v="Back"]').click(); await fits('pick a part');
    await act('trGuide').first().click(); await fits('guide');
    await act('trEdit').click(); await fits('edit'); await act('trCopyFrom').click(); await fits('copy muscles'); await act('trBack').click(); await act('trBack').click(); await act('trBack').click(); await act('trBack').click(); await act('trBack').click();
    await page.getByRole('button', { name: 'Start workout' }).click(); await tickSet(0, 0); await fits('log');
    await act('trOpenEx', '[data-a="1"]').click(); await tickSet(1, 0); await tickSet(1, 1); await fits('exercise done'); await act('trOpenEx', '[data-a="0"]').click();
    await sheet(inSet(0, 1, 'w'), 'pad'); await sheet(act('trNote'), 'note'); await sheet(act('trRest'), 'rest'); await sheet(act('trMore'), 'more');
    await inSet(0, 1, 'w').click(); await page.waitForTimeout(350); const foot = await act('padGo').boundingBox(); assert.ok(foot.y + foot.height <= 568, 'the pad is cut off'); await page.keyboard.press('Escape');
    await act('trFinish').click(); await fits('finish');
    await act('trSave').click(); await onlyToday().click(); await act('trTab', '[data-p="book"]').click(); await fits('logbook'); await sheet(act('trExport'), 'save a copy');
    await act('trLift').first().click(); await fits('lift'); await act('trBack').click();
    await act('trCell').first().click(); await act('trPast').click(); await fits('saved workout'); await act('trBack').click();
    await act('trTab', '[data-p="muscles"]').click(); await fits('muscles'); await act('trParts', '[data-v="Back"]').click(); await fits('muscles of a group'); await act('trMuscle', '[data-id="lats"].tr-row').click(); await fits('muscle');
  });
}

/* ---------- sets that are held ---------- */
const PLANK = { id: 'rp', name: 'Core', exs: [{ ex: 'kj-plank', sets: 2, rest: 90, note: '' }, { ex: LAT, sets: 1, rest: 90, note: '' }] };
const core = (last = [45, 40], more = {}) => { const d = trained(more); d.routines = [PLANK]; d.workouts = last ? { [key(7)]: [{ id: 'p1', routine: 'rp', name: 'Core', secs: 600, note: '', exs: [{ ex: 'kj-plank', name: 'Plank', note: '', sets: last.map((t) => ({ w: 0, t })) }] }] } : {}; return d; };
// As if this many seconds of the hold had gone by.
const heldFor = (n) => page.evaluate(async (s) => { const { state } = await import('/src/lib/store.js'); state.live.hold.from = Date.now() - s * 1000 - 60; }, n);
const holdText = (t) => page.locator('.sheet.tr-hold [data-hold-say]', { hasText: t }).waitFor();

test('a plank is timed on a big screen, can be made small, and the seconds are saved as they were', async () => {
  await page.addInitScript(() => { window.beeps = 0; const start = OscillatorNode.prototype.start; OscillatorNode.prototype.start = function (...a) { window.beeps++; return start.apply(this, a); }; });
  await open(core()); await openTraining(); await page.getByRole('button', { name: 'Start workout' }).click();
  await page.getByRole('button', { name: 'Start set 1, Plank' }).click();
  const big = page.locator('.sheet.tr-hold'), num = big.locator('[data-hold]'); await holdText('Get into position'); assert.match(await num.textContent(), /^[45]$/);
  await act('trHoldMore').click(); assert.match(await num.textContent(), /^(10|9)$/);
  await heldFor(-2); await num.filter({ hasText: /^1$/ }).waitFor(); await holdText('Last time 45 s'); assert.ok(await page.evaluate(() => window.beeps) >= 1); // it starts by itself
  const beeps = await page.evaluate(() => window.beeps); await heldFor(44); await num.filter({ hasText: '44' }).waitFor(); await holdText('Same as last time'); assert.equal(await page.evaluate(() => window.beeps), beeps + 2);
  await heldFor(47); await holdText('Longer than last time');
  await page.getByRole('button', { name: 'Count down' }).click(); await heldFor(48); await holdText('48 seconds in all'); assert.equal(await num.textContent(), '+3');
  await page.getByRole('button', { name: '5 seconds more' }).click(); await holdText('seconds to go'); await page.getByRole('button', { name: 'Count up' }).click();
  await page.getByRole('button', { name: 'Make the timer small' }).click(); assert.equal(await big.count(), 0); assert.equal((await stored()).live.hold.small, true);
  await page.locator('.tr-bar-h').waitFor(); assert.equal(await page.locator('.tr-start').count(), 0); await reopen(); await page.locator('.tr-bar-h').waitFor(); assert.equal(await big.count(), 0); // still small
  await act('trHoldBig').click(); await big.waitFor(); await reopen(); await big.waitFor(); // and still big
  await heldFor(48); await num.filter({ hasText: '48' }).waitFor(); await big.locator('.tr-btn').click();
  assert.equal(await big.count(), 0); assert.equal(await inSet(0, 0, 'n').textContent(), '48'); await page.locator('[data-rest]').waitFor();
  const { live } = await stored(); assert.deepEqual([live.exs[0].sets[0].t, live.exs[0].sets[0].done, live.hold], [48, true, undefined]);
  await page.getByRole('button', { name: 'Start set 2, Plank' }).click(); assert.equal(await page.locator('[data-rest]').count(), 0); await page.locator('.sheet').getByRole('button', { name: 'Cancel' }).click(); // nothing is kept
  await inSet(0, 1, 'n').click(); await padType('3', '3'); await act('padGo').click(); // typing it still works
  assert.equal(await page.locator('.tr-start').count(), 0); await act('trFinish').first().click(); await page.getByRole('button', { name: 'Save workout' }).click(); await said('Workout saved');
  assert.deepEqual((await stored()).workouts[key()][0].exs[0].sets, [{ w: 0, t: 48 }, { w: 0, t: 33 }]);
});

test('Home times a plank too, the first one without a time to go by, and ticking it ends the timer', async () => {
  await open(core(null)); await page.locator('.th-go').click();
  const go = page.locator('.th-go'); assert.equal(await go.textContent(), 'Start set 1'); await page.locator('.th-end').getByRole('button', { name: 'Set done' }).waitFor();
  await go.click(); await heldFor(20); await holdText('seconds'); assert.equal(await page.locator('.ho-bar').count(), 0);
  await page.locator('button.ho-n').click(); await said('Plank, 20 s'); assert.equal((await stored()).live.exs[0].sets[0].t, 20);
  await go.or(page.locator('.th-rest')).first().waitFor(); await act('trRestBy', '[data-n="0"]').click(); assert.equal(await go.textContent(), 'Start set 2');
  const clock = () => page.evaluate(() => document.body.dataset.top); assert.equal(await clock(), 'ink'); await go.click(); assert.equal(await clock(), 'page'); // the phone's clock can be read over it
  await page.keyboard.press('Escape'); assert.equal(await clock(), 'ink'); await heldFor(8); await page.locator('.th-hold', { hasText: 'The set before 20 s' }).waitFor();
  await act('trHoldBig').click(); await heldFor(21); await holdText('Longer than the set before'); await page.keyboard.press('Escape'); await page.locator('.th-hold').getByRole('button', { name: 'Stop' }).click();
  assert.match(await page.locator('.th').innerText(), /Lat pulldown/); assert.equal((await stored()).live.exs[0].sets[1].t, 21);
  await act('trRestBy', '[data-n="0"]').click(); assert.equal(await go.textContent(), 'Set done'); // not timed
});

test('left and right, and a weight, are timed one after the other', async () => {
  const d = core(null); d.exOwn = [{ id: 'own-h', name: 'Bench press hold', kit: 'Barbell', main: ['mid-chest'], help: [], count: 't' }, { id: 'own-s', name: 'Side plank', kit: 'Bodyweight', main: ['obliques'], help: [], count: 't', sided: true, sides: 'L' }];
  d.routines = [{ ...PLANK, exs: [{ ex: 'own-s', sets: 1, rest: 0, note: '' }, { ex: 'own-h', sets: 1, rest: 0, note: '' }] }];
  await open(d); await openTraining(); await page.getByRole('button', { name: 'Start workout' }).click();
  await page.getByRole('button', { name: 'Start set 1, left' }).click(); await heldFor(31); await page.locator('.tr-hold .tr-btn').click();
  await page.getByRole('button', { name: 'Start set 1, right' }).click(); await heldFor(29); await page.locator('.tr-hold .tr-btn').click();
  await act('trNext').click(); await act('trHold').click(); await heldFor(23); await page.locator('.tr-hold .tr-btn').click();
  const [side, bench] = (await stored()).live.exs; assert.deepEqual([side.sets[0].L.t, side.sets[0].R.t, side.sets[0].t, bench.sets[0].t], [31, 29, 29, 23]);
});

test('your own exercise can be one that is held, and the form says it gets a timer', async () => {
  await open(trained()); await openTraining(); await act('trRoutine', '.tr-btn2').click(); await act('trPick').click(); await page.locator('#trQ').fill('Bench press hold'); await act('trOwn').first().click();
  assert.equal(await page.getByText('Each set gets a Start button with a timer.').count(), 0);
  await act('trKit', '[data-v="Barbell"]').click(); await act('trCount', '[data-v="t"]').click(); await page.getByText('Each set gets a Start button with a timer.').waitFor();
  await act('trTapPart', '[data-id="mid-chest"]').last().click(); await act('trSaveEx').click();
  const [e] = (await stored()).exOwn; assert.deepEqual([e.name, e.kit, e.count], ['Bench press hold', 'Barbell', 't']);
});

for (const [width, height] of [[320, 568], [390, 844]]) {
  test(`the timer fits a phone of ${width} by ${height}, also past a thousand seconds`, async () => {
    await page.setViewportSize({ width, height }); await open(core([1000, 40], { ui: { holdWay: 'down' } })); await page.locator('.th-go').click(); await page.locator('.th-go').click();
    for (const n of [-3, 0, 7, 1200]) {
      await heldFor(n); await page.waitForTimeout(400);
      assert.deepEqual(await page.locator('.sheet.tr-hold').evaluate((s) => [...s.querySelectorAll('button, b, p, [data-hold]')].filter((e) => { const r = e.getBoundingClientRect(); return r.left < -1 || r.right > innerWidth + 1 || r.top < 0 || r.bottom > innerHeight || e.scrollWidth > e.clientWidth + 1 && e.clientWidth; }).map((e) => e.className || e.textContent).concat(s.scrollHeight > s.clientHeight + 1 ? ['it scrolls'] : [])), [], `${n} s`);
    }
    await page.keyboard.press('Escape'); assert.deepEqual(await tooWide(), []); await act('trLog').click(); await page.locator('.tr-bar-h').waitFor(); assert.deepEqual(await trMisfits(), []);
  });
}

/* ---------- warm-ups ---------- */
const warmTick = (b) => act('trTick', `[data-side="W"][data-b="${b}"]`), warmPad = (b, f) => act('trPad', `[data-side="W"][data-b="${b}"][data-f="${f}"]`);
const fill = async (w, n) => { await padType(...w); await act('padGo').click(); await padType(...n); await act('padGo').click(); };

test('someone new adds warm-ups, which rest shorter, count for nothing and are there next time', async () => {
  await page.setViewportSize({ width: 320, height: 640 });
  await open(); await pick('Training').click(); await start(); await page.locator('.nav').waitFor();
  await put((s) => { s.routines = [{ id: 'r1', name: 'Push day', exs: [{ ex: 'ex-0025', sets: 2, rest: 120, note: '' }] }]; }); await reopen(); await openTraining(); await page.getByRole('button', { name: 'Start workout' }).click();
  const live = async () => (await stored()).live, left = async () => { const { restEnd } = await live(); return Math.round((restEnd - Date.now()) / 1000); };
  assert.equal(await act('trRest', '[data-warm]').count(), 0); await act('trAddWarm').click(); assert.match(await act('trCopy').first().innerText(), /^Warm-up\s*New$/); assert.deepEqual(await trMisfits(), []);
  await warmTick(0).click(); await page.locator('.sheet.tr-pad', { hasText: 'Warm-up' }).waitFor(); await fill('40', ['1', '0']); // nothing to go by, so it asks
  assert.ok(Math.abs(await left() - 60) < 4, 'a minute after a warm-up'); assert.equal(await page.locator('.tr-ex.open .tr-of').textContent(), '0 of 2');
  await act('trAddWarm').click(); assert.match(await act('trCopy').nth(1).innerText(), /^Warm-up 2/); await act('trSkipSet').click(); await said('warm-up 2 skipped'); assert.equal((await live()).exs[0].warm.length, 1);
  await page.locator('#toast button').click(); assert.equal((await live()).exs[0].warm.length, 2); await warmPad(1, 'w').click(); await fill('60', ['5']);
  await act('trRestNow').click(); await page.locator('.sheet h2', { hasText: 'Rest after a warm-up' }).waitFor(); await act('trRestSet', '[data-v="90"]').click(); assert.ok(Math.abs(await left() - 90) < 5);
  let st = await stored(); assert.deepEqual([st.routines[0].exs[0].warmRest, st.routines[0].exs[0].rest], [90, 120]); assert.match(await act('trRest', '[data-warm]').innerText(), /Rest 1:30/); assert.deepEqual(await trMisfits(), []);
  await inSet(0, 0, 'w').and(page.locator(':not([data-side])')).click(); await fill('80', ['8']); assert.ok(Math.abs(await left() - 120) < 4); assert.equal(await act('trAddWarm').count(), 0); assert.equal(await act('trRest', '[data-warm]').count(), 0);
  await act('trTick', ':not([data-side])[data-b="1"]').click(); await act('trFinish').first().click();
  assert.match(await page.locator('.tr-big').innerText(), /2\s*sets, plus 2 warm-ups\s*1,280\s*kg/); assert.deepEqual(await trMisfits(), []); await act('trSave').click(); await said('Workout saved'); assert.equal(await page.locator('.sheet').count(), 0, 'no question about changes');
  st = await stored(); const [e] = st.workouts[key()][0].exs; assert.deepEqual([e.warm, e.sets.length], [[{ w: 40, r: 10 }, { w: 60, r: 5 }], 2]);
  // The next one, from Home: both are there, and only need a tick.
  await page.getByRole('button', { name: 'Start workout' }).click(); assert.match(await act('trCopy').nth(1).innerText(), /Warm-up 2\s*60 × 5/); assert.equal(await warmPad(1, 'w').textContent(), '60');
  await act('trBack').click(); await page.locator('[data-tab="home"]').first().click(); const card = page.locator('.th-live');
  assert.match(await card.innerText(), /Warm-up 1 of 2/); assert.equal(await page.locator('.th-go').textContent(), 'Warm-up done'); assert.match(await card.innerText(), /Skip warm-up/); assert.deepEqual(await card.evaluate((c) => [...c.querySelectorAll('*')].filter((e) => e.getBoundingClientRect().right > innerWidth).length), 0);
  await page.locator('.th-go').click(); assert.match(await card.innerText(), /Next: warm-up 2 of 2/); await act('trSkipSet').click(); assert.match(await card.innerText(), /Next: set 1 of 2/);
  assert.deepEqual((await live()).exs[0].warm.map((s) => [s.w, s.r, s.done]), [[40, 10, true]]);
});

test('the logbook leaves warm-ups out until they are shown, and then every page of it has them', async () => {
  const data = trained(), ex = data.workouts[key(7)][0].exs[0]; ex.warm = sets(30, 10); ex.sets = [[40, 10], [45, 8], [45, 7], [50, 6], [52.5, 5], [55, 4], [57.5, 3], [60, 2], [40, 12], [40, 11]].map(([w, r]) => ({ w, r }));
  await page.setViewportSize({ width: 320, height: 640 }); await open(data); await toBook(); await routine('r1');
  const line = '40 × 10 45 × 8, 7 50 × 6 52.5 × 5 55 × 4 57.5 × 3 60 × 2 40 × 12, 11';
  assert.deepEqual(await daysOf('Lat pulldown'), [`${line} Best`, '47.5 × 10, 9']); assert.deepEqual(await trMisfits(), []); assert.deepEqual(await tooWide(), []);
  await act('trCell').first().click(); assert.equal(await page.locator('.sheet .tr-did').count(), 1); await page.locator('.tr-x').click();
  await act('trWarmUps').click(); assert.equal(await act('trWarmUps').textContent(), 'Hide warm-ups'); assert.deepEqual((await daysOf('Lat pulldown')).slice(1), [`30 × 10 ${line} Best`, '– 47.5 × 10, 9']); assert.equal(await page.locator('.tr-bk.warm').count(), 1);
  assert.deepEqual(await trMisfits(), []); assert.deepEqual(await tooWide(), []);
  await act('trLift', `[data-id="${LAT}"]`).click(); assert.match(await page.locator('.tr-lr').first().innerText(), /Warm-up 30 × 10/); assert.deepEqual(await tooWide(), []); await act('trBack').click();
  await act('trCell').first().click(); assert.match(await page.locator('.sheet').innerText(), /Warm-up\s*30\s*kg\s*10 reps\s*Sets/); await act('trPast').click();
  await act('trPad', '[data-side="W"][data-f="w"]').click(); await fill('35', ['9']); assert.deepEqual((await stored()).workouts[key(7)][0].exs[0].warm, [{ w: 35, r: 9 }]); assert.deepEqual(await trMisfits(), []);
  await act('trPastSet', '[data-side="W"]').click(); assert.equal((await stored()).workouts[key(7)][0].exs[0].warm.length, 0); await page.locator('#toast button').click(); assert.equal((await stored()).workouts[key(7)][0].exs[0].warm.length, 1);
  await act('trBack').click(); await act('trView', '[data-v="days"]').click(); assert.equal(await act('trWarmUps').count(), 0); await act('trView', '[data-v="side"]').click(); await act('trWarmUps').click(); assert.equal((await stored()).ui.warmUps, false);
});
