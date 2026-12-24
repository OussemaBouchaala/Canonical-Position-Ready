// Your progress. Loaded from this browser and progress.json, merged so nothing is lost, and saved after every change.
// The format is the one the first version used (new keys were only added), so old files and backups keep working.
import { api, addDays, dayKey } from './util.js';

const KEY = 'ca_state_v1';
export const LEVELS = [
  'Intern',
  'Apprentice',
  'Pod Wrangler',
  'Deployer',
  'Cluster Operator',
  'Charm Smith',
  'MLOps Engineer',
  'Kubeflow Hero',
  'Canonical-ready'
];

const COUNTERS = ['xp', 'flashReviews', 'tutorQs'];
const MAPS = [
  'done',
  'read',
  'quiz',
  'yaml',
  'missions',
  'bosses',
  'badges',
  'flags',
  'labXp',
  'vids',
  'checks',
  'picks',
  'pred',
  'notes',
  'grades',
  'qans',
  'yamlIn',
  'tab',
  'labDir',
  'portfolio'
];
const CHOICES = ['theme', 'profile', 'prefs', 'start', 'cur', 'simYaml']; // one value each: the latest change wins (st.at has the times)

const defaults = () => ({
  xp: 0,
  flashReviews: 0,
  tutorQs: 0,
  epoch: 0,
  theme: 'auto',
  cur: null,
  simYaml: '',
  days: [],
  daily: {},
  step: {},
  labs: {},
  flash: {},
  at: {},
  qstats: { answered: 0, correct: 0 },
  profile: { name: 'Oussema', role: 'Python & Kubernetes Software Engineer @ Canonical (target)', avatar: '🧑‍💻', about: '' },
  prefs: { goal: 60, accent: 'orange', size: 'm', motion: true, lessonMode: 'steps', minutes: 60, studyDays: 6, pyeng: true, menu: 'open' },
  ...Object.fromEntries(MAPS.map(k => [k, {}]))
});

// Adds whatever an older copy doesn't have yet.
export function complete(s) {
  const d = defaults(),
    out = { ...d, ...s };
  for (const k of ['profile', 'prefs', 'qstats']) out[k] = { ...d[k], ...s[k] };
  for (const k in d) out[k] ??= d[k];
  // Lab steps ticked before XP was tracked per step have been paid already: remember that, so ticking again can't pay twice.
  for (const id in out.labs) for (const i in out.labs[id]) if (out.labs[id][i]) out.labXp[`${id}:${i}`] = 1;
  return out;
}

const join = (a, b, pick = x => x) => {
  const m = { ...b };
  for (const k in a) m[k] = k in m ? pick(a[k], m[k]) : a[k];
  return m;
};
const seen = card => card.t || card.due || 0;

// Combines this browser's copy (a) with the saved one (b). Everything finished in either is kept; a reset or import (newer epoch) replaces both.
export function merge(a, b) {
  if ((a.epoch || 0) !== (b.epoch || 0)) return (a.epoch || 0) > (b.epoch || 0) ? a : b;
  const m = { ...b, ...a };
  for (const k of COUNTERS) m[k] = Math.max(a[k] || 0, b[k] || 0);
  for (const k of MAPS) m[k] = join(a[k], b[k]);
  for (const k of CHOICES) m[k] = (a.at?.[k] || 0) > (b.at?.[k] || 0) ? a[k] : (b[k] ?? a[k]);
  m.at = join(a.at, b.at, Math.max);
  m.days = [...new Set([...(b.days || []), ...(a.days || [])])].sort();
  m.daily = join(a.daily, b.daily, Math.max);
  m.labs = join(a.labs, b.labs, (x, y) => join(x, y, (p, q) => p || q));
  m.flash = join(a.flash, b.flash, (x, y) => (seen(x) >= seen(y) ? x : y));
  m.step = join(a.step, b.step, (x, y) => ({ i: x.i, max: Math.max(x.max, y.max) }));
  m.qstats = (a.qstats?.answered || 0) > (b.qstats?.answered || 0) ? a.qstats : (b.qstats ?? a.qstats);
  return m;
}

export const st = complete({});
export const on = { toast() {}, party() {}, sync() {} }; // the page's reactions, set in app.js
export const sync = { ok: true };
let rev = null,
  loaded = false,
  timer,
  queue = Promise.resolve();

const replace = next => {
  const full = complete(next);
  for (const k in st) delete st[k];
  Object.assign(st, full);
};
const keep = () => {
  try {
    localStorage.setItem(KEY, JSON.stringify(st));
  } catch {
    /* full or private window: progress.json still has it */
  }
};

export async function load() {
  let local = {};
  try {
    local = JSON.parse(localStorage.getItem(KEY)) || {};
  } catch {
    /* unreadable: use the saved copy */
  }
  const mine = loaded ? st : local;
  let saved;
  try {
    saved = await api('progress');
  } catch {
    /* server not reachable: keep working from this browser's copy */
  }
  replace(saved ? merge(mine, saved.state) : mine);
  loaded = true;
  sync.ok = !!saved;
  rev = saved ? saved.rev : null;
  if (!st.start) set('start', dayKey());
  else if (saved && JSON.stringify(st) !== JSON.stringify(saved.state)) save();
}

async function push() {
  const was = sync.ok;
  try {
    if (rev === null) await load();
    if (rev !== null) rev = (await api('progress', { state: st, baseRev: rev })).rev;
    sync.ok = rev !== null;
  } catch (e) {
    if (e.status === 409) {
      // another tab saved first: combine both and try again
      replace(merge(st, e.data.state));
      rev = e.data.rev;
      keep();
      return push();
    }
    sync.ok = false;
  }
  if (sync.ok !== was) on.sync();
}

export function save() {
  keep();
  clearTimeout(timer);
  timer = setTimeout(() => {
    queue = queue.then(push);
  }, 400);
}

// Changes a single-value setting and remembers when, so an older copy can't bring the previous value back.
export function set(key, value) {
  st[key] = value !== null && typeof value === 'object' ? { ...st[key], ...value } : value;
  st.at[key] = Date.now();
  save();
}

export function importState(data) {
  if (!data || typeof data !== 'object' || typeof (data.xp ?? 0) !== 'number' || typeof (data.done ?? {}) !== 'object')
    throw new Error('This is not a progress file.');
  const { _rev, ...state } = data;
  replace({ ...state, epoch: Date.now() });
  save();
}

// ---------- XP, levels, streak
export function level(xp = st.xp) {
  const i = Math.min(LEVELS.length - 1, Math.floor(Math.sqrt(xp / 120))),
    from = 120 * i * i,
    to = 120 * (i + 1) ** 2;
  return { n: i + 1, name: LEVELS[i], left: Math.max(0, to - xp), pct: Math.min(100, Math.round((100 * (xp - from)) / (to - from))) };
}

export function studied(day = dayKey()) {
  if (!st.days.includes(day)) st.days.push(day);
}

export function gain(xp, why) {
  const day = dayKey(),
    before = st.daily[day] || 0,
    was = level().n;
  st.xp += xp;
  st.daily[day] = before + xp;
  studied(day);
  on.toast(`+${xp} XP · ${why}`);
  if (before < st.prefs.goal && before + xp >= st.prefs.goal) on.toast(`Daily goal reached: ${st.prefs.goal} XP`);
  if (level().n > was) on.party(`Level ${level().n}: ${level().name}`);
  save();
}

// Days studied in a row. Today only counts once you've studied, and the rest days in your plan don't break the streak.
export function streak(days = st.days, rest = 7 - st.prefs.studyDays, today = new Date()) {
  const set = new Set(days),
    missed = [];
  for (let i = 0, n = 0; ; i++) {
    if (set.has(dayKey(addDays(today, -i)))) n++;
    else if (i && missed.push(i) && missed.filter(m => i - m < 7).length > rest) return n;
  }
}
export function bestStreak(days = st.days, rest) {
  return Math.max(0, ...days.map(d => streak(days, rest, new Date(d + 'T12:00'))));
}
