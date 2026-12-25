// Simulator missions. ok(c) looks at the live cluster (js/cluster.js) and at the commands typed so far (c.log); cmd is the hint.
// "…" in a hint stands for the rest of a pod's name.
const ran = (c, verb, kind, test) => c.log.some(e => e.ok && e.verb === verb && (!kind || kind.test(e.args[0])) && (!test || test(e)));
const POD = /^(po|pods?)(\/|$)/, NODE = /^(no|nodes?)$/, SVC = /^(svc|services?|ep|endpoints|endpointslices?)(\/|$)/;
const calls = host => c => c.log.some(e => e.ok && /^(run|exec)$/.test(e.verb) && e.text.includes('curl') && e.text.includes(host) && e.out.includes('ok'));

const deployment = (name, image, replicas, extra = '') => `apiVersion: apps/v1
kind: Deployment
metadata:
  name: ${name}
spec:
  replicas: ${replicas}
  selector:
    matchLabels:
      app: ${name}
  template:
    metadata:
      labels:
        app: ${name}
    spec:
      containers:
      - name: ${name}
        image: ${image}${extra}`;

export const MISSIONS = {
  first: {
    t: 'Meet your cluster', story: 'A cluster is machines (nodes) running programs (pods). See both.',
    goals: [
      { d: 'List the nodes', cmd: 'kubectl get nodes', ok: c => ran(c, 'get', NODE) },
      { d: 'List the pods of every namespace', cmd: 'kubectl get pods -A', ok: c => ran(c, 'get', POD, e => e.f['all-namespaces']) }
    ]
  },
  deploy: {
    t: 'Deploy and self-heal', story: 'You ask for 3 copies. Kubernetes keeps 3 copies, whatever happens to them.',
    goals: [
      { d: 'Create a deployment <b>web</b> with the image <b>nginx</b> and 3 replicas', cmd: 'kubectl create deployment web --image=nginx --replicas=3', ok: c => c.find('Deployment', 'web')?.spec.replicas === 3 },
      { d: 'Delete one of its pods and watch a new one appear', cmd: 'kubectl delete pod web-…', ok: c => c.flags.healed },
      { d: 'Scale web to 5 replicas', cmd: 'kubectl scale deployment/web --replicas=5', ok: c => c.ready('web') === 5 }
    ]
  },
  expose: {
    t: 'Give it an address', story: 'Pod IPs change all the time. A Service gives them one name that never changes.',
    goals: [
      { d: 'Create a deployment <b>cvapi</b> (any image)', cmd: 'kubectl create deployment cvapi --image=nginx --replicas=2', ok: c => c.find('Deployment', 'cvapi') },
      { d: 'Expose cvapi on port 80', cmd: 'kubectl expose deployment/cvapi --port=80', ok: c => c.find('Service', 'cvapi') },
      { d: 'See which pod IPs are behind the service', cmd: 'kubectl get endpointslices', ok: c => ran(c, 'get', SVC, e => /^e/.test(e.args[0])) },
      { d: 'Call it by name from inside the cluster', cmd: 'kubectl run tmp --rm -it --image=curlimages/curl -- curl http://cvapi', ok: calls('cvapi') }
    ]
  },
  selector: {
    t: 'Healthy pods, dead service', story: 'The api pods are running, but nobody can reach them through the api service. Find out why.',
    setup: deployment('api', 'ghcr.io/example/api:1.0', 2) + '\n---\napiVersion: v1\nkind: Service\nmetadata:\n  name: api\nspec:\n  selector:\n    app: cv-api\n  ports:\n  - port: 80\n    targetPort: 8000',
    goals: [
      { d: 'Reproduce it: call <b>http://api</b> from inside the cluster', cmd: 'kubectl run tmp --rm -it --image=curlimages/curl -- curl http://api', ok: c => c.log.some(e => e.text.includes('curl') && e.text.includes('api')) },
      { d: 'Look at the service: which labels does it select, and how many endpoints does it have?', cmd: 'kubectl describe service api', ok: c => ran(c, 'describe', SVC) },
      { d: 'Compare with the labels the pods really have', cmd: 'kubectl get pods --show-labels', ok: c => ran(c, 'get', POD, e => e.f['show-labels']) || ran(c, 'describe', POD) },
      { d: 'Fix the selector', cmd: 'kubectl set selector service/api app=api', ok: c => c.endpoints(c.find('Service', 'api')).length > 0 }
    ]
  },
  rollout: {
    t: 'Ship v2, then undo', story: 'A new version replaces the old one pod by pod. If it is bad, one command takes you back.',
    goals: [
      { d: 'Create a deployment <b>web</b> with <b>nginx:1.26</b> and 4 replicas', cmd: 'kubectl create deployment web --image=nginx:1.26 --replicas=4', ok: c => c.ready('web') >= 2 },
      { d: 'Update it to <b>nginx:1.27</b> and watch the pods change', cmd: 'kubectl set image deployment/web nginx=nginx:1.27', ok: c => ran(c, 'set', /^image$/, e => e.out.includes('updated')) || c.find('Deployment', 'web')?._.rev > 1 },
      { d: 'Check that the rollout finished', cmd: 'kubectl rollout status deployment/web', ok: c => ran(c, 'rollout', /^status$/, e => e.out.includes('successfully')) },
      { d: 'Roll back to the version before', cmd: 'kubectl rollout undo deployment/web', ok: c => c.flags.undone }
    ]
  },
  drain: {
    t: 'Take a node out for maintenance', story: 'uk8s-2 needs a kernel update. Empty it first, without taking web down.',
    setup: deployment('web', 'nginx:1.27', 4),
    goals: [
      { d: 'See which node runs which pod', cmd: 'kubectl get pods -o wide', ok: c => ran(c, 'get', POD, e => e.f.output === 'wide') },
      { d: 'Drain <b>uk8s-2</b> (pods of a DaemonSet stay)', cmd: 'kubectl drain uk8s-2 --ignore-daemonsets', ok: c => ran(c, 'drain') && !c.list('Pod', 'default').some(p => p.spec.nodeName === 'uk8s-2') },
      { d: 'Check that 4 web pods are ready again, on the other nodes', cmd: 'kubectl get pods -o wide', ok: c => c.ready('web') === 4 && c.log.slice(c.log.findIndex(e => e.verb === 'drain')).some((e, i) => i && e.verb === 'get') && ran(c, 'drain') },
      { d: 'Maintenance done: let the node take pods again', cmd: 'kubectl uncordon uk8s-2', ok: c => ran(c, 'uncordon') }
    ]
  },
  config: {
    t: 'Configure without rebuilding', story: 'The same image runs everywhere. Its settings come from the namespace it runs in.',
    goals: [
      { d: 'Create a namespace <b>dev</b>', cmd: 'kubectl create namespace dev', ok: c => c.find('Namespace', 'dev') },
      { d: 'In dev, create a ConfigMap <b>cvapi-cfg</b> with a MODEL_PATH', cmd: 'kubectl create configmap cvapi-cfg --from-literal=MODEL_PATH=/models/v2.onnx -n dev', ok: c => c.list('ConfigMap').some(o => o.metadata.name === 'cvapi-cfg') },
      { d: 'Apply the Deployment that is in the YAML editor', cmd: 'kubectl apply -f editor', ok: c => ran(c, 'apply') && c.list('Deployment').length },
      { d: 'Check that the setting arrived inside a cvapi pod', cmd: 'kubectl exec -n dev deployment/cvapi -- env', ok: c => ran(c, 'exec', null, e => e.out.includes('MODEL_PATH')) }
    ]
  },
  crash: {
    t: 'The pod that keeps dying', story: 'detector starts, dies and starts again. The logs know why.',
    setup: deployment('detector', 'ghcr.io/example/detector:1.0', 1),
    goals: [
      { d: 'See its status', cmd: 'kubectl get pods', ok: c => ran(c, 'get', POD) },
      { d: 'Read the logs of the container that crashed', cmd: 'kubectl logs detector-… --previous', ok: c => ran(c, 'logs', null, e => e.out.includes('MODEL_PATH')) },
      { d: 'Put the missing setting in a ConfigMap <b>detector-cfg</b>', cmd: 'kubectl create configmap detector-cfg --from-literal=MODEL_PATH=/models/yolo.onnx', ok: c => Object.keys(c.find('ConfigMap', 'detector-cfg')?.data || {}).includes('MODEL_PATH') },
      { d: 'Load it into the deployment and get the pod running', cmd: 'kubectl set env deployment/detector --from=configmap/detector-cfg', ok: c => c.ready('detector') > 0 }
    ]
  },
  debug: {
    t: 'Fix the broken app', story: 'Someone deployed shop and left. It has never started.',
    setup: deployment('shop', 'nginx:1.27typo', 2),
    goals: [
      { d: 'Find the failing pod', cmd: 'kubectl get pods', ok: c => ran(c, 'get', POD) },
      { d: 'Describe it and read its Events', cmd: 'kubectl describe pod shop-…', ok: c => ran(c, 'describe', POD) },
      { d: 'Fix the image', cmd: 'kubectl set image deployment/shop shop=nginx:1.27', ok: c => c.ready('shop') > 0 }
    ]
  },
  pending: {
    t: 'Stuck in Pending', story: 'The trainer pod exists but no node will take it.',
    setup: deployment('trainer', 'ghcr.io/example/trainer:1.0', 1, '\n        resources:\n          requests:\n            memory: 16Gi'),
    goals: [
      { d: 'Find the pod that is not running', cmd: 'kubectl get pods', ok: c => ran(c, 'get', POD) },
      { d: 'Read why the scheduler refuses it', cmd: 'kubectl describe pod trainer-…', ok: c => ran(c, 'describe', POD) || ran(c, 'get', /^(ev|events?)$/) },
      { d: 'Check how much memory a node has', cmd: 'kubectl describe node uk8s-1', ok: c => ran(c, 'describe', NODE) },
      { d: 'Ask for memory a node can give', cmd: 'kubectl set resources deployment/trainer --requests=memory=2Gi', ok: c => c.ready('trainer') > 0 }
    ]
  },
  oom: {
    t: 'Killed for using too much memory', story: 'Training starts, then the container disappears without an error of its own.',
    setup: deployment('trainer', 'ghcr.io/example/trainer:1.0', 1, '\n        resources:\n          requests:\n            memory: 256Mi\n          limits:\n            memory: 512Mi'),
    goals: [
      { d: 'See its status', cmd: 'kubectl get pods', ok: c => ran(c, 'get', POD) },
      { d: 'Find the reason and the exit code of its last run', cmd: 'kubectl describe pod trainer-…', ok: c => ran(c, 'describe', POD, e => e.out.includes('OOMKilled')) },
      { d: 'Raise the memory limit until it keeps running', cmd: 'kubectl set resources deployment/trainer --limits=memory=1Gi', ok: c => c.ready('trainer') > 0 }
    ]
  },
  rbac: {
    t: 'Only the rights it needs', story: 'A script has to list pods. Give it that right, and nothing else.',
    goals: [
      { d: 'Create a service account <b>reader</b>', cmd: 'kubectl create serviceaccount reader', ok: c => c.find('ServiceAccount', 'reader') },
      { d: 'Create a role that may get, list and watch pods', cmd: 'kubectl create role pod-reader --verb=get,list,watch --resource=pods', ok: c => c.list('Role').length },
      { d: 'Bind the role to the service account', cmd: 'kubectl create rolebinding reader-pods --role=pod-reader --serviceaccount=default:reader', ok: c => c.list('RoleBinding').length },
      { d: 'Prove that reader can list pods', cmd: 'kubectl auth can-i list pods --as=system:serviceaccount:default:reader', ok: c => ran(c, 'auth', null, e => e.f.as && e.out.includes('yes')) },
      { d: 'Prove that reader cannot delete them', cmd: 'kubectl auth can-i delete pods --as=system:serviceaccount:default:reader', ok: c => ran(c, 'auth', null, e => e.f.as && e.args[1] === 'delete' && e.out === 'no') }
    ]
  }
};

// What the YAML editor starts with. It needs the ConfigMap of the "config" mission.
export const EDITOR = `apiVersion: apps/v1
kind: Deployment
metadata:
  name: cvapi
  namespace: dev
spec:
  replicas: 2
  selector:
    matchLabels:
      app: cvapi
  template:
    metadata:
      labels:
        app: cvapi
    spec:
      containers:
      - name: api
        image: ghcr.io/example/cvapi:0.1.0
        envFrom:
        - configMapRef:
            name: cvapi-cfg
---
apiVersion: v1
kind: Service
metadata:
  name: cvapi
  namespace: dev
spec:
  selector:
    app: cvapi
  ports:
  - port: 80
    targetPort: 8000`;
