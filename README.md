# Canonical Academy

A study app for one goal: the Canonical role **Python and Kubernetes Software Engineer, Data, Workflows, AI/ML & Analytics** (and the general Python Engineer role). It runs on your own computer and keeps everything there.

## Start

On Ubuntu or any other Linux, run `./start.sh` from this folder. On Windows, double-click `start.bat`. It needs Python 3 and nothing else, and it opens http://localhost:8768.

The labs assume Ubuntu 24.04 with Docker, MicroK8s, Juju and snaps installed directly.

## What you do in it

- **Today** shows the next thing to do, your week and your job match.
- **Path** has 10 tracks, 38 lessons and a boss battle per track, laid out on your study days. At one hour a day, six days a week, it takes about 23 weeks (19 without the Python Engineer track).
- **A lesson** has short steps with diagrams and quick checks, videos and official docs, a quiz, a YAML puzzle, a simulator mission and a lab. Your place, answers and notes are saved.
- **Simulator** is a pretend three-node MicroK8s cluster in the page. Type real `kubectl` commands, watch pods start, crash and heal, and solve the missions.
- **Review** brings flashcards back just before you forget them.
- **Kube** is the AI tutor: it explains, quizzes you and grades your answers. It will not write your application answers, CV or cover letter.

Shortcuts: `Ctrl K` searches, `←` and `→` move between the steps of a lesson, `Space` shows a flashcard's answer and `1`, `2`, `3` rate it.

## The tutor

Choose a provider in Settings, paste its key, load the models and test it. Free: Google Gemini, Groq, OpenRouter (`:free` models), and Ollama on your own computer, which needs no key. Paid: Anthropic Claude. The key is saved in `config.json` and sent only to the provider you chose.

## Running labs from the page

This is off until you turn it on in Settings, and works on Linux and macOS only. Lab steps then get a Run button and each lab gets a small terminal.

- Commands run as you, in `~/canonical-labs/<lesson>`. You can stop them, and they stop by themselves after 30 minutes.
- Steps that need `sudo` or a keyboard stay in your own terminal.
- Labs on your own projects ask for the project folder first, then help you set up its branch, `.venv` and files.
- Only this page on this computer can start a command: the server listens on localhost, checks where each request comes from and asks for a token.

## Your data

These files stay in this folder and are never committed:

| File | What it holds |
| --- | --- |
| `progress.json` | Everything you finished, answered and wrote |
| `backups/` | One copy of it per day, for 21 days, and one before every reset or import |
| `activity_log.csv` | Your XP history, for a spreadsheet |
| `config.json` | The tutor's provider, key and model |
| `videos_cache.json` | Video search results |

The browser keeps a second copy, so nothing is lost while the server is off. The two are merged when it is back.

## The code

No build step and no packages to install.

| Path | What it holds |
| --- | --- |
| `server.py` | The local server: files, progress, tutor, videos, labs |
| `js/` | The app: `app.js` starts it, and there is one file per page |
| `js/state.js`, `js/plan.js` | Saved progress, and the study plan |
| `js/cluster.js` | The simulated cluster and its `kubectl` |
| `content/` | The lessons, one file per track, plus the diagrams, flashcards, missions and badges |
| `css/style.css` | The design, light and dark |
| `tests/` | `npm test` (Node 20+ and Python 3) |

To add a question, put it at the **end** of a lesson's `quiz`: saved answers are kept by position. The tests check ids, answers, YAML and HTML.
