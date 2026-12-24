// The study plan (every lesson and boss battle laid out on your study days), how far you are, and the job match.
import { TRACKS, LESSONS } from '../content/index.js';
import { BADGES, JOBS } from '../content/goals.js';
import { addDays, dayKey } from './util.js';
import { st, on, save, set, streak } from './state.js';

const BOSS_MIN = 20;
export const REVIEW_MIN = 10; // kept free every study day for the flashcards

// Reading the steps takes about twice the "min" figure, the quiz and a video 15 min, and a lab step 10 min unless it says otherwise.
export const labMins = l => l.lab.steps.reduce((sum, s) => sum + (s.min || 10), 0);
export const lessonMins = l => l.min * 2 + 15 + labMins(l);

export function plan(now = new Date()) {
  const { minutes, studyDays, pyeng } = st.prefs,
    perDay = Math.max(20, minutes - REVIEW_MIN);
  const today = new Date(now.toDateString()),
    first = new Date(st.start + 'T00:00');
  const studyDay = (n, from = first) => addDays(from, 7 * Math.floor(n / studyDays) + (n % studyDays));
  const items = TRACKS.filter(t => pyeng || t.id !== 'pyeng').flatMap(track => [
    ...track.lessons.map(lesson => ({ track, lesson, mins: lessonMins(lesson), done: !!st.done[lesson.id] })),
    { track, mins: BOSS_MIN, done: !!st.bosses[track.id] }
  ]);
  let used = 0,
    left = 0,
    finished = 0;
  for (const it of items) {
    it.from = studyDay(Math.floor(used / perDay));
    used += it.mins;
    it.to = studyDay(Math.ceil(used / perDay) - 1);
    if (it.done) finished += it.mins;
    else left += it.mins;
  }
  const days = Math.ceil(used / perDay),
    done = items.filter(i => i.done).length;
  return {
    items,
    done,
    minutes: used,
    left,
    days,
    weeks: Math.ceil(days / studyDays),
    end: studyDay(days - 1),
    ahead: done - items.filter(i => i.to < today).length, // finished items minus the ones the plan expected by now
    forecast: studyDay(Math.max(0, Math.ceil(left / perDay) - 1), today), // when you finish if you keep your daily time from today
    restart: () => {
      const n = Math.floor(finished / perDay);
      set('start', dayKey(addDays(today, -(7 * Math.floor(n / studyDays) + (n % studyDays)))));
    }
  };
}

export const trackPct = t =>
  Math.round((100 * (t.lessons.filter(l => st.done[l.id]).length + (st.bosses[t.id] ? 1 : 0))) / (t.lessons.length + 1));
const average = list => list.reduce((a, b) => a + b, 0) / list.length;

// Job match: each requirement starts from what your CV already shows and grows with the tracks that train it.
export const reqPct = r =>
  Math.round(r.base + ((100 - r.base) * average(r.tracks.map(id => trackPct(TRACKS.find(t => t.id === id))))) / 100);
export const match = (job = JOBS[0]) => Math.round(average(job.reqs.map(reqPct)));

export const labDone = l => l.lab.steps.filter((_, i) => st.labs[l.id]?.[i]).length;

export function checkBadges() {
  const count = k => Object.keys(st[k]).length;
  const s = {
    lessons: LESSONS.filter(l => st.done[l.id]).length,
    missions: count('missions'),
    bosses: count('bosses'),
    flashReviews: st.flashReviews,
    healed: st.flags.healed,
    streak: streak(),
    tutorQs: st.tutorQs,
    match: match(),
    track: id => trackPct(TRACKS.find(t => t.id === id)) === 100
  };
  const won = BADGES.filter(b => !st.badges[b.id] && b.test(s));
  for (const b of won) {
    st.badges[b.id] = Date.now();
    on.party(`Badge: ${b.t}`);
  }
  if (won.length) save();
}
