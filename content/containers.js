// Containers: images, Dockerfiles, Compose and registries.
export default {
  id: 'containers', title: 'Containers (Docker → OCI)', req: 'Experience with container technologies (Docker, LXD, Kubernetes)',
  intro: 'Kubernetes runs containers. Before orchestrating them, master building small, secure, reproducible images.',
  lessons: [
    {
      id: 'c1', title: 'Containers vs VMs, images vs containers', xp: 50, min: 20, diagram: 'vmVsContainer',
      body: `<p>A <b>VM</b> virtualises hardware and boots a full OS. A <b>container</b> is a process sharing the host kernel, so it starts in milliseconds and weighs megabytes.</p>
<div class="analogy"><b>Image</b> = recipe + frozen cake layers (read-only). <b>Container</b> = a slice you're eating right now (running, with a thin writable layer on top). Many containers from one image.</div>
<p>Canonical also builds <b>LXD</b> (system containers + VMs) and <b>Rocks</b> (OCI images built with Rockcraft on Ubuntu). Same concepts.</p>`,
      steps: [
        {
          t: 'concept', h: 'Image layers, explained with a sandwich', d: 'layers',
          html: `<p>An image is a stack of <b>read-only layers</b>: Ubuntu base, then Python, then your libraries, then your code. Each Dockerfile instruction adds one layer.</p>
<p>A running container adds one thin <b>writable layer</b> on top. Delete the container and that layer is gone, which is why data must live in volumes.</p>
<div class="analogy"><b>Analogy:</b> the image is a sandwich in the fridge. Each container is someone eating a copy with their own sauce on top. The fridge sandwich never changes.</div>`
        },
        {
          t: 'example', run: true, h: 'Look inside an image',
          code: `docker pull python:3.12-slim
docker history python:3.12-slim --format "{{.Size}}\\t{{.CreatedBy}}" | head -4
docker run --rm python:3.12-slim python -c "import sys; print(sys.version)"`,
          out: `0B      CMD ["python3"]
41MB    RUN /bin/sh -c set -eux; ... install python
9.2MB   RUN /bin/sh -c set -eux; apt-get update ...
74.8MB  # debian:bookworm-slim base
3.12.12 (main, Oct  1 2026, 08:15:11) [GCC 14.2.0]`,
          note: 'Each line is a layer. Two images built on the same base share those layers on disk.'
        },
        {
          t: 'predict',
          q: 'You run <code>docker run -it ubuntu bash</code>, create <code>/hello.txt</code>, exit, then run the same command again. Is the file there?',
          a: 'No. The second command starts a new container with a new empty writable layer. The first container still exists (docker ps -a) with your file inside, but new containers always start from the clean image.'
        },
        {
          t: 'concept', h: 'Ports and isolation',
          html: `<p>A container has its own network namespace. A server listening on port 8000 inside is invisible outside until you <b>publish</b> it: <code>-p 8080:8000</code> means "host port 8080 → container port 8000".</p>
<p>Inside the container, listen on <code>0.0.0.0</code>, not <code>127.0.0.1</code>: localhost inside the container is the container itself.</p>`
        },
        {
          t: 'check',
          q: 'Your FastAPI container runs with <code>-p 8000:8000</code>, but curl from the host gets "connection reset". Uvicorn logs "Running on http://127.0.0.1:8000". Fix?',
          o: ['Start uvicorn with --host 0.0.0.0', 'Publish it with -p 127.0.0.1:8000', 'Run the container as root', 'Expose port 80 instead'],
          a: 0,
          e: "127.0.0.1 inside the container only accepts connections from inside it. 0.0.0.0 listens on the container's network interface that Docker forwards to."
        },
        {
          t: 'key',
          items: [
            'Image = read-only layers; container = image + a thin writable layer + a running process.',
            'Containers are disposable: anything written inside is lost with the container.',
            '-p HOST:CONTAINER publishes a port; servers must listen on 0.0.0.0.'
          ]
        },
        {
          t: 'mistake',
          items: [
            ['Storing uploads or models inside the container filesystem', 'Use a volume (Docker) or a PersistentVolume (Kubernetes).'],
            ['"docker run" every time and wondering where containers pile up', 'Use --rm for throwaway runs; docker ps -a shows stopped containers.']
          ]
        }
      ],
      quiz: [
        {
          q: 'Image vs container:',
          o: [
            'they are the same thing with two names',
            'image is template, container is running instance',
            'container is template, image is running instance',
            'image runs the app, container stores its data'
          ],
          a: 1, e: 'Template vs instance.'
        },
        {
          q: 'Why do containers start faster than VMs?',
          o: ['they use a smaller, faster CPU', 'no OS boot, just a process', 'their code is compiled ahead of time', 'images are always stored on SSD'],
          a: 1, e: 'They reuse the running host kernel.'
        },
        {
          q: 'Three containers run from the same 1 GB image. Roughly how much disk do the images take?',
          o: ['3 GB', '4 GB', '1 GB', 'Nothing until they write'], a: 2,
          e: 'They share the read-only layers. Each container only adds a thin writable layer.'
        },
        {
          q: '<code>docker run ubuntu</code> exits at once. Why?',
          o: [
            'The image is broken',
            'Its main process ended',
            'It needs a published port',
            'Containers stop after one second'
          ], a: 1,
          e: 'A container lives as long as its first process. bash without a terminal has nothing to read, so it ends.'
        }
      ],
      lab: {
        title: 'First containers', where: 'labs',
        steps: [
          {
            min: 30,
            t: 'Install Docker (in your terminal, then log out and back in so the docker group applies)',
            c: 'docker --version || (curl -fsSL https://get.docker.com | sh && sudo usermod -aG docker $USER)',
            how: [
              'Docker is already installed on your PC, so this only prints the version.',
              'If `docker ps` says "permission denied", run `sudo usermod -aG docker $USER`, then log out and back in.'
            ],
            see: 'Docker version 2x.x.x'
          },
          {
            t: 'Run nginx and open it', c: 'docker run -d -p 8080:80 --name web nginx && curl localhost:8080',
            how: [
              "-d runs it in the background, -p 8080:80 maps your port 8080 to the container's port 80.",
              'Also open http://localhost:8080 in the browser.'
            ],
            see: 'HTML with "Welcome to nginx!"'
          },
          {
            t: 'Look inside it', c: 'docker exec -it web bash -c "ps aux; cat /etc/os-release"',
            how: [
              '-it gives you an interactive terminal: run it in your own terminal, not in a script.',
              'Notice: nginx is PID 1 and the OS is Debian, even though your PC is Ubuntu. Same kernel, different userland.',
              'Clean up: `docker rm -f web`.'
            ],
            see: 'A short process list and PRETTY_NAME="Debian GNU/Linux …"'
          }
        ]
      },
      videos: [{ l: 'Docker in 100 seconds / crash course', q: 'docker crash course beginners' }],
      docs: [{ t: 'Docker get started', u: 'https://docs.docker.com/get-started/' }, { t: 'Rockcraft', u: 'https://documentation.ubuntu.com/rockcraft/' }]
    },
    {
      id: 'c2', title: 'Writing great Dockerfiles for ML services', xp: 80, min: 35, diagram: 'dockerFlow',
      body: `<pre>FROM python:3.12-slim AS base
WORKDIR /app
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt   # cached layer!
COPY src/ ./src
RUN useradd -m appuser
USER appuser                                          # never root
EXPOSE 8000
HEALTHCHECK CMD python -c "import urllib.request;urllib.request.urlopen('http://localhost:8000/health')"
CMD ["uvicorn", "src.app:app", "--host", "0.0.0.0", "--port", "8000"]</pre>
<ul><li><b>Layer order matters</b>: copy requirements before code, so code edits don't reinstall torch.</li>
<li><b>Multi-stage</b> builds: compile in one stage, copy only artifacts to a slim final stage.</li>
<li><b>.dockerignore</b>: exclude datasets, .git, .venv, model checkpoints you mount instead.</li>
<li>Tag with versions (<code>cvapi:0.3.1</code>), never rely on <code>latest</code> in K8s.</li></ul>`,
      steps: [
        {
          t: 'concept', h: 'The build cache, and why order matters', d: 'cache',
          html: `<p>Docker reuses a cached layer if the instruction <b>and everything before it</b> are unchanged. The first changed line invalidates every layer after it.</p>
<p>So put what changes rarely (system packages, <code>requirements.txt</code>) first, and what changes often (your code) last. Editing <code>app.py</code> then only rebuilds the final small layer instead of reinstalling torch.</p>`
        },
        {
          t: 'example', h: 'Fast rebuild vs slow rebuild',
          code: `# BAD: any code change reinstalls all dependencies
COPY . .
RUN pip install -r requirements.txt

# GOOD: dependencies cached until requirements.txt changes
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY src/ ./src`,
          out: `$ docker build -t cvapi:0.1.1 .    # after editing src/app.py
 => CACHED [3/5] COPY requirements.txt .
 => CACHED [4/5] RUN pip install --no-cache-dir -r requirements.txt
 => [5/5] COPY src/ ./src                                   0.1s`
        },
        {
          t: 'concept', h: 'Multi-stage builds: build fat, ship slim',
          html: '<p>Compilers and build tools are needed to <i>build</i> wheels, not to <i>run</i> your app. A multi-stage Dockerfile builds in a first stage, then copies only the result into a clean, small final stage.</p>'
        },
        {
          t: 'example', h: 'Two stages for a Python service',
          code: `FROM python:3.12 AS build
WORKDIR /w
COPY requirements.txt .
RUN pip wheel --wheel-dir /wheels -r requirements.txt

FROM python:3.12-slim
COPY --from=build /wheels /wheels
RUN pip install --no-cache-dir /wheels/* && rm -rf /wheels
COPY src/ /app/src
USER 1000
CMD ["uvicorn", "src.app:app", "--host", "0.0.0.0", "--port", "8000"]`,
          note: 'The final image has no gcc, no build headers, no pip cache: smaller to pull and less to attack.'
        },
        {
          t: 'predict',
          q: 'You add <code>RUN apt-get update && apt-get install -y curl</code> as the very first line after FROM. You then change only <code>src/app.py</code>. Does the apt line run again?',
          a: 'No. It is before the changed COPY, and its own text did not change, so it stays cached. Only layers from the first changed instruction onward rebuild.'
        },
        {
          t: 'check',
          q: 'Your image is 6 GB because <code>COPY . .</code> included a 5 GB datasets/ folder. Best fix?',
          o: ['Add datasets/ to .dockerignore and mount data at runtime', 'Build with docker build --squash to merge all the layers', 'Compress the folder first', 'Use a bigger disk'],
          a: 0,
          e: '.dockerignore keeps it out of the build context entirely. Data belongs in a volume or object storage, not in the image.'
        },
        {
          t: 'key',
          items: [
            'Order instructions from least to most frequently changing.',
            'Multi-stage builds keep build tools out of the runtime image.',
            'Run as a non-root USER, add .dockerignore, tag with versions.'
          ]
        },
        {
          t: 'mistake',
          items: [
            ['Using :latest in deployments', 'Pin a version tag (cvapi:0.3.1) so every node runs the same thing and rollbacks are possible.'],
            ['Secrets in ENV lines of the Dockerfile', 'They end up in the image history. Inject them at runtime (env vars, Kubernetes Secrets).']
          ]
        }
      ],
      quiz: [
        {
          q: 'Why COPY requirements.txt before the source code?',
          o: [
            'Docker copies files alphabetically, so order is required',
            'Layer caching: deps rebuild only when requirements change',
            'Security: requirements must be scanned before source',
            'Smaller image: the source layer compresses better'
          ],
          a: 1, e: 'Docker caches unchanged layers.'
        },
        {
          q: 'Running as root in a container is…',
          o: [
            'fine; containers are fully isolated',
            'a security risk; add USER',
            'required to bind to any port',
            'faster, since there are no permission checks'
          ],
          a: 1, e: 'Use a non-root user.'
        },
        {
          q: 'What is the point of a multi-stage build?',
          o: [
            'The image runs on several nodes',
            'Each stage runs in its own container at runtime',
            'It gives you one tag per stage',
            'Build tools stay out of the final image'
          ], a: 3,
          e: 'Compile in the first stage, then copy only the result into a small one: smaller, and less to attack.'
        },
        {
          q: 'Which CMD lets the app receive SIGTERM directly and stop cleanly?',
          o: [
            '<code>CMD ["uvicorn", "app:app"]</code>',
            '<code>CMD uvicorn app:app</code>',
            '<code>CMD sh -c "uvicorn app:app &"</code>',
            '<code>RUN uvicorn app:app</code>'
          ], a: 0,
          e: 'The exec form (a list) makes the app process 1. The text form starts a shell first, and the shell gets the signal.'
        }
      ],
      lab: {
        title: 'Containerise your YOLO/FastAPI inference API', where: 'reviews',
        setup: `cd {reviews}
git switch main && git pull
source venv/bin/activate
git switch -c docker/api-image`,
        note: 'Your repo already has a Dockerfile for the Streamlit app. You add a second one for the API.',
        steps: [
          {
            min: 25, t: 'Write the Dockerfile above for your service', c: '',
            how: [
              "Create Dockerfile.api at the project root (it follows the lesson's Dockerfile, adapted to your folders):",
              {
                file: 'Dockerfile.api',
                code: `FROM python:3.12-slim
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1
WORKDIR /srv
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY config.json .
COPY models ./models
COPY app ./app
RUN useradd -m appuser
USER appuser
WORKDIR /srv/app
EXPOSE 8000
HEALTHCHECK CMD python -c "import urllib.request; urllib.request.urlopen('http://localhost:8000/health')"
CMD ["uvicorn", "api:app", "--host", "0.0.0.0", "--port", "8000"]`
              },
              'requirements.txt is copied before the code, so changing api.py does not reinstall every package.',
              '.dockerignore already keeps venv, data and notebooks out of the image.'
            ]
          },
          {
            min: 15, t: 'Build and check image size',
            c: 'cd {reviews} && docker build -f Dockerfile.api -t reviews-api:0.1.0 . && docker images reviews-api',
            how: ['-f picks the Dockerfile, -t names and versions the image.', 'Build it twice: the second time every layer says CACHED.'],
            see: 'reviews-api 0.1.0 with a size around 600–900 MB.'
          },
          {
            min: 10, t: 'Run it and hit /health', c: 'docker run --rm -p 8000:8000 reviews-api:0.1.0',
            how: [
              'In a second terminal: `curl localhost:8000/health` and `curl localhost:8000/ready`.',
              `Then: \`curl -X POST localhost:8000/predict -H "Content-Type: application/json" -d '{"text":"Fits well, good fabric."}'\``,
              'Stop with Ctrl+C.'
            ],
            see: '{"status":"ok"}, {"status":"ready"} and {"label":"REAL"}'
          },
          {
            min: 20, t: 'Push to GitHub Container Registry',
            c: 'docker tag reviews-api:0.1.0 ghcr.io/{gh}/reviews-api:0.1.0 && docker push ghcr.io/{gh}/reviews-api:0.1.0',
            how: [
              'Log in first with a GitHub token that has write:packages: `gh auth token | docker login ghcr.io -u {gh} --password-stdin` (if that token lacks the scope, run `gh auth refresh -s write:packages`).',
              'The package appears under your GitHub profile → Packages. Make it public there if you want MicroK8s to pull it without a secret.'
            ],
            see: 'Pushed layers and a digest: sha256:…'
          }
        ]
      },
      videos: [{ l: 'Dockerfile best practices', q: 'dockerfile best practices multi stage python' }],
      docs: [{ t: 'Dockerfile best practices', u: 'https://docs.docker.com/build/building/best-practices/' }]
    },
    {
      id: 'c3', title: 'Volumes, networks & docker compose', xp: 60, min: 25,
      body: `<p>Containers are disposable; data must live outside them.</p>
<pre>services:
  api:
    image: cvapi:0.1.0
    ports: ["8000:8000"]
    environment: { MLFLOW_TRACKING_URI: http://mlflow:5000 }
    depends_on: [mlflow]
  mlflow:
    image: ghcr.io/mlflow/mlflow:v3.19.0
    command: mlflow server --host 0.0.0.0 --allowed-hosts mlflow:5000,localhost:5000
    volumes: ["mlruns:/mlruns"]
volumes: { mlruns: {} }</pre>
<p>Services reach each other by name (<code>http://mlflow:5000</code>) thanks to the compose network's DNS. Kubernetes Services do the same thing at cluster scale.</p>`,
      steps: [
        {
          t: 'concept', h: 'Two ways to keep data', d: 'volumes',
          html: `<ul><li><b>Named volume</b> (<code>mlruns:/mlruns</code>): Docker manages the storage. Best for databases and app data.</li><li><b>Bind mount</b> (<code>./data:/data</code>): a folder from your machine appears inside the container. Best for development and datasets you already have.</li></ul>
<p>Both survive <code>docker rm</code>. The container is disposable; the volume is not.</p>`
        },
        {
          t: 'example', run: true, h: 'Data survives a container',
          code: `docker volume create notes
docker run --rm -v notes:/data alpine sh -c 'echo hello > /data/a.txt'
docker run --rm -v notes:/data alpine cat /data/a.txt`,
          out: 'hello',
          note: 'Two different containers, same volume. The first one was deleted (--rm) but the file stayed.'
        },
        {
          t: 'concept', h: 'Container networking and DNS',
          html: `<p>Compose creates a private network for your services and a built-in DNS: each service is reachable by its <b>service name</b>. From <code>api</code>, MLflow is just <code>http://mlflow:5000</code>.</p>
<p>Only ports listed under <code>ports:</code> are reachable from your laptop. Service-to-service traffic doesn't need published ports at all.</p>`
        },
        {
          t: 'predict',
          q: 'In compose, the api calls <code>http://localhost:5000</code> to reach MLflow. What happens?',
          a: 'Connection refused. Inside the api container, localhost is the api container itself. Use the service name: http://mlflow:5000. Kubernetes works the same way with Service names.'
        },
        {
          t: 'check',
          q: 'You run <code>docker compose down -v</code>. What happens to the mlruns named volume?',
          o: ['It is deleted with the containers', 'It is kept', 'It is backed up automatically', 'It moves to the host folder'],
          a: 0, e: 'The -v flag also removes named volumes. Plain "docker compose down" keeps them.'
        },
        {
          t: 'key',
          items: [
            'Volumes and bind mounts keep data outside disposable containers.',
            'Compose services find each other by name through built-in DNS.',
            'Only publish ports you need to reach from outside.'
          ]
        },
        {
          t: 'mistake',
          items: [
            ['Using localhost between containers', 'Use the service name; each container has its own localhost.'],
            [
              'depends_on means "wait until ready"',
              'It only orders startup. Add a healthcheck with condition: service_healthy, or retry in your app.'
            ]
          ]
        }
      ],
      quiz: [
        {
          q: 'How does api reach mlflow in compose?', o: ['localhost:5000', 'http://mlflow:5000', 'public IP', 'http://host.docker.internal'], a: 1,
          e: 'Service name DNS.'
        },
        {
          q: 'The API starts before the database accepts connections. What fixes it in compose?',
          o: [
            'Listing the database first in the file',
            'A plain <code>depends_on: [db]</code> on the API service',
            'A healthcheck and <code>condition: service_healthy</code>',
            'Publishing the database port'
          ], a: 2,
          e: 'Plain <code>depends_on</code> only waits for the container to start, not for the database to be ready.'
        },
        {
          q: 'You edit code on your laptop and want to see it in the container at once. Use…',
          o: ['a named volume', 'a bind mount', 'a new image tag', 'a second network'], a: 1,
          e: 'A bind mount shows a folder of your machine inside the container, so there is nothing to rebuild.'
        },
        {
          q: 'Only the API talks to Postgres. Should compose publish port 5432?',
          o: [
            'Yes, or the API cannot connect',
            'Yes, but only on port 80',
            'No, Postgres has no port',
            'No, they share a network already'
          ], a: 3,
          e: 'Services reach each other by name. Publishing the port only adds a way in from outside.'
        }
      ],
      yaml: {
        title: 'API and database with compose',
        tpl: `services:
  api:
    [[image]]: cvapi:0.1.0
    [[ports]]: ["8000:8000"]
    environment:
      DB_URL: postgresql://app:secret@[[db]]:5432/app
    [[depends_on]]:
      db: { condition: [[service_healthy]] }
  db:
    image: postgres:17
    environment: { POSTGRES_USER: app, POSTGRES_PASSWORD: secret }
    [[healthcheck]]:
      test: ["CMD", "pg_isready", "-U", "app"]
      interval: 5s
    [[volumes]]: ["pgdata:/var/lib/postgresql/data"]
volumes:
  pgdata: {}`
      },
      lab: {
        title: 'API + MLflow with compose', where: 'reviews',
        setup: `cd {reviews}
git switch main && git pull
source venv/bin/activate`,
        steps: [
          {
            min: 30, t: 'Write the compose file and docker compose up',
            c: 'cd {reviews} && docker compose -f compose.mlflow.yml up -d && docker compose -f compose.mlflow.yml ps',
            how: [
              'Create compose.mlflow.yml next to Dockerfile.api:',
              {
                file: 'compose.mlflow.yml',
                code: `services:
  api:
    image: reviews-api:0.1.0
    ports: ["8000:8000"]
    environment:
      MLFLOW_TRACKING_URI: http://mlflow:5000
    depends_on: [mlflow]
  mlflow:
    image: ghcr.io/mlflow/mlflow:v3.19.0
    command: >
      mlflow server --host 0.0.0.0 --port 5000
      --allowed-hosts mlflow:5000,localhost:5000
      --backend-store-uri sqlite:////mlruns/mlflow.db
      --artifacts-destination /mlruns/artifacts
    ports: ["5000:5000"]
    volumes: ["mlruns:/mlruns"]
volumes:
  mlruns: {}`
              },
              '`--allowed-hosts` lists the names the server answers to: without `mlflow:5000`, MLflow 3 refuses calls from the api container.',
              'Open http://localhost:5000 (MLflow) and http://localhost:8000/docs (your API).',
              `Prove the network: \`docker compose -f compose.mlflow.yml exec api python -c "import urllib.request; print(urllib.request.urlopen('http://mlflow:5000/health').read())"\`.`,
              'Stop with `docker compose -f compose.mlflow.yml down` (add -v to also delete the volume).'
            ],
            see: `Both services "running"; the exec prints b'OK'.`
          }
        ]
      },
      videos: [{ l: 'Docker compose tutorial', q: 'docker compose tutorial' }],
      docs: [{ t: 'Compose docs', u: 'https://docs.docker.com/compose/' }]
    }
  ],
  boss: [
    { q: 'Best tag to deploy to Kubernetes:', o: ['cvapi:latest', 'cvapi:0.3.1', 'cvapi:dev', 'cvapi:stable'], a: 1, e: 'Immutable versioned tags.' },
    { q: 'Data that must survive container restarts goes in…', o: ['the image', 'a volume', '/tmp', 'env vars'], a: 1, e: 'Volumes.' },
    {
      q: 'Canonical tool to build Ubuntu-based OCI images:', o: ['Snapcraft', 'Rockcraft', 'Charmcraft', 'Packer'], a: 1,
      e: 'Rockcraft builds "rocks".'
    },
    {
      q: 'Change one line of code and the build reinstalls all packages. The cause?',
      o: [
        'COPY . . comes before the install step',
        'The base image was updated on Docker Hub',
        'The CMD is in the exec form',
        'The tag did not change'
      ], a: 0,
      e: 'A changed layer rebuilds everything after it. Copy the requirements first and the code last.'
    },
    {
      q: 'How does one compose service find another?',
      o: ['By its container ID', 'By localhost', 'By its service name', 'By its image tag'], a: 2,
      e: 'Docker runs a small DNS server in each compose network.'
    },
    {
      q: 'The app in the container listens on 127.0.0.1:8000 and is published with -p 8000:8000. From the host, curl…',
      o: ['works', 'fails', 'works only with sudo', 'returns the Docker page'], a: 1,
      e: 'Inside the container it must listen on 0.0.0.0. Its 127.0.0.1 is only reachable from the container itself.'
    }
  ]
};
