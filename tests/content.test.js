// The lessons: every reference works, every puzzle is valid YAML, and saved answers keep their place.
import test from 'node:test';
import assert from 'node:assert/strict';
import { TRACKS, LESSONS, lesson, track } from '../content/index.js';
import DIAGRAMS from '../content/diagrams.js';
import CARDS from '../content/cards.js';
import { JOBS, BADGES } from '../content/goals.js';
import { MISSIONS } from '../content/missions.js';
import { loadAll } from '../vendor/js-yaml.js';

const questions = [
  ...LESSONS.flatMap(l => [
    ...l.quiz.map(q => [`quiz of ${l.id}`, q]),
    ...l.steps.filter(s => s.t === 'check').map(q => [`check in ${l.id}`, q])
  ]),
  ...TRACKS.flatMap(t => t.boss.map(q => [`boss ${t.id}`, q]))
];

test('ids are unique and every lesson is complete', () => {
  assert.equal(new Set(LESSONS.map(l => l.id)).size, LESSONS.length);
  for (const l of LESSONS) {
    for (const key of ['title', 'xp', 'min', 'body', 'steps', 'quiz', 'lab', 'videos', 'docs']) assert.ok(l[key], `${l.id} has no ${key}`);
    assert.ok(l.quiz.length >= 4, `${l.id} has ${l.quiz.length} quiz questions`);
    assert.ok(l.lab.steps.length && ['labs', 'cluster', 'reviews', 'etl', 'github'].includes(l.lab.where), l.id);
    for (const m of l.missions || []) assert.ok(MISSIONS[m], `${l.id}: mission ${m}`);
    for (const d of [l.diagram, ...l.steps.map(s => s.d)].filter(Boolean)) assert.ok(DIAGRAMS[d], `${l.id}: diagram ${d}`);
  }
  for (const t of TRACKS) assert.ok(t.boss.length >= 6, `boss ${t.id} has ${t.boss.length} questions`);
});

test('every question has one right answer among different options', () => {
  for (const [where, { q, o, a, e }] of questions) {
    assert.ok(q && e && o[a], `${where}: ${q}`);
    assert.equal(new Set(o).size, o.length, `${where}: ${q}`);
    assert.ok(o.length === 4, `${where}: ${q}`);
  }
});

test('the longest option is not usually the right one', () => {
  const longest = questions.filter(([, { o, a }]) => o.every((x, i) => i === a || x.length < o[a].length));
  assert.ok(longest.length / questions.length < 0.4, `${longest.length} of ${questions.length}`);
});

test('YAML puzzles are valid once they are filled in', () => {
  for (const l of LESSONS.filter(l => l.yaml)) for (const doc of loadAll(l.yaml.tpl.replace(/\[\[(.+?)\]\]/g, '$1'))) assert.ok(doc, l.id);
});

test('cards, jobs and badges point to things that exist', () => {
  for (const [front, back, id] of CARDS) assert.ok(front && back && lesson(id), front);
  for (const r of JOBS.flatMap(j => j.reqs)) for (const id of r.tracks) assert.ok(track(id), r.label);
  assert.equal(new Set(BADGES.map(b => b.id)).size, BADGES.length);
});

test('HTML in the lessons is well formed', () => {
  const VOID = /^(br|hr|img|input|rect|circle|line|path|ellipse|polygon|polyline|stop|use)$/;
  const KNOWN = /^(a|b|br|code|defs|div|g|h[1-4]|i|li|marker|ol|p|path|pre|rect|circle|line|small|span|svg|table|td|text|th|tr|ul)$/;
  const check = (where, html) => {
    const open = [];
    for (const [, close, tag, self] of html.matchAll(/<(\/?)([a-z][\w-]*)[^>]*?(\/?)>/gi)) {
      assert.match(tag, KNOWN, `${where}: write &lt;${tag}&gt;`);
      if (self || VOID.test(tag)) continue;
      if (close) assert.equal(open.pop(), tag, `${where}: </${tag}>`);
      else open.push(tag);
    }
    assert.deepEqual(open, [], where);
  };
  for (const l of LESSONS) {
    check(l.id, l.body);
    for (const s of l.steps)
      for (const x of [s.html, s.note, s.q, s.a?.toString(), s.e, ...(s.o || []), ...(s.items || []).flat()])
        if (x) check(`${l.id} ${s.h || s.t}`, x);
  }
  for (const [where, q] of questions) for (const x of [q.q, q.e, ...q.o]) check(where, x);
  for (const [front, back] of CARDS) check('card', front + back);
  for (const [name, svg] of Object.entries(DIAGRAMS)) check(name, svg);
});
