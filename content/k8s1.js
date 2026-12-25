// Kubernetes core: from the declarative idea to debugging a broken app.
export default {
  id: 'k8s1', title: 'Kubernetes Core (zero → confident)', req: 'Kubernetes: the #1 gap on your CV',
  intro: 'The biggest gap on your CV. We go slowly, with the simulator in every lesson: read a concept, then type the commands and watch the cluster react.',
  lessons: [
    {
      id: 'k1', title: 'Why Kubernetes? The declarative mindset', xp: 80, min: 25, diagram: 'k8sArch', missions: ['first'],
      body: `<p>Docker runs containers on <b>one</b> machine. In production you have many machines, containers crash, traffic spikes, nodes die. Kubernetes is a system where you <b>declare the desired state</b> ("3 copies of cvapi:0.3, reachable on port 80") and controllers work 24/7 to make reality match.</p>
<div class="analogy"><b>Thermostat analogy:</b> you don't say "heat for 10 minutes". You say "I want 21°C". The thermostat keeps checking and correcting. Kubernetes controllers are thermostats for your apps. This loop is called <b>reconciliation</b>.</div>
<h3>The pieces (see diagram)</h3>
<ul><li><b>kube-apiserver</b>: the single front door. kubectl, controllers and kubelets all talk to it.</li>
<li><b>etcd</b>: database storing the desired state.</li>
<li><b>scheduler</b>: decides which node a new pod goes to.</li>
<li><b>controller-manager</b>: the thermostat loops.</li>
<li><b>kubelet</b> (on each node): actually starts containers via containerd.</li></ul>
<div class="callout job">Juju charms are <i>also</i> reconciliation loops (operators). Understanding this one idea connects Kubernetes, operators, Juju and Charmed Kubeflow.</div>`,
      steps: [
        {
          t: 'concept', h: 'Imperative vs declarative',
          html: `<p><b>Imperative</b>: "start a container, then another, then if one dies start a new one…". You describe <i>steps</i>.</p>
<p><b>Declarative</b>: "there should be 3 copies of cvapi:0.3". You describe the <i>result</i> and the system figures out the steps, now and forever.</p>
<div class="analogy"><b>Analogy:</b> giving a taxi driver turn-by-turn directions vs just saying the address. With the address, the driver handles roadworks and detours by themselves.</div>`
        },
        {
          t: 'concept', h: 'The reconciliation loop', d: 'reconcile',
          html: `<p>Every Kubernetes controller runs the same loop forever:</p>
<ol><li><b>Observe</b> the actual state (2 pods running).</li><li><b>Compare</b> with the desired state (3 pods).</li><li><b>Act</b> to close the gap (create 1 pod).</li></ol>
<p>Nobody "runs" a deployment. You store a wish in etcd, and controllers keep making it true. Juju charms, Kubeflow operators and the Deployment controller all work this way.</p>`
        },
        {
          t: 'example', run: true, h: 'Talk to the API server like kubectl does',
          code: `kubectl get nodes -v=6 2>&1 | grep GET
kubectl get --raw /api/v1/namespaces/default/pods | head -c 120`,
          out: `GET https://127.0.0.1:16443/api/v1/nodes?limit=500 200 OK in 12 milliseconds
{"kind":"PodList","apiVersion":"v1","metadata":{"resourceVersion":"48211"},"items":[]}`,
          note: 'kubectl is just an HTTP client. Every object (pod, deployment, service) is a JSON document behind a REST URL on the API server.'
        },
        {
          t: 'predict',
          q: 'The scheduler process crashes for 5 minutes. Pods that were already running: what happens to them?',
          a: 'They keep running. The scheduler only decides where NEW pods go. Running pods are managed by the kubelet on each node. New pods created during the outage stay Pending until the scheduler is back.'
        },
        {
          t: 'check', q: 'Which component is the only one that reads and writes etcd directly?',
          o: ['kube-apiserver', 'kubelet', 'kube-scheduler', 'kubectl'], a: 0,
          e: 'Everything else talks to the API server, which validates requests and stores them in etcd.'
        },
        {
          t: 'check',
          q: 'You declare replicas: 3 and someone deletes one pod by hand. Who notices and fixes it?',
          o: ['The ReplicaSet controller (in controller-manager)', 'etcd', 'The kubelet on the node where the pod was running', 'Nobody until you re-apply'],
          a: 0,
          e: 'The ReplicaSet controller sees 2 ≠ 3 and creates a pod; the scheduler then picks a node for it.'
        },
        {
          t: 'key',
          items: [
            'Declare what you want; controllers make it true continuously.',
            'API server = front door; etcd = memory; scheduler = placement; kubelet = runs containers on each node.',
            'Observe → compare → act: the loop behind Kubernetes, operators and Juju charms.'
          ]
        },
        {
          t: 'mistake',
          items: [
            ['Thinking kubectl apply "runs" something', 'It only stores the desired state. Controllers do the work afterwards, asynchronously.'],
            ['Fixing pods by hand in production', 'Change the declaration (YAML) instead; manual fixes get reconciled away.']
          ]
        }
      ],
      quiz: [
        {
          q: 'Kubernetes is primarily…',
          o: ['imperative: you give step-by-step commands', 'declarative: you describe desired state', 'a container runtime', 'a cloud provider'],
          a: 1, e: 'Desired state + reconciliation.'
        },
        { q: 'Where is the desired state stored?', o: ['kubelet', 'etcd', 'the container', 'Docker Hub'], a: 1, e: 'etcd behind the API server.' },
        {
          q: 'Which component picks the node for a new pod?', o: ['kubelet', 'kube-proxy', 'kube-scheduler', 'controller-manager'], a: 2,
          e: 'The scheduler.'
        },
        {
          q: 'kubectl talks to…', o: ['each node directly', 'etcd directly', 'the kube-apiserver', 'Docker'], a: 2,
          e: 'Everything goes through the API server.'
        }
      ],
      lab: {
        title: 'Install MicroK8s for real', where: 'cluster',
        steps: [
          {
            min: 30, t: 'Install MicroK8s with snap (in your terminal)',
            c: 'microk8s version || sudo snap install microk8s --classic --channel=1.36/stable',
            how: ['If MicroK8s is installed already, this only prints its version.']
          },
          {
            t: 'Add yourself to the group and wait until ready',
            c: 'groups | grep -q microk8s || sudo usermod -aG microk8s $USER; microk8s status --wait-ready',
            how: [
              'If you were just added to the group, log out and back in (or run `newgrp microk8s` in that terminal).',
              'Also own the config folder: `sudo chown -R $USER ~/.kube`.'
            ],
            see: 'microk8s is running, then a list of addons.'
          },
          {
            t: 'Alias kubectl', c: `echo "alias kubectl='microk8s kubectl'" >> ~/.bashrc && source ~/.bashrc`,
            how: ['Alternative without an alias: `sudo snap alias microk8s.kubectl kubectl` (works in every shell and script).'],
            see: 'Typing kubectl version prints a Client and Server version.'
          },
          {
            t: 'See your cluster', c: 'kubectl get nodes -o wide && kubectl get pods -A',
            how: ['One node (your PC) and the system pods (calico, coredns, …).'], see: "Your PC's hostname with STATUS Ready."
          }
        ]
      },
      videos: [
        { l: 'TechWorld with Nana: Kubernetes full course', q: 'techworld with nana kubernetes tutorial for beginners full course' },
        { l: 'Kubernetes explained in 15 minutes', q: 'kubernetes explained 15 minutes architecture' }
      ],
      docs: [
        { t: 'Kubernetes concepts: overview', u: 'https://kubernetes.io/docs/concepts/overview/' },
        { t: 'Kubernetes components', u: 'https://kubernetes.io/docs/concepts/overview/components/' }
      ]
    },
    {
      id: 'k2', title: 'Pods, Deployments & ReplicaSets', xp: 100, min: 35, diagram: 'objects', missions: ['deploy'],
      body: `<p><b>Pod</b> = smallest unit: one (or a few tightly coupled) containers sharing an IP and volumes. Pods are <b>mortal</b>: you never create them by hand in production.</p>
<p><b>Deployment</b> = "keep N pods of this template alive, and update them safely". It creates a <b>ReplicaSet</b> which creates pods.</p>
<pre>apiVersion: apps/v1
kind: Deployment
metadata:
  name: cvapi
spec:
  replicas: 3
  selector:
    matchLabels: { app: cvapi }      # which pods do I own?
  template:                          # pod blueprint
    metadata:
      labels: { app: cvapi }         # must match selector
    spec:
      containers:
      - name: api
        image: ghcr.io/you/cvapi:0.1.0
        ports: [{ containerPort: 8000 }]</pre>
<div class="analogy"><b>Pets vs cattle:</b> pods are cattle with numbers (cvapi-7d9f-x2k), not pets with names. One dies → a replacement appears. Never fall in love with a pod.</div>
<div class="callout tip"><b>Labels</b> are the glue of Kubernetes. Deployments find their pods by label, Services find pods by label. 80% of beginner bugs = label mismatch.</div>
<p>Now go to the <b>Simulator tab</b>: create a deployment, delete a pod and watch it come back.</p>`,
      steps: [
        {
          t: 'concept', h: 'Labels and selectors: how objects find each other', d: 'labels',
          html: `<p>Labels are key/value tags on objects: <code>app: cvapi</code>, <code>tier: api</code>. A <b>selector</b> is a query: "all pods where app = cvapi".</p>
<p>Kubernetes objects are loosely connected <i>only</i> through these queries. A Deployment owns pods whose labels match its selector; a Service sends traffic to pods matching its selector.</p>`
        },
        {
          t: 'example', h: 'Query pods by label',
          code: `kubectl get pods --show-labels
kubectl get pods -l app=cvapi
kubectl label pod cvapi-7d9f-x2k app=debug --overwrite
kubectl get pods -l app=cvapi`,
          out: `NAME             READY  STATUS   LABELS
cvapi-7d9f-x2k   1/1    Running  app=cvapi,pod-template-hash=7d9f
cvapi-7d9f-q8m   1/1    Running  app=cvapi,pod-template-hash=7d9f
...
NAME             READY  STATUS
cvapi-7d9f-q8m   1/1    Running
cvapi-7d9f-z1c   0/1    ContainerCreating`,
          note: 'Relabel a pod and the ReplicaSet no longer counts it, so it creates a replacement. The relabeled pod keeps running, orphaned: a neat trick to debug a live pod without traffic.'
        },
        {
          t: 'concept', h: 'Deployment → ReplicaSet → Pods', d: 'objects',
          html: `<p>You almost never create pods directly. The chain is:</p>
<ul><li><b>Deployment</b>: the pod template + how many + how to update.</li><li><b>ReplicaSet</b>: one per template version; keeps exactly N pods alive.</li><li><b>Pods</b>: the running containers.</li></ul>
<p>Change the image and the Deployment creates a <i>new</i> ReplicaSet, then shifts pods from old to new. That is a rolling update.</p>`
        },
        {
          t: 'predict',
          q: 'Deployment selector is <code>app: cvapi</code> but the template labels say <code>app: cv-api</code>. What does <code>kubectl apply</code> do?',
          a: 'It is rejected: "selector does not match template labels". The API server validates this because such a Deployment could never find its own pods. Typos in labels are the #1 beginner bug.'
        },
        {
          t: 'check',
          q: 'You need a pod that runs once, per node, for log collection. A Deployment is wrong here. What is the right object?',
          o: ['DaemonSet', 'ReplicaSet', 'Service', 'ConfigMap'], a: 0,
          e: 'A DaemonSet runs one pod on every (matching) node: log agents, GPU drivers, node exporters.'
        },
        {
          t: 'key',
          items: [
            'Labels tag objects; selectors query them. They are the glue of Kubernetes.',
            'Deployment manages ReplicaSets, which manage Pods.',
            'Pods are cattle: disposable and replaceable, never hand-edited.'
          ]
        },
        {
          t: 'mistake',
          items: [
            ['Creating bare Pods in production', 'Use a Deployment (or StatefulSet/Job) so something recreates them.'],
            ["Changing a Deployment's selector later", 'Selectors are immutable; choose stable labels like app: name from day one.']
          ]
        }
      ],
      quiz: [
        {
          q: 'You delete a pod managed by a Deployment with replicas: 3. What happens?',
          o: [
            'It is gone until you re-apply the YAML',
            'The ReplicaSet creates a replacement',
            'The whole Deployment is deleted too',
            'The node restarts all its containers'
          ],
          a: 1, e: 'Self-healing: actual (2) ≠ desired (3).'
        },
        {
          q: 'selector.matchLabels must match…',
          o: ['the container image name', 'template.metadata.labels', 'the namespace of the Deployment', 'the hostname label of the node'],
          a: 1, e: 'Otherwise the API rejects the Deployment.'
        },
        { q: 'Smallest deployable unit in Kubernetes?', o: ['Container', 'Pod', 'Node', 'Deployment'], a: 1, e: 'Pod.' },
        {
          q: 'What sits between a Deployment and its pods?',
          o: ['A ReplicaSet', 'A Service', 'A kubelet', 'A Namespace'], a: 0,
          e: 'The Deployment makes one ReplicaSet per version, and that one keeps the number of pods. This is what makes a rollback fast.'
        }
      ],
      yaml: {
        title: 'Fix the Deployment',
        tpl: `apiVersion: [[apps/v1]]
kind: [[Deployment]]
metadata:
  name: cvapi
spec:
  [[replicas]]: 3
  selector:
    matchLabels:
      app: [[cvapi]]
  template:
    metadata:
      labels:
        app: cvapi
    spec:
      [[containers]]:
      - name: api
        image: ghcr.io/you/cvapi:0.1.0`
      },
      lab: {
        title: 'Real cluster: deploy & self-heal', where: 'cluster',
        steps: [
          {
            t: 'Create a deployment', c: 'kubectl create deployment web --image=nginx:1.27 --replicas=3',
            how: ['This uses nginx on purpose: one thing at a time. Your own image comes in k5.'], see: 'deployment.apps/web created'
          },
          {
            t: 'Watch pods (keep this open in a 2nd terminal)', c: 'kubectl get pods -w',
            how: ['Open a **second** terminal for this and leave it running; -w means watch.']
          },
          {
            t: 'Delete one pod, watch it come back', c: 'kubectl delete $(kubectl get pods -l app=web -o name | head -1)',
            how: ['Back in the first terminal. In the second, one pod goes Terminating and a new one appears within seconds.'],
            see: 'Still 3 pods Running, one with a younger AGE.'
          },
          {
            t: 'Export the YAML Kubernetes generated and study it', c: 'cd {dir} && kubectl get deploy web -o yaml > web.yaml',
            how: [
              'Open {dir}/web.yaml. Find replicas, selector.matchLabels, template.metadata.labels and the container image. Everything else Kubernetes filled in for you.'
            ]
          }
        ]
      },
      videos: [{ l: 'Pods vs Deployments vs ReplicaSets', q: 'kubernetes pods deployments replicasets explained' }],
      docs: [
        { t: 'Deployments', u: 'https://kubernetes.io/docs/concepts/workloads/controllers/deployment/' },
        { t: 'Labels & selectors', u: 'https://kubernetes.io/docs/concepts/overview/working-with-objects/labels/' }
      ]
    },
    {
      id: 'k3', title: 'Services: stable networking', xp: 100, min: 30, diagram: 'service', missions: ['expose', 'selector'],
      body: `<p>Pods get new IPs every time they are recreated. A <b>Service</b> gives a stable virtual IP + DNS name and load-balances to all pods matching its <b>selector</b>.</p>
<pre>apiVersion: v1
kind: Service
metadata: { name: cvapi }
spec:
  selector: { app: cvapi }    # ← labels again!
  ports:
  - port: 80                  # what clients call
    targetPort: 8000          # container port
  type: ClusterIP             # default: internal only</pre>
<table class="matrix"><tr><th>Type</th><th>Reachable from</th><th>Use</th></tr>
<tr><td>ClusterIP</td><td>inside cluster</td><td>service-to-service (api → mlflow)</td></tr>
<tr><td>NodePort</td><td>nodeIP:30000-32767</td><td>quick testing</td></tr>
<tr><td>LoadBalancer</td><td>external IP (cloud / MetalLB)</td><td>production entrypoint</td></tr></table>
<p>Inside the cluster, DNS name is <code>cvapi.&lt;namespace&gt;.svc.cluster.local</code>, or just <code>cvapi</code> from the same namespace.</p>
<div class="analogy">A Service is a company switchboard number. Employees (pods) come and go, the number stays the same.</div>`,
      steps: [
        {
          t: 'concept', h: 'Why pods need a Service',
          html: `<p>Every recreated pod gets a new IP. If the frontend called <code>10.1.0.7</code> directly, it would break at the next rollout.</p>
<p>A Service gives one <b>stable</b> virtual IP and DNS name, and spreads requests over whatever pods currently match its selector and are Ready.</p>`
        },
        {
          t: 'concept', h: 'Service DNS names', d: 'dns',
          html: `<p>CoreDNS gives every Service a name:</p>
<ul><li><code>cvapi</code>: from a pod in the same namespace.</li><li><code>cvapi.dev</code>: from another namespace.</li><li><code>cvapi.dev.svc.cluster.local</code>: the fully qualified name.</li></ul>`
        },
        {
          t: 'example', h: 'Call a Service from inside the cluster',
          code: `kubectl run tmp --rm -it --image=curlimages/curl -n dev -- sh
curl -s cvapi/health
curl -s cvapi.dev.svc.cluster.local/health
nslookup cvapi`,
          out: `{"ok":true}
{"ok":true}
Name:    cvapi.dev.svc.cluster.local
Address: 10.152.183.94`,
          note: "The Address is the Service's ClusterIP, not a pod IP. kube-proxy translates it to a healthy pod."
        },
        {
          t: 'predict',
          q: 'You scale cvapi from 3 to 0 replicas. What does <code>curl cvapi/health</code> do now?',
          a: 'It fails (connection refused or timeout). The Service and its DNS name still exist, but no pod is behind it, so there is nowhere to send traffic. <code>kubectl get endpointslices</code> shows no addresses.'
        },
        {
          t: 'check', q: 'MLflow runs in namespace "mlflow", your API in "dev". Which URL works from the API?',
          o: ['http://mlflow.mlflow:5000', 'http://localhost:5000', 'http://mlflow-pod:5000', 'http://10.1.0.5:5000 (the pod IP)'],
          a: 0,
          e: 'service.namespace resolves across namespaces. Pod IPs change; localhost is the API pod itself.'
        },
        {
          t: 'key',
          items: [
            'Services give stable IP + DNS and load-balance to Ready pods matching the selector.',
            'Same namespace: just the service name. Other namespace: name.namespace.',
            'ClusterIP for internal traffic; NodePort/LoadBalancer/Ingress to reach it from outside.'
          ]
        },
        {
          t: 'mistake',
          items: [
            ['Hard-coding pod IPs', 'Always call the Service name.'],
            ['Mixing up port and targetPort', 'port = what clients call on the Service; targetPort = where the container listens.']
          ]
        }
      ],
      quiz: [
        {
          q: 'How does a Service know which pods to send traffic to?', o: ['By pod name', 'By label selector', 'By IP list you write', 'By image'],
          a: 1, e: 'Selector → endpoints.'
        },
        { q: 'Default Service type?', o: ['NodePort', 'LoadBalancer', 'ClusterIP', 'Ingress'], a: 2, e: 'ClusterIP.' },
        {
          q: 'port vs targetPort:',
          o: [
            'the same value, written two ways for compatibility',
            'port = service port clients use; targetPort = container port',
            'port = container port; targetPort = service port clients use',
            'targetPort is the external port opened on every node'
          ],
          a: 1, e: 'Service :80 → container :8000.'
        },
        {
          q: 'A pod is Running but its readiness probe fails. Does the Service send it traffic?',
          o: [
            'Yes, Running is enough',
            'Yes, but only half of it',
            'No, until the probe passes',
            'No, and the pod is deleted'
          ], a: 2,
          e: 'Only Ready pods are marked ready in the EndpointSlice, and that list is what the Service uses.'
        }
      ],
      yaml: {
        title: 'Wire the Service',
        tpl: `apiVersion: v1
kind: [[Service]]
metadata:
  name: cvapi
spec:
  [[selector]]:
    app: cvapi
  ports:
  - port: 80
    [[targetPort]]: 8000
  type: [[ClusterIP]]`
      },
      lab: {
        title: 'Expose and call it', where: 'cluster',
        steps: [
          { t: 'Expose the deployment', c: 'kubectl expose deployment web --port=80 --type=ClusterIP', see: 'service/web exposed' },
          {
            t: 'Call it from a temporary pod', c: 'kubectl run tmp --rm -it --image=busybox -- wget -qO- http://web',
            how: ['--rm deletes the pod afterwards; -it needs your own terminal.', '"web" works as a hostname thanks to cluster DNS.'],
            see: 'The nginx welcome HTML.'
          },
          {
            t: 'See the endpoints (pod IPs behind the service)', c: 'kubectl get endpointslices -l kubernetes.io/service-name=web',
            how: ['These are the pod IPs the Service load-balances to. Delete a pod and run it again: the IPs change, the Service name does not.']
          },
          {
            t: 'Port-forward to your laptop', c: 'kubectl port-forward svc/web 8080:80',
            how: ['It blocks while forwarding: open http://localhost:8080 in the browser, then Ctrl+C.']
          }
        ]
      },
      videos: [{ l: 'Kubernetes Services explained', q: 'kubernetes services clusterip nodeport loadbalancer explained' }],
      docs: [{ t: 'Service', u: 'https://kubernetes.io/docs/concepts/services-networking/service/' }]
    },
    {
      id: 'k4', title: 'Scaling, rolling updates & rollbacks', xp: 100, min: 30, diagram: 'rollout', missions: ['rollout', 'drain'],
      body: `<pre>kubectl scale deployment cvapi --replicas=5
kubectl set image deployment/cvapi api=ghcr.io/you/cvapi:0.2.0
kubectl rollout status deployment/cvapi
kubectl rollout history deployment/cvapi
kubectl rollout undo deployment/cvapi        # back to 0.1.0</pre>
<p>A rolling update creates a <i>new</i> ReplicaSet and shifts pods over gradually. The old ReplicaSet is kept (scaled to 0), which is why <code>undo</code> is instant.</p>
<p><b>Probes</b> make rollouts safe:</p>
<pre>readinessProbe:   # "can I receive traffic?"
  httpGet: { path: /ready, port: 8000 }
livenessProbe:    # "am I stuck? restart me"
  httpGet: { path: /health, port: 8000 }
  initialDelaySeconds: 20   # ML models load slowly!</pre>
<div class="callout tip">ML gotcha: a YOLO model takes seconds to load. Without a readinessProbe, traffic hits a pod that isn't ready → errors during every deploy.</div>`,
      steps: [
        {
          t: 'concept', h: 'A rolling update, frame by frame', d: 'rollout',
          html: `<p><code>maxSurge</code>: how many extra pods may exist during the update. <code>maxUnavailable</code>: how many may be missing. With 1 and 0, Kubernetes adds one new pod, waits until it is <b>Ready</b>, removes one old pod, and repeats.</p>
<p>The key word is Ready: rollouts are only as safe as your readiness probe.</p>`
        },
        {
          t: 'concept', h: 'Readiness vs liveness vs startup probes', d: 'probes',
          html: '<ul><li><b>startupProbe</b>: "has the app finished starting?" Gives slow ML models time before the other probes begin.</li><li><b>readinessProbe</b>: "can I receive traffic right now?" Failing removes the pod from the Service, without restarting it.</li><li><b>livenessProbe</b>: "am I stuck?" Failing restarts the container.</li></ul>'
        },
        {
          t: 'example', h: 'Probes for a model that loads in ~40 s',
          code: `containers:
- name: api
  image: ghcr.io/you/cvapi:0.2.0
  startupProbe:
    httpGet: { path: /health, port: 8000 }
    failureThreshold: 30     # 30 × 2s = up to 60s to start
    periodSeconds: 2
  readinessProbe:
    httpGet: { path: /ready, port: 8000 }
    periodSeconds: 5
  livenessProbe:
    httpGet: { path: /health, port: 8000 }
    periodSeconds: 10`,
          out: `$ kubectl get pods -w
cvapi-6c4b-p2x   0/1   Running   0   10s
cvapi-6c4b-p2x   1/1   Running   0   43s   ← Ready only after the model loaded`
        },
        {
          t: 'predict',
          q: 'You deploy image <code>cvapi:0.3.0</code> that crashes on start. With maxUnavailable: 0, how many old pods are removed?',
          a: 'None. The first new pod never becomes Ready, so Kubernetes never removes an old one. Users keep being served by 0.2.0 while kubectl rollout status hangs. Then you run kubectl rollout undo.'
        },
        {
          t: 'check',
          q: "A pod's /health works but it is overloaded and slow. You want it to stop getting traffic for a moment, not restart. Which probe should fail?",
          o: ['readinessProbe', 'livenessProbe', 'startupProbe', 'None, scale down'], a: 0,
          e: 'Readiness failure removes it from Service endpoints; liveness failure would restart it and lose the loaded model.'
        },
        {
          t: 'key',
          items: [
            'Rolling updates replace pods gradually; Ready gates each step.',
            'startup = slow boot, readiness = traffic on/off, liveness = restart if stuck.',
            'rollout undo is instant because the old ReplicaSet is kept.'
          ]
        },
        {
          t: 'mistake',
          items: [
            ['Liveness probe pointing at a slow endpoint', 'Keep /health cheap; heavy checks belong in readiness.'],
            ['No probes on ML services', "Without readiness, traffic hits pods whose model isn't loaded yet: errors on every deploy."]
          ]
        }
      ],
      quiz: [
        {
          q: 'Pod is running but model still loading. Which probe should fail?', o: ['liveness', 'readiness', 'startup of node', 'none'], a: 1,
          e: 'Not ready → no traffic, but no restart.'
        },
        {
          q: 'Why is rollout undo fast?',
          o: [
            'images are cached on every node',
            'the old ReplicaSet still exists',
            'etcd restores a nightly backup',
            'kubectl keeps the old YAML locally'
          ],
          a: 1, e: 'It just scales the old RS back up.'
        },
        {
          q: 'With <code>maxSurge: 1</code> and <code>maxUnavailable: 0</code>, how does an update of 3 pods go?',
          o: [
            'All old pods stop, then the new ones start',
            'One new pod starts, then one old one stops',
            'Three new pods start at the same time',
            'Old pods are changed in place'
          ], a: 1,
          e: 'There are at most 4 pods and always at least 3 available: slower, but without a gap.'
        },
        {
          q: 'The liveness probe checks the database. The database goes down for 5 minutes. What happens?',
          o: [
            'Kubernetes restarts the database',
            'Traffic moves to another cluster',
            'The pods wait calmly',
            'All pods get restarted for nothing'
          ], a: 3,
          e: 'Liveness should only test the process itself. Checks of other systems belong in readiness, if anywhere.'
        }
      ],
      yaml: {
        title: 'Update without downtime',
        tpl: `apiVersion: apps/v1
kind: Deployment
metadata:
  name: cvapi
spec:
  replicas: 3
  [[strategy]]:
    type: [[RollingUpdate]]
    rollingUpdate:
      maxSurge: 1
      [[maxUnavailable]]: 0
  selector:
    matchLabels: { app: cvapi }
  template:
    metadata:
      labels: { app: cvapi }
    spec:
      containers:
      - name: api
        image: ghcr.io/you/cvapi:0.2.0
        [[readinessProbe]]:
          [[httpGet]]: { path: /ready, port: 8000 }
        [[livenessProbe]]:
          httpGet: { path: /health, port: 8000 }`
      },
      lab: {
        title: 'Roll forward, roll back', where: 'cluster',
        steps: [
          {
            t: 'Update the image', c: 'kubectl set image deployment/web nginx=nginx:1.27-alpine',
            how: ['nginx is the container name inside the web deployment (kubectl get deploy web -o yaml shows it).']
          },
          { t: 'Watch it', c: 'kubectl rollout status deployment/web', see: 'deployment "web" successfully rolled out' },
          {
            t: 'Break it on purpose (bad tag) and watch pods fail', c: 'kubectl set image deployment/web nginx=nginx:doesnotexist && kubectl get pods',
            how: ['Wait 20 seconds and run `kubectl get pods` again. The old pods keep running: a rolling update never kills the healthy ones first.'],
            see: 'New pods in ErrImagePull / ImagePullBackOff.'
          },
          {
            t: 'Roll back', c: 'kubectl rollout undo deployment/web',
            how: ['Check: `kubectl rollout history deployment/web`.', 'Clean up after k6: `kubectl delete deploy web && kubectl delete svc web`.'],
            see: 'deployment.apps/web rolled back'
          }
        ]
      },
      videos: [
        { l: 'Rolling updates & rollbacks', q: 'kubernetes rolling update rollback tutorial' },
        { l: 'Liveness vs readiness probes', q: 'kubernetes liveness readiness probes explained' }
      ],
      docs: [{ t: 'Probes', u: 'https://kubernetes.io/docs/tasks/configure-pod-container/configure-liveness-readiness-startup-probes/' }]
    },
    {
      id: 'k5', title: 'ConfigMaps, Secrets, Volumes & Namespaces', xp: 100, min: 35, diagram: 'config', missions: ['config', 'crash'],
      body: `<p>Never bake config into images. Inject it:</p>
<pre>kubectl create configmap cvapi-cfg --from-literal=CONF_THRESHOLD=0.4
kubectl create secret generic mlflow-cred --from-literal=PASSWORD=s3cr3t</pre>
<pre>containers:
- name: api
  envFrom:
  - configMapRef: { name: cvapi-cfg }
  - secretRef:    { name: mlflow-cred }
  volumeMounts:
  - { name: models, mountPath: /models }
volumes:
- name: models
  persistentVolumeClaim: { claimName: models-pvc }</pre>
<p><b>PersistentVolumeClaim</b>: "I need 10Gi of disk". The storage class (MicroK8s: <code>microk8s enable hostpath-storage</code>) provides a PersistentVolume.</p>
<p><b>Namespaces</b> = folders for resources (<code>kubeflow</code>, <code>dev</code>, <code>prod</code>). In Juju, each model is a namespace.</p>
<div class="callout">Secrets are only base64-encoded, not encrypted by default. Anyone with read access can decode them.</div>`,
      steps: [
        {
          t: 'concept', h: 'Config outside the image',
          html: `<p>The same image should run in dev and prod. What differs (thresholds, URLs, passwords) is injected at runtime:</p>
<ul><li><b>ConfigMap</b>: non-secret settings, as env vars or files.</li><li><b>Secret</b>: passwords and tokens, same mechanics, stricter access rules.</li></ul>
<p>The <a href="https://12factor.net/config" target="_blank" rel="noopener">twelve-factor</a> rule: config lives in the environment, not in code.</p>`
        },
        {
          t: 'example', h: 'Mount a ConfigMap as a file and see updates',
          code: `kubectl create configmap cvapi-cfg --from-literal=threshold=0.4
# in the pod spec:
#   volumeMounts: [{ name: cfg, mountPath: /etc/cvapi }]
#   volumes: [{ name: cfg, configMap: { name: cvapi-cfg } }]
kubectl exec deploy/cvapi -- cat /etc/cvapi/threshold
kubectl create configmap cvapi-cfg --from-literal=threshold=0.6 -o yaml --dry-run=client | kubectl apply -f -
sleep 60; kubectl exec deploy/cvapi -- cat /etc/cvapi/threshold`,
          out: `0.4
0.6`,
          note: 'Mounted files update by themselves (after up to a minute). Env vars do NOT: they are read once when the container starts, so a restart is needed.'
        },
        {
          t: 'concept', h: 'Storage: PVC asks, PV provides', d: 'config',
          html: `<p>A <b>PersistentVolumeClaim</b> is a request ("10Gi, ReadWriteOnce"). A <b>StorageClass</b> creates a matching <b>PersistentVolume</b> (on MicroK8s: a folder on the node via hostpath-storage; in the cloud: a disk).</p>
<p>The pod only mentions the claim, so the same YAML works on your laptop and on AWS.</p>`
        },
        {
          t: 'predict',
          q: 'You run <code>echo cGFzc3dvcmQ= | base64 -d</code> on a value copied from <code>kubectl get secret -o yaml</code>. What do you get, and what does it teach you?',
          a: 'You get "password". Secrets are base64-encoded, not encrypted. Protect them with RBAC (who can read secrets), encryption at rest, or an external secret store.'
        },
        {
          t: 'check', q: 'You changed a ConfigMap used via envFrom. The app still uses the old value. Why?',
          o: [
            'Env vars are read only when the container starts',
            'The API server caches ConfigMaps for 24 hours',
            'You must also change the Secret',
            'envFrom only works with Secrets'
          ],
          a: 0,
          e: 'Restart the pods (kubectl rollout restart deployment/cvapi) or mount the ConfigMap as a file.'
        },
        {
          t: 'key',
          items: [
            'One image, many environments: inject config with ConfigMaps and Secrets.',
            'Mounted ConfigMaps update live; env vars need a restart.',
            'PVC = request for storage, PV = the actual disk, StorageClass = who creates it.',
            'Namespaces group resources; each Juju model is one.'
          ]
        },
        {
          t: 'mistake',
          items: [
            ['Committing Secret YAML to git', 'Create secrets from the CLI/CI or use sealed/external secrets.'],
            ['Model weights in a ConfigMap', 'ConfigMaps are limited to 1 MiB. Use a PVC or object storage.']
          ]
        }
      ],
      quiz: [
        {
          q: 'Kubernetes Secrets are by default…', o: ['AES encrypted', 'base64 encoded', 'hashed', 'stored outside the cluster'], a: 1,
          e: 'Base64 is encoding, not encryption.'
        },
        {
          q: 'Your model weights (2GB) should be…',
          o: [
            'baked into the container image',
            'in a ConfigMap mounted as a file',
            'on a PersistentVolume or object storage',
            'in a Secret, since weights are private'
          ],
          a: 2, e: 'ConfigMaps max ~1MB; use PVC or S3/MinIO.'
        },
        { q: 'In Juju on Kubernetes, a model maps to…', o: ['a pod', 'a namespace', 'a node', 'a container'], a: 1, e: 'One model = one namespace.' },
        {
          q: 'A pod with a PersistentVolumeClaim is deleted and replaced. What about its data?',
          o: ['Still there: the claim outlives the pod', 'Gone: a claim is deleted together with its pod', 'Copied into the image', 'Moved to etcd'], a: 0,
          e: 'The new pod mounts the same claim. Data in the container itself, or in an emptyDir, would be gone.'
        }
      ],
      yaml: {
        title: 'Settings and a password for a pod',
        tpl: `apiVersion: v1
kind: Pod
metadata:
  name: cvapi
spec:
  containers:
  - name: api
    image: ghcr.io/you/cvapi:0.2.0
    [[envFrom]]:
    - [[configMapRef]]: { name: cvapi-cfg }
    env:
    - name: DB_PASSWORD
      [[valueFrom]]:
        [[secretKeyRef]]: { name: db, key: password }
    [[volumeMounts]]:
    - name: models
      [[mountPath]]: /models
  [[volumes]]:
  - name: models
    [[persistentVolumeClaim]]: { claimName: models }`
      },
      lab: {
        title: 'Config-driven API', where: 'reviews',
        setup: `cd {reviews}
git switch main && git pull
source venv/bin/activate
git switch -c feat/threshold`,
        note: 'From here on you deploy your own reviews-api image, not nginx.',
        steps: [
          {
            min: 15, t: 'Make CONF_THRESHOLD in your API read from env', c: '',
            how: [
              'Your LinearSVC gives a score: above 0 means REAL. Make the cut-off configurable in app/api.py:',
              {
                code: `import os
THRESHOLD = float(os.environ.get("REVIEW_THRESHOLD", "0"))

# in predict():
score = float(model.decision_function([review.text])[0])
return Prediction(label="REAL" if score > THRESHOLD else "FAKE")`
              },
              'Try it: `REVIEW_THRESHOLD=0.5 ../venv/bin/uvicorn api:app` from app/.',
              'Rebuild the image as 0.2.0: `docker build -f Dockerfile.api -t reviews-api:0.2.0 .`, then import it into MicroK8s:',
              { code: 'docker save reviews-api:0.2.0 | microk8s ctr image import -' }
            ]
          },
          {
            min: 15, t: 'Create the configmap and reference it', c: 'kubectl create configmap reviews-cfg --from-literal=REVIEW_THRESHOLD=0.4',
            how: [
              'Write {dir}/reviews.yaml and apply it with `kubectl apply -f reviews.yaml`:',
              {
                file: 'reviews.yaml',
                code: `apiVersion: apps/v1
kind: Deployment
metadata: { name: reviews-api }
spec:
  replicas: 2
  selector: { matchLabels: { app: reviews-api } }
  template:
    metadata: { labels: { app: reviews-api } }
    spec:
      containers:
      - name: api
        image: reviews-api:0.2.0
        imagePullPolicy: Never
        ports: [{ containerPort: 8000 }]
        envFrom: [{ configMapRef: { name: reviews-cfg } }]
        readinessProbe: { httpGet: { path: /ready, port: 8000 } }
        livenessProbe: { httpGet: { path: /health, port: 8000 } }
---
apiVersion: v1
kind: Service
metadata: { name: reviews-api }
spec:
  selector: { app: reviews-api }
  ports: [{ port: 80, targetPort: 8000 }]`
              },
              'imagePullPolicy: Never uses the image you imported instead of pulling it.',
              'Check: `kubectl exec deploy/reviews-api -- env | grep REVIEW`.'
            ],
            see: 'REVIEW_THRESHOLD=0.4'
          },
          {
            min: 15, t: 'Enable storage and create a PVC', c: 'microk8s enable hostpath-storage',
            how: [
              'Then create a claim and check it binds:',
              {
                file: 'pvc.yaml',
                code: `apiVersion: v1
kind: PersistentVolumeClaim
metadata: { name: reviews-data }
spec:
  accessModes: [ReadWriteOnce]
  resources: { requests: { storage: 1Gi } }`
              },
              '`kubectl apply -f pvc.yaml && kubectl get pvc`'
            ],
            see: 'reviews-data Bound'
          },
          {
            t: 'Create a namespace and deploy there',
            c: 'kubectl create ns dev && kubectl -n dev create configmap reviews-cfg --from-literal=REVIEW_THRESHOLD=0.4 && kubectl -n dev apply -f reviews.yaml && kubectl -n dev get all',
            how: ['The same YAML works in any namespace: namespaces are folders for objects.'], see: '2 reviews-api pods Running in dev.'
          }
        ]
      },
      videos: [
        { l: 'ConfigMap & Secret', q: 'kubernetes configmap secret tutorial' },
        { l: 'Persistent volumes', q: 'kubernetes persistent volumes pvc explained' }
      ],
      docs: [
        { t: 'ConfigMaps', u: 'https://kubernetes.io/docs/concepts/configuration/configmap/' },
        { t: 'Persistent Volumes', u: 'https://kubernetes.io/docs/concepts/storage/persistent-volumes/' }
      ]
    },
    {
      id: 'k6', title: 'Debugging like a pro', xp: 100, min: 30, missions: ['debug'],
      body: `<p>The interview killer question: "a pod is not working, what do you do?" Answer with this ladder:</p>
<pre>kubectl get pods                       # STATUS column tells the story
kubectl describe pod &lt;p&gt;               # Events at the bottom!
kubectl logs &lt;p&gt; [-c container] [--previous]
kubectl exec -it &lt;p&gt; -- sh             # look inside
kubectl get events --sort-by=.lastTimestamp
kubectl get endpointslices             # no addresses = selector mismatch</pre>
<table class="matrix"><tr><th>Status</th><th>Usual cause</th></tr>
<tr><td>ImagePullBackOff</td><td>wrong image/tag, private registry without imagePullSecret</td></tr>
<tr><td>CrashLoopBackOff</td><td>app exits: read <code>logs --previous</code></td></tr>
<tr><td>Pending</td><td>no node has enough CPU/RAM/GPU; PVC not bound</td></tr>
<tr><td>OOMKilled</td><td>memory limit too low (common for ML!)</td></tr>
<tr><td>Running but no traffic</td><td>Service selector ≠ pod labels, or readiness failing</td></tr></table>`,
      steps: [
        {
          t: 'concept', h: 'Read the pod lifecycle', d: 'podLife',
          html: `<p>Most problems are visible in which phase a pod is stuck:</p>
<ul><li><b>Pending</b>: not scheduled yet (no room, no GPU, PVC not bound).</li><li><b>ContainerCreating</b>: pulling the image or mounting volumes.</li><li><b>Running</b> but 0/1 Ready: readiness failing.</li><li><b>CrashLoopBackOff</b>: it starts, exits, and Kubernetes waits longer between retries.</li></ul>`
        },
        {
          t: 'example', h: 'A real debugging session',
          code: `kubectl get pods
kubectl describe pod shop-6f8d-abc | tail -5
kubectl logs shop-6f8d-abc --previous`,
          out: `NAME            READY  STATUS             RESTARTS
shop-6f8d-abc   0/1    CrashLoopBackOff   4
Events:
  Warning  BackOff  kubelet  Back-off restarting failed container
Traceback (most recent call last):
  File "/app/main.py", line 3, in <module>
    DB_URL = os.environ["DB_URL"]
KeyError: 'DB_URL'`,
          note: 'describe told us it keeps crashing; logs --previous (the crashed run) told us why: a missing env var. Fix the Deployment, not the pod.'
        },
        {
          t: 'predict',
          q: 'A pod is <code>Pending</code> and describe says <code>0/3 nodes are available: 3 Insufficient memory</code>. Your container requests 8Gi. Each node has 4Gi free. Will the pod ever start on its own?',
          a: 'Not unless memory frees up or a bigger node joins. The scheduler places pods by requests: none of the nodes can reserve 8Gi. Lower the request, add capacity, or free other workloads.'
        },
        {
          t: 'check',
          q: 'Pod status: <code>ImagePullBackOff</code>, image <code>ghcr.io/you/cvapi:0.3</code>. What do you check first?',
          o: ['The tag exists and the registry needs no missing imagePullSecret', 'The container logs of the last run with --previous, for a stack trace', 'The Service selector', 'CPU limits'],
          a: 0,
          e: 'The container never started, so there are no logs. It is either a wrong name/tag or missing registry credentials.'
        },
        {
          t: 'check', q: 'Pods are Running and Ready but the Service returns nothing. What next?',
          o: ['kubectl get endpointslices: compare selector with pod labels', 'Delete the pods', 'Restart kube-proxy and CoreDNS so that the rules are rebuilt', 'Increase replicas'],
          a: 0, e: 'Empty endpoints = the selector matches no Ready pod, almost always a label typo.'
        },
        {
          t: 'key',
          items: [
            'get pods → describe (Events!) → logs (--previous) → exec → get events → get endpointslices.',
            'Pending = scheduling; ImagePullBackOff = image/registry; CrashLoopBackOff = the app exits; OOMKilled = memory limit.',
            'Fix the source (Deployment, Service) rather than patching pods.'
          ]
        },
        {
          t: 'mistake',
          items: [
            ['Reading logs of the new container after a crash', 'Use --previous to see the run that crashed.'],
            ['Deleting pods hoping it fixes things', 'If the template is broken, the replacement will break the same way.']
          ]
        }
      ],
      quiz: [
        {
          q: 'Pod in CrashLoopBackOff. First command?',
          o: ['kubectl delete ns &lt;namespace&gt;', 'kubectl logs &lt;pod&gt; --previous', 'kubectl scale deploy --replicas=0', 'sudo reboot the node'],
          a: 1, e: 'See why the previous container died.'
        },
        {
          q: 'Service returns nothing; endpoints list is empty. Cause?',
          o: [
            'cluster DNS (CoreDNS) is down',
            'selector does not match pod labels',
            'too many replicas behind the service',
            'etcd has run out of disk space'
          ],
          a: 1, e: 'No matching pods → no endpoints.'
        },
        {
          q: 'Pod Pending forever with "Insufficient nvidia.com/gpu"',
          o: ['the image name is wrong', 'no node has a free GPU', 'the readiness probe fails', 'a mounted secret is missing'],
          a: 1, e: "Scheduler can't place it."
        },
        {
          q: '<code>kubectl logs</code> is empty and the pod is in ImagePullBackOff. Where is the reason?',
          o: [
            'In <code>kubectl logs --previous</code> of the same pod',
            'In the logs of another pod',
            'In the events of <code>kubectl describe pod</code>',
            'In the Service'
          ], a: 2,
          e: 'The container never started, so it never logged anything. The kubelet writes the pull error as an event.'
        }
      ],
      lab: {
        title: 'Break & fix', where: 'cluster',
        steps: [
          {
            t: 'Deploy an image that crashes', c: 'kubectl create deployment crash --image=busybox -- sh -c "echo boom; exit 1"',
            see: 'Within a minute: CrashLoopBackOff'
          },
          {
            t: 'Diagnose it with describe + logs --previous', c: 'kubectl describe pod -l app=crash; kubectl logs -l app=crash --previous',
            how: [
              'describe → Events at the bottom; logs --previous shows the output of the crashed attempt.',
              'Practise the same on your app: set REVIEW_THRESHOLD=abc in the configmap, `kubectl rollout restart deploy/reviews-api`, and diagnose the ValueError.'
            ],
            see: 'Back-off restarting failed container, and "boom" in the logs.'
          },
          { t: 'Clean up', c: 'kubectl delete deployment crash', see: 'deployment.apps "crash" deleted' }
        ]
      },
      videos: [{ l: 'Kubernetes troubleshooting', q: 'kubernetes troubleshooting crashloopbackoff imagepullbackoff' }],
      docs: [{ t: 'Debug pods', u: 'https://kubernetes.io/docs/tasks/debug/debug-application/debug-pods/' }]
    }
  ],
  boss: [
    {
      q: 'Desired replicas 3, a node dies taking 1 pod. Result?',
      o: [
        '2 pods remain until the node comes back',
        'scheduler places a new pod on another node',
        'the Deployment is deleted with the node',
        'the whole cluster stops scheduling pods'
      ],
      a: 1, e: 'Reconciliation.'
    },
    { q: 'kubectl expose deployment web --port=80 creates…', o: ['Ingress', 'Service', 'Pod', 'ConfigMap'], a: 1, e: 'A Service.' },
    {
      q: 'OOMKilled means…',
      o: ['the image could not be pulled', 'container exceeded memory limit', 'the liveness probe kept failing', 'the node ran out of disk space'],
      a: 1, e: 'Raise limits or reduce memory.'
    },
    { q: 'Which object owns the pods directly?', o: ['Deployment', 'ReplicaSet', 'Service', 'Namespace'], a: 1, e: 'Deployment → ReplicaSet → Pods.' },
    {
      q: 'Where do you look first in describe output?',
      o: ['Labels at the top', 'Events at the bottom', 'the apiVersion field', 'the Annotations section'],
      a: 1, e: 'Events tell you what happened.'
    },
    {
      q: 'Users see errors for some seconds at each deploy. What is probably missing?',
      o: ['A second namespace', 'A bigger image', 'A NodePort', 'A readiness probe'], a: 3,
      e: 'Without it a pod gets traffic as soon as it starts, before the app can answer.'
    }
  ]
};
