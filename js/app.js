import * as M from './model.js';
import { seed } from './seed.js';
import { compile, render as draw } from './dom.js';
import { figure, FRONT, BACK } from './figure.js';
import * as T from './templates.js';

const VERSION = '1.3';
const KEY = 'quest-points', PREV = 'quest-points-yesterday', UNDO_RESTORE = 'quest-points-before-restore';
const { AXES, AXIS_IDS, MUSCLES, MUSCLE_IDS, dayKey, hm } = M;

const LOOK = {
  body: { deep: '#14594F', tint: '#D3E6DE', gem: '#35B39B' },
  mind: { deep: '#1B4F78', tint: '#D2E1EE', gem: '#4C9BD6' },
  soul: { deep: '#65357A', tint: '#E5D8EB', gem: '#B277C8' }
};
const NAME = { body: 'Body', mind: 'Mind', soul: 'Soul' };
const PRIO = ['', 'Low', 'Normal', 'High'];
const RANGE = { body: [[211, 237, 228], [27, 110, 92]], mind: [[214, 230, 244], [35, 96, 146]], soul: [[233, 211, 240], [122, 61, 147]] };
// light to dark, one shade for each stage
const shade = (area, k, n) => 'rgb(' + RANGE[area][0].map((c, i) => Math.round(c + (RANGE[area][1][i] - c) * (n > 1 ? k / (n - 1) : 0.6))).join(',') + ')';
const GREENS = ['#F4F7F2', '#A9DCCB', '#3FA58F', '#0F4A41', '#F0B93A'];
// a page of a book: not started, first stages, middle, inked, all done
const PAGE = ['#F4F7F2', '#F0913F', '#F5D34E', '#62BF8E', '#62BF8E'];
const GREEN_NAMES = ['', 'light green', 'green', 'dark green', 'gold'];

// ---------- saved data ----------

let S, saveFailed = false, rev = 0;
function load() {
  let damaged = false;
  for (const k of [KEY, PREV]) {
    try {
      const text = localStorage.getItem(k);
      if (text) return M.clean(JSON.parse(text));
    } catch (e) {
      damaged = true;
      try { localStorage.setItem(KEY + '-damaged', localStorage.getItem(k)); } catch (x) { /* storage is full or off */ }
    }
  }
  if (damaged) console.warn('Saved data could not be read. A copy is kept as ' + KEY + '-damaged.');
  return seed();
}
function save() {
  rev += 1;
  try {
    localStorage.setItem(KEY, JSON.stringify(S));
    saveFailed = false;
  } catch (e) { saveFailed = true; }
}
// once a day: keep yesterday's copy, squeeze old days, forget finished to-dos
function newDay() {
  const today = dayKey(Date.now());
  if (U.day === today) return;
  U.day = today;
  U.last = null;
  U.toast = false;
  try { const old = localStorage.getItem(KEY); if (old) localStorage.setItem(PREV, old); } catch (e) { /* the main copy still saves */ }
  M.compact(S, today);
  S.todos = S.todos.filter((t) => !t.done || t.done.d === today);
  save();
}

// ---------- screen state, not saved ----------

const U = {
  screen: 'quests', day: '', last: null, toast: false, noteOpen: false, note: '', sure: false,
  q: 'todo', back: 'todo', editing: false, draft: null, bookAt: 0, bk: null, stageAt: 0, bookTab: 'pages', page: 1, fresh: 0, old: { name: '', pages: '', hours: '', kind: '' }, sure2: '',
  s: 'slots', from: 'pick', realm: 0, slot: 0, card: null,
  mode: 'all', muscle: 'chest',
  l: 'main', restore: null, restoreError: '', update: null, updateNote: '', entry: 'walk', steps: '', sh: 6, sm: 0
};
let toastTimer = 0;
const now = () => Date.now();
const today = () => dayKey(now());
const go = (p) => () => { Object.assign(U, { sure: false, sure2: '' }, p); paint(); };
const act = (fn) => () => { fn(); save(); paint(); };
const fmt = (n) => (Math.round(n * 10) / 10).toLocaleString('en-US');
const whole = (n) => Math.round(n).toLocaleString('en-US');
const pill = (on, deep) => ({ on, bg: on ? deep || '#26363B' : '#F4F7F2', fg: on ? '#FFFFFF' : '#1F2A2E', edge: '#1F2A2E' });
const tab = (on) => ({ on, bg: on ? '#DDE3DC' : '#26363B', fg: on ? '#1F2A2E' : '#F4F7F2' });
const clamp = (x, lo, hi, d) => Math.min(hi, Math.max(lo, +x || d));
const digits = (text, n) => text.replace(/[^0-9]/g, '').slice(0, n);
const shortDate = (t) => new Date(t).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
const askDelete = (fn) => () => { if (U.sure) { U.sure = false; fn(); save(); } else U.sure = true; paint(); };
const deleteText = (what) => (U.sure ? 'Tap again to delete' : 'Delete ' + what);

const memo = {};
const cached = (key, fn) => { const tag = rev + '|' + U.day; if (!memo[key] || memo[key].tag !== tag) memo[key] = { tag, v: fn() }; return memo[key].v; };

function toast(last) {
  U.last = last; U.toast = true; U.noteOpen = false; U.note = '';
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { if (!U.noteOpen) { U.toast = false; paint(); } }, 6000);
}
function undo() {
  const l = U.last;
  if (!l) return;
  // typed amounts put the whole day back as it was
  if (l.snap !== undefined) { if (l.snap) S.days[l.d] = JSON.parse(l.snap); else delete S.days[l.d]; } else M.removeEntry(S, l.d, l.u);
  if (l.kind === 'todo') { const t = S.todos.find((x) => x.id === l.id); if (t) t.done = null; }
  if (l.kind === 'book') { const b = S.books.find((x) => x.id === l.id); const g = b && b.stages.find((x) => x.id === l.stage); if (g && l.page) { M.markPage(g, l.page, false); g.paid = g.paid.filter((n) => n !== l.page); } else if (g && g.done) g.done -= 1; }
  U.last = null; U.toast = false; U.noteOpen = false;
}
function logQuest(q) {
  const d = today();
  if (q.type === 'once' && M.countToday(S, d, q.id)) return;
  const g = M.gains(S, q);
  toast({ kind: 'rep', d, u: M.addEntry(S, d, { k: 'rep', id: q.id, n: q.name, g }), name: q.name, pts: g.pts, soul: q.area === 'soul' });
}

const typed = (q) => ['walk', 'amount', 'sleep'].includes(q.type);
const amountToday = (q) => { const d = S.days[today()]; return !d ? 0 : q.type === 'walk' ? d.steps : (d.amt && d.amt[q.id]) || 0; };
const earnedToday = (id) => { const d = S.days[today()]; return d ? d.e.filter((e) => e.id === id).reduce((s, e) => s + e.p * e.c, 0) : 0; };
function openEntry(q) {
  const m = q.type === 'sleep' ? amountToday(q) || 360 : 0;
  return go({ screen: q.type === 'sleep' ? 'sleep' : 'steps', entry: q.id, steps: '', sh: Math.floor(m / 60), sm: m % 60, toast: false });
}

// ---------- quests ----------

const blankQuest = (kind, more = {}) => ({ kind, id: '', name: '', note: '', area: 'mind', axes: ['calm', 'wisdom'], main: [], help: [], prio: 2, pin: false, base: '10', type: 'tap', per: '1000', unit: '', each: false, sel: 'Today', due: null, stamp: '', ...more });
const areaAxes = (a) => AXIS_IDS.filter((x) => AXES[x][1] === a);
const stage = (name, pts) => ({ id: M.uid(), name, pts: String(pts), done: 0, min: 0 });
const PRESET = {
  book: () => ({ pages: '24', stages: [stage('Storyboard', 5), stage('Sketch', 5), stage('Ink', 10), stage('Tone', 5), stage('Lettering', 5)] }),
  illust: () => ({ pages: '1', stages: [stage('Rough', 10), stage('Line art', 15), stage('Color', 20), stage('Finish', 10)] }),
  custom: () => ({ pages: '10', stages: [stage('Plan', 5), stage('Make', 10), stage('Finish', 5)] })
};
const blankBook = () => ({ id: '', name: '', kind: 'book', word: '', unit: '', area: 'soul', axes: ['meaning', 'wisdom'], date: '', touched: false, ...PRESET.book() });
const todoGains = (t) => M.gains(S, t, M.todoBase(t, now()), true);
const bookGains = (b, g) => M.gains(S, { id: b.id, area: b.area, axes: b.axes }, g.pts, true);

function until(due) {
  if (due === null) return '';
  const d = new Date(due);
  if (dayKey(due) !== today()) return 'by ' + shortDate(due);
  return d.getHours() === 23 && d.getMinutes() === 59 ? 'by tonight' : 'by ' + M.localStamp(due).slice(11);
}
function todoRow(t, top) {
  const n = now();
  const late = t.due !== null && t.due < n;
  const g = todoGains(t);
  const h = M.heat(t.due, n);
  const part = t.due === null || late ? 0 : Math.max(0.04, Math.min(1, (t.due - n) / Math.max(1, t.due - t.made)));
  const on = top ? '#F0C35A' : '#1F2A2E', off = top ? 'rgba(255,255,255,0.35)' : '#A9B6B0';
  const time = M.timeLeft(t.due, n);
  return {
    name: t.name, pin: t.pin, ...LOOK[t.area], body: t.area === 'body', mind: t.area === 'mind', soul: t.area === 'soul',
    prioText: PRIO[t.prio] + ' priority', line: t.note || PRIO[t.prio] + ' priority', b1: on, b2: t.prio > 1 ? on : off, b3: t.prio > 2 ? on : off,
    time, short: t.due === null ? '' : time.replace(/ h \d+ min/, ' h'), until: until(t.due), pts: '+' + fmt(g.pts),
    bar: Math.round(part * 100) + '%', barColor: h ? h[1] : LOOK[t.area].deep, heat: h ? 'linear-gradient(90deg, rgba(255,255,255,0), ' + h[0] + ')' : 'transparent',
    doneLabel: 'Complete ' + t.name,
    done: act(() => {
      const d = today();
      const u = M.addEntry(S, d, { k: 'todo', id: t.id, n: t.name, g });
      t.done = { d, u, p: g.pts };
      toast({ kind: 'todo', d, u, id: t.id, name: t.name, pts: g.pts, soul: t.area === 'soul' });
    }),
    edit: go({ q: 'form', back: 'todo', toast: false, draft: blankQuest('todo', { ...t, base: String(t.base), axes: t.axes.slice(), sel: t.due === null ? 'None' : 'Pick date', stamp: t.due === null ? '' : M.localStamp(t.due) }) })
  };
}
const editQuest = (q) => ({ q: 'form', back: 'repeat', toast: false, draft: blankQuest('rep', { ...q, base: String(q.base), per: String(q.per), axes: q.axes.slice(), main: q.main.slice(), help: q.help.slice() }) });

function questsView() {
  const n = now(), d = today();
  const day = cached('today', () => M.sumDay(S.days[U.day])), total = cached('total', () => M.sumDays(S));
  const open = M.sortTodos(S.todos, n);
  const first = open.find((t) => t.due === null || t.due >= n) || null;
  const done = S.todos.filter((t) => t.done && t.done.d === d);
  const list = ['todo', 'repeat', 'project'].includes(U.q);
  const running = !!S.clock && !S.clock.ask;
  return {
    go: goTabs, isList: list, isTodo: U.q === 'todo', isRepeat: U.q === 'repeat', isProject: U.q === 'project',
    today: whole(day.pts), total: whole(total.pts),
    tabs: [['todo', 'To do' + (open.length ? ' ' + open.length : '')], ['repeat', 'Repeat'], ['project', 'Project']].map(([id, label]) => ({ label, ...tab(U.q === id), pick: go({ q: id, toast: false, editing: false }) })),
    create: U.q === 'project' ? go({ q: 'book', toast: false, bk: blankBook() }) : go({ q: 'form', back: U.q, toast: false, draft: blankQuest(U.q === 'repeat' ? 'rep' : 'todo') }),
    hasTop: !!first, top: first ? todoRow(first, true) : {}, todos: open.filter((t) => t !== first).map((t) => todoRow(t, false)),
    noTodos: !open.length, noTodosText: done.length ? 'All done. Nice work!' : 'Nothing to do yet. Tap + to add a quest.',
    hasDone: done.length > 0,
    doneList: done.map((t) => ({ name: t.name, gem: LOOK[t.area].gem, pts: '+' + fmt(t.done.p), undoLabel: 'Reopen ' + t.name, undo: act(() => { M.removeEntry(S, t.done.d, t.done.u); t.done = null; U.toast = false; U.last = null; }) })),
    repeats: [...S.quests.filter((q) => q.pin), ...S.quests.filter((q) => !q.pin)].map((q) => {
      const type = typed(q), amount = type ? amountToday(q) : 0, c = M.countToday(S, d, q.id);
      const shut = q.type === 'once' && c > 0;
      const pts = type ? earnedToday(q.id) : M.gains(S, q).pts;
      const done = q.type === 'sleep' ? hm(amount) : amount.toLocaleString('en-US') + ' ' + (q.type === 'walk' ? 'steps' : q.unit);
      return {
        name: q.name, note: q.note, pin: q.pin, ...LOOK[q.area], pts: type && !amount ? 'Add' : '+' + fmt(pts),
        count: U.editing ? 'Edit' : type ? (amount ? done : 'Not yet') : shut ? 'Counted' : c ? '×' + c + ' today' : q.type === 'once' ? 'Once a day' : 'Not yet',
        aria: (U.editing ? 'Edit ' + q.name : q.type === 'walk' ? 'Add steps' : type ? 'Add ' + q.name : q.name + ', add ' + fmt(pts) + ' points') + (q.pin ? ', pinned' : ''),
        tap: U.editing ? go(editQuest(q)) : type ? openEntry(q) : act(() => logQuest(q))
      };
    }),
    editing: U.editing, toggleEdit: go({ editing: !U.editing }), editText: U.editing ? 'Done editing' : 'Edit quests', editEdge: U.editing ? '#F0C35A' : '#C9D3CE',
    hasToast: U.toast && !!U.last && list, toastPts: U.last ? '+' + fmt(U.last.pts) : '', toastName: U.last ? U.last.name : '',
    canNote: !!U.last && U.last.soul, noteOpen: U.noteOpen, noteShut: !U.noteOpen, note: U.note,
    openNote: go({ noteOpen: true }), setNote2: (e) => { U.note = e.target.value; }, undo: act(undo),
    closeToast: act(() => { M.setNote(S, U.last.d, U.last.u, U.note); U.toast = false; U.noteOpen = false; U.last = null; }),
    ...formView(), ...bookView(n), ...bookForm(), ...clockView(n, list, running)
  };
}

const DUES = [['None', () => null], ['1 hour', (n) => n + 36e5], ['3 hours', (n) => n + 108e5], ['Today', (n) => M.endOfDay(n)], ['Tomorrow', (n) => M.endOfDay(n, 1)], ['Pick date', null]];
function formView() {
  const f = U.draft;
  if ((U.q !== 'form' && U.q !== 'muscles') || !f) return {};
  const set = (p) => () => { U.sure = false; U.draft = { ...U.draft, ...p }; paint(); };
  const put = (k) => (e) => { U.draft = { ...U.draft, [k]: e.target.value }; };
  const rep = f.kind === 'rep', walk = f.id === 'walk';
  const role = (m) => (f.main.includes(m) ? 'main' : f.help.includes(m) ? 'helper' : '');
  // off, main, helper, off
  const cycle = (m) => {
    const r = role(m), main = f.main.filter((x) => x !== m), help = f.help.filter((x) => x !== m);
    set({ main: r === '' ? [...main, m] : main, help: r === 'main' ? [...help, m] : help })();
  };
  const paintMuscle = (m) => ({ fill: role(m) === 'main' ? '#14594F' : role(m) === 'helper' ? '#A9DCCB' : '#F4F7F2', line: '#1F2A2E', lw: 1.2 });
  return {
    isForm: U.q === 'form', isMuscles: U.q === 'muscles', draft: f, formTitle: (f.id ? 'Edit' : 'New') + (rep ? ' repeat' : ' to-do'),
    formTodo: !rep, formRep: rep && !!f.id, formCount: rep && !walk, formId: !!f.id, notWalk: !walk,
    togglePin: set({ pin: !f.pin }), pinText: f.pin ? 'Pinned' : 'Pin', pinBg: f.pin ? '#FF8A1F' : '#26363B', pinFg: f.pin ? '#1F2A2E' : '#F4F7F2', pinEdge: f.pin ? '#1F2A2E' : '#8FA09A',
    setBase: (e) => { U.draft = { ...U.draft, base: digits(e.target.value, 2) }; paint(); }, setPer: (e) => { U.draft = { ...U.draft, per: digits(e.target.value, 6) }; paint(); }, setUnit: put('unit'),
    isAmount: rep && f.type === 'amount', isSleep: rep && f.type === 'sleep', sleepInfo: '6 h: ' + fmt(clamp(f.base, 1, 99, 10)) + ' points. 7 h: ' + fmt(clamp(f.base, 1, 99, 10) * 1.5) + '. 8 h or more: ' + fmt(clamp(f.base, 1, 99, 10) * 2.5) + '.',
    eachs: [["The day's total", false], ['Each time', true]].map(([label, v]) => ({ label, ...pill(f.each === v), pick: set({ each: v }) })),
    setName: put('name'), setNote: put('note'), leave: go({ q: f.back || U.back }),
    areas: M.AREAS.map((a) => ({ label: NAME[a], ...pill(f.area === a, LOOK[a].deep), pick: set({ area: a, axes: areaAxes(a) }) })),
    axes: AXIS_IDS.map((a) => ({ label: AXES[a][0], ...pill(f.axes.includes(a), LOOK[AXES[a][1]].deep), pick: set({ axes: f.axes.includes(a) ? (f.axes.length > 1 ? f.axes.filter((x) => x !== a) : f.axes) : [...f.axes, a] }) })),
    prios: [1, 2, 3].map((p) => ({ label: PRIO[p], ...pill(f.prio === p), pick: set({ prio: p }) })),
    efforts: [5, 10, 20].map((b) => ({ label: '+' + b, ...pill(+f.base === b), pick: set({ base: String(b) }) })),
    counts: [['Every time', 'tap'], ['Once a day', 'once'], ['By amount', 'amount'], ['Hours of sleep', 'sleep']].map(([label, v]) => ({ label, ...pill(f.type === v), pick: set({ type: v }) })),
    chips: f.sel !== 'Pick date', custom: f.sel === 'Pick date',
    dues: DUES.map(([label]) => ({ label, ...pill(f.sel === label), pick: set({ sel: label, stamp: label === 'Pick date' ? M.localStamp(M.endOfDay(now(), 1)) : f.stamp }) })),
    setDate: put('stamp'), clearDate: set({ sel: 'None', stamp: '' }),
    askMuscles: rep && f.area === 'body' && f.type !== 'sleep', openMuscles: go({ q: 'muscles' }), closeMuscles: go({ q: 'form' }),
    muscleText: [...f.main, ...f.help].map((m) => MUSCLES[m]).join(', ') || 'None, tap to choose',
    figures: U.q === 'muscles' ? [figure(FRONT, true, 0.8655, paintMuscle, cycle), figure(BACK, false, 0.8655, paintMuscle, cycle)] : [],
    chipsM: MUSCLE_IDS.map((m) => ({ label: MUSCLES[m], aria: MUSCLES[m] + ', ' + (role(m) || 'not used'), pick: () => cycle(m), bg: role(m) === 'main' ? '#14594F' : role(m) ? '#A9DCCB' : '#F4F7F2', fg: role(m) === 'main' ? '#FFFFFF' : '#1F2A2E' })),
    canDelete: !walk, deleteText: deleteText('quest'),
    askDelete: askDelete(() => { if (rep) S.quests = S.quests.filter((q) => q.id !== f.id); else S.todos = S.todos.filter((t) => t.id !== f.id); U.q = rep ? 'repeat' : 'todo'; }),
    save: act(() => {
      const d = U.draft, n = now();
      const base = { id: d.id || M.uid(), area: d.area, axes: d.axes, name: d.name.trim() || 'Untitled quest', note: d.note.replace(/\s+/g, ' ').trim(), pin: d.pin, base: walk ? 0 : clamp(d.base, 1, 99, 10) };
      if (rep) {
        const body = d.area === 'body' && d.type !== 'sleep';
        const q = { ...base, type: d.type, per: clamp(d.per, 1, 999999, 1), unit: d.unit.trim(), each: d.each, main: body ? d.main : [], help: body ? d.help : [] };
        if (d.id) S.quests = S.quests.map((x) => (x.id === d.id ? q : x)); else S.quests.push(q);
        U.q = 'repeat';
      } else {
        const rule = DUES.find((x) => x[0] === d.sel);
        const picked = d.stamp ? new Date(d.stamp).getTime() : NaN;
        const due = rule && rule[1] ? rule[1](n) : isNaN(picked) ? null : picked;
        const old = S.todos.find((t) => t.id === d.id);
        // a new deadline restarts the time bar
        const same = old && old.due !== null && due !== null && Math.abs(old.due - due) < 6e4;
        const t = { ...base, prio: d.prio, due: same ? old.due : due, made: same ? old.made : n, done: null };
        if (old) S.todos = S.todos.map((x) => (x === old ? t : x)); else S.todos.push(t);
        U.q = 'todo';
      }
    })
  };
}

// ---------- drawing projects ----------

const bookLine = (b, g) => b.name + ', ' + g.name;
// Ticks or clears one page at one stage. A page pays once; clearing it the same day takes the points back,
// so a wrong tap leaves nothing behind. Later the points stay: work that was done was done.
function tickPage(b, g, page, on) {
  const d = today();
  M.markPage(g, page, on);
  if (!on) {
    const mine = (S.days[d] ? S.days[d].e : []).filter((e) => e.k === 'book' && e.id === b.id && e.n === bookLine(b, g));
    const e = mine.find((x) => !x.note) || mine[0];
    if (e) { M.removeEntry(S, d, e.u); g.paid = g.paid.filter((n) => n !== page); }
    U.last = null; U.toast = false;
    return;
  }
  if (M.pageState(b, page) === 4) U.fresh = page;
  if (g.paid.includes(page)) return;
  g.paid = [...g.paid, page];
  const gain = bookGains(b, g);
  toast({ kind: 'book', d, u: M.addEntry(S, d, { k: 'book', id: b.id, n: bookLine(b, g), g: gain }), id: b.id, stage: g.id, page, name: g.name + ', page ' + page, pts: gain.pts, soul: b.area === 'soul' });
}
// which stages share a colour, for the line under the boxes
function pageKey(b) {
  const names = ['', '', '', ''];
  b.stages.forEach((g, k) => { const s = M.pageState({ stages: [...b.stages.slice(0, k + 1).map(() => ({ did: [1] })), ...b.stages.slice(k + 1).map(() => ({ did: [] }))] }, 1); if (s < 4 && !names[s]) names[s] = g.name; });
  return [{ color: PAGE[0], label: 'Not started' }, ...[1, 2, 3].filter((s) => names[s]).map((s) => ({ color: PAGE[s], label: names[s] })), { color: '#FFD54A', label: 'Complete' }];
}
function pageView(b) {
  const n = Math.min(U.page, b.pages), s = M.pageState(b, n), done = b.stages.filter((g) => g.did.includes(n)).length;
  const turn = (k) => go({ page: (n - 1 + k + b.pages) % b.pages + 1, fresh: 0 });
  return {
    book: b.name, ...LOOK[b.area], n, color: PAGE[s], full: s === 4, cls: U.fresh === n ? 'fresh' : '', word: s === 4 ? 'Page complete!' : done + ' of ' + b.stages.length + ' stages', prev: turn(-1), next: turn(1),
    hint: 'Tap a stage when this page is finished with it. Tap again to clear it.',
    ticks: b.stages.map((g, k) => {
      const on = g.did.includes(n);
      return { name: g.name, on, rule: k ? '1px solid #C3CDC8' : '1px solid transparent', box: on ? '#62BF8E' : '#F4F7F2', pts: on ? 'Done' : g.paid.includes(n) ? '' : '+' + fmt(bookGains(b, g).pts), ptsColor: on ? '#45555A' : '#14594F', tap: act(() => { U.fresh = 0; tickPage(b, g, n, !on); }) };
    })
  };
}

const theBook = () => S.books[Math.min(U.bookAt, S.books.length - 1)] || null;
function bookView(n) {
  const b = theBook();
  const past = S.past.slice().reverse().map((p) => ({
    name: p.name, time: hm(p.min), line: M.typeWord(p) + ', ' + p.pages + ' ' + M.units(p).many + ', ' + fmt(p.min / p.pages / 60) + ' h ' + M.units(p).each,
    removeText: U.sure2 === p.id ? 'Tap again' : 'Delete',
    remove: () => { if (U.sure2 === p.id) { S.past = S.past.filter((x) => x !== p); save(); U.sure2 = ''; } else U.sure2 = p.id; paint(); }
  }));
  const o = U.old;
  // the past form offers the project's own type next to Book and Illust
  const mine = b && b.kind === 'custom' ? b : null;
  const types = [{ kind: 'book', word: '', unit: '' }, { kind: 'illust', word: '', unit: '' }, ...(mine ? [{ kind: 'custom', word: mine.word, unit: mine.unit }] : [])];
  const like = types.find((x) => x.kind === (o.kind || (b ? b.kind : 'book'))) || types[0];
  const cap = (x) => x[0].toUpperCase() + x.slice(1);
  const base = {
    hasBook: !!b, noBook: !b, isPast: U.q === 'past', pastList: past, old: o, openPast: go({ q: 'past' }), leavePast: go({ q: b ? 'time' : 'project' }),
    oldKinds: types.map((x) => ({ label: M.typeWord(x), ...pill(x === like), pick: () => { o.kind = x.kind; paint(); } })), oldMany: cap(M.units(like).many),
    setOldName: (e) => { o.name = e.target.value; }, setOldPages: (e) => { o.pages = digits(e.target.value, 4); paint(); }, setOldHours: (e) => { o.hours = digits(e.target.value, 5); paint(); },
    saveOld: act(() => { if (+o.pages && +o.hours) { S.past.unshift({ id: M.uid(), name: o.name.trim() || 'Untitled project', ...like, pages: +o.pages, min: o.hours * 60 }); U.old = { name: '', pages: '', hours: '', kind: o.kind }; } })
  };
  if (!b || !['project', 'time', 'page'].includes(U.q) || (U.q === 'page' && b.kind !== 'book')) return { ...base, isTime: false, isPage: false, isPaged: false, showPages: false, book: {}, stages: [], tm: { stages: [], adds: [] } };
  const p = M.plan(S, b, n), h = M.heat(b.due, n);
  const one = (x) => String(Math.round(x * 10) / 10);
  const left = Math.round((p.rest || 0) / 60);
  const u = M.units(b);
  // a few big pieces are easier to follow in hours than in parts of a picture
  const small = b.pages < 4;
  const rate = (parts, min) => (small ? one(min / 60) + ' h' : one(parts));
  const what = small ? '' : ' ' + u.full;
  const doing = p.doing ? 'doing ' + rate(p.doing, p.doingMin) : 'none lately';
  const plain = { okBg: '#F4F7F2', okFg: '#1F2A2E' };
  const fit = {
    finished: { ...plain, ok: 'Finished', pace: 'Every stage is done' },
    unknown: { ...plain, ok: 'Not sure yet', pace: 'Add time to every stage for an estimate' },
    open: { ...plain, ok: 'No deadline', pace: p.doing ? 'Doing ' + rate(p.doing, p.doingMin) + what + ' a week' : 'About ' + left + ' h to go' },
    late: { ...plain, ok: 'Past due', pace: 'About ' + left + ' h to go' },
    new: { ...plain, ok: 'Just started', pace: 'Need ' + rate(p.need, p.needMin) + what + ' a week' },
    track: { ok: 'On track', okBg: '#14594F', okFg: '#FFFFFF' }, just: { ok: 'Just in time', okBg: '#F2C650', okFg: '#1F2A2E' }, push: { ok: 'Needs a push', okBg: '#E98676', okFg: '#1F2A2E' }
  }[p.state];
  const at = Math.min(U.stageAt, b.stages.length - 1), c = S.clock;
  const last = M.pastLike(S, b).pop();
  const word = M.typeWord(b).toUpperCase(), paint5 = (k) => shade(b.area, k, b.stages.length);
  const asking = c && c.ask, showPages = b.kind === 'book' && U.bookTab === 'pages';
  return {
    ...base, isTime: U.q === 'time', leaveTime: go({ q: 'project', fresh: 0 }), isPage: U.q === 'page', pg: U.q === 'page' ? pageView(b) : { ticks: [] },
    isPaged: b.kind === 'book', showPages,
    bookTabs: [['pages', 'Pages'], ['stages', 'Stages']].map(([id, label]) => ({ label, ...tab(U.bookTab === id), pick: go({ bookTab: id, fresh: 0 }) })),
    // up to 24 pages fit an iPhone SE without scrolling with six in a row
    pageCols: b.pages <= 24 ? 6 : 8, pageSize: b.pages <= 24 ? '40px' : '33px',
    pages: !showPages ? [] : Array.from({ length: b.pages }, (_, i) => {
      const s = M.pageState(b, i + 1), done = b.stages.filter((g) => g.did.includes(i + 1)).length;
      return { n: i + 1, color: PAGE[s], full: s === 4, cls: U.fresh === i + 1 ? 'fresh' : '', aria: 'Page ' + (i + 1) + ', ' + (s === 4 ? 'complete' : done + ' of ' + b.stages.length + ' stages done'), open: go({ q: 'page', page: i + 1, fresh: 0, toast: false }) };
    }),
    pageKey: pageKey(b),
    book: {
      ...LOOK[b.area], word, wordSize: Math.min(112, Math.round(430 / word.length)) + 'px', name: b.name, pct: p.pct + '%', pagesText: b.pages + ' ' + (b.pages === 1 && b.kind === 'illust' ? 'picture' : u.many) + ', ' + hm(p.used) + ' so far', editLabel: 'Edit ' + b.name,
      heat: h ? 'linear-gradient(90deg, rgba(255,255,255,0), ' + h[0] + ')' : 'transparent', when: b.due === null ? '' : M.timeLeft(b.due, n) + ', ' + until(b.due),
      pace: 'Need ' + rate(p.need, p.needMin) + what + ' a week, ' + doing, ...fit,
      edit: go({ q: 'book', toast: false, bk: { ...b, pages: String(b.pages), date: b.due === null ? '' : dayKey(b.due), stages: b.stages.map((g) => ({ ...g, pts: String(g.pts) })) } })
    },
    stages: showPages ? [] : b.stages.map((g, k) => {
      const full = g.done >= b.pages, gain = bookGains(b, g);
      return {
        color: LOOK[b.area].deep, name: g.name, count: g.done + '/' + b.pages, bar: Math.round(g.done / b.pages * 100) + '%', pts: full ? 'Done' : '+' + fmt(gain.pts), chip: full ? '#C3CDC8' : '#F0C35A',
        time: c && c.book === b.id && c.stage === g.id && !c.ask ? (c.start ? 'Drawing now' : 'Paused') : g.min ? hm(g.min) : 'No time yet',
        timeLabel: 'Time on ' + g.name + ', ' + hm(g.min), openTime: go({ q: 'time', stageAt: k, toast: false }),
        aria: g.name + ', ' + g.done + ' of ' + b.pages + ' ' + u.many + (full ? ', done' : ', add one'),
        tap: act(() => {
          if (full) return;
          if (b.kind === 'book') { tickPage(b, g, M.nextPage(b, g), true); return; }
          const d = today();
          g.done += 1;
          toast({ kind: 'book', d, u: M.addEntry(S, d, { k: 'book', id: b.id, n: bookLine(b, g), g: gain }), id: b.id, stage: g.id, name: g.name + ', ' + g.done + ' of ' + b.pages, pts: gain.pts, soul: b.area === 'soul' });
        })
      };
    }),
    bookDone: p.state === 'finished',
    shelve: act(() => {
      if (p.used) S.past.push({ id: M.uid(), name: b.name, kind: b.kind, word: b.word, unit: b.unit, pages: b.pages, min: p.used });
      if (c && c.book === b.id) S.clock = null;
      S.books = S.books.filter((x) => x !== b); U.bookAt = 0; U.toast = false; U.last = null;
    }),
    manyBooks: S.books.length > 1, nextBook: go({ fresh: 0, bookAt: (S.books.indexOf(b) + 1) % S.books.length, stageAt: 0, toast: false }), nextText: S.books.length > 1 ? 'Next project: ' + S.books[(S.books.indexOf(b) + 1) % S.books.length].name : '',
    tm: {
      name: b.name, total: hm(p.used), left: p.total > p.used ? 'About ' + Math.round(p.total / 60) + ' h in all' : '', pickName: b.stages[at].name,
      stages: b.stages.map((g, k) => ({ name: g.name, min: g.min, time: hm(g.min), each: g.done && g.min ? hm(g.min / g.done) + ' ' + u.each : '', color: paint5(k), on: k === at, bg: k === at ? '#26363B' : 'transparent', fg: k === at ? '#F4F7F2' : '#1F2A2E', pick: go({ stageAt: k }) })),
      adds: [['−15 m', -15], ['+15 m', 15], ['+30 m', 30], ['+1 h', 60], ['+2 h', 120]].map(([label, m]) => ({ label, bg: m < 0 ? '#C3CDC8' : '#F0C35A', tap: act(() => { if (asking) c.ask = Math.max(1, c.ask + m); else M.addTime(b, b.stages[at].id, m, today()); }) })),
      lastText: (p.doneOn && !['finished', 'new'].includes(p.state) ? 'At this pace, done around ' + shortDate(p.doneOn) + '. ' : '') + (last ? 'Last time: ' + last.name + ', ' + last.pages + ' ' + u.many + ' in ' + hm(last.min) + ', ' + fmt(last.min / last.pages / 60) + ' h ' + u.each + '.' : '')
    }
  };
}
function bookForm() {
  const f = U.bk;
  if (U.q !== 'book' || !f) return {};
  const set = (p) => () => { U.sure = false; U.sure2 = ''; U.bk = { ...U.bk, ...p }; paint(); };
  const type = (k, more = {}) => (e) => { U.bk = { ...U.bk, ...more, [k]: e.target.value }; };
  const put = (id, p) => { U.bk = { ...U.bk, touched: true, stages: U.bk.stages.map((g) => (g.id === id ? { ...g, ...p } : g)) }; };
  const many = M.units(f).many;
  return {
    isBookForm: true, bk: f, bookTitle: f.id ? 'Edit project' : 'New project', leaveBook: go({ q: 'project' }),
    setBookName: type('name'), setWord: type('word'), setUnit: (e) => { type('unit')(e); paint(); }, setBookDate: type('date'), setPages: (e) => { U.bk = { ...U.bk, paged: true, pages: digits(e.target.value, 3) }; paint(); },
    bkMany: many[0].toUpperCase() + many.slice(1), ownKind: f.kind === 'custom',
    // a new project takes the stages of its type, unless they were already changed by hand
    kinds: [['book', 'Book'], ['illust', 'Illust'], ['custom', 'My own']].map(([k, label]) => ({ label, ...pill(f.kind === k), pick: () => set({ kind: k, ...(U.bk.id || U.bk.touched ? {} : { ...PRESET[k](), ...(U.bk.paged ? { pages: U.bk.pages } : {}) }) })() })),
    bkAreas: M.AREAS.map((a) => ({ label: NAME[a], ...pill(f.area === a, LOOK[a].deep), pick: set({ area: a, axes: a === 'soul' ? ['meaning', 'wisdom'] : areaAxes(a) }) })),
    axes: AXIS_IDS.map((a) => ({ label: AXES[a][0], ...pill(f.axes.includes(a), LOOK[AXES[a][1]].deep), pick: set({ axes: f.axes.includes(a) ? (f.axes.length > 1 ? f.axes.filter((x) => x !== a) : f.axes) : [...f.axes, a] }) })),
    bkStages: f.stages.map((g, k) => {
      const sure = U.sure2 === g.id;
      return {
        name: g.name, pts: g.pts, label: 'Stage ' + (k + 1), ptsLabel: 'Points for stage ' + (k + 1), wide: sure ? '56px' : '30px',
        set: (e) => put(g.id, { name: e.target.value }), setPts: (e) => { put(g.id, { pts: digits(e.target.value, 2) }); paint(); },
        removeText: sure ? 'Delete' : '✕', removeLabel: (sure ? 'Tap again to delete ' : 'Delete ') + (g.name || 'stage ' + (k + 1)),
        // a stage with work in it asks once more
        remove: () => { if ((g.done || g.min) && !sure) U.sure2 = g.id; else { U.sure2 = ''; U.bk = { ...U.bk, touched: true, stages: U.bk.stages.filter((x) => x.id !== g.id) }; } paint(); }
      };
    }),
    canAddStage: f.stages.length < 10, addStage: () => { U.bk = { ...U.bk, touched: true, stages: [...U.bk.stages, stage('', 5)] }; paint(); },
    canDelete: !!f.id, deleteText: deleteText('project'),
    askDelete: askDelete(() => { S.books = S.books.filter((b) => b.id !== f.id); if (S.clock && S.clock.book === f.id) S.clock = null; U.q = 'project'; U.bookAt = 0; U.last = null; }),
    saveBook: act(() => {
      const d = U.bk, pages = Math.max(1, +d.pages || 1);
      const used = d.stages.filter((g) => g.name.trim());
      const old = S.books.find((b) => b.id === d.id);
      const b = {
        id: d.id || M.uid(), name: d.name.trim() || 'Untitled project', pages, kind: d.kind, word: d.word.trim(), unit: d.unit.trim(), area: d.area, axes: d.axes, due: d.date ? M.endOfDay(new Date(d.date + 'T12:00').getTime()) : null, made: old ? old.made : now(), log: old ? old.log : [],
        stages: (used.length ? used : [stage('Work', 10)]).map((g) => M.fitStage({ ...g, name: g.name.trim(), pts: clamp(g.pts, 1, 99, 5) }, d.kind, pages))
      };
      if (old) S.books = S.books.map((x) => (x === old ? b : x)); else { S.books.push(b); U.bookAt = S.books.length - 1; }
      if (S.clock && S.clock.book === b.id && !b.stages.some((g) => g.id === S.clock.stage)) S.clock = null;
      U.q = 'project'; U.last = null;
    })
  };
}
function clockView(n, list, running) {
  const c = S.clock, b = theBook();
  const cb = c && S.books.find((x) => x.id === c.book), cs = cb && cb.stages.find((g) => g.id === c.stage);
  const name = cs ? cs.name : '';
  const secs = Math.floor(M.clockMs(c, n) / 1000), two = (x) => String(x).padStart(2, '0');
  const long = secs > 3 * 3600;
  const show = () => { if (cb) Object.assign(U, { screen: 'quests', q: 'time', bookAt: S.books.indexOf(cb), stageAt: cb.stages.indexOf(cs), toast: false }); };
  const at = b ? b.stages[Math.min(U.stageAt, b.stages.length - 1)] : null;
  return {
    clockIdle: !c, clockOn: running, clockAsk: !!c && !!c.ask, clockStrip: running && list && !U.toast,
    clockTime: Math.floor(secs / 3600) + ':' + two(Math.floor(secs / 60) % 60) + ':' + two(secs % 60),
    clockName: !running ? '' : !c.start ? name + ', paused' : long ? 'Still drawing ' + name + '?' : 'Drawing ' + name, clockShort: !running ? '' : c.start && long ? name + '?' : name,
    pauseText: running && !c.start ? 'Resume' : 'Pause',
    startClock: act(() => { if (at) S.clock = { book: b.id, stage: at.id, start: now(), acc: 0, ask: null }; }),
    pauseClock: act(() => { S.clock = c.start ? M.pauseClock(c, now()) : { ...c, start: now() }; }),
    stopClock: act(() => { S.clock = M.stopClock(c, now()); show(); }), openClock: () => { show(); paint(); },
    dropClock: act(() => { S.clock = null; }), keepClock: act(() => { if (cs) M.addTime(cb, cs.id, c.ask, today()); S.clock = null; }),
    keepText: c && c.ask ? 'Save ' + hm(c.ask) : '', addText: c && c.ask ? 'Fix the time for ' + name + ' first?' : 'Or add time to ' + (at ? at.name : '')
  };
}

// ---------- steps ----------

const backToRepeat = go({ screen: 'quests', q: 'repeat' });
function saveTyped(q, g, amount, name, replace) {
  const d = today(), snap = S.days[d] ? JSON.stringify(S.days[d]) : '';
  if (replace && S.days[d]) S.days[d].e = S.days[d].e.filter((e) => e.id !== q.id);
  const u = M.addEntry(S, d, { k: q.type === 'walk' ? 'steps' : q.type, id: q.id, n: q.name, g });
  const day = S.days[d];
  if (q.type === 'walk') day.steps = amount; else day.amt = { ...day.amt, [q.id]: amount };
  toast({ kind: 'typed', d, u, snap, name, pts: g.pts, soul: q.area === 'soul' });
}
function stepsView() {
  const q = S.quests.find((x) => x.id === U.entry && x.type !== 'sleep') || S.quests.find((x) => x.id === 'walk');
  const walk = q.type === 'walk', unit = walk ? 'steps' : q.unit;
  const before = amountToday(q), typedIn = +U.steps || 0, more = q.each ? typedIn : typedIn - before, ok = more > 0;
  const n = (x) => (x.toLocaleString('en-US') + ' ' + unit).trim();
  const g = !ok ? { pts: 0 } : walk ? M.walkGains(S, more) : M.gains(S, q, q.base * more / q.per);
  const s = S.slots[1], card = s.cards.find((c) => c.id === s.on);
  return {
    go: { Main: backToRepeat }, isWalk: walk, title: walk ? 'Add steps' : q.name, label: walk ? "Today's total from your main phone" : q.each ? 'Add ' + (unit || 'amount') : "Today's total" + (unit ? ', ' + unit : ''),
    value: typedIn.toLocaleString('en-US'), lastText: (q.each ? 'So far today ' : 'Last entry ') + before.toLocaleString('en-US'),
    diff: ok ? (walk ? more.toLocaleString('en-US') + ' new steps' : n(more) + ' more') : q.each || !before ? (walk ? 'Enter your steps' : fmt(q.base) + ' points for every ' + n(q.per)) : 'Enter more than ' + before.toLocaleString('en-US'),
    cardName: card ? card.name : 'none', cardText: card ? cardText(card).plus : '', changeCard: go({ screen: 'skills', s: 'pick', slot: 1 }),
    save: ok ? 'Save +' + fmt(g.pts) + ' points' : 'Back without saving', saveBg: ok ? '#F0C35A' : '#B4BEB9',
    keys: ['1', '2', '3', '4', '5', '6', '7', '8', '9', '00', '0', 'Del'].map((label) => ({ label, aria: label === 'Del' ? 'Delete one digit' : label, press: go({ steps: label === 'Del' ? U.steps.slice(0, -1) : (U.steps + label).replace(/^0+/, '').slice(0, 6) }) })),
    saveSteps: act(() => { if (ok) saveTyped(q, g, before + more, n(more), false); U.screen = 'quests'; U.q = 'repeat'; })
  };
}
function sleepView() {
  const q = S.quests.find((x) => x.id === U.entry);
  const min = U.sh * 60 + U.sm, g = M.gains(S, q, q.base * M.sleepFactor(min)), before = amountToday(q);
  const key = (label, on, p, aria) => ({ label, on, aria, bg: on ? '#1B4F78' : '#DDE3DC', fg: on ? '#FFFFFF' : '#1F2A2E', pick: go(p) });
  return {
    go: { Main: backToRepeat }, title: q.name, value: hm(min), pts: '+' + fmt(g.pts), word: M.sleepWord(min),
    // the bar runs from 0 to 9 hours
    bar: Math.min(100, Math.round(min / 540 * 100)) + '%', barColor: min < 360 ? '#7DB0D9' : min < 420 ? '#3FA58F' : min < 480 ? '#0F6A58' : '#F0B93A',
    hours: Array.from({ length: 12 }, (_, i) => key(String(i + 1), U.sh === i + 1, { sh: i + 1 }, i + 1 + ' hours')),
    minutes: Array.from({ length: 12 }, (_, i) => key(String(i * 5).padStart(2, '0'), U.sm === i * 5, { sm: i * 5 }, i * 5 + ' minutes')),
    saveText: (before ? 'Change to +' : 'Save +') + fmt(g.pts) + ' points',
    save: act(() => { saveTyped(q, g, min, q.name + ' ' + hm(min), true); U.screen = 'quests'; U.q = 'repeat'; })
  };
}

// ---------- skills ----------

const cardText = (c) => ({ plus: c.up && c.upv ? M.targetName(S, c.up) + ' +' + c.upv + '%' : '', minus: c.down && c.downv ? M.targetName(S, c.down) + ' −' + c.downv + '%' : '' });
function skillsView() {
  const areaOf = (i) => M.AREAS[Math.floor(i / 3)];
  const row = (i) => {
    const s = S.slots[i], c = s.cards.find((x) => x.id === s.on), name = c ? c.name : 'Empty';
    return { label: s.label, gem: LOOK[areaOf(i)].gem, on: !!c, off: !c, name, aria: 'Main skill, ' + s.label + ', ' + name, ...(c ? cardText(c) : { plus: '', minus: '' }), open: go({ s: 'pick', slot: i }) };
  };
  const cardsOf = (i, from) => S.slots[i].cards.map((c) => {
    const s = S.slots[i], on = s.on === c.id;
    return {
      name: c.name, how: c.how, ...cardText(c), gem: LOOK[areaOf(i)].gem, on, off: !on, editLabel: 'Edit ' + c.name,
      toggle: act(() => { s.on = on ? null : c.id; if (from === 'pick' && !on) U.s = 'slots'; }),
      edit: go({ s: 'edit', from, slot: i, card: { ...c, upv: String(c.upv || ''), downv: String(c.downv || '') } })
    };
  });
  const add = (i, from) => go({ s: 'edit', from, slot: i, card: { id: '', name: '', how: '', up: areaAxes(areaOf(i))[0], upv: '5', down: '', downv: '' } });
  const f = U.card, cur = S.slots[U.slot], g = Math.floor(U.slot / 3);
  const put = (k) => (e) => { U.card = { ...U.card, [k]: k === 'upv' || k === 'downv' ? digits(e.target.value, 2) : e.target.value }; paint(); };
  const v = {
    go: goTabs, isHome: U.s === 'slots' || U.s === 'all', isSlots: U.s === 'slots', isAll: U.s === 'all', isPick: U.s === 'pick', isEdit: U.s === 'edit' && !!f,
    tabA: tab(U.s === 'slots'), tabB: tab(U.s === 'all'), count: S.slots.filter((s) => s.on).length + '/9', toSlots: go({ s: 'slots' }), toAll: go({ s: 'all' }),
    groups: M.AREAS.map((a, i) => ({ word: NAME[a].toUpperCase(), deep: LOOK[a].deep, tint: LOOK[a].tint, main: row(S.main[i]), subs: [0, 1, 2].map((j) => i * 3 + j).filter((n) => n !== S.main[i]).map(row) })),
    realms: M.AREAS.map((a, i) => ({ label: NAME[a], on: i === U.realm, bg: i === U.realm ? LOOK[a].deep : '#26363B', edge: i === U.realm ? '#F0C35A' : '#8FA09A', pick: go({ realm: i }) })),
    sections: U.s === 'all' ? [0, 1, 2].map((j) => U.realm * 3 + j).map((i) => ({ label: S.slots[i].label, addLabel: 'New skill for ' + S.slots[i].label, add: add(i, 'all'), cards: cardsOf(i, 'all') })) : [],
    slotName: cur.label, isMain: S.main[g] === U.slot, canMain: S.main[g] !== U.slot, makeMain: act(() => { S.main[g] = U.slot; U.s = 'slots'; }),
    cards: U.s === 'pick' ? cardsOf(U.slot, 'pick') : [], add: add(U.slot, 'pick')
  };
  if (!v.isEdit) return v;
  const lists = M.targets(S);
  const gone = (x) => (x && !lists.some((o) => o.v === x) ? [{ v: x, t: 'Removed quest' }] : []);
  return {
    ...v, draft: f, editTitle: f.id ? 'Edit skill' : 'New skill', leaveEdit: go({ s: U.from }),
    set: { name: put('name'), how: put('how'), up: put('up'), upv: put('upv'), down: put('down'), downv: put('downv') },
    upList: [...lists, ...gone(f.up)], downList: [{ v: '', t: 'Nothing' }, ...lists, ...gone(f.down)],
    canDelete: !!f.id, deleteText: deleteText('skill'), askDelete: askDelete(() => { cur.cards = cur.cards.filter((c) => c.id !== f.id); if (cur.on === f.id) cur.on = null; U.s = U.from; }),
    save: act(() => {
      const d = U.card;
      const c = { id: d.id || M.uid(), name: d.name.trim() || 'Untitled skill', how: d.how.trim(), up: d.up, upv: +d.upv || 0, down: d.down, downv: d.down ? +d.downv || 0 : 0 };
      if (d.id) cur.cards = cur.cards.map((x) => (x.id === d.id ? c : x)); else cur.cards.push(c);
      U.s = U.from;
    })
  };
}

// ---------- body ----------

function bodyView() {
  const all = cached('total', () => M.sumDays(S)).mu, day = cached('today', () => M.sumDay(S.days[U.day])).mu;
  const id = U.muscle, i = MUSCLE_IDS.indexOf(id);
  const level = (m) => { const n = day[m] || 0; return U.mode === 'all' ? M.tierOf(all[m] || 0) : n <= 0 ? 0 : n < 10 ? 1 : n < 20 ? 2 : 3; };
  const look = (m) => ({ fill: GREENS[level(m)], line: m === id ? '#E07A12' : '#1F2A2E', lw: m === id ? 3.2 : 1.2 });
  const pick = (m) => go({ muscle: m })();
  const w = cached('week-' + id, () => M.muscleWeek(S, id, U.day));
  const top = Math.max(w.now, w.last, 1);
  const y = (n) => Math.round((47 - n / top * 39) * 10) / 10;
  // running total: starts at 0 on the left, one step a day
  const path = (a) => { let s = 0; return [0, ...a].map((n, k) => Math.round(8 + k * 80 / 7) + ',' + y(s += n)).join(' '); };
  const n = all[id] || 0, tier = M.tierOf(n), goal = tier === 0 ? M.MARKS[2] : M.MARKS[tier + 1];
  const days = w.week.filter((x) => x > 0).length;
  const mine = S.quests.filter((q) => q.type !== 'walk' && [...q.main, ...q.help].includes(id)).map((q) => ({ q, p: M.gains(S, q).mu[id] || 0 })).sort((a, b) => b.p - a.p).slice(0, 2);
  const walk = S.quests.find((q) => q.id === 'walk');
  const walks = !!walk && [...walk.main, ...walk.help].includes(id);
  if (walks) mine.length = Math.min(mine.length, 1);
  return {
    go: goTabs, figures: [figure(FRONT, true, 0.7345, look, pick), figure(BACK, false, 0.7345, look, pick)],
    modes: [['today', 'Today'], ['all', 'Total']].map(([m, label]) => ({ label, ...tab(U.mode === m), pick: go({ mode: m }) })),
    sel: {
      name: MUSCLES[id], no: i + 1, trend: w.word + (w.word === 'Rising' && w.last ? ' +' + Math.min(999, Math.round(w.diff * 100)) + '%' : ''), trendColor: w.word === 'Rising' ? '#14594F' : '#3F4E53',
      now: path(w.week), last: path(w.before), endY: y(w.now), sum: fmt(w.now), daysText: days + ' of 7 days', days: w.week.map((_, k) => ({ bg: k < days ? '#14594F' : 'transparent' })),
      chart: 'Points added up over 7 days: ' + fmt(w.now) + ', and ' + fmt(w.last) + ' in the 7 days before',
      reach: goal && tier ? fmt(n) + ' of ' + goal.toLocaleString('en-US') : fmt(n) + ' points', nextText: goal ? 'Next: ' + GREEN_NAMES[tier + 1] : 'Gold reached', nextColor: GREENS[goal ? tier + 1 : 4],
      bar: goal ? Math.round(n / goal * 100) + '%' : '100%', color: GREENS[Math.max(tier, 1)]
    },
    quests: mine.map(({ q, p }) => ({ name: q.name.replace(/ ×\d+$/, ''), pts: q.type === 'amount' ? 'Add' : q.type === 'once' && M.countToday(S, U.day, q.id) ? 'Done' : '+' + fmt(p), aria: 'Log ' + q.name + ', ' + MUSCLES[id] + ' gets ' + fmt(p) + ' points', tap: q.type === 'amount' ? openEntry(q) : act(() => { logQuest(q); U.toast = false; }) })),
    isCalf: walks, addSteps: walk ? openEntry(walk) : null, fewQuests: !walks && mine.length < 2,
    newQuest: go({ screen: 'quests', q: 'form', back: 'repeat', draft: blankQuest('rep', { area: 'body', axes: ['power'], main: [id] }) }),
    canUndo: !!U.last && U.last.kind === 'rep', undo: act(undo),
    prev: () => pick(MUSCLE_IDS[(i + 11) % 12]), next: () => pick(MUSCLE_IDS[(i + 1) % 12])
  };
}

// ---------- overview, history, backup ----------

function lifeView() {
  const total = cached('total', () => M.sumDays(S));
  const week = M.byArea(cached('week', () => M.sumDays(S, M.mondayOf(U.day))).ax);
  const lead = Math.max(week.body, week.mind, week.soul);
  const data = AXIS_IDS.map((a) => [AXES[a][0], total.ax[a] || 0, { body: '#17665A', mind: '#25608C', soul: '#7A4190' }[AXES[a][1]]]);
  const R = 80, max = M.ringSize(Math.max(...data.map((x) => x[1])));
  const at = (i, r) => { const a = (-90 + i * 60) * Math.PI / 180; return [Math.round((148 + r * Math.cos(a)) * 10) / 10, Math.round((122 + r * Math.sin(a)) * 10) / 10]; };
  const poly = (r) => data.map((_, i) => at(i, r).join(',')).join(' ');
  const label = [[148, 20, 'middle'], [225, 76, 'start'], [225, 164, 'start'], [148, 217, 'middle'], [71, 164, 'end'], [71, 76, 'end']];
  const v = {
    go: goTabs, isMain: U.l === 'main', isHistory: U.l === 'history', isBackup: U.l === 'backup', total: whole(total.pts), week: whole(week.body + week.mind + week.soul),
    openHistory: go({ l: 'history' }), closeHistory: go({ l: 'main', restore: null, restoreError: '' }), openBackup: go({ l: 'backup' }),
    backupText: saveFailed ? 'Not saved! Back up' : S.backupAt && now() - S.backupAt < 14 * 864e5 ? 'Back up to a file' : S.backupAt || total.pts ? 'Time to back up' : 'Back up to a file',
    rings: [[R, '#F4F7F2'], [R * 2 / 3, 'none'], [R / 3, 'none']].map(([r, fill]) => ({ pts: poly(r), fill })), spokes: data.map((_, i) => ({ x: at(i, R)[0], y: at(i, R)[1] })),
    shape: data.map((x, i) => at(i, R * x[1] / max).join(',')).join(' '), edge: 'Edge ' + max.toLocaleString('en-US'), chartText: 'Six-sided chart. ' + data.map((x) => x[0] + ' ' + whole(x[1])).join(', '),
    axes: data.map(([name, n, color], i) => ({ name, v: whole(n), color, px: at(i, R * n / max)[0], py: at(i, R * n / max)[1], lx: label[i][0], ly: label[i][1], ly2: label[i][1] + 16, anchor: label[i][2] })),
    areas: M.AREAS.map((a) => ({ name: NAME[a], pts: Math.round(week[a]), color: { body: '#45C2A9', mind: '#6DB3E8', soul: '#CC97DF' }[a], leads: lead > 0 && week[a] === lead }))
  };
  if (v.isHistory) {
    const names = { [U.day]: 'Today', [M.shiftDay(U.day, -1)]: 'Yesterday' };
    v.history = Object.keys(S.days).sort().reverse().map((k) => ({ k, pts: M.sumDay(S.days[k]).pts, notes: M.notesOf(S.days[k]) })).filter((x) => x.pts || x.notes.length).slice(0, 180)
      .map((x) => ({ day: names[x.k] || new Date(x.k + 'T12:00').toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'short' }), pts: whole(x.pts), notes: x.notes }));
    v.noHistory = !v.history.length;
  }
  if (v.isBackup) Object.assign(v, backupView());
  return v;
}
function backupView() {
  const r = U.restore, sw = 'serviceWorker' in navigator && navigator.serviceWorker.controller;
  return {
    lastBackup: (S.backupAt ? 'Last saved ' + shortDate(S.backupAt) + '. ' : 'No copy saved yet. ') + 'Deleting the app from the Home Screen deletes its data, so keep a copy in Files or iCloud Drive.',
    saveBackup, restorePick: !r, restoreAsk: !!r,
    restoreInfo: r ? 'This file has ' + r.pts + ' points over ' + r.days + (r.days === 1 ? ' day' : ' days') + '. It replaces everything in the app now.' : U.restoreError || 'Bring back everything from a backup file.',
    pickFile: async (e) => {
      const file = e.target.files[0];
      e.target.value = '';
      if (!file) return;
      try {
        if (file.size > 3e7) throw new Error('This file is too large to be a Quest Points backup.');
        let raw;
        try { raw = JSON.parse(await file.text()); } catch (x) { throw new Error('This file could not be read. Choose a Quest Points backup.'); }
        const data = M.clean(raw);
        U.restore = { data, pts: whole(M.sumDays(data).pts), days: Object.keys(data.days).length }; U.restoreError = '';
      } catch (x) { U.restore = null; U.restoreError = x.message; }
      paint();
    },
    cancelRestore: go({ restore: null }),
    doRestore: () => {
      try { localStorage.setItem(UNDO_RESTORE, JSON.stringify(S)); } catch (x) { /* no room for a second copy */ }
      S = r.data; U.restore = null; U.last = null; U.bookAt = 0; U.day = ''; U.l = 'main';
      newDay(); save(); paint();
    },
    appInfo: 'Version ' + VERSION + '. ' + (U.updateNote || (sw ? 'Ready to use without internet.' : 'Open it once more with internet to use it offline.')),
    updateText: U.update ? 'Install update' : 'Check for update', updateApp
  };
}
async function saveBackup() {
  S.backupAt = now();
  const text = JSON.stringify(S), name = 'quest-points-' + today();
  const phone = navigator.maxTouchPoints > 0;
  // phones: the share sheet has "Save to Files". Some versions only accept .txt, which restores the same way
  for (const [ext, type] of [['.json', 'application/json'], ['.txt', 'text/plain']]) {
    const file = new File([text], name + ext, { type });
    if (!phone || !navigator.canShare || !navigator.canShare({ files: [file] })) continue;
    try { await navigator.share({ files: [file] }); save(); } catch (e) { S.backupAt = saved().backupAt || null; }
    paint();
    return;
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
  a.download = name + '.json';
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 6e4);
  save(); paint();
}
const saved = () => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { return {}; } };

// ---------- updates ----------

let reg = null;
async function updateApp() {
  if (U.update) { U.update.postMessage('update'); return; }
  if (!reg) { U.updateNote = 'Updates are not available here.'; paint(); return; }
  U.updateNote = 'Checking...'; paint();
  try {
    await reg.update();
    if (!reg.installing && !reg.waiting) U.updateNote = 'You have the latest version.';
  } catch (e) { U.updateNote = 'No internet. Try again when you are online.'; }
  paint();
}
function watchUpdates() {
  if (!('serviceWorker' in navigator)) return;
  const had = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (had) location.reload(); else paint(); });
  navigator.serviceWorker.register('./sw.js').then((r) => {
    reg = r;
    const ready = (w) => { if (w && navigator.serviceWorker.controller) { U.update = w; U.updateNote = 'A new version is ready.'; paint(); } };
    ready(r.waiting);
    r.addEventListener('updatefound', () => { const w = r.installing; if (w) w.addEventListener('statechange', () => { if (w.state === 'installed') ready(w); }); });
  }).catch(() => { /* first visit without a secure address: the app still works online */ });
}

// ---------- drawing the screen ----------

const goTabs = {
  Main: go({ screen: 'quests', q: 'todo', toast: false, editing: false }), Skills: go({ screen: 'skills', s: 'slots' }),
  Body: go({ screen: 'body', last: null }), Life: go({ screen: 'life', l: 'main', restore: null, restoreError: '' })
};
const VIEWS = { quests: questsView, steps: stepsView, sleep: sleepView, skills: skillsView, body: bodyView, life: lifeView };
const TPL = {};
for (const k in VIEWS) TPL[k] = compile(T[k]);
const root = document.getElementById('app');
let shown = '';
function paint() {
  const v = VIEWS[U.screen]();
  const key = [U.screen, U.screen === 'quests' ? U.q : U.screen === 'skills' ? U.s + (U.s === 'all' ? U.realm : '') : U.screen === 'life' ? U.l : ''].join('/');
  // a different view starts fresh, so it opens at the top
  if (key !== shown) { root.textContent = ''; shown = key; }
  draw(root, TPL[U.screen], v);
}

S = load();
newDay();
paint();
watchUpdates();
document.addEventListener('touchstart', () => {}, { passive: true }); // lets iOS show the pressed look
const wake = () => { if (!document.hidden) { newDay(); paint(); } };
document.addEventListener('visibilitychange', wake);
window.addEventListener('pageshow', wake);
// iOS can leave the page pushed up after the keyboard closes
document.addEventListener('focusout', () => setTimeout(() => window.scrollTo(0, 0), 50));
let beat = 0;
setInterval(() => {
  if (document.hidden) return;
  beat += 1;
  // every second only while the clock is on screen, otherwise twice a minute
  const ticking = S.clock && S.clock.start && U.screen === 'quests' && ['todo', 'repeat', 'project', 'time'].includes(U.q);
  const typing = document.activeElement && /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement.tagName);
  if (ticking || (beat % 30 === 0 && !typing)) { newDay(); paint(); }
}, 1000);
