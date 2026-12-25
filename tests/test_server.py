"""Tests for server.py. Each run uses a copy of the app in a temporary folder, with its own home folder, a pretend AI provider and a pretend YouTube."""
import json, os, pathlib, shutil, socket, subprocess, sys, tempfile, threading, time, unittest, urllib.error, urllib.parse, urllib.request
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

APP = pathlib.Path(__file__).resolve().parent.parent
seen = []  # what the pretend provider received


class Outside(BaseHTTPRequestHandler):
    def log_message(self, *args):
        pass

    def send(self, body, status=200, kind="application/json"):
        self.send_response(status)
        self.send_header("Content-Type", kind)
        self.end_headers()
        self.wfile.write(body.encode())

    def do_GET(self):
        if self.path == "/v1/models":
            return self.send(json.dumps({"data": [{"id": "b"}, {"id": "a"}]}))
        if self.path.startswith("/results"):
            return self.send('"videoId":"aaaaaaaaaaa" "videoId":"bbbbbbbbbbb" "videoId":"ccccccccccc" /shorts/ccccccccccc')
        if "bbbbbbbbbbb" in self.path:
            return self.send("no", 401)
        self.send(json.dumps({"title": "Pods", "author_name": "Someone"}))

    def do_POST(self):
        body = json.loads(self.rfile.read(int(self.headers["Content-Length"])))
        seen.append(body)
        if body["model"] == "gone":
            return self.send(json.dumps({"error": {"message": "no such model"}}), 404)
        if not body["stream"]:
            return self.send(json.dumps({"choices": [{"message": {"content": "OK"}}]}))
        pieces = [{"choices": [{"delta": {"content": t}}]} for t in ("Hel", "lo")]
        self.send("".join(f"data: {json.dumps(p)}\n\n" for p in pieces) + "data: [DONE]\n\n", kind="text/event-stream")


def free_port():
    with socket.socket() as s:
        s.bind(("127.0.0.1", 0))
        return s.getsockname()[1]


class ServerTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.tmp = pathlib.Path(tempfile.mkdtemp())
        cls.app, cls.home, cls.port = cls.tmp / "app", cls.tmp / "home", free_port()
        (cls.home / "projects/api/.venv/bin").mkdir(parents=True)
        (cls.home / "projects/api/.venv/bin/activate").write_text("export IN_VENV=yes\n")
        (cls.home / "projects/api/.git").mkdir()
        (cls.home / "projects/api/.git/HEAD").write_text("ref: refs/heads/main\n")
        cls.app.mkdir()
        for name in ("css", "js", "content", "vendor"):
            shutil.copytree(APP / name, cls.app / name)
        for name in ("server.py", "index.html"):
            shutil.copy(APP / name, cls.app)
        cls.outside = ThreadingHTTPServer(("127.0.0.1", 0), Outside)
        threading.Thread(target=cls.outside.serve_forever, daemon=True).start()
        cls.fake = f"http://127.0.0.1:{cls.outside.server_port}"
        env = {**os.environ, "HOME": str(cls.home), "CA_PORT": str(cls.port), "CA_YT_BASE": cls.fake, "CA_LABS_DIR": str(cls.home / "labs"), "CA_NO_BROWSER": "1"}
        cls.server = subprocess.Popen([sys.executable, cls.app / "server.py"], env=env, stdout=subprocess.DEVNULL)
        for _ in range(100):
            try:
                socket.create_connection(("127.0.0.1", cls.port), 0.1).close()
                break
            except OSError:
                time.sleep(0.05)

    @classmethod
    def tearDownClass(cls):
        cls.server.terminate()
        cls.server.wait()
        cls.outside.shutdown()
        cls.outside.server_close()
        shutil.rmtree(cls.tmp)

    def call(self, path, body=None, **headers):
        """Status and parsed answer; events of a stream come back as a list."""
        headers = {"Content-Type": "application/json", **{k.replace("_", "-"): v for k, v in headers.items()}}
        request = urllib.request.Request(f"http://localhost:{self.port}{path}", None if body is None else json.dumps(body).encode(), headers)
        try:
            with urllib.request.build_opener(urllib.request.ProxyHandler({})).open(request, timeout=20) as r:
                text = r.read().decode()
                self.headers = r.headers
                if r.headers.get_content_type() == "text/event-stream":
                    return r.status, [json.loads(line[6:]) for line in text.split("\n\n") if line]
                return r.status, json.loads(text) if r.headers.get_content_type() == "application/json" else text
        except urllib.error.HTTPError as e:
            return e.code, json.loads(e.read())

    def test_serves_only_the_app(self):
        for path in ("/", "/js/app.js", "/css/style.css", "/content/index.js", "/vendor/js-yaml.js", "/?v=1"):
            self.assertEqual(self.call(path)[0], 200, path)
        self.assertIn("script-src 'self'", self.headers["Content-Security-Policy"])
        for path in ("/server.py", "/config.json", "/progress.json", "/js/../config.json", "/js/%2e%2e/config.json", "/js/", "/backups/", "//config.json"):
            self.assertEqual(self.call(path)[0], 404, path)

    def test_refuses_other_websites(self):
        self.assertEqual(self.call("/api/progress", Host="evil.example")[0], 403)
        self.assertEqual(self.call("/", Host="evil.example")[0], 404)
        self.assertEqual(self.call("/api/reset", {}, Origin="http://evil.example")[0], 403)
        self.assertEqual(self.call("/api/reset", {}, Content_Type="text/plain")[0], 403)

    def test_progress(self):
        (self.app / "progress.json").write_text(json.dumps({"xp": 10, "done": {"l1": 1}, "_rev": 7}))
        self.assertEqual(self.call("/api/progress"), (200, {"rev": 7, "state": {"xp": 10, "done": {"l1": 1}}}))
        new = {"xp": 60, "done": {"l1": 1, "l2": 2}, "missions": {}, "somethingNew": [1]}
        self.assertEqual(self.call("/api/progress", {"state": new, "baseRev": 7}), (200, {"ok": True, "rev": 8}))
        self.assertEqual(self.call("/api/progress"), (200, {"rev": 8, "state": new}))
        self.assertEqual(self.call("/api/progress", {"state": {"xp": 1}, "baseRev": 7}), (409, {"rev": 8, "state": new}))
        self.assertEqual(self.call("/api/progress", {"state": {"xp": "lots"}, "baseRev": 8})[0], 400)
        self.assertEqual(self.call("/api/progress", {"state": {"xp": 5, "epoch": 9}, "baseRev": 8})[0], 200)
        [imported] = (self.app / "backups").glob("progress-before-import-*.json")
        self.assertEqual(json.loads(imported.read_text())["xp"], 60, "an import keeps a copy of what it replaces")
        self.call("/api/progress", {"state": new, "baseRev": 9})
        self.assertIn(",60,2,0,0", (self.app / "activity_log.csv").read_text())
        self.assertEqual(self.call("/api/reset", {})[0], 200)
        self.assertEqual(self.call("/api/progress")[1]["rev"], 11)
        saved = [json.loads(f.read_text()) for f in (self.app / "backups").glob("progress-before-reset-*.json")]
        self.assertEqual(saved[0]["xp"], 60)

    def test_ai_settings_keep_the_key_private(self):
        status, s = self.call("/api/llm/settings", {"provider": "groq", "api_key": "gsk_secret_1234", "model": "llama-3.3-70b-versatile", "base_url": "http://evil.example"})
        self.assertEqual((status, s["provider"]), (200, "groq"))
        groq = s["providers"]["groq"]
        self.assertEqual((groq["hasKey"], groq["keyHint"]), (True, "…1234"))
        self.assertEqual(groq["model"], groq["default_model"], "a model that was shut down falls back to the default")
        self.assertNotIn("evil", json.dumps(s))
        self.assertNotIn("gsk_secret", json.dumps(s))
        self.assertEqual((self.app / "config.json").stat().st_mode & 0o777, 0o600)
        self.assertFalse(self.call("/api/llm/settings", {"provider": "groq", "clear_key": True})[1]["providers"]["groq"]["hasKey"])
        self.assertEqual(self.call("/api/llm/test", {"provider": "groq"})[1]["error"], "Add an API key first.")

    def test_tutor(self):
        ollama = {"provider": "ollama", "base_url": f"{self.fake}/v1", "model": "small"}
        self.assertEqual(self.call("/api/llm/settings", ollama)[0], 200)
        self.assertEqual(self.call("/api/llm/models", ollama), (200, {"models": ["a", "b"]}))
        self.assertEqual(self.call("/api/llm/test", ollama)[1]["reply"], "OK")
        self.assertIn("choose another model", self.call("/api/llm/test", {**ollama, "model": "gone"})[1]["error"])
        turns = [{"role": "assistant", "content": "hi"}, {"role": "user", "content": "one"}, {"role": "user", "content": "two"}, {"role": "other", "content": "x"}]
        self.assertEqual(self.call("/api/chat", {"system": "Be kind", "messages": turns}), (200, [{"t": "Hel"}, {"t": "lo"}, {"done": True}]))
        self.assertEqual(seen[-1]["messages"], [{"role": "system", "content": "Be kind"}, {"role": "user", "content": "one\n\ntwo"}])
        self.assertEqual(self.call("/api/chat", {"messages": []})[0], 400)

    def test_videos_are_only_those_that_can_be_embedded(self):
        found = self.call("/api/videos?q=" + urllib.parse.quote("pods in 5 minutes"))[1]["videos"]
        self.assertEqual([(v["id"], v["title"]) for v in found], [("aaaaaaaaaaa", "Pods")])

    def test_lab_commands_need_the_switch_and_the_token(self):
        run = {"cmd": "echo hi", "id": "r1", "dir": "l1"}
        self.assertEqual(self.call("/api/run/settings", {"allow": False})[1], {"allowRun": False, "token": ""})
        self.assertEqual(self.call("/api/run", run)[0], 403)
        self.assertEqual(self.call("/api/system")[1]["token"], "")
        token = self.call("/api/run/settings", {"allow": True})[1]["token"]
        self.assertEqual(self.call("/api/run", run)[0], 403)
        self.assertEqual(self.call("/api/run", run, X_CA_Token=token), (200, [{"t": "hi\n"}, {"done": True, "code": 0}]))
        events = self.call("/api/run", {**run, "cmd": "pwd; read x; exit 3"}, X_CA_Token=token)[1]
        self.assertEqual((events[0]["t"].strip(), events[-1]["code"]), (str(self.home / "labs/l1"), 3))
        self.assertEqual(self.call("/api/run", {**run, "cwd": "~/projects/api", "cmd": "echo $IN_VENV"}, X_CA_Token=token)[1][0]["t"], "yes\n")
        self.assertEqual(self.call("/api/run", {**run, "cwd": "/etc"}, X_CA_Token=token)[0], 400)
        self.assertEqual(self.call("/api/run/folder", {"path": "~/projects/api"}, X_CA_Token=token)[1], {"path": str(self.home / "projects/api"), "branch": "main", "venv": True})
        status, answer = self.call("/api/run/folder", {"path": "~/nothing"}, X_CA_Token=token)
        self.assertEqual((status, answer["projects"]), (404, ["~/projects/api"]))
        threading.Timer(0.7, lambda: self.call("/api/run/stop", {"id": "r2"}, X_CA_Token=token)).start()
        start = time.time()
        self.assertNotEqual(self.call("/api/run", {**run, "id": "r2", "cmd": "sleep 30 & sleep 30"}, X_CA_Token=token)[1][-1]["code"], 0)
        self.assertLess(time.time() - start, 5)


if __name__ == "__main__":
    unittest.main()
