// A lesson: read it step by step, watch and read more, quiz, YAML puzzle, simulator, lab.
import { html, raw, actions } from './util.js';
import { icon } from './icons.js';
import { code } from './ui.js';
import { markdown } from './markdown.js';
import { st, save, gain } from './state.js';
import { labDone } from './plan.js';
import { options, quiz, tally } from './quiz.js';
import { watch } from './videos.js';
import { lab, command } from './lab.js';
import { simulator } from './sim.js';
import { askOnce } from './tutor.js';
import { LESSONS, lesson } from '../content/index.js';
import DIAGRAMS from '../content/diagrams.js';

const TABS = { learn: 'Learn', watch: 'Watch and read', quiz: 'Quiz', yaml: 'YAML puzzle', mission: 'Simulator', lab: 'Lab' };
const finished = {
  learn: l => st.read[l.id],
  quiz: l => st.done[l.id],
  yaml: l => st.yaml[l.id],
  mission: l => l.missions.every(m => st.missions[m]),
  lab: l => labDone(l) === l.lab.steps.length
};
const tabs = l => Object.keys(TABS).filter(t => (t === 'yaml' ? l.yaml : t === 'mission' ? l.missions : true));

// ---------- steps. Saved progress uses their position: 0 is the big picture, then l.steps, then these two.
const LABELS = {
  intro: 'Big picture',
  concept: 'Concept',
  example: 'Example',
  predict: 'Predict',
  check: 'Quick check',
  key: 'Key points',
  mistake: 'Common mistakes',
  explain: 'In your own words',
  done: 'Done'
};
const steps = l => [
  { t: 'intro', h: 'The big picture', d: l.diagram, html: l.body },
  ...l.steps,
  { t: 'explain', h: 'Explain it back' },
  { t: 'done', h: 'You went through every step' }
];
export const stepCount = l => l.steps.length + 3;
const at = l => {
  const p = st.step[l.id] || { i: 0, max: 0 };
  return { i: Math.min(p.i, stepCount(l) - 1), max: p.max };
};

// Quick checks and predictions want an answer before you go on.
const waiting = (l, s, i) =>
  (s.t === 'check' && st.picks[`${l.id}:${i}`] === undefined && st.checks[`${l.id}:${i}`] === undefined) ||
  (s.t === 'predict' && !st.pred[`${l.id}:${i}`]?.r);
const reach = l => {
  const last = stepCount(l) - 1,
    { max } = at(l);
  return st.read[l.id] ? last : waiting(l, steps(l)[max], max) ? max : Math.min(last, max + 1);
};

function goto(l, to) {
  if (to < 0 || to > reach(l)) return;
  st.step[l.id] = { i: to, max: Math.max(at(l).max, to) };
  if (to === stepCount(l) - 1) actions.finish(l.id);
  save();
  scrollTo(0, 0);
}
actions.step = (id, to) => goto(lesson(id), +to);
actions.finish = id => {
  if (!st.read[id]) {
    st.read[id] = Date.now();
    gain(15, 'Lesson read');
  }
};
actions.reveal = key => {
  st.pred[key] = { ...st.pred[key], r: 1 };
  save();
};
actions.guess = (key, el) => {
  st.pred[key] = { ...st.pred[key], g: el.value };
  save();
};
actions.check = (id, i, option) => {
  const key = `${id}:${i}`,
    right = +option === lesson(id).steps[i - 1].a;
  if (st.picks[key] !== undefined) return;
  st.picks[key] = +option;
  tally(`c_${key}`, right);
  if (st.checks[key] === undefined) {
    st.checks[key] = right ? 1 : 0;
    if (right) gain(5, 'Quick check');
  }
  save();
};

let grading = null; // { id, text } while Kube is answering
actions.note = (id, el) => {
  st.notes[id] = el.value.trim();
  save();
};
actions.grade = async id => {
  if (!st.notes[id]) throw new Error('Write your explanation first.');
  grading = { id, text: '' };
  try {
    st.grades[id] = await askOnce(
      `Grade my explanation of "${lesson(id).title}" out of 10. Start with "**Score: X/10**", then short sections "What's correct", "Missing or wrong" and "A better version" (simple words, keep mine recognisable). My explanation:\n${st.notes[id]}`,
      text => {
        grading.text = text;
      }
    );
    save();
  } finally {
    grading = null;
  }
};

const diagram = name => name && DIAGRAMS[name] && html`<figure class="diagram">${raw(DIAGRAMS[name])}</figure>`;
const text = (l, s) => html`${diagram(s.d)}${raw(s.html)}`;
const BODY = {
  intro: text,
  concept: text,
  example: (l, s, i) => html`${diagram(s.d)}${raw(s.html)}${s.run ? command(`${l.id}_ex${i}`, s.code, l, false) : code(s.code)}
    ${s.out && html`<p class="hint">Output</p><div class="code output"><pre>${s.out}</pre></div>`}${s.note && html`<p class="callout">${raw(s.note)}</p>`}`,
  predict(l, s, i) {
    const key = `${l.id}:${i}`,
      mine = st.pred[key] || {};
    return html`<p class="ask">${raw(s.q)}</p><textarea rows="2" data-input="guess ${key}" aria-label="My guess" placeholder="Your guess, before you look">${mine.g}</textarea>
      ${mine.r ? html`<div class="answer" role="status">${raw(s.a)}</div>` : html`<p><button class="primary" data-click="reveal ${key}">Show the answer</button></p>`}`;
  },
  check: (l, s, i) =>
    html`<p class="ask">${raw(s.q)}</p>${options(s, `c_${l.id}:${i}`, st.picks[`${l.id}:${i}`] ?? (st.checks[`${l.id}:${i}`] === undefined ? undefined : s.a), `check ${l.id} ${i}`)}`,
  key: (l, s) => html`<ul class="keys">${s.items.map(x => html`<li>${raw(x)}</li>`)}</ul>`,
  mistake: (l, s) =>
    html`<dl class="mistakes">${s.items.map(([wrong, right]) => html`<div><dt>${icon('x')}<span>${raw(wrong)}</span></dt><dd>${icon('check')}<span>${raw(right)}</span></dd></div>`)}</dl>`,
  explain(l) {
    const answer = grading?.id === l.id ? grading.text || 'Kube is reading your explanation…' : st.grades[l.id];
    return html`<p>Write 3 to 5 sentences about <b>${l.title}</b>, as if to a classmate. It is the fastest way to find gaps.</p>
      <textarea rows="6" data-input="note ${l.id}" aria-label="My explanation" placeholder="In my own words…">${st.notes[l.id]}</textarea>
      <p class="buttons"><button class="primary" data-click="grade ${l.id}" aria-disabled="${!!grading}">Ask Kube to grade it</button><span class="hint">Optional. Saved as you type, and kept in Progress.</span></p>
      ${answer && html`<div class="card md" role="status">${markdown(answer)}</div>`}`;
  },
  done(l) {
    const checks = l.steps.map((s, i) => s.t === 'check' && st.checks[`${l.id}:${i + 1}`]).filter(x => x === 0 || x === 1),
      right = checks.filter(Boolean).length;
    return html`<p>${checks.length > 0 && `Quick checks right the first time: ${right} of ${checks.length}. `}The quiz completes the lesson.</p>
      <p class="buttons"><a class="button primary" href="#lesson/${l.id}/quiz">Take the quiz</a>${tabs(l)
        .slice(3)
        .map(t => html`<a class="button" href="#lesson/${l.id}/${t}">${TABS[t]}</a>`)}</p>`;
  }
};
const article = (
  l,
  s,
  i
) => html`<article class="step" data-key="${l.id}:${i}">${i > 0 && html`<p class="kind">${LABELS[s.t]}</p>`}${s.h && html`<h2>${raw(s.h)}</h2>`}${BODY[s.t](l, s, i)}
  ${/^(intro|concept|example)$/.test(s.t) && html`<p><button class="quiet" data-click="ask About “${s.h}”: explain it again in a different way, with a new simple example.">${icon('message-circle')}Ask Kube to explain it differently</button></p>`}</article>`;

function learn(l) {
  const all = steps(l),
    { i } = at(l),
    far = reach(l);
  if (st.prefs.lessonMode === 'page')
    return html`${all.slice(0, -1).map((s, n) => article(l, s, n))}${st.read[l.id] ? article(l, all.at(-1), all.length - 1) : html`<p><button class="primary" data-click="finish ${l.id}">Mark as read</button></p>`}`;
  return html`<ol class="stepbar" aria-label="Steps">${all.map(
    (
      s,
      n
    ) => html`<li><button data-click="step ${l.id} ${n}" class="${n <= at(l).max && 'seen'}" aria-disabled="${n > far}" aria-current="${n === i && 'step'}"
      title="${LABELS[s.t]}${s.h && `: ${s.h.replace(/<[^>]+>/g, '')}`}"><span class="sr">Step ${n + 1}</span></button></li>`
  )}</ol>
    ${article(l, all[i], i)}
    <p class="stepnav"><button data-click="step ${l.id} ${i - 1}" aria-disabled="${i === 0}">${icon('arrow-left')}Back</button><span class="hint">${i + 1} of ${all.length}</span>
      ${i < all.length - 1 ? html`<button class="primary" data-click="step ${l.id} ${i + 1}" aria-disabled="${i >= far}">${i >= far ? 'Answer first' : 'Continue'}${icon('arrow-right')}</button>` : html`<span></span>`}</p>`;
}

// ---------- YAML puzzle: "[[answer]]" in the template becomes a field
const marks = {}; // lesson id → which fields were right at the last check
const parts = l => l.yaml.tpl.split(/\[\[(.+?)\]\]/);
actions.yamlType = (id, i, el) => {
  (st.yamlIn[id] ??= [])[i] = el.value;
  save();
};
actions.yamlCheck = id => {
  const answers = parts(lesson(id)).filter((_, i) => i % 2);
  marks[id] = answers.map((a, i) => (st.yamlIn[id]?.[i] || '').trim() === a);
  if (marks[id].every(Boolean) && !st.yaml[id]) {
    st.yaml[id] = 1;
    gain(25, 'YAML puzzle solved');
    save();
  }
};
function puzzle(l) {
  const mark = marks[l.id] || (st.yaml[l.id] && []),
    right = mark?.filter(Boolean).length;
  return html`<h2>${l.yaml.title}</h2><p class="hint">Fill in the missing words. Capital letters count, as in real YAML.</p>
    <div class="code"><pre class="puzzle">${parts(l).map((t, i) =>
      i % 2
        ? html`<input size="${Math.max(6, t.length + 1)}" data-input="yamlType ${l.id} ${(i - 1) / 2}" value="${st.yamlIn[l.id]?.[(i - 1) / 2]}" aria-label="Field ${(i + 1) / 2}"
      class="${mark && ((mark[(i - 1) / 2] ?? true) ? 'ok' : 'bad')}" autocomplete="off" autocapitalize="off" spellcheck="false">`
        : t
    )}</pre></div>
    <p class="buttons"><button class="primary" data-click="yamlCheck ${l.id}">Check</button><button class="quiet" data-click="ask Explain every line of the manifest in the YAML puzzle of this lesson.">${icon('message-circle')}Explain each line</button>
      <span role="status" class="${st.yaml[l.id] && 'ok'}">${st.yaml[l.id] ? 'Solved.' : mark && `${right} of ${mark.length} right.`}</span></p>`;
}

const VIEWS = {
  learn,
  watch: l => watch(l.id),
  quiz: l => quiz(`q_${l.id}`),
  yaml: puzzle,
  mission: l => simulator(l.missions),
  lab: l => lab(l.id)
};
const tabOf = (l, tab) => tabs(l).find(t => t === tab) || tabs(l).find(t => t === st.tab[l.id]) || 'learn';

export const lessonPage = {
  nav: 'path',
  title: id => lesson(id)?.title,
  enter(id, tab) {
    const l = lesson(id);
    st.cur = id;
    if (tab) st.tab[id] = tabOf(l, tab);
    save();
  },
  wide: (id, tab) => tabOf(lesson(id), tab) === 'mission',
  view(id, tab) {
    const l = lesson(id),
      now = tabOf(l, tab),
      i = LESSONS.indexOf(l),
      near = (o, label) => (o ? html`<a href="#lesson/${o.id}"><small>${label}</small>${o.title}</a>` : html`<span></span>`);
    return html`<a class="back" href="#path/${l.track.id}">${icon('arrow-left')}${l.track.title}</a><h1>${l.title}</h1>
      <p class="meta">${l.min} min<span>${l.xp} XP</span>${st.done[id] && html`<span class="ok">${icon('check')}Completed</span>`}</p>
      <nav class="tabs" aria-label="Parts of the lesson">${tabs(l).map(t => html`<a href="#lesson/${id}/${t}" aria-current="${t === now && 'page'}">${TABS[t]}${finished[t]?.(l) && icon('check')}</a>`)}</nav>
      <div data-key="${id}/${now}">${VIEWS[now](l)}</div>
      <nav class="near" aria-label="Other lessons">${near(LESSONS[i - 1], 'Previous')}${near(LESSONS[i + 1], 'Next')}</nav>`;
  },
  key(e, id, tab) {
    const l = lesson(id),
      dir = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
    if (!dir || tabOf(l, tab) !== 'learn' || st.prefs.lessonMode === 'page') return;
    goto(l, at(l).i + dir);
    return true;
  }
};
