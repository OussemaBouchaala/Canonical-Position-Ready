// Review: flashcards of the lessons you started and the questions you missed, spaced further apart each time you know them.
import { html, raw, actions, plural } from './util.js';
import { icon } from './icons.js';
import { st, save, gain, studied } from './state.js';
import { lesson } from '../content/index.js';
import CARDS from '../content/cards.js';
import { questionAt, options, tally, reshuffle } from './quiz.js';

const DAY = 1440,
  LADDER = [1, 10, DAY, 3 * DAY, 7 * DAY, 16 * DAY, 35 * DAY, 90 * DAY]; // minutes until a card comes back, by box
const wait = m => (m < 60 ? `${m} min` : m < DAY ? `${Math.round(m / 60)} h` : plural(Math.round(m / DAY), 'day'));

function cards() {
  const flash = CARDS.map(([front, back, id], i) => ({
    ref: String(i),
    front,
    back,
    lesson: lesson(id),
    box: 0,
    due: 0,
    ...st.flash[i]
  })).filter(c => st.flash[c.ref] || st.step[c.lesson.id]?.max || st.done[c.lesson.id]);
  const missed = Object.keys(st.flash)
    .filter(ref => ref.includes(':') && !st.flash[ref].off)
    .map(ref => ({ ref, q: questionAt(ref), ...st.flash[ref] }))
    .filter(c => c.q?.o);
  return [...flash, ...missed];
}
export const due = () =>
  cards()
    .filter(c => c.due <= Date.now())
    .sort((a, b) => a.box - b.box);

let current,
  flipped = false,
  picked; // the card on screen

const boxAfter = (box, rating) => (rating === 0 ? 0 : rating === 1 ? Math.max(1, box) : Math.min(LADDER.length - 1, box + 1));
function move(ref, box, off) {
  st.flash[ref] = { box, t: Date.now(), due: Date.now() + LADDER[box] * 60000, ...(off && { off: 1 }) };
  if (++st.flashReviews % 10 === 0) gain(15, '10 cards reviewed');
  studied();
  save();
  current = null;
  flipped = false;
  picked = undefined;
}
actions.flip = () => {
  flipped = true;
};
actions.rate = rating => {
  if (current && flipped) move(current.ref, boxAfter(current.box, +rating));
};
actions.recall = option => {
  picked = +option;
};
actions.nextCard = () => {
  const right = picked === current.q.a,
    box = right ? current.box + 1 : 0;
  if (!right) tally(current.ref, false);
  reshuffle(current.ref);
  move(current.ref, box, box >= 2); // right twice in a row: done
};

function card(c) {
  if (c.q)
    return html`<p class="hint">You missed this one · ${c.q.from}</p><h2>${raw(c.q.q)}</h2>${options(c.q, c.ref, picked, 'recall')}
    ${picked !== undefined && html`<p class="buttons"><button class="primary" data-click="nextCard">Next${icon('arrow-right')}</button></p>`}`;
  return html`<p class="hint"><a href="#lesson/${c.lesson.id}">${c.lesson.title}</a></p><h2>${raw(c.front)}</h2>
    ${
      flipped
        ? html`<div class="answer" role="status">${raw(c.back)}</div>
      <div class="rate">${[
        ['Forgot', 0],
        ['Hard', 1],
        ['Knew it', 2]
      ].map(
        ([label, r]) =>
          html`<button class="${r === 2 && 'primary'}" data-click="rate ${r}">${label}<small>${wait(LADDER[boxAfter(c.box, r)])}</small></button>`
      )}</div>`
        : html`<p class="hint">Say the answer first, then check.</p><p class="buttons"><button class="primary" data-click="flip">Show the answer</button></p>`
    }`;
}

export const review = {
  nav: 'review',
  title: () => 'Review',
  view() {
    const all = cards(),
      list = due(),
      later = all.filter(c => c.due > Date.now()).sort((a, b) => a.due - b.due)[0];
    current = list.find(c => c.ref === current?.ref) || list[0];
    return html`<h1>Review</h1><p class="lead">${!all.length ? 'Cards appear here when you start a lesson.' : `${plural(list.length, 'card')} to review now, ${all.length} in total.`}</p>
      ${
        current
          ? html`<article class="card flashcard" data-key="${current.ref}">${card(current)}</article><p class="hint keys">Keys: Space shows the answer, 1 2 3 rate it.</p>`
          : later
            ? html`<div class="empty">${icon('check')}<p>Nothing to review now. The next card comes back in ${wait(Math.max(1, Math.ceil((later.due - Date.now()) / 60000)))}.</p></div>`
            : html`<p><a class="button primary" href="#path">Choose a lesson</a></p>`
      }`;
  },
  key(e) {
    if (!current) return;
    if (e.key === ' ' && !flipped && !current.q) actions.flip();
    else if (e.key === ' ' && picked !== undefined) actions.nextCard();
    else if (/^[123]$/.test(e.key) && flipped) actions.rate(e.key - 1);
    else return;
    return true;
  }
};
