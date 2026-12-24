// Path: every track with its lessons, when the plan expects them, and what is done.
import { html, actions, fmtDate, plural } from './util.js';
import { icon } from './icons.js';
import { bar } from './ui.js';
import { st } from './state.js';
import { plan, trackPct } from './plan.js';
import { TRACKS } from '../content/index.js';

actions.replan = () => plan().restart();

export const path = {
  nav: 'path',
  title: () => 'Path',
  enter: id => setTimeout(() => document.getElementById(`track-${id}`)?.scrollIntoView()),
  view(id) {
    const p = plan(),
      today = new Date(new Date().toDateString()),
      now = p.items.find(i => !i.done)?.track,
      { minutes, studyDays } = st.prefs;
    const row = i => {
      const title = i.lesson?.title || 'Boss battle',
        late = !i.done && i.to < today;
      return html`<li><a href="${i.lesson ? `#lesson/${i.lesson.id}` : `#boss/${i.track.id}`}"><span class="mark ${i.done && 'done'}">${i.done && icon('check')}</span>
        <span><b>${title}</b><small>${plural(i.mins, 'minute')} with the lab</small></span><small class="${late && 'warn'}">${i.done ? '' : fmtDate(i.to)}</small></a></li>`;
    };
    return html`<h1>Path</h1><p class="lead">${plural(p.weeks, 'week')} at ${minutes} minutes a day, ${studyDays} days a week. <a href="#settings/learning">Change it</a></p>
      <section class="card plan"><p><b class="${p.ahead < 0 ? 'warn' : 'ok'}">${!p.left ? 'Finished' : p.ahead < 0 ? `${p.ahead * -1} behind` : p.ahead ? `${p.ahead} ahead` : 'On plan'}</b> ${p.done} of ${p.items.length} done.
        ${p.left > 0 && html`The plan ends on ${fmtDate(p.end, true)}; from today you finish on ${fmtDate(p.forecast, true)}.`}</p>${bar(Math.round((100 * p.done) / p.items.length))}
        ${p.ahead < 0 && html`<p><button data-click="replan">Move the plan to today</button></p>`}</section>
      ${TRACKS.map(t => {
        const items = p.items.filter(i => i.track === t),
          pct = trackPct(t);
        return html`<details class="track" id="track-${t.id}" ${(id ? id === t.id : t === now) && 'open'}><summary><span><b>${t.title}</b><small>${items.length ? `${items.filter(i => i.done).length} of ${items.length} done` : 'Not in your plan'}</small></span>${bar(pct)}</summary>
          <p>${t.intro}</p><ul class="rows links">${(items.length ? items : [...t.lessons.map(lesson => ({ track: t, lesson, mins: lesson.min, to: today, done: st.done[lesson.id] })), { track: t, mins: 20, to: today, done: st.bosses[t.id] }]).map(row)}</ul></details>`;
      })}`;
  }
};
