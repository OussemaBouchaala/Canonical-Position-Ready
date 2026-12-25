// Kube, the AI tutor: a panel on the right. Questions go through the local server (/api/chat) to the provider chosen in the
// AI settings; the API key stays in config.json and never reaches this page.
import { html, actions, api, stream, render, fill, plural } from './util.js';
import { icon } from './icons.js';
import { ask, openDialog, toast } from './ui.js';
import { markdown } from './markdown.js';
import { st, save, level } from './state.js';
import { match } from './plan.js';
import { lesson } from '../content/index.js';

const KEY = 'ca_chat_v1'; // the chat stays in this browser
let chat = [],
  settings = null,
  thinking = false,
  failed = '';
try {
  chat = JSON.parse(localStorage.getItem(KEY)) || [];
} catch {
  /* start a new chat */
}
const keep = () => {
  chat = chat.slice(-40);
  try {
    localStorage.setItem(KEY, JSON.stringify(chat));
  } catch {
    /* storage is full or off */
  }
};

export async function loadTutor() {
  settings = await api('llm/settings');
}
const provider = () => settings?.providers[settings.provider];
const ready = () => {
  const p = provider();
  return !!p && (p.hasKey || p.no_key);
};
export const tutorSummary = () =>
  provider() ? `${provider().label}, ${provider().model}${ready() ? '' : ' (no key yet)'}` : 'not available';

const PROMPTS = {
  'Explain simply': 'Explain the concept of the lesson I’m on like I’m new to it, with an analogy, then the precise version.',
  'Quiz me': 'Quiz me with 5 questions on the lesson I’m on, one at a time. Wait for my answer each time.',
  Exercise: 'Give me a hands-on exercise for this lesson that I can do on MicroK8s in 15 minutes, with the expected output.',
  'Mock interview': 'Run a realistic technical interview with me for the role I’m aiming at. One question at a time, and grade my answers.'
};

function context() {
  const [page, id] = location.hash.slice(1).split('/'),
    l = page === 'lesson' && lesson(id);
  return `${
    l
      ? `The learner is on the lesson "${l.title}" (${l.track.title}): ${l.body
          .replace(/<[^>]+>/g, ' ')
          .replace(/\s+/g, ' ')
          .slice(0, 1500)}`
      : `The learner is on the page "${page || 'home'}".`
  }
Progress: ${plural(Object.keys(st.done).length, 'lesson')} done, level ${level().name}, job match ${match()}%.`;
}
const system =
  () => `You are Kube, a friendly and rigorous tutor in Canonical Academy, an app that prepares ${st.profile.name} for two roles at Canonical: "Python and Kubernetes Software Engineer – Data, Workflows, AI/ML & Analytics" (Charmed Kubeflow, MLflow, Juju charms, MicroK8s) and "Python Engineer" (maintainable and fast Python, gRPC, Ubuntu packaging, Go or Rust).
About the learner: ${st.profile.about || 'a software engineering student who knows Python, FastAPI, Docker and machine learning basics, and is new to Kubernetes and to open source.'} They study about ${st.prefs.minutes} minutes a day on Ubuntu (24.04 or newer), so give plain Ubuntu commands.
How you teach:
- Intuition and an analogy first, then the precise detail, then a command or snippet they can run.
- Connect ideas to their own projects and to Canonical's products.
- Short answers (under 200 words) unless they ask for depth. Use Markdown.
- In a quiz or an interview, ask ONE question at a time, wait for the answer, grade it honestly, give a model answer, then go on.
- Correct mistakes directly and kindly.
Hard rule: Canonical's application forbids AI-generated content. NEVER write their cover letter, CV text or answers to application questions. If asked, refuse in one sentence, then offer to quiz them, check facts, or explain a concept so they can write it themselves.
${context()}`;

const NO_KEY = 'Kube needs an AI provider first. Open the AI settings and add a key: several are free.';
async function answer(messages, onText) {
  if (!ready()) throw new Error(NO_KEY);
  let text = '';
  await stream('chat', { system: system(), messages }, m => {
    if (m.error) throw new Error(m.error);
    if (m.t) {
      text += m.t;
      onText(text);
      render();
    }
  });
  if (!text) throw new Error('The model sent an empty answer. Try again, or pick another model in the AI settings.');
  return text;
}
// One question outside the chat, for example to grade an explanation inside a lesson.
export const askOnce = (question, onText) => answer([{ role: 'user', content: question }], onText);

const panel = () => document.getElementById('kube');
const field = () => document.getElementById('question');
export const showKube = () => {
  if (!panel().matches(':popover-open')) panel().showPopover();
  field()?.focus();
  down();
};
const down = () =>
  setTimeout(() => {
    const m = document.getElementById('messages');
    if (m) m.scrollTop = m.scrollHeight;
  });

// Opens Kube with a question ready to edit or send.
export function askKube(text) {
  render();
  showKube();
  field().value = text;
  field().focus();
}
actions.ask = (...words) => askKube(words.slice(0, -2).join(' '));

async function send(text) {
  if (thinking || !text.trim()) return;
  field().value = '';
  chat.push({ role: 'user', content: text.trim() });
  st.tutorQs++;
  save();
  thinking = true;
  failed = '';
  render();
  down();
  const reply = { role: 'assistant', content: '' },
    from = Math.max(0, chat.length - 21);
  try {
    const recent = chat.slice(from); // the last turns, starting with a question: providers refuse a chat that opens with an answer
    while (recent[0].role !== 'user') recent.shift();
    chat.push(reply);
    await answer(recent, t => {
      reply.content = t;
      down();
    });
  } catch (e) {
    failed = e.message;
  }
  if (!reply.content) chat = chat.filter(m => m !== reply);
  thinking = false;
  keep();
}
actions.send = form => send(form.question.value);
actions.prompt = name => send(PROMPTS[name.replace('_', ' ')]);
actions.chatKey = (el, e) => {
  if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
    e.preventDefault();
    el.form.requestSubmit();
  }
};
actions.newChat = () => {
  chat = [];
  failed = '';
  keep();
};
actions.showKube = showKube;
actions.closeKube = () => panel().hidePopover();

export const tutorPanel = () => html`<header><b>Kube</b><span class="hint">${ready() ? provider().model : 'AI tutor'}</span>
    <button class="quiet" data-click="aiSettings" aria-label="AI settings" title="AI settings">${icon('settings')}</button>
    <button class="quiet" data-click="newChat" aria-label="New chat" title="New chat">${icon('trash-2')}</button>
    <button class="quiet" data-click="closeKube" aria-label="Close" title="Close">${icon('x')}</button></header>
  <div id="messages" tabindex="0" role="log" aria-label="Chat">
    ${!chat.length && html`<p>Ask anything about Kubernetes, MLOps, Python or charms. I know which lesson you are on.</p>`}
    ${!ready() && html`<p>${settings ? NO_KEY : 'The tutor needs the local server. Start the app with ./start.sh.'}</p>${settings && html`<p><button class="primary" data-click="aiSettings">AI settings</button></p>`}`}
    ${chat.map(m => (m.role === 'user' ? html`<div class="mine">${m.content}</div>` : html`<div class="md">${m.content ? markdown(m.content) : html`<span class="hint">Thinking…</span>`}</div>`))}
    ${failed && html`<p class="bad">${failed}</p>`}</div>
  ${ready() && !chat.length && html`<p class="buttons prompts">${Object.keys(PROMPTS).map(name => html`<button data-click="prompt ${name.replace(' ', '_')}">${name}</button>`)}</p>`}
  <form data-submit="send"><textarea id="question" name="question" rows="2" data-keydown="chatKey" aria-label="Your question" placeholder="Ask Kube…"></textarea>
    <button class="primary" aria-label="Send" aria-disabled="${thinking}">${icon('send')}</button></form>`;

// ---------- AI settings: provider, key and model
let dialog,
  form = {}; // what is typed in the dialog but not saved yet
const say = (text, tone = 'hint') => {
  form.status = html`<span class="${tone}">${text}</span>`;
  drawSettings();
};
const typed = () => ({ provider: form.name, api_key: form.key, model: form.model, base_url: form.url });

function choose(name) {
  const p = settings.providers[name];
  form = { name, key: '', model: p.model, url: p.base_url, models: [p.model] };
  if (p.hasKey || p.no_key) loadModels();
  else drawSettings();
}
async function loadModels() {
  const { name } = form;
  say('Loading the models…');
  try {
    const { models } = await api('llm/models', typed());
    if (form.name !== name) return;
    form.models = models;
    say(
      models.includes(form.model) || !models.length
        ? `${plural(models.length, 'model')} available.`
        : `The provider no longer lists ${form.model}. Choose another model.`,
      models.includes(form.model) ? 'hint' : 'warn'
    );
  } catch (e) {
    if (form.name === name) say(`Could not load the models: ${e.message}`, 'bad');
  }
}
function drawSettings() {
  const p = settings.providers[form.name],
    list = [...new Set([form.model, ...form.models])].filter(Boolean);
  fill(
    dialog,
    html`<form data-submit="aiSave"><h2>AI settings</h2>
    <label>Provider<select data-change="aiProvider">${Object.entries(settings.providers).map(([k, v]) => html`<option value="${k}" ${k === form.name && 'selected'}>${v.label}${v.hasKey && ' (key saved)'}</option>`)}</select></label>
    ${
      p.no_key
        ? html`<p class="hint">Runs models on your own computer. Install it from <a href="${p.key_url}" target="_blank" rel="noopener">ollama.com</a>, then run <code>ollama pull ${p.default_model}</code>.</p>
        <label>Server address<input data-change="aiField url" value="${form.url}" spellcheck="false"></label>`
        : html`<label>API key<input type="password" data-change="aiField key" value="${form.key}" placeholder="${p.hasKey ? `Saved (${p.keyHint || 'hidden'}). Leave empty to keep it` : 'Paste your key'}" autocomplete="off" spellcheck="false"></label>
        <p class="hint">Get one at <a href="${p.key_url}" target="_blank" rel="noopener">${new URL(p.key_url).host}</a>. It is saved in config.json on this computer only.${p.hasKey && html` <button type="button" class="link" data-click="aiForget">Remove the saved key</button>`}</p>`
    }
    <label>Model<select data-change="aiModel">${list.map(m => html`<option ${m === form.model && 'selected'}>${m}</option>`)}<option value="">Type another model id…</option></select></label>
    ${form.custom && html`<label>Model id<input data-change="aiField model" value="${form.model}" spellcheck="false" autofocus></label>`}
    <p role="status">${form.status}</p>
    <p class="buttons end"><button type="button" data-click="aiTest">Test</button><button type="button" data-click="closeDialog">Cancel</button><button class="primary">Save</button></p></form>`
  );
}
actions.aiSettings = () => {
  if (!settings) throw new Error('The tutor needs the local server. Start the app with ./start.sh.');
  dialog = openDialog('', 'settings');
  choose(settings.provider);
};
actions.aiProvider = el => choose(el.value);
actions.aiField = (name, el) => {
  form[name] = el.value.trim();
  if (name === 'key' && form.key) return loadModels();
};
actions.aiModel = el => {
  form.custom = !el.value;
  if (el.value) form.model = el.value;
  drawSettings();
};
actions.aiTest = async () => {
  say('Asking the model to answer…');
  try {
    const r = await api('llm/test', typed());
    say(`It works: ${r.model} answered in ${(r.ms / 1000).toFixed(1)} s.`, 'ok');
  } catch (e) {
    say(e.message, 'bad');
  }
};
actions.aiForget = async () => {
  if (!(await ask('Remove the saved key of this provider?', 'Remove'))) return;
  settings = await api('llm/settings', { provider: form.name, clear_key: true });
  choose(form.name);
};
actions.aiSave = async () => {
  try {
    settings = await api('llm/settings', typed());
  } catch (e) {
    return say(e.message, 'bad');
  }
  dialog.close();
  failed = '';
  toast(ready() ? `Kube now uses ${provider().model}` : 'Saved. Add a key to start chatting');
};
