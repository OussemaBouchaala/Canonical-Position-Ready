// Labs: where you work, how to do each step, and an opt-in Run button that runs a command on this computer (server.py, /api/run).
import { html, raw, actions, api, stream, render } from './util.js';
import { icon } from './icons.js';
import { code } from './ui.js';
import { inline } from './markdown.js';
import { askKube } from './tutor.js';
import { st, save, set, gain } from './state.js';
import { lesson } from '../content/index.js';

export let machine = { os: '', canRun: false, allowRun: false, labsDir: '~/canonical-labs', home: '~', user: 'you', github: '', token: '' };
export async function loadMachine() {
  machine = { ...machine, ...(await api('system')) };
}
export async function allowRun(allow) {
  Object.assign(machine, await api('run/settings', { allow }));
}

// ---------- where a lab happens. Your own projects are set once (Settings, Labs) and used by every lab that needs them.
const WHERE = {
  labs: { icon: 'folder', name: 'Lab folder', why: 'A fresh folder just for this lab, so nothing touches your real projects.' },
  cluster: {
    icon: 'ship-wheel',
    name: 'MicroK8s and the lab folder',
    why: 'Your YAML files live in the lab folder. The cluster is the MicroK8s on this computer: check it with `microk8s status --wait-ready`.'
  },
  reviews: {
    icon: 'code',
    name: 'Fake review classifier',
    path: '~/projects/Fake_Real_Reviews_Classifier',
    why: 'Your real inference API (/health, /ready, /predict). It is small and needs no GPU, so it is the service you containerise, deploy, scale, monitor and charm through the course.'
  },
  etl: {
    icon: 'workflow',
    name: 'Clinical-trial ETL',
    path: '~/projects/intern_assignment',
    why: 'Real data cleaning code, ideal for packaging, refactoring and profiling.'
  },
  github: {
    icon: 'git-pull-request',
    name: 'GitHub, in the browser',
    why: 'This lab happens on GitHub and in other people’s repositories.'
  }
};
export const PROJECTS = ['reviews', 'etl'].map(id => ({ id, ...WHERE[id] }));
export const projectPath = id => (st.prefs.projects?.[id] || WHERE[id].path).replace('{home}', '~');
export const githubName = () => st.prefs.projects?.gh || machine.github;

// Fills {dir}, {reviews}, {gh}… in lab texts. Files need absolute paths; commands read better with ~.
function fill(text, l, absolute) {
  const home = p => (absolute ? p.replace(/^~/, machine.home) : p.replace(machine.home, '~'));
  const values = {
    dir: home(`${machine.labsDir}/${l.id}`),
    labs: home(machine.labsDir),
    reviews: home(projectPath('reviews')),
    etl: home(projectPath('etl')),
    home: machine.home,
    user: machine.user,
    gh: githubName() || 'YOUR_GITHUB_NAME'
  };
  return text.replace(/\{(dir|labs|reviews|etl|home|user|gh)\}/g, (_, k) => values[k]);
}

const folders = {}; // project id → what the server found there: { path, branch, venv } or { missing, projects }
async function look(id) {
  folders[id] = {};
  folders[id] = await api('run/folder', { path: projectPath(id) }, { 'x-ca-token': machine.token }).catch(e => ({
    missing: e.message,
    projects: e.data?.projects || []
  }));
  render();
}
export const setProject = (id, path) => {
  set('prefs', { projects: { ...st.prefs.projects, [id]: path } });
  delete folders[id];
};
actions.useProject = (id, i) => setProject(id, folders[id].projects[i]);
actions.lookAgain = id => {
  delete folders[id];
};

function folderState(id) {
  if (!machine.allowRun) return;
  const f = folders[id];
  if (!f) look(id);
  if (!f?.path && !f?.missing) return html`<p class="hint">Checking the folder…</p>`;
  if (f.missing)
    return html`<p class="bad">${f.missing} Which folder is it?</p><p class="buttons">${f.projects.map((p, i) => html`<button data-click="useProject ${id} ${i}">${p}</button>`)}<a class="button" href="#settings/labs">Type the path</a></p>`;
  return html`<p class="hint">${icon('check')}Folder found. ${f.branch ? html`On branch <code>${f.branch}</code>.` : 'Not under git yet.'} ${f.venv ? 'Run uses its virtual environment.' : 'It has no virtual environment yet.'}
    <button class="link" data-click="lookAgain ${id}">Check again</button></p>`;
}

function where(l) {
  const w = WHERE[l.lab.where],
    own = !!w.path,
    setup = l.lab.setup || (l.lab.where === 'github' ? '' : 'mkdir -p {dir} && cd {dir}');
  return html`<section class="card where"><h3>${icon(w.icon)}${w.name}</h3>
    <p>${inline(w.why)} ${l.lab.note && inline(fill(l.lab.note, l))}</p>${own && folderState(l.lab.where)}
    ${/^windows/i.test(machine.os) && html`<p class="hint">On Windows, do the labs inside Ubuntu. Install it once with <code>wsl --install -d Ubuntu-24.04</code> in PowerShell, then open the Ubuntu app.</p>`}
    ${setup && html`<p class="hint">Open a terminal (Ctrl+Alt+T) and start with:</p>${command(`${l.id}_setup`, fill(setup, l), l)}`}
    ${own && html`<p class="hint">Another folder? <a href="#settings/labs">Change it in Settings</a>.</p>`}</section>`;
}

// ---------- running commands
const jobs = {}; // slot → { cmd, body, text, code, running, id }; survives page changes while the app is open
const NEEDS_TERMINAL =
  /(^|[\s;&|(])(sudo|su|newgrp|passwd|vim?|nano|less|more|top|htop|ssh|watch)(\s|$)|\s-(it|ti)\b|\bjournalctl\b.*\s-f\b|<[a-z][\w-]*>|YOUR_/;

export function command(slot, cmd, l, inProject = true) {
  const job = (jobs[slot] ??= {}),
    own = inProject && WHERE[l.lab.where].path;
  Object.assign(job, { cmd, body: { dir: l.id, cwd: own ? projectPath(l.lab.where) : '' } });
  const more =
    machine.allowRun &&
    (NEEDS_TERMINAL.test(cmd)
      ? html`<span class="hint" title="It asks for your password, a keyboard or a value">in your terminal</span>`
      : html`<button class="quiet" data-click="run ${slot}" aria-disabled="${!!job.running}">${icon('play')}Run</button>`);
  return html`${code(cmd, '', more)}${output(slot)}`;
}
function output(slot) {
  const job = jobs[slot];
  if (!job?.id) return;
  const ended =
    job.code === 0
      ? html`<span class="ok">Done</span>`
      : job.code < 0
        ? 'Stopped'
        : html`<span class="bad">Failed${job.code !== undefined && `, exit code ${job.code}`}</span>`;
  return html`<div class="code output"><pre>${job.text || 'No output yet'}</pre><div class="code-bar"><span role="status">${job.running ? 'Running…' : ended}</span>
    ${
      job.running
        ? html`<button class="quiet" data-click="stopRun ${slot}">${icon('square')}Stop</button>`
        : html`
      ${job.code !== 0 && html`<button class="quiet" data-click="askError ${slot}">${icon('message-circle')}Ask Kube</button>`}<button class="quiet" data-click="clearRun ${slot}">${icon('x')}Clear</button>`
    }</div></div>`;
}
actions.run = async slot => {
  const job = jobs[slot];
  Object.assign(job, { text: '', code: undefined, running: true, id: `${slot}-${Date.now().toString(36)}`.replace(/[^\w-]/g, '') });
  render();
  try {
    await stream(
      'run',
      { cmd: job.cmd, id: job.id, ...job.body },
      m => {
        if (m.t) job.text += m.t;
        if (m.done) job.code = m.code;
        render();
      },
      { 'x-ca-token': machine.token }
    );
  } catch (e) {
    job.text += `\n${e.message}`;
  }
  job.running = false;
  const id = slot.split('_')[0];
  if (folders[lesson(id)?.lab.where]) delete folders[lesson(id).lab.where]; // it may have changed the branch or made a virtual environment
};
actions.stopRun = slot => api('run/stop', { id: jobs[slot].id }, { 'x-ca-token': machine.token });
actions.clearRun = slot => {
  delete jobs[slot].id;
};
actions.askError = slot =>
  askKube(
    `I ran this command:\n\n\`\`\`bash\n${jobs[slot].cmd}\n\`\`\`\n\nand got:\n\n\`\`\`\n${jobs[slot].text.slice(-1500).trim()}\n\`\`\`\n\nWhat went wrong, and how do I fix it?`
  );
actions.shell = (id, form) => {
  const slot = `${id}_shell`,
    cmd = form.cmd.value.trim();
  if (!cmd) return;
  command(slot, cmd, lesson(id));
  return actions.run(slot);
};

// ---------- the page
actions.tick = (id, i, box) => {
  st.labs[id] = { ...st.labs[id], [i]: box.checked };
  if (box.checked && !st.labXp[`${id}:${i}`]) {
    st.labXp[`${id}:${i}`] = 1;
    gain(10, 'Lab step');
  }
  save();
};

const step = (l, s, i) => html`<li class="labstep ${st.labs[l.id]?.[i] && 'done'}">
  <label><input type="checkbox" data-change="tick ${l.id} ${i}" ${st.labs[l.id]?.[i] && 'checked'}><b>${raw(s.t)}</b><span class="hint">${s.min || 10} min</span></label>
  ${s.c && command(`${l.id}_${i}`, fill(s.c, l), l)}
  ${
    (s.how || s.see) &&
    html`<details><summary>How to do it</summary>
    ${s.how && html`<ol>${s.how.map(h => html`<li>${h.code ? code(fill(h.code, l, !!h.file), h.file && fill(h.file, l)) : inline(fill(h, l))}</li>`)}</ol>`}
    ${s.see && html`<p class="see"><b>You should see:</b> ${inline(fill(s.see, l))}</p>`}</details>`
  }</li>`;

export function lab(id) {
  const l = lesson(id);
  return html`<h2>${l.lab.title}</h2><p class="hint">Tick each step when it works (+10 XP each).
      ${machine.canRun && !machine.allowRun && html`You can also run the commands from here: <a href="#settings/labs">turn it on in Settings</a>.`}</p>
    ${l.lab.where && where(l)}<ol class="labsteps">${l.lab.steps.map((s, i) => step(l, s, i))}</ol>
    ${
      machine.allowRun &&
      html`<section class="card"><h3>${icon('terminal')}Terminal</h3><p class="hint">Runs in the folder of this lab. No password prompts.</p>
      <form class="line" data-submit="shell ${id}"><input name="cmd" aria-label="Command" placeholder="ls -la" autocomplete="off" spellcheck="false"><button>${icon('play')}Run</button></form>${output(`${id}_shell`)}</section>`
    }
    <p><button class="quiet" data-click="ask I'm stuck in the lab “${l.lab.title}”. I ran … and got: ">${icon('message-circle')}Stuck? Ask Kube</button></p>`;
}
