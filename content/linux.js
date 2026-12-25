// Linux: how Ubuntu is layered, the shell, services and packages.
export default {
  id: 'linux', title: 'Ubuntu & Linux Foundations', req: 'Experience with Linux (Debian or Ubuntu preferred)',
  intro: 'Kubernetes is "Linux processes, orchestrated". If Linux feels natural, Kubernetes stops feeling like magic.',
  lessons: [
    {
      id: 'l1', title: 'How Linux is layered (and why containers exist)', xp: 60, min: 20, diagram: 'linuxStack',
      body: `<p>A Linux system is layers: the <b>kernel</b> manages hardware, memory and processes; <b>user space</b> (shell, systemd, apt) sits on top; your apps sit on top of that.</p>
<div class="analogy"><b>Analogy:</b> the kernel is the building manager. Every process is a tenant who must ask the manager for space (memory), electricity (CPU) and doors (files, network).</div>
<p>Two kernel features matter enormously for this job:</p>
<ul><li><b>Namespaces</b>: give a process its own private view (own PID 1, own network, own filesystem root).</li>
<li><b>cgroups</b>: limit how much CPU/RAM a group of processes may use.</li></ul>
<div class="callout job"><b>For Canonical:</b> a container is just a normal Linux process in namespaces + cgroups. Say this in an interview and you will sound like you understand the stack "from kernel to application layer", which is literally in the job description.</div>`,
      steps: [
        {
          t: 'concept', h: 'What "the kernel" actually does', d: 'syscall',
          html: `<p>Your Python program can't touch the disk, the network card or RAM directly. Every time it opens a file or sends a request, it asks the kernel with a <b>system call</b> (syscall).</p>
<div class="analogy"><b>Analogy:</b> a bank. You (the program) never walk into the vault. You fill a form at the counter (<code>open()</code>, <code>read()</code>, <code>socket()</code>) and the clerk (the kernel) does it for you, after checking you're allowed.</div>
<p>This is why the kernel can isolate things: it sees every request, so it can lie to a process about what exists.</p>`
        },
        {
          t: 'example', run: true, h: 'See the syscalls of a real command',
          html: '<p><code>strace</code> prints every syscall a program makes. Try it in your terminal (install it with <code>sudo apt install strace</code> if missing):</p>',
          code: 'strace -e trace=openat,read,write cat /etc/hostname',
          out: `openat(AT_FDCWD, "/etc/hostname", O_RDONLY) = 3
read(3, "my-laptop\\n", 131072)        = 10
write(1, "my-laptop\\n", 10)            = 10
my-laptop`,
          note: '<code>cat</code> opened the file (got file descriptor 3), read it, then wrote to file descriptor 1 (your screen). Three syscalls, that is all "cat" is.'
        },
        {
          t: 'concept', h: 'Namespaces: a private view of the system', d: 'namespaces',
          html: `<p>A <b>namespace</b> makes the kernel show a process its own copy of something:</p>
<ul><li><b>PID</b>: the process thinks it is PID 1 and sees no other processes.</li><li><b>NET</b>: its own network interfaces and IP.</li><li><b>MNT</b>: its own filesystem root (<code>/</code>).</li><li><b>UTS</b>: its own hostname.</li><li><b>USER</b>: it can be "root" inside, a normal user outside.</li></ul>
<p>Put a process in all of these at once and it looks like it has its own machine. That is a container.</p>`
        },
        {
          t: 'example', h: 'Make a "container" with one command',
          html: '<p><code>unshare</code> starts a process in new namespaces. No Docker involved:</p>',
          code: `sudo unshare --pid --fork --mount-proc bash
ps aux`,
          out: `USER  PID %CPU %MEM COMMAND
root    1  0.0  0.0 bash
root    8  0.0  0.0 ps aux`,
          note: 'Inside, bash is PID 1 and sees only itself. On the host, the same bash has a normal PID like 41237. Type <code>exit</code> to leave.'
        },
        {
          t: 'predict',
          q: "You run <code>hostname inside-box</code> inside a process that has its own UTS namespace. What does the host machine's hostname become?",
          a: 'Nothing changes on the host. The UTS namespace gives the process its own hostname, so only processes in that namespace see "inside-box". This is exactly why two containers can both be called "web" without fighting.'
        },
        {
          t: 'concept', h: 'cgroups: a budget for resources',
          html: `<p>Namespaces control what a process can <b>see</b>. <b>cgroups</b> (control groups) control how much it can <b>use</b>: CPU time, memory, disk I/O, number of processes.</p>
<div class="analogy"><b>Analogy:</b> a mobile data plan. You can browse anything (namespaces decide which sites exist for you), but after 2&nbsp;GB you're cut off (cgroups).</div>
<p>When a Kubernetes pod is <b>OOMKilled</b>, that's the memory cgroup enforcing the limit you wrote in the YAML.</p>`
        },
        {
          t: 'example', h: 'Watch a memory limit kill a process',
          code: 'sudo systemd-run --scope -p MemoryMax=50M python3 -c "x = bytearray(200_000_000)"', out: 'Killed',
          note: 'Python tried to allocate 200&nbsp;MB inside a cgroup capped at 50&nbsp;MB. The kernel killed it, the same thing that happens to a pod with <code>limits.memory: 50Mi</code>.'
        },
        {
          t: 'check',
          q: 'A container can see only its own processes, but it is using all 16 CPU cores and slowing the host. Which feature is missing?',
          o: ['A cgroup CPU limit', 'A PID namespace', 'A network namespace', 'A separate kernel'], a: 0,
          e: 'It already has a PID namespace (it sees only its own processes). Limiting how much CPU it uses is the job of cgroups.'
        },
        {
          t: 'key',
          items: [
            'Programs ask the kernel for everything through system calls.',
            'Namespaces = what a process can see (PID, network, filesystem, hostname, users).',
            'cgroups = how much it can use (CPU, memory, I/O).',
            'A container = an ordinary process + namespaces + cgroups. Same kernel as the host.'
          ]
        },
        {
          t: 'mistake',
          items: [
            [
              '"A container has its own kernel."',
              "All containers share the host kernel. That is why a Linux container can't run a Windows kernel, and why containers start in milliseconds."
            ],
            [
              '"Docker invented containers."',
              'The kernel features existed first (namespaces since 2002, cgroups since 2008). Docker made them easy to use. LXD, Podman and containerd use the same features.'
            ]
          ]
        }
      ],
      quiz: [
        {
          q: 'What makes a container isolated from other processes?',
          o: ['A hypervisor', 'Kernel namespaces + cgroups', 'A separate kernel per container', 'The Docker daemon encrypting memory'],
          a: 1,
          e: 'Containers share the host kernel; namespaces isolate the view, cgroups limit resources.'
        },
        {
          q: 'Which layer talks directly to hardware?', o: ['bash', 'systemd', 'The kernel', 'apt'], a: 2,
          e: 'Only the kernel touches hardware; everything else goes through system calls.'
        },
        {
          q: '<code>uname -r</code> prints 6.8 on the host. What does it print inside a Debian container on that host?',
          o: [
            'The kernel version of Debian',
            'Nothing: containers have no kernel tools',
            'The version of the Docker engine',
            '6.8, the kernel of the host'
          ], a: 3,
          e: 'A container brings its own files and programs, but every process on the machine uses the one host kernel.'
        },
        {
          q: 'A container gets its own IP address and its own port 80. Which kernel feature does that?',
          o: ['The network namespace', 'The memory cgroup', 'The mount namespace', 'A second kernel module'], a: 0,
          e: 'Namespaces decide what a process sees. The network one gives it its own interfaces, addresses and ports.'
        }
      ],
      lab: {
        title: 'Meet your Ubuntu machine', where: 'labs',
        steps: [
          {
            t: 'Check which Ubuntu, kernel and init system you run', c: 'lsb_release -a; uname -r; ps -p 1 -o comm=',
            how: ['Open a terminal: **Ctrl+Alt+T**.', 'Run the command. `lsb_release` names your Ubuntu release, `uname -r` the Linux kernel version.'],
            see: '"Ubuntu 24.04.x LTS" and a kernel like 6.x.0-xx-generic.'
          },
          {
            min: 20, t: 'Update the system (in your terminal: it asks for your password)', c: 'sudo apt update && sudo apt upgrade -y',
            how: [
              'Type your password when sudo asks (nothing shows while you type: that is normal).',
              'apt updates .deb packages; snap refresh updates snaps such as MicroK8s.',
              'If it asks "Do you want to continue? [Y/n]", the -y already answered yes.'
            ],
            see: 'Lines ending with "Done", then "All snaps up to date" or a list of refreshed snaps.'
          },
          {
            t: 'See namespaces of your shell process', c: 'ls -l /proc/$$/ns',
            how: [
              '`$$` is the PID of your current shell.',
              'Each line is one namespace (pid, net, mnt, uts, ipc, user, cgroup). The number in brackets is its ID.',
              'Containers get new IDs for some of these; that is the whole "isolation" trick.'
            ],
            see: "About 10 symlinks like net -> 'net:[4026531840]'."
          },
          {
            t: 'See the cgroup your shell lives in', c: 'cat /proc/$$/cgroup',
            how: ['This shows which cgroup limits your shell. Docker and Kubernetes put each container in its own cgroup to cap CPU and memory.'],
            see: 'One line like 0::/user.slice/user-1000.slice/…'
          }
        ]
      },
      videos: [
        { l: 'Linux namespaces & cgroups explained', q: 'linux namespaces cgroups explained containers from scratch' },
        { l: 'Ubuntu Server crash course', q: 'ubuntu server tutorial beginners' }
      ],
      docs: [{ t: 'Ubuntu Server docs', u: 'https://ubuntu.com/server/docs' }]
    },
    {
      id: 'l2', title: 'Shell survival kit: files, permissions, processes', xp: 70, min: 30,
      body: `<p>You will spend your days in a terminal. Learn these cold:</p>
<pre>pwd · ls -la · cd · cp/mv/rm -r · mkdir -p · cat/less · grep -rn "x" .
chmod 755 f · chown user:group f · sudo
ps aux · top/htop · kill -9 PID · df -h · free -h · du -sh *
curl -s http://localhost:8000/health · ss -tlnp  (who listens on which port)
journalctl -u myservice -f  (follow service logs)</pre>
<p><b>Permissions</b> <code>rwxr-xr--</code> = owner can read/write/execute, group read/execute, others read. In numbers: r=4 w=2 x=1 → 754.</p>
<div class="analogy">Pipes <code>|</code> are conveyor belts: <code>ps aux | grep python | wc -l</code> = list processes → keep the python ones → count them.</div>
<div class="callout tip">Debugging in Kubernetes is the same skills inside a pod: <code>kubectl exec -it pod -- bash</code> then <code>ps</code>, <code>curl</code>, <code>cat</code>, <code>env</code>.</div>`,
      steps: [
        {
          t: 'concept', h: 'Everything is a file, and every file has an owner', d: 'perms',
          html: `<p>Run <code>ls -l</code> and each line starts with something like <code>-rwxr-xr--</code>. Read it in three groups of three:</p>
<ul><li><b>owner</b> (rwx): read, write, execute</li><li><b>group</b> (r-x): read and execute</li><li><b>others</b> (r--): read only</li></ul>
<p>As numbers: r=4, w=2, x=1, added per group. <code>rwx</code>=7, <code>r-x</code>=5, <code>r--</code>=4, so this file is <b>754</b>.</p>`
        },
        {
          t: 'example', run: true, h: 'Fix a "Permission denied" script',
          code: `echo 'echo hello from script' > hi.sh
./hi.sh
ls -l hi.sh
chmod u+x hi.sh
./hi.sh`,
          out: `bash: ./hi.sh: Permission denied
-rw-r--r-- 1 you you 23 Oct 20 10:00 hi.sh
hello from script`,
          note: 'The file had no <code>x</code> bit. <code>chmod u+x</code> adds execute for the owner (u). You will do exactly this for entrypoint scripts in Docker images.'
        },
        {
          t: 'check', q: 'A secret file should be readable and writable by you only. Which mode?', o: ['600', '644', '755', '777'], a: 0,
          e: '6 = rw for the owner, 0 for group and others. SSH refuses private keys that are more open than 600.'
        },
        {
          t: 'concept', h: 'Processes, PIDs and signals',
          html: `<p>Every running program is a <b>process</b> with a PID and a parent. You stop or nudge processes by sending <b>signals</b>:</p>
<ul><li><code>SIGTERM</code> (15, the default of <code>kill</code>): "please shut down cleanly".</li><li><code>SIGKILL</code> (9): "die now", can't be caught, no cleanup.</li><li><code>SIGINT</code> (2): what Ctrl+C sends.</li></ul>
<p>Kubernetes stops a pod by sending SIGTERM, waiting 30 seconds (the grace period), then SIGKILL. Your FastAPI app should finish in-flight requests when it gets SIGTERM.</p>`
        },
        {
          t: 'example', h: 'Find and stop a process',
          code: `python3 -m http.server 8000 &
ss -tlnp | grep 8000
kill %1          # SIGTERM to the background job
ps aux | grep http.server | grep -v grep || echo "gone"`,
          out: `LISTEN 0 5 0.0.0.0:8000 0.0.0.0:* users:(("python3",pid=5123,fd=3))
gone`,
          note: `<code>ss -tlnp</code> answers "who is listening on which port", the first thing to check when "the API doesn't respond".`
        },
        {
          t: 'concept', h: 'Pipes: small tools, chained', d: 'pipes',
          html: `<p>Linux tools each do one thing. The pipe <code>|</code> sends the output of one into the input of the next.</p>
<p><code>journalctl -u api --since today | grep ERROR | wc -l</code> reads as: <i>today's logs of the api service → keep error lines → count them</i>.</p>
<p>Useful filters: <code>grep</code> (keep matching lines), <code>sort</code>, <code>uniq -c</code> (count duplicates), <code>head</code>/<code>tail</code>, <code>awk '{print $1}'</code> (pick a column), <code>jq</code> (JSON).</p>`
        },
        {
          t: 'predict',
          q: "What does <code>cat access.log | awk '{print $1}' | sort | uniq -c | sort -rn | head -3</code> show?",
          a: 'The 3 IP addresses that made the most requests. awk keeps the first column (the IP), sort groups identical IPs, uniq -c counts each group, sort -rn puts the biggest counts first, head -3 keeps the top 3.'
        },
        {
          t: 'check',
          q: 'Your service hangs on shutdown and Kubernetes kills it after 30 s. Which signal did your app ignore?',
          o: ['SIGTERM', 'SIGKILL', 'SIGINT', 'SIGHUP'], a: 0,
          e: "Kubernetes sends SIGTERM first. If the app ignores it, SIGKILL follows after the grace period. SIGKILL itself can't be ignored."
        },
        {
          t: 'key',
          items: [
            'Permissions: owner/group/others × read(4)/write(2)/execute(1).',
            'kill sends SIGTERM by default; kill -9 is the last resort.',
            'ss -tlnp, ps aux, journalctl -u, df -h, free -h: the first-response toolkit.',
            'Pipes chain tiny tools into powerful one-liners.'
          ]
        },
        {
          t: 'mistake',
          items: [
            ['chmod 777 to "fix" permission errors', 'Give the minimum: usually u+x for scripts, 600 for secrets, 644 for config.'],
            ['kill -9 as the first move', 'Try plain kill (SIGTERM) first so the program can flush data and close connections.']
          ]
        }
      ],
      quiz: [
        {
          q: 'chmod 640 file gives…',
          o: ['owner rw, group r, others nothing', 'owner rwx, group rw, others nothing', 'everyone read', 'owner r, group rw'],
          a: 0, e: '6=rw, 4=r, 0=none.'
        },
        {
          q: 'Which command shows which process listens on port 8000?', o: ['ls -p', 'ss -tlnp', 'df -h', 'chmod'], a: 1,
          e: 'ss -tlnp: TCP, listening, numeric, with process.'
        },
        {
          q: 'How do you follow logs of a systemd service named api?', o: ['tail api', 'journalctl -u api -f', 'systemctl logs api', 'cat /var/api'],
          a: 1, e: 'journalctl -u &lt;unit&gt; -f streams logs.'
        },
        {
          q: '<code>./run.sh</code> answers "Permission denied", but <code>bash run.sh</code> works. What is missing?',
          o: [
            'The read bit on the file',
            'A sudo in front of it',
            'The execute bit on the file',
            'The .sh extension in PATH'
          ], a: 2,
          e: '<code>chmod u+x run.sh</code>. With bash in front, bash only has to read the file.'
        }
      ],
      lab: {
        title: 'Terminal drills', where: 'labs',
        steps: [
          {
            t: 'Create a project tree in one command', c: 'mkdir -p {dir}/demo/{src,tests,data} && (tree {dir}/demo || ls -R {dir}/demo)',
            how: ['The `{src,tests,data}` part is brace expansion: bash turns it into three folders.', 'If `tree` is missing: `sudo apt install tree`.'],
            see: 'demo with src, tests and data inside.'
          },
          {
            t: 'Find every "import" line in a Python project', c: `grep -rn "^import\\|^from" {reviews} --include=*.py --exclude-dir=venv`,
            how: [
              'Search your real Fake Review project instead of an empty folder.',
              '-r recursive, -n line numbers, --include only .py files, --exclude-dir skips the virtualenv.'
            ],
            see: 'file:line:import … for every import in app/ and tests/.'
          },
          {
            t: 'Run a Python web server in background and find it', c: 'python3 -m http.server 8000 & ss -tlnp | grep 8000',
            how: [
              'The `&` runs the server in the background so you get your prompt back.',
              '`ss -tlnp` lists listening TCP ports with the process that owns them.'
            ],
            see: 'A line with 0.0.0.0:8000 and users:(("python3",pid=…)).'
          },
          {
            t: 'Kill it', c: 'kill %1',
            how: ['`%1` means "job number 1" of this shell. `jobs` lists them.', 'Run `ss -tlnp | grep 8000` again: nothing should be listening now.'],
            see: '[1]+ Terminated python3 -m http.server 8000'
          }
        ]
      },
      videos: [{ l: 'Linux command line full course', q: 'linux command line full course freecodecamp' }],
      docs: [{ t: 'Ubuntu command line for beginners', u: 'https://ubuntu.com/tutorials/command-line-for-beginners' }]
    },
    {
      id: 'l3', title: 'systemd, apt and snaps (the Ubuntu way)', xp: 70, min: 30,
      body: `<p><b>apt</b> installs Debian packages (<code>.deb</code>) from Ubuntu archives. <b>snap</b> is Canonical's universal package: self-contained, auto-updating, confined. MicroK8s, Juju and LXD are all distributed as snaps, so you <i>must</i> be fluent.</p>
<pre>sudo apt install -y git jq        # .deb packages
snap find microk8s ; sudo snap install microk8s --classic
snap list ; snap info juju ; sudo snap refresh
# channels: latest/stable, 1.35/stable, edge…  →  --channel=1.35/stable</pre>
<p><b>systemd</b> runs services. A unit file turns your Python API into a real service:</p>
<pre>[Unit]
Description=My FastAPI
[Service]
ExecStart=/usr/bin/python3 -m uvicorn app:app --port 8000
Restart=always
[Install]
WantedBy=multi-user.target</pre>
<div class="analogy"><code>Restart=always</code> is a tiny version of Kubernetes self-healing: if the process dies, restart it. Kubernetes does that across many machines.</div>`,
      steps: [
        {
          t: 'concept', h: 'apt vs snap in one picture', d: 'aptSnap',
          html: `<p><b>apt</b> installs <code>.deb</code> packages that share system libraries. Small and fast, but one app's upgrade can need a library another app doesn't like.</p>
<p><b>snap</b> bundles the app with its own libraries, runs it confined, and updates it automatically from a <b>channel</b> (<code>1.35/stable</code>, <code>latest/edge</code>…).</p>
<div class="analogy"><b>Analogy:</b> apt is a shared kitchen (everyone uses the same pans). A snap is a bento box: everything it needs is inside, sealed.</div>`
        },
        {
          t: 'example', h: 'Pin MicroK8s to a Kubernetes version',
          code: `snap info microk8s | grep -A3 channels
sudo snap install microk8s --classic --channel=1.35/stable
snap list microk8s`,
          out: `channels:
  1.36/stable: v1.36.1  2026-09-30
  1.35/stable: v1.35.4  2026-09-12
Name      Version  Rev   Tracking     Publisher
microk8s  v1.35.4  7600  1.35/stable  canonical✓`,
          note: 'The channel decides what auto-updates bring you. Staying on <code>1.35/stable</code> means you get 1.35 bug fixes but never a surprise jump to 1.36.'
        },
        {
          t: 'concept', h: 'systemd: the supervisor of your machine',
          html: `<p>systemd is PID 1 on Ubuntu. It starts services at boot, restarts them when they crash, and collects their logs in the <b>journal</b>.</p>
<p>A <b>unit file</b> is a small declaration: what to run, as which user, what to do if it dies. Then you control it with <code>systemctl start|stop|restart|status|enable</code>.</p>
<p>This is "desired state" on one machine: you declare <i>"this must be running"</i>, systemd makes it so. Kubernetes is the same idea for a whole cluster.</p>`
        },
        {
          t: 'example', h: 'Your API as a service, step by step',
          code: `sudo tee /etc/systemd/system/cvapi.service <<'EOF'
[Unit]
Description=CV API
After=network.target
[Service]
User=you
WorkingDirectory=/home/you/cvapi
ExecStart=/home/you/cvapi/.venv/bin/uvicorn app:app --port 8000
Restart=always
[Install]
WantedBy=multi-user.target
EOF
sudo systemctl daemon-reload
sudo systemctl enable --now cvapi
systemctl status cvapi --no-pager | head -3`,
          out: `● cvapi.service - CV API
     Loaded: loaded (/etc/systemd/system/cvapi.service; enabled)
     Active: active (running) since Mon 2026-10-20 10:12:03 UTC; 2s ago`,
          note: '<code>enable --now</code> = start now and at every boot. <code>daemon-reload</code> is needed after editing a unit file.'
        },
        {
          t: 'predict',
          q: 'With <code>Restart=always</code>, you run <code>sudo kill -9 $(pgrep -f uvicorn)</code>. What does <code>systemctl status cvapi</code> show a few seconds later?',
          a: 'Active (running) again, with a new PID. systemd noticed the process died and restarted it. In <code>journalctl -u cvapi</code> you would see "Main process exited, status=9/KILL" followed by "Started CV API". That is self-healing on a single machine.'
        },
        {
          t: 'check',
          q: 'You edited cvapi.service but systemctl still uses the old command. What did you forget?',
          o: ['sudo systemctl daemon-reload', 'sudo snap refresh', 'sudo apt update', 'chmod +x on the unit file'],
          a: 0, e: 'systemd caches unit files. daemon-reload re-reads them; then restart the service.'
        },
        {
          t: 'key',
          items: [
            'apt = shared .deb packages; snap = self-contained, confined, auto-updating, with channels.',
            'MicroK8s, Juju and LXD ship as snaps: know snap install/info/refresh and --channel.',
            'systemd keeps services alive (Restart=always) and stores their logs (journalctl -u).'
          ]
        },
        {
          t: 'mistake',
          items: [
            [
              'Running your API in a terminal with nohup',
              'Make it a systemd service: it restarts on crash, starts at boot, and logs go to the journal.'
            ],
            ['Installing microk8s without a channel in a project', 'Pin a channel so the cluster version only changes when you decide.']
          ]
        }
      ],
      quiz: [
        {
          q: 'How is MicroK8s distributed?', o: ['apt .deb', 'pip package', 'snap', 'Docker image only'], a: 2,
          e: 'sudo snap install microk8s --classic'
        },
        {
          q: 'What does --classic mean for a snap?',
          o: [
            'Installs the older, long-term-support release',
            'Less strict confinement (full system access)',
            'Runs the app inside a desktop GUI sandbox',
            'Uses the classic Debian package (.deb) format'
          ],
          a: 1,
          e: 'Classic snaps run without strict sandboxing, needed for tools like microk8s/juju CLIs.'
        },
        {
          q: 'Restart=always in a systemd unit…',
          o: [
            'reboots the machine if the process crashes',
            'restarts the process if it exits',
            'restarts the process once every hour',
            'is ignored unless the unit is enabled'
          ],
          a: 1, e: 'systemd supervises and restarts it.'
        },
        {
          q: 'A service should start at every boot and also right now. Which command does both?',
          o: [
            '<code>systemctl start api</code>',
            '<code>systemctl enable --now api</code>',
            '<code>systemctl daemon-reload</code>',
            '<code>systemctl restart --boot api</code>'
          ], a: 1,
          e: '<code>enable</code> is for the next boots, <code>start</code> is for now, and <code>--now</code> does both at once.'
        }
      ],
      lab: {
        title: 'Make your CV API a systemd service', where: 'labs',
        note: 'You make a tiny API here on purpose: this lab is about systemd, not about your app.',
        steps: [
          {
            min: 15, t: 'Write a tiny FastAPI app.py with /health', c: 'cd {dir} && python3 -m venv venv && venv/bin/pip install fastapi uvicorn',
            how: [
              'Create the venv inside the lab folder, then write app.py there:',
              {
                file: 'app.py',
                code: `from fastapi import FastAPI

app = FastAPI()


@app.get("/health")
def health():
    return {"status": "ok"}`
              },
              'Test it by hand first: `venv/bin/uvicorn app:app --port 8000`, then `curl localhost:8000/health` in a second terminal. Stop it with Ctrl+C.'
            ],
            see: '{"status":"ok"}'
          },
          {
            t: 'Create /etc/systemd/system/cvapi.service (content above)', c: 'sudo nano /etc/systemd/system/cvapi.service',
            how: [
              'systemd needs absolute paths, and should run it as you, not root. Paste this (change nothing):',
              {
                file: '/etc/systemd/system/cvapi.service',
                code: `[Unit]
Description=Canonical Academy lab API
After=network.target

[Service]
User={user}
WorkingDirectory={dir}
ExecStart={dir}/venv/bin/uvicorn app:app --port 8000
Restart=always

[Install]
WantedBy=multi-user.target`
              },
              'In nano: paste with Ctrl+Shift+V, save with Ctrl+O then Enter, quit with Ctrl+X.'
            ]
          },
          {
            t: 'Start & enable it', c: 'sudo systemctl daemon-reload && sudo systemctl enable --now cvapi',
            how: [
              'daemon-reload makes systemd read the new file; enable --now starts it and starts it again at every boot.',
              'Check: `systemctl status cvapi` and `curl localhost:8000/health`.'
            ],
            see: 'Active: active (running)'
          },
          {
            t: 'Kill the process and watch systemd bring it back', c: 'sudo pkill -f uvicorn; sleep 2; systemctl status cvapi',
            how: [
              'Note the Main PID in `systemctl status cvapi`, kill uvicorn, wait 2 seconds, look again.',
              'Logs: `journalctl -u cvapi -n 20`.',
              'Clean up when done: `sudo systemctl disable --now cvapi && sudo rm /etc/systemd/system/cvapi.service`.'
            ],
            see: 'Active again, with a new Main PID: Restart=always brought it back.'
          }
        ]
      },
      videos: [
        { l: 'Snaps explained', q: 'what are snap packages ubuntu snapcraft explained' },
        { l: 'systemd services tutorial', q: 'systemd service unit file tutorial' }
      ],
      docs: [
        { t: 'Snap documentation', u: 'https://snapcraft.io/docs' },
        { t: 'Create your first snap', u: 'https://ubuntu.com/tutorials/create-your-first-snap' }
      ]
    }
  ],
  boss: [
    { q: 'A container on Ubuntu uses…', o: ['its own kernel', 'the host kernel', 'a VM kernel', 'no kernel'], a: 1, e: 'Shared host kernel.' },
    {
      q: 'Install the Juju CLI on Ubuntu:',
      o: ['pip install juju', 'sudo snap install juju', 'apt install juju-cli', 'docker run juju'],
      a: 1, e: 'Juju ships as a snap.'
    },
    { q: 'Which limits RAM of a process group?', o: ['namespaces', 'cgroups', 'chmod', 'apt'], a: 1, e: 'cgroups = resource limits.' },
    { q: 'Numeric permission for rwxr-x---', o: ['750', '755', '640', '770'], a: 0, e: '7,5,0' },
    {
      q: '<code>ps aux | grep api | wc -l</code>: what does | do?',
      o: [
        'Runs the commands on different CPUs',
        'Writes the output to a file',
        'Runs the second one only if the first fails',
        'Sends the output of one command into the next'
      ], a: 3,
      e: 'Small tools, connected: that is the idea of the shell.'
    },
    {
      q: 'A process ignores SIGTERM. What does <code>kill -9</code> do?',
      o: ['The kernel ends it at once', 'Asks it again, more loudly', 'Restarts it', 'Lowers its priority'], a: 0,
      e: 'SIGKILL cannot be caught, so there is no cleanup either. Try SIGTERM first.'
    }
  ]
};
