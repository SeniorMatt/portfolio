#!/usr/bin/env python3
"""The portfolio editor: the site itself, but you can click things and change them.
Run:  python3 -I tools/editor/server.py      then open the link it prints.
It edits the real source files (index.html, tools/project-pages/*.html ...), keeps undo, and "Publish" commits and pushes.
Only the standard library. Every request needs the key from ~/.config/portfolio-editor.key (the link sets a cookie)."""
import hashlib, hmac, http.cookies, json, mimetypes, os, re, secrets, subprocess, sys, threading, time
from html.parser import HTMLParser
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import parse_qs, unquote, urlsplit

HERE = os.path.dirname(os.path.realpath(__file__))
ROOT = os.path.realpath(os.path.join(HERE, "..", ".."))
FRAGS = os.path.join(ROOT, "tools", "project-pages")
UPLOADS = os.path.join(ROOT, "assets", "img", "uploads")
SETTINGS = os.path.join(ROOT, "assets", "js", "settings.js")
PORT = int(os.environ.get("PORT", "8770"))
KEYFILE = os.path.expanduser("~/.config/portfolio-editor.key")
VOID = {"area", "base", "br", "col", "embed", "hr", "img", "input", "link", "meta", "source", "track", "wbr"}
SKIP = {"html", "head", "body", "script", "style", "link", "meta", "title", "base", "noscript", "br", "wbr", "source", "template"}
IMG_EXT = {".webp", ".png", ".jpg", ".jpeg", ".gif", ".avif"}
LOCK = threading.RLock()
UNDO, REDO = [], []


def key():
    if not os.path.exists(KEYFILE):
        os.makedirs(os.path.dirname(KEYFILE), exist_ok=True)
        fd = os.open(KEYFILE, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
        with os.fdopen(fd, "w") as f:
            f.write(secrets.token_urlsafe(18))
    return open(KEYFILE).read().strip()


KEY = key()


class Map(HTMLParser):
    """Where every element sits in the source: [tag, start, end of start tag, start of end tag, end, parent]."""

    def __init__(self, src):
        super().__init__(convert_charrefs=False)
        self.src, self.el, self.stack, self.svg = src, [], [], 0
        self.lines = [0]
        for m in re.finditer("\n", src):
            self.lines.append(m.end())
        self.feed(src)
        self.close()

    def pos(self):
        line, col = self.getpos()
        return self.lines[line - 1] + col

    def handle_starttag(self, tag, attrs, closed=False):
        a = self.pos()
        b = a + len(self.get_starttag_text())
        i = len(self.el)
        self.el.append([tag, a, b, None, None, self.stack[-1] if self.stack else None])
        if tag in VOID or closed:
            self.el[i][3] = self.el[i][4] = b
        else:
            self.stack.append(i)

    def handle_startendtag(self, tag, attrs):
        self.handle_starttag(tag, attrs, True)

    def handle_endtag(self, tag):
        for n in range(len(self.stack) - 1, -1, -1):
            if self.el[self.stack[n]][0] == tag:
                a = self.pos()
                e = self.el[self.stack[n]]
                e[3], e[4] = a, self.src.index(">", a) + 1
                del self.stack[n:]
                return

    def inside(self, i, tag):
        while i is not None:
            i = self.el[i][5]
            if i is not None and self.el[i][0] == tag:
                return True
        return False


def annotate(src, lo=0, hi=None):
    """The source with data-e="N" on every element that can be edited."""
    m, out, at = Map(src), [], 0
    for i, (tag, a, b, c, d, p) in enumerate(m.el):
        if tag in SKIP or d is None or a < lo or (hi is not None and a >= hi) or m.inside(i, "svg") or m.inside(i, "head"):
            continue
        cut = a + 1 + len(tag)
        out += [src[at:cut], f' data-e="{i}"']
        at = cut
    return "".join(out) + src[at:]


def safe(path):
    p = os.path.realpath(os.path.join(ROOT, path.lstrip("/")))
    if p != ROOT and not p.startswith(ROOT + os.sep):
        raise PermissionError(path)
    if any(x.startswith(".") for x in os.path.relpath(p, ROOT).split(os.sep) if x != "."):
        raise PermissionError(path)
    return p


def source_of(page):
    """page as the browser sees it -> the file that holds its text."""
    page = page.lstrip("/") or "index.html"
    if page.startswith("projects/"):
        f = os.path.join(FRAGS, os.path.basename(page))
    else:
        f = safe(page)
    if not f.endswith(".html") or not os.path.isfile(f):
        raise FileNotFoundError(page)
    return f


def read(f):
    with open(f, encoding="utf-8", newline="") as h:
        return h.read()


def write(f, s):
    t = f + ".tmp"
    with open(t, "w", encoding="utf-8", newline="") as h:
        h.write(s)
    os.replace(t, f)
    if f.startswith(FRAGS + os.sep):
        subprocess.run([sys.executable, "-I", os.path.join(FRAGS, "assemble.py")], check=True, stdout=subprocess.DEVNULL)


def save(f, old, new):
    if new == old:
        return
    write(f, new)
    remember([(f, old, new)])


def remember(files):
    """One undo step: every (file, before, after) it changed."""
    if not files:
        return
    UNDO.append(files)
    del UNDO[:-200]
    REDO.clear()


def ver(s):
    return hashlib.sha1(s.encode()).hexdigest()[:12]


def set_attr(start, name, value):
    """Change one attribute inside the text of a start tag. value None removes it."""
    pat = re.compile(r'\s+' + re.escape(name) + r'(?:\s*=\s*(?:"[^"]*"|\'[^\']*\'|[^\s>]+))?(?=[\s/>])')
    start = pat.sub("", start, count=1)
    if value is None:
        return start
    m = re.match(r"<[a-zA-Z0-9-]+", start)
    v = value.replace("&", "&amp;").replace('"', "&quot;").replace("<", "&lt;")
    return start[:m.end()] + f' {name}="{v}"' + start[m.end():]


def get_attr(start, name):
    m = re.search(r'\s' + re.escape(name) + r'\s*=\s*"([^"]*)"', start)
    return m.group(1).replace("&quot;", '"').replace("&lt;", "<").replace("&amp;", "&") if m else None


def clean(h):
    """What comes back from the browser's text box: no scripts, no event handlers, no editor marks."""
    h = re.sub(r"(?is)<(script|style|iframe|object|embed)\b.*?(</\1\s*>|$)", "", h)
    h = re.sub(r'\s+(data-e|contenteditable|spellcheck)="[^"]*"', "", h)
    h = re.sub(r"""(?i)\s+on\w+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)""", "", h)
    return h.replace("\u00a0", " ")


ATTRS = {"data-anim", "data-anim-t", "data-anim-d", "href", "alt", "src"}


def edit(q):
    with LOCK:
        f = source_of(q["page"])
        s = read(f)
        if q.get("ver") != ver(s):
            return {"error": "stale"}
        m = Map(s)
        i = int(q["id"])
        tag, a, b, c, d, parent = m.el[i]
        if d is None or tag in SKIP:
            return {"error": "cannot edit this one"}
        op, new, html = q["op"], s, None
        if op == "src":
            return {"html": s[b:c], "start": s[a:b], "ver": ver(s)}
        sibs = [e for e in m.el if e[5] == parent and e[4] is not None and e[0] not in {"script", "style", "link", "meta"}]
        n = next(k for k, e in enumerate(sibs) if e[1] == a)
        lead = re.search(r"\s*$", s[:a]).group(0)
        if op == "html":
            new = s[:b] + clean(q["html"]) + s[c:]
        elif op == "attr":
            name, val = q["name"], q.get("value") or None
            if name not in ATTRS or (val and re.match(r"(?i)\s*(javascript|data|vbscript):", val)):
                return {"error": "not allowed"}
            new = s[:a] + set_attr(s[a:b], name, val) + s[b:]
        elif op == "size":
            st = get_attr(s[a:b], "style") or ""
            st = re.sub(r"(?:^|;)\s*zoom\s*:[^;]*", "", st).strip("; ")
            z = float(q["value"])
            if abs(z - 1) > 0.01:
                st = (st + ";" if st else "") + f"zoom:{min(3, max(.3, z)):.2f}"
            new = s[:a] + set_attr(s[a:b], "style", st or None) + s[b:]
        elif op == "delete":
            new = s[:a - len(lead)] + s[d:]
        elif op == "copy":
            dup = re.sub(r'\sid="[^"]*"', "", s[a:d])
            new = s[:d] + lead + dup + s[d:]
        elif op in ("up", "down"):
            k = n + (-1 if op == "up" else 1)
            if not 0 <= k < len(sibs):
                return {"error": "already at the edge"}
            x, y = sorted((sibs[n], sibs[k]), key=lambda e: e[1])
            new = s[:x[1]] + s[y[1]:y[4]] + s[x[4]:y[1]] + s[x[1]:x[4]] + s[y[4]:]
        elif op == "add-text":
            t = tag if tag in {"p", "li", "h2", "h3"} else "p"
            new = s[:d] + lead + f"<{t}>New text</{t}>" + s[d:]
        elif op == "add-image":
            src = q["src"]
            if not re.fullmatch(r"assets/img/uploads/[\w.-]+", src):
                return {"error": "bad picture"}
            up = "../" if f.startswith(FRAGS + os.sep) else ""
            new = s[:d] + lead + f'<img src="{up}{src}" alt="" loading="lazy" style="max-width:100%;height:auto">' + s[d:]
        else:
            return {"error": "unknown"}
        before = len(m.el)
        save(f, s, new)
        m2 = Map(new)
        if op == "html":
            e = m2.el[i]
            an = annotate(new, e[2], e[3])
            ma = Map(an)
            html = an[ma.el[i][2]:ma.el[i][3]]
        return {"ver": ver(new), "reload": len(m2.el) != before or op in ("up", "down", "delete", "copy", "add-text", "add-image"), "html": html}


def step(src, dst, back):
    with LOCK:
        if not src:
            return {"error": "nothing to undo" if back else "nothing to redo"}
        files = src[-1]
        if any(read(f) != (new if back else old) for f, old, new in files):
            return {"error": "the file changed outside the editor"}
        src.pop()
        for f, old, new in files:
            write(f, old if back else new)
        dst.append(files)
        return {"reload": True}


def upload(name, data):
    stem, ext = os.path.splitext(os.path.basename(name))
    ext = ext.lower()
    magic = data[:4] in (b"RIFF", b"\x89PNG", b"GIF8") or data[:3] == b"\xff\xd8\xff" or data[4:12] == b"ftypavif"
    if ext not in IMG_EXT or not magic:
        return {"error": "pictures only: webp, png, jpg, gif, avif"}
    stem = re.sub(r"[^a-z0-9]+", "-", stem.lower()).strip("-")[:40] or "picture"
    name = f"{stem}-{hashlib.sha1(data).hexdigest()[:6]}{ext}"
    os.makedirs(UPLOADS, exist_ok=True)
    with open(os.path.join(UPLOADS, name), "wb") as h:
        h.write(data)
    return {"src": "assets/img/uploads/" + name}


def get_settings():
    return json.loads(re.search(r"\{.*\}", read(SETTINGS), re.S).group(0))


def put_settings(new):
    with LOCK:
        s = read(SETTINGS)
        cur = get_settings()
        for k, v in new.items():
            if k in cur:
                cur[k] = round(min(2, max(0, float(v))), 2)
        done = [(SETTINGS, s, re.sub(r"\{.*\}", lambda _: json.dumps(cur), s, count=1, flags=re.S))]
        write(SETTINGS, done[0][2])
        # a new ?v so browsers take the new numbers
        for f in [os.path.join(ROOT, "index.html"), os.path.join(FRAGS, "assemble.py")]:
            h = read(f)
            n = re.sub(r"settings\.js\?v=\w+", "settings.js?v=" + ver(read(SETTINGS))[:6], h)
            if n != h:
                write(f, n)
                done.append((f, h, n))
        if done[0][1] != done[0][2]:
            remember(done)
        subprocess.run([sys.executable, "-I", os.path.join(FRAGS, "assemble.py")], check=True, stdout=subprocess.DEVNULL)
    return {"ok": True, "settings": cur}


# "Ask Claude": the page leaves a note about the picked element; ask.py (run by Claude) takes it, changes the files and answers.
ASKS = []


def texts():
    """Every text file a request may change, so the whole change is one undo step."""
    out = {}
    for d in (ROOT, FRAGS, os.path.join(ROOT, "assets", "css"), os.path.join(ROOT, "assets", "js")):
        for n in os.listdir(d):
            f = os.path.join(d, n)
            if n.endswith((".html", ".css", ".js", ".py")) and os.path.isfile(f):
                out[f] = read(f)
    return out


def ask(q):
    note = str(q.get("note", "")).strip()[:4000]
    if not note:
        return {"error": "write what to change first"}
    a = {"id": len(ASKS) + 1, "status": "sent", "reply": "", "note": note}
    for k, n in (("page", 200), ("path", 600), ("html", 3000), ("selected", 2000), ("view", 40)):
        a[k] = str(q.get(k, ""))[:n]
    try:   # where it is in the source
        f = source_of(a["page"])
        m = re.search(r'data-e="%s"' % re.escape(str(q.get("el", "-"))), annotate(read(f)))
        a["file"] = os.path.relpath(f, ROOT)
        a["line"] = annotate(read(f)).count("\n", 0, m.start()) + 1 if m else None
    except FileNotFoundError:
        pass
    ASKS.append(a)
    return {"ok": True, "id": a["id"]}


def ask_take(q):
    with LOCK:
        for a in ASKS:
            if a["status"] == "sent":
                a["status"], a["before"] = "working", texts()
                return {"ask": public(a)}
    return {"ask": None}


def ask_done(q):
    with LOCK:
        a = next(a for a in ASKS if a["id"] == int(q["id"]))
        before = a.pop("before", {})
        now = texts()
        remember([(f, before[f], now[f]) for f in before if f in now and now[f] != before[f]])
        a["status"], a["reply"] = "done", str(q.get("reply", ""))[:600]
        return {"ok": True}


def public(a):
    return {k: v for k, v in a.items() if k != "before"}


def git(*a, box=False, t=60):
    cmd = ["git", "-C", ROOT, *a]
    if box and not os.path.exists("/usr/bin/gh"):   # the GitHub login helper lives in the dev box
        cmd = ["distrobox", "enter", "-T", "dev", "--", "env", "GIT_TERMINAL_PROMPT=0", *cmd]
    r = subprocess.run(cmd, capture_output=True, text=True, timeout=t, stdin=subprocess.DEVNULL)
    return r.returncode, (r.stdout + r.stderr).strip()


PAGES = ["index.html", "about.html", "contributions.html", "linux.html", "projects", "tools/project-pages", "assets/img/uploads", "assets/css", "assets/js"]


def publish():
    with LOCK:
        # the private redesign lives on another branch: only "main" may go to the live site
        _, br = git("branch", "--show-current")
        if br != "main":
            return {"error": "This is the private preview (branch \"" + br + "\"). It is not published. Ask Claude to put it live."}
        git("add", "--", *[p for p in PAGES if os.path.exists(os.path.join(ROOT, p))])
        code, _ = git("diff", "--cached", "--quiet")
        if code:
            code, out = git("-c", "user.name=SeniorMatt", "commit", "-m", "Edit from the site editor")
            if code:
                return {"error": out[-300:]}
        code, out = git("-c", "user.name=SeniorMatt", "pull", "--rebase", "--autostash", "-q", "origin", "main", box=True)
        if code:
            return {"error": "pull: " + out[-300:]}
        code, out = git("push", "-q", "origin", "HEAD:main", box=True)
        if code:
            return {"error": "push: " + out[-300:]}
        return {"ok": True}


class H(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"

    def log_message(self, *a):
        pass

    def authed(self):
        c = http.cookies.SimpleCookie(self.headers.get("Cookie", ""))
        return "pe_key" in c and hmac.compare_digest(c["pe_key"].value, KEY)

    def send(self, code, body, ctype="application/json", extra=()):
        if isinstance(body, (dict, list)):
            body = json.dumps(body).encode()
        self.send_response(code)
        self.send_header("Content-Type", ctype)
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        for k, v in extra:
            self.send_header(k, v)
        self.end_headers()
        if self.command != "HEAD":
            self.wfile.write(body)

    def do_GET(self):
        u = urlsplit(self.path)
        q = parse_qs(u.query)
        if "key" in q and hmac.compare_digest(q["key"][0], KEY):
            return self.send(302, b"", extra=[("Location", u.path), ("Set-Cookie", f"pe_key={KEY}; HttpOnly; SameSite=Strict; Path=/; Max-Age=31536000")])
        if not self.authed():
            return self.send(403, "Open the editor with its full link (the one with ?key=).".encode(), "text/plain; charset=utf-8")
        path = unquote(u.path)
        try:
            if path == "/__edit/editor.js" or path == "/__edit/editor.css":
                return self.file(os.path.join(HERE, os.path.basename(path)))
            if path == "/__edit/state":
                return self.send(200, {"settings": get_settings(), "undo": len(UNDO), "redo": len(REDO),
                                       "asks": [{k: a[k] for k in ("id", "status", "reply", "note")} for a in ASKS[-5:]]})
            if path.endswith("/"):
                path += "index.html"
            f = safe(path)
            if not os.path.isfile(f):
                return self.send(404, b"not found", "text/plain")
            if f.endswith(".html") and "raw" not in q:
                return self.page(path, f)
            return self.file(f)
        except PermissionError:
            return self.send(403, b"no", "text/plain")
        except (BrokenPipeError, ConnectionResetError):
            pass

    do_HEAD = do_GET

    def page(self, path, f):
        with LOCK:
            full, v = read(f), ""
            try:
                srcf = source_of(path)
                src = read(srcf)
                v = ver(src)
                if srcf == f:
                    full = annotate(src)
                else:
                    body = src.rstrip()
                    full = full.replace(body, annotate(body), 1)
            except FileNotFoundError:
                pass
        inject = (f'<script>window.__PE={{page:{json.dumps(path)},ver:{json.dumps(v)}}}</script>'
                  '<link rel="stylesheet" href="/__edit/editor.css"><script src="/__edit/editor.js" defer></script>')
        full = full.replace("</head>", inject + "</head>", 1)
        self.send(200, full.encode(), "text/html; charset=utf-8")

    def file(self, f):
        size = os.path.getsize(f)
        ctype = mimetypes.guess_type(f)[0] or "application/octet-stream"
        lo, hi, code = 0, size - 1, 200
        m = re.fullmatch(r"bytes=(\d*)-(\d*)", self.headers.get("Range", ""))
        if m and size and (m[1] or m[2]):
            lo = int(m[1]) if m[1] else max(0, size - int(m[2]))
            hi = min(int(m[2]), size - 1) if m[1] and m[2] else size - 1
            if lo > hi:
                return self.send(416, b"", extra=[("Content-Range", f"bytes */{size}")])
            code = 206
        self.send_response(code)
        self.send_header("Content-Type", ctype)
        self.send_header("Accept-Ranges", "bytes")
        self.send_header("Content-Length", str(hi - lo + 1 if size else 0))
        self.send_header("Cache-Control", "no-cache")
        if code == 206:
            self.send_header("Content-Range", f"bytes {lo}-{hi}/{size}")
        self.end_headers()
        if self.command == "HEAD":
            return
        with open(f, "rb") as h:
            h.seek(lo)
            left = hi - lo + 1
            while left > 0:
                chunk = h.read(min(1 << 18, left))
                if not chunk:
                    break
                self.wfile.write(chunk)
                left -= len(chunk)

    def do_POST(self):
        n = int(self.headers.get("Content-Length", 0))
        o = self.headers.get("Origin")
        if not self.authed() or (o and urlsplit(o).netloc != self.headers.get("Host")) or n > 25 << 20:
            self.close_connection = True
            return self.send(403, {"error": "no access"})
        data = self.rfile.read(n)
        try:
            p = urlsplit(self.path)
            if p.path == "/__edit/upload":
                r = upload(parse_qs(p.query).get("name", [""])[0], data)
            else:
                q = json.loads(data or b"{}")
                r = {"/__edit/edit": lambda: edit(q), "/__edit/undo": lambda: step(UNDO, REDO, True),
                     "/__edit/redo": lambda: step(REDO, UNDO, False), "/__edit/settings": lambda: put_settings(q),
                     "/__edit/publish": publish,
                     "/__edit/ask": lambda: ask(q), "/__edit/ask-take": lambda: ask_take(q), "/__edit/ask-done": lambda: ask_done(q)}[p.path]()
            self.send(200, r)
        except Exception as e:   # tell the page instead of dropping the connection
            self.send(500, {"error": f"{type(e).__name__}: {e}"})


if __name__ == "__main__":
    ThreadingHTTPServer((os.environ.get("HOST", "127.0.0.1"), PORT), H).serve_forever()
