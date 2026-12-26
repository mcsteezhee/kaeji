// Walks through the main screens in WebKit, the engine Safari and the iOS app use, on an iPhone-sized page.
// Run with `npm run screens` (once before: npx playwright install webkit). The Android and iOS shells are not covered.
import { after, afterEach, before, beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { devices, webkit } from 'playwright';

const PORT = process.env.SCREENS_PORT || 8799, URL_ = `http://localhost:${PORT}/`;
let server, browser, context, page, errors;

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

const stored = () => page.evaluate(() => JSON.parse(localStorage.getItem('kaeji:v1')));
// Home and Trends are at the bottom, Settings is the gear at the top, and Food opens from its card on Home.
const tab = async (t) => {
  if (t === 'settings') { await page.locator('header').getByRole('button', { name: 'Settings' }).click(); return; }
  await page.locator(`.nav [data-tab="${t === 'food' ? 'home' : t}"]`).click();
  if (t === 'food') await page.getByRole('button', { name: 'Open Food' }).click();
};
// #app clips whatever sticks out, so the page itself never gets wider: measure the content. Parts that scroll sideways are fine.
const tooWide = () => page.evaluate(() => [...document.querySelectorAll('.view *')].filter((e) => {
  if (e.getBoundingClientRect().right <= innerWidth + 1) return false;
  for (let p = e.parentElement; p && !p.matches('.view'); p = p.parentElement) if (getComputedStyle(p).overflowX !== 'visible') return false;
  return true;
}).map((e) => `${e.tagName} ${e.getAttribute('class') || ''}`).slice(0, 5));
async function open(data) {
  if (data) await context.addInitScript((s) => { if (!localStorage.getItem('kaeji:v1')) localStorage.setItem('kaeji:v1', s); }, JSON.stringify(data));
  await page.goto(URL_);
  await page.locator('#splash.gone').waitFor({ state: 'attached' });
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
  page = await context.newPage();
  errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
});
afterEach(async () => { await context.close(); assert.deepEqual(errors, [], 'errors on the page'); });

test('a new user can set up kaeji', async () => {
  await open();
  await page.locator('[name="height"]').fill('175');
  await page.getByRole('button', { name: 'Start tracking' }).click();
  await page.locator('.nav').waitFor();
  assert.equal((await stored()).profile.height, 175);
});

test('every tab opens and fits the screen', async () => {
  await open(demo());
  for (const [t, text] of [['home', 'Weight this week'], ['food', 'Logged'], ['trends', 'Composition'], ['settings', 'Your data']]) {
    await tab(t);
    await page.locator('#app').getByText(text).first().waitFor();
    assert.deepEqual(await tooWide(), [], `${t} is wider than the screen`);
  }
});

test('Food opens from its card on Home without a calorie goal too, and the arrow goes back', async () => {
  const data = demo();
  delete data.profile.kcalGoal;
  await open(data);
  await page.locator('.kcal-today').click();
  await page.getByRole('heading', { name: 'Food', exact: true, level: 1 }).waitFor();
  await page.locator('.set-target').getByText('Set a calorie goal').waitFor();
  assert.equal(await page.locator('#sheets.on').count(), 0);
  assert.equal(await page.locator('.nav-b.on').innerText(), 'Home'); // Food belongs to Home
  await page.getByRole('button', { name: 'Back to Home' }).click();
  await page.locator('.view-home').waitFor();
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

test('Gym and Period are coming soon: tapping them or sliding onto them does nothing', async () => {
  await open(demo());
  const fab = page.locator('.nav-fab'), menu = page.locator('.nav.pm-on'), mid = async (l) => { const b = await l.boundingBox(); return [b.x + b.width / 2, b.y + b.height / 2]; };
  const nothing = async (why) => { assert.equal(await page.locator('#sheets.on').count(), 0, why); assert.equal(await page.locator('.view-home').count(), 1, why); };
  for (const name of ['Gym', 'Period']) {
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
  assert.deepEqual([...all].sort((a, b) => b.y - a.y).map((o) => o.name), ['Food', 'Weight', 'Gym', 'Period']); // from the bottom up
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

test('logging food from an AI reply', async () => {
  await open(demo());
  await tab('food');
  await page.locator('[data-act="mealAdd"][data-meal="dinner"]').click();
  await page.getByRole('tab', { name: 'Your AI' }).or(page.locator('.food-tabs button', { hasText: 'Your AI' })).first().click();
  await page.locator('#aiReply').fill('KAEJI {"items":[{"name":"Laksa","g":500,"kcal":590,"p":25,"c":60,"f":28}]}');
  await page.locator('[data-act="draftSave"]').click();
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

test('the weight steps fit five digits on the smallest iPhone, and open their day', async () => {
  const data = demo();
  data.profile.decimals = 2;
  for (let i = 0; i < 35; i++) data.entries[key(i)].w = 100.23 + i * 0.05;
  await page.setViewportSize({ width: 320, height: 568 });
  await open(data);
  assert.deepEqual(await tooWide(), []);
  const over = await page.evaluate(() => [...document.querySelectorAll('.day.has .ds')].filter((e) => {
    const r = document.createRange(); r.selectNodeContents(e);
    return r.getBoundingClientRect().width > e.getBoundingClientRect().width - 2;
  }).map((e) => e.textContent));
  assert.deepEqual(over, []);
  await page.locator('.day.today').click();
  assert.equal(await page.locator('.sheet [name="date"]').inputValue(), key());
});

test('a fat gain is red, but grey for someone who chose to gain weight', async () => {
  const data = demo();
  data.entries[key()].waist = 90;
  await open(data);
  const fat = page.locator('.tile[data-k="fm"] .dl');
  assert.match(await fat.getAttribute('class'), /bad/);
  await page.evaluate(() => { const s = JSON.parse(localStorage.getItem('kaeji:v1')); s.profile.rate = 0.25; localStorage.setItem('kaeji:v1', JSON.stringify(s)); });
  await open();
  assert.match(await fat.getAttribute('class'), /flat/);
  assert.match(await page.locator('.tile[data-k="waist"] .dl').getAttribute('class'), /flat/);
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
  await page.locator('.day.today').click(); // today's step opens it, logged or not
  await page.locator('.sheet [name="w"]').waitFor();
});

test('food can be logged to yesterday from the sheet, and what was typed stays', async () => {
  await open(demo());
  await page.locator('.nav-fab').click();
  await page.locator('[data-pm="foodLog"]').click();
  await page.locator('.food-tabs button', { hasText: 'Manually' }).click();
  await page.locator('.sheet [name="name"]').fill('Oats');
  assert.equal(await page.locator('#logDay').textContent(), 'Today');
  assert.ok(await page.locator('.log-day').getByRole('button', { name: 'Next day' }).isDisabled());
  await page.locator('.log-day').getByRole('button', { name: 'Previous day' }).click();
  assert.equal(await page.locator('#logDay').textContent(), 'Yesterday');
  assert.equal(await page.locator('.sheet [name="name"]').inputValue(), 'Oats');
  await page.locator('.log-pick input').fill(key(3)); // the calendar
  assert.notEqual(await page.locator('#logDay').textContent(), 'Yesterday');
  await page.locator('.log-pick input').fill(key(1));
  assert.equal(await page.locator('#logDay').textContent(), 'Yesterday');
  await page.locator('.sheet [name="kcal"]').fill('300');
  await page.locator('.sheet').getByRole('button', { name: 'Add', exact: true }).click();
  await page.locator('.logged').getByText('Oats').waitFor();
  const { food } = await stored();
  assert.equal(food[key(1)].at(-1).name, 'Oats');
  assert.ok(!food[key()].some((x) => x.name === 'Oats'));
});

test('the AI steps fit the narrowest phone, whichever AI is picked', async () => {
  await page.setViewportSize({ width: 320, height: 568 });
  const data = demo();
  data.ui = { ...data.ui, pet: { off: true } }; // its level-up show would cover the sheet
  await open(data);
  await page.locator('.nav-fab').click();
  await page.locator('[data-pm="foodLog"]').click();
  await page.locator('.food-tabs button', { hasText: 'Your AI' }).click();
  const ais = page.locator('.sheet .ai-pick .chip');
  for (let i = 0; i < await ais.count(); i++) {
    await ais.nth(i).click();
    const over = await page.locator('.sheet').evaluate((s) => { const box = s.querySelector('.ai-steps').getBoundingClientRect();
      return [...s.querySelectorAll('.ai-pick .chip, .ai-steps .btn')].filter((b) => b.getBoundingClientRect().right > box.right + 1 || b.scrollWidth > b.clientWidth + 1).map((b) => b.textContent.trim()); });
    assert.deepEqual(over, [], await ais.nth(i).textContent());
  }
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

test('the blob stays off Settings', async () => {
  await open(demo());
  await page.locator('#pet').waitFor({ state: 'attached' });
  await tab('settings');
  assert.equal(await page.locator('#pet').count(), 0);
  await tab('food');
  await page.locator('#pet').waitFor({ state: 'attached' });
});

test('searching the food list', async () => {
  await open(demo());
  await tab('food');
  await page.locator('[data-act="mealAdd"]').first().click();
  await page.locator('.food-tabs button', { hasText: 'Search' }).click();
  await page.locator('#flQ').fill('laksa');
  await page.locator('.fl-res').getByText('Laksa', { exact: true }).first().waitFor();
});

test('kilojoules: goals and food are shown and typed in kJ, and saved in kcal', async () => {
  await open(demo());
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
  await page.locator('.food-tabs button', { hasText: 'Manually' }).click();
  await page.locator('.sheet [name="name"]:focus').waitFor(); // autofocus lands a moment after the sheet opens, and would pull the 500 into the name
  await page.locator('.sheet [name="name"]').fill('Oats');
  await page.locator('.sheet [name="kcal"]').fill('500');
  await page.locator('.sheet').getByRole('button', { name: 'Add', exact: true }).click();
  await page.locator('.logged .fi', { hasText: 'Oats' }).getByText('500', { exact: true }).waitFor();
  assert.equal((await stored()).food[key()].at(-1).kcal, 119.5);
  assert.equal(await page.locator('#app').getByText('kcal').count(), 0);
  await page.locator('#wkChart').getByText('Energy').first().waitFor();
});

test('dark mode stays on after a restart', async () => {
  await open(demo());
  await page.locator('header button').first().click();
  await page.locator('html[data-theme="dark"]').waitFor();
  await page.reload();
  await page.locator('html[data-theme="dark"]').waitFor();
});

// The blob picks its moves at random, so this uses the same random numbers every time, and only asks that it takes a
// few walks. The clock stands still at noon, or the blob would fall asleep. Its rests are shorter; its moves run at normal speed.
test('the blob leaves when a note opens where it stands', async () => {
  await page.setViewportSize({ width: 390, height: 844 }); // tall enough for it to stand under the note
  await open({ ...demo(), burn: { [key(0)]: [{ id: 'b1', kcal: 300 }] } }); // it stands between the two labels of the split bar
  await page.addStyleTag({ content: '#app .band { display: none } main :not(.logged) { background: none !important; border-color: transparent !important }' }); // no other edge to stand on
  await tab('food');
  // The moment it stands where the note will open, the note is opened. Then nothing may overlap, now or once it is back.
  const over = await page.evaluate(() => new Promise((done, fail) => {
    setTimeout(() => fail(new Error('the blob never stood under the bonus')), 20000);
    const box = (n) => n.getBoundingClientRect(), note = document.querySelector('.wk-bonus');
    const wait = setInterval(() => {
      const pet = document.querySelector('#pet:not([hidden])'), top = box(note).bottom; if (!pet) return;
      const b = box(pet); if (b.top < top || b.top > top + 60) return;
      clearInterval(wait); note.open = true;
      let hits = 0, n = 0; const t0 = performance.now();
      const look = () => {
        const q = document.querySelector('#pet:not([hidden])');
        if (n++ > 2 && q) { const c = box(q); hits += [...note.querySelectorAll('p')].some((x) => c.left < box(x).right && c.right > box(x).left && c.top < box(x).bottom - 1 && c.bottom > box(x).top + 1); }
        if (performance.now() - t0 < 2500) requestAnimationFrame(look); else done(hits);
      }; requestAnimationFrame(look);
    }, 30);
  }));
  assert.equal(over, 0);
});

test('the blob walks instead of only popping up', async () => {
  const noon = new Date(); noon.setHours(12, 0, 0, 0);
  await page.clock.setFixedTime(noon);
  await page.addInitScript(() => {
    let n = 7; Math.random = () => (n = (n * 16807) % 2147483647) / 2147483647;
    const later = window.setTimeout; window.setTimeout = (f, ms, ...a) => later(f, ms >= 3900 && ms <= 9000 ? ms / 20 : ms, ...a);
    window.walks = 0; window.walking = false;
    new MutationObserver((list) => list.forEach(({ target: t }) => { if (t.id === 'pet' && t.classList.contains('walk') !== window.walking) { window.walking = !window.walking; window.walks += window.walking; } }))
      .observe(document, { subtree: true, childList: true, attributes: true, attributeFilter: ['class'] });
  });
  await open(demo());
  await tab('food');
  await page.waitForFunction(() => window.walks >= 3, null, { timeout: 40000 });
});

// Puts it to sleep, then redraws the page in several ways. It may never be seen awake, nor leave.
test('the blob sleeps on when the day or the chart changes, or the page scrolls', async () => {
  await page.addInitScript(() => {
    let n = 7919; Math.random = () => (n = (n * 16807) % 2147483647) / 2147483647;
    const RealDate = Date, noon = new RealDate(); noon.setHours(12, 0, 0, 0);
    window.skew = noon - RealDate.now(); // the clock starts at noon, and can be put forward
    window.Date = class extends RealDate { constructor(...a) { if (a.length) super(...a); else super(RealDate.now() + window.skew); } static now() { return RealDate.now() + window.skew; } };
    const later = window.setTimeout; window.setTimeout = (f, ms, ...a) => later(f, ms >= 3900 ? ms / 15 : ms, ...a);
  });
  await open(demo());
  await tab('food');
  await page.locator('#pet:not([hidden])').waitFor();
  await page.evaluate(() => { window.skew += 70e3; }); // long enough without a tap to nod off
  await page.locator('#pet:not([hidden]) :is(.pb-bed, .pb-doze)').waitFor();
  await page.evaluate(() => {
    window.skew += 130e3; window.woke = 0; window.left = 0; // now it sleeps until something wakes it
    const look = () => { const e = document.querySelector('#pet:not([hidden])'); if (!e) window.left++; else if (!e.querySelector('.pb-bed, .pb-doze')) window.woke++; requestAnimationFrame(look); };
    requestAnimationFrame(look);
  });
  for (const press of ['[data-act="foodShift"][data-n="-1"]', '[data-act="foodShift"][data-n="1"]', '.wk-bonus summary']) {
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
