// Application and interview practice.
export default {
  id: 'apply', icon: '🎯', title: 'Application & Interview Mastery', req: 'Academic record evidence · own-words answers · written interview',
  intro: "Canonical's process is long: application questions, a written interview, a psychometric test, then technical and HR rounds. Prepare each one.",
  lessons: [
    {
      id: 'x1', title: 'Evidence pack & the application questions', xp: 80, min: 40,
      body: `<p>The form asks for high-school maths & native-language rankings (with justification), degree result with grading system, and two essays: <b>Kubernetes experience</b> and <b>Python + data/MLOps experience</b>.</p>
<ul><li>Collect: Baccalauréat score + mention, national/regional rank if any, prep-cycle (cycle préparatoire) rank, INSAT admission, current average /20 with the scale explained.</li>
<li>For each essay, prepare <b>bullet facts only</b> (projects, numbers, links). Then write the final text <b>yourself</b>.</li></ul>
<div class="callout">⚠️ The form states that using AI-generated content will disqualify the application. The AI tutor in this platform will quiz you and explain concepts. It will <b>not</b> write your application answers, and you shouldn't ask it to.</div>`,
      steps: [
        {
          t: 'concept', h: 'Facts first, words later (yours)',
          html: `<p>Strong answers are built from <b>evidence</b>: what you did, with numbers and links. Collect facts in a list now; write the final sentences yourself at the end.</p>
<p>The form forbids AI-generated content, so the tutor here only helps you check facts and practise, never writes the text.</p>`
        },
        {
          t: 'concept', h: 'Turn a project into evidence', d: 'star',
          html: '<p>Use <b>STAR</b> to organise each fact: <b>Situation</b> (context), <b>Task</b> (your responsibility), <b>Action</b> (what you did, technically), <b>Result</b> (measured outcome).</p>'
        },
        {
          t: 'example', h: 'From vague to evidence (bullets, not final text)',
          code: `VAGUE:    "Worked with Kubernetes for ML."
EVIDENCE:
- S: livestock detection, 4K drone images, small objects
- T: make training reproducible and serve the model
- A: DVC dataset, KFP pipeline (prepare/train/eval), MLflow tracking,
     FastAPI + probes on MicroK8s, Helm chart, then a charm
- R: mAP50 0.42 → 0.61 (P2 head + SAHI), one-command retrain,
     repo + PR links`,
          note: 'These are notes for you. Your final answer must be written by you, in your own words.'
        },
        {
          t: 'check', q: 'Which bullet is the strongest evidence?',
          o: [
            'Added readiness probes; rollouts went from ~5% failed requests to 0',
            'Familiar with Kubernetes',
            'Passionate about MLOps',
            'Watched a Kubernetes course'
          ],
          a: 0, e: 'Specific action + measurable result. The others are claims without proof.'
        },
        { t: 'key', items: ['Collect facts, numbers and links per requirement.', 'Organise with STAR.', 'Write the final answers yourself.'] }
      ],
      quiz: [
        {
          q: 'Who should write your application answers?',
          o: ['ChatGPT, then edit it a bit', 'You, in your own words', 'A friend who works there', 'Copied from good blogs'],
          a: 1, e: 'AI or plagiarism disqualifies you.'
        }
      ],
      lab: {
        title: 'Evidence pack', where: 'labs',
        steps: [
          {
            min: 30, t: 'Gather transcripts/rankings into one folder', c: 'mkdir -p ~/canonical-application && cd ~/canonical-application',
            how: ['Put transcripts, rankings, CV and certificates here as PDFs.']
          },
          {
            min: 45, t: 'Write bullet facts for the Kubernetes essay (after finishing K8s tracks)', c: '',
            how: [
              'In ~/canonical-application/k8s-essay.md list facts with evidence: the deployments, probes, HPA and Helm chart you built (link the repos), and what broke and how you fixed it.'
            ]
          },
          {
            min: 45, t: 'Write bullet facts for the Python/MLOps essay', c: '',
            how: ['Same in python-mlops-essay.md: tests and coverage, CI, typing, the API, MLflow runs, the charm.']
          }
        ]
      },
      videos: [{ l: 'Canonical hiring process', q: 'canonical hiring process written interview experience' }],
      docs: [
        { t: 'Canonical hiring process', u: 'https://canonical.com/careers/hiring-process' },
        { t: 'The role', u: 'https://canonical.com/careers/5703396' }
      ]
    },
    {
      id: 'x2', title: 'Technical interview drills', xp: 100, min: 45,
      body: `<p>Practise explaining out loud (use the AI tutor's <b>Mock interview</b> button):</p>
<ul><li>"Walk me through what happens when you run <code>kubectl apply -f deploy.yaml</code>."</li>
<li>"A pod is in CrashLoopBackOff. Debug it."</li><li>"Difference between a Helm chart and a Juju charm?"</li>
<li>"How would you make YOLO training reproducible and deployable on Kubernetes?"</li>
<li>"What happens, at the Linux level, when a container starts?"</li><li>Python: generators, decorators, GIL, asyncio, testing strategy.</li></ul>`,
      steps: [
        {
          t: 'concept', h: 'How to answer a technical question',
          html: '<ol><li><b>Restate</b> the question in one sentence.</li><li>Give the <b>big picture</b> first (the components involved).</li><li>Walk through it <b>step by step</b>.</li><li>Mention a <b>real example</b> from your projects.</li><li>Name a <b>trade-off or failure mode</b>.</li></ol>'
        },
        {
          t: 'example', h: 'Model answer: what happens on kubectl apply?',
          code: `1. kubectl reads deploy.yaml and sends it to the kube-apiserver (HTTPS).
2. API server authenticates me, checks RBAC, runs admission, stores the object in etcd.
3. The Deployment controller sees a new Deployment → creates a ReplicaSet.
4. The ReplicaSet controller sees 0/3 pods → creates 3 Pod objects (no node yet).
5. The scheduler assigns each pod to a node (requests, affinity, taints).
6. The kubelet on that node sees its pod → asks containerd to pull and start it.
7. Probes pass → pod Ready → its IP is added to the Service endpoints.
Trade-off: everything is asynchronous; "apply succeeded" only means stored.`,
          note: "Practise saying this in under 90 seconds, then open the tutor's Mock interview."
        },
        {
          t: 'predict',
          q: 'Interviewer: "Helm chart or Juju charm, which would you use?" What makes a good answer?',
          a: 'It depends, and say on what: Helm templates YAML for install/upgrade and is great for simple stateless apps; a charm is an operator that also handles day-2 (config changes, integrations, upgrades, backups) and can manage non-Kubernetes targets. For Charmed Kubeflow, integrations between many components are why charms fit.'
        },
        {
          t: 'check', q: "You don't know an answer in the interview. Best move?",
          o: ["Say so, reason aloud from what you know, and say how you'd find out", 'Invent something confident', 'Change the subject', 'Stay silent'],
          a: 0, e: 'Interviewers value honest reasoning and a plan to verify far more than bluffing.'
        },
        {
          t: 'key',
          items: [
            'Restate → big picture → steps → your example → trade-off.',
            'Practise out loud and time yourself.',
            "Use the tutor's Mock interview and ask it to grade you strictly."
          ]
        }
      ],
      quiz: [
        {
          q: 'kubectl apply → first component to receive the request?', o: ['kubelet', 'kube-apiserver', 'kube-scheduler', 'etcd'], a: 1,
          e: 'API server validates and stores in etcd; then controllers & scheduler react.'
        }
      ],
      lab: {
        title: 'Mock interviews', where: 'labs',
        steps: [
          {
            min: 90, t: '3 mock interviews with the AI tutor (one per day)', c: '',
            how: ['Open 🤖 Kube and say "Interview me for the Canonical K8s role, one question at a time". One session per day.']
          },
          {
            min: 20, t: 'Record yourself answering "kubectl apply" in 2 minutes', c: '',
            how: ['Use your phone or `sudo apt install obs-studio`. Watch it back: did you mention the API server, etcd, the controllers and the kubelet?']
          }
        ]
      },
      videos: [{ l: 'Kubernetes interview questions', q: 'kubernetes interview questions answers' }],
      docs: []
    }
  ],
  boss: [
    {
      q: 'Order after kubectl apply of a Deployment:',
      o: [
        'kubelet → etcd → API server → scheduler creates pods',
        'API server → etcd → controllers create RS/pods → scheduler → kubelet',
        'scheduler → API server → kubelet → controllers create RS',
        'etcd → kubectl → controllers → kubelet → API server'
      ],
      a: 1, e: "That's the full flow."
    }
  ]
};
