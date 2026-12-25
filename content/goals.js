// What the learning is for: the two job posts with the tracks that train each requirement, the portfolio, and the badges.
// base = how much of a requirement the CV already shows before any lesson.
export const JOBS = [
  {
    title: 'Python and Kubernetes Software Engineer – Data, Workflows, AI/ML & Analytics', short: 'Python & Kubernetes', url: 'https://canonical.com/careers/5703396',
    reqs: [
      { label: 'Software delivery using Python', tracks: ['python'], base: 60 },
      { label: 'Kubernetes (the form asks you to describe your experience)', tracks: ['containers', 'k8s1', 'k8s2'], base: 5 },
      { label: 'Linux, Debian or Ubuntu preferred', tracks: ['linux'], base: 30 },
      { label: 'MLOps: Kubeflow, MLflow, DVC, Feast, Airflow', tracks: ['mlops'], base: 40 },
      { label: 'Canonical stack: MicroK8s, Juju, charms, snaps', tracks: ['canonical'], base: 0 },
      { label: 'Distributed systems: observability, identity, tracing', tracks: ['k8s2'], base: 5 },
      { label: 'Work on an open source project', tracks: ['oss'], base: 0 },
      { label: 'Software quality and testing', tracks: ['python'], base: 25 },
      { label: 'Academic evidence and answers in your own words', tracks: ['apply'], base: 20 }
    ]
  },
  {
    title: 'Python Engineer', short: 'Python Engineer', url: 'https://canonical.com/careers/5143074',
    reqs: [
      { label: 'Thoroughly designed, modern, maintainable Python', tracks: ['python', 'pyeng'], base: 50 },
      { label: 'Detail orientation with a focus on performance', tracks: ['pyeng'], base: 15 },
      { label: 'Linux, Debian or Ubuntu preferred', tracks: ['linux'], base: 30 },
      { label: 'Container technologies: LXD, Docker, Kubernetes', tracks: ['containers', 'k8s1'], base: 35 },
      { label: 'Deep quality and test engineering', tracks: ['python'], base: 20 },
      { label: 'REST and gRPC APIs, SQL and NoSQL stores', tracks: ['pyeng'], base: 55 },
      { label: 'Debian and Ubuntu packaging, build systems', tracks: ['pyeng', 'linux'], base: 5 },
      { label: 'Other languages: Go or Rust, C or C++', tracks: ['pyeng'], base: 35 },
      { label: 'Academic record, communication and written answers', tracks: ['apply'], base: 20 }
    ]
  }
];

// What a recruiter can open and check. Ticks are saved by id.
export const PORTFOLIO = [
  { id: 'api', t: 'Computer vision API on Kubernetes, with Helm, probes and /metrics' },
  { id: 'pipeline', t: 'Kubeflow pipeline that logs to MLflow, in a public repo' },
  { id: 'charm', t: 'Your own charm' },
  { id: 'prs', t: '2 or 3 merged upstream pull requests' },
  { id: 'tool', t: 'A profiled and packaged Python tool (snap)' },
  { id: 'cv', t: 'CV updated with numbers' }
];

export const BADGES = [
  { id: 'first', icon: 'footprints', t: 'First steps', d: 'Complete a lesson', test: s => s.lessons >= 1 },
  { id: 'linux', icon: 'square-terminal', t: 'Penguin', d: 'Finish the Linux track', test: s => s.track('linux') },
  { id: 'py', icon: 'code', t: 'Pythonista', d: 'Finish the Python track', test: s => s.track('python') },
  { id: 'box', icon: 'box', t: 'Containerised', d: 'Finish the Containers track', test: s => s.track('containers') },
  { id: 'helm', icon: 'ship-wheel', t: 'Helmsman', d: 'Finish Kubernetes Core', test: s => s.track('k8s1') },
  { id: 'prod', icon: 'server', t: 'Production ready', d: 'Finish Kubernetes in Production', test: s => s.track('k8s2') },
  { id: 'ml', icon: 'workflow', t: 'MLOps engineer', d: 'Finish the MLOps track', test: s => s.track('mlops') },
  { id: 'charm', icon: 'circle-dot', t: 'Charmer', d: 'Finish the Canonical track', test: s => s.track('canonical') },
  { id: 'oss', icon: 'git-pull-request', t: 'Upstream', d: 'Finish the Open Source track', test: s => s.track('oss') },
  { id: 'pyeng', icon: 'wrench', t: 'Engineer', d: 'Finish the Python Engineer track', test: s => s.track('pyeng') },
  { id: 'sim5', icon: 'terminal', t: 'Cluster operator', d: 'Complete 5 simulator missions', test: s => s.missions >= 5 },
  { id: 'heal', icon: 'heart-pulse', t: 'Self-healer', d: 'Delete a pod and watch it come back', test: s => s.healed },
  { id: 'boss', icon: 'crown', t: 'Boss slayer', d: 'Win 3 boss battles', test: s => s.bosses >= 3 },
  { id: 'flash', icon: 'layers', t: 'Memory palace', d: 'Review 50 cards', test: s => s.flashReviews >= 50 },
  { id: 'streak', icon: 'flame', t: 'On fire', d: 'Study 7 days in a row', test: s => s.streak >= 7 },
  { id: 'tutor', icon: 'message-circle', t: 'Curious mind', d: 'Ask Kube 10 questions', test: s => s.tutorQs >= 10 },
  { id: 'ready', icon: 'trophy', t: 'Canonical-ready', d: 'Reach a 90% job match', test: s => s.match >= 90 }
];
