// The curriculum: ten tracks in study order. Each file holds everything about its lessons (text, steps, quiz, lab, videos).
// Saved progress refers to lesson ids and to the POSITION of steps, questions, options, lab steps and flashcards:
// add new ones at the end of their list, never in the middle.
import linux from './linux.js';
import python from './python.js';
import containers from './containers.js';
import k8s1 from './k8s1.js';
import k8s2 from './k8s2.js';
import mlops from './mlops.js';
import canonical from './canonical.js';
import oss from './oss.js';
import pyeng from './pyeng.js';
import apply from './apply.js';

export const TRACKS = [linux, python, containers, k8s1, k8s2, mlops, canonical, oss, pyeng, apply];
export const LESSONS = TRACKS.flatMap(track => track.lessons.map(l => Object.assign(l, { track })));
export const lesson = id => LESSONS.find(l => l.id === id);
export const track = id => TRACKS.find(t => t.id === id);
