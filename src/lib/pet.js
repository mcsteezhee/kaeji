// What the blob says and when. It only ever encourages: it never mentions calories, going over a goal, missed days,
// or weight moving the other way. Weight is only praised as a weekly average, and only towards the user's own goal.
import { addDays, isNum } from './calc.js';

export const LINES = {
  breakfast: ['Breakfast is in. Strong start.', 'Morning sorted.', 'Early log. I respect it.', 'Day one of today: done.', 'Breakfast? Noted.'],
  lunch: ['Lunch is in. Solid.', 'Midday log. Smooth.', 'Lunch: handled.', 'Halfway through the day, still on it.', 'Good. Back to it.'],
  dinner: ['Dinner is in. Nice work.', 'That’s dinner. Feet up.', 'Evening log. Classy.', 'Dinner: filed.', 'Good day’s logging.'],
  snack: ['Snack logged. Honest work.', 'Snacks count. So does logging them.', 'Good snack. Good log.', 'Tiny log, still a log.', 'I saw nothing. But thanks for logging it.'],
  food: ['Got it.', 'Logged. Nice one.', 'That took seconds. Look at you.', 'Another one in the book.', 'Consistency looks good on you.', 'Smooth.', 'You make this look easy.', 'Nom.'],
  backfill: ['Filling in the gaps. Love it.', 'Better late than blank.', 'History, corrected.', 'Good memory.'],
  fullday: ['Every meal logged. Full marks.', 'Breakfast, lunch, dinner. Clean sweep.', 'Whole day in the book. Legend.'],
  weight: ['Weighed in. That’s the habit.', 'One more dot on the line.', 'Showing up is the whole trick.', 'Logged. The number’s just a number.', 'Data in. Carry on.', 'One day is noise. The habit is the signal.'],
  week7: ['Seven for seven. Unreal.', 'A weigh-in every day this week. Machine.'],
  toward: ['Your weekly average is moving your way.', 'This week beat last week. Quietly brilliant.', 'The trend likes you.', 'Slow and steady, and it’s working.', 'Look at that weekly average. Yours, by the way.'],
  goal: ['You reached your goal. YOU did that.', 'Goal reached. I’m not crying, I’m a blob.'],
  streak: ['{n} days in a row. Look at you go.', '{n}-day streak. I’m impressed, and I’m hard to impress.', '{n} days straight. That’s who you are now.'],
  // The streak scenes (features/pet/scenes.js), and the outfits, which are a surprise: nothing may hint at them.
  fire: ['{n} days. Keep it burning.', '{n} days warm.', '{n} days. Pull up a log.'],
  fireEnd: ['Warm. Strong. Humble.', 'Best kind of log.', 'Same time tomorrow?'],
  smith: ['{n}. Forged.', '{n}. Built by hand.', '{n} days. Solid steel.'],
  burpOops: ['…Excuse me.', '…That was the streak.', '…Pardon.'],
  burp: ['{n} days. Getting spicy.', '{n} days. I’m on fire.', '{n} days. Feel the heat.'],
  heavy: ['{n} days. Heavy.', '{n} days. Light weight.', '{n} on each side.'],
  torch: ['{n} days. Still running.', '{n} days. Keep it lit.', '{n} days. No stopping.'],
  flex: ['Logging muscles.', 'Been working on these.', 'Oh, these? Just habit.', 'Blob day. Every day.'],
  outfit1: ['Too bright? That’s just your streak.'],
  outfit2: ['It suits me. We both know it.'],
  outfit3: ['You may call me Your Blobness.'],
  savedMeal: ['Saved. Future you says thanks.', 'One tap next time. Smart.', 'Good meal. Worth keeping.'],
  goalSet: ['Goal set. We’ve got time.', 'Good target. Small steps.', 'Locked in. No rush.'],
  undo: ['That never happened.', 'And it’s back.', 'Time travel. Neat.'],
  dark: ['Ooh. Moody.', 'Lights off. Cosy.', 'I look good in the dark.'],
  light: ['Bright. Okay. Awake.', 'Hello, sunshine.', 'My eyes. Worth it.'],
  morning: ['Morning.', 'You’re up. Good.', 'New day. Same blob.'],
  day: ['Hey, you.', 'Good to see you.', 'Oh, hi.', 'I was just hanging out.'],
  evening: ['Evening.', 'Nice day?', 'Winding down?'],
  night: ['Up late? Same.', 'Shh. Night mode.'],
  back: ['There you are.', 'Good to have you back.', 'Kept your spot warm.'],
  poke: ['Hey.', 'That tickles.', 'Yes?', 'Boop.', 'I’m working here.', 'You found me.', 'Squishy, right?', 'Nice tap.', 'Again? Fine.', 'I lift. Sort of.', 'Drink some water.', 'You’re doing fine.', 'Best seat in the app.', 'I live here now.'],
  pokeLots: ['Okay okay okay.', 'I’m a blob, not a button.', 'Everything is spinning.', 'You win.'],
  wake: ['Mm? I’m up.', 'I was resting my eyes.', 'Five more minutes…', 'Wasn’t asleep.'],
};

// A line for `key`, avoiding the ones used lately. `recent` is updated in place.
export function pickLine(key, recent = [], rnd = Math.random) {
  const all = LINES[key] || LINES.food;
  const fresh = all.filter((l) => !recent.includes(l));
  const pool = fresh.length ? fresh : all.filter((l) => l !== recent.at(-1));
  const line = pool[Math.floor(rnd() * pool.length)];
  recent.push(line);
  if (recent.length > 24) recent.shift();
  return line;
}

// Days in a row worth a cheer. The streak itself is worked out in lib/streak.js.
export const MILESTONES = [3, 7, 10, 14, 21, 30, 50, 75, 100, 150, 200, 250, 300, 365];

// Which way the user wants their weight to go: -1, 1, or 0 when they haven't said.
export function goalDirection(p, w) {
  if (isNum(p.goalW) && isNum(w)) return Math.sign(p.goalW - w);
  return p.kcalGoal && isNum(p.rate) ? Math.sign(p.rate) : 0;
}

// This week's average against last week's. 'goal' the week it is reached, 'toward' when it moved the right way, else
// null. The other direction is never reported. Needs two weigh-ins in each week, so one odd day can't set it off.
export function weekNews(weeks, p, weekStart) {
  const cur = weeks.find((w) => w.start === weekStart), prev = weeks.find((w) => w.start === addDays(weekStart, -7));
  if (!cur || !prev || cur.n < 2 || prev.n < 2) return null;
  const dir = goalDirection(p, prev.w);
  if (!dir) return null;
  if (isNum(p.goalW) && (p.goalW - cur.w) * dir <= 0) return 'goal';
  return (cur.w - prev.w) * dir >= 0.1 ? 'toward' : null;
}

// How to react to a log. `seen` remembers what was already celebrated, and is updated in place.
// ctx: { today, date, meal, meals: meals logged that day, streak, news, weekStart, weighIns }
export function reaction(event, ctx, seen) {
  const { today, date = today } = ctx;
  if (event === 'food' && date === today) {
    // The number of days is kept with the date, so one streak is celebrated once per milestone.
    if (MILESTONES.includes(ctx.streak) && seen.streak !== `${today}:${ctx.streak}`) {
      seen.streak = `${today}:${ctx.streak}`;
      return { key: 'streak', n: ctx.streak, mood: ctx.streak >= 30 ? 'party' : 'cool', confetti: true };
    }
  }
  if (event === 'weight') {
    if (ctx.news === 'goal' && seen.goal !== ctx.goalW) { seen.goal = ctx.goalW; return { key: 'goal', mood: 'party', confetti: true }; }
    if (ctx.weighIns === 7 && seen.week7 !== ctx.weekStart) { seen.week7 = ctx.weekStart; return { key: 'week7', mood: 'cool', confetti: true }; }
    if (ctx.news === 'toward' && seen.toward !== ctx.weekStart) { seen.toward = ctx.weekStart; return { key: 'toward', mood: 'happy', confetti: true }; }
    return { key: date === today ? 'weight' : 'backfill', mood: 'lift' };
  }
  if (event === 'food') {
    if (date !== today) return { key: 'backfill', mood: 'wink' };
    if (['breakfast', 'lunch', 'dinner'].every((m) => ctx.meals.includes(m)) && seen.fullday !== today) {
      seen.fullday = today;
      return { key: 'fullday', mood: 'party', confetti: true };
    }
    return { key: ctx.meal && ctx.pick < 0.6 ? ctx.meal : 'food', mood: 'chew' };
  }
  return { key: event, mood: { savedMeal: 'wink', goalSet: 'cool', undo: 'dizzy', dark: 'cool', light: 'wow' }[event] || 'happy' };
}

export const greetingKey = (hour, daysAway) => (daysAway >= 3 ? 'back' : hour < 5 || hour >= 23 ? 'night' : hour < 11 ? 'morning' : hour < 18 ? 'day' : 'evening');

export const hits = (a, b) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
export const isFree = (box, taken) => !taken.some((t) => hits(box, t));

// Where it goes next. spots: [{ x, y, kind }], been: where it was lately, newest last. It picks an area of the screen first
// and then a spot in it: picking from all spots at once, the widest card nearly always won. Edges less than 30px apart look
// like the same place, so they are one area. Areas it was in lately are less likely, and so are spots close to the last ones.
export function pickSpot(spots, been = [], rnd = Math.random) {
  const areas = [];
  for (const s of [...spots].sort((a, b) => a.y - b.y)) {
    const a = areas.at(-1);
    if (a && s.y - a.y < 30) a.spots.push(s); else areas.push({ y: s.y, spots: [s] });
  }
  if (!areas.length) return null;
  const late = been.slice(-4);
  for (const a of areas) {
    const visits = late.filter((b) => b.y > a.y - 30 && b.y < a.spots.at(-1).y + 30).length;
    a.odds = (a.spots.some((s) => s.kind === 'stand') ? 1 : 0.6) * Math.min(1, 0.5 + a.spots.length / 20) * 0.4 ** visits;
  }
  let r = rnd() * areas.reduce((n, a) => n + a.odds, 0);
  const area = areas.find((a) => (r -= a.odds) < 0) || areas.at(-1);
  const only = (list, f) => { const some = list.filter(f); return some.length ? some : list; };
  const list = only(rnd() < 0.7 ? only(area.spots, (s) => s.kind === 'stand') : area.spots, (s) => !late.some((b) => Math.hypot(b.x - s.x, b.y - s.y) < 60));
  return list[Math.floor(rnd() * list.length)];
}
