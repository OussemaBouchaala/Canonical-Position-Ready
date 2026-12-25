// Progress: level and numbers, activity, job match, portfolio, badges and your notes.
import { html, actions, addDays, dayKey, fmtDate } from './util.js';
import { icon } from './icons.js';
import { bar } from './ui.js';
import { st, save, level, streak, bestStreak } from './state.js';
import { match, reqPct } from './plan.js';
import { LESSONS, TRACKS, lesson, track } from '../content/index.js';
import { JOBS, PORTFOLIO, BADGES } from '../content/goals.js';
import { MISSIONS } from '../content/missions.js';

const WEEKS = 16;
function activity() {
  const today = new Date(),
    start = addDays(today, -7 * (WEEKS - 1) - ((today.getDay() + 6) % 7)),
    top = Math.max(st.prefs.goal, ...Object.values(st.daily));
  const days = Array.from({ length: 7 * WEEKS }, (_, i) => addDays(start, i)).filter(d => d <= today);
  return html`<div class="heat" role="img" aria-label="${days.filter(d => st.days.includes(dayKey(d))).length} study days in the last ${WEEKS} weeks">${days.map(
    d => {
      const xp = st.daily[dayKey(d)] || 0;
      return html`<i class="h${xp ? Math.ceil((4 * xp) / top) : st.days.includes(dayKey(d)) ? 1 : 0}" title="${fmtDate(d)}: ${xp} XP"></i>`;
    }
  )}</div>`;
}

const job = (
  j,
  open
) => html`<details class="track" ${open && 'open'}><summary><span><b>${j.short}</b><small><a href="${j.url}" target="_blank" rel="noopener">${j.title}</a></small></span>${bar(match(j))}<b>${match(j)}%</b></summary>
  <ul class="reqs">${j.reqs.map(r => html`<li><span>${r.label}<small>${r.tracks.map((id, i) => html`${i > 0 && ', '}<a href="#path/${id}">${track(id).title.split(':')[0].split(' (')[0]}</a>`)}</small></span>${bar(reqPct(r))}<b>${reqPct(r)}%</b></li>`)}</ul></details>`;

actions.portfolio = (id, box) => {
  st.portfolio[id] = box.checked ? 1 : 0;
  save();
};

export const progress = {
  nav: 'progress',
  title: () => 'Progress',
  view() {
    const L = level(),
      { answered, correct } = st.qstats,
      count = k => Object.keys(st[k]).length,
      notes = Object.entries(st.notes).filter(([id, t]) => t && lesson(id));
    const stats = [
      [LESSONS.filter(l => st.done[l.id]).length, `of ${LESSONS.length} lessons`],
      [streak(), `days in a row, best ${bestStreak()}`],
      [answered ? `${Math.round((100 * correct) / answered)}%` : '–', 'answers right'],
      [count('missions'), `of ${Object.keys(MISSIONS).length} missions`],
      [count('bosses'), `of ${TRACKS.length} bosses`],
      [st.flashReviews, 'cards reviewed']
    ];
    return html`<header class="who"><span class="avatar">${st.profile.avatar}</span><div><h1>${st.profile.name}</h1><p class="hint">${st.profile.role}</p></div></header>
      <p><b>Level ${L.n}: ${L.name}</b> <span class="hint">${st.xp} XP, ${L.left} to the next level</span></p>${bar(L.pct)}
      <dl class="stats">${stats.map(([n, label]) => html`<div><dd>${n}</dd><dt>${label}</dt></div>`)}</dl>
      <section><h2>Activity</h2>${activity()}<p class="hint">Last ${WEEKS} weeks. A stronger colour means more XP.</p></section>
      <section><h2>Job match</h2><p class="hint">An estimate: it starts from your CV and grows with every lesson and boss you finish.</p>${JOBS.map((j, i) => job(j, !i))}</section>
      <section><h2>Portfolio</h2><p class="hint">What a recruiter can open and check.</p><ul class="checks">${PORTFOLIO.map(p => html`<li><label><input type="checkbox" data-change="portfolio ${p.id}" ${st.portfolio[p.id] && 'checked'}>${p.t}</label></li>`)}</ul></section>
      <section><h2>Badges</h2><ul class="badges">${BADGES.map(b => html`<li class="${st.badges[b.id] && 'done'}">${icon(b.icon)}<b>${b.t}</b><small>${b.d}</small></li>`)}</ul></section>
      <section><h2>My notes</h2>${notes.length ? notes.map(([id, text]) => html`<details class="track"><summary><b>${lesson(id).title}</b></summary><p class="pre">${text}</p><p><a href="#lesson/${id}">Open the lesson</a></p></details>`) : html`<p class="hint">What you write in the “In your own words” step of a lesson is kept here.</p>`}</section>`;
  }
};
