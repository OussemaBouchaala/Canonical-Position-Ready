// Production Python: packaging, tests, typed async APIs, CI.
export default {
  id: 'python', icon: '🐍', title: 'Production Python', req: 'Professional/academic software delivery using Python · software quality & testing',
  intro: 'You already write Python. This track turns "it works on my laptop" into code Canonical would merge: tested, typed, packaged, linted.',
  lessons: [
    {
      id: 'p1', title: 'Project structure, packaging & virtual envs', xp: 60, min: 25,
      body: `<p>Canonical repos look like this. Copy the shape:</p>
<pre>my-tool/
├── pyproject.toml      # metadata, deps, tool config (ruff, pytest)
├── src/my_tool/__init__.py
├── src/my_tool/core.py
├── tests/test_core.py
├── tox.ini             # Canonical charms use tox heavily
└── README.md</pre>
<pre>python3 -m venv .venv && source .venv/bin/activate
pip install -e ".[dev]"      # editable install
# or the modern way:  uv venv && uv pip install -e ".[dev]"</pre>
<div class="callout job">🎯 Charm repos at github.com/canonical use <code>tox -e lint</code>, <code>tox -e unit</code>, <code>tox -e integration</code>. Open one and read its tox.ini; you will recognise this pattern on day one.</div>`,
      steps: [
        {
          t: 'concept', h: 'Why virtual environments exist', d: 'venv',
          html: `<p>Project A needs <code>numpy 1.26</code>, project B needs <code>numpy 2.1</code>. Install both globally and one breaks. A <b>virtual environment</b> is a folder with its own Python and its own <code>site-packages</code>, one per project.</p>
<div class="analogy">🧰 <b>Analogy:</b> each project gets its own toolbox instead of everybody sharing one drawer.</div>
<p><code>source .venv/bin/activate</code> just puts <code>.venv/bin</code> first in your <code>PATH</code>, so <code>python</code> and <code>pip</code> mean the project's copies.</p>`
        },
        {
          t: 'example', h: 'Prove which Python you are using',
          code: `python3 -m venv .venv
which python3
source .venv/bin/activate
which python
pip install requests && pip list | head -4`,
          out: `/usr/bin/python3
/home/oussema/my-tool/.venv/bin/python
Package    Version
---------- -------
certifi    2026.8.30
requests   2.33.0`,
          note: 'After activation, <code>python</code> points inside the project. Delete <code>.venv</code> and the project is clean again: nothing leaked into the system.'
        },
        {
          t: 'concept', h: 'pyproject.toml: one file to describe the project',
          html: `<p><code>pyproject.toml</code> replaced <code>setup.py</code>, <code>setup.cfg</code> and many tool configs. It holds:</p>
<ul><li><b>[project]</b>: name, version, Python version, dependencies.</li><li><b>[project.optional-dependencies]</b>: extras like <code>dev = ["pytest", "ruff"]</code>.</li><li><b>[tool.ruff]</b>, <b>[tool.pytest.ini_options]</b>: tool settings.</li></ul>`
        },
        {
          t: 'example', h: 'A minimal, real pyproject.toml',
          code: `[project]
name = "my-tool"
version = "0.1.0"
requires-python = ">=3.10"
dependencies = ["fastapi>=0.115", "pydantic>=2"]

[project.optional-dependencies]
dev = ["pytest", "pytest-cov", "ruff"]

[build-system]
requires = ["hatchling"]
build-backend = "hatchling.build"

[tool.ruff]
line-length = 99`,
          note: '<code>pip install -e ".[dev]"</code> installs the project in editable mode plus the dev extras. Edit <code>src/my_tool/core.py</code> and the change is live immediately.'
        },
        {
          t: 'predict',
          q: 'Your tests import <code>my_tool</code>. With a <code>src/</code> layout, what happens if you run <code>pytest</code> before <code>pip install -e .</code>?',
          a: "ImportError: No module named my_tool. That is the point of src/ layout: Python can't accidentally import the folder next to it, so tests only pass against the installed package, the same way users will get it."
        },
        {
          t: 'check', q: 'Where should "pytest" be listed for a library you publish?',
          o: ['In a dev extra (optional dependency)', 'In the main dependencies', 'Only in README.md', 'In requirements.txt for users'],
          a: 0,
          e: `Users of your library don't need pytest. Put it in an optional "dev" (or "test") group so only contributors install it.`
        },
        {
          t: 'key',
          items: [
            'One virtual environment per project; never pip install into the system Python.',
            'pyproject.toml holds metadata, dependencies and tool config.',
            'src/ layout + editable install = tests run against the real package.',
            'Canonical repos drive lint/unit/integration through tox environments.'
          ]
        },
        {
          t: 'mistake',
          items: [
            ['sudo pip install …', 'Use a venv (or pipx for CLI tools). System Python belongs to Ubuntu.'],
            ['Committing .venv to git', 'Add .venv/ to .gitignore; dependencies are rebuilt from pyproject.toml.']
          ]
        }
      ],
      quiz: [
        {
          q: 'Why "src/" layout?',
          o: [
            'Python imports modules faster from a src/ folder',
            'Tests run against the installed package, not random local files',
            'pip refuses to build packages without src/',
            'It keeps the wheel smaller by excluding tests'
          ],
          a: 1, e: 'It prevents accidentally importing un-installed code.'
        },
        {
          q: 'pip install -e . means',
          o: [
            'encrypted: the package is stored signed on disk',
            'editable: changes in source apply immediately',
            'exclude: installs without its dependencies',
            'export: writes the package to a wheel file'
          ],
          a: 1, e: 'Editable/development install.'
        }
      ],
      lab: {
        title: 'Restructure one of your projects', where: 'etl',
        setup: `cd {etl}
git status   # commit or stash your current changes first
git switch -c lab/p1-packaging`,
        steps: [
          {
            min: 30,
            t: 'Pick your clinical-trial ETL or YOLO inference code; create src/ layout + pyproject.toml',
            c: '',
            how: [
              'Python cannot import files whose names start with a digit (02_harmonize_country.py), so packaging fixes a real problem here.',
              'Create the package and move the modules in with git mv (keeps history):',
              {
                code: `mkdir -p src/clinical_etl tests
touch src/clinical_etl/__init__.py
git mv src/02_harmonize_country.py src/clinical_etl/country.py
git mv src/03_harmonize_sponsor.py src/clinical_etl/sponsor.py
git mv src/04_harmonize_drugs.py src/clinical_etl/drugs.py
git mv src/05_harmonize_diseases.py src/clinical_etl/diseases.py`
              },
              'Then add pyproject.toml at the project root:',
              {
                file: 'pyproject.toml',
                code: `[build-system]
requires = ["setuptools>=69"]
build-backend = "setuptools.build_meta"

[project]
name = "clinical-etl"
version = "0.1.0"
requires-python = ">=3.10"
dependencies = ["pandas", "pycountry"]

[project.optional-dependencies]
dev = ["pytest", "pytest-cov", "ruff", "mypy", "tox"]

[tool.setuptools.packages.find]
where = ["src"]`
              },
              'Install it in editable mode: `venv/bin/pip install -e ".[dev]"`, then check `venv/bin/python -c "import clinical_etl.country"`.',
              'Fix the imports in tests/ (from clinical_etl.country import clean_country) and run `venv/bin/pytest`.'
            ],
            see: 'The import works and your tests pass again.'
          },
          {
            min: 10, t: 'Add ruff for lint/format', c: 'venv/bin/ruff check . && venv/bin/ruff format .',
            how: [
              'Add to pyproject.toml: `[tool.ruff]` with `line-length = 110` and `[tool.ruff.lint]` with `select = ["E", "F", "I", "UP", "B"]`.',
              '`ruff check --fix .` fixes most issues itself; fix the rest by hand.'
            ],
            see: 'All checks passed!'
          },
          {
            min: 20, t: 'Add a tox.ini with lint and unit envs', c: '',
            how: [
              'Create tox.ini at the root:',
              {
                file: 'tox.ini',
                code: `[tox]
env_list = lint, unit

[testenv:lint]
deps = ruff
commands = ruff check .

[testenv:unit]
deps = pytest
    pytest-cov
commands = pytest --cov=clinical_etl tests`
              },
              'Run `venv/bin/tox`. This is exactly the shape of tox.ini in Canonical charm repos.',
              'Commit: `git add -A && git commit -m "Package as clinical_etl with ruff and tox"`.'
            ],
            see: 'lint: OK, unit: OK, congratulations :)'
          }
        ]
      },
      videos: [{ l: 'pyproject.toml & packaging', q: 'python packaging pyproject.toml tutorial' }],
      docs: [
        { t: 'Python Packaging Guide', u: 'https://packaging.python.org/en/latest/tutorials/packaging-projects/' },
        { t: 'tox docs', u: 'https://tox.wiki/' }
      ]
    },
    {
      id: 'p2', title: 'Testing with pytest (unit, mocks, coverage)', xp: 80, min: 35,
      body: `<p>"Passionate about software quality and testing" is in the job. Tests are your proof.</p>
<pre>def iou(a, b): ...

# tests/test_metrics.py
import pytest
from my_tool.metrics import iou

@pytest.mark.parametrize("a,b,exp", [
    ((0,0,10,10), (0,0,10,10), 1.0),
    ((0,0,10,10), (20,20,30,30), 0.0),
])
def test_iou(a, b, exp):
    assert iou(a, b) == pytest.approx(exp)

def test_model_loader(monkeypatch):
    monkeypatch.setattr("my_tool.io.download", lambda url: b"fake")
    ...</pre>
<pre>pytest -q --cov=my_tool --cov-report=term-missing</pre>
<div class="analogy">🧪 Unit test = checking one Lego brick. Integration test = checking the castle stands up. Charms have both: unit tests with <code>ops.testing</code>, integration tests deploying to a real MicroK8s.</div>`,
      steps: [
        {
          t: 'concept', h: 'The shape of every good test', d: 'aaa',
          html: `<p>Write each test in three short parts, <b>Arrange, Act, Assert</b>:</p>
<ol><li><b>Arrange</b>: build the input (two boxes).</li><li><b>Act</b>: call the one function under test.</li><li><b>Assert</b>: check one clear outcome.</li></ol>
<p>A test name should read like a sentence: <code>test_iou_is_zero_when_boxes_do_not_overlap</code>. When it fails, the name tells you what broke.</p>`
        },
        {
          t: 'example', h: 'Test a real function from your CV work',
          code: `# src/my_tool/metrics.py
def iou(a, b):
    x1, y1 = max(a[0], b[0]), max(a[1], b[1])
    x2, y2 = min(a[2], b[2]), min(a[3], b[3])
    inter = max(0, x2 - x1) * max(0, y2 - y1)
    area = lambda r: (r[2] - r[0]) * (r[3] - r[1])
    return inter / (area(a) + area(b) - inter)

# tests/test_metrics.py
from my_tool.metrics import iou

def test_iou_half_overlap():
    a, b = (0, 0, 10, 10), (5, 0, 15, 10)   # Arrange
    result = iou(a, b)                      # Act
    assert result == 50 / 150               # Assert`,
          out: `$ pytest -q
.                                        [100%]
1 passed in 0.02s`
        },
        {
          t: 'predict', q: 'Add <code>assert iou((0,0,0,0), (0,0,0,0)) == 0</code>. What happens?',
          a: 'ZeroDivisionError: both areas are 0, so the union is 0. A tiny test just found a real bug for empty boxes. Fix: return 0.0 when the union is 0. This is why you test edge cases (empty, zero, negative, huge).'
        },
        {
          t: 'concept', h: 'Mocks: replace the slow or unpredictable part',
          html: `<p>A unit test must be fast and give the same result every time. Network calls, clocks, GPUs and random numbers break that.</p>
<p><code>monkeypatch</code> (pytest) swaps a function for a fake during one test, then restores it automatically.</p>
<div class="analogy">🎬 <b>Analogy:</b> a stunt double. The scene (your logic) is filmed for real; the dangerous part (the network) is played by a double.</div>`
        },
        {
          t: 'example', h: 'Fake a model download',
          code: `# src/my_tool/io.py
import urllib.request
def download(url): return urllib.request.urlopen(url).read()
def load_model(url): return {"bytes": len(download(url))}

# tests/test_io.py
from my_tool import io

def test_load_model_counts_bytes(monkeypatch):
    monkeypatch.setattr(io, "download", lambda url: b"12345")
    assert io.load_model("https://x/model.pt") == {"bytes": 5}`,
          note: 'No internet needed, runs in milliseconds. A separate integration test can download a real file in CI.'
        },
        {
          t: 'check', q: 'Coverage says 100% but users still hit a bug. Most likely reason?',
          o: [
            'Lines ran, but no test asserted the case that breaks',
            'Coverage tools are always wrong',
            'The tests ran too fast',
            'pytest skipped the file'
          ],
          a: 0,
          e: 'Coverage only says a line was executed, not that its result was checked. Assertions on edge cases matter more than the percentage.'
        },
        {
          t: 'key',
          items: [
            'Arrange, Act, Assert; one behaviour per test, named like a sentence.',
            'parametrize runs one test with many inputs; great for edge cases.',
            'monkeypatch/mocks keep unit tests fast and deterministic.',
            'Unit tests check bricks; integration tests (e.g. deploying a charm) check the castle.'
          ]
        },
        {
          t: 'mistake',
          items: [
            ['One giant test that checks everything', 'Split it: when it fails you instantly know which behaviour broke.'],
            ['Chasing 100% coverage', 'Aim for meaningful assertions on risky code paths; 80% with good edge cases beats 100% with weak asserts.']
          ]
        }
      ],
      quiz: [
        {
          q: 'parametrize is used to…',
          o: ['run one test with many inputs', 'run the same tests in parallel', 'skip a test on some platforms', 'replace network calls with mocks'],
          a: 0, e: 'One test function, many cases.'
        },
        {
          q: 'A test that calls a real external API is…',
          o: ['the ideal unit test: most realistic', 'flaky; mock it in unit tests', 'required for proper test coverage', 'fine as long as it runs fast'],
          a: 1, e: 'Mock I/O in unit tests; keep real calls for integration tests.'
        }
      ],
      lab: {
        title: 'Get to 80% coverage on one module', where: 'reviews',
        setup: `cd {reviews}
git switch main && git pull
source venv/bin/activate`,
        note: 'Done already on PR #4: tests/test_text_features.py and tests/test_config.py.',
        steps: [
          {
            t: 'Write 5 parametrized tests for a pure function in your project', c: 'cd {reviews} && venv/bin/pytest tests -q',
            how: ['Open tests/test_text_features.py: `@pytest.mark.parametrize` runs one test per row.']
          },
          { t: 'Mock one I/O call with monkeypatch', c: '', how: ['tests/test_config.py replaces open() inside utils with monkeypatch.'] },
          {
            t: 'Run coverage and screenshot it for your README', c: 'cd {reviews} && venv/bin/pytest tests --cov=app --cov-report=term-missing',
            how: ['Screenshot the table for your README (docs/coverage.png).']
          }
        ]
      },
      videos: [{ l: 'pytest full tutorial', q: 'pytest tutorial fixtures parametrize mock' }],
      docs: [{ t: 'pytest docs', u: 'https://docs.pytest.org/' }]
    },
    {
      id: 'p3', title: 'Typing, async & clean APIs (FastAPI)', xp: 70, min: 30,
      body: `<p>Modern idiomatic Python = type hints + dataclasses/pydantic + clear errors.</p>
<pre>from dataclasses import dataclass
@dataclass(frozen=True)
class Detection:
    label: str
    score: float
    box: tuple[int, int, int, int]

def filter_dets(dets: list[Detection], min_score: float = .5) -> list[Detection]:
    return [d for d in dets if d.score >= min_score]</pre>
<p>Check with <code>mypy src/</code> or <code>pyright</code>. For services, FastAPI gives you validation + OpenAPI for free. Add <code>/health</code> and <code>/ready</code> endpoints: Kubernetes probes will call them later.</p>`,
      steps: [
        {
          t: 'concept', h: 'Type hints: documentation that tools can check',
          html: `<p><code>def f(dets: list[Detection], min_score: float = .5) -> list[Detection]</code> tells the reader <i>and</i> mypy what goes in and out. Python ignores hints at runtime; checkers like mypy or pyright catch mistakes before you run anything.</p>
<p>Use <code>X | None</code> for "may be missing", and <code>@dataclass</code> or pydantic models instead of loose dicts.</p>`
        },
        {
          t: 'example', h: 'mypy catches a bug before runtime',
          code: `def mean_score(scores: list[float]) -> float:
    return sum(scores) / len(scores)

mean_score(["0.9", "0.8"])`,
          out: `$ mypy app.py
app.py:4: error: List item 0 has incompatible type "str"; expected "float"
Found 1 error in 1 file (checked 1 source file)`,
          note: 'Without types this would crash at runtime with a confusing TypeError, maybe in production.'
        },
        {
          t: 'concept', h: 'How a FastAPI request flows', d: 'apiFlow',
          html: `<p>FastAPI reads your type hints to <b>validate</b> requests. Send a string where an int is expected and the client gets a clear 422 error before your code runs.</p>
<p>It also generates interactive docs at <code>/docs</code> from the same hints. One source of truth.</p>`
        },
        {
          t: 'example', h: 'A typed endpoint plus Kubernetes-ready health checks',
          code: `from fastapi import FastAPI
from pydantic import BaseModel, Field

app = FastAPI()
model = None

class PredictIn(BaseModel):
    image_url: str
    min_score: float = Field(0.5, ge=0, le=1)

@app.on_event("startup")
def load():
    global model
    model = "yolo-weights"  # slow in real life

@app.get("/health")
def health(): return {"ok": True}           # process alive

@app.get("/ready")
def ready():
    return {"ready": model is not None}     # model loaded`,
          out: `$ curl -X POST localhost:8000/predict -d '{"image_url":"x","min_score":3}' -H 'content-type: application/json'
{"detail":[{"type":"less_than_equal","loc":["body","min_score"],"msg":"Input should be less than or equal to 1"}]}`
        },
        {
          t: 'concept', h: 'async: waiting without blocking',
          html: `<p><code>async def</code> lets one worker handle many requests while each is <i>waiting</i> (database, HTTP calls). It does not make CPU work faster.</p>
<p>Rule of thumb: <b>I/O-bound</b> (calling MLflow, S3) → <code>async</code> with an async client. <b>CPU/GPU-bound</b> (running YOLO) → normal <code>def</code> (FastAPI runs it in a thread pool) or a separate worker.</p>`
        },
        {
          t: 'check',
          q: 'You put a 2-second YOLO inference inside an <code>async def</code> endpoint without awaiting anything. What happens under load?',
          o: [
            'Every other request waits: the event loop is blocked',
            'Requests run in parallel automatically',
            'FastAPI converts it to a GPU task',
            'Nothing, async is always faster'
          ],
          a: 0,
          e: 'CPU work inside async def blocks the single event loop. Use a plain def endpoint (thread pool) or offload to a worker.'
        },
        {
          t: 'key',
          items: [
            'Type hints + mypy/pyright catch bugs before runtime.',
            'FastAPI validates requests from type hints and documents them at /docs.',
            '/health = alive, /ready = can serve traffic; Kubernetes probes call these.',
            'async helps waiting (I/O), not computing (CPU/GPU).'
          ]
        },
        {
          t: 'mistake',
          items: [
            ['Returning raw dicts everywhere', 'Use pydantic models for inputs/outputs: validation and docs for free.'],
            ['/ready that always returns 200', 'Return "not ready" until the model is actually loaded, or rollouts will send traffic too early.']
          ]
        }
      ],
      quiz: [
        {
          q: 'Why add a /ready endpoint?',
          o: [
            'So search engines can index the API',
            'So Kubernetes knows when to send traffic',
            'So the app can log each startup step',
            'So clients can check their auth token'
          ],
          a: 1, e: 'readinessProbe hits it; until it passes, the pod gets no traffic.'
        }
      ],
      lab: {
        title: 'Type-check your project', where: 'reviews',
        setup: `cd {reviews}
git switch main && git pull
source venv/bin/activate`,
        note: 'Done already on PR #5 (branch feat/api-typing).',
        steps: [
          {
            min: 20, t: 'Add type hints to 3 core functions and run mypy', c: 'cd {reviews} && venv/bin/mypy',
            how: ['mypy.ini lists the files and turns on disallow_untyped_defs.'], see: 'Success: no issues found in 4 source files'
          },
          {
            min: 15, t: 'Add /health and /ready to your inference API', c: 'cd {reviews}/app && ../venv/bin/uvicorn api:app --port 8000',
            how: ['Open http://localhost:8000/docs and try /health, /ready and /predict.'],
            see: '/ready answers {"status":"ready"} once the model is loaded.'
          }
        ]
      },
      videos: [{ l: 'Python type hints', q: 'python type hints mypy tutorial' }, { l: 'FastAPI course', q: 'fastapi full course' }],
      docs: [{ t: 'FastAPI', u: 'https://fastapi.tiangolo.com/' }]
    },
    {
      id: 'p4', title: 'Git & CI with GitHub Actions', xp: 60, min: 25,
      body: `<p>Every Canonical repo runs CI on each PR. Yours should too.</p>
<pre># .github/workflows/ci.yml
name: ci
on: [push, pull_request]
jobs:
  test:
    runs-on: ubuntu-24.04
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-python@v5
        with: { python-version: "3.12" }
      - run: pip install tox
      - run: tox -e lint,unit</pre>
<p>Good commits: small, one idea each, message in imperative (<code>Fix IoU for empty boxes</code>). Learn <code>git rebase -i</code>, <code>git commit --amend</code>, resolving conflicts.</p>`,
      steps: [
        {
          t: 'concept', h: 'Git in one picture', d: 'gitModel',
          html: `<p>Git has three places: your <b>working tree</b> (files you edit), the <b>staging area</b> (what the next commit will contain) and the <b>repository</b> (history of commits). <code>git add</code> moves changes to staging, <code>git commit</code> saves a snapshot, <code>git push</code> sends commits to GitHub.</p>
<p>A <b>branch</b> is just a movable label pointing at a commit. Creating one is free, so make one per change.</p>`
        },
        {
          t: 'example', h: 'Clean up commits before a PR',
          code: `git switch -c fix/empty-boxes
# ...edit, commit, edit, commit "oops typo"...
git log --oneline -3
git rebase -i HEAD~2     # mark "oops typo" as fixup
git log --oneline -2`,
          out: `a1c9f0e oops typo
7be2d13 Fix IoU for empty boxes
e0f1a22 Add IoU metric
---
91d4c7a Fix IoU for empty boxes
e0f1a22 Add IoU metric`,
          note: 'Reviewers see one clean commit per idea. Only rewrite history on your own branch, never on main.'
        },
        {
          t: 'concept', h: 'CI: a robot that runs your checks on every push', d: 'ciFlow',
          html: `<p>GitHub Actions reads <code>.github/workflows/*.yml</code>. On each push or PR it starts a fresh Ubuntu machine, checks out your code and runs your steps. A red ❌ blocks the merge until you fix it.</p>
<p>Canonical repos typically run <code>tox -e lint</code>, <code>tox -e unit</code>, then integration tests that deploy charms to a real MicroK8s inside CI.</p>`
        },
        {
          t: 'predict',
          q: 'Your tests pass locally but fail in CI with <code>ModuleNotFoundError: torch</code>. Why?',
          a: "CI starts from a clean machine. torch was installed in your local venv by hand but isn't declared in pyproject.toml (or the CI step doesn't install that extra). CI is doing its job: it proved your dependencies are incomplete."
        },
        {
          t: 'check', q: 'Which commit message follows the convention used in most Canonical repos?',
          o: ['Fix crash when model path is empty', 'fixed stuff', 'WIP', 'Changes to charm.py and tests'],
          a: 0, e: 'Imperative mood, says what the commit does, short. "Fix …", "Add …", "Update …".'
        },
        {
          t: 'key',
          items: [
            'Working tree → staging (add) → commit → push.',
            'One branch and one PR per change; clean history with rebase -i on your branch.',
            'CI runs on a clean machine, so it catches missing dependencies and "works on my machine" bugs.'
          ]
        },
        {
          t: 'mistake',
          items: [
            ['git push --force on a shared branch', 'Use --force-with-lease, and only on your own branch.'],
            ['Huge PRs mixing refactors and fixes', 'Small PRs get reviewed fast and merged.']
          ]
        }
      ],
      quiz: [
        {
          q: 'A good commit message:',
          o: ['"Update files in src and tests"', '"Fix IoU for empty boxes"', '"final final v2 (really final)"', '"WIP: misc fixes and changes"'],
          a: 1, e: 'Imperative, specific.'
        }
      ],
      lab: {
        title: 'Green CI badge', where: 'reviews',
        setup: `cd {reviews}
git switch main && git pull
source venv/bin/activate
git switch -c ci/github-actions`,
        steps: [
          {
            min: 25, t: 'Add ci.yml to your flagship repo', c: '',
            how: [
              'Create .github/workflows/ci.yml:',
              {
                file: '.github/workflows/ci.yml',
                code: `name: CI
on:
  push:
    branches: [main]
  pull_request:

jobs:
  test:
    runs-on: ubuntu-24.04
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-python@v5
        with:
          python-version: "3.12"
          cache: pip
      - run: pip install -r requirements-dev.txt
      - run: mypy
      - run: pytest tests --cov=app --cov-report=term-missing`
              },
              'Push and open a PR: `git add .github && git commit -m "Add CI" && git push -u origin ci/github-actions && gh pr create --fill`.',
              'Watch it run: `gh pr checks --watch`.'
            ],
            see: 'All checks have passed'
          },
          {
            min: 5, t: 'Add the CI badge to README', c: '',
            how: [
              'Add this under the title in README.md, then push to the same branch:',
              {
                code: '[![CI](https://github.com/{gh}/Fake_Real_Reviews_Classifier/actions/workflows/ci.yml/badge.svg)](https://github.com/{gh}/Fake_Real_Reviews_Classifier/actions/workflows/ci.yml)'
              },
              'After merging, the badge on GitHub turns green.'
            ]
          }
        ]
      },
      videos: [{ l: 'GitHub Actions tutorial', q: 'github actions tutorial python ci' }],
      docs: [
        {
          t: 'GitHub Actions for Python',
          u: 'https://docs.github.com/en/actions/use-cases-and-examples/building-and-testing/building-and-testing-python'
        }
      ]
    }
  ],
  boss: [
    { q: 'Canonical charm repos typically run tests with…', o: ['make', 'tox', 'npm', 'gradle'], a: 1, e: 'tox envs: lint / unit / integration.' },
    { q: 'Best place for tool config (ruff, pytest)?', o: ['setup.py', 'pyproject.toml', 'requirements.txt', '.env'], a: 1, e: 'pyproject.toml.' },
    {
      q: 'monkeypatch is for…',
      o: ['replacing things during a test', 'speeding up slow Python code', 'type checking a module at runtime', 'patching security bugs in pip'],
      a: 0, e: 'Temporarily patch attributes.'
    }
  ]
};
