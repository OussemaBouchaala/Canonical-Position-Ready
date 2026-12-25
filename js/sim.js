// The simulator page: a mission, a terminal that speaks kubectl, and the cluster (js/cluster.js) changing next to it.
import { html, raw, actions, render } from './util.js';
import { icon } from './icons.js';
import { createCluster } from './cluster.js';
import { st, save, gain, on } from './state.js';
import { LESSONS } from '../content/index.js';
import { MISSIONS, EDITOR } from '../content/missions.js';

const WELCOME = html`<span class="dim">A pretend MicroK8s cluster with 3 nodes.\nType help to see the commands.</span>`;
let cluster,
  lines = [WELCOME],
  mission = null,
  reached = new Set(),
  hints = new Set(),
  drawing;
const history = [];
let back = 0; // how far ↑ went

function changed() {
  drawing ??= requestAnimationFrame(() => {
    drawing = null;
    progress();
    if (document.getElementById('screen')) render();
  });
}
function boot() {
  if (cluster) return;
  cluster = createCluster(changed);
  cluster.onEdit = yaml => {
    st.simYaml = yaml;
    save();
    document.getElementById('editor').open = true;
  };
}

// Ticks the goals that are reached. They stay ticked until the mission starts again.
function progress() {
  if (cluster.flags.healed) st.flags.healed = 1;
  if (!mission) return;
  const { t, goals } = MISSIONS[mission];
  goals.forEach((g, i) => {
    if (g.ok(cluster)) reached.add(i);
  });
  if (reached.size === goals.length && !st.missions[mission]) {
    st.missions[mission] = 1;
    gain(40, 'Mission complete');
    on.party(`Mission complete: ${t}`);
  }
}
function print(out) {
  lines = [...lines, out].slice(-200);
  setTimeout(() => {
    const s = document.getElementById('screen');
    if (s) s.scrollTop = s.scrollHeight;
  });
}
function restart(id) {
  mission = id;
  reached = new Set();
  hints = new Set();
  lines = [WELCOME];
  cluster.reset(id && MISSIONS[id].setup);
}
const focus = () => setTimeout(() => document.getElementById('command')?.focus());

actions.mission = id => {
  restart(MISSIONS[id] ? id : null);
  scrollTo(0, 0);
  focus();
};
actions.hint = i => {
  hints.add(+i);
};
actions.type = (...words) => {
  run(words.slice(0, -2).join(' '));
};
actions.enter = form => {
  run(form.command.value);
  form.command.value = '';
};
actions.yaml = el => {
  st.simYaml = el.value;
  save();
};
actions.example = () => {
  st.simYaml = '';
  save();
};

function run(line) {
  line = line.trim();
  if (!line) return;
  history.push(line);
  back = 0;
  if (line === 'clear') lines = [];
  else if (line === 'reset') restart(mission);
  else {
    cluster.editor = st.simYaml || EDITOR;
    print(html`<b class="prompt">$</b> ${line}`);
    print(cluster.run(line));
  }
  focus();
}
actions.terminalKey = (el, e) => {
  if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
    back = Math.max(0, Math.min(history.length, back + (e.key === 'ArrowUp' ? 1 : -1)));
    el.value = back ? history.at(-back) : '';
  } else if (e.key === 'Tab' && el.value && !e.shiftKey) {
    const { line, hits } = cluster.complete(el.value);
    if (line === el.value && hits.length > 1) {
      print(hits.join('  '));
      render();
    }
    el.value = line;
  } else return;
  e.preventDefault();
};

const TONE = { Running: 'ok', Terminating: 'gone', Pending: 'warn', ContainerCreating: 'warn' };
const pod =
  p => html`<li><button class="pod ${p._.ready ? 'ok' : TONE[p._.state] === 'ok' ? 'warn' : TONE[p._.state] || 'bad'}" data-key="${p.metadata.name}" data-click="type kubectl describe pod ${p.metadata.name} -n ${p.metadata.namespace}"
  title="${p.metadata.name} (${p.metadata.namespace}): ${p._.state}. Click to describe it">${p._.daemon ? p.metadata.name.replace(/-[^-]+$/, '') : p.metadata.name.replace(/-[^-]+-([^-]+)$/, '-…$1')}</button></li>`;
function clusterView() {
  const pods = cluster.list('Pod'),
    waiting = pods.filter(p => !p.spec.nodeName),
    services = cluster.list('Service').filter(s => s.metadata.name !== 'kubernetes');
  return html`<section class="cluster" aria-label="Cluster">${cluster.list('Node').map(
    n => html`<div class="node ${n.spec.unschedulable && 'off'}"><h3>${icon('server')}${n.metadata.name}${n.spec.unschedulable && html`<span class="hint">cordoned</span>`}</h3>
      <ul>${pods.filter(p => p.spec.nodeName === n.metadata.name).map(pod)}</ul></div>`
  )}
    ${waiting.length > 0 && html`<div class="node waiting"><h3>Waiting for a node</h3><ul>${waiting.map(pod)}</ul></div>`}
    ${
      services.length > 0 &&
      html`<div class="services"><h3>Services</h3>${services.map(s => {
        const n = cluster.endpoints(s).length;
        return html`<p><code>${s.metadata.name}:${s.spec.ports.map(p => p.port).join(',')}</code>${icon('arrow-right')}<span class="${n ? 'ok' : 'warn'}">${n} ready ${n === 1 ? 'pod' : 'pods'}</span></p>`;
      })}</div>`
    }
    <p class="hint">Namespaces: ${cluster
      .list('Namespace')
      .map(n => n.metadata.name)
      .join(', ')}</p></section>`;
}

function missionView(ids) {
  if (!mission)
    return html`<p>Free play: nothing to solve. ${ids && html`<button class="primary" data-click="mission ${ids[0]}">Start the mission</button>`}</p>`;
  const { t, story, goals } = MISSIONS[mission],
    done = reached.size === goals.length,
    next = ids?.[ids.indexOf(mission) + 1];
  return html`<section class="card mission"><h2>${t}${done && html`<span class="ok">${icon('check')}Solved</span>`}</h2><p>${story}</p>
    <ol>${goals.map(
      (
        g,
        i
      ) => html`<li class="${reached.has(i) && 'done'}"><span class="mark">${reached.has(i) ? icon('check') : i + 1}</span><span>${raw(g.d)}
      ${hints.has(i) ? html`<code class="hinted">${g.cmd}</code>` : !reached.has(i) && html`<button class="link" data-click="hint ${i}">Show the command</button>`}</span></li>`
    )}</ol>
    <p class="buttons">${done && next && html`<button class="primary" data-click="mission ${next}">Next mission</button>`}<button class="quiet" data-click="mission ${mission}">${icon('rotate-ccw')}Start over</button></p></section>`;
}

// ids: the missions of a lesson, or nothing on the Simulator page (all of them, and free play)
export function simulator(ids) {
  boot();
  if (ids && !ids.includes(mission)) restart(ids.find(m => !st.missions[m]) || ids[0]);
  return html`${missionView(ids)}<div class="sim">
    <section class="terminal"><pre id="screen" role="log" aria-label="Terminal output" tabindex="0">${raw(lines.map(l => html`${l}`).join('\n'))}</pre>
      <form data-submit="enter"><label for="command">$</label><input id="command" name="command" aria-label="Command" data-keydown="terminalKey" placeholder="kubectl get pods" autocomplete="off" autocapitalize="off" spellcheck="false"></form></section>
    ${clusterView()}</div>
    <p class="buttons">${['kubectl get all', 'kubectl get pods -o wide', 'kubectl get events', 'help'].map(c => html`<button class="quiet" data-click="type ${c}"><code>${c}</code></button>`)}</p>
    <details id="editor"><summary>YAML editor</summary><p class="hint">Send it to the cluster with <code>kubectl apply -f editor</code>. <button class="link" data-click="example">Bring back the example</button></p>
      <textarea class="mono" rows="18" data-input="yaml" aria-label="YAML" spellcheck="false">${st.simYaml || EDITOR}</textarea></details>`;
}

const lessonOf = id => LESSONS.find(l => l.missions?.includes(id));
export const simPage = {
  nav: 'sim',
  title: () => 'Simulator',
  wide: () => true,
  enter: id => {
    boot();
    if (MISSIONS[id]) restart(id);
    focus();
  },
  view: () => html`<h1>Simulator</h1><p class="lead">A safe Kubernetes cluster in this page. Break things on purpose, then do the same on real MicroK8s.</p>
    ${simulator()}<h2>Missions</h2><ul class="rows">${Object.entries(MISSIONS).map(
      ([id, m]) => html`<li><button data-click="mission ${id}" aria-current="${id === mission && 'true'}">
      <span class="mark ${st.missions[id] && 'done'}">${st.missions[id] && icon('check')}</span><span><b>${m.t}</b><small>${lessonOf(id)?.title}</small></span></button></li>`
    )}
      <li><button data-click="mission free" aria-current="${!mission && 'true'}"><span class="mark"></span><span><b>Free play</b><small>An empty cluster, nothing to solve</small></span></button></li></ul>`
};
