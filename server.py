"""Canonical Academy local server. Python standard library only; it listens on this computer only.

- Serves the app on http://localhost:8768 (index.html, css/, js/, content/, vendor/ and nothing else).
- Saves progress to progress.json, with a copy per day in backups/ (kept 21 days).
- Passes tutor questions to the AI provider chosen in the app. Keys stay in config.json and never reach the page.
- Finds lesson videos that allow embedding.
- Off by default, Linux only: runs lab commands and streams their output.
"""
import datetime, getpass, json, os, platform, posixpath, re, secrets, shutil, signal, subprocess, sys, threading, time, webbrowser
import urllib.error, urllib.parse, urllib.request
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer

ROOT = os.path.dirname(os.path.abspath(__file__))
PORT = int(os.environ.get("CA_PORT", 8768))
PROGRESS, CONFIG, LOG, VIDEOS = (os.path.join(ROOT, name) for name in ("progress.json", "config.json", "activity_log.csv", "videos_cache.json"))
BACKUPS = os.path.join(ROOT, "backups")
LOCK = threading.Lock()


class Problem(Exception):
    """An answer other than 200: Problem(404, error="not found")."""
    def __init__(self, status, **body):
        super().__init__(body.get("error", ""))
        self.status, self.body = status, body


def read_json(path, default=None):
    try:
        with open(path, encoding="utf-8") as f:
            return json.load(f)
    except (OSError, ValueError):
        return {} if default is None else default


def write_json(path, data):
    """Write to a private temporary file first, so a crash never leaves half a file behind."""
    tmp = path + ".tmp"
    with open(os.open(tmp, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600), "w", encoding="utf-8") as f:
        json.dump(data, f, ensure_ascii=False, indent=1)
    os.replace(tmp, path)


# ---------- progress
def backup(tag=""):
    """Copy progress.json before it changes: once a day, and always when tagged."""
    os.makedirs(BACKUPS, exist_ok=True)
    now = datetime.datetime.now()
    target = os.path.join(BACKUPS, f"progress-{tag}-{now:%Y-%m-%d_%H%M%S}.json" if tag else f"progress-{now:%Y-%m-%d}.json")
    if os.path.exists(PROGRESS) and not os.path.exists(target):
        shutil.copy(PROGRESS, target)
    for f in os.scandir(BACKUPS):
        if f.name.startswith("progress-") and f.stat().st_mtime < time.time() - 21 * 86400:
            os.remove(f.path)


def get_progress(_):
    with LOCK:
        state = read_json(PROGRESS)
    return {"rev": state.pop("_rev", 0), "state": state}


def save_progress(d):
    new = d.get("state")
    if not (isinstance(new, dict) and isinstance(new.get("xp", 0), (int, float)) and isinstance(new.get("done", {}), dict)):
        raise Problem(400, error="This is not a progress file.")
    with LOCK:
        old = read_json(PROGRESS)
        rev = old.pop("_rev", 0)
        if d.get("baseRev") != rev:  # another tab saved first: the page merges both and tries again
            raise Problem(409, rev=rev, state=old)
        backup("before-import" if new.get("epoch", 0) != old.get("epoch", 0) else "")
        write_json(PROGRESS, {**new, "_rev": rev + 1})
        if new.get("xp", 0) != old.get("xp", 0):
            first = not os.path.exists(LOG)
            with open(LOG, "a", encoding="utf-8") as f:
                if first:
                    f.write("timestamp,xp,lessons_done,missions,bosses\n")
                counts = ",".join(str(len(new.get(k, {}))) for k in ("done", "missions", "bosses"))
                f.write(f"{datetime.datetime.now().isoformat(timespec='seconds')},{new.get('xp', 0)},{counts}\n")
    return {"ok": True, "rev": rev + 1}


def reset_progress(_):
    with LOCK:
        backup("before-reset")
        write_json(PROGRESS, {"epoch": int(time.time() * 1000), "start": datetime.date.today().isoformat(), "_rev": read_json(PROGRESS).get("_rev", 0) + 1})
    return {"ok": True}


# ---------- AI tutor
MAX_TOKENS = 8000  # models that think first count their thinking in this limit
PROVIDERS = {
    "gemini": {"label": "Google Gemini (free tier)", "base": "https://generativelanguage.googleapis.com/v1beta/openai",
               "model": "gemini-flash-latest", "key_url": "https://aistudio.google.com/apikey"},
    "groq": {"label": "Groq (free tier)", "base": "https://api.groq.com/openai/v1",
             "model": "openai/gpt-oss-120b", "key_url": "https://console.groq.com/keys"},
    "openrouter": {"label": "OpenRouter (free models)", "base": "https://openrouter.ai/api/v1",
                   "model": "openrouter/free", "key_url": "https://openrouter.ai/keys"},
    "ollama": {"label": "Ollama (runs on your PC, free)", "base": "http://localhost:11434/v1",
               "model": "llama3.2", "key_url": "https://ollama.com/download", "no_key": True},
    "anthropic": {"label": "Anthropic Claude (paid)", "base": "https://api.anthropic.com/v1",
                  "model": "claude-sonnet-5-6", "key_url": "https://console.anthropic.com/settings/keys"},
}
RETIRED = {"gemini-2.5-flash", "gemini-2.5-pro", "gemini-2.5-flash-lite", "llama-3.3-70b-versatile"}  # shut down in 2026: use the default instead


def load_config():
    c = read_json(CONFIG)
    if "providers" not in c:  # the first version knew Anthropic only: {"api_key", "model"}
        old = {k: c[k] for k in ("api_key", "model") if c.get(k)}
        c = {**{k: v for k, v in c.items() if k not in old}, "provider": "anthropic" if "api_key" in old else "gemini", "providers": {"anthropic": old} if old else {}}
    if c.get("provider") not in PROVIDERS:
        c["provider"] = "gemini"
    for saved in c["providers"].values():
        if saved.get("model") in RETIRED:
            del saved["model"]
    return c


def ai_settings(_=None):
    c, out = load_config(), {}
    for name, p in PROVIDERS.items():
        saved = c["providers"].get(name, {})
        key = saved.get("api_key", "")
        out[name] = {"label": p["label"], "key_url": p["key_url"], "no_key": p.get("no_key", False), "default_model": p["model"], "model": saved.get("model") or p["model"],
                     "base_url": saved.get("base_url") or p["base"], "hasKey": bool(key), "keyHint": f"…{key[-4:]}" if len(key) > 8 else ""}
    return {"provider": c["provider"], "providers": out}


def save_ai_settings(d):
    c, name = load_config(), d.get("provider")
    if name not in PROVIDERS:
        raise Problem(400, error="Unknown provider.")
    c["provider"], saved = name, c["providers"].setdefault(name, {})
    given = {k: (d.get(k) or "").strip() for k in ("api_key", "model", "base_url")}
    if not PROVIDERS[name].get("no_key"):
        given.pop("base_url")  # a key only ever goes to its own provider
    elif given["base_url"] and not re.match(r"https?://", given["base_url"]):
        raise Problem(400, error="The server address must start with http:// or https://.")
    saved.update({k: v for k, v in given.items() if v})
    if d.get("clear_key"):
        saved.pop("api_key", None)
    write_json(CONFIG, c)
    return ai_settings()


class Provider:
    """One AI provider with its saved settings; what is typed in the settings form but not saved yet comes first."""
    def __init__(self, typed):
        c = load_config()
        self.name = typed.get("provider") or c["provider"]
        if self.name not in PROVIDERS:
            raise Problem(400, error="Unknown provider.")
        p, saved = PROVIDERS[self.name], c["providers"].get(self.name, {})
        pick = lambda key: (typed.get(key) or saved.get(key) or "").strip()
        self.key, self.model = pick("api_key"), pick("model") or p["model"]
        self.base = (p.get("no_key") and pick("base_url") or p["base"]).rstrip("/")
        self.claude = self.name == "anthropic"  # the others all speak the OpenAI format
        if not self.key and not p.get("no_key"):
            raise Problem(400, error="Add an API key first.")

    def call(self, path, body=None, timeout=60):
        headers = {"User-Agent": "CanonicalAcademy/2.0", "Accept": "application/json, text/event-stream", "Content-Type": "application/json"}
        headers.update({"x-api-key": self.key, "anthropic-version": "2023-06-01"} if self.claude else {"Authorization": f"Bearer {self.key or 'none'}"})
        try:
            return urllib.request.urlopen(urllib.request.Request(self.base + path, json.dumps(body).encode() if body else None, headers), timeout=timeout)
        except urllib.error.HTTPError as e:
            raise Problem(502, error=self.explain(e)) from None
        except OSError as e:
            raise Problem(502, error=f"Could not reach {self.base}: {getattr(e, 'reason', e)}") from None

    def explain(self, e):
        text = e.read().decode(errors="replace")
        try:
            j = json.loads(text)
            j = j[0] if isinstance(j, list) else j
            error = j.get("error", j)
            text = str(error.get("message", error) if isinstance(error, dict) else error)
        except (ValueError, IndexError, AttributeError):
            pass
        advice = {401: " Check the API key in the AI settings.", 403: " Check the API key in the AI settings.", 404: f" {self.model} may be gone: choose another model in the AI settings.",
                  429: " The free limit is used up for now: wait a little, or choose another model or provider."}.get(e.code, "")
        return f"{e.code}: {text[:300]}{advice}"

    def ask(self, system, messages, stream):
        if system and not self.claude:
            messages = [{"role": "system", "content": system}, *messages]
        body = {"model": self.model, "max_tokens": MAX_TOKENS, "stream": stream, "messages": messages, **({"system": system} if system and self.claude else {})}
        return self.call("/messages" if self.claude else "/chat/completions", body, timeout=300 if stream else 60)

    def text(self, j):
        """The text in one answer, or in one piece of a streamed answer."""
        if self.claude:
            return j.get("delta", {}).get("text") or "".join(b.get("text", "") for b in j.get("content", []))
        choice = (j.get("choices") or [{}])[0]
        return (choice.get("delta") or choice.get("message") or {}).get("content") or ""


def ai_models(d):
    p = Provider(d)
    with p.call("/models") as r:
        j = json.load(r)
    ids = sorted({m.get("id", "").removeprefix("models/") for m in j.get("data", [])} - {""})
    if p.name == "gemini":
        ids = [i for i in ids if re.match(r"gem(ini|ma)-", i) and not re.search(r"embedding|image|tts|live|audio|robotics", i)]
    if p.name == "openrouter":
        ids = ["openrouter/free", *sorted((i for i in ids if i != "openrouter/free"), key=lambda i: (not i.endswith(":free"), i))]
    return {"models": ids}


def ai_test(d):
    p, start = Provider(d), time.time()
    with p.ask("", [{"role": "user", "content": "Reply with exactly: OK"}], stream=False) as r:
        reply = p.text(json.load(r))
    return {"ok": True, "model": p.model, "reply": reply.strip()[:80], "ms": round((time.time() - start) * 1000)}


def clean_messages(messages):
    """What providers accept: user and assistant turns that alternate and start with the user."""
    out = []
    for m in messages if isinstance(messages, list) else []:
        role, text = (m.get("role"), m.get("content")) if isinstance(m, dict) else (None, None)
        if role not in ("user", "assistant") or not isinstance(text, str) or not (out or role == "user"):
            continue
        if out and out[-1]["role"] == role:
            out[-1]["content"] += f"\n\n{text[:20000]}"
        else:
            out.append({"role": role, "content": text[:20000]})
    return out


def chat(d):
    p, messages = Provider({}), clean_messages(d.get("messages"))
    if not messages:
        raise Problem(400, error="Type a question first.")
    answer = p.ask(str(d.get("system") or "")[:8000], messages, stream=True)

    def events():
        with answer:
            for line in answer:
                line = line.decode(errors="replace").strip()
                if not line.startswith("data:") or line.endswith("[DONE]"):
                    continue
                try:
                    j = json.loads(line[5:])
                except ValueError:
                    continue
                if error := j.get("error"):
                    yield {"error": str(error.get("message", error) if isinstance(error, dict) else error)}
                    return
                if text := p.text(j):
                    yield {"t": text}
        yield {"done": True}
    return events()


# ---------- lesson videos
YOUTUBE = os.environ.get("CA_YT_BASE", "https://www.youtube.com")  # changed by the tests


def fetch(url):
    headers = {"User-Agent": "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36",
               "Accept-Language": "en-US,en;q=0.9", "Cookie": "SOCS=CAI; CONSENT=YES+1"}
    with urllib.request.urlopen(urllib.request.Request(url, headers=headers), timeout=15) as r:
        return r.read().decode(errors="replace")


def video_facts(page):
    """Length, views and age per video, from the data block of the search page. Empty when YouTube changes its format."""
    facts, block = {}, re.search(r"ytInitialData\s*=\s*(\{.+?\});\s*</script>", page, re.S)
    try:
        todo = [json.loads(block.group(1))] if block else []
    except ValueError:
        return facts
    text = lambda x: (x or {}).get("simpleText") or "".join(r.get("text", "") for r in (x or {}).get("runs", []))
    while todo:
        x = todo.pop()
        if isinstance(x, dict):
            v = x.get("videoRenderer")
            if isinstance(v, dict) and v.get("videoId"):
                facts[v["videoId"]] = {"length": text(v.get("lengthText")), "views": text(v.get("shortViewCountText")), "age": text(v.get("publishedTimeText"))}
            todo.extend(x.values())
        elif isinstance(x, list):
            todo.extend(x)
    return facts


def search_videos(query):
    page = fetch(f"{YOUTUBE}/results?hl=en&search_query={urllib.parse.quote_plus(query)}")
    shorts, facts = set(re.findall(r"/shorts/([\w-]{11})", page)), video_facts(page)
    ids = [i for i in dict.fromkeys(re.findall(r'"videoId"\s*:\s*"([\w-]{11})"', page)) if i not in shorts][:12]
    found = {}

    def check(i):  # YouTube refuses this request when a video can't be embedded
        try:
            j = json.loads(fetch(f"{YOUTUBE}/oembed?format=json&url=" + urllib.parse.quote(f"https://www.youtube.com/watch?v={i}")))
            found[i] = {"id": i, "title": j.get("title", ""), "channel": j.get("author_name", ""), **facts.get(i, {})}
        except (OSError, ValueError):
            pass
    threads = [threading.Thread(target=check, args=(i,)) for i in ids]
    for t in threads:
        t.start()
    for t in threads:
        t.join()
    return [found[i] for i in ids if i in found][:6]


def videos(d):
    query = (d.get("q") or "").strip()[:200]
    if not query:
        raise Problem(400, error="Nothing to search for.")
    with LOCK:
        saved = read_json(VIDEOS).get(query, {})
    if not saved.get("videos") or time.time() - saved.get("at", 0) > 30 * 86400:
        try:
            found = search_videos(query)
        except OSError as e:
            found = []
            if not saved.get("videos"):
                raise Problem(502, error=f"Could not search YouTube: {getattr(e, 'reason', e)}") from None
        if found:
            saved = {"at": time.time(), "videos": found}
            with LOCK:
                write_json(VIDEOS, {**read_json(VIDEOS), query: saved})
    return {"videos": saved.get("videos", [])}


# ---------- labs
HOME = os.path.realpath(os.path.expanduser("~"))
LABS = os.path.expanduser(os.environ.get("CA_LABS_DIR", "~/canonical-labs"))
CAN_RUN = os.name == "posix" and shutil.which("bash") is not None
TOKEN = secrets.token_urlsafe(24)  # new on every start; only the app's own page can read it
MAX_SECONDS, MAX_OUTPUT = 30 * 60, 2_000_000
running = {}  # id → process, for the Stop button


def can_run():
    return CAN_RUN and bool(load_config().get("allow_run"))


def git_info(folder):
    """Branch and origin of a git folder, read from its files."""
    def read(name):
        try:
            with open(os.path.join(folder, ".git", name), encoding="utf-8", errors="replace") as f:
                return f.read()
        except OSError:
            return ""
    origin = re.search(r'\[remote "origin"\][^\[]*?url\s*=\s*(\S+)', read("config"))
    return read("HEAD").strip().removeprefix("ref: refs/heads/"), origin.group(1) if origin else ""


def system(_):
    try:
        name = platform.freedesktop_os_release()["PRETTY_NAME"]
    except (OSError, KeyError):
        name = platform.system()
    owner = re.search(r"github\.com[:/]([\w-]+)/", git_info(ROOT)[1])
    return {"os": name, "canRun": CAN_RUN, "allowRun": can_run(), "token": TOKEN if can_run() else "", "labsDir": LABS, "home": HOME, "user": getpass.getuser(), "github": owner.group(1) if owner else ""}


def allow_run(d):
    if not CAN_RUN:
        raise Problem(400, error="Running commands needs Linux with bash.")
    write_json(CONFIG, {**load_config(), "allow_run": bool(d.get("allow"))})
    return {"allowRun": can_run(), "token": TOKEN if can_run() else ""}


def home_folder(path):
    """An existing folder inside your home folder, or None."""
    real = os.path.realpath(os.path.expanduser(path)) if isinstance(path, str) and path.strip() else ""
    return real if (real + os.sep).startswith(HOME + os.sep) and os.path.isdir(real) else None


def virtualenv(folder):
    return next((v for v in (".venv", "venv") if os.path.isfile(os.path.join(folder, v, "bin", "activate"))), None)


def projects():
    """Folders in the usual places that look like a project."""
    found = []
    for base in ("", "projects", "Projects", "code", "src"):
        try:
            folders = sorted(e.path for e in os.scandir(os.path.join(HOME, base)) if e.is_dir() and not e.name.startswith((".", "snap")))
        except OSError:
            continue
        found += [f.replace(HOME, "~", 1) for f in folders if any(os.path.exists(os.path.join(f, n)) for n in (".git", "pyproject.toml", "requirements.txt"))]
    return found[:40]


def project_folder(d):
    folder = home_folder(d.get("path"))
    if not folder:
        raise Problem(404, error=f"There is no folder {d.get('path')}.", projects=projects())
    return {"path": folder, "branch": git_info(folder)[0], "venv": bool(virtualenv(folder))}


def stop(p):
    """Stop a command and everything it started: it runs in its own process group."""
    try:
        os.killpg(p.pid, signal.SIGTERM)
        p.wait(timeout=3)
    except subprocess.TimeoutExpired:
        os.killpg(p.pid, signal.SIGKILL)
    except (ProcessLookupError, PermissionError):
        pass


def stop_command(d):
    if p := running.get(d.get("id")):
        stop(p)
    return {"ok": True}


def run_command(d):
    cmd, run_id = d.get("cmd"), d.get("id")
    if not isinstance(cmd, str) or not 0 < len(cmd.strip()) <= 10000 or not isinstance(run_id, str) or not re.fullmatch(r"[\w-]{1,80}", run_id):
        raise Problem(400, error="This command can't run.")
    if d.get("cwd"):
        folder = home_folder(d["cwd"])
        if not folder:
            raise Problem(400, error=f"There is no folder {d['cwd']}. Choose your project folder first.")
    else:
        folder = os.path.join(LABS, re.sub(r"[^\w-]", "", str(d.get("dir") or "")))
        os.makedirs(folder, exist_ok=True)
    if venv := virtualenv(folder):  # every command starts in a new shell
        cmd = f". {venv}/bin/activate\n{cmd}"
    env = {**os.environ, "TERM": "dumb", "NO_COLOR": "1", "PYTHONUNBUFFERED": "1", "DEBIAN_FRONTEND": "noninteractive"}

    def events():
        # Without input, a command that asks for something (a sudo password) fails at once instead of waiting for ever.
        p = subprocess.Popen(["bash", "-lc", cmd], cwd=folder, env=env, stdin=subprocess.DEVNULL, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, start_new_session=True)
        running[run_id], timer, sent = p, threading.Timer(MAX_SECONDS, stop, [p]), 0
        timer.start()
        try:
            while chunk := os.read(p.stdout.fileno(), 4096):
                sent += len(chunk)
                if sent > MAX_OUTPUT:
                    yield {"t": "\n[Too much output: stopped]\n"}
                    break
                yield {"t": chunk.decode(errors="replace")}
            if sent > MAX_OUTPUT:
                stop(p)
            yield {"done": True, "code": p.wait()}
        finally:  # also when the page went away
            timer.cancel()
            running.pop(run_id, None)
            if p.poll() is None:
                stop(p)
            p.stdout.close()
    return events()


# ---------- web server
# Requests must come from the app's own page: this stops other websites from calling the server.
HOSTS = {f"localhost:{PORT}", f"127.0.0.1:{PORT}"}
STATIC = re.compile(r"/(index\.html|css/[\w.-]+\.css|(js|content|vendor)/[\w.-]+\.js)")
POLICY = ("default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: https://i.ytimg.com; connect-src 'self'; "
          "frame-src https://www.youtube-nocookie.com; form-action 'self'; base-uri 'none'; frame-ancestors 'none'")
GET = {"progress": get_progress, "llm/settings": ai_settings, "videos": videos, "system": system}
POST = {"progress": save_progress, "reset": reset_progress, "llm/settings": save_ai_settings, "llm/models": ai_models, "llm/test": ai_test, "chat": chat, "run/settings": allow_run}
RUN = {"run": run_command, "run/stop": stop_command, "run/folder": project_folder}  # these need the switch in Settings and the token


class Handler(SimpleHTTPRequestHandler):
    extensions_map = {".html": "text/html; charset=utf-8", ".css": "text/css; charset=utf-8", ".js": "text/javascript; charset=utf-8"}

    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=ROOT, **kwargs)

    def log_message(self, *args):
        pass

    def end_headers(self):
        self.send_header("Content-Security-Policy", POLICY)
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Cache-Control", "no-cache")  # updated files show up without a forced reload
        super().end_headers()

    def do_GET(self):
        url = urllib.parse.urlsplit(self.path)
        if url.path.startswith("/api/"):
            return self.api(GET, url, lambda: {k: v[0] for k, v in urllib.parse.parse_qs(url.query).items()})
        self.path = posixpath.normpath(urllib.parse.unquote(url.path)).replace("//", "/")
        if self.path == "/":
            self.path = "/index.html"
        if self.headers.get("Host") not in HOSTS or not STATIC.fullmatch(self.path):
            return self.reply(404, {"error": "not found"})
        super().do_GET()

    do_HEAD = do_GET

    def do_POST(self):
        self.api({**POST, **RUN}, urllib.parse.urlsplit(self.path), self.body)

    def body(self):
        if self.headers.get("Origin", f"http://{self.headers['Host']}") not in {f"http://{h}" for h in HOSTS} or self.headers.get_content_type() != "application/json":
            raise Problem(403, error="forbidden")
        size = int(self.headers.get("Content-Length") or 0)
        if not 0 <= size <= 2_000_000:
            raise Problem(413, error="This is too large.")
        data = json.loads(self.rfile.read(size) or b"{}")
        if not isinstance(data, dict):
            raise Problem(400, error="bad request")
        return data

    def api(self, routes, url, read):
        name = url.path.removeprefix("/api/")
        try:
            if self.headers.get("Host") not in HOSTS:
                raise Problem(403, error="forbidden")
            if name not in routes:
                raise Problem(404, error="not found")
            data = read()
            if name in RUN and not can_run():
                raise Problem(403, error="Running commands is off. Turn it on in Settings, Labs.")
            if name in RUN and not secrets.compare_digest(self.headers.get("X-CA-Token", "").encode(), TOKEN.encode()):
                raise Problem(403, error="The app was restarted. Reload the page.")
            result = routes[name](data)
            if isinstance(result, dict):
                self.reply(200, result)
            else:
                self.stream(result)
        except Problem as e:
            self.reply(e.status, e.body)
        except ConnectionError:
            pass  # the page went away
        except Exception as e:
            self.reply(500, {"error": f"{type(e).__name__}: {e}"})

    def reply(self, status, data):
        body = json.dumps(data).encode()
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def stream(self, events):
        """Server-sent events, one per item. Closing the generator lets it clean up when the page goes away."""
        try:
            self.send_response(200)
            self.send_header("Content-Type", "text/event-stream")
            self.end_headers()
            for event in events:
                self.wfile.write(b"data: " + json.dumps(event).encode() + b"\n\n")
                self.wfile.flush()
        except ConnectionError:
            pass
        except Exception as e:
            self.wfile.write(b"data: " + json.dumps({"error": str(e)}).encode() + b"\n\n")
        finally:
            events.close()


def main():
    url = f"http://localhost:{PORT}"
    show = lambda: os.environ.get("CA_NO_BROWSER") or webbrowser.open(url)
    try:
        server = ThreadingHTTPServer(("127.0.0.1", PORT), Handler)
    except OSError:
        print(f"Port {PORT} is busy: Canonical Academy is probably running already. Opening {url}")
        show()
        sys.exit(0)
    backup()
    print(f"Canonical Academy runs at {url} (Ctrl+C to stop)\nYour progress: {PROGRESS}")
    threading.Timer(0.5, show).start()
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print()
    finally:
        for p in list(running.values()):
            stop(p)


if __name__ == "__main__":
    main()
