#!/usr/bin/env python3
"""Claude's end of "Ask Claude".   ask.py wait = block until a request comes, print it   |   ask.py done ID "reply" """
import json, os, sys, time, urllib.request

KEY = open(os.path.expanduser("~/.config/portfolio-editor.key")).read().strip()
URL = "http://%s:%s/__edit/" % (os.environ.get("HOST", "127.0.0.1"), os.environ.get("PORT", "8770"))


def post(what, body):
    r = urllib.request.Request(URL + what, json.dumps(body).encode(), {"Cookie": "pe_key=" + KEY})
    return json.load(urllib.request.urlopen(r, timeout=20))


if sys.argv[1] == "done":
    print(post("ask-done", {"id": sys.argv[2], "reply": " ".join(sys.argv[3:])}))
else:
    while True:
        try:
            a = post("ask-take", {})["ask"]
        except OSError:
            a = None   # the editor is closed or restarting
        if a:
            print(json.dumps(a, ensure_ascii=False, indent=1))
            break
        time.sleep(2)
