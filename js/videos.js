// "Watch and read": videos that play inside the lesson, and the official docs. The server searches YouTube and keeps only
// videos that allow embedding. Your choice is saved in st.vids["l1:0"].
import { html, actions, api, render } from './util.js';
import { icon } from './icons.js';
import { ask } from './ui.js';
import { st, save } from './state.js';
import { lesson } from '../content/index.js';

const found = {},
  playing = {}; // "l1:0" → { list } or { error }; "l1:0" → video id
const youtube = q => `https://www.youtube.com/results?search_query=${encodeURIComponent(q)}`;
const thumb = (id, size) => html`<img src="https://i.ytimg.com/vi/${id}/${size}.jpg" alt="" loading="lazy">`;

async function search(key, topic) {
  found[key] = {};
  try {
    found[key].list = (await api('videos?q=' + encodeURIComponent(topic.q))).videos;
  } catch (e) {
    found[key].error = e.message;
  }
  render();
}

actions.play = (key, id) => {
  playing[key] = id;
};
actions.pickVideo = (key, id) => {
  st.vids[key] = id;
  delete playing[key];
  save();
};
actions.ownVideo = async key => {
  const link = await ask('Paste a YouTube link for this topic', 'Use it', '');
  if (!link) return;
  const id = link.match(/(?:v=|youtu\.be\/|embed\/|shorts\/|live\/|^)([\w-]{11})(?![\w-])/)?.[1];
  if (!id) throw new Error('That is not a YouTube link.');
  actions.pickVideo(key, id);
};

function topicView(topic, key) {
  const f = found[key];
  if (!f) search(key, topic);
  const list = f?.list || [],
    mine = st.vids[key],
    now = list.find(v => v.id === mine) || (mine ? { id: mine, title: 'Your video' } : list[0]);
  return html`<section class="video"><h3>${topic.l}</h3>
    ${
      !now
        ? html`<p class="hint">${f?.error || (f?.list ? 'No video found that plays here.' : 'Looking for videos…')}</p>`
        : html`
      <div class="player" data-key="${now.id}:${playing[key] || ''}">${
        playing[key] === now.id
          ? html`<iframe src="https://www.youtube-nocookie.com/embed/${now.id}?autoplay=1&rel=0" title="${now.title}" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen referrerpolicy="strict-origin-when-cross-origin"></iframe>`
          : html`<button data-click="play ${key} ${now.id}" aria-label="Play ${now.title}">${thumb(now.id, 'hqdefault')}<span>${icon('play')}</span></button>`
      }</div>
      <p><b>${now.title}</b><br><span class="hint">${[now.channel, now.length, now.views, now.age].filter(Boolean).join(' · ')}</span></p>
      ${
        list.length > 1 &&
        html`<details><summary>Other videos on this topic</summary><div class="thumbs">${list
          .filter(v => v !== now)
          .map(
            v => html`
        <button data-click="pickVideo ${key} ${v.id}">${thumb(v.id, 'mqdefault')}<b>${v.title}</b><small>${[v.channel, v.length].filter(Boolean).join(' · ')}</small></button>`
          )}</div></details>`
      }`
    }
    <p class="links">${now && html`<a href="https://www.youtube.com/watch?v=${now.id}" target="_blank" rel="noopener">Open on YouTube</a>`}
      <a href="${youtube(topic.q)}" target="_blank" rel="noopener">Search YouTube</a><button class="link" data-click="ownVideo ${key}">Use my own link</button></p></section>`;
}

export const watch = id => {
  const l = lesson(id);
  return html`${l.videos.map((v, i) => topicView(v, `${id}:${i}`))}
    ${l.docs.length > 0 && html`<section><h3>Official docs</h3><ul class="docs">${l.docs.map(d => html`<li><a href="${d.u}" target="_blank" rel="noopener">${d.t}${icon('external-link')}</a><span class="hint">${new URL(d.u).host}</span></li>`)}</ul></section>`}`;
};
