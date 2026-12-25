// Today: what to do next, what to review, and how the week and the plan are going.
import { html, addDays, dayKey, plural, fmtDate } from './util.js';
import { icon } from './icons.js';
import { bar } from './ui.js';
import { st, streak } from './state.js';
import { plan, match, labDone } from './plan.js';
import { due } from './review.js';
import { stepCount } from './lesson.js';
import { LESSONS, lesson } from '../content/index.js';
import { JOBS } from '../content/goals.js';

const row = (name, title, detail, href) =>
  html`<li><a href="${href}">${icon(name)}<span><b>${title}</b><small>${detail}</small></span>${icon('chevron-right')}</a></li>`;

function next(items) {
  const started = st.step[st.cur]?.max > 0 || st.read[st.cur],
    open = started && !st.done[st.cur] && lesson(st.cur),
    item = items.find(i => !i.done),
    l = open || item?.lesson;
  if (!l && !item)
    return html`<section class="card next"><h2>Everything is done</h2><p>Every lesson and every boss. Time to apply.</p><p><a class="button primary" href="${JOBS[0].url}" target="_blank" rel="noopener">Open the job post</a></p></section>`;
  if (!l)
    return html`<section class="card next"><p class="kind">${item.track.title}</p><h2>Boss battle</h2><p>${item.track.boss.length} questions on the whole track.</p><p><a class="button primary" href="#boss/${item.track.id}">Start</a></p></section>`;
  const p = st.step[l.id],
    pct = st.read[l.id] ? 100 : p ? Math.round((100 * (p.max + 1)) / stepCount(l)) : 0;
  return html`<section class="card next"><p class="kind">${l.track.title}</p><h2>${l.title}</h2><p class="meta">${l.min} min<span>${l.xp} XP</span></p>${pct > 0 && bar(pct, `${pct}% read`)}
    <p><a class="button primary" href="#lesson/${l.id}${st.read[l.id] ? '/quiz' : ''}">${st.read[l.id] ? 'Take the quiz' : pct ? 'Continue' : 'Start'}${icon('arrow-right')}</a></p></section>`;
}

function week() {
  const today = new Date(),
    monday = addDays(today, -((today.getDay() + 6) % 7)),
    xp = st.daily[dayKey()] || 0,
    days = streak();
  return html`<section><h2>This week</h2><ol class="week">${[...Array(7).keys()].map(i => {
    const d = addDays(monday, i),
      k = dayKey(d);
    return html`<li class="${st.days.includes(k) && 'done'} ${k === dayKey() && 'today'}"><span class="mark" aria-label="${fmtDate(d)}: ${st.daily[k] || 0} XP">${st.days.includes(k) && icon('check')}</span>${d.toLocaleDateString('en-GB', { weekday: 'short' })}</li>`;
  })}</ol><p class="hint">${days > 0 && `${plural(days, 'day')} in a row. `}${xp} of ${st.prefs.goal} XP today.</p></section>`;
}

export const home = {
  nav: 'home',
  title: () => 'Today',
  view() {
    const p = plan(),
      cards = due().length,
      unfinished = LESSONS.find(l => st.done[l.id] && labDone(l) < l.lab.steps.length),
      left = unfinished && unfinished.lab.steps.length - labDone(unfinished);
    return html`<h1>Hi ${st.profile.name}</h1>
      <p class="lead">${p.left ? html`${p.ahead < 0 ? `You are ${plural(-p.ahead, 'lesson')} behind your plan.` : p.ahead > 0 ? `You are ${plural(p.ahead, 'lesson')} ahead of your plan.` : 'You are on plan.'} At your pace you finish on ${fmtDate(p.forecast, true)}. <a href="#path">See the path</a>` : 'You finished your plan.'}</p>
      ${next(p.items)}
      <ul class="rows links">${cards > 0 && row('layers', `Review ${plural(cards, 'card')}`, `About ${plural(Math.max(1, Math.round(cards / 3)), 'minute')}`, '#review')}
        ${unfinished && row('terminal', `Lab: ${unfinished.lab.title}`, `${plural(left, 'step')} left`, `#lesson/${unfinished.id}/lab`)}</ul>
      ${week()}
      <section><h2>Job match</h2>${JOBS.map(j => html`<a class="matchrow" href="#progress"><span>${j.short}</span>${bar(match(j), `${match(j)}%`)}<b>${match(j)}%</b></a>`)}</section>`;
  }
};
