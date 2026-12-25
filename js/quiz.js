// Questions: quick checks in the steps, lesson quizzes and boss battles. The ones you miss come back in Review.
import { html, raw, actions, shuffle, plural } from './util.js';
import { icon } from './icons.js';
import { st, save, gain, on } from './state.js';
import { LESSONS, lesson, track } from '../content/index.js';

const LISTS = { q: id => lesson(id).quiz, boss: id => track(id).boss, c: id => [null, ...lesson(id).steps] }; // c: quick checks, numbered like the steps
const list = key => LISTS[key.split('_')[0]](key.slice(key.indexOf('_') + 1));

// "q_l1:0" → the question and where it comes from
export function questionAt(ref) {
  const [key, i] = ref.split(':');
  const [kind, id] = key.split('_');
  try {
    return { ...list(key)[i], from: kind === 'boss' ? `Boss: ${track(id).title}` : lesson(id).title };
  } catch {
    return null;
  }
}

// Options are shuffled once per visit, so the right answer is never in a place you can learn. Answers are saved by original position.
const orders = {};
export const orderOf = (ref, n) => (orders[ref] ??= shuffle([...Array(n).keys()]));
export const reshuffle = ref => {
  for (const k in orders) if (k.startsWith(ref)) delete orders[k];
};

// One question. picked = index of the chosen option, or undefined. A click calls `action` with the option's index.
export const options = (q, ref, picked, action, locked) => html`<div class="options" role="group" aria-label="Answers">${orderOf(
  ref,
  q.o.length
).map(
  i => html`
    <button class="option ${picked !== undefined && (i === q.a ? 'right' : i === picked ? 'wrong' : '')}" data-click="${action} ${i}"
      aria-disabled="${picked !== undefined || !!locked}">${raw(q.o[i])}${picked !== undefined && (i === q.a ? icon('check') : i === picked && icon('x'))}</button>`
)}</div>
  <div class="why" role="status">${picked !== undefined && html`<b class="${picked === q.a ? 'ok' : 'bad'}">${picked === q.a ? 'Right.' : 'Not quite.'}</b> ${raw(q.e)}`}</div>`;

// Counts an answer. A wrong one comes back in Review until you get it right twice.
export function tally(ref, right) {
  st.qstats.answered++;
  if (right) st.qstats.correct++;
  else st.flash[ref] = { box: 0, t: Date.now(), due: Date.now() + 10 * 60000 };
}

function score(key) {
  const qs = list(key),
    mine = st.qans[key] || {},
    boss = key[0] === 'b';
  const answered = qs.filter((_, i) => mine[i] !== undefined).length,
    right = qs.filter((q, i) => mine[i] === q.a).length;
  const spare = Math.floor(qs.length * (boss ? 0.2 : 0.3) + 1e-9) - (answered - right); // mistakes you can still make: 80% wins a boss, 70% a quiz
  return { qs, mine, boss, answered, right, spare, lost: boss && spare < 0, passed: answered === qs.length && spare >= 0 };
}

actions.answer = (key, i, option) => {
  const { qs, mine, lost } = score(key);
  if (lost || mine[i] !== undefined) return;
  st.qans[key] = { ...mine, [i]: +option };
  tally(`${key}:${i}`, +option === qs[i].a);
  const id = key.slice(key.indexOf('_') + 1),
    s = score(key);
  if (s.passed && s.boss && !st.bosses[id]) {
    st.bosses[id] = 1;
    gain(150, 'Boss defeated');
    on.party(`${track(id).title}: boss defeated`);
  }
  if (s.passed && !s.boss && !st.done[id]) {
    st.done[id] = Date.now();
    gain(lesson(id).xp, 'Lesson complete');
  }
  save();
};
actions.retry = key => {
  delete st.qans[key];
  reshuffle(key);
  save();
  scrollTo(0, 0);
};

export function quiz(key) {
  const s = score(key),
    retry = html`<button data-click="retry ${key}">${icon('rotate-ccw')}Start over</button>`;
  const order = s.boss ? orderOf(key, s.qs.length) : [...s.qs.keys()];
  return html`${s.boss && html`<p class="hint">${s.lost ? 'No mistakes left.' : `You need 80%: you can still miss ${s.spare}.`}</p>`}
    ${order.map((i, n) => html`<section class="question"><h3><span class="hint">${n + 1}.</span> ${raw(s.qs[i].q)}</h3>${options(s.qs[i], `${key}:${i}`, s.mine[i], `answer ${key} ${i}`, s.lost)}</section>`)}
    ${
      s.lost
        ? html`<div class="result bad"><h3>Out of lives</h3><p>${plural(s.answered - s.right, 'mistake')}. The questions you missed are now in Review. Read them again, then come back.</p>${retry}</div>`
        : s.answered < s.qs.length
          ? s.answered > 0 && html`<p class="hint">${s.answered} of ${s.qs.length} answered. Your answers are saved.</p>`
          : html`<div class="result ${s.passed ? 'ok' : 'warn'}"><h3>${s.right} of ${s.qs.length} right. ${s.passed ? 'Passed.' : 'You need 70%.'}</h3>
        <p>${s.passed ? 'XP counts once, but you can practise as often as you like.' : 'Read the explanations, then try again.'}</p>
        <p class="buttons">${s.passed && !s.boss && next(key.slice(2))}${retry}</p></div>`
    }`;
}
const next = id => {
  const l = lesson(id),
    following = LESSONS[LESSONS.indexOf(l) + 1];
  return html`<a class="button primary" href="#lesson/${id}/lab">Do the lab${icon('arrow-right')}</a>${following && html`<a class="button" href="#lesson/${following.id}">Next lesson</a>`}`;
};

export const boss = {
  nav: 'path',
  title: id => `Boss: ${track(id)?.title}`,
  view: id => html`<a class="back" href="#path/${id}">${icon('arrow-left')}${track(id).title}</a><h1>Boss battle</h1>
    <p class="lead">${st.bosses[id] ? 'You already won this one. Play it again for practice.' : `${track(id).boss.length} harder questions on the whole track. Win it to finish the track (+150 XP).`}</p>${quiz('boss_' + id)}`
};
