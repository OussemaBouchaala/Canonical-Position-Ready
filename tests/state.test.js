// Saved progress: old files keep working, two copies merge without losing anything, and the plan adds up.
import test from 'node:test';
import assert from 'node:assert/strict';

const disk = {},
  server = { rev: 3, state: {} };
globalThis.localStorage = {
  getItem: k => disk[k] ?? null,
  setItem: (k, v) => {
    disk[k] = v;
  }
};
globalThis.document = { addEventListener() {} };
globalThis.fetch = async (url, options) => {
  if (!options) return Response.json(structuredClone(server));
  const { state, baseRev } = JSON.parse(options.body);
  if (baseRev !== server.rev) return Response.json(structuredClone(server), { status: 409 });
  Object.assign(server, { state, rev: server.rev + 1 });
  return Response.json({ ok: true, rev: server.rev });
};
const S = await import('../js/state.js');
const { plan, match } = await import('../js/plan.js');
const { markdown } = await import('../js/markdown.js');
const { html, esc } = await import('../js/util.js');
const saved = () => new Promise(done => setTimeout(done, 500));

// What the first version of the app wrote
const OLD = {
  xp: 1130,
  done: { l1: 1, l2: 2 },
  labs: { l1: { 0: true, 1: false } },
  flash: { 3: { box: 2, t: 5, due: 9 } },
  checks: { 'l1:8': 1 },
  qans: { q_l1: { 0: 1 } },
  missions: { first: 1 },
  bosses: { linux: 1 },
  notes: { l1: 'A process.' },
  start: '2026-10-26',
  theme: 'dark',
  profile: { name: 'Ada' },
  prefs: { minutes: 90, projects: { gh: 'ada' } },
  days: ['2026-10-26'],
  somethingUnknown: { keep: 'me' }
};

test('an old progress file loads, keeps every value and is saved back with nothing lost', async () => {
  server.state = structuredClone(OLD);
  disk.ca_state_v1 = JSON.stringify({ xp: 0, theme: 'auto', prefs: { minutes: 60 } }); // a browser that was never used
  await S.load();
  S.gain(10, 'test');
  await saved();
  for (const k of ['done', 'labs', 'flash', 'checks', 'qans', 'missions', 'bosses', 'notes', 'start', 'theme', 'somethingUnknown'])
    assert.deepEqual(server.state[k], OLD[k], k);
  assert.equal(server.state.xp, 1140);
  assert.equal(server.state.profile.name, 'Ada');
  assert.deepEqual([server.state.prefs.minutes, server.state.prefs.projects.gh, server.state.prefs.goal], [90, 'ada', 60]);
  assert.equal(server.state.labXp['l1:0'], 1, 'a step ticked before cannot pay again');
});

test('when another tab saved first, both changes survive', async () => {
  server.rev++;
  server.state = { ...server.state, done: { ...server.state.done, k1: 7 } };
  S.st.done.p1 = 8;
  S.set('theme', 'light');
  await saved();
  assert.deepEqual(Object.keys(server.state.done).sort(), ['k1', 'l1', 'l2', 'p1']);
  assert.equal(server.state.theme, 'light');
});

test('merge keeps the most progress, the latest choice, and honours a reset', () => {
  const a = {
    xp: 5,
    done: { a: 1 },
    flash: { 1: { box: 3, t: 20 } },
    step: { l1: { i: 1, max: 4 } },
    labs: { l1: { 0: true } },
    days: ['2026-01-02'],
    theme: 'dark',
    at: { theme: 9 }
  };
  const b = {
    xp: 9,
    done: { b: 1 },
    flash: { 1: { box: 1, t: 10 } },
    step: { l1: { i: 3, max: 3 } },
    labs: { l1: { 0: false, 1: true } },
    days: ['2026-01-01'],
    theme: 'light',
    at: { theme: 4 }
  };
  const m = S.merge(a, b);
  assert.deepEqual(
    [m.xp, m.done, m.flash[1].box, m.step.l1, m.labs.l1, m.days, m.theme],
    [9, { a: 1, b: 1 }, 3, { i: 1, max: 4 }, { 0: true, 1: true }, ['2026-01-01', '2026-01-02'], 'dark']
  );
  assert.equal(S.merge(a, { xp: 0, epoch: 1 }).xp, 0, 'a reset is not undone by an older copy');
});

test('an import is checked before it replaces anything', () => {
  for (const bad of [null, 'text', { xp: 'many' }, { done: 3 }]) assert.throws(() => S.importState(bad), /not a progress file/);
});

test('rest days in the plan do not break a streak, more than that does', () => {
  const now = new Date('2026-03-10T09:00');
  assert.equal(S.streak(['2026-03-09', '2026-03-08'], 1, now), 2, 'today does not count against you yet');
  assert.equal(S.streak(['2026-03-10', '2026-03-08', '2026-03-07'], 1, now), 3);
  assert.equal(S.streak(['2026-03-10', '2026-03-07'], 1, now), 1);
});

test('the plan covers every lesson and boss, and an hour a day takes about half a year', () => {
  S.importState({ start: '2026-01-05', done: {} });
  const p = plan(new Date('2026-01-05T10:00'));
  assert.equal(p.items.length, 48);
  assert.ok(p.weeks >= 21 && p.weeks <= 25, `${p.weeks} weeks`);
  assert.equal(p.ahead, 0);
  S.set('prefs', { pyeng: false });
  assert.ok(plan().weeks < p.weeks);
  const before = match();
  S.st.done.k1 = S.st.done.k2 = 1;
  assert.ok(match() > before);
});

test('text from the tutor or the learner never becomes HTML', () => {
  assert.equal(`${html`<p>${'<img onerror=x>'}</p>`}`, `<p>${esc('<img onerror=x>')}</p>`);
  const out = `${markdown('# Hi\n\n- **a** <script>\n- `b<c`\n\n[x](javascript:alert(1)) [ok](https://a.b)\n\n```\n<b>\n```')}`;
  assert.doesNotMatch(out, /<script|<pre><b>|href="javascript/);
  assert.match(out, /<b>a<\/b> &lt;script&gt;/);
  assert.match(out, /href="https:\/\/a\.b"/);
});
