// Open source: a first upstream pull request.
export default {
  id: 'oss', icon: '🌍', title: 'Open Source Contributor', req: 'Experience working on an open source project · interact in public with upstream',
  intro: 'Canonical works "in the fishbowl". A merged PR is worth more than any certificate.',
  lessons: [
    {
      id: 'o1', title: 'Your first upstream PR', xp: 120, min: 60, diagram: 'gitflow',
      body: `<ol><li>Pick a repo you use: <code>canonical/kfp-operators</code>, <code>canonical/mlflow-operator</code>, Ultralytics, SAHI, supervision.</li>
<li>Filter issues: <code>label:"good first issue"</code> or docs/test gaps.</li>
<li>Comment: "I'd like to work on this; my plan is …". Wait for a maintainer.</li>
<li>Fork → branch → small focused change + test → run their tox/CI locally.</li>
<li>PR description: what, why, how tested. Link the issue. Respond to reviews politely and fast.</li></ol>
<pre>git clone git@github.com:you/kfp-operators && cd kfp-operators
git checkout -b fix/typo-readme
tox -e lint,unit
git commit -s -m "docs: fix kfp-api config description"   # -s = DCO sign-off
gh pr create --fill</pre>
<div class="callout tip">💡 Canonical repos often require signing the Canonical CLA. Do it before your first PR.</div>`,
      steps: [
        {
          t: 'concept', h: 'The contribution journey', d: 'gitflow',
          html: "<p>Maintainers are busy. The PRs that get merged are <b>small</b>, <b>discussed first</b>, <b>tested</b>, and easy to review. A typo fix with a clear description is a real contribution and teaches you the repo's process (CLA, DCO sign-off, CI).</p>"
        },
        {
          t: 'example', h: 'A PR description reviewers love',
          code: `## What
Fix the default value shown for \`db-port\` in config docs (was 3307, code uses 3306).

## Why
Users copying the docs got connection errors (see #412).

## How tested
- tox -e lint,unit
- Deployed locally on MicroK8s 1.31, default config connects to mysql-k8s.

Closes #412`,
          note: 'What, why, how tested, linked issue. Under 10 lines, nothing for the reviewer to guess.'
        },
        {
          t: 'predict', q: 'A maintainer asks for changes and you disagree with one. What is the best reply?',
          a: "Thank them, apply the changes you agree with, and explain your reasoning on the other one with a concrete example, asking whether they still prefer their approach. Then go with the maintainer's decision: it's their project."
        },
        {
          t: 'check', q: 'CI on your PR fails on lint only. What do you do?',
          o: [
            'Run the same lint locally (tox -e lint), fix, push',
            'Ask the maintainer to ignore it',
            'Close and reopen the PR',
            'Disable the lint rule in your PR'
          ],
          a: 0, e: "Reproduce locally with the repo's own commands; keep the PR green."
        },
        {
          t: 'key',
          items: [
            'Start small: docs, tests, good-first-issue labels.',
            'Comment your plan before coding bigger changes.',
            "Run the repo's tox/CI locally; write what/why/how-tested.",
            'Sign the CLA and use -s (DCO) where required.'
          ]
        },
        {
          t: 'mistake',
          items: [
            ['A first PR of 2,000 lines', 'Split it; small PRs get reviewed.'],
            ['Going silent after review', 'Reply quickly, even just "will fix tomorrow".']
          ]
        }
      ],
      quiz: [
        {
          q: 'Best first contribution:',
          o: [
            'rewrite the architecture you dislike',
            'small, focused fix with test or docs',
            'a 5000-line refactor of core code',
            'a PR that changes the license'
          ],
          a: 1, e: 'Small and reviewable.'
        }
      ],
      lab: {
        title: '3 PRs', where: 'github',
        steps: [
          {
            min: 60, t: 'PR #1 (docs/typo)', c: '',
            how: [
              'Find a typo or unclear sentence in a docs page you used (Kubeflow, MLflow, MicroK8s docs all link "Edit on GitHub").',
              'Fork, `git switch -c docs/fix-typo`, fix, commit with a clear message, push, open the PR. Follow CONTRIBUTING.md (Canonical repos need the CLA signed).'
            ]
          },
          {
            min: 150, t: 'PR #2 (test or small bug)', c: '',
            how: [
              'Look for issues labelled "good first issue" in a Python project you used in these labs (charmcraft, ops, mlflow).',
              'Reproduce it, write the failing test first, then the fix.'
            ]
          },
          {
            min: 240, t: 'PR #3 (a Canonical charm repo)', c: '',
            how: [
              'Pick a Canonical charm repo (mlflow-operator, kubeflow-*); run its `tox -e unit` locally first; then take a small issue or improve a test.'
            ]
          }
        ]
      },
      videos: [{ l: 'First open source contribution', q: 'how to make your first open source contribution github pull request' }],
      docs: [{ t: 'Canonical CLA', u: 'https://ubuntu.com/legal/contributors' }, { t: 'GitHub good first issues', u: 'https://github.com/canonical' }]
    }
  ],
  boss: [
    {
      q: 'Before coding an issue you should…',
      o: [
        'open a big PR straight away to save time',
        "comment your plan and get a maintainer's ok",
        "email the project's CEO about it",
        'fork silently and ship it in your own repo'
      ],
      a: 1, e: 'Avoid duplicate work.'
    }
  ]
};
