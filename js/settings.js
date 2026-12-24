// Settings: you, appearance, learning, labs, tutor, and your data.
import { html, actions, api, dayKey, plural, fmtDate } from './util.js';
import { icon } from './icons.js';
import { ask, choice, toast } from './ui.js';
import { st, set, save, sync, importState } from './state.js';
import { plan, REVIEW_MIN } from './plan.js';
import { machine, allowRun, PROJECTS, projectPath, setProject, githubName } from './lab.js';
import { tutorSummary } from './tutor.js';

const AVATARS = ['🧑‍💻', '👨‍🎓', '👩‍🎓', '🦊', '🐧', '🐍', '🚀', '🧠', '🦉', '🐼', '⚡', '🟠'];
const ACCENTS = ['orange', 'blue', 'green', 'purple', 'pink'];
const LISTS = {
  theme: [
    ['auto', 'System'],
    ['light', 'Light'],
    ['dark', 'Dark']
  ],
  size: [
    ['s', 'Small'],
    ['m', 'Medium'],
    ['l', 'Large']
  ],
  motion: [
    [1, 'On'],
    [0, 'Off']
  ],
  lessonMode: [
    ['steps', 'Step by step'],
    ['page', 'One page']
  ],
  minutes: [
    [30, '30 min'],
    [45, '45 min'],
    [60, '1 h'],
    [90, '1 h 30'],
    [120, '2 h']
  ],
  studyDays: [
    [5, '5'],
    [6, '6'],
    [7, '7']
  ],
  pyeng: [
    [1, 'In my plan'],
    [0, 'Skip it']
  ],
  goal: [
    [30, '30 XP'],
    [60, '60 XP'],
    [100, '100 XP'],
    [150, '150 XP']
  ]
};
const SWITCHES = ['motion', 'pyeng'];

actions.pref = (key, value) => set('prefs', { [key]: SWITCHES.includes(key) ? value === '1' : isNaN(value) ? value : +value });
actions.theme = value => set('theme', value);
actions.profile = (key, el) => set('profile', { [key]: el.value.trim() || (key === 'name' ? 'Learner' : '') });
actions.avatar = i => set('profile', { avatar: AVATARS[i] });
actions.start = el => {
  if (el.value) set('start', el.value);
};
actions.github = el => set('prefs', { projects: { ...st.prefs.projects, gh: el.value.trim() } });
actions.projectPath = (id, el) => setProject(id, el.value.trim());
actions.allowRun = async box => {
  await allowRun(box.checked);
  toast(machine.allowRun ? 'Labs now have a Run button' : 'Labs only show the commands');
};
actions.restartSteps = async () => {
  if (await ask('Start all lessons again from step 1? Your XP and completed lessons stay.', 'Start again')) {
    st.step = {};
    save();
    toast('Lessons start from step 1');
  }
};
actions.export = () => {
  const link = Object.assign(document.createElement('a'), {
    href: URL.createObjectURL(new Blob([JSON.stringify(st, null, 1)], { type: 'application/json' })),
    download: `canonical-academy-${dayKey()}.json`
  });
  link.click();
  URL.revokeObjectURL(link.href);
};
actions.import = async input => {
  const file = input.files[0];
  input.value = '';
  let data;
  try {
    data = JSON.parse(await file.text());
  } catch {
    throw new Error('This is not a progress file.');
  }
  if (await ask('Replace your current progress with this file?', 'Replace')) {
    importState(data);
    toast('Progress imported');
  }
};
actions.reset = async () => {
  if (!(await ask('Delete all your progress? A copy goes to the backups folder first.', 'Delete'))) return;
  await api('reset', {});
  localStorage.removeItem('ca_state_v1');
  location.reload();
};

const row = (label, control, hint) => html`<div class="setting"><div>${label}${hint && html`<small>${hint}</small>`}</div>${control}</div>`;
const pref = (key, label, hint) =>
  row(label, choice(`pref ${key}`, LISTS[key], SWITCHES.includes(key) ? +(st.prefs[key] !== false) : st.prefs[key]), hint);
const field = (action, value, label, more = '') => html`<input data-change="${action}" value="${value}" aria-label="${label}" ${more}>`;

export const settings = {
  nav: 'settings',
  title: () => 'Settings',
  enter: id => {
    if (id) setTimeout(() => document.getElementById(id)?.scrollIntoView());
  },
  view() {
    const p = plan();
    return html`<h1>Settings</h1>
      <section id="you"><h2>You</h2>${row('Name', field('profile name', st.profile.name, 'Name'))}${row('Goal', field('profile role', st.profile.role, 'Goal'))}
        ${row('Avatar', html`<span class="avatars">${AVATARS.map((a, i) => html`<button data-click="avatar ${i}" aria-pressed="${String(a === st.profile.avatar)}" aria-label="Avatar ${i + 1}">${a}</button>`)}</span>`)}
        <label class="setting tall"><span>About you<small>Kube reads this to connect lessons to what you know: studies, jobs, projects.</small></span><textarea rows="4" data-change="profile about">${st.profile.about}</textarea></label></section>
      <section id="appearance"><h2>Appearance</h2>${row('Theme', choice('theme', LISTS.theme, st.theme))}
        ${row('Colour', html`<span class="swatches">${ACCENTS.map(a => html`<button class="swatch" data-accent="${a}" data-click="pref accent ${a}" aria-pressed="${String(a === st.prefs.accent)}" aria-label="${a}" title="${a}"></button>`)}</span>`)}
        ${pref('size', 'Text size')}${pref('motion', 'Confetti')}</section>
      <section id="learning"><h2>Learning</h2>${pref('minutes', 'Time per day', `${REVIEW_MIN} minutes of it are for review`)}${pref('studyDays', 'Days per week')}${pref('pyeng', 'Python Engineer track')}
        ${row('Plan starts', html`<input type="date" data-change="start" value="${st.start}" aria-label="Plan starts">`)}<p class="hint">${plural(p.weeks, 'week')}, until ${fmtDate(p.end, true)}. About ${Math.round(p.minutes / 60)} hours of lessons and labs.</p>
        ${pref('goal', 'Daily goal')}${pref('lessonMode', 'Lessons')}${row('Start lessons again', html`<button data-click="restartSteps">${icon('rotate-ccw')}From step 1</button>`)}</section>
      <section id="labs"><h2>Labs</h2>${
        machine.canRun
          ? html`<label class="setting"><span>Run lab commands from the app<small>Commands run as you, in ${machine.labsDir} or in your project folder, and stop after 30 minutes. Steps with sudo stay in your own terminal.</small></span>
          <input type="checkbox" class="switch" data-change="allowRun" ${machine.allowRun && 'checked'}></label>`
          : html`<p class="hint">Running commands from the app needs Linux. On Windows, do the labs inside Ubuntu (WSL).</p>`
      }
        ${PROJECTS.map(x => row(x.name, field(`projectPath ${x.id}`, projectPath(x.id), x.name, 'spellcheck=false'), 'The folder of this project'))}
        ${row('GitHub user name', field('github', githubName(), 'GitHub user name', 'spellcheck=false'))}</section>
      <section id="tutor"><h2>AI tutor</h2>${row(tutorSummary(), html`<button data-click="aiSettings">${icon('settings')}AI settings</button>`, 'Free options: Gemini, Groq, OpenRouter, Ollama')}</section>
      <section id="data"><h2>Your data</h2><p class="${sync.ok ? 'hint' : 'bad'}">${sync.ok ? 'Saved in progress.json, with a backup per day in the backups folder.' : 'Not saved to progress.json: is ./start.sh running? Your progress is safe in this browser for now.'}</p>
        <p class="buttons"><button data-click="export">${icon('download')}Export</button><label class="button">${icon('upload')}Import<input type="file" accept=".json" class="sr" data-change="import"></label>
        <button class="danger" data-click="reset">${icon('trash-2')}Reset progress</button></p></section>`;
  }
};
