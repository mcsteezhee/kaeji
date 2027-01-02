// Every tap, change and form submit, routed through one actions table.
import { state, save, setEntry, deleteEntry, eraseAll, addFood, updateFood, deleteFood, restoreFood, setFoodEdit, setScanned, setBurn, deleteBurn } from '../lib/store.js';
import { cleanEdit, stepServings } from '../lib/foods.js';
import * as C from '../lib/calc.js';
import * as F from '../features/food/model.js';
import { M, applyTheme, theme } from './metrics.js';
import { render } from './render.js';
import { initClock } from './clock.js';
import { initPager, turnTo as turnPage } from './pager.js';
import { initPlusMenu } from './plus-menu.js';
import { initSwipeBack } from './swipe-back.js';
import { backUnder, closeSheet, openOver } from './sheets.js';
import { $, D, P, checkUpdate, commit, copyText, recompute, toast, ui } from './state.js';
import { goalStart } from '../lib/top.js';
import { LIMITS, eName, eU, fieldValue, mU, parseNum, rawW, readEnergy, showUnits, syncHeight } from './units.js';
import { bigJump } from '../lib/trends.js';
import { otherUnit, setUnit, unitsOf } from '../lib/units.js';
import { drawDraft, openFoodAI, promptText, readReply, sizeText, syncDraft, wipeWords } from '../features/food/ai-flow.js';
import { dayBurn, openBurn, stepBurn } from '../features/food/burn.js';
import { copyPicked, openCopy, turnTo } from '../features/food/copy.js';
import { dayFood, fadeName, fadeNames, foodDay, kc, openFoodInfo, openMealMore } from '../features/food/food.js';
import { openWriteIn } from '../features/food/item.js';
import { addTick, closeScan, drawFoodPick, drawFoodResults, foodById, onList, openFoodEdit, openFoodList, openAmountOf, openScan, pickedItem, setPickTime, setTickRaw, showFound, showOpen, syncFoodPick, syncLabel } from '../features/food/list.js';
import { dayLabel, loggedMessage, mealTick, syncLog, tickOf, tickedItems, ticks, untick } from '../features/food/log-sheet.js';
import { scanAgain, scanLight, stopScan } from '../features/food/scan.js';
import { fullCode } from '../lib/barcode.js';
import { isTime, nowTime, stamp, timeText } from '../lib/eaten.js';
import { openCalendar } from '../features/food/calendar.js';
import { initMealSwipe, initRowSwipe } from '../features/food/swipe.js';
import { commitSavedEdit, deleteSaved, leaveMeal, mealChanged, nameSize, openNewSaved, openSaved, openSavedEdit } from '../features/food/saved.js';
import { petReact, togglePet } from '../features/pet/pet.js';
import { drawTarget, drawTargetPrompt, keepTargetForm, openTarget, rateOptions, readTarget, readTargetReply, targetPromptText } from '../features/food/target.js';
import { openBfTips } from '../features/learn/bf-tips.js';
import { openSources } from '../features/settings/sources.js';
import { openGuide } from '../features/learn/navy-guide.js';
import { startActions } from '../features/onboarding/onboarding.js';
import { importPreview, openImport, openTrainingImport } from '../features/log/import.js';
import { openHeight, openSex, saveSex, setSex, openLog, openRow, openTape, readLogForm, updatePreview } from '../features/log/log.js';
import { openWeek, weekMeasKey } from '../features/log/week-entry.js';
import { pageTop } from './keyboard.js';
import { applyBackup, buildBackup, foodCsv } from '../lib/backup.js';
import { csvText, download, openBackup } from '../features/settings/export.js';
import { keepFeedback, openFeedback, pickFeedback, sendFeedback } from '../features/settings/feedback.js';
import { openGoal, openGoalW, openScale } from '../features/today/today-sheets.js';
import { movingActions, setHomeDay } from '../features/today/moving.js';
import { openStreak, streakMonth } from '../features/streak/streak.js';
import { setUsualRest } from '../lib/training.js';
import { initReorder } from '../features/training/reorder.js';
import { deleteExercise, dropFromRoutine, leaveSheet, moveIn, submitTraining, trainingActions } from '../features/training/actions.js';
import { setDay, trendsActions } from '../features/trends/trends.js';

/* ============================== events ============================== */

// Leaving a saved meal that was changed asks first. A new one is kept as it is (saved.js).
const mayLeave = () => !ui.toMeal || !mealChanged() || confirm('Leave without saving this meal?');
// Closing a sheet by hand. From How to measure it goes back to the sheet it was opened from, and from a food being written into a saved meal it goes back to the meal.
function dismiss() {
  if (backUnder()) return;
  if (ui.toMeal && ui.sheet !== 'foodList') { openFoodList(); return; }
  if (!mayLeave()) return;
  leaveMeal(); leaveSheet();
  if (ui.tab !== 'food') ui.foodDate = null; // a day picked in the Log food sheet lasts as long as the sheet
  keepFeedback(); closeSheet();
}
// A goal weight, and where it counts from.
function setGoalW(goal) {
  const p = P(), lw = D.weeks.filter((w) => w.w != null);
  p.goalWFrom = goal == null ? null : goalStart({ first: lw[0]?.w, start: p.goalWFrom, cur: lw.at(-1)?.w, old: p.goalW, goal });
  p.goalW = goal;
}
const putBack = (date, before) => { restoreFood(date, before); commit('Restored'); petReact('undo'); };
const setSearch = (q) => { ui.flQ = q; $('#flQ').value = q; };
// Done with the AI's reply.
function dropReply() { ui.draft = null; ui.draftOpen = null; ui.aiView = null; state.ui.aiPendingAt = null; state.ui.aiReply = ''; save(); }
// Every food from the AI needs a name and its calories. Opens the first that lacks one.
function draftReady() {
  const i = ui.draft.findIndex((x) => !x.name || x.kcal == null); if (i < 0) return true;
  toast(ui.draft[i].name ? `Add the ${eName().toLowerCase()}` : 'Give it a name'); ui.draftOpen = i; drawDraft(); return false;
}
// Opens the food whose amount was emptied, if there is one.
function lacksAmount() {
  const none = ticks().find((t) => t.id && !(t.n > 0)); if (!none) return false;
  toast('Choose how much'); ui.flPick = none; if (!ui.toMeal) { state.ui.foodMode = 'list'; save(); }
  openFoodList(); return true;
}

// The add/edit food form as an item, or null (with a message) when something is missing.
function readFoodForm(f) {
  const fd = new FormData(f);
  const n = (k) => { const v = parseNum(fd.get(k)); return v == null || Number.isNaN(v) || v < 0 ? null : Math.round(v * 10) / 10; };
  const e = readEnergy(f.kcal, parseNum(fd.get('kcal')));
  const it = { name: String(fd.get('name') || '').trim().slice(0, 60), g: n('g'), kcal: e >= 0 ? e : null, p: n('p') ?? 0, c: n('c') ?? 0, f: n('f') ?? 0 };
  if (!it.name) { toast('Give it a name'); return null; }
  if (it.kcal == null) { toast(`Add the ${eName().toLowerCase()}`); return null; }
  return it;
}

// A daily goal field, in kcal: whole, unless it was typed in kJ.
const readGoal = (el) => { const k = readEnergy(el, parseNum(el.value)); return eU() === 'kJ' ? k : k && Math.round(k); };

// The time a food gets when it is logged to this day: now, but only today. On an earlier day it would be wrong, so it gets none.
const timeNow = (date) => (date === C.todayKey() ? nowTime() : null);
// A time changed on the Calories page, for every food beside it. Drawing the page again would close the phone's time picker, so that
// waits until it is done; the new time is kept straight away, as Android doesn't say when its picker closes.
let timed = null; // { date, before }
function setFoodTime(el) {
  const { date, ids } = el.dataset, t = isTime(el.value) ? el.value : undefined;
  if (timed?.date !== date) timed = { date, before: dayFood(date).map((x) => ({ ...x })) };
  for (const id of ids.split(' ')) updateFood(date, id, { t });
  save(); el.previousElementSibling.textContent = t ? timeText(t) : '–';
}
document.addEventListener('focusout', (e) => {
  if (!timed || !e.target.matches('.fi-at input')) return;
  const { date, before } = timed; timed = null;
  setTimeout(() => commit('Time changed', () => putBack(date, before)), 60); // after the tap that closed it has done its own work
});

// Copies a meal from the day before (the hint under an empty meal, or swiping it right).
function repeatMeal(date, meal) {
  const prev = dayFood(C.addDays(date, -1)).filter((x) => x.meal === meal); if (!prev.length) return;
  addFood(date, stamp(prev.map(({ id, ...x }) => x), timeNow(date)));
  commit(`Repeated ${F.MEALS.find((m) => m[0] === meal)[1].toLowerCase()} · ${kc(F.totals(prev).kcal)} ${eU()}`);
  petReact('food', { date, meal });
}
initMealSwipe(repeatMeal);

// Adds the meal picked on the wheels (copy.js).
function copyMeal() {
  const c = copyPicked(); if (!c) return;
  const { date, meal, items } = c, had = new Set(dayFood(date).map((x) => x.id));
  addFood(date, stamp(items, timeNow(date)));
  const added = dayFood(date).filter((x) => !had.has(x.id)).map((x) => x.id);
  closeSheet();
  commit(`Copied to ${F.MEALS.find((m) => m[0] === meal)[1].toLowerCase()} · ${kc(F.totals(items).kcal)} ${eU()}`, () => { added.forEach((id) => deleteFood(date, id)); commit('Undone'); petReact('undo'); });
  petReact('food', { date, meal });
}

// The day in the Log food and Extra burn sheets. Only the day changes, so anything typed or pasted there stays.
function setLogDay(day) {
  const today = C.todayKey(), d = day > today ? today : day;
  ui.foodDate = d === today ? null : d;
  $('#logDay').textContent = dayLabel(d); $('.log-pick input').value = d;
  const next = $('.log-day [data-n="1"]'); if (next) next.disabled = d >= today;
  syncLog();
  const form = $('.sheet form[data-date]'); if (form) form.dataset.date = d;
  if (ui.tab === 'food') render();
}

function removeBurn(date, id) {
  const x = dayBurn(date).find((i) => i.id === id); if (!x) return;
  deleteBurn(date, id); commit('Removed extra burn', () => { setBurn(date, x); commit('Restored'); });
}
function removeFood(date, id) {
  const before = dayFood(date), x = before.find((i) => i.id === id); if (!x) { removeBurn(date, id); return; } // its rows swipe the same way
  deleteFood(date, id); commit(`Removed ${x.name || 'food'}`, () => putBack(date, before));
}
initRowSwipe(({ date, id, row, own }) => { if (own) deleteExercise(own); else if (row != null) dropFromRoutine(+row); else removeFood(date, id); });
initClock();
initPager();
initReorder(moveIn);
initSwipeBack();

// Logs food to the day and meal on the sheet, closes it and says what the meal came to. Undo takes back only what was just added.
// It ends on Home, or on the Food page for someone who started there.
function logFood(items) {
  const date = foodDay(), meal = ui.draftMeal, before = dayFood(date), ids = new Set(before.map((x) => x.id)), had = before.some((x) => x.meal === meal);
  addFood(date, stamp(items.map((x) => ({ ...x, meal })), timeNow(date)));
  const added = dayFood(date).filter((x) => !ids.has(x.id)).map((x) => x.id);
  closeSheet();
  const text = loggedMessage(date, meal, had);
  if (ui.tab !== 'food') { ui.tab = 'home'; ui.foodDate = null; pageTop(); }
  commit(text, () => { added.forEach((id) => deleteFood(date, id)); commit('Undone'); petReact('undo'); });
  petReact('food', { date, meal });
}

// Opens the food-logging sheet on the tab used last. Someone who never logged food starts with Search. Before there was a
// choice saved, it opened on Your AI.
// The bottom + button leaves the meal to a guess by time of day (and a picker); a meal's own + locks it.
const freeMeal = () => { ui.mealLocked = false; ui.draftMeal = F.mealFor(); };
const openFoodLog = () => {
  const m = state.ui.foodMode, ever = Object.values(state.food || {}).some((l) => l.length);
  const now = ['list', 'ai', 'saved'].includes(m) ? m : !m && ever ? 'ai' : 'list'; // 'manual', from before 1.47, is on Search now
  if (now !== m) { state.ui.foodMode = now; save(); }
  if (now === 'saved') openSaved(); else if (now === 'list') openFoodList(); else openFoodAI();
};
const startLog = () => { ui.flPick = null; ui.aiView = null; openFoodLog(); };

const aiName = () => (F.AIS.find((a) => a.id === P().ai) || F.AIS[0]).name;
function copyFoodPrompt(msg) {
  state.ui.aiPendingAt = Date.now(); save();
  copyText(promptText(), msg, () => { if ($('.sheet.lf')) { ui.aiView = 'how'; openFoodAI(); } });
}
function copyTargetPrompt(msg) {
  keepTargetForm(); state.ui.tPendingAt = Date.now(); save();
  copyText(targetPromptText(), msg, () => { const d = $('#tPrompt'); if (d) d.open = true; });
}

export const actions = {
  ...trainingActions,
  ...trendsActions,
  ...startActions,
  ...movingActions,
  page: (b) => turnPage(b.dataset.tab, document.activeElement === b), // a name that had the focus hands it to the page it opened
  tab: (b) => { ui.tab = b.dataset.tab; ui.wkBack = 0; ui.tr = null; render(); window.scrollTo(0, 0); },
  log: (b) => openLog(b.dataset.date, !!b.dataset.meas),
  // "Log measurements" at the end of How to measure: back to the weight it was opened from, or a new one.
  guideLog: () => { if (backUnder()) openTape(); else openLog(null, true); },
  // From a scale or scan to the tape, as under Tracking in Settings.
  guideTape: () => { const p = P(), was = p.trackMode; p.trackMode = 'full'; closeSheet(); commit('Body fat from the tape', () => { p.trackMode = was; commit('Undone'); }); },
  wsOpen: (b) => openRow(b.dataset.k),
  wsTape: () => openTape(),
  wsHeight: () => openHeight(),
  wsSex: (b) => setSex(b.dataset.v),
  wsSexOpen: () => openSex(),
  // The + button. Away from the food screen it always means today, not the day last browsed there.
  foodLog: () => { if (ui.tab !== 'food') ui.foodDate = null; freeMeal(); startLog(); },
  mealAdd: (b) => { ui.draftMeal = b.dataset.meal; ui.mealLocked = true; if (b.dataset.date) ui.foodDate = b.dataset.date === C.todayKey() ? null : b.dataset.date; startLog(); }, // the + button: whichever tab was used last
  foodMode: (b) => { state.ui.foodMode = b.dataset.v; save(); openFoodLog(); },
  target: () => openTarget(),
  foodInfo: () => openFoodInfo(),
  foodGo: (b) => { ui.foodDate = b.dataset.date >= C.todayKey() ? null : b.dataset.date; closeSheet(); render(); },
  calOpen: () => { ui.calMonth = null; openCalendar(); },
  calShift: (b) => openCalendar(+b.dataset.n),
  fMac: (b) => { const on = new Set(state.ui.fMac || []), k = b.dataset.k; on.has(k) ? on.delete(k) : on.add(k); state.ui.fMac = [...on]; save(); render(); },
  targetMode: (b) => { keepTargetForm(); openTarget(b.dataset.v); },
  aiPickT: (b) => { P().ai = b.dataset.v; save(); keepTargetForm(); openTarget('ai'); },
  // Both copy the prompt. targetAsk is a link, so it also opens the AI app; targetCopy stays here, for a chat the user already has.
  targetAsk: () => copyTargetPrompt(`Prompt copied. Paste it in ${aiName()} and send.`),
  targetCopy: () => copyTargetPrompt('Prompt copied. Paste it into any chat and send.'),
  targetUseAI: () => {
    const r = ui.aiTarget; if (!r) return;
    const p = P(); p.kcalGoal = Math.round(r.kcal); if (r.protein) p.pGoal = Math.round(r.protein); state.ui.tPendingAt = null;
    closeSheet(); commit(`Calorie goal set to ${kc(p.kcalGoal)} ${eU()}`); petReact('goalSet');
  },
  targetManual: () => {
    const fd = new FormData($('form[data-form="target"]'));
    const k = readGoal($('form[data-form="target"]').kcal), pr = parseNum(fd.get('prot'));
    if (!(k >= 800 && k <= 6000)) { toast(`Enter a daily goal between ${kc(800)} and ${kc(6000)} ${eU()}`); return; }
    const p = P(); p.kcalGoal = k; if (pr > 0 && pr < 500) p.pGoal = Math.round(pr);
    closeSheet(); commit(`Calorie goal set to ${kc(p.kcalGoal)} ${eU()}`); petReact('goalSet');
  },
  targetClear: () => { P().kcalGoal = null; closeSheet(); commit('Goal removed'); },
  targetUse: () => {
    const r = readTarget(); if (!r) return;
    const p = P();
    Object.assign(p, { age: r.age, act: r.act, rate: r.rate, bmrMethod: r.method, kcalGoal: r.kcal });
    if (!p.sex) p.sex = r.sex;
    if (!p.height) p.height = r.cm;
    closeSheet(); commit(`Calorie goal set to ${kc(r.kcal)} ${eU()}`); petReact('goalSet');
  },
  foodEdit: (b) => {
    const { date, id } = b.dataset, x = dayFood(date).find((i) => i.id === id);
    if (x) openAmountOf(x, { date, id });
  },
  foodShift: (b) => { const n = C.addDays(foodDay(), +b.dataset.n); if (n <= C.todayKey()) { ui.foodDate = n; render(); } },
  logDay: (b) => setLogDay(C.addDays(foodDay(), +b.dataset.n)),
  stripShift: (b) => { ui.wkBack = Math.max(0, ui.wkBack + +b.dataset.n); render(); },
  foodToday: () => { ui.foodDate = null; ui.calMonth = null; closeSheet(); render(); },
  aiClear: (b) => {
    const el = $(`#${b.dataset.for}`); el.value = ''; readTargetReply(''); el.focus();
  },
  aiPick: (b) => { P().ai = b.dataset.v; save(); openFoodAI(); },
  // aiGo is a real link (so iOS hands it to the AI app) that also copies on the way out; aiCopy stays here, for a chat the user already has.
  aiGo: () => {
    copyFoodPrompt(`Copied. In ${aiName()}: paste, add your photo, send.`);
    setTimeout(() => { if (ui.sheet === 'foodAI' && !ui.aiView) openFoodAI(); }, 500); // the paste step waits here; the link needs its moment first
  },
  // For a chat the user already has, or any other AI: copies, and waits at the paste step.
  aiCopyGo: () => { copyFoodPrompt('Copied. Paste it into any chat, add your photo, send.'); openFoodAI(); },
  aiCopy: () => copyFoodPrompt('Copied. Paste it into any chat, add your photo, send.'),
  aiWipe: () => wipeWords(),
  aiHow: () => { ui.aiView = 'how'; openFoodAI(); },
  aiBack: () => { ui.aiView = null; openFoodAI(); },
  aiHave: () => { ui.aiView = 'paste'; openFoodAI(); },
  aiRedo: () => { const el = $('#aiReply'); el.value = state.ui.aiReply = ''; save(); readReply(''); },
  aiAgain: () => { dropReply(); openFoodAI(); },
  // Reads the clipboard in the tap itself, or iOS refuses. When it can't be read, the cursor goes in the box to paste by hand.
  aiPaste: () => {
    const box = $('#aiReply'), byHand = () => { $('.ai-any').hidden = true; box.focus(); }; // from here a tap is for typing
    if (!navigator.clipboard?.readText) { byHand(); return; }
    navigator.clipboard.readText().then((text) => {
      if (!box.isConnected) return;
      if (!text.trim()) { byHand(); return; }
      box.value = text; box.dispatchEvent(new Event('input', { bubbles: true }));
    }, byHand);
  },
  draftOpen: (b) => { const i = +b.dataset.i; ui.draftOpen = ui.draftOpen === i ? null : i; drawDraft(); $('.ai-fix')?.scrollIntoView({ block: 'nearest' }); },
  draftDel: () => { ui.draft.splice(ui.draftOpen, 1); ui.draftOpen = null; if (ui.draft.length) drawDraft(); else { ui.draft = null; state.ui.aiReply = ''; save(); openFoodAI(); } },
  // The AI's foods go to Search, ticked, so more can be added to the same meal.
  draftMore: () => {
    if (!draftReady()) return;
    ui.draft.forEach((x) => addTick(null, { ...x, src: 'ai' }));
    dropReply(); state.ui.aiWeights = ''; state.ui.foodMode = 'list'; save(); openFoodList();
  },
  draftSave: () => {
    if (!draftReady()) return;
    const items = ui.draft.map((x) => ({ ...x, src: 'ai' }));
    dropReply(); state.ui.aiWeights = ''; logFood(items);
  },
  foodDel: (b) => { closeSheet(); removeFood(b.dataset.date, b.dataset.id); },
  // The order sheet: tick a food, or open and close the amount of a ticked one. Its box unticks it. The search stays, so more can be ticked from it.
  lfOff: (b) => { untick(tickOf(b.dataset.id)); document.activeElement?.blur(); drawFoodResults(); syncLog(); },
  lfTick: (b) => {
    const t = tickOf(b.dataset.id);
    ui.flPick = !t ? addTick(b.dataset.id) : ui.flPick === t ? null : t;
    document.activeElement?.blur(); drawFoodResults(); syncLog(); showOpen();
  },
  lfStep: (b) => {
    const t = ui.flPick, d = +b.dataset.d;
    if (t.edit) { t.n = stepServings(t.n, d); drawFoodPick(); return; }
    if (d < 0 && t.n <= 0.5) untick(t); else t.n = stepServings(t.n, d);
    drawFoodResults(); syncLog();
  },
  lfClear: () => { setSearch(''); drawFoodResults(); $('#flQ').focus(); },
  scanStart: () => openScan(),
  scanStop: () => closeScan(),
  scanLight: (b) => scanLight(b),
  scanAgain: () => scanAgain(),
  scanAdd: () => { const { code } = ui.scan.miss; stopScan(); openWriteIn(null, code); },
  scanSearch: () => { closeScan(); $('#flQ').focus(); },
  lfList: () => openFoodList(),
  lfWrite: () => openWriteIn(),
  lfFix: () => { if (onList(ui.flPick.id) && !ui.flPick.edit) openFoodEdit(); else openWriteIn(ui.flPick); },
  lfLog: () => {
    if (lacksAmount()) return;
    const items = tickedItems(); if (!items.length) return;
    ui.ticks = []; ui.flPick = null; ui.flQ = ''; logFood(items);
  },
  flBack: () => drawFoodPick(),
  flAdd: () => {
    const it = pickedItem(); if (!it) { toast('Choose how much'); return; }
    const { date, id } = ui.flPick.edit, src = dayFood(date).find((x) => x.id === id)?.src;
    updateFood(date, id, { ...it, src, meal: ui.draftMeal, t: ui.flPick.time || undefined }); // where it came from stays as logged
    ui.flPick = null; closeSheet(); commit('Updated');
  },
  flReset: () => { delete ui.flPick.over; delete ui.flPick.raw; setFoodEdit(ui.flPick.id, null); save(); toast('Back to the list’s numbers'); openFoodList(); },
  savedUse: (b) => {
    const { id } = b.dataset, t = mealTick(id);
    if (t) untick(t); else ticks().push({ meal: id });
    openSaved();
  },
  savedNew: () => openNewSaved(),
  savedEdit: (b) => openSavedEdit({ id: b.dataset.id, back: true }),
  mealSave: (b) => openSavedEdit({ items: dayFood(b.dataset.date).filter((x) => x.meal === b.dataset.meal), name: F.MEALS.find((m) => m[0] === b.dataset.meal)[1], back: false }),
  savedBack: () => { if (mayLeave()) openSaved(); },
  savedSave: () => {
    if (lacksAmount()) return;
    const err = commitSavedEdit(); if (err) { toast(err); if (!ui.toMeal.name.trim()) $('#svName').focus(); return; }
    const { back } = ui.toMeal; if (ui.toMeal === ui.newMeal) ui.newMeal = null;
    if (back) { openSaved(); toast('Saved'); } else { leaveMeal(); closeSheet(); toast('Saved. Find it under Saved when you log food'); }
    petReact('savedMeal');
  },
  savedDelete: () => {
    const { id, name } = ui.toMeal; if (!confirm(`${id ? 'Delete' : 'Discard'} “${name || 'this meal'}”?`)) return;
    if (id) deleteSaved(id); else ui.newMeal = null;
    openSaved(); toast(id ? 'Deleted' : 'Discarded');
  },
  mealMore: (b) => openMealMore(b.dataset.date, b.dataset.meal),
  mealCopy: (b) => openCopy(b.dataset.date, b.dataset.meal),
  copyRow: (b) => turnTo(b),
  copyUse: () => copyMeal(),
  burn: (b) => { freeMeal(); openBurn(b.dataset.date, b.dataset.id); },
  burnStep: (b) => stepBurn(+b.dataset.n),
  burnDel: (b) => { closeSheet(); removeBurn(b.dataset.date, b.dataset.id); },
  mealRepeat: (b) => repeatMeal(b.dataset.date, b.dataset.meal),
  mealDel: (b) => {
    const { date, meal } = b.dataset, label = F.MEALS.find((m) => m[0] === meal)[1].toLowerCase();
    const its = dayFood(date).filter((x) => x.meal === meal);
    if (!its.length || !confirm(`Delete all of ${label} (${its.length} item${its.length > 1 ? 's' : ''}, ${kc(F.totals(its).kcal)} ${eU()})?`)) return;
    const before = dayFood(date); closeSheet();
    its.forEach((x) => deleteFood(date, x.id)); commit(`${label[0].toUpperCase() + label.slice(1)} deleted`, () => putBack(date, before));
  },
  week: (b) => openWeek(b.dataset.date),
  streak: () => openStreak(),
  streakMonth: (b) => streakMonth(+b.dataset.n),
  closeSheet: () => dismiss(),
  feedback: () => openFeedback(),
  fbPick: (b) => pickFeedback(b),
  fbSend: () => sendFeedback(),
  refresh: () => checkUpdate(true),
  theme: (b) => { state.ui.theme = b.dataset.v || (theme() === 'dark' ? 'light' : 'dark'); save(); applyTheme(); render(); petReact(theme()); },
  // The unit next to a number, or the pickers in Settings. It is the same setting everywhere, so what is typed and what is
  // shown always agree.
  unit: (b) => {
    const p = P(), g = b.dataset.u, unit = b.dataset.v || otherUnit(g, unitsOf(p)[g]), form = b.closest('form');
    if (unit === unitsOf(p)[g]) return;
    const field = b.closest('.inp')?.querySelector('input[data-set]'), edited = field && field.value !== field.defaultValue;
    setUnit(p, g, unit); save();
    if (edited) { showUnits(b.closest('.srow')); field.dispatchEvent(new Event('change', { bubbles: true })); return; } // Settings: saves the number just typed
    if (!form) { render(); return; }
    showUnits(form);
    if (form.dataset.form === 'log') updatePreview();
    if (form.dataset.form === 'target') { if (g === 'mass') form.rate.innerHTML = rateOptions(+form.rate.value); drawTarget(); drawTargetPrompt(); }
    render(); // the screen behind the sheet
  },
  pet: (b) => { togglePet(!!b.dataset.v); render(); if (b.dataset.v) toast('The blob is back'); },
  applyUpdate: () => location.reload(),
  weekShift: (b) => openWeek(C.addDays(ui.weekDate, +b.dataset.n)),
  delEntry: () => { if (confirm(`Delete everything logged on ${C.fmtDate(ui.logDate, { year: true })}?`)) { deleteEntry(ui.logDate); closeSheet(); commit('Entry deleted'); } },
  hist: (b) => { const s = b.dataset.s; const sec = b.closest('.hweek'); const open = sec.classList.toggle('open'); if (open) { ui.histOpen.add(s); ui.histOpen.delete('_closed' + s); } else { ui.histOpen.delete(s); ui.histOpen.add('_closed' + s); } },
  goal: () => openGoal(),
  goalW: () => openGoalW(),
  bfScale: () => openScale(),
  clearGoalW: () => { setGoalW(null); closeSheet(); commit('Goal removed'); },
  clearGoal: () => { P().goalBF = null; closeSheet(); commit('Goal removed'); },
  guide: () => openOver(openGuide),
  bfTips: () => openOver(openBfTips),
  sources: () => openSources(),
  enableBF: () => {
    const p = P(); p.trackMode = 'full'; p.ready = true;
    closeSheet(); commit('Body fat tracking on');
  },
  import: () => openImport(),
  importTraining: () => openTrainingImport(),
  importPreview: () => importPreview($('#impText').value),
  importGo: () => {
    const pv = ui.importPreview; if (!pv) return;
    if (pv.json) {
      const parts = [...document.querySelectorAll('input[name="rpart"]:checked')].map((el) => el.value);
      const mode = document.querySelector('input[name="rmode"]:checked')?.value || 'merge';
      if (!parts.length) { toast('Tick at least one thing to restore'); return; }
      if (mode === 'replace' && !confirm('Replace the ticked parts on this device with the backup’s?')) return;
      const done = applyBackup(state, pv.json, parts, mode), did = ui.sheet === 'importTraining' ? 'Imported' : 'Restored';
      closeSheet(); commit(`${did} ${done.join(', ')}`); return;
    }
    for (const r of pv.rows) { const { date, ...rest } = r; setEntry(date, rest); }
    closeSheet(); commit(`Imported ${pv.rows.length} days`);
  },
  exportCSV: () => download(`kaeji-${C.todayKey()}.csv`, csvText(), 'text/csv'),
  backup: () => openBackup(),
  backupGo: () => {
    const parts = [...document.querySelectorAll('input[name="bpart"]:checked')].map((el) => el.value);
    if (!parts.length) { toast('Tick at least one thing to back up'); return; }
    download(`kaeji-backup-${C.todayKey()}.json`, JSON.stringify(buildBackup(state, parts), null, 1), 'application/json');
    closeSheet(); toast('Backup downloaded');
  },
  exportFoodCSV: () => download(`kaeji-food-${C.todayKey()}.csv`, foodCsv(state.food), 'text/csv'),
  erase: () => { if (confirm('Erase all Kaeji data on this device? This can’t be undone.') && confirm('Really erase everything?')) { eraseAll(); recompute(); ui.tab = 'home'; render(); toast('All data erased'); } },
};

initPlusMenu((act) => actions[act]?.({ dataset: {} }));

document.addEventListener('click', (e) => {
  if (e.target.matches('.bn-n input, #trMin')) { e.target.setSelectionRange(0, e.target.value.length); return; } // a tap picks the whole number, so typing replaces it
  // Here the cursor goes after the number. Picking all of it would put iOS's drag handle over the button below.
  if (e.target.matches('#flN, #flGrams, #flKcal, .ai-nums input')) { const n = e.target.value.length; e.target.setSelectionRange(n, n); return; }
  const b = e.target.closest('[data-act]');
  if (!b || b.tagName === 'INPUT') return;
  const fn = actions[b.dataset.act];
  if (fn) { if (b.tagName !== 'A') e.preventDefault(); fn(b); }
});

document.addEventListener('change', (e) => {
  const t = e.target;
  if (t.closest('form[data-form="target"]')) { drawTarget(); drawTargetPrompt(); return; }
  const a = t.dataset.actChange;
  if (a === 'logPick') setLogDay(t.value || C.todayKey());
  if (a === 'foodTime') setFoodTime(t);
  if (a === 'flTime') setPickTime(t.value);
  if (a === 'lfMeal') { ui.draftMeal = t.value; syncLog(); }
  if (a === 'logDate' && t.value) openLog(t.value > C.todayKey() ? C.todayKey() : t.value);
  if (a === 'weekDate' && t.value) openWeek(t.value);
  if (a === 'anDay') setDay(t);
  if (a === 'mvDay') setHomeDay(t);
  if (a === 'importFile' && t.files[0]) { t.files[0].text().then((txt) => { const box = $('#impText'); if (box) box.value = txt; importPreview(txt); }); }
  if (t.dataset.set) {
    const k = t.dataset.set, p = P();
    let v = t.value;
    if (k === 'height') { const cm = fieldValue(t, parseNum(v)); if (!(cm >= LIMITS.height[0] && cm <= LIMITS.height[1])) { toast('That height looks off'); render(); return; } v = Math.round(cm * 10) / 10; }
    else if (k === 'goalBF') { const n = parseNum(v); v = n && n > 2 && n < 60 ? n : null; }
    else if (k === 'goalW') { const kg = fieldValue(t, parseNum(v)); v = kg >= LIMITS.w[0] && kg <= LIMITS.w[1] ? Math.round(kg * 1000) / 1000 : null; setGoalW(v); }
    else if (k === 'trackMode') {
      p[k] = v; p.ready = true;
      commit(v === 'weight' ? 'Weight only' : v === 'device' ? 'Log body fat from your scale or scan' : 'Body fat from the tape');
      return;
    }
    else if (k === 'top') { p.top = v === 'auto' ? null : v; commit('Saved'); $('.tp input:checked')?.focus({ preventScroll: true }); return; } // it is drawn again: the arrow keys go on from here
    else if (k === 'kcalWeekStart') v = v === 'auto' ? null : +v;
    else if (['weekStart', 'measureDay', 'decimals'].includes(k)) v = +v;
    else if (k === 'restSecs') { v = +v; setUsualRest(state, v); }
    else if (k === 'kcalGoal') { const n = readGoal(t); v = n > 0 && n < 20000 ? n : null; }
    else if (['pGoal', 'cGoal', 'fGoal'].includes(k)) { const n = parseNum(v); v = n > 0 && n < 20000 ? Math.round(n) : null; }
    else if (k === 'name') v = v.trim().slice(0, 40);
    p[k] = v;
    commit('Saved');
  }
});

document.addEventListener('input', (e) => {
  if (e.target.closest('form[data-form="log"]')) updatePreview();
  if (['aiWeights', 'aiReply'].includes(e.target.id)) { state.ui[e.target.id] = e.target.value; save(); }
  if (e.target.id === 'aiReply') readReply(e.target.value);
  if (e.target.id === 'aiWeights') sizeText(e.target);
  if (e.target.id === 'tReply') readTargetReply(e.target.value);
  else if (e.target.closest('form[data-form="target"]')) { drawTarget(); drawTargetPrompt(); }
  if (e.target.closest('.ai-fix')) syncDraft();
  if (e.target.id === 'svName') { ui.toMeal.name = e.target.value.slice(0, 40); e.target.dataset.size = nameSize(ui.toMeal.name); }
  if (e.target.id === 'flQ') { ui.flQ = e.target.value; drawFoodResults(); showFound(); }
  if (['flN', 'flGrams', 'flKcal'].includes(e.target.id)) syncFoodPick(e.target);
});

// A tap on an amount selects all of it, so typing replaces it instead of landing in the middle of the number.
const AMOUNTS = '#flN, #flGrams, #flKcal, .lf input[inputmode]';
let tapped = null; // the amount tapped last and what it said, until it is typed in
const selectAll = () => {
  const { el, was } = tapped || {};
  if (el && el === document.activeElement && el.value === was && el.selectionStart === el.selectionEnd) el.setSelectionRange(0, was.length);
};
for (const e of ['touchstart', 'touchend', 'click', 'focusin']) document.addEventListener(e, ({ target: el }) => {
  if (!el.matches?.(AMOUNTS)) return;
  const mine = tapped = { el, was: el.value };
  // iOS places the cursor some time after the tap, and doesn't always report its end. So this starts early and holds on for a moment.
  for (const ms of [0, 60, 200, 400, 700]) setTimeout(selectAll, ms);
  setTimeout(() => { if (tapped === mine) tapped = null; }, 900);
});
document.addEventListener('selectionchange', selectAll);
document.addEventListener('beforeinput', () => { tapped = null; });
document.addEventListener('scroll', (e) => { if (e.target.matches?.('.lf-body')) syncLabel(); }, true);

// A weight far from the one before or after it is asked about when it was just typed: 174.5 instead of 74.5 bends every line on Trends.
function sureOf(el, date, kg) {
  const near = el && el.value !== el.defaultValue && kg && bigJump(state.entries, date, kg); if (!near) return true;
  return confirm(`${rawW(kg)} ${mU()} on ${C.fmtDate(date)}, and ${rawW(near.w)} ${mU()} on ${C.fmtDate(near.date)}. Is that right?`);
}
document.addEventListener('submit', (e) => {
  const f = e.target;
  e.preventDefault();
  const kind = f.dataset.form;
  if (submitTraining(kind, f)) return;
  if (kind === 'log') {
    const { r, errs } = readLogForm(f);
    if (errs.length) { toast(errs[0]); return; }
    const d = ui.logDate;
    if (!sureOf(f.w, d, r.w)) return;
    const had = !!state.entries[d];
    if (r.height && !P().height) { P().height = Math.round(r.height * 10) / 10; r.height = null; } // the first time: it is the profile's
    saveSex();
    setEntry(d, r);
    ui.wkBack = C.daysBetween(C.weekStartOf(d, P().weekStart), C.weekStartOf(C.todayKey(), P().weekStart)) / 7; // Home shows the week it went into
    closeSheet();
    commit(state.entries[d] ? (had ? 'Updated' : 'Logged') : 'Entry cleared');
    if (state.entries[d]) petReact('weight', { date: d });
  }
  if (kind === 'week') {
    const fd = new FormData(f);
    let n = 0;
    for (let i = 0; i < 7; i++) {
      const d = C.addDays(ui.weekDate, i);
      const v = parseNum(fd.get(`w_${d}`));
      if (v == null) continue;
      const kg = fieldValue(f[`w_${d}`], v);
      if (Number.isNaN(v) || kg < LIMITS.w[0] || kg > LIMITS.w[1]) { toast(`Weight on ${C.fmtDate(d, { wd: true })} looks off`); return; }
      if (!sureOf(f[`w_${d}`], d, kg)) return;
      setEntry(d, { w: Math.round(kg * 1000) / 1000 }); n++;
    }
    const md = fd.get('md');
    const meas = {}, ks = ['bf', 'neck', 'waist', 'hip'].filter((k) => f[k]);
    for (const k of ks) {
      const v = parseNum(fd.get(k));
      if (v == null) continue;
      const m = k === 'bf' ? v : fieldValue(f[k], v);
      if (Number.isNaN(v) || m < LIMITS[k][0] || m > LIMITS[k][1]) { toast(`${M[k].label} looks off`); return; }
      meas[k] = Math.round(m * 1000) / 1000;
    }
    if (!n && !Object.keys(meas).length) { toast('Nothing filled in yet'); return; }
    if (Object.keys(meas).length && md) {
      // move the week's reading to the chosen day if it was on another day this week
      const key = weekMeasKey();
      for (let i = 0; i < 7; i++) { const d = C.addDays(ui.weekDate, i); if (d !== md && state.entries[d]?.[key] != null) setEntry(d, Object.fromEntries(ks.map((k) => [k, null]))); }
      setEntry(md, meas);
    }
    closeSheet();
    commit(`Week saved${n ? ` · ${n} weigh-ins` : ''}`);
    if (n) petReact('weight', { date: ui.weekDate });
  }
  if (kind === 'goalW') {
    const kg = fieldValue(f.g, parseNum(f.g.value));
    if (!(kg >= LIMITS.w[0] && kg <= LIMITS.w[1])) { toast('Enter a realistic goal weight'); return; }
    setGoalW(Math.round(kg * 1000) / 1000); closeSheet(); commit('Goal saved'); petReact('goalSet');
  }
  if (kind === 'writeIn') {
    const it = readFoodForm(f); if (!it) return;
    if (ui.writeIn?.edit) {
      const { date, id } = ui.writeIn.edit;
      updateFood(date, id, { ...it, meal: ui.draftMeal, t: ui.writeIn.time || undefined }); ui.flPick = null; closeSheet(); commit('Updated');
      return;
    }
    const code = (!ui.writeIn || ui.writeIn.n === (ui.writeIn.at || 1)) && ui.writeCode; // what one packet has, not two
    if (ui.writeIn) setTickRaw(ui.writeIn, it); else { const t = addTick(null, { ...it, src: 'manual' }); if (code) t.code = code; ui.flQ = ''; }
    if (code) { setScanned(fullCode(code), it); save(); }
    document.activeElement?.blur(); openFoodList();
    return;
  }
  if (kind === 'burn') {
    const kcal = readEnergy(f.kcal, parseNum(f.kcal.value)), { date, id } = f.dataset;
    if (!(kcal > 0 && kcal <= 10000)) { toast(`Enter the ${eName().toLowerCase()} you burned`); return; }
    setBurn(date, { ...(id && { id }), kcal, note: f.note.value.trim().slice(0, 40) });
    closeSheet(); commit(id ? 'Updated' : `Bonus +${kc(kcal)} ${eU()}`);
    return;
  }
  if (kind === 'foodEdit') {
    const base = foodById(ui.flPick?.id); if (!base) return;
    const fd = new FormData(f), raw = Object.fromEntries(['kcal', 'p', 'c', 'f'].map((k) => [k, parseNum(fd.get(k))]));
    raw.kcal = readEnergy(f.kcal, raw.kcal);
    if (!(raw.kcal >= 0)) { toast(`Add the ${eName().toLowerCase()}`); return; }
    delete ui.flPick.raw; // its numbers as they were saved
    if (fd.get('keep')) { delete ui.flPick.over; setFoodEdit(base.id, cleanEdit(base, raw)); save(); toast('Saved. Used whenever you log this food'); }
    else { ui.flPick.over = raw; toast('Changed for this entry only'); }
    openFoodList();
    return;
  }
  if (kind === 'goal') {
    const v = parseNum(new FormData(f).get('g'));
    if (!(v > 2 && v < 60)) { toast('Enter a goal between 3 and 59%'); return; }
    P().goalBF = v; closeSheet(); commit('Goal saved'); petReact('goalSet');
  }
});

// Scroll events don't bubble, so listen in the capture phase for the sideways-scrolling food names.
document.addEventListener('scroll', (e) => { if (e.target.classList?.contains('fi-t')) fadeName(e.target); }, true);
window.addEventListener('resize', fadeNames);
document.addEventListener('keydown', (e) => { // a row that is a div acts like a button
  if ((e.key === 'Enter' || e.key === ' ') && e.target.matches?.('.fi[role="button"]')) { e.preventDefault(); e.target.click(); }
});
document.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.id === 'svName') e.target.blur(); });
// The first tap on the name of a saved meal, or the one suggested for a new routine, left iOS's cursor in front of it. It belongs behind, where the name goes on.
document.addEventListener('focusin', ({ target: el }) => {
  if (!['svName', 'trNewName'].includes(el.id)) return;
  const was = el.value;
  for (const ms of [60, 300]) setTimeout(() => { if (el === document.activeElement && el.value === was && !el.selectionEnd) el.setSelectionRange(was.length, was.length); }, ms);
});
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && ui.sheet !== undefined && $('#sheets').classList.contains('on')) dismiss(); });
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') { recompute(); if (!$('#sheets').classList.contains('on')) render(); checkUpdate(false); } });

// Height in feet and inches: the total is kept up to date before anything else reads the form. In Settings it is saved once
// both boxes are left, not between them.
document.addEventListener('input', (e) => { if (e.target.dataset.part) syncHeight(e.target.closest('.hgt')); }, true);
document.addEventListener('focusout', (e) => {
  const box = e.target.dataset?.part && e.target.closest('.hgt'), total = box && box.querySelector('[data-set]');
  if (total && !box.contains(e.relatedTarget) && total.value !== total.defaultValue) total.dispatchEvent(new Event('change', { bubbles: true }));
});

// Tapping a unit keeps the keyboard up and the cursor in its field.
document.addEventListener('mousedown', (e) => { if (e.target.closest('.ubtn')) e.preventDefault(); });
