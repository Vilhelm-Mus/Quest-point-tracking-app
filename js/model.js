// Rules of the app: points, skill cards, muscles, projects and saved data.
// No screen code here, so every rule can be tested on its own.

export const AREAS = ['body', 'mind', 'soul'];
export const AXES = {
  power: ['Power', 'body'], agility: ['Agility', 'body'],
  calm: ['Calm', 'mind'], wisdom: ['Wisdom', 'mind'],
  bond: ['Bond', 'soul'], meaning: ['Meaning', 'soul']
};
export const AXIS_IDS = Object.keys(AXES);
export const MUSCLES = {
  chest: 'Chest', shoulder: 'Shoulders', biceps: 'Biceps', forearm: 'Forearms', abs: 'Abs', quad: 'Quads',
  upback: 'Upper back', triceps: 'Triceps', lowback: 'Lower back', glute: 'Glutes', ham: 'Hamstrings', calf: 'Calves'
};
export const MUSCLE_IDS = Object.keys(MUSCLES);
const LEGS = ['quad', 'glute', 'ham', 'calf'];
const DAY = 864e5;

export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const two = (n) => String(n).padStart(2, '0');
export const dayKey = (t) => { const d = new Date(t); return d.getFullYear() + '-' + two(d.getMonth() + 1) + '-' + two(d.getDate()); };
export const shiftDay = (key, n) => { const [y, m, d] = key.split('-').map(Number); return dayKey(new Date(y, m - 1, d + n, 12)); };
export const mondayOf = (key) => { const [y, m, d] = key.split('-').map(Number); return shiftDay(key, -((new Date(y, m - 1, d, 12).getDay() + 6) % 7)); };
export const endOfDay = (t, plus = 0) => { const d = new Date(t); return new Date(d.getFullYear(), d.getMonth(), d.getDate() + plus, 23, 59).getTime(); };
export const localStamp = (t) => { const d = new Date(t); return dayKey(t) + 'T' + two(d.getHours()) + ':' + two(d.getMinutes()); };

// ---------- skill cards ----------

export function targets(S) {
  return [
    ['muscle', 'Muscle'], ['walk', 'Walk'], ['legs', 'Legs'],
    ...AXIS_IDS.map((a) => [a, AXES[a][0]]),
    ...MUSCLE_IDS.map((m) => [m, MUSCLES[m]]),
    ...S.quests.filter((q) => q.id !== 'walk').map((q) => ['q:' + q.id, q.name])
  ].map(([v, t]) => ({ v, t }));
}
export function targetName(S, v) {
  const hit = targets(S).find((x) => x.v === v);
  return hit ? hit.t : 'Removed quest';
}
// slots 0-2 are body, 3-5 mind, 6-8 soul. Any skill of an area fits any of its three slots;
// which slot keeps the card in its list only says where the card is stored
export const areaSlots = (S, area) => S.slots.slice(area * 3, area * 3 + 3);
export const areaCards = (S, area) => areaSlots(S, area).flatMap((s) => s.cards);
export const cardIn = (S, i) => areaCards(S, Math.floor(i / 3)).find((c) => c.id === S.slots[i].on) || null;
export const activeCards = (S) => S.slots.map((_, i) => cardIn(S, i)).filter(Boolean);
// a skill that is already in another slot changes places with the one here
export function putCard(S, i, id) {
  const there = areaSlots(S, Math.floor(i / 3)).find((s) => s.on === id);
  if (there) there.on = S.slots[i].on;
  S.slots[i].on = id;
}
export function removeCard(S, id) { for (const s of S.slots) { s.cards = s.cards.filter((c) => c.id !== id); if (s.on === id) s.on = null; } }
// onlyUp leaves out what cards lower: to-dos and drawing pages are never worth less than planned
export function percent(S, tags, onlyUp = false) {
  let sum = 0;
  for (const c of activeCards(S)) {
    if (c.up && tags.includes(c.up)) sum += c.upv;
    if (!onlyUp && c.down && tags.includes(c.down)) sum -= c.downv;
  }
  return sum / 100;
}

// ---------- points ----------

const round = (n) => Math.round(n * 1000) / 1000;
const roundAll = (o) => { for (const k in o) o[k] = round(o[k]); return o; };
// stats of the quest's own area count double
export function axisShare(area, axes) {
  const list = axes.length ? axes : AXIS_IDS.filter((a) => AXES[a][1] === area);
  const w = list.map((a) => (AXES[a][1] === area ? 2 : 1));
  const all = w.reduce((s, n) => s + n, 0);
  return list.map((a, i) => [a, w[i] / all]);
}
// a main muscle gets twice as much as a helper
export function muscleShare(main, help) {
  const all = main.length * 2 + help.length;
  return all ? [...main.map((m) => [m, 2 / all]), ...help.map((m) => [m, 1 / all])] : [];
}
const muscleTags = (m) => (LEGS.includes(m) ? [m, 'legs'] : [m]);

export function gains(S, q, base = q.base, onlyUp = false) {
  const muscles = muscleShare(q.main || [], q.help || []);
  const tags = ['q:' + q.id, ...(muscles.length ? ['muscle'] : [])];
  const ax = {}, mu = {};
  let pts = 0;
  for (const [a, sa] of axisShare(q.area, q.axes || [])) {
    for (const [m, sm] of muscles.length ? muscles : [[null, 1]]) {
      const n = base * sa * sm * Math.max(0, 1 + percent(S, [...tags, a, ...(m ? muscleTags(m) : [])], onlyUp));
      pts += n; ax[a] = (ax[a] || 0) + n;
      if (m) mu[m] = (mu[m] || 0) + n;
    }
  }
  return { pts: round(pts), ax: roundAll(ax), mu: roundAll(mu) };
}
// Sleep in minutes: 6 h is worth the full points, 7 h twice that, 8 h or more three and a half times.
// In between it rises little by little, and a short night still counts for something.
export function sleepFactor(min) {
  const h = min / 60;
  return h <= 6 ? h / 6 : h <= 7 ? 1 + (h - 6) : h <= 8 ? 2 + (h - 7) * 1.5 : 3.5;
}
export const sleepWord = (min) => (min < 360 ? 'Every hour counts' : min < 420 ? 'Full points' : min < 480 ? 'Bonus!' : 'Super bonus!');
// 200 steps = 1 point of Power, 600 steps = 1 point of Agility; the muscles get 30% of the walking points
export function walkGains(S, steps) {
  const q = S.quests.find((x) => x.id === 'walk') || { main: ['calf'], help: [] };
  const power = steps / 200 * Math.max(0, 1 + percent(S, ['walk', 'power']));
  const agility = steps / 600 * Math.max(0, 1 + percent(S, ['agility']));
  const mu = {};
  for (const [m, s] of muscleShare(q.main, q.help)) mu[m] = steps / 200 * 0.3 * s * Math.max(0, 1 + percent(S, ['walk', ...muscleTags(m)]));
  return { pts: round(power + agility), ax: roundAll({ power, agility }), mu: roundAll(mu) };
}
// finishing in time adds 20%; late still earns the full base
export const todoBase = (t, now) => (t.due !== null && now <= t.due ? t.base * 1.2 : t.base);

// ---------- the diary: one record per day ----------

const day = (S, key) => S.days[key] || (S.days[key] = { e: [], steps: 0 });
// Same quest, same worth, no note: one line with a count. Returns the line's id, for undo.
export function addEntry(S, key, x) {
  const d = day(S, key);
  const last = d.e.find((e) => e.k === x.k && e.id === x.id && e.n === x.n && e.p === x.g.pts && !e.note && JSON.stringify(e.ax) === JSON.stringify(x.g.ax) && JSON.stringify(e.mu) === JSON.stringify(x.g.mu));
  if (last) { last.c += 1; return last.u; }
  const e = { u: uid(), k: x.k, id: x.id, n: x.n, p: x.g.pts, c: 1, ax: x.g.ax, mu: x.g.mu, note: '' };
  d.e.push(e);
  return e.u;
}
export function removeEntry(S, key, u) {
  const d = S.days[key];
  const e = d && d.e.find((x) => x.u === u);
  if (!e) return false;
  if (e.c > 1) e.c -= 1; else d.e = d.e.filter((x) => x !== e);
  return true;
}
export function setNote(S, key, u, text) {
  const d = S.days[key];
  const e = d && d.e.find((x) => x.u === u);
  const note = text.trim().slice(0, 200);
  if (!e || !note) return u;
  if (e.c > 1) {
    e.c -= 1;
    const own = { ...e, u: uid(), c: 1, note };
    d.e.push(own);
    return own.u;
  }
  e.note = note;
  return u;
}
export const countToday = (S, key, id) => (S.days[key] ? S.days[key].e : []).filter((e) => e.id === id).reduce((s, e) => s + e.c, 0);

const blank = () => ({ pts: 0, ax: {}, mu: {} });
const pile = (to, from, n) => { for (const k in from) to[k] = (to[k] || 0) + from[k] * n; };
export function sumDay(d) {
  const t = blank();
  if (!d) return t;
  if (d.s) { t.pts += d.s.pts; pile(t.ax, d.s.ax, 1); pile(t.mu, d.s.mu, 1); }
  for (const e of d.e) { t.pts += e.p * e.c; pile(t.ax, e.ax, e.c); pile(t.mu, e.mu, e.c); }
  return t;
}
export function sumDays(S, from, to) {
  const t = blank();
  for (const key in S.days) {
    if ((from && key < from) || (to && key > to)) continue;
    const d = sumDay(S.days[key]);
    t.pts += d.pts; pile(t.ax, d.ax, 1); pile(t.mu, d.mu, 1);
  }
  return t;
}
export function byArea(ax) {
  const out = { body: 0, mind: 0, soul: 0 };
  for (const a in ax) out[AXES[a][1]] += ax[a];
  return out;
}
// Older days keep their sums and notes only, so years of use still fit on the phone
export function compact(S, today) {
  const limit = shiftDay(today, -60);
  for (const key in S.days) {
    const d = S.days[key];
    if (key >= limit || !d.e.length) continue;
    const t = sumDay(d);
    d.s = { pts: round(t.pts), ax: roundAll(t.ax), mu: roundAll(t.mu) };
    d.notes = [...(d.notes || []), ...d.e.filter((e) => e.note).map((e) => e.note)];
    d.e = [];
    delete d.amt;
  }
}
export const notesOf = (d) => [...(d.notes || []), ...d.e.filter((e) => e.note).map((e) => e.note)];

// ---------- to-do ----------

const rank = (t) => (t.due === null ? Infinity : t.due);
// open quests: pinned first, then priority, then the nearest deadline; past due goes to the end
// once the person drags them (mine), their own order counts: pinned first, past due still last
export function sortTodos(todos, now, mine = false) {
  const late = (t) => t.due !== null && t.due < now;
  if (mine) return todos.filter((t) => !t.done).sort((a, b) => late(a) - late(b) || !!b.pin - !!a.pin);
  return todos.filter((t) => !t.done).sort((a, b) => !!b.pin - !!a.pin || late(a) - late(b) || b.prio - a.prio || (rank(a) === rank(b) ? 0 : rank(a) - rank(b)));
}
// whole calendar days, so something due tomorrow night has 1 day left
const daysTo = (due, now) => Math.round((new Date(dayKey(due) + 'T12:00') - new Date(dayKey(now) + 'T12:00')) / DAY);
export function timeLeft(due, now) {
  if (due === null) return 'No deadline';
  const m = Math.floor((due - now) / 6e4);
  if (m < 0) return 'Past due';
  if (m < 60) return m + ' min left';
  if (m < 1440) return Math.floor(m / 60) + ' h' + (m % 60 ? ' ' + (m % 60) + ' min' : '') + ' left';
  const d = daysTo(due, now);
  return d + (d === 1 ? ' day left' : ' days left');
}
// 3 days or less: red. 7 days or less: yellow. Later, past due or no deadline: plain
export function heat(due, now) {
  if (due === null || due < now || daysTo(due, now) > 7) return null;
  return daysTo(due, now) <= 3 ? ['#E98676', '#B93E30'] : ['#F2C650', '#B87A00'];
}

// ---------- drawing projects ----------

// Book, Illust or the person's own type. Times are only compared with finished projects of the same type.
export const typeKey = (b) => (b.kind === 'custom' ? 'custom:' + b.word.toLowerCase() : b.kind);
export const typeWord = (b) => (b.kind === 'book' ? 'Book' : b.kind === 'illust' ? 'Illust' : b.word || 'Work');
export const units = (b) => (b.kind === 'book' ? { many: 'pages', each: 'a page', full: 'full pages' } : b.kind === 'illust' ? { many: 'pictures', each: 'a picture', full: 'pictures' } : { many: b.unit || 'parts', each: 'each', full: b.unit || 'parts' });
// Books remember which pages are finished at each stage (did) and which were already paid for (paid);
// other projects only count. This makes any stage fit its project, also after an edit or from an old backup.
const upTo = (n) => Array.from({ length: n }, (_, i) => i + 1);
export function fitStage(g, kind, pages) {
  const out = { id: g.id, name: g.name, pts: g.pts, done: Math.min(g.done, pages), min: g.min };
  if (kind !== 'book') return out;
  const tidy = (x) => [...new Set(x.filter((n) => Number.isInteger(n) && n >= 1 && n <= pages))].sort((a, b) => a - b);
  out.did = tidy(Array.isArray(g.did) ? g.did : upTo(out.done));
  out.paid = tidy([...(Array.isArray(g.paid) ? g.paid : []), ...out.did]);
  out.done = out.did.length;
  return out;
}
export const nextPage = (b, g) => upTo(b.pages).find((n) => !g.did.includes(n));
export function markPage(g, page, on) {
  g.did = on ? [...g.did.filter((n) => n !== page), page].sort((a, b) => a - b) : g.did.filter((n) => n !== page);
  g.done = g.did.length;
}
// 0 not started, 1 orange, 2 yellow, 3 green, 4 finished. The furthest stage counts, so with five stages
// it is storyboard, sketch, ink; a page is finished only when every stage is.
export function pageState(b, page) {
  const has = b.stages.map((g) => g.did.includes(page));
  if (has.every(Boolean)) return 4;
  const far = has.lastIndexOf(true);
  if (far < 0) return 0;
  const t = b.stages.length > 2 ? far / (b.stages.length - 2) : 0;
  return t < 0.3 ? 1 : t < 0.6 ? 2 : 3;
}
// puts the items with these ids in this order; anything else keeps its place
export function reorder(list, ids) {
  const queue = ids.map((id) => list.find((x) => x.id === id)).filter(Boolean);
  return list.map((x) => (ids.includes(x.id) ? queue.shift() : x));
}
// an exercise works muscles: it lives in Body, and on Repeat only when asked (rep)
export const isMove = (q) => q.type !== 'walk' && q.type !== 'sleep' && q.main.length + q.help.length > 0;
export const onRepeat = (q) => !isMove(q) || q.rep;
// a copy goes right after its original
export function putAfter(list, x, id) { const i = list.findIndex((y) => y.id === id); list.splice(i < 0 ? list.length : i + 1, 0, x); }
export const pastLike = (S, b) => S.past.filter((p) => typeKey(p) === typeKey(b));
export const spent = (b) => b.stages.reduce((s, g) => s + g.min, 0);
export const hm = (n) => { const t = Math.round(n), h = Math.floor(t / 60); return h ? h + ' h' + (t % 60 ? ' ' + (t % 60) + ' min' : '') : t + ' min'; };
export function addTime(b, stageId, min, key) {
  const g = b.stages.find((x) => x.id === stageId);
  if (!g) return;
  const real = Math.max(-g.min, min);
  g.min += real;
  const today = b.log.find((l) => l.d === key);
  if (today) today.m += real; else b.log.push({ d: key, m: real });
}
export function plan(S, b, now) {
  const key = dayKey(now);
  const steps = b.stages.reduce((s, g) => s + g.done, 0);
  const all = b.pages * b.stages.length;
  const used = spent(b);
  // minutes a page over the last three finished projects of this type: all time divided by all pages
  const recentBooks = pastLike(S, b).slice(-3);
  const oldPace = recentBooks.length ? recentBooks.reduce((s, p) => s + p.min, 0) / recentBooks.reduce((s, p) => s + p.pages, 0) : 0;
  const known = b.stages.every((g) => g.done > 0 && g.min > 0);
  const total = known ? used + b.stages.reduce((s, g) => s + (b.pages - g.done) * g.min / g.done, 0) : oldPace * b.pages;
  const out = { pct: Math.round(steps / all * 100), used, total, state: '', need: 0, doing: 0, doneOn: null };
  if (steps >= all) return { ...out, state: 'finished' };
  if (!total) return { ...out, state: 'unknown' };
  const page = total / b.pages;
  // work still to do. Before every stage has its own pace, use the share of steps left
  const rest = (known ? total - used : total * (1 - steps / all)) * 1.15;
  // hours drawn per week, over the last 4 weeks or since the first entry if that is shorter
  const from = shiftDay(key, -27);
  const logs = b.log.filter((l) => l.d >= from && l.d <= key);
  const first = b.log.reduce((m, l) => (l.d < m ? l.d : m), key);
  const span = Math.round((new Date(key + 'T12:00') - new Date(first + 'T12:00')) / DAY) + 1;
  const weekly = Math.max(0, logs.reduce((s, l) => s + l.m, 0)) / Math.min(4, Math.max(1, span / 7));
  out.rest = rest;
  out.doing = weekly / page;
  out.doingMin = weekly;
  if (weekly) out.doneOn = now + rest / weekly * 7 * DAY;
  if (b.due === null) return { ...out, state: 'open' };
  if (b.due <= now) return { ...out, state: 'late' };
  out.needMin = rest / ((b.due - now) / (7 * DAY));
  out.need = out.needMin / page;
  // a pace needs a week of drawing before it means anything
  if (!b.log.length || span < 7) return { ...out, state: 'new' };
  const spare = out.doneOn === null ? -1 : (b.due - out.doneOn) / DAY;
  return { ...out, state: spare >= 7 ? 'track' : spare >= 0 ? 'just' : 'push' };
}

// ---------- drawing clock: { book, stage, start, acc, ask } ----------

export const clockMs = (c, now) => (c ? c.acc + (c.start ? Math.max(0, now - c.start) : 0) : 0);
export const pauseClock = (c, now) => ({ ...c, acc: clockMs(c, now), start: null });
export const stopClock = (c, now) => ({ ...c, start: null, acc: 0, ask: Math.max(1, Math.round(clockMs(c, now) / 6e4)) });

// ---------- body ----------

// eight levels of heat, dark blue (0) to white (7): for all points so far, and for one day of training
export const MARKS = [0, 0.01, 100, 250, 500, 1000, 2000, 3000];
export const DAY_MARKS = [0, 0.01, 10, 16, 22, 32, 45, 60];
export const tierOf = (n, marks = MARKS) => marks.filter((x) => n >= x).length - 1;
export function muscleWeek(S, m, today) {
  const list = (end) => Array.from({ length: 7 }, (_, i) => sumDay(S.days[shiftDay(today, end - 6 + i)]).mu[m] || 0);
  const week = list(0), before = list(-7);
  const now = week.reduce((s, n) => s + n, 0), last = before.reduce((s, n) => s + n, 0);
  const diff = last ? (now - last) / last : now ? 1 : 0;
  return { week, before, now, last, diff, word: !now && !last ? 'Resting' : diff > 0.1 ? 'Rising' : diff < -0.1 ? 'Easing' : 'Steady' };
}
export const ringSize = (n) => { for (let k = 100; ; k *= 10) for (const f of [1, 2.5, 5]) if (n <= k * f) return k * f; };

// ---------- saved data ----------

// Rebuilds the data field by field. Anything unknown or malformed is dropped, so a damaged
// or edited backup can never break the app. Throws if it is not one of our files.
export function clean(raw) {
  if (!raw || typeof raw !== 'object' || raw.app !== 'quest-points' || raw.v !== 1 || !Array.isArray(raw.quests) || !Array.isArray(raw.slots) || !raw.days || typeof raw.days !== 'object') throw new Error('This is not a Quest Points backup.');
  const str = (x, n, d = '') => (typeof x === 'string' ? x.slice(0, n) : d);
  const num = (x, lo, hi, d) => (typeof x === 'number' && isFinite(x) ? Math.min(hi, Math.max(lo, x)) : d);
  const int = (x, lo, hi, d) => Math.round(num(x, lo, hi, d));
  const time = (x) => (typeof x === 'number' && isFinite(x) && x > 0 && x < 4e12 ? x : null);
  const id = (x) => (typeof x === 'string' && /^[\w-]{1,40}$/.test(x) ? x : uid());
  const arr = (x, max) => (Array.isArray(x) ? x.filter((v) => v && typeof v === 'object').slice(0, max) : []);
  const from = (x, ok) => (Array.isArray(x) ? [...new Set(x.filter((v) => ok.includes(v)))] : []);
  const area = (x) => (AREAS.includes(x) ? x : 'body');
  const map = (x, ok) => { const o = {}; if (x && typeof x === 'object') for (const k of ok) if (typeof x[k] === 'number' && isFinite(x[k])) o[k] = num(x[k], 0, 1e9, 0); return o; };
  const isDay = (k) => /^\d{4}-\d\d-\d\d$/.test(k);

  const S = { app: 'quest-points', v: 1, backupAt: time(raw.backupAt), mine: raw.mine === true, rules: 3 };
  S.quests = arr(raw.quests, 500).map((q) => {
    const main = from(q.main, MUSCLE_IDS);
    // version 1.0 had no types: walking and sleep were recognised by their id
    const old = q.id === 'sleep' ? 'sleep' : q.once === true ? 'once' : 'tap';
    const type = q.id === 'walk' ? 'walk' : ['tap', 'once', 'amount', 'sleep'].includes(q.type) ? q.type : old;
    const name = !q.type && q.id === 'sleep' && q.name === 'Slept 6–7 h' ? 'Sleep' : str(q.name, 60, 'Quest');
    return { id: id(q.id), area: area(q.area), axes: from(q.axes, AXIS_IDS), name, note: str(q.note, 80), base: num(q.base, 0, 99, 10), type, pin: q.pin === true, rep: typeof q.rep === 'boolean' ? q.rep : !(main.length + (Array.isArray(q.help) ? q.help.length : 0)) || q.pin === true || ['push', 'row'].includes(q.id), per: int(q.per, 1, 999999, 1), unit: str(q.unit, 12), each: q.each === true, main, help: from(q.help, MUSCLE_IDS).filter((m) => !main.includes(m)) };
  });
  // rules 3 (version 1.5): a full night is worth 20 instead of 10 or 15, unless the person chose another number
  if (raw.rules !== 3) for (const q of S.quests) if (q.id === 'sleep' && (q.base === 10 || (raw.rules === 2 && q.base === 15))) q.base = 20;
  S.todos = arr(raw.todos, 2000).map((t) => ({ id: id(t.id), area: area(t.area), axes: from(t.axes, AXIS_IDS), name: str(t.name, 60, 'Quest'), note: str(t.note, 80), prio: int(t.prio, 1, 3, 2), pin: t.pin === true, base: num(t.base, 0, 99, 10), due: time(t.due), made: time(t.made) || Date.now(), done: t.done && isDay(t.done.d) ? { d: t.done.d, u: str(t.done.u, 40), p: num(t.done.p, 0, 1e6, 0) } : null }));
  const kind = (x) => ({ kind: ['book', 'illust', 'custom'].includes(x.kind) ? x.kind : 'book', word: str(x.word, 10), unit: str(x.unit, 12) });
  S.books = arr(raw.books, 100).map((b) => {
    const pages = int(b.pages, 1, 999, 1), type = kind(b).kind;
    const stages = arr(b.stages, 10).map((g) => ({ id: id(g.id), name: str(g.name, 30, 'Stage'), pts: num(g.pts, 1, 99, 5), done: int(g.done, 0, pages, 0), min: num(g.min, 0, 1e6, 0), did: g.did, paid: g.paid })).map((g) => fitStage(g, type, pages));
    return { id: id(b.id), name: str(b.name, 60, 'Project'), ...kind(b), area: b.area ? area(b.area) : 'soul', axes: b.area ? from(b.axes, AXIS_IDS) : ['meaning', 'wisdom'], pages, due: time(b.due), made: time(b.made) || Date.now(), stages, log: arr(b.log, 5000).filter((l) => isDay(l.d)).map((l) => ({ d: l.d, m: num(l.m, -1e5, 1e5, 0) })) };
  }).filter((b) => b.stages.length);
  S.past = arr(raw.past, 500).map((p) => ({ id: id(p.id), name: str(p.name, 60, 'Project'), ...kind(p), pages: int(p.pages, 1, 9999, 1), min: num(p.min, 1, 1e7, 1) }));
  if (raw.slots.length !== 9) throw new Error('This backup is missing skill slots.');
  S.slots = arr(raw.slots, 9).map((s) => {
    const cards = arr(s.cards, 100).map((c) => ({ id: id(c.id), name: str(c.name, 40, 'Skill'), how: str(c.how, 80), up: str(c.up, 50), upv: int(c.upv, 0, 99, 0), down: str(c.down, 50), downv: int(c.downv, 0, 99, 0) }));
    return { label: str(s.label, 12, 'Slot'), cards, on: s.on };
  });
  if (S.slots.length !== 9) throw new Error('This backup is missing skill slots.');
  S.slots.forEach((s, i) => { if (!cardIn(S, i) || areaSlots(S, Math.floor(i / 3)).slice(0, i % 3).some((x) => x.on === s.on)) s.on = null; });
  S.main = [0, 1, 2].map((g) => int(Array.isArray(raw.main) ? raw.main[g] : g * 3, g * 3, g * 3 + 2, g * 3));
  S.days = {};
  for (const k of Object.keys(raw.days)) {
    const d = raw.days[k];
    if (!isDay(k) || !d || typeof d !== 'object') continue;
    const out = { e: arr(d.e, 2000).map((e) => ({ u: str(e.u, 40) || uid(), k: str(e.k, 8), id: str(e.id, 40), n: str(e.n, 80), p: num(e.p, 0, 1e6, 0), c: int(e.c, 1, 9999, 1), ax: map(e.ax, AXIS_IDS), mu: map(e.mu, MUSCLE_IDS), note: str(e.note, 200) })), steps: int(d.steps, 0, 999999, 0) };
    if (d.s && typeof d.s === 'object') out.s = { pts: num(d.s.pts, 0, 1e9, 0), ax: map(d.s.ax, AXIS_IDS), mu: map(d.s.mu, MUSCLE_IDS) };
    if (d.amt && typeof d.amt === 'object') { out.amt = {}; for (const q of S.quests) if (typeof d.amt[q.id] === 'number') out.amt[q.id] = num(d.amt[q.id], 0, 1e7, 0); }
    if (Array.isArray(d.notes)) out.notes = d.notes.filter((n) => typeof n === 'string').slice(0, 200).map((n) => n.slice(0, 200));
    S.days[k] = out;
  }
  const c = raw.clock;
  const book = c && S.books.find((b) => b.id === c.book);
  S.clock = book && book.stages.some((g) => g.id === c.stage) ? { book: c.book, stage: c.stage, start: time(c.start), acc: num(c.acc, 0, 1e10, 0), ask: c.ask ? int(c.ask, 1, 1e5, 1) : null } : null;
  return S;
}
