// A small Kubernetes cluster that lives in the page: objects in their real YAML shape, controllers that keep reconciling, and
// kubectl on top. It covers what the lessons need and answers in kubectl's own words. No DOM in here, so node can test it.
import { load, loadAll, dump } from '../vendor/js-yaml.js';
import { html, raw } from './util.js';

const KINDS = {
  Node: 'nodes node no',
  Pod: 'pods pod po',
  Deployment: 'deployments deployment deploy',
  ReplicaSet: 'replicasets replicaset rs',
  Service: 'services service svc',
  EndpointSlice: 'endpointslices endpointslice endpoints ep',
  ConfigMap: 'configmaps configmap cm',
  Secret: 'secrets secret',
  Namespace: 'namespaces namespace ns',
  ServiceAccount: 'serviceaccounts serviceaccount sa',
  Role: 'roles role',
  RoleBinding: 'rolebindings rolebinding',
  Event: 'events event ev'
};
const API = {
  Deployment: 'apps/v1',
  ReplicaSet: 'apps/v1',
  Role: 'rbac.authorization.k8s.io/v1',
  RoleBinding: 'rbac.authorization.k8s.io/v1'
};
const apiOf = kind => API[kind] || 'v1';
const plural = kind => KINDS[kind].split(' ')[0];
const typeName = kind => kind.toLowerCase() + (API[kind] ? '.' + API[kind].split('/')[0] : ''); // deployment.apps
const kindOf = word =>
  Object.keys(KINDS).find(k => KINDS[k].split(' ').includes(word.toLowerCase().split('.')[0])) ||
  fail(`error: the server doesn't have a resource type "${word}"`);
const clusterWide = kind => kind === 'Node' || kind === 'Namespace';

class Refused extends Error {}
const fail = text => {
  throw new Refused(text);
};
const notFound = (kind, name) =>
  fail(`Error from server (NotFound): ${plural(kind)}${API[kind] ? '.' + API[kind].split('/')[0] : ''} "${name}" not found`);

const id = n =>
  Math.random()
    .toString(36)
    .slice(2, 2 + n)
    .padEnd(n, '7');
const hash = o => {
  let h = 2166136261;
  for (const c of JSON.stringify(o)) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return (h >>> 0).toString(36).padStart(7, '0');
};
const fits = (selector, labels) => {
  const s = Object.entries(selector || {});
  return s.length > 0 && s.every(([k, v]) => String(labels?.[k]) === String(v));
};
const cpu = v => (!v ? 0 : String(v).endsWith('m') ? parseFloat(v) : v * 1000); // in millicores
const mem = v =>
  !v ? 0 : parseFloat(v) * ({ Ki: 1 / 1024, Mi: 1, Gi: 1024, M: 0.95, G: 954 }[String(v).replace(/[\d.]/g, '')] ?? 1 / 1048576); // in Mi
const pairs = (list, sep = '=') =>
  Object.fromEntries(
    [list]
      .flat()
      .filter(Boolean)
      .map(x => {
        const i = x.indexOf(sep);
        return [x.slice(0, i), x.slice(i + 1)];
      })
  );

// Images with a twist, so that a broken pod behaves like a real one.
const APPS = {
  detector: { needs: 'MODEL_PATH', log: 'INFO:     Uvicorn running on http://0.0.0.0:8000\nINFO:     model loaded from $MODEL_PATH' },
  trainer: { memory: 900, log: 'epoch 1/50  loss 0.812\nepoch 2/50  loss 0.644' }
};
const appOf = image => APPS[image.split('/').pop().split(':')[0]] || {};
const badImage = image =>
  /typo|does-?not-?exist|ngnix|nignx|:bad$/i.test(image) || (/^nginx:/.test(image) && !/^nginx:(latest|stable|alpine|1\.\d+)/.test(image));

export function createCluster(onChange = () => {}) {
  const NODES = ['uk8s-1', 'uk8s-2', 'uk8s-3'];
  let objects,
    events,
    timers = [],
    context,
    log;
  const cluster = {
    flags: {},
    onEdit() {},
    get log() {
      return log;
    }
  };

  const list = (kind, ns) => objects.filter(o => o.kind === kind && (!ns || clusterWide(kind) || o.metadata.namespace === ns));
  const find = (kind, name, ns = context) => list(kind, ns).find(o => o.metadata.name === name);
  const later = (ms, fn) =>
    timers.push(
      setTimeout(() => {
        fn();
        reconcile();
      }, ms)
    );
  const event = (o, type, reason, text) => {
    events.unshift({ at: Date.now(), type, reason, kind: o.kind, name: o.metadata.name, ns: o.metadata.namespace, text });
    events.length = Math.min(events.length, 80);
  };

  // Everything the simulator needs to remember about an object besides its YAML sits in `_`.
  function add(o, extra) {
    o.apiVersion ??= apiOf(o.kind);
    if (!clusterWide(o.kind)) o.metadata.namespace ??= context;
    objects.push(Object.assign(o, { _: { born: Date.now(), ...extra } }));
    return o;
  }
  const remove = o => {
    objects = objects.filter(x => x !== o);
  };

  // ---------- controllers
  const podsOf = owner => list('Pod').filter(p => p._.owner === owner && p._.state !== 'Terminating');
  const readyPods = owner => podsOf(owner).filter(p => p._.ready).length;
  const setsOf = d => list('ReplicaSet').filter(r => r._.owner === d);

  function syncDeployment(d) {
    const { replicas: want, template, selector } = d.spec,
      key = hash(template),
      sets = setsOf(d);
    let now = sets.find(r => r._.hash === key);
    if (!now) {
      now = add(
        {
          kind: 'ReplicaSet',
          metadata: { name: `${d.metadata.name}-${key}`, namespace: d.metadata.namespace, labels: template.metadata.labels },
          spec: { replicas: 0, selector, template: structuredClone(template) }
        },
        { owner: d, hash: key }
      );
      sets.push(now);
    }
    if (d._.now !== now) {
      d._.now = now;
      now._.rev = d._.rev = (d._.rev || 0) + 1;
    } // a rollback makes an old ReplicaSet the newest revision
    // RollingUpdate with the default 25% surge and 25% unavailable
    const total = () => sets.reduce((n, r) => n + r.spec.replicas, 0),
      old = sets.filter(r => r !== now);
    if (now.spec.replicas > want || total() === now.spec.replicas) scale(now, want);
    else scale(now, Math.min(want, now.spec.replicas + Math.max(0, want + Math.ceil(want / 4) - total())));
    let spare = sets.reduce((n, r) => n + readyPods(r), 0) - (want - Math.floor(want / 4));
    for (const r of old) {
      const ready = Math.min(readyPods(r), r.spec.replicas),
        stop = Math.max(0, Math.min(spare, ready));
      spare -= stop;
      scale(r, ready - stop); // its pods that never became ready go first
    }
  }
  function scale(r, n) {
    if (r.spec.replicas !== n)
      event(
        r._.owner,
        'Normal',
        'ScalingReplicaSet',
        `Scaled ${n > r.spec.replicas ? 'up' : 'down'} replica set ${r.metadata.name} from ${r.spec.replicas} to ${n}`
      );
    r.spec.replicas = n;
  }
  function syncReplicaSet(r) {
    if (!objects.includes(r._.owner)) {
      podsOf(r).forEach(stop);
      return remove(r);
    }
    const {
      selector: { matchLabels },
      template
    } = r.spec;
    for (const p of podsOf(r)) if (!fits(matchLabels, p.metadata.labels)) p._.owner = null; // relabelled: no longer ours
    const mine = podsOf(r);
    for (let i = mine.length; i < r.spec.replicas; i++) {
      const p = add(
        {
          kind: 'Pod',
          metadata: {
            name: `${r.metadata.name}-${id(5)}`,
            namespace: r.metadata.namespace,
            labels: { ...template.metadata.labels, 'pod-template-hash': r._.hash }
          },
          spec: structuredClone(template.spec)
        },
        { owner: r, state: 'Pending', restarts: 0 }
      );
      event(r, 'Normal', 'SuccessfulCreate', `Created pod: ${p.metadata.name}`);
    }
    mine
      .sort((a, b) => !!a._.ready - !!b._.ready || b._.born - a._.born)
      .slice(0, Math.max(0, mine.length - r.spec.replicas))
      .forEach(stop);
  }

  const need = p =>
    p.spec.containers.reduce(
      (n, { resources: r = {} }) => {
        const ask = { ...r.limits, ...r.requests }; // a limit without a request counts as the request
        return { cpu: n.cpu + cpu(ask.cpu), memory: n.memory + mem(ask.memory), gpu: n.gpu + +(r.limits?.['nvidia.com/gpu'] || 0) };
      },
      { cpu: 0, memory: 0, gpu: 0 }
    );
  function schedule(p) {
    const ask = need(p),
      short = new Set();
    const open = list('Node').filter(n => {
      if (n.spec.unschedulable) return short.add('node(s) were unschedulable') && false;
      const used = list('Pod')
          .filter(x => x.spec.nodeName === n.metadata.name)
          .map(need),
        free = k => n._.size[k] - used.reduce((s, u) => s + u[k], 0);
      const lack = ['cpu', 'memory', 'gpu'].filter(k => ask[k] > free(k));
      lack.forEach(k => short.add(`Insufficient ${k === 'gpu' ? 'nvidia.com/gpu' : k}`));
      return !lack.length;
    });
    const load = n => list('Pod').filter(x => x.spec.nodeName === n.metadata.name).length;
    const node = open.sort((a, b) => load(a) - load(b))[0];
    if (!node) {
      const why = `0/${NODES.length} nodes are available: ${[...short].join(', ')}.`;
      if (p._.why !== why) event(p, 'Warning', 'FailedScheduling', (p._.why = why));
      return;
    }
    p.spec.nodeName = node.metadata.name;
    p._.ip = `10.1.${NODES.indexOf(node.metadata.name)}.${10 + Math.floor(Math.random() * 240)}`;
    p._.state = 'ContainerCreating';
    event(p, 'Normal', 'Scheduled', `Successfully assigned ${p.metadata.namespace}/${p.metadata.name} to ${node.metadata.name}`);
    later(500 + Math.random() * 300, () => start(p));
  }

  function envOf(p) {
    const env = {},
      from = (kind, name) => find(kind, name, p.metadata.namespace) || fail(`${kind.toLowerCase()} "${name}" not found`);
    for (const c of p.spec.containers) {
      for (const f of c.envFrom || [])
        Object.assign(env, f.configMapRef ? from('ConfigMap', f.configMapRef.name).data : from('Secret', f.secretRef.name).data);
      for (const e of c.env || []) {
        const ref = e.valueFrom?.configMapKeyRef || e.valueFrom?.secretKeyRef;
        env[e.name] = ref ? from(e.valueFrom.configMapKeyRef ? 'ConfigMap' : 'Secret', ref.name).data?.[ref.key] : String(e.value ?? '');
      }
    }
    return env;
  }
  // The kubelet: pull the image, start the container, and retry with a growing delay when something is wrong.
  function start(p) {
    if (!objects.includes(p) || p._.state === 'Terminating') return;
    const c = p.spec.containers[0],
      app = appOf(c.image),
      limit = mem(c.resources?.limits?.memory);
    const retry = state => {
      p._.state = state;
      p._.tries = (p._.tries || 0) + 1;
      later(Math.min(20000, 1200 * 2 ** p._.tries), () => start(p));
    };
    if (badImage(c.image)) {
      event(p, 'Warning', 'Failed', `Failed to pull image "${c.image}": not found`);
      return retry(p._.tries ? 'ImagePullBackOff' : 'ErrImagePull');
    }
    let env;
    try {
      env = envOf(p);
    } catch (e) {
      event(p, 'Warning', 'Failed', `Error: ${e.message}`);
      return retry('CreateContainerConfigError');
    }
    event(p, 'Normal', 'Started', `Started container ${c.name}`);
    p._.state = 'Running';
    if (app.needs && !env[app.needs])
      return crash(
        p,
        'Error',
        `Traceback (most recent call last):\n  File "/app/main.py", line 7, in <module>\n    MODEL_PATH = os.environ["${app.needs}"]\nKeyError: '${app.needs}'`
      );
    if (app.memory && limit && app.memory > limit) return crash(p, 'OOMKilled', 'loading dataset into memory…\nKilled');
    later(400, () => {
      if (p._.state === 'Running') p._.ready = true;
    });
  }
  function crash(p, reason, text) {
    p._.last = { reason, text };
    later(500, () => {
      if (p._.state === 'Terminating') return;
      p._.state = p._.restarts ? 'CrashLoopBackOff' : reason;
      event(p, 'Warning', 'BackOff', `Back-off restarting failed container ${p.spec.containers[0].name}`);
      later(Math.min(20000, 1500 * 2 ** p._.restarts), () => {
        p._.restarts++;
        start(p);
      });
    });
  }
  function stop(p) {
    if (p._.state === 'Terminating') return;
    Object.assign(p._, { state: 'Terminating', ready: false });
    event(p, 'Normal', 'Killing', `Stopping container ${p.spec.containers[0].name}`);
    later(600, () => remove(p));
  }
  function reconcile() {
    list('Deployment').forEach(syncDeployment);
    list('ReplicaSet').forEach(syncReplicaSet);
    list('Pod')
      .filter(p => p._.state === 'Pending')
      .forEach(schedule);
    onChange();
  }

  const endpoints = s => list('Pod', s.metadata.namespace).filter(p => p._.ready && fits(s.spec.selector, p.metadata.labels));

  // ---------- what kubectl prints
  const age = t => {
    const s = Math.floor((Date.now() - t) / 1000);
    return s < 120 ? `${s}s` : s < 7200 ? `${Math.floor(s / 60)}m` : `${Math.floor(s / 3600)}h`;
  };
  const tone = s =>
    /^(Running|Ready|Active|Completed)$/.test(s)
      ? 'ok'
      : /BackOff|Error|Err|OOM/.test(s)
        ? 'bad'
        : /Pending|Creating|Terminating|Disabled|Warning/.test(s)
          ? 'warn'
          : '';
  const table = (head, rows) => {
    const width = head.map((h, i) => Math.max(h.length, ...rows.map(r => String(r[i]).length)) + 3);
    return raw(
      [head, ...rows]
        .map(r =>
          r
            .map((c, i) => html`<span class="${tone(String(c))}">${c}</span>${i < r.length - 1 && ' '.repeat(width[i] - String(c).length)}`)
            .join('')
        )
        .join('\n')
    );
  };
  const ports = s => s.spec.ports.map(p => `${p.port}${p.nodePort ? ':' + p.nodePort : ''}/TCP`).join(',');
  const COLUMNS = {
    Node: [
      ['STATUS', n => 'Ready' + (n.spec.unschedulable ? ',SchedulingDisabled' : '')],
      ['ROLES', () => '<none>'],
      ['AGE'],
      ['VERSION', () => 'v1.36.1']
    ],
    Pod: [
      ['READY', p => `${p._.ready ? 1 : 0}/1`],
      ['STATUS', p => p._.state],
      ['RESTARTS', p => p._.restarts],
      ['AGE'],
      ['IP', p => p._.ip || '<none>', 1],
      ['NODE', p => p.spec.nodeName || '<none>', 1]
    ],
    Deployment: [
      ['READY', d => `${setsOf(d).reduce((n, r) => n + readyPods(r), 0)}/${d.spec.replicas}`],
      ['UP-TO-DATE', d => podsOf(d._.now).length],
      ['AVAILABLE', d => setsOf(d).reduce((n, r) => n + readyPods(r), 0)],
      ['AGE'],
      ['IMAGES', d => d.spec.template.spec.containers.map(c => c.image).join(','), 1],
      ['SELECTOR', d => labelText(d.spec.selector.matchLabels), 1]
    ],
    ReplicaSet: [
      ['DESIRED', r => r.spec.replicas],
      ['CURRENT', r => podsOf(r).length],
      ['READY', readyPods],
      ['AGE'],
      ['IMAGES', r => r.spec.template.spec.containers[0].image, 1]
    ],
    Service: [
      ['TYPE', s => s.spec.type],
      ['CLUSTER-IP', s => s.spec.clusterIP],
      ['EXTERNAL-IP', s => (s.spec.type === 'LoadBalancer' ? '<pending>' : '<none>')],
      ['PORT(S)', ports],
      ['AGE'],
      ['SELECTOR', s => labelText(s.spec.selector) || '<none>', 1]
    ],
    EndpointSlice: [
      ['ADDRESSTYPE', () => 'IPv4'],
      ['PORTS', s => s.spec.ports.map(p => p.targetPort).join(',')],
      [
        'ENDPOINTS',
        s =>
          endpoints(s)
            .map(p => p._.ip)
            .join(',') || '<unset>'
      ],
      ['AGE']
    ],
    ConfigMap: [['DATA', c => Object.keys(c.data || {}).length], ['AGE']],
    Secret: [['TYPE', () => 'Opaque'], ['DATA', c => Object.keys(c.data || {}).length], ['AGE']],
    Namespace: [['STATUS', () => 'Active'], ['AGE']],
    ServiceAccount: [['AGE']],
    Role: [['AGE']],
    RoleBinding: [['ROLE', b => `Role/${b.roleRef.name}`], ['AGE']]
  };
  const labelText = labels =>
    Object.entries(labels || {})
      .map(([k, v]) => `${k}=${v}`)
      .join(',');
  const yaml = o => {
    const { _, ...clean } = o;
    return dump(clean, { noRefs: true, quotingType: '"' }).trimEnd();
  };
  const shown = (o, verb) => `${typeName(o.kind)}/${o.metadata.name} ${verb}`;

  function print(kind, items, f, header = false) {
    if (f.output === 'yaml') return items.map(yaml).join('\n---\n');
    if (f.output === 'name') return items.map(o => `${typeName(kind)}/${o.metadata.name}`).join('\n');
    const cols = COLUMNS[kind].filter(c => !c[2] || f.output === 'wide'),
      all = f['all-namespaces'] && !clusterWide(kind);
    const prefix = header ? typeName(kind) + '/' : '';
    return table(
      [...(all ? ['NAMESPACE'] : []), 'NAME', ...cols.map(c => c[0]), ...(f['show-labels'] ? ['LABELS'] : [])],
      items.map(o => [
        ...(all ? [o.metadata.namespace] : []),
        prefix + o.metadata.name + (kind === 'EndpointSlice' ? '-' + o._.slice : ''),
        ...cols.map(([h, get]) => (h === 'AGE' ? age(o._.born) : get(o))),
        ...(f['show-labels'] ? [labelText(o.metadata.labels) || '<none>'] : [])
      ])
    );
  }
  const eventTable = (items, all) =>
    items.length
      ? table(
          [...(all ? ['NAMESPACE'] : []), 'LAST SEEN', 'TYPE', 'REASON', 'OBJECT', 'MESSAGE'],
          [...items].reverse().map(e => [...(all ? [e.ns] : []), age(e.at), e.type, e.reason, `${e.kind.toLowerCase()}/${e.name}`, e.text])
        )
      : null;

  // "deploy/web", "deploy web api", "pods -l app=web", "pods --all" → the objects meant, or kubectl's error
  function pick(args, f, ns) {
    if (!args.length) fail('error: You must specify the type of resource.');
    const refs = args[0].includes('/') ? args.map(a => a.split('/')) : args.slice(1).map(n => [args[0], n]);
    if (refs.length) return refs.map(([k, n]) => find(kindOf(k), n, ns) || notFound(kindOf(k), n));
    const kind = kindOf(args[0]);
    if (f.selector) return list(kind, ns).filter(o => fits(pairs(f.selector.split(',').map(x => x.replace('==', '='))), o.metadata.labels));
    return f.all ? list(kind, ns) : fail('error: resource(s) were provided, but no name was specified');
  }
  const one = (kind, ref, f, ns) => {
    const [k, n] = ref?.includes('/') ? ref.split('/') : [kind, ref];
    if (kindOf(k) !== kind) fail(`error: this command works on a ${kind.toLowerCase()}`);
    return find(kind, n, ns) || notFound(kind, n);
  };

  // create, run, expose and apply end here. --dry-run=client -o yaml prints the YAML instead of sending it.
  function submit(o, f, verb = 'created') {
    if (!/^[a-z0-9]([a-z0-9.-]*[a-z0-9])?$/.test(o.metadata.name))
      fail(`error: "${o.metadata.name}" is not a valid name: use lower case letters, numbers and "-"`);
    if (!clusterWide(o.kind) && !find('Namespace', o.metadata.namespace))
      fail(`Error from server (NotFound): namespaces "${o.metadata.namespace}" not found`);
    o = { apiVersion: apiOf(o.kind), ...o };
    if (f['dry-run']) return f.output === 'yaml' ? yaml(o) : shown(o, `${verb} (dry run)`);
    if (find(o.kind, o.metadata.name, o.metadata.namespace))
      fail(`Error from server (AlreadyExists): ${plural(o.kind)} "${o.metadata.name}" already exists`);
    if (o.kind === 'Service') {
      o.spec.clusterIP ??= `10.152.183.${10 + Math.floor(Math.random() * 240)}`;
      if (o.spec.type !== 'ClusterIP')
        o.spec.ports.forEach(p => {
          p.nodePort ??= 30000 + Math.floor(Math.random() * 2767);
        });
    }
    add(o, o.kind === 'Service' ? { slice: id(5) } : o.kind === 'Pod' ? { state: 'Pending', restarts: 0 } : {});
    return shown(o, verb);
  }
  const meta = (name, ns, labels) => ({ name, namespace: ns, ...(labels && { labels }) });
  const number = (f, flag, fallback) => {
    const v = f[flag] ?? fallback;
    if (!/^\d+$/.test(v)) fail(`error: invalid argument "${v}" for "--${flag}" flag: a whole number is needed`);
    return +v;
  };

  // `curl http://web` typed inside a pod: resolves the Service name, then needs a ready pod behind it.
  function curl(words, ns) {
    const url = words.find(w => /^[a-z0-9]/i.test(w) && w !== 'curl' && w !== 'wget') || '',
      [, host, port = '80'] = url.match(/^(?:https?:\/\/)?([\w.-]+)(?::(\d+))?/) || [];
    const [name, space = ns] = (host || '').split('.'),
      s = find('Service', name, space);
    if (!s) return `curl: (6) Could not resolve host: ${host}`;
    if (!s.spec.ports.some(p => String(p.port) === port))
      return `curl: (28) Failed to connect to ${host} port ${port}: Connection timed out`;
    return endpoints(s).length ? '{"status": "ok"}' : `curl: (7) Failed to connect to ${host} port ${port}: Connection refused`;
  }
  function inside(p, command, ns) {
    const [cmd, ...rest] = command[0] === 'sh' || command[0] === 'bash' ? (command[2] || '').split(' ') : command;
    if (!cmd) return html`<span class="dim">An interactive shell isn't simulated. Give the command after --, for example: -- env</span>`;
    if (cmd === 'env')
      return Object.entries({ HOSTNAME: p.metadata.name, ...envOf(p), KUBERNETES_SERVICE_HOST: '10.152.183.1' })
        .map(x => x.join('='))
        .join('\n');
    if (cmd === 'hostname') return p.metadata.name;
    if (cmd === 'curl' || cmd === 'wget') return curl(rest, ns);
    if (cmd === 'nslookup') {
      const [n, space = ns] = (rest[0] || '').split('.'),
        s = find('Service', n, space);
      return s ? `Name:      ${n}.${space}.svc.cluster.local\nAddress:   ${s.spec.clusterIP}` : `** server can't find ${rest[0]}: NXDOMAIN`;
    }
    return html`<span class="dim">Inside pods the simulator knows: env, hostname, curl, wget, nslookup.</span>`;
  }

  // ---------- kubectl
  const changed = (d, change) => {
    const before = hash(d.spec.template);
    change(d.spec.template.spec.containers);
    return hash(d.spec.template) !== before;
  };
  const verbs = {
    get(a, f, ns) {
      const space = f['all-namespaces'] ? null : ns,
        empty = `No resources found${space ? ` in ${ns} namespace` : ''}.`;
      if (!a[0]) fail('error: You must specify the type of resource to get. Try: kubectl get pods');
      if (a[0] === 'all')
        return raw(
          ['Pod', 'Service', 'Deployment', 'ReplicaSet']
            .filter(k => list(k, space).length)
            .map(k => print(k, list(k, space), f, true))
            .join('\n\n') || empty
        );
      const kinds = a[0].includes('/') ? [kindOf(a[0].split('/')[0])] : a[0].split(',').map(kindOf);
      return raw(
        kinds
          .map(kind => {
            if (kind === 'Event')
              return (
                eventTable(
                  events.filter(e => !space || e.ns === ns),
                  !space
                ) || empty
              );
            const stored = kind === 'EndpointSlice' ? 'Service' : kind,
              named = a[0].includes('/') || a[1];
            const args = named
              ? a.map(x => x.replace(/^[^/]+(?=\/|$)/, w => (w === a[0].split('/')[0] ? plural(stored) : w)))
              : [plural(stored)];
            const items = pick(args, { all: true, ...f }, space);
            return items.length ? print(kind, items, f, kinds.length > 1) : empty;
          })
          .map(x => (x instanceof String ? x : html`${x}`))
          .join('\n\n')
      );
    },
    describe(a, f, ns) {
      return raw(
        pick(a, { all: true, ...f }, ns)
          .map(o => {
            const rows = [
              ['Name', o.metadata.name],
              ['Namespace', o.metadata.namespace],
              ['Labels', labelText(o.metadata.labels) || '<none>']
            ];
            if (o.kind === 'Pod') {
              const c = o.spec.containers[0],
                last = o._.last;
              rows.push(
                ['Node', o.spec.nodeName || '<none>'],
                ['Status', o._.state],
                ['IP', o._.ip || '<none>'],
                ['Controlled By', o._.owner ? `ReplicaSet/${o._.owner.metadata.name}` : '<none>'],
                ['Image', c.image],
                ['Ready', o._.ready ? 'True' : 'False'],
                ['Restart Count', o._.restarts]
              );
              if (last) rows.push(['Last State', `Terminated: ${last.reason}, exit code ${last.reason === 'OOMKilled' ? 137 : 1}`]);
              if (c.resources)
                rows.push(['Requests', labelText(c.resources.requests) || '<none>'], ['Limits', labelText(c.resources.limits) || '<none>']);
              rows.push([
                'Environment',
                (c.env || []).map(e => `${e.name}=${e.value ?? '(from a ConfigMap or Secret)'}`).join(', ') ||
                  (c.envFrom ? '(from a ConfigMap or Secret)' : '<none>')
              ]);
            } else if (o.kind === 'Deployment') {
              rows.push(
                ['Selector', labelText(o.spec.selector.matchLabels)],
                [
                  'Replicas',
                  `${o.spec.replicas} desired | ${podsOf(o._.now).length} updated | ${setsOf(o).reduce((n, r) => n + readyPods(r), 0)} available`
                ],
                ['StrategyType', 'RollingUpdate (25% max unavailable, 25% max surge)'],
                ['Image', o.spec.template.spec.containers[0].image]
              );
            } else if (o.kind === 'Service') {
              rows.push(
                ['Selector', labelText(o.spec.selector) || '<none>'],
                ['Type', o.spec.type],
                ['IP', o.spec.clusterIP],
                ['Port', ports(o)],
                ['TargetPort', o.spec.ports.map(p => p.targetPort).join(',')],
                [
                  'Endpoints',
                  endpoints(o)
                    .map(p => `${p._.ip}:${o.spec.ports[0].targetPort}`)
                    .join(',') || '<none>'
                ]
              );
            } else if (o.kind === 'Node')
              rows.push(
                ['Unschedulable', !!o.spec.unschedulable],
                ['Allocatable', `cpu ${o._.size.cpu / 1000}, memory ${o._.size.memory / 1024}Gi, nvidia.com/gpu ${o._.size.gpu}`],
                ['Pods', list('Pod').filter(p => p.spec.nodeName === o.metadata.name).length]
              );
            else if (o.data)
              rows.push([
                'Data',
                Object.entries(o.data)
                  .map(([k, v]) => (o.kind === 'Secret' ? `${k}: ${v.length} bytes` : `${k}: ${v}`))
                  .join('\n' + ' '.repeat(18)) || '<none>'
              ]);
            else if (o.rules) rows.push(['Rules', o.rules.map(r => `${r.resources}: ${r.verbs}`).join('; ')]);
            const mine = events
              .filter(e => e.kind === o.kind && e.name === o.metadata.name)
              .slice(0, 8)
              .reverse();
            return html`${rows.map(([k, v]) => html`${(k + ':').padEnd(18)}<span class="${tone(String(v))}">${v}</span>\n`)}Events:${mine.length ? html`\n${mine.map(e => html`  <span class="${tone(e.type)}">${e.type.padEnd(8)}</span> ${e.reason.padEnd(18)} ${e.text}\n`)}` : '            <none>'}`;
          })
          .join('\n\n')
      );
    },
    create(a, f, ns) {
      const [what, name] = a[0] === 'secret' ? ['secret', a[2]] : a;
      if (f.filename) return verbs.apply(a, f, ns);
      if (!what || !name)
        fail(
          `error: exactly one NAME is required, got 0\nExample: kubectl create ${what === 'secret' ? 'secret generic' : what || 'deployment'} NAME`
        );
      const kind = kindOf(what),
        data = pairs(f['from-literal']);
      if (kind === 'Deployment') {
        if (!f.image) fail('error: required flag(s) "image" not set');
        const labels = { app: name },
          image = [f.image].flat()[0];
        return submit(
          {
            kind,
            metadata: meta(name, ns, labels),
            spec: {
              replicas: number(f, 'replicas', 1),
              selector: { matchLabels: labels },
              template: { metadata: { labels }, spec: { containers: [{ name: image.split('/').pop().split(':')[0], image }] } }
            }
          },
          f
        );
      }
      if (kind === 'Namespace') return submit({ kind, metadata: { name } }, f);
      if (kind === 'ConfigMap') return submit({ kind, metadata: meta(name, ns), data }, f);
      if (kind === 'Secret')
        return submit(
          { kind, metadata: meta(name, ns), type: 'Opaque', data: Object.fromEntries(Object.entries(data).map(([k, v]) => [k, btoa(v)])) },
          f
        );
      if (kind === 'ServiceAccount') return submit({ kind, metadata: meta(name, ns) }, f);
      if (kind === 'Role')
        return f.verb && f.resource
          ? submit(
              {
                kind,
                metadata: meta(name, ns),
                rules: [{ apiGroups: [''], resources: [f.resource].flat().join().split(','), verbs: [f.verb].flat().join().split(',') }]
              },
              f
            )
          : fail('error: at least one verb and one resource must be specified (--verb=get,list --resource=pods)');
      if (kind === 'RoleBinding') {
        if (!f.role || !f.serviceaccount) fail('error: a role and a subject are needed (--role=NAME --serviceaccount=NAMESPACE:NAME)');
        const [space, account] = f.serviceaccount.split(':');
        return submit(
          {
            kind,
            metadata: meta(name, ns),
            subjects: [{ kind: 'ServiceAccount', name: account, namespace: space }],
            roleRef: { kind: 'Role', name: f.role }
          },
          f
        );
      }
      fail(`error: the simulator can't create a ${what} this way. Write it as YAML and apply it.`);
    },
    run(a, f, ns) {
      if (!a[0] || !f.image) fail('error: required flag(s) "image" not set\nExample: kubectl run tmp --image=nginx');
      const pod = { kind: 'Pod', metadata: meta(a[0], ns, { run: a[0] }), spec: { containers: [{ name: a[0], image: f.image }] } };
      if (!f.rm) return submit(pod, f);
      return html`${inside({ ...pod, _: {} }, f.command || a.slice(1), ns)}\npod "${a[0]}" deleted`;
    },
    expose(a, f, ns) {
      const d = one('Deployment', a[0]?.includes('/') ? a[0] : a[1], f, ns),
        port = number(f, 'port', NaN),
        target = f['target-port'];
      return submit(
        {
          kind: 'Service',
          metadata: meta(f.name || d.metadata.name, ns, d.metadata.labels),
          spec: {
            type: f.type || 'ClusterIP',
            selector: d.spec.selector.matchLabels,
            ports: [{ port, targetPort: target ? +target || target : port }]
          }
        },
        f,
        'exposed'
      );
    },
    scale(a, f, ns) {
      if (f.replicas === undefined) fail('error: required flag(s) "replicas" not set');
      const n = number(f, 'replicas');
      return pick(a, f, ns)
        .map(d => {
          if (d.kind !== 'Deployment') fail(`error: scale works on a deployment here`);
          d.spec.replicas = n;
          return shown(d, 'scaled');
        })
        .join('\n');
    },
    set(a, f, ns) {
      const [what, ...rest] = a,
        wide = rest[0]?.includes('/') ? 1 : 2,
        refs = rest.slice(0, wide),
        args = rest.slice(wide);
      const o = pick(refs, f, ns)[0];
      if (what === 'selector') {
        o.spec.selector = pairs(args.join(',').split(','));
        return shown(o, 'selector updated');
      }
      if (o.kind !== 'Deployment') fail(`error: set ${what} works on a deployment here`);
      if (what === 'image')
        return changed(o, list => {
          for (const [name, image] of Object.entries(pairs(args)))
            for (const c of name === '*'
              ? list
              : [list.find(c => c.name === name) || fail(`error: unable to find container named "${name}"`)])
              c.image = image;
        })
          ? shown(o, 'image updated')
          : '';
      if (what === 'env')
        return changed(o, list =>
          list.forEach(c => {
            for (const [name, value] of Object.entries(pairs(args)))
              c.env = [...(c.env || []).filter(e => e.name !== name), { name, value }];
            const ref = f.from?.split('/');
            if (ref)
              c.envFrom = [
                ...(c.envFrom || []),
                kindOf(ref[0]) === 'Secret' ? { secretRef: { name: ref[1] } } : { configMapRef: { name: ref[1] } }
              ];
          })
        )
          ? shown(o, 'env updated')
          : '';
      if (what === 'resources')
        return changed(o, list =>
          list.forEach(c => {
            for (const k of ['requests', 'limits'])
              if (f[k]) c.resources = { ...c.resources, [k]: { ...c.resources?.[k], ...pairs(f[k].split(',')) } };
          })
        )
          ? shown(o, 'resource requirements updated')
          : '';
      fail('error: use set image, set env, set resources or set selector');
    },
    rollout(a, f, ns) {
      const d = one('Deployment', a[1]?.includes('/') ? a[1] : a[2], f, ns),
        sets = setsOf(d)
          .filter(r => r._.rev)
          .sort((x, y) => x._.rev - y._.rev),
        name = d.metadata.name;
      if (a[0] === 'status') {
        const ready = readyPods(d._.now);
        return ready >= d.spec.replicas
          ? html`<span class="ok">deployment "${name}" successfully rolled out</span>`
          : `Waiting for deployment "${name}" rollout to finish: ${ready} of ${d.spec.replicas} updated replicas are available...`;
      }
      if (a[0] === 'history')
        return html`${shown(d, '')}\n${table(
          ['REVISION', 'IMAGE'],
          sets.map(r => [r._.rev, r.spec.template.spec.containers[0].image])
        )}`;
      if (a[0] === 'restart') {
        d.spec.template.metadata.annotations = { 'kubectl.kubernetes.io/restartedAt': new Date().toISOString() };
        return shown(d, 'restarted');
      }
      if (a[0] !== 'undo') fail('error: use rollout status, history, undo or restart');
      const back = f['to-revision'] ? sets.find(r => r._.rev === +f['to-revision']) : sets.at(-2);
      if (!back) fail(`error: no rollout history found for deployment "${name}"`);
      d.spec.template = structuredClone(back.spec.template);
      cluster.flags.undone = true;
      return shown(d, 'rolled back');
    },
    delete(a, f, ns) {
      const items = f.filename
        ? docs().map(o => find(o.kind, o.metadata.name, o.metadata.namespace || ns) || notFound(o.kind, o.metadata.name))
        : pick(a, f, ns);
      return (
        items
          .map(o => {
            if (o.kind === 'Node' || o._.fixed) fail(`error: the simulator keeps ${o.metadata.name}`);
            if (o.kind === 'Pod') {
              if (o._.owner) cluster.flags.healed = true;
              stop(o);
            } else remove(o);
            if (o.kind === 'Namespace')
              objects.filter(x => x.metadata.namespace === o.metadata.name).forEach(x => (x.kind === 'Pod' ? stop(x) : remove(x)));
            return `${typeName(o.kind)} "${o.metadata.name}" deleted`;
          })
          .join('\n') || 'No resources found'
      );
    },
    logs(a, f, ns) {
      const ref = a[0] || fail('error: expected POD or TYPE/NAME'),
        p = /^(deploy|deployment)\//.test(ref)
          ? podsOf(one('Deployment', ref, f, ns)._.now)[0]
          : find('Pod', ref.replace(/^pods?\//, ''), ns);
      if (!p) notFound('Pod', ref);
      const c = p.spec.containers[0],
        app = appOf(c.image);
      if (f.previous || (p._.last && !p._.ready))
        return (
          p._.last?.text ||
          fail(`Error from server (BadRequest): previous terminated container "${c.name}" in pod "${p.metadata.name}" not found`)
        );
      if (p._.state !== 'Running')
        fail(`Error from server (BadRequest): container "${c.name}" in pod "${p.metadata.name}" is waiting to start: ${p._.state}`);
      return (
        app.log?.replace(/\$(\w+)/g, (_, k) => envOf(p)[k]) ||
        '/docker-entrypoint.sh: Configuration complete; ready for start up\n10.1.0.1 - - "GET / HTTP/1.1" 200 615 "-" "kube-probe/1.36"'
      );
    },
    exec(a, f, ns) {
      const p = a[0]?.includes('/') ? podsOf(one('Deployment', a[0], f, ns)._.now)[0] : find('Pod', a[0], ns) || notFound('Pod', a[0]);
      if (p?._.state !== 'Running') fail(`error: unable to upgrade connection: container not found ("${p?.spec.containers[0].name}")`);
      return inside(p, f.command || a.slice(1), ns);
    },
    label(a, f, ns) {
      const change = a.filter(x => /[=]|-$/.test(x) && !x.includes('/')),
        items = pick(
          a.filter(x => !change.includes(x)),
          f,
          ns
        );
      return items
        .map(o => {
          for (const c of change)
            if (c.includes('=')) Object.assign((o.metadata.labels ??= {}), pairs(c));
            else delete o.metadata.labels?.[c.slice(0, -1)];
          return shown(o, 'labeled');
        })
        .join('\n');
    },
    apply(a, f, ns) {
      if (!f.filename) fail('error: must specify one of -f and -k. Here: kubectl apply -f editor');
      return docs()
        .map(o => {
          const name = o.metadata.name,
            space = o.metadata.namespace || ns,
            old = find(o.kind, name, space),
            tpl = o.spec?.template;
          if (o.kind === 'Deployment') {
            const sel = o.spec?.selector?.matchLabels;
            if (!sel) fail(`The Deployment "${name}" is invalid: spec.selector: Required value`);
            if (!fits(sel, tpl?.metadata?.labels))
              fail(
                `The Deployment "${name}" is invalid: spec.template.metadata.labels: Invalid value: \`selector\` does not match template \`labels\``
              );
            if (old && hash(old.spec.selector) !== hash(o.spec.selector))
              fail(`The Deployment "${name}" is invalid: spec.selector: Invalid value: field is immutable`);
            o.spec.replicas ??= 1;
          }
          const containers = o.kind === 'Pod' ? o.spec?.containers : tpl?.spec?.containers;
          if (/Pod|Deployment/.test(o.kind) && !containers?.length)
            fail(`The ${o.kind} "${name}" is invalid: spec.containers: Required value`);
          containers?.forEach((c, i) => {
            for (const k of ['name', 'image'])
              if (!c[k]) fail(`The ${o.kind} "${name}" is invalid: spec.containers[${i}].${k}: Required value`);
          });
          if (o.kind === 'Service') {
            if (!o.spec?.ports?.length) fail(`The Service "${name}" is invalid: spec.ports: Required value`);
            o.spec.type ??= 'ClusterIP';
            o.spec.ports.forEach(p => {
              p.targetPort ??= p.port;
            });
          }
          if (!old) return submit({ ...o, metadata: clusterWide(o.kind) ? o.metadata : { ...o.metadata, namespace: space } }, f);
          const before = hash({ ...old, _: 0 });
          for (const k of ['spec', 'data', 'rules', 'subjects', 'roleRef'])
            if (o[k]) old[k] = o.kind === 'Service' ? { ...old[k], ...o[k] } : o[k];
          if (o.metadata.labels) old.metadata.labels = o.metadata.labels;
          return shown(old, hash({ ...old, _: 0 }) === before ? 'unchanged' : 'configured');
        })
        .join('\n');
    },
    edit(a, f, ns) {
      cluster.onEdit(pick(a, f, ns).map(yaml).join('\n---\n'));
      return html`<span class="dim">Opened in the YAML editor. Change it, then run: kubectl apply -f editor</span>`;
    },
    cordon: (a, f, ns) => {
      const n = pick(['node', a[0]], f, ns)[0];
      n.spec.unschedulable = true;
      return shown(n, 'cordoned');
    },
    uncordon: (a, f, ns) => {
      const n = pick(['node', a[0]], f, ns)[0];
      delete n.spec.unschedulable;
      return shown(n, 'uncordoned');
    },
    drain(a, f, ns) {
      const out = verbs.cordon(a, f, ns),
        pods = list('Pod').filter(p => p.spec.nodeName === a[0]);
      if (pods.some(p => p._.daemon) && !f['ignore-daemonsets'])
        return html`${out}\n<span class="bad">error: cannot delete DaemonSet-managed Pods (use --ignore-daemonsets to ignore)</span>`;
      const go = pods.filter(p => !p._.daemon);
      go.forEach(stop);
      return [out, ...go.map(p => `evicting pod ${p.metadata.namespace}/${p.metadata.name}`), shown(find('Node', a[0]), 'drained')].join(
        '\n'
      );
    },
    auth(a, f, ns) {
      if (a[0] !== 'can-i') fail('error: use auth can-i VERB RESOURCE');
      const who = f.as?.match(/^system:serviceaccount:([^:]+):(.+)$/),
        resource = plural(kindOf(a[2] || ''));
      if (!f.as) return 'yes';
      const roles = list('RoleBinding', ns)
        .filter(b => b.subjects.some(s => who && s.namespace === who[1] && s.name === who[2]))
        .map(b => find('Role', b.roleRef.name, ns));
      return roles.some(r =>
        r?.rules.some(
          x => (x.verbs.includes(a[1]) || x.verbs.includes('*')) && (x.resources.includes(resource) || x.resources.includes('*'))
        )
      )
        ? html`<span class="ok">yes</span>`
        : 'no';
    },
    config(a, f) {
      if (a[0] === 'set-context' && f.namespace) {
        if (!find('Namespace', f.namespace)) notFound('Namespace', f.namespace);
        context = f.namespace;
        return 'Context "microk8s" modified.';
      }
      return a[0] === 'current-context'
        ? 'microk8s'
        : fail('error: use config current-context or config set-context --current --namespace=NAME');
    },
    explain: a => EXPLAIN[a[0] && kindOf(a[0].split('.')[0])] || fail('error: try explain pod, explain deployment or explain service'),
    'api-resources': () =>
      table(
        ['NAME', 'SHORTNAMES', 'APIVERSION', 'NAMESPACED', 'KIND'],
        Object.keys(KINDS).map(k => [plural(k), KINDS[k].split(' ').slice(2).join(',') || '-', apiOf(k), !clusterWide(k), k])
      ),
    'cluster-info': () =>
      'Kubernetes control plane is running at https://127.0.0.1:16443\nCoreDNS is running at https://127.0.0.1:16443/api/v1/namespaces/kube-system/services/kube-dns:dns/proxy',
    version: () => 'Client Version: v1.36.1\nServer Version: v1.36.1'
  };

  function docs() {
    let list;
    try {
      list = loadAll(cluster.editor || '').filter(Boolean);
    } catch (e) {
      fail(`error: error parsing editor: line ${(e.mark?.line ?? 0) + 1}: ${e.reason || e.message}`);
    }
    if (!list.length) fail('error: no objects passed to apply');
    for (const o of list) {
      if (!o.kind || !o.apiVersion) fail(`error: error validating "editor": ${o.kind ? 'apiVersion' : 'kind'} not set`);
      if (!KINDS[o.kind] || o.apiVersion !== apiOf(o.kind))
        fail(
          `error: resource mapping not found: no matches for kind "${o.kind}" in version "${o.apiVersion}"${KINDS[o.kind] ? `\nUse apiVersion: ${apiOf(o.kind)}` : ''}`
        );
      if (!o.metadata?.name) fail(`error: error when creating "editor": resource name may not be empty`);
    }
    return list;
  }

  const LONG = {
    n: 'namespace',
    o: 'output',
    l: 'selector',
    f: 'filename',
    A: 'all-namespaces',
    w: 'watch',
    c: 'container',
    p: 'previous',
    it: 'stdin',
    ti: 'stdin',
    i: 'stdin',
    t: 'tty'
  };
  const SWITCH = new Set([
    'all-namespaces',
    'watch',
    'previous',
    'stdin',
    'tty',
    'rm',
    'all',
    'force',
    'show-labels',
    'ignore-daemonsets',
    'delete-emptydir-data',
    'current',
    'quiet',
    's'
  ]);
  function parse(words) {
    const args = [],
      f = {};
    for (let i = 0; i < words.length; i++) {
      if (words[i] === '--') {
        f.command = words.slice(i + 1);
        break;
      }
      const m = words[i].match(/^--?([a-zA-Z][\w-]*)(?:=(.*))?$/s);
      if (!m) {
        args.push(words[i]);
        continue;
      }
      const name = LONG[m[1]] || m[1],
        follow = args[0] === 'logs' && name === 'filename';
      const value = m[2] ?? (SWITCH.has(name) || follow || i + 1 >= words.length ? true : words[++i]);
      if (!follow) f[name] = name in f ? [f[name], value].flat() : value;
    }
    return { args, f };
  }

  // Runs one line and returns what the terminal shows.
  cluster.run = line => {
    const [command, ...pipes] = line.trim().split(/\s+\|\s+/),
      words = (command.match(/(?:[^\s"']|"[^"]*"|'[^']*')+/g) || []).map(w => w.replace(/"([^"]*)"|'([^']*)'/g, '$1$2'));
    while (words[0] === 'sudo' || words[0] === 'microk8s') words.shift();
    if (words[0] === 'k' || words[0] === 'kubectl') words.shift();
    else
      return words[0] === 'help'
        ? raw(HELP)
        : html`<span class="bad">${words[0]}: command not found.</span> This terminal knows kubectl. Type help to see what it can do.`;
    const { args, f } = parse(words),
      [verb, ...rest] = args,
      ns = f.namespace || context;
    const entry = { verb, args: rest, f, ns, text: words.join(' ') };
    let out;
    try {
      if (!verb) return raw(HELP);
      if (!Object.hasOwn(verbs, verb)) fail(`error: unknown command "${verb}" for "kubectl"`);
      if (f.watch) return html`<span class="dim">No need to watch: the cluster panel is live. Run it again without -w.</span>`;
      out = verbs[verb](rest, f, ns);
      entry.ok = true;
    } catch (e) {
      if (!(e instanceof Refused)) throw e;
      out = html`<span class="bad">${e.message}</span>`;
    }
    entry.out = String(out);
    log.push(entry);
    reconcile();
    for (const p of pipes) {
      // enough of grep, head, tail and wc to filter a table
      const [tool, ...a] = p.split(/\s+/),
        word = a
          .filter(x => !x.startsWith('-'))
          .pop()
          ?.replace(/["']/g, ''),
        lines = String(out).split('\n'),
        n = +(p.match(/\d+/) || [10])[0];
      const plain = l => l.replace(/<[^>]+>/g, '');
      out = raw(
        tool === 'grep'
          ? lines
              .filter(
                l =>
                  plain(l)
                    .toLowerCase()
                    .includes((word || '').toLowerCase()) !== a.includes('-v')
              )
              .join('\n')
          : tool === 'head'
            ? lines.slice(0, n).join('\n')
            : tool === 'tail'
              ? lines.slice(-n).join('\n')
              : tool === 'wc'
                ? String(lines.length)
                : String(out)
      );
    }
    return out instanceof String ? out : html`${out}`;
  };

  // Tab: completes a verb, a resource type or the name of something that exists.
  cluster.complete = line => {
    const words = line.split(/\s+/),
      last = words.pop(),
      [, verb, type] = words;
    const kind = type && Object.keys(KINDS).find(k => KINDS[k].split(' ').includes(type));
    const from =
      words.length < 1
        ? ['kubectl']
        : words.length === 1
          ? Object.keys(verbs)
          : /^(logs|exec)$/.test(verb)
            ? list('Pod', context).map(p => p.metadata.name)
            : kind
              ? list(kind, context).map(o => o.metadata.name)
              : Object.keys(KINDS).map(plural);
    const hits = from.filter(x => x.startsWith(last));
    let end = hits[0] || '';
    while (!hits.every(h => h.startsWith(end))) end = end.slice(0, -1);
    return { line: hits.length ? [...words, end].join(' ') + (hits.length === 1 ? ' ' : '') : line, hits };
  };

  cluster.reset = setup => {
    timers.forEach(clearTimeout);
    timers = [];
    objects = [];
    events = [];
    log = [];
    context = 'default';
    cluster.flags = {};
    for (const name of ['default', 'kube-system']) add({ kind: 'Namespace', metadata: { name } }, { fixed: true });
    NODES.forEach((name, i) => {
      add(
        { kind: 'Node', metadata: { name, labels: { 'kubernetes.io/hostname': name } }, spec: {} },
        { size: { cpu: 4000, memory: 8192, gpu: i === 2 ? 1 : 0 } }
      );
      add(
        {
          kind: 'Pod',
          metadata: { name: `calico-node-${id(5)}`, namespace: 'kube-system', labels: { 'k8s-app': 'calico-node' } },
          spec: { nodeName: name, containers: [{ name: 'calico-node', image: 'calico/node:v3.29' }] }
        },
        { state: 'Running', ready: true, restarts: 0, daemon: true, ip: `10.0.0.${11 + i}` }
      );
    });
    add(
      {
        kind: 'Pod',
        metadata: { name: `coredns-${id(5)}`, namespace: 'kube-system', labels: { 'k8s-app': 'kube-dns' } },
        spec: { nodeName: NODES[0], containers: [{ name: 'coredns', image: 'coredns/coredns:1.12' }] }
      },
      { state: 'Running', ready: true, restarts: 0, daemon: true, ip: '10.1.0.2' }
    );
    add(
      {
        kind: 'Service',
        metadata: { name: 'kubernetes', namespace: 'default' },
        spec: { type: 'ClusterIP', clusterIP: '10.152.183.1', ports: [{ port: 443, targetPort: 16443 }] }
      },
      { fixed: true, slice: id(5) }
    );
    if (setup) {
      const mine = cluster.editor;
      cluster.editor = setup;
      cluster.run('kubectl apply -f editor');
      cluster.editor = mine;
      log = [];
    }
    reconcile();
  };
  // Read-only view for the page and the missions
  Object.assign(cluster, {
    list,
    find,
    endpoints,
    ready: (name, ns = context) => {
      const d = find('Deployment', name, ns);
      return d ? readyPods(d._.now) : 0;
    },
    stop: () => timers.forEach(clearTimeout)
  });
  Object.defineProperty(cluster, 'context', { get: () => context });
  cluster.reset();
  return cluster;
}

const EXPLAIN = {
  Pod: 'KIND:     Pod\nVERSION:  v1\n\nThe smallest deployable unit: containers that share an IP address and volumes.\n\nFIELDS: metadata, spec.containers[].{name,image,env,ports,resources,readinessProbe,livenessProbe}, spec.volumes[], spec.nodeSelector',
  Deployment:
    'KIND:     Deployment\nVERSION:  apps/v1\n\nDeclarative updates for Pods and ReplicaSets.\n\nFIELDS: spec.replicas, spec.selector (required, immutable), spec.template (required), spec.strategy',
  Service:
    'KIND:     Service\nVERSION:  v1\n\nA stable address for a changing set of pods.\n\nFIELDS: spec.selector, spec.ports[].{port,targetPort,nodePort}, spec.type (ClusterIP, NodePort, LoadBalancer)'
};

const HELP = `<b>Look</b>     get TYPE [NAME] [-n NS | -A] [-o wide|yaml] [-l app=web] · describe TYPE NAME · logs POD [--previous] · get events
<b>Create</b>   create deployment web --image=nginx --replicas=3 · create namespace|configmap|secret generic|role|rolebinding · run NAME --image=IMG
         add --dry-run=client -o yaml to print the YAML instead
<b>Change</b>   scale deploy/web --replicas=5 · set image|env|resources deploy/web … · set selector svc/web app=web · label pod NAME k=v
         apply -f editor · edit deploy/web · expose deploy/web --port=80 [--target-port=8000]
<b>Roll out</b> rollout status|history|undo|restart deploy/web
<b>Test</b>     exec POD -- env · run tmp --rm -it --image=curlimages/curl -- curl http://web · auth can-i list pods --as=system:serviceaccount:NS:NAME
<b>Remove</b>   delete TYPE NAME · cordon|drain|uncordon NODE
Also: k for kubectl, Tab completes, ↑ repeats, | grep WORD filters, clear, reset`;
