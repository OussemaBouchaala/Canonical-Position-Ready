// Pieces of interface that several pages use: bars, code blocks, toasts, dialogs and confetti.
import { html, actions } from './util.js';
import { icon } from './icons.js';
import { st } from './state.js';

export const bar = (pct, label) =>
  html`<span class="bar" role="img" aria-label="${label || pct + '%'}"><i style="width:${pct}%"></i></span>`;

// A code block with a copy button. more = extra buttons, such as Run.
export const code = (
  text,
  title = '',
  more = ''
) => html`<div class="code ${!title && 'bare'}"><div class="code-bar"><span>${title}</span>${more}
  <button class="quiet" data-click="copy" aria-label="Copy" title="Copy">${icon('copy')}</button></div><pre>${text}</pre></div>`;
actions.copy = async el => {
  await navigator.clipboard.writeText(el.closest('.code').querySelector('pre').textContent);
  toast('Copied');
};

// A row of buttons where one is chosen. options = [[value, label], …]; choosing calls the action with the value.
export const choice = (action, options, current) =>
  html`<span class="choice">${options.map(
    ([value, label]) =>
      html`<button data-click="${action} ${value}" aria-pressed="${String(String(value) === String(current))}">${label}</button>`
  )}</span>`;

export function toast(text) {
  const el = document.createElement('div');
  el.textContent = text;
  document.getElementById('toasts').append(el);
  setTimeout(() => el.remove(), 3200);
}

// Native dialog: Escape, the buttons and a click outside close it.
export function openDialog(content, className = '') {
  const el = document.createElement('dialog');
  el.className = className;
  el.innerHTML = content;
  el.addEventListener('pointerdown', e => {
    if (e.target === el) el.close();
  });
  el.addEventListener('close', () => el.remove());
  document.body.append(el);
  el.showModal();
  return el;
}

actions.closeDialog = el => el.closest('dialog').close();

// Asks for a yes (resolves to true or null) or, with `value`, for one line of text.
export const ask = (question, ok = 'OK', value) =>
  new Promise(answer => {
    const input = value !== undefined;
    const el =
      openDialog(html`<form method="dialog"><p><label for="answer">${question}</label></p>${input && html`<input id="answer" value="${value}" autofocus>`}
    <p class="buttons end"><button type="button" data-click="closeDialog">Cancel</button><button class="primary" value="ok">${ok}</button></p></form>`);
    el.addEventListener('close', () => answer(el.returnValue !== 'ok' ? null : input ? el.querySelector('input').value.trim() : true));
  });

export function party(text) {
  toast(text);
  if (!st.prefs.motion || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const canvas = Object.assign(document.createElement('canvas'), { className: 'confetti', width: innerWidth, height: innerHeight }),
    g = canvas.getContext('2d');
  const bits = Array.from({ length: 120 }, () => ({
    x: innerWidth / 2,
    y: innerHeight / 3,
    vx: (Math.random() - 0.5) * 14,
    vy: -2 - Math.random() * 12,
    size: 4 + Math.random() * 5,
    hue: Math.random() * 360
  }));
  document.body.append(canvas);
  let frame = 0;
  requestAnimationFrame(function tick() {
    g.clearRect(0, 0, canvas.width, canvas.height);
    for (const b of bits) {
      b.x += b.vx;
      b.y += b.vy;
      b.vy += 0.35;
      g.fillStyle = `hsl(${b.hue} 85% 60%)`;
      g.fillRect(b.x, b.y, b.size, b.size);
    }
    if (++frame < 110) requestAnimationFrame(tick);
    else canvas.remove();
  });
}
