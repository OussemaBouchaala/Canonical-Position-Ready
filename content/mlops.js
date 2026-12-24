// MLOps: MLflow, Kubeflow Pipelines, DVC, Feast and orchestrators.
export default {
  id: 'mlops', title: 'MLOps Stack: Kubeflow, MLflow, DVC, Feast, Airflow',
  req: 'Kubeflow, MLFlow, DVC, Feast · Airflow/Temporal · data pipelines',
  intro: 'Your strongest area: you already train YOLO models and use DVC. Now industrialise it on Kubernetes.',
  lessons: [
    {
      id: 'm1', title: 'The MLOps lifecycle', xp: 60, min: 20, diagram: 'mlops',
      body: `<p>MLOps = DevOps for models: reproducible data, tracked experiments, automated pipelines, versioned models, monitored serving.</p>
<table class="matrix"><tr><th>Need</th><th>Tool (Canonical-supported)</th></tr>
<tr><td>Version data</td><td>DVC</td></tr><tr><td>Reuse features online/offline</td><td>Feast</td></tr>
<tr><td>Run multi-step training on K8s</td><td>Kubeflow Pipelines</td></tr><tr><td>Track runs, params, metrics, models</td><td>MLflow</td></tr>
<tr><td>Hyperparameter tuning</td><td>Katib (Kubeflow)</td></tr><tr><td>Serve models</td><td>KServe</td></tr>
<tr><td>General workflow orchestration</td><td>Airflow / Temporal</td></tr></table>
<div class="callout job">Your story: "In my livestock project I did X with DVC; I rebuilt it as a Kubeflow pipeline with MLflow tracking on MicroK8s." That's exactly the product the team ships.</div>`,
      steps: [
        {
          t: 'concept', h: 'Why a notebook is not a product',
          html: `<p>A model in a notebook answers "can this work?". Production asks more: can someone <b>rebuild</b> it from scratch, <b>compare</b> it with last month's model, <b>deploy</b> it safely, and <b>notice</b> when it gets worse?</p>
<p>MLOps is the set of habits and tools that make those answers "yes".</p>`
        },
        {
          t: 'concept', h: 'The loop, not the line', d: 'mlops',
          html: '<p>Data → features → training → tracking → registry → serving → <b>monitoring</b>, and monitoring feeds back into new data and retraining. The feedback arrow is what turns a project into an operated system.</p>'
        },
        {
          t: 'example', h: 'Your livestock project mapped to tools',
          code: `raw drone images ──► DVC (versioned dataset v3)
tiles + labels    ──► KFP step "prepare" (container)
YOLO training     ──► KFP step "train" on 1 GPU, logs to MLflow
best.pt + mAP50   ──► MLflow registry: livestock-detector v7 @champion
FastAPI service   ──► KServe / your Deployment loads @champion
drift on new farm ──► alert → new data → pipeline re-run`,
          note: 'This is the exact story to tell in the interview, with your numbers.'
        },
        {
          t: 'predict',
          q: "Six months later, a farmer reports worse detections. With only a notebook and best.pt on your laptop, what can't you answer?",
          a: "Which data and parameters produced that model, whether the data changed since, and how the current model compares with earlier ones. Without versioned data (DVC), tracked runs (MLflow) and a pipeline (KFP), you can't reproduce or compare."
        },
        {
          t: 'check', q: 'Which part of the loop catches "the model got worse on new farms"?',
          o: ['Monitoring (drift/quality metrics on live data)', 'The training step, because it computes the metrics', 'The Dockerfile', 'The model registry'],
          a: 0, e: 'Only monitoring of live inputs/outputs reveals degradation after deployment.'
        },
        {
          t: 'key',
          items: [
            'MLOps = reproducible data, tracked experiments, automated pipelines, versioned models, monitored serving.',
            "Kubeflow (pipelines, Katib, KServe, notebooks) + MLflow are Canonical's supported stack.",
            'The feedback loop (monitor → retrain) is the "Ops" part.'
          ]
        },
        {
          t: 'mistake',
          items: [
            [
              `"Our model is in Git LFS, that's MLOps"`,
              'Versioning the artifact is one piece; you also need data versions, run tracking and a repeatable pipeline.'
            ]
          ]
        }
      ],
      quiz: [
        { q: 'Hyperparameter tuning in Kubeflow:', o: ['KServe', 'Katib', 'Feast', 'Dex'], a: 1, e: 'Katib.' },
        { q: 'Serving models in Kubeflow:', o: ['KServe', 'Katib', 'DVC', 'Argo'], a: 0, e: 'KServe.' },
        {
          q: 'A model scored 0.61 in training and does worse every month in production, with the same code. Most likely?',
          o: [
            'The weights file is wearing out',
            'Python was updated',
            'The live data has changed (drift)',
            'The GPU is getting old'
          ], a: 2,
          e: 'New farms, seasons or cameras: the data moves away from the training set. Monitor it, and retrain.'
        },
        {
          q: 'Which three things must you version to reproduce a training run?',
          o: ['Code, laptop and editor', 'Code, data and settings', 'Weights, logo and README', 'Metrics, plots and slides'], a: 1,
          e: 'Git for code, DVC for data, MLflow for parameters: together they give you the same model again.'
        }
      ],
      lab: {
        title: 'Map your project', where: 'labs',
        steps: [
          {
            min: 20, t: 'Draw your livestock pipeline and label which tool owns each step', c: '',
            how: [
              'Draw your Fake Review pipeline on paper or excalidraw.com: data (CSV) → cleaning/features → training (notebook) → model file → API → monitoring.',
              'Label each box with the tool that would own it in production: DVC (data), MLflow (runs + registry), Kubeflow Pipelines (training), KServe or your charmed API (serving), Prometheus/Grafana (monitoring).',
              "Save it as {dir}/pipeline.png; you reuse it in m3's README."
            ]
          }
        ]
      },
      videos: [{ l: 'MLOps explained', q: 'mlops explained lifecycle' }],
      docs: [{ t: 'Canonical MLOps', u: 'https://canonical.com/mlops' }]
    },
    {
      id: 'm2', title: 'MLflow: tracking & model registry', xp: 90, min: 30,
      body: `<pre>import mlflow
mlflow.set_tracking_uri("http://mlflow:5000")
mlflow.set_experiment("livestock-yolo")
with mlflow.start_run():
    mlflow.log_params({"imgsz": 1280, "p2_head": True, "sahi": True})
    results = model.train(...)
    mlflow.log_metric("mAP50", results.box.map50)
    mlflow.log_artifact("runs/detect/train/weights/best.pt")
    mlflow.pytorch.log_model(model.model, name="model",
                             registered_model_name="livestock-detector")</pre>
<p>In the registry, <b>aliases</b> such as <code>@champion</code> and <code>@challenger</code> point to a version. Your serving code loads <code>models:/livestock-detector@champion</code>, so promotions need no code change.</p>`,
      steps: [
        {
          t: 'concept', h: 'Runs, experiments, artifacts',
          html: `<ul><li><b>Experiment</b>: a folder for one problem ("livestock-yolo").</li><li><b>Run</b>: one training execution with its <b>params</b> (inputs: imgsz, epochs), <b>metrics</b> (outputs: mAP50, loss per epoch) and <b>artifacts</b> (files: weights, plots).</li></ul>
<p>The MLflow UI then lets you sort 50 runs by mAP50 and open the exact parameters of the best one.</p>`
        },
        {
          t: 'example', h: 'Log metrics per epoch',
          code: `import mlflow
mlflow.set_experiment("livestock-yolo")
with mlflow.start_run(run_name="p2-head-1280"):
    mlflow.log_params({"imgsz": 1280, "epochs": 3})
    for epoch, m in enumerate([0.41, 0.55, 0.61]):
        mlflow.log_metric("mAP50", m, step=epoch)
    mlflow.log_artifact("runs/detect/train/weights/best.pt")`,
          out: `$ mlflow ui --port 5000
# Run "p2-head-1280": params imgsz=1280, epochs=3 · mAP50 0.61 (chart over 3 steps) · artifact best.pt`
        },
        {
          t: 'concept', h: 'The model registry and aliases', d: 'registry',
          html: `<p>Registering a model gives it a name and numbered <b>versions</b>. An <b>alias</b> such as <code>@champion</code> is a movable pointer to one version.</p>
<p>Serving code loads <code>models:/livestock-detector@champion</code>. To promote v8, move the alias. No redeploy, no code change, and moving it back is an instant rollback.</p>`
        },
        {
          t: 'predict', q: 'v8 is @champion and causes errors. What is the fastest safe fix?',
          a: 'Move @champion back to v7 (one API call or a click in the UI). Serving picks up v7 on its next load. This is the model equivalent of kubectl rollout undo.'
        },
        {
          t: 'check', q: 'Which belongs in log_params rather than log_metric?',
          o: ['Learning rate you chose', 'Validation loss', 'mAP50 per epoch', 'Inference latency per image'], a: 0,
          e: 'Params are inputs you set before training; metrics are measured results, often over steps.'
        },
        {
          t: 'key',
          items: [
            'Params = inputs, metrics = measured outputs over steps, artifacts = files.',
            'Registry = named, versioned models; aliases (@champion) decouple serving from versions.',
            'Charmed MLflow deploys the tracking server + database + object storage with Juju.'
          ]
        },
        {
          t: 'mistake',
          items: [
            ['Logging only the final metric', 'Log per epoch with step= so you can see overfitting curves.'],
            ['Hard-coding a model version in serving code', "Load by alias so promotions don't need code changes."]
          ]
        }
      ],
      quiz: [
        {
          q: 'Why register models with aliases?',
          o: [
            'MLflow finds and loads aliased models faster',
            'serving loads "@champion" without code changes',
            'aliases compress the stored model files',
            'PyTorch needs an alias to load weights'
          ],
          a: 1, e: 'Decouple deploy from code.'
        },
        {
          q: 'Fifty runs, and you want the best mAP50 with its exact settings. How?',
          o: [
            'Open the notebooks one by one and compare them',
            'Look at the newest weights file',
            'Train everything again',
            'Sort the runs by the metric in the MLflow UI'
          ], a: 3,
          e: 'This is why you log the params and metrics of every run, also of the bad ones.'
        },
        {
          q: 'Where should model files go when several people use one MLflow server?',
          o: ['Object storage such as S3 or MinIO', 'Each person’s laptop', 'The SQL database, next to the metrics', 'The Git repository'], a: 0,
          e: 'The database keeps params and metrics; big files go to the artifact store that everyone can reach.'
        },
        {
          q: 'In MLflow 3, <code>log_model(model, name="model")</code> returns an object. What is its <code>model_uri</code> for?',
          o: [
            'Opening the page of the run in the browser',
            'Downloading the training data',
            'Loading or registering exactly that model',
            'Paying for storage'
          ], a: 2,
          e: 'Use that URI instead of building the path by hand: <code>mlflow.sklearn.load_model(info.model_uri)</code>.'
        }
      ],
      lab: {
        title: 'Track a real YOLO run', where: 'reviews',
        setup: `cd {reviews}
git switch main && git pull
source venv/bin/activate
git switch -c mlops/mlflow`,
        steps: [
          {
            min: 20, t: 'Run MLflow locally (compose from the containers track)',
            c: 'cd {reviews} && docker compose -f compose.mlflow.yml up -d mlflow',
            how: ['That is the compose file from c3. Open http://localhost:5000.']
          },
          {
            min: 25, t: 'Log params/metrics/weights of one training', c: '',
            how: [
              "Turn the notebook's training cell into train.py at the project root and log to MLflow:",
              {
                file: 'train.py',
                code: `import sys

import mlflow
import mlflow.sklearn
import pandas as pd
from sklearn.compose import ColumnTransformer
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.metrics import f1_score
from sklearn.model_selection import train_test_split
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import FunctionTransformer, StandardScaler
from sklearn.svm import LinearSVC

sys.path.insert(0, "app")
from text_features import behavior_features, clean_texts, to_frame  # noqa: E402


def build_pipeline(C):  # same as notebooks/pipeline.ipynb
    features = ColumnTransformer([
        ("words", Pipeline([("clean", FunctionTransformer(clean_texts)), ("tfidf", TfidfVectorizer(max_features=5000, ngram_range=(1, 2)))]), "text"),
        ("style", Pipeline([("extract", FunctionTransformer(behavior_features)), ("scale", StandardScaler())]), "text"),
    ])
    return Pipeline([("frame", FunctionTransformer(to_frame)), ("features", features), ("svm", LinearSVC(C=C))])


C = float(sys.argv[1]) if len(sys.argv) > 1 else 0.1
mlflow.set_tracking_uri("http://localhost:5000")
mlflow.set_experiment("fake-reviews")
df = pd.read_csv("data/fake reviews dataset.csv")
X, y = df["text_"].astype(str), (df["label"] == "OR").astype(int)
X_tr, X_te, y_tr, y_te = train_test_split(X, y, test_size=0.2, random_state=42, stratify=y)
with mlflow.start_run():
    pipe = build_pipeline(C).fit(X_tr, y_tr)
    mlflow.log_param("C", C)
    mlflow.log_metric("f1", f1_score(y_te, pipe.predict(X_te)))
    # cloudpickle, because the pipeline contains our own functions
    mlflow.sklearn.log_model(pipe, name="model", serialization_format="cloudpickle")`
              },
              '`venv/bin/pip install mlflow`, then `venv/bin/python train.py 0.1`.'
            ],
            see: 'A run in the fake-reviews experiment with C and f1.'
          },
          {
            t: 'Compare 2 runs in the UI (P2 head vs not)', c: 'venv/bin/python train.py 0.01 && venv/bin/python train.py 1',
            how: [
              'In the MLflow UI select the runs → Compare. Which C wins on F1?',
              'Register the best one: open the run → model → Register model as "fake-reviews".'
            ]
          }
        ]
      },
      videos: [{ l: 'MLflow tutorial', q: 'mlflow tutorial tracking model registry' }],
      docs: [
        { t: 'Charmed MLflow docs', u: 'https://documentation.ubuntu.com/charmed-mlflow/en/latest/' },
        { t: 'MLflow docs', u: 'https://mlflow.org/docs/latest/' }
      ]
    },
    {
      id: 'm3', title: 'Kubeflow Pipelines (KFP v2)', xp: 120, min: 40,
      body: `<p>Each step = a containerised component; the pipeline = a DAG Kubeflow runs as pods.</p>
<pre>from kfp import dsl, compiler

@dsl.component(base_image="python:3.12", packages_to_install=["pandas"])
def prepare(out_data: dsl.Output[dsl.Dataset]):
    ...

@dsl.component(base_image="ghcr.io/you/yolo-train:0.1")
def train(data: dsl.Input[dsl.Dataset], epochs: int) -> float:
    ...; return map50

@dsl.pipeline(name="livestock")
def pipe(epochs: int = 50):
    d = prepare()
    t = train(data=d.outputs["out_data"], epochs=epochs)
    t.set_accelerator_type("nvidia.com/gpu").set_accelerator_limit(1)

compiler.Compiler().compile(pipe, "pipe.yaml")</pre>
<p>Upload <code>pipe.yaml</code> in the Kubeflow UI or with the KFP client, run it, inspect each step's logs and artifacts.</p>`,
      steps: [
        {
          t: 'concept', h: 'A pipeline is a graph of containers', d: 'kfpDag',
          html: `<p>Each <b>component</b> is a Python function that KFP packages into a container. Outputs of one become inputs of the next, and that dependency graph (a DAG) decides what runs in parallel and in which order.</p>
<p>Every step runs as its own pod, so each can have its own image, CPU/GPU and memory.</p>`
        },
        {
          t: 'example', h: 'Pass data between steps',
          code: `from kfp import dsl

@dsl.component(base_image="python:3.12")
def make_numbers(n: int) -> list:
    return list(range(n))

@dsl.component(base_image="python:3.12")
def total(xs: list) -> int:
    return sum(xs)

@dsl.pipeline(name="tiny")
def tiny(n: int = 5):
    nums = make_numbers(n=n)
    total(xs=nums.output)`,
          out: `Run "tiny" (n=5)
  make_numbers  ✔  output: [0, 1, 2, 3, 4]
  total         ✔  output: 10`,
          note: 'Small values are passed as parameters; large files (datasets, models) as Artifacts, which KFP stores in object storage (MinIO in Charmed Kubeflow).'
        },
        {
          t: 'predict',
          q: 'Your pipeline has steps download → (train_a, train_b) → compare. How long does it take if download=2 min, each train=10 min, compare=1 min?',
          a: "About 13 minutes, not 23. train_a and train_b don't depend on each other, so KFP runs them in parallel pods after download, then compare."
        },
        {
          t: 'concept', h: "Caching: don't redo finished work",
          html: '<p>KFP caches a step when its component and inputs are identical to a previous successful run. Change only the training epochs, and the download/prepare steps are skipped instantly.</p>'
        },
        {
          t: 'check',
          q: 'A component imports pandas but fails with ModuleNotFoundError in the cluster, though it works locally. Fix?',
          o: [
            'Add packages_to_install=["pandas"] or use an image that has it',
            'Install pandas on every node of the cluster with apt or pip',
            'Run the pipeline again',
            'Give it a GPU'
          ],
          a: 0,
          e: "Each component runs in its own container; your laptop's environment doesn't exist there."
        },
        {
          t: 'key',
          items: [
            'Component = containerised function; pipeline = DAG of components.',
            'Independent steps run in parallel; artifacts flow through object storage.',
            'Caching skips unchanged steps; GPUs are requested per step.'
          ]
        },
        {
          t: 'mistake',
          items: [
            [
              'Putting the whole training script in one giant component',
              'Split prepare/train/evaluate so steps can be cached, retried and inspected separately.'
            ]
          ]
        }
      ],
      quiz: [
        {
          q: 'Each pipeline component runs as…', o: ['a Python thread', 'a pod/container', 'a separate VM', 'a cron job'], a: 1,
          e: 'Containerised steps on K8s.'
        },
        {
          q: 'How do you give a step a GPU?',
          o: ['set_accelerator_limit', 'setting env GPU=1', 'impossible in KFP', 'a Helm chart value'],
          a: 0, e: 'KFP v2 accelerator API.'
        },
        {
          q: 'You change only the last step and run the pipeline again. Why is it so fast?',
          o: [
            'KFP skips all tests',
            'The earlier steps come from the cache',
            'KFP runs a small part of the data only',
            'The GPU remembers the data'
          ], a: 1,
          e: 'A step with the same code and the same inputs is not run again.'
        },
        {
          q: 'Two steps must share a 3 GB dataset. How?',
          o: ['As a string parameter', 'Through a global variable', 'By printing it in the logs', 'As a Dataset artifact'], a: 3,
          e: 'KFP puts artifacts in object storage and gives the next step a path. Parameters are for small values.'
        }
      ],
      lab: {
        title: 'Flagship project: your pipeline', where: 'reviews',
        note: 'Charmed Kubeflow wants about 16 GB of RAM for itself. With 16 GB in total, close everything else first, or use a cloud VM (8 vCPU, 32 GB).',
        steps: [
          {
            min: 180, t: 'Deploy Charmed Kubeflow on MicroK8s (needs ~16GB RAM; else use a cloud VM)',
            c: 'see documentation.ubuntu.com/charmed-kubeflow → Get started',
            how: [
              'Follow documentation.ubuntu.com/charmed-kubeflow → Get started; it uses Juju 3.6 on MicroK8s 1.32. Charmed Kubeflow supports fewer Kubernetes versions than MicroK8s offers, so use the versions on that page, ideally in a fresh VM.',
              'Before deploying: `microk8s enable dns hostpath-storage metallb:10.64.140.43-10.64.140.49 rbac`.',
              'Watch progress with `juju status --watch 5s` (it takes 20–40 minutes).'
            ]
          },
          {
            min: 90, t: 'Write prepare → train → evaluate components', c: '',
            how: [
              'Create pipelines/review_pipeline.py with the KFP v2 SDK (`pip install kfp`): three @dsl.component functions (prepare: split the CSV; train: fit the Pipeline with C as input; evaluate: compute F1) chained in a @dsl.pipeline.',
              'Compile: `python pipelines/review_pipeline.py` writes pipeline.yaml; upload it in the Kubeflow UI → Pipelines.'
            ]
          },
          {
            min: 30, t: 'Log to MLflow from the train step', c: '',
            how: [
              'Inside train: `mlflow.set_tracking_uri("http://mlflow-server.kubeflow.svc.cluster.local:5000")` and log as in m2. Charmed MLflow integrates with Kubeflow through Juju.'
            ]
          },
          {
            min: 45, t: 'Publish repo with diagram + README: this is your CV line', c: '',
            how: ['README: the diagram from m1, how to run the pipeline, a screenshot of the run graph and of MLflow.']
          }
        ]
      },
      videos: [
        { l: 'Kubeflow Pipelines tutorial', q: 'kubeflow pipelines v2 tutorial' },
        { l: 'Charmed Kubeflow demo', q: 'charmed kubeflow canonical demo' }
      ],
      docs: [
        { t: 'Charmed Kubeflow docs', u: 'https://documentation.ubuntu.com/charmed-kubeflow' },
        { t: 'KFP docs', u: 'https://www.kubeflow.org/docs/components/pipelines/' }
      ]
    },
    {
      id: 'm4', title: 'DVC, Feast & workflow orchestrators', xp: 80, min: 30,
      body: `<pre>dvc init && dvc add data/raw
dvc remote add -d s3 s3://bucket/dvc
dvc push            # data to S3/MinIO, .dvc pointer to git
dvc repro           # rerun pipeline stages that changed (dvc.yaml)</pre>
<p><b>Feast</b>: define features once, serve them offline (training) and online (low-latency inference), so there's no training/serving skew.</p>
<p><b>Airflow</b> (DAGs in Python, schedule-oriented) vs <b>Temporal</b> (durable code workflows) vs <b>KFP</b> (ML on K8s). Know when each fits.</p>`,
      steps: [
        {
          t: 'concept', h: 'DVC: Git for data, without putting data in Git', d: 'dvcFlow',
          html: `<p><code>dvc add data/raw</code> moves the data to a cache and writes a tiny <code>data/raw.dvc</code> file with its hash. You commit the small file to Git and <code>dvc push</code> the real data to S3/MinIO.</p>
<p>Checking out an old commit + <code>dvc pull</code> brings back the exact dataset of that day.</p>`
        },
        {
          t: 'example', h: "Go back to last month's dataset",
          code: `git log --oneline -- data/raw.dvc
git checkout 3f1a2b9 -- data/raw.dvc
dvc pull data/raw
dvc status`,
          out: `9c0d1e2 Add farm B images
3f1a2b9 Initial 2,400 annotated tiles
Data and pipelines are up to date.`
        },
        {
          t: 'concept', h: 'Feast and orchestrators',
          html: `<p><b>Feast</b> keeps feature definitions in one place and serves the same values for training (offline store) and for live predictions (online store). This prevents <b>training/serving skew</b>: the model seeing different feature logic in production than in training.</p>
<p><b>Airflow</b>: time-scheduled DAGs ("every night at 2am"). <b>Temporal</b>: long-running, durable code workflows. <b>KFP</b>: ML pipelines on Kubernetes with artifacts and caching.</p>`
        },
        {
          t: 'predict',
          q: 'In training, "avg_weight_7d" was computed with pandas over 7 days. In production, a developer recomputes it in SQL over the last 7 rows. What goes wrong?',
          a: 'Training/serving skew: 7 rows is not 7 days, so the live feature differs from what the model learned. Accuracy silently drops. Defining the feature once (Feast) avoids this.'
        },
        {
          t: 'check',
          q: 'You need to retrain every Sunday and also run an ad-hoc GPU pipeline. Reasonable combination?',
          o: ['A scheduler (Airflow or a recurring KFP run) triggering a KFP pipeline', 'A cron job on your laptop that starts the training script every Sunday', 'Only DVC', 'Feast'],
          a: 0,
          e: 'KFP runs the ML steps on Kubernetes; scheduling can come from KFP recurring runs or an orchestrator like Airflow.'
        },
        {
          t: 'key',
          items: [
            'DVC versions data by hash; Git stores the pointer, remote storage stores the data.',
            'Feast = one definition of features for training and serving.',
            'Pick orchestrators by need: Airflow (schedules), Temporal (durable workflows), KFP (ML on K8s).'
          ]
        },
        { t: 'mistake', items: [['git add on a 10 GB dataset', 'Use dvc add and dvc push; commit only the .dvc file.']] }
      ],
      quiz: [
        {
          q: 'Feast mainly solves…',
          o: [
            'GPU scheduling for training jobs',
            'training/serving skew of features',
            'logging and tracing of pipelines',
            'auth between ML microservices'
          ],
          a: 1, e: 'Same feature definitions offline & online.'
        },
        {
          q: 'dvc push uploads…',
          o: ['your code to GitHub', 'data to remote storage', 'the Docker image to GHCR', 'the model to the MLflow registry'],
          a: 1, e: 'Data/artifacts to remote.'
        },
        {
          q: 'What does Git store after <code>dvc add data/raw</code>?',
          o: [
            'A small .dvc file with a hash',
            'The whole dataset',
            'A zip of the dataset',
            'Only the folder name in .gitignore'
          ], a: 0,
          e: 'The data goes to the cache and then to the remote. The hash says which version belongs to this commit.'
        },
        {
          q: 'An order process waits three days for a human approval and must survive restarts. Which tool fits?',
          o: ['DVC', 'Feast', 'Temporal', 'A cron job'], a: 2,
          e: 'Temporal keeps the state of long-running workflows. Airflow is better at schedules, KFP at ML steps.'
        }
      ],
      lab: {
        title: 'DVC + MinIO on K8s', where: 'reviews',
        setup: `cd {reviews}
git switch main && git pull
source venv/bin/activate
git switch -c mlops/dvc`,
        steps: [
          {
            min: 60, t: 'Deploy MinIO on MicroK8s and use it as DVC remote', c: 'microk8s enable minio && venv/bin/pip install "dvc[s3]"',
            how: [
              'Get the MinIO credentials: `kubectl -n minio-operator get secret -o name` then read the access/secret keys; port-forward the API: `kubectl -n minio-operator port-forward svc/minio 9000:80`.',
              'Create a bucket "dvc" in the MinIO console, then:',
              {
                code: `dvc init
dvc remote add -d minio s3://dvc
dvc remote modify minio endpointurl http://localhost:9000
dvc remote modify --local minio access_key_id <access-key>
dvc remote modify --local minio secret_access_key <secret-key>
dvc add "data/fake reviews dataset.csv"
git add data/.gitignore "data/fake reviews dataset.csv.dvc" .dvc && git commit -m "Track dataset with DVC"
dvc push`
              },
              '--local keeps the keys out of git.',
              'MicroK8s 1.35 marked its minio addon as deprecated. If your version no longer has it, use a folder as the remote: `dvc remote add -d store ~/dvc-store`. Everything else stays the same.'
            ],
            see: 'N files pushed'
          }
        ]
      },
      videos: [
        { l: 'DVC tutorial', q: 'dvc data version control tutorial' },
        { l: 'Feast feature store intro', q: 'feast feature store tutorial' },
        { l: 'Airflow intro', q: 'apache airflow tutorial beginners' }
      ],
      docs: [{ t: 'DVC', u: 'https://dvc.org/doc' }, { t: 'Feast', u: 'https://docs.feast.dev/' }]
    }
  ],
  boss: [
    {
      q: 'Canonical packages Kubeflow as…',
      o: ['an official Helm chart per component', 'Charmed Kubeflow (Juju bundle)', 'a prebuilt Ubuntu VM image', 'a pip package (kubeflow)'],
      a: 1, e: 'Charmed Kubeflow bundle.'
    },
    { q: 'Experiment tracking:', o: ['Feast', 'MLflow', 'KServe', 'Dex'], a: 1, e: 'MLflow.' },
    { q: 'DAG of containerised ML steps on K8s:', o: ['KFP', 'DVC', 'Feast', 'Prometheus'], a: 0, e: 'Kubeflow Pipelines.' },
    {
      q: 'You must know exactly which images trained model v7. Which pair answers it?',
      o: [
        'The model file and its size',
        'The Git commit and the DVC hash',
        'The run name and the date',
        'The pod name and its logs'
      ], a: 1,
      e: 'Log the commit in the MLflow run; the .dvc file in that commit points to the data.'
    },
    {
      q: 'Which part of Kubeflow serves a model behind an HTTP endpoint?',
      o: ['Katib', 'Notebooks', 'Pipelines', 'KServe'], a: 3,
      e: 'KServe serves, Katib tunes, Pipelines runs the steps.'
    },
    {
      q: 'The new model has a better mAP but answers in 900 ms instead of 90 ms. Promote it?',
      o: [
        'Not before you check what latency users accept',
        'Yes, the metric it was trained for decides',
        'Yes, users never notice',
        'No, new models are always worse'
      ], a: 0,
      e: 'A model is good when it meets every requirement, not just the metric it was trained for.'
    }
  ]
};
