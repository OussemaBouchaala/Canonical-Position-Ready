// Kubernetes in production: ingress, Helm, autoscaling, RBAC, observability, operators.
export default {
  id: 'k8s2', icon: '🚀', title: 'Kubernetes in Production', req: 'Distributed systems: observability, identity, tracing · Helm · GPUs',
  intro: 'What separates a tutorial-follower from an engineer: Ingress, Helm, RBAC, resources & GPUs, observability, and operators.',
  lessons: [
    {
      id: 'a1', title: 'Ingress & exposing HTTP services', xp: 80, min: 25, diagram: 'ingress',
      body: `<p>One entrypoint, many services, routed by host/path:</p>
<pre>apiVersion: networking.k8s.io/v1
kind: Ingress
metadata: { name: main }
spec:
  rules:
  - host: cv.local
    http:
      paths:
      - path: /api
        pathType: Prefix
        backend: { service: { name: cvapi, port: { number: 80 } } }</pre>
<pre>microk8s enable ingress      # nginx ingress controller</pre>
<p>An Ingress object does nothing alone; an <b>Ingress controller</b> (nginx, traefik) reads it and configures the proxy. Same pattern again: a controller reconciling an object.</p>`,
      steps: [
        {
          t: 'concept', h: 'One door for many services', d: 'ingress',
          html: `<p>Without Ingress, each public service needs its own LoadBalancer IP. With Ingress, one entrypoint routes by <b>host</b> (<code>api.cv.local</code>) or <b>path</b> (<code>/api</code>, <code>/ui</code>) to different Services, and can terminate TLS.</p>
<div class="analogy">🏨 <b>Analogy:</b> a hotel reception. One entrance; the receptionist sends you to room 101 or 202 depending on your booking.</div>`
        },
        {
          t: 'example', h: 'Route two paths and test with curl',
          code: `microk8s enable ingress
kubectl apply -f - <<'EOF'
apiVersion: networking.k8s.io/v1
kind: Ingress
metadata: { name: main }
spec:
  rules:
  - host: cv.local
    http:
      paths:
      - { path: /api, pathType: Prefix, backend: { service: { name: cvapi, port: { number: 80 } } } }
      - { path: /,    pathType: Prefix, backend: { service: { name: ui,    port: { number: 80 } } } }
EOF
curl -s -H 'Host: cv.local' http://127.0.0.1/api/health`,
          out: '{"ok":true}'
        },
        {
          t: 'predict',
          q: 'You request <code>http://127.0.0.1/api/health</code> without the Host header. What happens?',
          a: "You get a 404 from the ingress controller's default backend. The rule only matches host cv.local. Add the header, add cv.local to /etc/hosts, or write a rule without a host."
        },
        {
          t: 'check', q: 'Which piece actually receives the HTTP traffic?',
          o: ['The ingress controller pods (e.g. nginx)', 'The Ingress object', 'etcd', 'The kubelet'],
          a: 0,
          e: 'The Ingress object is only configuration. The controller watches it and configures its proxy.'
        },
        {
          t: 'key',
          items: [
            'Ingress = HTTP routing rules (host/path) + optional TLS.',
            'It needs an ingress controller running in the cluster.',
            'Ingress → Service → Pods.'
          ]
        },
        {
          t: 'mistake',
          items: [
            ['Creating an Ingress on a cluster without a controller', 'microk8s enable ingress (or install one) first.'],
            ['Wrong pathType', 'Prefix matches /api/anything; Exact matches only /api.']
          ]
        }
      ],
      quiz: [
        {
          q: 'You create an Ingress but nothing routes. Likely?',
          o: [
            'no ingress controller installed',
            'too many pods behind the Service',
            'a wrong label on the namespace',
            'etcd rejected the Ingress object'
          ],
          a: 0, e: 'Enable one: microk8s enable ingress.'
        }
      ],
      lab: {
        title: 'Route /api to your service', where: 'cluster', note: 'Needs the reviews-api Service from k5 (default namespace).',
        steps: [
          {
            t: 'Enable ingress and apply the manifest', c: 'microk8s enable ingress && kubectl apply -f ingress.yaml',
            how: [
              'Write {dir}/ingress.yaml:',
              {
                file: 'ingress.yaml',
                code: `apiVersion: networking.k8s.io/v1
kind: Ingress
metadata:
  name: main
  annotations: { nginx.ingress.kubernetes.io/rewrite-target: /$2 }
spec:
  ingressClassName: public
  rules:
  - host: reviews.local
    http:
      paths:
      - path: /api(/|$)(.*)
        pathType: ImplementationSpecific
        backend: { service: { name: reviews-api, port: { number: 80 } } }`
              },
              'The rewrite turns /api/health into /health for your app.'
            ]
          },
          {
            t: 'Add cv.local to hosts and curl',
            c: 'echo "127.0.0.1 reviews.local" | sudo tee -a /etc/hosts && curl http://reviews.local/api/health',
            see: '{"status":"ok"}'
          }
        ]
      },
      videos: [{ l: 'Ingress explained', q: 'kubernetes ingress explained nginx ingress controller' }],
      docs: [{ t: 'Ingress', u: 'https://kubernetes.io/docs/concepts/services-networking/ingress/' }]
    },
    {
      id: 'a2', title: 'Helm: packaging Kubernetes apps', xp: 100, min: 35, diagram: 'helm',
      body: `<p>Copy-pasting YAML for dev/staging/prod doesn't scale. <b>Helm</b> = templates + values.</p>
<pre>helm create cvapi        # scaffolds a chart
cvapi/
  Chart.yaml
  values.yaml           # replicaCount: 2, image.tag: 0.1.0
  templates/deployment.yaml   # replicas: {{ .Values.replicaCount }}

helm install cv ./cvapi --set image.tag=0.2.0
helm upgrade cv ./cvapi -f values-prod.yaml
helm rollback cv 1
helm template ./cvapi   # render YAML without installing (great for learning)</pre>
<div class="callout job">🎯 Canonical's own answer to "packaging + day-2 operations" is <b>charms</b> (next tracks). Know Helm well, then be able to say: "Helm handles install-time templating; charms also handle day-2: config changes, relations, upgrades, backups." That shows product understanding.</div>`,
      steps: [
        {
          t: 'concept', h: 'Templates + values = YAML', d: 'helm',
          html: `<p>A Helm <b>chart</b> is a folder of YAML templates with placeholders like <code>{{ .Values.replicaCount }}</code>. <b>values.yaml</b> holds the defaults; each environment overrides a few of them.</p>
<p>A <b>release</b> is one installed copy of a chart, with numbered revisions you can roll back to.</p>`
        },
        {
          t: 'example', h: 'See exactly what Helm will apply',
          code: `helm create cvapi
helm template demo ./cvapi --set replicaCount=3 --set image.tag=0.2.0 | grep -E "replicas|image:"`,
          out: `  replicas: 3
          image: "nginx:0.2.0"`,
          note: 'helm template renders locally, without touching the cluster. Great for learning and for reviewing changes in a PR.'
        },
        {
          t: 'example', h: 'Upgrade and roll back a release',
          code: `helm install cv ./cvapi
helm upgrade cv ./cvapi --set image.tag=0.3.0
helm history cv
helm rollback cv 1`,
          out: `REVISION  STATUS      DESCRIPTION
1         superseded  Install complete
2         deployed    Upgrade complete
Rollback was a success! Happy Helming!`
        },
        {
          t: 'predict',
          q: 'values.yaml says <code>replicaCount: 2</code>, values-prod.yaml says <code>replicaCount: 5</code>, and you run <code>helm upgrade cv ./cvapi -f values-prod.yaml --set replicaCount=3</code>. How many replicas?',
          a: '3. Priority goes defaults < -f files (in order) < --set. The last and most specific wins.'
        },
        {
          t: 'check', q: 'What does Helm NOT do that a Juju charm does?',
          o: [
            'React to events after install (config changes, relations, upgrades logic)',
            'Template YAML',
            'Roll back a release',
            'Install several resources at once'
          ],
          a: 0,
          e: 'Helm renders and applies YAML at install/upgrade time. A charm is a running operator handling day-2 operations.'
        },
        {
          t: 'key',
          items: [
            'Chart = templates; values = parameters; release = installed instance with revisions.',
            'helm template to preview, helm upgrade/rollback to change.',
            'Value priority: defaults < -f files < --set.'
          ]
        },
        {
          t: 'mistake',
          items: [
            ['Copying the whole chart per environment', 'Keep one chart and a small values file per environment.'],
            ['Editing resources with kubectl after helm install', 'The next helm upgrade overwrites them; change the chart/values instead.']
          ]
        }
      ],
      quiz: [
        {
          q: 'helm template does…',
          o: ['installs the chart into the cluster', 'renders the YAML locally', "deletes the release's resources", 'uploads the chart to a registry'],
          a: 1, e: 'Rendering only.'
        },
        {
          q: 'Where do environment differences go?', o: ['separate charts', 'values files', 'image', 'etcd'], a: 1,
          e: 'values-dev.yaml, values-prod.yaml.'
        }
      ],
      lab: {
        title: 'Helm chart for your CV API', where: 'reviews',
        setup: `cd {reviews}
git switch main && git pull
source venv/bin/activate
git switch -c deploy/helm
mkdir -p deploy && cd deploy`,
        steps: [
          {
            min: 40, t: 'helm create and adapt to your image + probes', c: 'helm version || sudo snap install helm --classic; helm create reviews-api',
            how: [
              'In deploy/reviews-api/values.yaml set: `image.repository: reviews-api`, `image.tag: 0.2.0`, `image.pullPolicy: Never`, `service.port: 80`.',
              'In templates/deployment.yaml set containerPort to 8000 and the probes to /health (liveness) and /ready (readiness).',
              'Check what it renders: `helm template rv ./reviews-api | less`.'
            ]
          },
          {
            min: 15, t: 'Install with 2 replicas, upgrade to 4',
            c: 'helm install rv ./reviews-api --set replicaCount=2 && helm upgrade rv ./reviews-api --set replicaCount=4 && kubectl get pods -l app.kubernetes.io/instance=rv',
            how: ['`helm history rv` shows both revisions; `helm rollback rv 1` goes back.'], see: '4 pods Running'
          }
        ]
      },
      videos: [{ l: 'Helm tutorial', q: 'helm chart tutorial beginners' }],
      docs: [{ t: 'Helm docs', u: 'https://helm.sh/docs/' }]
    },
    {
      id: 'a3', title: 'Resources, autoscaling & GPUs for ML', xp: 100, min: 30, missions: ['pending', 'oom'],
      body: `<pre>resources:
  requests: { cpu: "500m", memory: "1Gi" }   # scheduler reserves this
  limits:   { cpu: "2",    memory: "2Gi", nvidia.com/gpu: 1 }</pre>
<ul><li><b>requests</b> = used for scheduling (guaranteed). <b>limits</b> = hard cap (memory over limit → OOMKilled).</li>
<li><b>HPA</b>: <code>kubectl autoscale deployment cvapi --min=2 --max=10 --cpu-percent=70</code> (needs metrics-server: <code>microk8s enable metrics-server</code>).</li>
<li><b>GPUs</b>: <code>microk8s enable gpu</code> (NVIDIA operator); pods request <code>nvidia.com/gpu: 1</code>.</li>
<li><b>Jobs / CronJobs</b>: run-to-completion work: batch inference, nightly retraining.</li></ul>
<div class="callout job">🎯 The Kubeflow team targets "GPU-accelerated bare-metal". Explaining requests vs limits and GPU scheduling, using your YOLO training experience, is a strong interview moment.</div>`,
      steps: [
        {
          t: 'concept', h: 'Requests vs limits', d: 'reqLimits',
          html: `<p><b>requests</b>: what the scheduler <i>reserves</i> for the pod on a node. <b>limits</b>: the hard cap the kernel (cgroups) enforces.</p>
<ul><li>CPU over the limit → the container is <b>throttled</b> (slower).</li><li>Memory over the limit → the container is <b>OOMKilled</b>.</li></ul>
<p><code>500m</code> CPU = half a core. <code>1Gi</code> = 1024 MiB.</p>`
        },
        {
          t: 'example', h: 'Spot an OOMKill',
          code: `kubectl get pod trainer-0
kubectl describe pod trainer-0 | grep -A3 "Last State"`,
          out: `NAME        READY  STATUS    RESTARTS
trainer-0   0/1    OOMKilled 3
    Last State:  Terminated
      Reason:    OOMKilled
      Exit Code: 137`,
          note: 'Exit code 137 = 128 + 9 (SIGKILL). Raise limits.memory or reduce batch size.'
        },
        {
          t: 'concept', h: 'Horizontal Pod Autoscaler', d: 'hpa',
          html: `<p>The HPA is another control loop: every 15 s it reads metrics (CPU %, or custom ones like requests/s) and adjusts <code>replicas</code> between <code>min</code> and <code>max</code> to reach a target.</p>
<p>CPU % is measured against <b>requests</b>, so an HPA without requests can't work.</p>`
        },
        {
          t: 'predict',
          q: 'Target CPU is 70%. 2 pods run at 140% of their requests on average. Roughly how many replicas will the HPA want?',
          a: '4. desired = ceil(current replicas × current / target) = ceil(2 × 140 / 70) = 4.'
        },
        {
          t: 'check', q: 'A pod requests <code>nvidia.com/gpu: 1</code>. No node has a free GPU. Status?',
          o: ['Pending', 'Running on CPU instead', 'CrashLoopBackOff', 'OOMKilled'], a: 0,
          e: 'GPUs are scheduled like any resource; with none free the pod waits in Pending.'
        },
        {
          t: 'key',
          items: [
            'requests = scheduling reservation; limits = enforced cap.',
            'CPU over limit = throttled; memory over limit = OOMKilled (exit 137).',
            'HPA scales replicas from metrics; needs requests and metrics-server.',
            'Jobs/CronJobs for batch work like nightly retraining.'
          ]
        },
        {
          t: 'mistake',
          items: [
            ['No requests at all', "The scheduler packs pods blindly and HPA can't compute utilisation."],
            ['memory limit = request for spiky ML loads without headroom', 'Profile real peak memory first (e.g. first epoch) and add margin.']
          ]
        }
      ],
      quiz: [
        { q: 'Scheduler uses ___ to place pods', o: ['limits', 'requests', 'labels only', 'image size'], a: 1, e: 'Requests.' },
        { q: 'Nightly retraining should be a…', o: ['Deployment', 'CronJob', 'Service', 'DaemonSet'], a: 1, e: 'CronJob creates Jobs on a schedule.' }
      ],
      lab: {
        title: 'Autoscale', where: 'cluster',
        steps: [
          {
            min: 25, t: 'Enable metrics-server, add requests, create HPA',
            c: 'microk8s enable metrics-server && kubectl set resources deploy/reviews-api --requests=cpu=100m,memory=256Mi && kubectl autoscale deployment reviews-api --min=2 --max=6 --cpu-percent=50',
            how: ['The HPA computes % of the CPU request, so requests must be set first.']
          },
          {
            min: 15, t: 'Generate load and watch', c: 'kubectl get hpa -w',
            how: [
              'In a second terminal, send load from inside the cluster:',
              {
                code: `kubectl run load --rm -it --image=busybox -- sh -c 'while true; do wget -q -O- --post-data "{\\"text\\":\\"great\\"}" --header "Content-Type: application/json" http://reviews-api/predict >/dev/null; done'`
              },
              'Watch TARGETS climb and REPLICAS grow; stop the load with Ctrl+C and watch them shrink after ~5 minutes.'
            ],
            see: 'REPLICAS going from 2 up to 6.'
          }
        ]
      },
      videos: [
        { l: 'Requests & limits', q: 'kubernetes requests limits explained' },
        { l: 'GPUs in Kubernetes', q: 'kubernetes gpu nvidia operator tutorial' }
      ],
      docs: [
        { t: 'Resource management', u: 'https://kubernetes.io/docs/concepts/configuration/manage-resources-containers/' },
        { t: 'Jobs', u: 'https://kubernetes.io/docs/concepts/workloads/controllers/job/' }
      ]
    },
    {
      id: 'a4', title: 'RBAC & identity', xp: 80, min: 25, missions: ['rbac'],
      body: `<p>Who can do what? <b>ServiceAccount</b> (identity of a pod) + <b>Role</b> (allowed verbs on resources) + <b>RoleBinding</b> (glue).</p>
<pre>kind: Role
metadata: { name: pod-reader, namespace: dev }
rules:
- apiGroups: [""]
  resources: ["pods"]
  verbs: ["get","list","watch"]
---
kind: RoleBinding
subjects: [{ kind: ServiceAccount, name: trainer, namespace: dev }]
roleRef: { kind: Role, name: pod-reader, apiGroup: rbac.authorization.k8s.io }</pre>
<pre>kubectl auth can-i list pods --as=system:serviceaccount:dev:trainer -n dev</pre>
<p>Kubeflow uses this heavily (each user profile = namespace + RBAC), plus Dex/OIDC for login: the "identity" in the job description.</p>`,
      steps: [
        {
          t: 'concept', h: 'Who, what, where', d: 'rbac',
          html: `<p>RBAC answers "can <b>this identity</b> do <b>this verb</b> on <b>this resource</b> in <b>this namespace</b>?"</p>
<ul><li><b>Subject</b>: a user, group or ServiceAccount (the identity of a pod).</li><li><b>Role</b> / ClusterRole: a list of allowed verbs on resources.</li><li><b>RoleBinding</b> / ClusterRoleBinding: gives a role to subjects.</li></ul>
<p>Everything is denied unless a binding allows it.</p>`
        },
        {
          t: 'example', h: 'Test permissions before you hit them',
          code: `kubectl create serviceaccount trainer -n dev
kubectl auth can-i list pods -n dev --as=system:serviceaccount:dev:trainer
kubectl create role pod-reader -n dev --verb=get,list,watch --resource=pods
kubectl create rolebinding trainer-reads -n dev --role=pod-reader --serviceaccount=dev:trainer
kubectl auth can-i list pods -n dev --as=system:serviceaccount:dev:trainer
kubectl auth can-i delete pods -n dev --as=system:serviceaccount:dev:trainer`,
          out: `no
yes
no`
        },
        {
          t: 'predict',
          q: 'The trainer pod now needs to read pods in namespace "prod" too. Does the existing RoleBinding in "dev" allow it?',
          a: 'No. Role and RoleBinding are namespaced. Create the Role + RoleBinding in prod too, or use a ClusterRole bound with a RoleBinding in each namespace that needs it.'
        },
        {
          t: 'check',
          q: 'Your charm needs to create resources cluster-wide. Which Juju flag grants the extra permissions?',
          o: ['--trust', '--force', '--classic', '--admin'], a: 0,
          e: "juju deploy … --trust lets the charm's ServiceAccount get the cluster permissions it declares."
        },
        {
          t: 'key',
          items: [
            'RBAC = subject + role (verbs on resources) + binding.',
            'Default deny; grant the least needed.',
            'kubectl auth can-i … --as=… to test.',
            'Kubeflow: one profile = one namespace with RBAC, users log in through Dex/OIDC.'
          ]
        },
        {
          t: 'mistake',
          items: [
            ['Binding cluster-admin to make an error go away', 'Find the exact verb/resource in the error and grant only that.'],
            ['Using the default ServiceAccount for everything', 'Give each workload its own ServiceAccount.']
          ]
        }
      ],
      quiz: [
        {
          q: 'Role is namespaced; cluster-wide equivalent is…', o: ['GlobalRole', 'ClusterRole', 'AdminRole', 'NodeRole'], a: 1,
          e: 'ClusterRole + ClusterRoleBinding.'
        }
      ],
      lab: {
        title: 'Least privilege', where: 'cluster',
        steps: [
          {
            min: 20, t: 'Create SA, Role, RoleBinding and test with auth can-i', c: '',
            how: [
              'Write {dir}/rbac.yaml: a ServiceAccount that may only read pods in default:',
              {
                file: 'rbac.yaml',
                code: `apiVersion: v1
kind: ServiceAccount
metadata: { name: reader }
---
apiVersion: rbac.authorization.k8s.io/v1
kind: Role
metadata: { name: pod-reader }
rules:
- apiGroups: [""]
  resources: [pods]
  verbs: [get, list, watch]
---
apiVersion: rbac.authorization.k8s.io/v1
kind: RoleBinding
metadata: { name: reader-reads-pods }
subjects: [{ kind: ServiceAccount, name: reader, namespace: default }]
roleRef: { kind: Role, name: pod-reader, apiGroup: rbac.authorization.k8s.io }`
              },
              '`kubectl apply -f rbac.yaml`, then test:',
              {
                code: `kubectl auth can-i list pods --as=system:serviceaccount:default:reader
kubectl auth can-i delete pods --as=system:serviceaccount:default:reader
kubectl auth can-i list secrets --as=system:serviceaccount:default:reader`
              }
            ],
            see: 'yes, no, no'
          }
        ]
      },
      videos: [{ l: 'RBAC explained', q: 'kubernetes rbac explained serviceaccount role rolebinding' }],
      docs: [{ t: 'RBAC', u: 'https://kubernetes.io/docs/reference/access-authn-authz/rbac/' }]
    },
    {
      id: 'a5', title: 'Observability: metrics, logs, traces', xp: 100, min: 30, diagram: 'observability',
      body: `<p>"Master distributed systems concepts such as observability, identity, tracing" is a direct quote from the job.</p>
<ul><li><b>Metrics</b> (Prometheus): numbers over time: latency p95, requests/s, GPU util.</li>
<li><b>Logs</b> (Loki): what happened, as text; log JSON with request ids.</li>
<li><b>Traces</b> (OpenTelemetry → Tempo): the path of one request across services.</li></ul>
<pre>from prometheus_client import Counter, Histogram, make_asgi_app
INFER = Histogram("inference_seconds", "Model latency")
app.mount("/metrics", make_asgi_app())
@app.post("/predict")
def predict(img):
    with INFER.time():
        return model(img)</pre>
<div class="callout job">🎯 Canonical ships this as <b>COS (Canonical Observability Stack)</b>: Prometheus, Loki, Grafana, Tempo deployed with Juju. Charms integrate with it via relations.</div>`,
      steps: [
        {
          t: 'concept', h: 'Three signals, three questions', d: 'observability',
          html: '<ul><li><b>Metrics</b> answer "is something wrong, and how much?" (p95 latency jumped from 80 ms to 900 ms).</li><li><b>Logs</b> answer "what exactly happened?" (stack trace for request 4f2c).</li><li><b>Traces</b> answer "where did the time go?" (900 ms: 20 ms API, 850 ms waiting for MLflow).</li></ul>'
        },
        {
          t: 'example', h: 'Expose metrics and read them',
          code: `from fastapi import FastAPI
from prometheus_client import Histogram, make_asgi_app
app = FastAPI()
LAT = Histogram("inference_seconds", "Model latency", buckets=[.05, .1, .25, .5, 1, 2])
app.mount("/metrics", make_asgi_app())

@app.post("/predict")
def predict():
    with LAT.time():
        return {"label": "cow"}`,
          out: `$ curl -s localhost:8000/metrics | grep inference_seconds_bucket | head -3
inference_seconds_bucket{le="0.05"} 812.0
inference_seconds_bucket{le="0.1"} 990.0
inference_seconds_bucket{le="0.25"} 1003.0`,
          note: 'Prometheus scrapes this endpoint. In Grafana: histogram_quantile(0.95, rate(inference_seconds_bucket[5m])) draws your p95 latency.'
        },
        {
          t: 'predict',
          q: 'Average latency is 100 ms and looks fine, but users complain. Why look at p95/p99 instead?',
          a: 'Averages hide the slow tail. If 5% of requests take 3 s, the mean can still be ~100 ms while many users wait. Percentiles show what the slowest users experience.'
        },
        {
          t: 'check',
          q: 'Logs say "timeout" in the API, MLflow and the DB. You want to know which one caused it for one request. Use…',
          o: ['A distributed trace with a request id', 'More log lines', 'A CPU metric', 'kubectl top'],
          a: 0,
          e: 'A trace links spans of one request across services and shows where the time was spent.'
        },
        {
          t: 'key',
          items: [
            "Metrics = numbers over time; logs = events as text; traces = one request's path.",
            'Expose /metrics (prometheus_client); log JSON with a request id; trace with OpenTelemetry.',
            "Canonical's COS deploys Prometheus, Loki, Grafana and Tempo with Juju."
          ]
        },
        {
          t: 'mistake',
          items: [
            ['Only watching averages', 'Alert on p95/p99 latency and error rate.'],
            ['print() for logging', 'Use the logging module with structured (JSON) output so Loki can filter fields.']
          ]
        }
      ],
      quiz: [
        { q: '"Which service made this request slow?" needs…', o: ['metrics', 'logs', 'traces', 'configmaps'], a: 2, e: 'Distributed tracing.' },
        {
          q: 'Canonical deploys its observability stack with…', o: ['Helm only', 'Juju (COS)', 'Ansible', 'Terraform only'], a: 1,
          e: 'COS / COS Lite via Juju.'
        }
      ],
      lab: {
        title: 'Instrument your API', where: 'reviews',
        setup: `cd {reviews}
git switch main && git pull
source venv/bin/activate
git switch -c feat/metrics`,
        steps: [
          {
            min: 30, t: 'Add /metrics with a latency Histogram', c: 'venv/bin/pip install prometheus-client',
            how: [
              'In app/api.py:',
              {
                code: `import time
from prometheus_client import Histogram, make_asgi_app

LATENCY = Histogram("predict_seconds", "Time to classify one review")
app.mount("/metrics", make_asgi_app())

# in predict():
start = time.perf_counter()
...
LATENCY.observe(time.perf_counter() - start)`
              },
              'Add prometheus-client to requirements.txt, run the API, call /predict a few times, then `curl localhost:8000/metrics/ | grep predict_seconds`.'
            ],
            see: 'predict_seconds_bucket{le="0.005"} … and predict_seconds_count 3.0'
          },
          {
            min: 25, t: 'Enable MicroK8s observability addon and open Grafana',
            c: 'microk8s enable observability && kubectl -n observability get pods',
            how: [
              'It needs a few GB of RAM; give it 3–5 minutes.',
              'Open Grafana: `kubectl -n observability port-forward svc/kube-prom-stack-grafana 3000:80`, then http://localhost:3000 (admin / prom-operator).'
            ],
            see: 'Grafana dashboards for your node and pods.'
          }
        ]
      },
      videos: [
        { l: 'Prometheus + Grafana on Kubernetes', q: 'prometheus grafana kubernetes tutorial' },
        { l: 'OpenTelemetry intro', q: 'opentelemetry tracing explained python' }
      ],
      docs: [
        { t: 'Canonical Observability Stack', u: 'https://canonical.com/observability' },
        { t: 'prometheus_client', u: 'https://prometheus.github.io/client_python/' }
      ]
    },
    {
      id: 'a6', title: 'Operators & CRDs (the bridge to Juju)', xp: 100, min: 30,
      body: `<p>Kubernetes can be extended with <b>CustomResourceDefinitions</b>: new object kinds like <code>Notebook</code>, <code>InferenceService</code>, <code>Profile</code> (all used by Kubeflow). An <b>operator</b> is a controller that reconciles those custom objects: it encodes human ops knowledge in code.</p>
<pre>kubectl get crd | grep kubeflow
kubectl get notebooks -A</pre>
<div class="analogy">🧑‍🔧 An operator is an SRE who never sleeps: "if the DB primary dies, promote a replica, update the config, notify".</div>
<p>Juju charms are operators too, written in Python with the <code>ops</code> library, and they can manage things <i>outside</i> Kubernetes (VMs, bare metal) and integrate with each other.</p>`,
      steps: [
        {
          t: 'concept', h: 'Teach Kubernetes a new word',
          html: `<p>A <b>CustomResourceDefinition</b> adds a new object type to the API, e.g. <code>kind: Notebook</code>. Now <code>kubectl get notebooks</code> works, and the object is stored in etcd like any other.</p>
<p>But a CRD alone does nothing. It is a form nobody reads yet.</p>`
        },
        {
          t: 'concept', h: 'The operator reads the form', d: 'reconcile',
          html: `<p>An <b>operator</b> is a controller for a custom resource. It watches <code>Notebook</code> objects and reconciles: creates a StatefulSet, a Service, a VirtualService, sets status… exactly like built-in controllers do for Deployments.</p>
<p>It encodes human operational knowledge (backups, upgrades, failover) as code.</p>`
        },
        {
          t: 'example', h: "Explore Kubeflow's custom resources",
          code: `kubectl get crd | grep -E "kubeflow|serving"
kubectl explain notebook.spec | head -6
kubectl get notebooks -A`,
          out: `notebooks.kubeflow.org            2026-10-12T09:14:02Z
profiles.kubeflow.org             2026-10-12T09:14:03Z
inferenceservices.serving.kserve.io 2026-10-12T09:15:40Z
KIND:     Notebook
FIELD:    spec <Object>
NAMESPACE        NAME     AGE
kubeflow-user    eda      3d`
        },
        {
          t: 'predict',
          q: "You delete the operator's Deployment but keep the CRD and a Notebook object. You then edit the Notebook's image. What happens?",
          a: 'The edit is stored in etcd, but nothing changes in the running pods: no controller is watching. Restart the operator and it reconciles the new spec.'
        },
        {
          t: 'check', q: 'How is a Juju charm different from a typical Kubernetes operator?',
          o: [
            'It is written with ops in Python and can manage machines and cross-app integrations, not only K8s objects',
            "It can't run on Kubernetes",
            'It has no reconciliation logic',
            'It is a Helm chart'
          ],
          a: 0,
          e: 'Charms are operators driven by Juju events, can target VMs/bare metal too, and integrate with each other through relations.'
        },
        {
          t: 'key',
          items: [
            'CRD = a new object type; operator = the controller that reconciles it.',
            'Kubeflow is built from CRDs + operators (Notebook, Profile, InferenceService, PipelineRun…).',
            'Juju charms are operators with integrations as a first-class feature.'
          ]
        },
        { t: 'mistake', items: [['Thinking applying a CRD installs the software', 'You also need the operator (controller) running.']] }
      ],
      quiz: [
        {
          q: 'An operator is…',
          o: [
            'a sysadmin job title in a K8s team',
            'a controller reconciling custom resources',
            'a Helm chart with extra hooks',
            'a special node type that runs add-ons'
          ],
          a: 1, e: 'Controller + CRDs + domain knowledge.'
        }
      ],
      lab: {
        title: 'Explore a CRD', where: 'cluster',
        steps: [
          {
            t: 'List CRDs on your cluster and describe one',
            c: 'kubectl get crd && kubectl explain $(kubectl get crd -o name | head -1 | cut -d/ -f2 | cut -d. -f1)',
            how: [
              "After a5 you have the Prometheus operator's CRDs: try `kubectl explain servicemonitor.spec`.",
              'A CRD teaches the API a new kind; an operator watches that kind and acts. Juju charms play the operator role.'
            ]
          }
        ]
      },
      videos: [{ l: 'Kubernetes operators explained', q: 'kubernetes operators explained crd' }],
      docs: [{ t: 'Operator pattern', u: 'https://kubernetes.io/docs/concepts/extend-kubernetes/operator/' }]
    }
  ],
  boss: [
    { q: 'Memory limit exceeded →', o: ['throttled', 'OOMKilled', 'evicted to another region', 'nothing'], a: 1, e: 'Memory is not compressible.' },
    { q: 'Request latency p95 lives in…', o: ['logs', 'metrics', 'secrets', 'etcd'], a: 1, e: 'Prometheus histogram.' },
    { q: 'Kubeflow Notebook kind is a…', o: ['built-in', 'CRD', 'Helm value', 'Juju model'], a: 1, e: 'Custom resource.' },
    {
      q: 'helm rollback cv 1 →',
      o: ['deletes release cv', 'reverts to revision 1', 'renders revision 1 locally', 'upgrades to chart v1'],
      a: 1, e: 'Revision history.'
    }
  ]
};
