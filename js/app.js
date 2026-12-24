// Starts the app: address bar to page, the frame around the pages (menu, top bar, search), and the look.
import { html, actions, fill, listen, render } from './util.js';
import { icon } from './icons.js';
import { openDialog, party, toast } from './ui.js';
import { st, on, load, save, set, sync, level, streak } from './state.js';
import { checkBadges, match } from './plan.js';
import { loadMachine } from './lab.js';
import { loadTutor, tutorPanel } from './tutor.js';
import { home } from './home.js';
import { path } from './path.js';
import { lessonPage } from './lesson.js';
import { boss } from './quiz.js';
import { review, due } from './review.js';
import { simPage } from './sim.js';
import { progress } from './progress.js';
import { settings } from './settings.js';
import { LESSONS, TRACKS, lesson, track } from '../content/index.js';
import { MISSIONS } from '../content/missions.js';

const PAGES = { home, path, lesson: lessonPage, boss, review, sim: simPage, progress, settings };
const OLD = { road: 'path', track: 'path', flash: 'review', match: 'progress', badges: 'progress', profile: 'progress' }; // addresses of the first version
const MENU = [
  ['home', 'house', 'Today'],
  ['path', 'route', 'Path'],
  ['review', 'layers', 'Review'],
  ['sim', 'square-terminal', 'Simulator'],
  ['progress', 'chart-no-axes-column', 'Progress'],
  ['settings', 'settings', 'Settings']
];

let page = home,
  args = [],
  fresh = true,
  menuOpen = false; // fresh: another page than the one on screen
const $ = id => document.getElementById(id);

function route() {
  let [name, ...rest] = decodeURIComponent(location.hash.slice(1)).split('/');
  name = OLD[name] || name;
  if (!Object.hasOwn(PAGES, name) || (name === 'lesson' && !lesson(rest[0])) || (name === 'boss' && !track(rest[0])))
    [name, rest] = ['home', []];
  const samePage = page === PAGES[name] && args[0] === rest[0];
  [page, args, fresh, menuOpen] = [PAGES[name], rest, true, false];
  page.enter?.(...args);
  draw();
  if (!samePage) scrollTo(0, 0);
}

function draw() {
  checkBadges();
  look();
  const main = $('main'),
    view = page.view(...args);
  if (fresh) main.innerHTML = view;
  else fill(main, view);
  main.classList.toggle('wide', !!page.wide?.(...args));
  document.title = `${page.title(...args)} · Canonical Academy`;
  if (fresh && document.activeElement === document.body) main.focus({ preventScroll: true });
  fresh = false;
  fill(
    $('side'),
    html`<a class="brand" href="#home">${icon('circle-dot')}Canonical Academy</a><nav aria-label="Pages">${MENU.map(([id, name, label]) => html`<a href="#${id}" aria-current="${page.nav === id && 'page'}">${icon(name)}${label}${id === 'review' && due().length > 0 && html`<small>${due().length}</small>`}</a>`)}</nav>`
  );
  fill(
    $('top'),
    html`<button class="quiet" data-click="menu" aria-label="Show or hide the menu" title="Menu">${icon('panel-left')}</button>${!sync.ok && html`<a class="bad" href="#settings/data">Not saved to disk</a>`}<span class="space"></span>
    <button class="quiet" data-click="search" aria-label="Search" title="Search (Ctrl+K)">${icon('search')}</button>
    <button class="quiet" data-click="showKube">${icon('message-circle')}Ask Kube</button>
    <button class="avatar" popovertarget="me" aria-label="Profile menu" title="${st.profile.name}">${st.profile.avatar}</button>`
  );
  fill(
    $('me'),
    html`<p><b>${st.profile.name}</b><br><span class="hint">Level ${level().n}: ${level().name}</span></p><p class="hint">${st.xp} XP · ${streak()} days in a row · ${match()}% match</p>
    <a href="#progress">${icon('chart-no-axes-column')}Progress</a><a href="#settings">${icon('settings')}Settings</a>
    <button data-click="theme ${dark() ? 'light' : 'dark'}">${icon(dark() ? 'sun' : 'moon')}${dark() ? 'Light' : 'Dark'} mode</button>`
  );
  fill($('kube'), tutorPanel());
}

// ---------- look
const system = matchMedia('(prefers-color-scheme: dark)');
const dark = () => st.theme === 'dark' || (st.theme === 'auto' && system.matches);
function look() {
  const root = document.documentElement;
  Object.assign(root.dataset, {
    theme: st.theme,
    accent: st.prefs.accent,
    size: st.prefs.size,
    menu: st.prefs.menu === 'closed' ? 'closed' : 'open'
  });
  document.body.classList.toggle('menu', menuOpen);
}
system.addEventListener('change', render);
actions.menu = () => {
  if (matchMedia('(max-width: 900px)').matches) menuOpen = !menuOpen;
  else set('prefs', { menu: st.prefs.menu === 'closed' ? 'open' : 'closed' });
};

// ---------- search
const INDEX = [
  ...MENU.map(([id, , label]) => ({ t: label, d: 'Page', href: `#${id}` })),
  ...LESSONS.map(l => ({ t: l.title, d: l.track.title, href: `#lesson/${l.id}`, more: l.steps.map(s => s.h).join(' ') })),
  ...LESSONS.map(l => ({ t: l.lab.title, d: `Lab · ${l.title}`, href: `#lesson/${l.id}/lab` })),
  ...TRACKS.map(t => ({ t: `Boss: ${t.title}`, d: 'Boss battle', href: `#boss/${t.id}` })),
  ...Object.entries(MISSIONS).map(([id, m]) => ({ t: m.t, d: 'Simulator mission', href: `#sim/${id}` }))
];
function results(text) {
  const words = text.toLowerCase().split(/\s+/).filter(Boolean),
    has = s => words.every(w => s.toLowerCase().includes(w));
  const hits = words.length
    ? [...INDEX.filter(x => has(x.t)), ...INDEX.filter(x => !has(x.t) && has(`${x.t} ${x.d} ${x.more || ''}`))]
    : INDEX.slice(0, 6);
  return hits.length
    ? hits.slice(0, 9).map(x => html`<li><a href="${x.href}"><b>${x.t}</b><small>${x.d}</small></a></li>`)
    : html`<li class="hint">Nothing found</li>`;
}
actions.search = () => {
  openDialog(
    html`<input type="search" data-input="find" data-keydown="findKey" placeholder="Search lessons, labs and missions" aria-label="Search" autofocus><ul class="results">${results('')}</ul>`,
    'search'
  );
};
actions.find = el => fill(el.nextElementSibling, html`${results(el.value)}`);
actions.findKey = (el, e) => {
  const links = [...el.nextElementSibling.querySelectorAll('a')];
  if (e.key === 'Enter') links[0]?.click();
  if (e.key === 'ArrowDown') {
    e.preventDefault();
    links[0]?.focus();
  }
};

// ---------- everything else that listens
addEventListener('hashchange', () => {
  document.querySelector('dialog')?.close();
  if ($('me').matches(':popover-open')) $('me').hidePopover();
  route();
});
addEventListener('focus', () => sync.ok || save()); // the server is probably back
addEventListener('click', e => {
  if (menuOpen && !e.target.closest('#side, #top')) {
    menuOpen = false;
    render();
  }
});
addEventListener('keydown', e => {
  if ((e.ctrlKey || e.metaKey) && e.key === 'k') {
    e.preventDefault();
    if (!document.querySelector('dialog')) actions.search();
    return;
  }
  const typing = /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName) || e.target.closest?.('dialog, [popover]'),
    onButton = /^(BUTTON|A|SUMMARY)$/.test(e.target.tagName) && /^( |Enter)$/.test(e.key);
  if (typing || onButton || e.ctrlKey || e.metaKey || e.altKey) return;
  if (page.key?.(e, ...args)) {
    e.preventDefault();
    render();
  }
});

Object.assign(on, { toast, party, sync: render });
listen(draw, toast);
await Promise.all([load(), loadMachine().catch(() => {}), loadTutor().catch(() => {})]);
route();
