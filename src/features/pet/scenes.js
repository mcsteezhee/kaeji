// The little shows the blob puts on around the streak flame, and the moment it gets a new outfit.
//
// Each scene says where it wants to happen: place(g, clear) gives the blob's starting x, or null when the space it needs
// isn't clear. g: { f: the flame, c: its card, y: the card's top }. play(s, n, x) then runs it; `s` is the stage made by
// pet.js. Every s.wait and s.to throws once the scene is stopped, and the stage clears up, so scenes don't have to.
import { PIECE, blob, fire } from './art.js';
import { TWIRL, flow, twirl } from './motion.js';

const rnd = (a, b) => a + Math.random() * (b - a);
const K = '#0a0a0a', V = '#d4ff3a';
const up = (y) => `translateY(${-y}px)`;
const shake = (n, f) => Array.from({ length: n }, (_, i) => ({ transform: f(i % 2 ? 1 : -1, i / (n - 1)) }));
const drift = (s, x, y, dx, dy, ms = 800, delay = 0) => { // a puff of smoke or dust
  const p = s.add(`<i class="pet-puff" style="left:${x}px;top:${y}px"></i>`);
  s.go(p, [{ transform: 'scale(.4)', opacity: 1 }, { transform: `translate(${dx}px, ${dy}px)`, opacity: 0 }], ms, 'ease-out', { delay }).then(() => p.remove());
};

// On Today there may be only 39px between the Food card and the line above it, so what happens beneath it asks for less.
export const SCENES = {
  // Throws down two logs, lights them from the streak and toasts a marshmallow.
  fire: {
    place: ({ f, y }, clear) => { const cx = f.x + f.w / 2; return clear(cx - 17, y - 37, 88, 36) ? cx + 30 : null; },
    async play(s, n, x) {
      const cx = x - 30, y = s.y;
      s.play('squash', 500);
      const camp = s.add(`<div class="pet-camp" style="left:${cx - 17}px;top:${y - 32}px"><svg viewBox="0 0 68 64"><g class="fl" style="transform:scale(0)"><g transform="translate(14 6)"><g class="pet-fk">${fire}</g></g></g><g class="l1"><rect x="8" y="50" width="52" height="10" rx="5" transform="rotate(12 34 55)"/></g><g class="l2" style="opacity:0"><rect x="8" y="50" width="52" height="10" rx="5" transform="rotate(-12 34 55)"/></g></svg></div>`);
      const [fl, l1, l2] = ['.fl', '.l1', '.l2'].map((q) => camp.querySelector(q));
      await s.to(l1, [{ transform: 'translate(60px, -34px) rotate(140deg)' }, { transform: 'none' }], 330, 'ease-in'); s.play('squash', 500);
      l2.style.opacity = 1;
      await s.to(l2, [{ transform: 'translate(60px, -34px) rotate(-160deg)' }, { transform: 'none' }], 330, 'ease-in');
      await s.wait(250);
      s.look('look'); s.play('wobble', 900);
      await s.spark(cx, s.f.y + 6, cx, y - 10, 800, 24);
      s.sparks(cx, y - 14, 10, 20);
      await s.to(fl, [{ transform: 'scale(0)' }, { transform: 'scale(1.2, 1.3)', offset: 0.5 }, { transform: 'scale(.9)', offset: 0.8 }, { transform: 'none' }], 600);
      s.look('happy'); s.play('squash', 500);
      s.every(260, () => s.ember(cx + rnd(-6, 6), y - 24, rnd(-8, 8), -10));
      await s.wait(750);
      s.look('toast'); s.play('squash', 500);
      await s.say('fire', 2600);
      s.body.querySelector('.pb-mallow')?.classList.add('done');
      await s.wait(900); s.look('chew'); await s.wait(1300);
      s.look('flex'); await s.say('fireEnd', 2300);
      s.look('idle'); s.quiet();
      await s.to(camp, [{ opacity: 1 }, { opacity: 0, transform: 'translateY(4px) scale(.7)' }], 500);
    },
  },

  // Hammers the streak number on an anvil, then sends it back to the flame.
  smith: {
    place: ({ f, y }, clear) => { const ax = f.x + 44; return clear(ax - 18, y - 38, 70, 37) ? ax + 11 : null; },
    async play(s, n, x) {
      const ax = x - 11, y = s.y;
      const anvil = s.add(`<svg viewBox="0 0 62 30" style="left:${ax - 16}px;top:${y - 15}px;width:32px;height:15.5px"><path d="M4 3h44l10 3c-4 6-12 7-18 7-2 3-2 5 2 9h4v5H16v-5h4c4-4 4-7 2-9C12 13 6 9 4 3z" fill="#8a8f98" stroke="${K}" stroke-width="4" stroke-linejoin="round"/></svg>`);
      await s.to(anvil, [{ transform: up(22), opacity: 0 }, { transform: 'none', opacity: 1 }], 260, 'ease-in'); s.play('squash', 500);
      await s.spark(s.f.x + s.f.w / 2, s.f.y + 4, ax, y - 20, 600, 14);
      const num = s.add(`<b class="pet-forge" style="top:${y - 25}px">${n}</b>`), nx = ax - num.offsetWidth / 2; num.style.left = `${nx}px`;
      s.sparks(ax, y - 18, 6, 16);
      s.look('hammer');
      for (let i = 0; i < 4; i++) {
        const h = s.body.querySelector('.pb-swing'); if (!h) break;
        await s.to(h, [{ transform: 'rotate(4deg)' }, { transform: 'rotate(76deg)' }], i ? 230 : 330);
        await s.to(h, [{ transform: 'rotate(76deg)' }, { transform: 'rotate(0deg)' }], 110, 'ease-in');
        s.sparks(ax, y - 20, i === 3 ? 14 : 9, i === 3 ? 24 : 19);
        s.go(num, [{ transform: 'scale(1.35, .5)' }, { transform: 'none' }], 240, 'ease-out', { fill: 'none' });
        s.go(anvil, [{ transform: 'translateY(1.5px)' }, { transform: 'none' }], 140);
        num.style.color = ['#ff7a1a', '#ffb22e', '#ffe45c', V][i];
        await s.wait(130);
      }
      s.look('happy'); s.play('squash', 500);
      const b = s.number(), dx = b.x - nx, dy = b.y + 4 - (y - 25);
      await s.to(num, [{ transform: 'none' }, { transform: `translate(${dx * 0.45}px, -3px) rotate(-190deg)`, offset: 0.45 }, { transform: `translate(${dx}px, ${dy}px) rotate(-360deg)` }], 620, 'ease-in');
      num.remove(); s.flare(); await s.wait(500);
      s.look('flex'); await s.say('smith', 2000);
      s.look('idle'); await s.to(anvil, [{ opacity: 1 }, { opacity: 0, transform: 'translateY(5px) scale(.7)' }], 300);
    },
  },

  // Swallows a spark, tries to hold it in, and can't.
  burp: {
    place: ({ f, y }, clear) => { const x = f.x + 58; return clear(x - 32, y - 38, 78, 37) ? x : null; },
    async play(s, n, x) {
      const mx = x + 12, my = s.y - 11;
      s.look('look'); await s.spark(s.f.x + s.f.w / 2, s.f.y + 6, x + 18, s.y - 12, 750, 18);
      s.look('chew'); s.play('squash', 500); await s.wait(650);
      s.look('puff');
      await s.to(s.body, [{ transform: 'none' }, { transform: 'scale(1.12, .94)', offset: 0.3 }, { transform: 'scale(1.08, .98)', offset: 0.45 }, { transform: 'scale(1.32, 1.08)' }], 850, 'ease-in-out');
      await s.to(s.body, shake(13, (k) => `translateX(${k}px) scale(1.32, 1.08)`), 420, 'linear');
      s.still(); s.look('wow');
      s.go(s.body, [{ transform: 'scale(1.32, 1.08)' }, { transform: 'scale(.84, 1.1) rotate(8deg)', offset: 0.2 }, { transform: 'scale(.92, 1.04) rotate(6deg)', offset: 0.8 }, { transform: 'none' }], 900);
      const jet = s.add(`<svg class="pet-jet" viewBox="0 0 40 47" style="left:${mx - 13}px;top:${my - 29}px"><g class="pet-fk">${fire}</g></svg>`), at = (r, k) => `rotate(${r}deg) scale(${k})`;
      s.sparks(mx - 22, my, 9, 16);
      await s.to(jet, [{ transform: at(-90, '0') }, { transform: at(-90, '.95, 1.4'), offset: 0.2 }, { transform: at(-86, '.8, 1.2'), offset: 0.5 }, { transform: at(-93, '.9, 1.35'), offset: 0.75 }, { transform: at(-90, '0') }], 850);
      jet.remove(); s.look('look');
      for (let i = 0; i < 3; i++) drift(s, mx - 9, my - 5, -10 - i * 5, -8 - i * 3, 850, i * 170);
      await s.say('burpOops', 1500);
      s.look('wink'); s.play('wobble', 900); await s.say('burp', 2100);
    },
  },

  // Gets a barbell with the streak on its plates overhead, on the second try.
  heavy: {
    place: ({ c, y }, clear) => { for (let x = c.x + c.w - 62; x > c.x + 30; x -= 12) if (clear(x - 21, y - 41, 78, 40)) return x; return null; },
    async play(s, n, x) {
      const cx = x + 18, y = s.y, size = String(n).length > 2 ? 14 : 18;
      const plate = (px) => `<circle cx="${px}" cy="20" r="17" fill="${V}" stroke="${K}" stroke-width="4"/><text x="${px}" y="${20 + size * 0.36}" text-anchor="middle" font-size="${size}" font-weight="800" letter-spacing="-1" font-family="Inter, sans-serif" fill="${K}">${n}</text>`;
      const bar = s.add(`<svg viewBox="0 0 150 40" style="left:${cx - 37.5}px;top:${y - 20}px;width:75px;height:20px"><path d="M4 20H146" stroke="var(--pet-line)" stroke-width="6" stroke-linecap="round"/>${plate(20)}${plate(130)}</svg>`, true);
      s.look('wow');
      await s.to(bar, [{ transform: up(20), opacity: 0 }, { transform: up(0), opacity: 1, offset: 0.6 }, { transform: up(5), offset: 0.78 }, { transform: up(0) }], 460, 'ease-in'); s.play('squash', 500);
      await s.wait(550);
      s.look('grip'); await s.to(s.body, [{ transform: 'none' }, { transform: 'scale(1.12, .82)' }], 280);
      const strain = (lift, ms) => Promise.all([s.to(s.body, shake(15, (k) => `translateX(${k * 0.9}px) scale(1.1, .86)`), ms, 'linear'), s.to(bar, shake(15, (k, t) => `translateY(${-lift * Math.sin(t * Math.PI)}px) rotate(${k * 1.5}deg)`), ms, 'linear')]);
      await strain(4, 800);
      s.still(); s.go(bar, [{ transform: 'none' }, { transform: 'none' }], 10); s.look('look'); await s.wait(550);
      s.look('grip'); await strain(6, 520);
      s.still(); s.look('hoist');
      s.go(s.body, [{ transform: 'scale(1.12, .8)' }, { transform: 'scale(.92, 1.08)', offset: 0.6 }, { transform: 'none' }], 360, 'ease-out', { fill: 'none' });
      await s.to(bar, [{ transform: up(5) }, { transform: up(21), offset: 0.7 }, { transform: up(19) }], 340);
      s.sparks(cx - 28, y - 28, 6, 12); s.sparks(cx + 28, y - 28, 6, 12);
      s.go(s.body, shake(21, (k) => `translateX(${k / 2}px)`), 1000, 'linear', { fill: 'none' });
      await s.to(bar, shake(21, (k) => `${up(19)} rotate(${k * 1.3}deg)`), 1000, 'linear');
      s.look('happy');
      await s.to(bar, [{ transform: up(19) }, { transform: up(0), offset: 0.5 }, { transform: up(4), offset: 0.72 }, { transform: up(0) }], 480, 'ease-in'); s.play('squash', 500);
      for (const k of [-1, 1]) for (let i = 0; i < 2; i++) drift(s, cx + k * 30 - 4, y - 8, k * (6 + i * 5), -3 - i * 3, 600);
      s.look('flex'); await s.say('heavy', 2000);
      s.look('idle'); await s.to(bar, [{ opacity: 1 }, { opacity: 0, transform: 'translateY(4px) scale(.8)' }], 300);
    },
  },

  // Lights a torch from the flame and runs along the card with it.
  torch: {
    place: ({ f, c, y }, clear) => { const end = c.x + c.w - 44; for (let x = f.x + 40; x < end - 90; x += 10) if (clear(x - 14, y - 38, end - x + 50, 37)) return x; return null; },
    async play(s, n, x) {
      const y = s.y, end = s.c.x + s.c.w - 44, tip = () => { const t = s.box(s.body.querySelector('.pet-fk')); return [t.x + t.w / 2, t.y + 6]; };
      s.look('look'); await s.spark(s.f.x + s.f.w / 2, s.f.y + 4, x - 5, y - 24, 650, 8);
      s.look('torch'); s.sparks(x - 5, y - 24, 8, 10); s.play('squash', 500); await s.wait(650);
      s.every(70, () => { if (s.body.querySelector('.pet-fk')) s.ember(...tip(), rnd(-14, -4), rnd(-5, 3), 600); });
      await s.run(end, Math.max(700, (end - x) * 11)); s.play('squash', 500); await s.wait(350);
      await s.run(Math.max(x, end - 58), 600);
      s.quiet(); s.play('land', 500); s.sparks(...tip(), 12, 16);
      const [tx, ty] = tip(); await s.say('torch', 2200, { x: tx - 8, y: ty - 14, w: 20, h: 34 });
    },
  },
};

/* ---------- a new outfit ---------- */
// from and to are what it wears before and after; `stage` is the outfit it gets (1 sunglasses, 2 cape, 3 crown).
export async function evolve(s, { stage, from, to, count, caption, onNew }) {
  const last = ['shades', 'cape', 'crown'][stage - 1], mid = { ...to, [last]: false };
  if (s.visible()) {
    const p = s.here();
    s.look('look'); s.play('glance', 1800); await s.wait(500);
    if (s.f) await s.spark(s.f.x + s.f.w / 2, s.f.y + 8, p.x + 18, p.y + 22, 850, 30);
    s.look('chew'); s.play('squash', 500); await s.wait(800);
    s.look('wow'); s.play('wobble', 900); await s.wait(500);
  }
  const W = innerWidth, HH = innerHeight, cx = W / 2, cy = HH * 0.43, size = 168;
  const o = s.overlay('<div class="pet-evo"><div class="rays"></div><div class="glow"></div><div class="big"><div class="bb"></div></div><div class="cap"><b></b><span></span></div></div>');
  const $ = (q) => o.querySelector(q), big = $('.big'), bb = $('.bb'), cap = $('.cap'), glow = $('.glow'), rays = $('.rays');
  const p0 = s.screen(), home = p0 ? `translate(${p0.x + 18 - cx}px, ${p0.y + 18 - cy}px) scale(${36 / size})` : 'scale(0)';
  big.style.cssText = `left:${cx - size / 2}px;top:${cy - size / 2}px;width:${size}px;height:${size}px`;
  glow.style.top = rays.style.top = `${cy}px`; cap.style.top = `${cy + size * 0.72}px`;
  const draw = (mood, wear) => { bb.innerHTML = blob(mood, wear); };
  const dark = (a, b, ms) => s.go(o, [{ backgroundColor: `rgba(8, 8, 8, ${a})` }, { backgroundColor: `rgba(8, 8, 8, ${b})` }], ms);
  draw('wow', from); s.hide(); dark(0, 0.9, 600);
  await s.to(big, [{ transform: home }, { transform: 'translateY(-40px) scale(1.06)', offset: 0.75 }, { transform: 'none' }], 850, 'cubic-bezier(.3, 0, .2, 1)');

  // it gathers embers, shakes harder and flickers. No faster than three flashes a second.
  draw('grip', from);
  s.every(70, () => { for (let i = 0; i < 2; i++) { const a = rnd(0, 6.3), d = rnd(130, 210), e = s.dot(cx, cy, 7, o); s.go(e, [{ transform: `translate(${Math.cos(a) * d}px, ${Math.sin(a) * d}px)`, opacity: 0 }, { opacity: 1, offset: 0.3 }, { transform: 'scale(.3)', opacity: 1 }], 620, 'ease-in').then(() => e.remove()); } });
  s.go(glow, [{ transform: 'scale(.3)', opacity: 0 }, { transform: 'scale(1.1)', opacity: 0.55 }], 2300, 'ease-in');
  s.go(bb, shake(47, (k, t) => `translate(${k * t * 6}px, 0) scale(${1 + t * 0.09}, ${1 - t * 0.14})`), 2300, 'linear');
  await s.wait(700);
  for (let t = 0, gap = 280; t < 1600; t += gap, gap = Math.max(170, gap * 0.85)) { bb.classList.toggle('sil'); await s.wait(gap); }
  s.quiet(); s.still(bb); onNew();

  // and bursts
  const flash = s.add('<div class="flash"></div>', false, o); s.go(flash, [{ opacity: 0 }, { opacity: 1, offset: 0.15 }, { opacity: 0 }], 500);
  for (const delay of [0, 130]) s.go(s.add(`<div class="ring" style="left:${cx}px;top:${cy}px"></div>`, false, o), [{ transform: 'scale(.2)', opacity: 1 }, { transform: 'scale(4.2)', opacity: 0 }], 800, 'cubic-bezier(.1, .7, .3, 1)', { delay });
  s.sparks(cx, cy, 26, 200, 9, o); bb.classList.remove('sil');
  const thud = () => s.go(bb, [{ transform: 'none' }, { transform: 'scale(1.2, .76)', offset: 0.25 }, { transform: 'scale(.95, 1.07)', offset: 0.6 }, { transform: 'none' }], 480);
  draw('wow', mid); s.go(bb, [{ transform: 'scale(.7)' }, { transform: 'scale(1.22, 1.16)', offset: 0.35 }, { transform: 'scale(.94, .97)', offset: 0.7 }, { transform: 'none' }], 520);
  await s.wait(650);
  if (last === 'cape') { // twirls into it
    await s.frames(TWIRL - 500, (ms) => { bb.innerHTML = twirl(ms); });
    s.sparks(cx, cy + 60, 14, 130, 7, o);
    await s.frames(500, (ms) => { bb.innerHTML = twirl(TWIRL - 500 + ms); });
  } else {
    const item = s.add(`<svg class="item" viewBox="0 0 100 98">${PIECE[last]}</svg>`, false, big), shades = last === 'shades';
    if (shades) await s.to(item, [{ transform: 'translateY(-330px) rotate(-200deg)' }, { transform: 'translateY(-120px) rotate(-24deg)', offset: 0.55 }, { transform: 'translateY(-60px) rotate(12deg)', offset: 0.8 }, { transform: 'none' }], 1500, 'ease-in-out');
    else { s.go(rays, [{ opacity: 0 }, { opacity: 1 }], 900); await s.to(item, [{ transform: 'translateY(-420px)' }, { transform: 'none' }], 560, 'cubic-bezier(.6, 0, .9, .5)'); }
    item.remove(); draw(shades ? 'idle' : 'wow', to); thud(); s.sparks(cx, cy - (shades ? 0 : 70), 14, 130, 7, o); await s.wait(520);
    if (shades) {
      const g = s.add('<svg class="glint" viewBox="0 0 40 40"><path d="M20 0q2 18 20 20-18 2-20 20-2-18-20-20 18-2 20-20z"/></svg>', false, big);
      s.go(g, [{ transform: 'scale(0)' }, { transform: 'scale(1.2) rotate(90deg)', offset: 0.5 }, { transform: 'scale(0) rotate(180deg)' }], 800);
      draw('cool', to); await s.wait(700);
    }
  }
  $('.cap b').textContent = count; $('.cap span').textContent = caption; cap.style.visibility = 'visible';
  s.go(cap, [{ transform: 'translateY(26px) scale(.7)', opacity: 0 }, { transform: 'none', opacity: 1 }], 420, 'cubic-bezier(.2, 1.7, .4, 1)');
  draw(last === 'cape' ? 'cool' : 'flex', to); thud(); flow(bb);
  for (let i = 0; i < (stage === 3 ? 70 : 34); i++) s.go(s.add(`<i class="cft c${i % 3}" style="left:${rnd(0, W)}px;opacity:0"></i>`, false, o), [{ transform: 'translateY(-20px)', opacity: 1 }, { transform: `translate(${rnd(-50, 50)}px, ${HH + 30}px) rotate(${rnd(-700, 700)}deg)`, opacity: 1 }], rnd(1500, 2900), 'linear', { delay: rnd(0, 700) });
  await s.wait(2700);
  for (const e of [cap, rays, glow]) s.go(e, [{ opacity: getComputedStyle(e).opacity }, { opacity: 0 }], 280);
  draw('happy', to); flow(bb); dark(0.9, 0, 700);
  await s.to(big, [{ transform: 'none' }, { transform: 'translateY(-30px) scale(1.05)', offset: 0.25 }, { transform: home }], 750, 'cubic-bezier(.5, 0, .4, 1)');
}
