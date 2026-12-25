// The simulator: controllers, kubectl's answers, and every mission played with its own hints.
import { test, mock } from 'node:test';
import assert from 'node:assert/strict';
import { createCluster } from '../js/cluster.js';
import { MISSIONS, EDITOR } from '../content/missions.js';

mock.timers.enable({ apis: ['setTimeout'] });
const wait = (ms = 8000) => {
  for (let i = 0; i < ms; i += 200) mock.timers.tick(200);
};
const text = out =>
  String(out)
    .replace(/<[^>]+>/g, '')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&');
function start(setup) {
  const c = createCluster();
  c.reset(setup);
  c.editor = EDITOR;
  wait();
  return {
    c,
    k: line => text(c.run('kubectl ' + line)),
    pods: (name, ns = 'default') => c.list('Pod', ns).filter(p => p.metadata.name.startsWith(name + '-') && p._.ready)
  };
}

test('a deployment keeps its replicas and replaces a deleted pod', () => {
  const { c, k, pods } = start();
  assert.equal(k('create deployment web --image=nginx --replicas=3'), 'deployment.apps/web created');
  wait();
  assert.equal(pods('web').length, 3);
  const [old] = pods('web');
  assert.match(k(`delete pod ${old.metadata.name}`), /^pod "web-.*" deleted$/);
  assert.ok(c.flags.healed);
  wait();
  assert.equal(pods('web').length, 3);
  assert.ok(!pods('web').includes(old));
});

test('every way to name a resource works', () => {
  const { c, k } = start();
  k('create deploy web --image=nginx');
  for (const [cmd, n] of [
    ['scale deployment web --replicas=2', 2],
    ['scale deployment/web --replicas=3', 3],
    ['scale deploy web --replicas 4', 4],
    ['scale deployments.apps/web --replicas=5', 5]
  ]) {
    assert.match(k(cmd), /scaled$/, cmd);
    assert.equal(c.find('Deployment', 'web').spec.replicas, n);
  }
  k('create namespace dev');
  for (const flag of ['-n dev', '-n=dev', '--namespace dev', '--namespace=dev'])
    assert.match(k(`create configmap c${flag.length}${flag.includes('=') ? 'e' : ''} --from-literal=A=1 ${flag}`), /created$/, flag);
  assert.equal(c.list('ConfigMap', 'dev').length, 4);
});

test('mistakes get the answer kubectl gives', () => {
  const { k } = start();
  assert.equal(k('get pods'), 'No resources found in default namespace.');
  assert.equal(k('get pod nope'), 'Error from server (NotFound): pods "nope" not found');
  assert.equal(k('get deploy/nope'), 'Error from server (NotFound): deployments.apps "nope" not found');
  assert.match(k('get banana'), /the server doesn't have a resource type "banana"/);
  assert.match(k('scale deployment web'), /required flag\(s\) "replicas" not set/);
  assert.match(k('create namespace'), /exactly one NAME is required/);
  assert.match(k('create deployment web'), /required flag\(s\) "image" not set/);
  assert.match(k('create deployment web --image=nginx -n nowhere'), /namespaces "nowhere" not found/);
  k('create deployment web --image=nginx');
  assert.match(k('create deployment web --image=nginx'), /\(AlreadyExists\).*"web" already exists/);
  assert.match(k('scale deployment/web --replicas=many'), /invalid argument "many" for "--replicas"/);
  assert.match(k('expose deployment web'), /--port/);
  assert.match(k('fly me'), /unknown command "fly"/);
});

test('names, labels and formats filter what get shows', () => {
  const { k, pods } = start();
  k('create deployment web --image=nginx --replicas=2');
  k('create deployment api --image=nginx');
  wait();
  const name = pods('web')[0].metadata.name;
  assert.equal(k(`get pod ${name}`).split('\n').length, 2);
  assert.equal(k('get pods -l app=web').split('\n').length, 3);
  assert.equal(k('get pods -l app=web -o name').split('\n').length, 2);
  assert.match(k('get pods -o wide'), /IP\s+NODE/);
  assert.match(k('get deployment web -o yaml'), /matchLabels:\n\s+app: web/);
  assert.match(k('get pods | grep api'), /^api-/);
  assert.equal(k('get pods --all-namespaces | wc -l'), '8');
  assert.match(k('create deployment x --image=nginx --dry-run=client -o yaml'), /^apiVersion: apps\/v1\nkind: Deployment/);
  assert.match(k('get deploy x'), /not found/);
});

test('a rolling update never drops below 75% and can be undone', () => {
  const { c, k, pods } = start();
  k('create deployment web --image=nginx:1.26 --replicas=4');
  wait();
  k('set image deployment/web nginx=nginx:1.27');
  for (let i = 0; i < 60; i++) {
    wait(200);
    assert.ok(pods('web').length >= 3, `only ${pods('web').length} ready`);
    assert.ok(c.list('Pod', 'default').filter(p => p._.state !== 'Terminating').length <= 5);
  }
  assert.ok(pods('web').every(p => p.spec.containers[0].image === 'nginx:1.27'));
  assert.match(k('rollout status deploy/web'), /successfully rolled out/);
  assert.equal(k('rollout undo deploy/web'), 'deployment.apps/web rolled back');
  wait();
  assert.ok(pods('web').every(p => p.spec.containers[0].image === 'nginx:1.26'));
  assert.equal(k('rollout history deploy/web').trim().split('\n').length, 4);
  k('rollout restart deploy/web');
  wait();
  assert.equal(pods('web').length, 4);
});

test('a bad image stops the rollout and leaves the old version serving', () => {
  const { c, k, pods } = start();
  k('create deployment web --image=nginx:1.27 --replicas=4');
  wait();
  k('set image deploy/web nginx=nginx:1.27typo');
  wait();
  assert.equal(pods('web').length, 3);
  assert.ok(c.list('Pod').some(p => /ImagePull/.test(p._.state)));
  assert.match(k('rollout status deploy/web'), /^Waiting/);
  k('rollout undo deploy/web');
  wait();
  assert.equal(pods('web').length, 4);
});

test('services find pods by label, and only ready ones', () => {
  const { c, k } = start();
  k('create deployment web --image=nginx --replicas=2');
  k('expose deployment web --port=80 --target-port=8000');
  const svc = c.find('Service', 'web'),
    call = 'run tmp --rm -it --image=curlimages/curl -- curl http://web';
  assert.match(k(call), /Connection refused/);
  wait();
  assert.equal(c.endpoints(svc).length, 2);
  assert.match(k(call), /"status": "ok"/);
  assert.match(k(call + ':8000'), /Connection timed out/);
  assert.match(k(call.replace('web', 'nope')), /Could not resolve host/);
  k('set selector service/web app=other');
  assert.equal(c.endpoints(svc).length, 0);
  k('label pod ' + c.list('Pod', 'default')[0].metadata.name + ' app=other --overwrite');
  assert.equal(c.endpoints(svc).length, 1, 'a relabelled pod joins the other service');
  wait();
  assert.equal(c.list('Pod', 'default').length, 3, 'and its deployment replaces it');
});

test('apply creates, changes and refuses what the API server refuses', () => {
  const { c, k } = start();
  assert.match(k('apply -f editor'), /namespaces "dev" not found/);
  k('create ns dev');
  assert.equal(k('apply -f editor'), 'deployment.apps/cvapi created\nservice/cvapi created');
  wait();
  assert.match(k('get pods -n dev'), /CreateContainerConfigError/);
  k('create configmap cvapi-cfg --from-literal=MODEL_PATH=/m.onnx -n dev');
  wait(30000);
  assert.equal(c.ready('cvapi', 'dev'), 2);
  assert.equal(k('apply -f editor'), 'deployment.apps/cvapi unchanged\nservice/cvapi unchanged');
  c.editor = EDITOR.replace('replicas: 2', 'replicas: 3');
  assert.equal(k('apply -f editor'), 'deployment.apps/cvapi configured\nservice/cvapi unchanged');
  c.editor = EDITOR.replace('app: cvapi\n    spec', 'app: other\n    spec');
  assert.match(k('apply -f editor'), /`selector` does not match template `labels`/);
  c.editor = EDITOR.replace('apps/v1', 'v1');
  assert.match(k('apply -f editor'), /no matches for kind "Deployment" in version "v1"/);
  c.editor = 'kind: Pod\nmetadata: name: web';
  assert.match(k('apply -f editor'), /error parsing editor: line/);
});

test('Tab completes commands, types and names', () => {
  const { c, k, pods } = start();
  k('create deployment web --image=nginx');
  wait();
  assert.equal(c.complete('kubectl desc').line, 'kubectl describe ');
  assert.equal(c.complete('kubectl get dep').line, 'kubectl get deployments ');
  assert.equal(c.complete('kubectl delete pod we').line, `kubectl delete pod ${pods('web')[0].metadata.name} `);
  assert.equal(c.complete('kubectl zzz').line, 'kubectl zzz');
});

for (const [id, m] of Object.entries(MISSIONS)) {
  test(`mission "${m.t}" is solved by its hints, in order`, () => {
    const { c } = start(m.setup);
    c.editor = EDITOR;
    m.goals.forEach((g, i) => {
      assert.ok(!g.ok(c), `${id} goal ${i + 1} is reached before doing it`);
      const cmd = g.cmd.replace(
        /(\w+)-…/,
        (_, name) => c.list('Pod', 'default').find(p => p.metadata.name.startsWith(name + '-')).metadata.name
      );
      const out = text(c.run(cmd));
      wait(25000);
      assert.ok(g.ok(c), `${id} goal ${i + 1}: "${cmd}" answered:\n${out}`);
    });
  });
}
