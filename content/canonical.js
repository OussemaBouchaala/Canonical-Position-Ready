// The Canonical stack: MicroK8s, Juju, charms, Charmed Kubeflow.
export default {
  id: 'canonical', title: 'The Canonical Stack: MicroK8s, Juju, Charms', req: 'Charmed Kubeflow = Python operators orchestrated by Juju',
  intro: 'This is what you would actually build every day. Few candidates prepare this; you will.',
  lessons: [
    {
      id: 'j1', title: 'Juju: models, applications, integrations', xp: 100, min: 35, diagram: 'juju',
      body: `<pre>sudo snap install juju
juju bootstrap microk8s uk8s           # controller on your MicroK8s
juju add-model mlflow                  # = namespace
juju deploy mlflow-server
juju deploy mysql-k8s --trust
juju integrate mlflow-server mysql-k8s # they exchange credentials!
juju status --watch 2s
juju config mlflow-server             # day-2 config
juju deploy kubeflow --trust --channel=1.10/stable   # whole bundle</pre>
<div class="analogy">Charms are Lego bricks with smart studs: plug MLflow into MySQL and they negotiate the DB user/password by themselves. With Helm you'd wire secrets by hand.</div>`,
      steps: [
        {
          t: 'concept', h: 'Juju vocabulary in one minute', d: 'juju',
          html: "<ul><li><b>Controller</b>: Juju's brain, installed once per cloud (here: your MicroK8s).</li><li><b>Model</b>: a workspace; on Kubernetes, a namespace.</li><li><b>Application</b>: a deployed charm (mlflow-server), with one or more <b>units</b> (pods).</li><li><b>Integration</b> (relation): a typed connection between applications, e.g. mysql ↔ mlflow.</li></ul>"
        },
        {
          t: 'concept', h: 'What an integration really does', d: 'relation',
          html: `<p>Each charm declares interfaces it <i>provides</i> or <i>requires</i> (<code>mysql_client</code>, <code>prometheus_scrape</code>…). <code>juju integrate</code> opens a shared data bag between them: MySQL writes host, user and password; MLflow reads them and reconfigures itself.</p>
<p>No secrets copied by hand, no ordering problems: whichever side is ready second just reacts.</p>`
        },
        {
          t: 'example', h: 'Read juju status like an operator', code: 'juju status',
          out: `Model   Controller  Cloud/Region        Version
mlflow  uk8s        microk8s/localhost  3.6.4

App            Version  Status   Scale  Charm          Channel
mlflow-server  2.15     active       1  mlflow-server  2.15/stable
mysql-k8s      8.0.39   waiting      1  mysql-k8s      8.0/stable

Unit              Workload  Agent  Message
mlflow-server/0*  active    idle
mysql-k8s/0*      waiting   executing  initialising cluster`,
          note: 'Workload status is set by the charm code (self.unit.status). "waiting" with a message = the charm is telling you what it is doing.'
        },
        {
          t: 'predict',
          q: 'You run <code>juju config mlflow-server port=5001</code>. Which event does the charm receive?',
          a: "config-changed. The charm's handler reconciles: it rewrites the Pebble layer with the new port and replans the service. Day-2 operations are just events + reconcile."
        },
        {
          t: 'check', q: 'You want MLflow metrics in Prometheus from COS. In Juju, you…',
          o: [
            'juju integrate mlflow-server prometheus (via a scrape interface)',
            'Edit prometheus.yml in the Prometheus pod and restart it',
            'Add a Kubernetes Service',
            'Rebuild the MLflow image'
          ],
          a: 0,
          e: 'Observability is wired through integrations; the charms exchange scrape targets automatically.'
        },
        {
          t: 'key',
          items: [
            'Controller → models → applications → units.',
            'Integrations connect apps through typed interfaces and shared data.',
            'juju config triggers config-changed; charms reconcile.',
            'juju status shows workload status set by the charm.'
          ]
        },
        { t: 'mistake', items: [['Patching charm-managed pods with kubectl', 'Use juju config/integrate; the charm will undo manual edits.']] }
      ],
      quiz: [
        {
          q: 'juju integrate A B does…',
          o: [
            'merges the source code of both charms into one charm',
            'creates a relation so charms exchange data (e.g. DB creds)',
            "deploys B as a sidecar container inside A's pod",
            'removes A and replaces it with B in the model'
          ],
          a: 1, e: 'Relations/integrations.'
        },
        { q: 'A Juju model on K8s is…', o: ['a single pod', 'a namespace', 'a CRD object', 'a worker node'], a: 1, e: 'Namespace.' },
        {
          q: 'What does the Juju controller do?',
          o: [
            'Runs your application code and restarts it',
            'Keeps the desired state and sends events to charms',
            'Stores container images',
            'Replaces the Kubernetes API'
          ], a: 1,
          e: 'You talk to the controller; it tells the charms what changed, and they act on it.'
        },
        {
          q: 'Who creates the database user when you integrate MLflow with MySQL?',
          o: ['You, by hand', 'The Kubernetes scheduler', 'The MLflow web page', 'The MySQL charm'], a: 3,
          e: 'It creates the user and shares the credentials through the relation. Nobody copies a password.'
        }
      ],
      lab: {
        title: 'Deploy MLflow with Juju', where: 'cluster',
        steps: [
          {
            min: 40, t: 'Bootstrap Juju on MicroK8s', c: 'sudo snap install juju --channel=3.6/stable && juju bootstrap microk8s uk8s',
            how: ['Bootstrapping creates a Juju controller inside MicroK8s (a few minutes).'],
            see: 'Bootstrap complete, controller "uk8s" is now available'
          },
          {
            min: 40, t: 'Deploy & integrate mlflow-server + mysql-k8s',
            c: 'juju add-model mlflow && juju deploy mlflow-server && juju deploy mysql-k8s --trust && juju integrate mlflow-server mysql-k8s',
            how: ['`juju status --watch 5s` until everything is active/idle.']
          },
          {
            t: 'kubectl get pods -n mlflow: see what Juju created', c: 'kubectl get pods -n mlflow',
            how: ['A Juju model is a Kubernetes namespace. Each app has the workload pod plus the charm (operator) container in it.']
          }
        ]
      },
      videos: [{ l: 'Juju introduction', q: 'juju charms canonical introduction' }],
      docs: [{ t: 'Juju tutorial', u: 'https://documentation.ubuntu.com/juju/3.6/tutorial/' }, { t: 'Charmhub', u: 'https://charmhub.io/' }]
    },
    {
      id: 'j2', title: 'Write your first charm with ops', xp: 150, min: 60, diagram: 'charmEvents',
      body: `<pre>import ops

class CvApiCharm(ops.CharmBase):
    def __init__(self, framework):
        super().__init__(framework)
        framework.observe(self.on["api"].pebble_ready, self._reconcile)
        framework.observe(self.on.config_changed, self._reconcile)

    def _reconcile(self, event):
        container = self.unit.get_container("api")
        if not container.can_connect():
            event.defer(); return
        layer = {"services": {"api": {
            "override": "replace", "startup": "enabled",
            "command": "uvicorn app:app --host 0.0.0.0 --port 8000",
            "environment": {"CONF_THRESHOLD": str(self.config["threshold"])}}}}
        container.add_layer("api", layer, combine=True)
        container.replan()
        self.unit.status = ops.ActiveStatus()

if __name__ == "__main__":
    ops.main(CvApiCharm)</pre>
<p>Files: <code>charmcraft.yaml</code> (metadata, containers, config options), <code>src/charm.py</code>, <code>tests/unit</code> (with <code>ops.testing</code>), <code>tests/integration</code> (pytest-operator / jubilant).</p>
<pre>charmcraft init --profile kubernetes
charmcraft pack
juju deploy ./cvapi_amd64.charm --resource api-image=ghcr.io/you/cvapi:0.1.0</pre>`,
      steps: [
        {
          t: 'concept', h: 'Events in, reconcile out', d: 'charmEvents',
          html: `<p>Juju sends your charm <b>events</b>: install, config-changed, pebble-ready, relation-changed, upgrade-charm… The modern pattern is to send most of them to one <code>_reconcile()</code> method that computes the desired state from scratch.</p>
<p>That makes the charm robust: it doesn't matter in which order events arrive.</p>`
        },
        {
          t: 'concept', h: 'Pebble: the service manager in the workload container', d: 'pebble',
          html: `<p>On Kubernetes, your charm runs in a sidecar container next to the workload container. In the workload container, <b>Pebble</b> plays the role systemd plays on Ubuntu: it starts, stops and checks services.</p>
<p>The charm talks to Pebble: "here is my layer (command, env), replan". Pebble restarts the app if the config changed.</p>`
        },
        {
          t: 'example', h: 'Unit-test a charm without a cluster',
          code: `from ops import testing
from charm import CvApiCharm

def test_threshold_reaches_the_service():
    ctx = testing.Context(CvApiCharm)
    container = testing.Container("api", can_connect=True)
    state = testing.State(containers={container}, config={"threshold": 0.7})
    out = ctx.run(ctx.on.config_changed(), state)
    layer = out.get_container("api").plan.services["api"]
    assert layer.environment["CONF_THRESHOLD"] == "0.7"
    assert out.unit_status == testing.ActiveStatus()`,
          out: `$ tox -e unit
tests/unit/test_charm.py::test_threshold_reaches_the_service PASSED`
        },
        {
          t: 'predict',
          q: 'config-changed arrives before the workload container is ready (can_connect is False). If your handler just returns, what is the risk?',
          a: 'The new config is never applied if no other event comes. Either event.defer() (Juju re-delivers it later) or, better, also reconcile on pebble-ready so the latest config is applied once the container connects.'
        },
        {
          t: 'check', q: 'Where does a charm declare its config options and workload containers?',
          o: ['charmcraft.yaml', 'tox.ini', 'metadata in src/charm.py', 'values.yaml'], a: 0,
          e: 'charmcraft.yaml holds metadata, containers, resources, config options and relations.'
        },
        {
          t: 'key',
          items: [
            'Observe events, funnel them to one idempotent reconcile.',
            'Pebble manages the workload process; the charm sends it layers.',
            'Set unit status so juju status explains what is happening.',
            'ops.testing unit tests run in milliseconds; integration tests deploy to MicroK8s.'
          ]
        },
        {
          t: 'mistake',
          items: [
            ['Different logic in every handler', 'One reconcile from current config + relations avoids order bugs.'],
            ['Forgetting can_connect()', 'Always check the container is reachable before talking to Pebble.']
          ]
        }
      ],
      quiz: [
        {
          q: 'Pebble is…',
          o: [
            'a small database in each unit in which charms store their state',
            'the process manager inside workload containers that charms control',
            'a CLI tool for building and publishing snaps',
            "Canonical's CI system that tests charms on PRs"
          ],
          a: 1, e: 'Charms talk to Pebble to start/stop services.'
        },
        {
          q: 'If the container is not reachable yet, a handler should…', o: ['crash', 'event.defer()', 'delete pod', 'sleep forever'], a: 1,
          e: 'Defer and retry later.'
        },
        {
          q: 'Charm unit tests use…',
          o: ['ops.testing (Scenario)', 'selenium (browser)', 'locust (load tests)', 'jest (JavaScript)'],
          a: 0, e: 'ops.testing.'
        },
        {
          q: 'The user sets <code>threshold=banana</code>. What should the charm do?',
          o: [
            'Set BlockedStatus with a clear message',
            'Raise an exception so that Juju retries',
            'Use a random number',
            'Ignore it silently'
          ], a: 0,
          e: 'Blocked means that a human has to act. The message shows up in <code>juju status</code>.'
        }
      ],
      yaml: {
        title: 'Describe your charm',
        tpl: `# charmcraft.yaml
name: cvapi
type: [[charm]]
summary: Livestock detection API
description: Runs the detection API and keeps it configured.
[[containers]]:
  api:
    [[resource]]: api-image
[[resources]]:
  api-image:
    type: [[oci-image]]
[[config]]:
  options:
    threshold:
      type: [[float]]
      default: 0.5`
      },
      lab: {
        title: 'Charm your CV API (killer portfolio piece)', where: 'labs',
        setup: `cd ~/projects
git clone https://github.com/canonical/operator.git --depth 1 # read examples/ while you work`,
        note: 'Your charm will deploy reviews-api. Create it as a new repo next to your other projects.',
        steps: [
          {
            min: 300, t: 'Follow the official zero-to-hero tutorial end to end', c: '',
            how: [
              'Do the official tutorial: documentation.ubuntu.com/ops → Tutorial → "From zero to hero: write your first Kubernetes charm". Install charmcraft with `sudo snap install charmcraft --classic`.'
            ]
          },
          {
            min: 120, t: 'Adapt it to your own cvapi image with a threshold config option', c: '',
            how: [
              '`mkdir ~/projects/reviews-api-k8s && cd ~/projects/reviews-api-k8s && charmcraft init --profile kubernetes`.',
              'In charmcraft.yaml declare a container "api" with an oci-image resource (your reviews-api image) and a config option `threshold` (float, default 0).',
              'In src/charm.py, on pebble-ready and config-changed, set a Pebble layer that runs uvicorn with REVIEW_THRESHOLD from config.',
              'Deploy: `charmcraft pack && juju deploy ./reviews-api-k8s_*.charm --resource api-image=reviews-api:0.2.0` then `juju config reviews-api-k8s threshold=0.4`.'
            ]
          },
          {
            min: 60, t: 'Add 3 unit tests with ops.testing', c: '',
            how: [
              'tests/unit/test_charm.py with ops.testing: one test that pebble-ready produces the right layer, one that config-changed updates REVIEW_THRESHOLD, one that a bad value sets BlockedStatus.'
            ]
          },
          {
            min: 30, t: 'Publish the repo and mention it in your cover letter', c: '',
            how: ['`gh repo create reviews-api-k8s --public --source . --push`. README: what it does, juju deploy example, test command.']
          }
        ]
      },
      videos: [{ l: 'Write a Kubernetes charm', q: 'write your first kubernetes charm ops canonical' }],
      docs: [
        {
          t: 'Ops tutorial: zero to hero',
          u: 'https://documentation.ubuntu.com/ops/latest/tutorial/from-zero-to-hero-write-your-first-kubernetes-charm/'
        },
        { t: 'Charmcraft', u: 'https://documentation.ubuntu.com/charmcraft/' }
      ]
    },
    {
      id: 'j3', title: "Charmed Kubeflow architecture & the team's work", xp: 80, min: 25,
      body: `<p>Charmed Kubeflow is a <b>bundle</b> of ~30 charms (kfp-api, katib-controller, kserve-controller, istio, dex-auth, oidc-gatekeeper, jupyter-ui...) integrated by Juju. Work you might do:</p>
<ul><li>Upgrade a charm to a new upstream Kubeflow release; fix breaking changes.</li><li>Add an integration (e.g. MLflow ↔ Kubeflow, or COS for metrics).</li>
<li>Rocks: rebuild upstream images on Ubuntu with Rockcraft for security.</li><li>Write integration tests deploying the bundle on MicroK8s / EKS / AKS in CI.</li><li>Fix GitHub issues reported by users.</li></ul>
<div class="callout job">Before applying: open <a href="https://github.com/canonical/bundle-kubeflow" target="_blank">canonical/bundle-kubeflow</a> and a charm repo like <code>kfp-operators</code>; read 5 recent PRs. In interview: "I saw you're working on X."</div>`,
      steps: [
        {
          t: 'concept', h: 'A bundle is a whole system',
          html: `<p>Charmed Kubeflow is ~30 charms (pipelines API, UI, Katib, KServe, Istio, Dex, OIDC gatekeeper, notebooks…) plus their integrations, described in one <b>bundle</b>. <code>juju deploy kubeflow</code> deploys all of it and wires it together.</p>
<p>Each charm lives in its own repo (e.g. <code>canonical/kfp-operators</code>) with unit and integration tests.</p>`
        },
        {
          t: 'example', h: 'Read a charm repo in 10 minutes',
          code: `git clone https://github.com/canonical/kfp-operators && cd kfp-operators
ls charms/
cat charms/kfp-api/charmcraft.yaml | head -20
grep -n "def _on\\|observe" charms/kfp-api/src/charm.py | head
gh pr list --limit 5 --state merged`,
          note: 'Look for: which events are observed, which relations exist, how tests are organised (tox.ini), and what recent PRs changed. That is your interview material.'
        },
        {
          t: 'predict',
          q: 'Upstream Kubeflow releases 1.10 and renames an environment variable used by kfp-api. What breaks first if nobody updates the charm?',
          a: "The charm still renders the old variable into the Pebble layer, so the new image ignores it and the service misbehaves. The team's work is exactly this: bump images, adapt the charm, and catch it with integration tests before users do."
        },
        {
          t: 'check', q: 'Why do Canonical teams rebuild upstream images as "rocks"?',
          o: [
            'To ship them on an Ubuntu base with security maintenance',
            'To make them smaller than any other image on Docker Hub',
            "Because Docker images can't run on Kubernetes",
            'To remove all dependencies'
          ],
          a: 0,
          e: 'Rocks (built with Rockcraft) give a consistent, patched Ubuntu base and a predictable security update path.'
        },
        {
          t: 'key',
          items: [
            'Charmed Kubeflow = a bundle of charms + integrations.',
            'Daily work: upgrades to new upstream releases, integrations (MLflow, COS), rocks, CI integration tests, user issues.',
            'Read real PRs before the interview and mention them.'
          ]
        },
        { t: 'mistake', items: [['Only reading docs', 'Read code and merged PRs: that shows how the team actually works.']] }
      ],
      quiz: [
        {
          q: 'A Juju bundle is…',
          o: [
            'a tarball of container images for offline install',
            'a set of charms + their integrations deployed together',
            'a Helm chart converted into Juju format',
            'a Kubernetes namespace with its quotas'
          ],
          a: 1, e: 'Bundle.'
        },
        {
          q: 'A new Kubeflow version is out. What is most of the work for the charm team?',
          o: [
            'Rewriting the changed parts of Kubeflow as Python code',
            'Designing a new logo',
            'New images, changed config and tests of everything together',
            'Waiting for users to report bugs'
          ], a: 2,
          e: 'Follow upstream, adapt the charms, and prove with integration tests that the parts still work together.'
        },
        {
          q: 'Where can you see how the team really works before an interview?',
          o: [
            'In the release notes on the product page',
            'In merged pull requests and their reviews',
            'In the source code of Ubuntu',
            'On the login page of Kubeflow'
          ], a: 1,
          e: 'Reviews show what they care about: tests, small changes, clear messages.'
        },
        {
          q: 'Why test the bundle on a real cluster and not only with unit tests?',
          o: [
            'Unit tests are not allowed in CI',
            'Unit tests cannot check any charm code',
            'To use more credits',
            'Charms can work alone and still fail together'
          ], a: 3,
          e: 'Relations, permissions and versions only meet each other in a real deployment.'
        }
      ],
      lab: {
        title: 'Repo reconnaissance', where: 'github',
        steps: [
          {
            min: 45, t: 'Read 5 recent merged PRs in canonical Kubeflow repos; note 3 things you learned', c: '',
            how: [
              'Open github.com/canonical/kubeflow-dashboard-operator and github.com/canonical/mlflow-operator → Pull requests → Closed → merged.',
              "For 5 PRs note: what changed, how it was tested, what reviewers asked. Write the 3 lessons in this lesson's Notes."
            ]
          }
        ]
      },
      videos: [{ l: 'Charmed Kubeflow overview', q: 'charmed kubeflow overview canonical' }],
      docs: [
        { t: 'bundle-kubeflow on GitHub', u: 'https://github.com/canonical/bundle-kubeflow' },
        { t: 'Charmed Kubeflow docs', u: 'https://documentation.ubuntu.com/charmed-kubeflow' }
      ]
    }
  ],
  boss: [
    { q: 'Charms are written in…', o: ['Go (controller)', 'Python (ops)', 'Bash scripts', 'YAML only'], a: 1, e: 'Python ops framework.' },
    { q: 'Pack a charm:', o: ['snapcraft', 'charmcraft pack', 'helm package', 'docker build'], a: 1, e: 'charmcraft pack.' },
    {
      q: 'juju deploy mysql-k8s --trust — --trust gives…',
      o: ['access to a GPU on the node', 'cluster permissions the charm needs', 'a free commercial license', 'TLS certificates signed by Canonical'],
      a: 1, e: 'Extra K8s RBAC for the charm.'
    },
    {
      q: '<code>juju config</code> changes an option. What reaches the charm?',
      o: ['A new container image', 'An email to the author', 'A config-changed event', 'A kubectl patch'], a: 2,
      e: 'The charm reads the new values and reconciles.'
    },
    {
      q: 'Which tool builds which package?',
      o: [
        'Snapcraft builds charms',
        'Rockcraft builds container images',
        'Charmcraft builds .deb and .rpm files',
        'Rockcraft builds snaps'
      ], a: 1,
      e: 'Snapcraft makes snaps, Charmcraft makes charms, Rockcraft makes rocks: container images with an Ubuntu base.'
    },
    {
      q: 'A unit shows <code>blocked</code>. Who has to act?',
      o: ['Juju, by itself', 'The scheduler', 'Nobody, it is finished', 'A human'], a: 3,
      e: '<code>waiting</code> solves itself, <code>blocked</code> does not. Read the message next to it.'
    }
  ]
};
