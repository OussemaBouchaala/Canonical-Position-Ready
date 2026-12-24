// Helpers every page uses: safe HTML templates, events, DOM updates, dates and server calls.

const ENTITIES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ENTITIES[c]);

// html`<b>${name}</b>` escapes every value. Nested html`` results pass through, and so does raw(): text written in content/.
class Html extends String {}
export const raw = s => new Html(s ?? '');
const show = v => (v instanceof Html ? v : Array.isArray(v) ? v.map(show).join('') : v == null || v === false ? '' : esc(v));
export const html = (text, ...values) => raw(text.reduce((out, t, i) => out + show(values[i - 1]) + t));

// <button data-click="go l1 3"> calls actions.go('l1', '3', button, event). data-input, -change, -submit and -keydown work the same way.
// After an action the page is drawn again (not after typing), and once more when an async action is done.
// An action can throw an Error with a message for the user.
export const actions = {};
let draw = () => {};
export const render = () => draw();
export function listen(drawPage, showError) {
  draw = drawPage;
  for (const type of ['click', 'input', 'change', 'submit', 'keydown']) {
    document.addEventListener(type, async e => {
      const el = e.target.closest?.(`[data-${type}]`);
      if (!el || el.getAttribute('aria-disabled') === 'true') return;
      if (type === 'click' || type === 'submit') e.preventDefault();
      const [name, ...args] = el.dataset[type].split(' ');
      try {
        const result = actions[name](...args, el, e);
        if (type !== 'input' && type !== 'keydown') draw();
        if (result instanceof Promise) {
          await result;
          draw();
        }
      } catch (err) {
        showError(err.message);
        draw();
      }
    });
  }
}

// Makes `old` look like `next` by touching only what changed, so focus, typed text, scroll and a playing video survive.
// data-key: a different key means different content, so the element is replaced (and its entry animation runs).
export function morph(old, next) {
  if (old.nodeName !== next.nodeName || old.dataset?.key !== next.dataset?.key) return old.replaceWith(next);
  if (old.nodeType !== 1) {
    if (old.data !== next.data) old.data = next.data;
    return;
  }
  for (const { name, value } of next.attributes) if (old.getAttribute(name) !== value) old.setAttribute(name, value);
  for (const { name } of [...old.attributes])
    if (!next.hasAttribute(name) && !(name === 'open' && old.nodeName === 'DETAILS')) old.removeAttribute(name);
  const { value, checked } = next,
    before = [...old.childNodes],
    after = [...next.childNodes]; // read first: children move from next to old
  after.forEach((n, i) => (before[i] ? morph(before[i], n) : old.append(n)));
  before.slice(after.length).forEach(n => n.remove());
  if (/^(INPUT|TEXTAREA|SELECT)$/.test(old.nodeName) && old !== document.activeElement) {
    if (old.type !== 'file' && old.value !== value) old.value = value;
    old.checked = checked;
  }
}
export function fill(el, content) {
  const next = el.cloneNode(false);
  next.innerHTML = content;
  morph(el, next);
}

export function shuffle(list) {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// Dates are kept as local days ("2026-12-24"), so studying after midnight counts for the right day.
const two = n => String(n).padStart(2, '0');
export const dayKey = (d = new Date()) => `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;
export const addDays = (d, n) => {
  const x = new Date(d);
  x.setDate(x.getDate() + n);
  return x;
};
export const fmtDate = (d, year) =>
  new Date(d).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', ...(year && { year: 'numeric' }) });
export const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

async function send(path, body, headers) {
  const res = await fetch(
    '/api/' + path,
    body && { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify(body) }
  );
  if (res.ok) return res;
  const data = await res.json().catch(() => ({}));
  throw Object.assign(new Error(data.error || `HTTP ${res.status}`), { status: res.status, data });
}
export const api = async (path, body, headers) => (await send(path, body, headers)).json();

// Calls onEvent for every JSON message of a text/event-stream answer (the tutor's replies and lab output).
export async function stream(path, body, onEvent, headers) {
  const reader = (await send(path, body, headers)).body.pipeThrough(new TextDecoderStream()).getReader();
  for (let buf = ''; ;) {
    const { value, done } = await reader.read();
    if (done) return;
    const lines = (buf + value).split('\n');
    buf = lines.pop();
    for (const line of lines) if (line.startsWith('data:')) onEvent(JSON.parse(line.slice(5)));
  }
}
