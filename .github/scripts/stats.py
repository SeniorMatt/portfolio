"""Writes assets/data/stats.json: GitHub stars of SeniorMatt's repos and the
state (open / merged / closed) of every pull or merge request linked in linux.html.
Run daily by .github/workflows/stats.yml; stats.js puts the numbers on the pages."""
import json, os, re, urllib.request, datetime

USER = "SeniorMatt"
TOKEN = os.environ.get("GITHUB_TOKEN", "")

def get(url, github=True):
    req = urllib.request.Request(url, headers={"User-Agent": "portfolio-stats"})
    if github and TOKEN:
        req.add_header("Authorization", "Bearer " + TOKEN)
    with urllib.request.urlopen(req, timeout=30) as r:
        return json.load(r)

stars = {r["name"]: r["stargazers_count"]
         for r in get(f"https://api.github.com/users/{USER}/repos?per_page=100")}

html = open("linux.html", encoding="utf-8").read()
prs = {}
for owner, repo, n in set(re.findall(r'https://github\.com/([\w.-]+)/([\w.-]+)/pull/(\d+)', html)):
    try:
        d = get(f"https://api.github.com/repos/{owner}/{repo}/pulls/{n}")
        prs[f"https://github.com/{owner}/{repo}/pull/{n}"] = (
            "merged" if d.get("merged_at") else d["state"])
    except Exception as e:
        print("skip", owner, repo, n, e)
for path, n in set(re.findall(r'https://invent\.kde\.org/([\w./-]+?)/-/merge_requests/(\d+)', html)):
    try:
        d = get(f"https://invent.kde.org/api/v4/projects/{path.replace('/', '%2F')}/merge_requests/{n}", github=False)
        prs[f"https://invent.kde.org/{path}/-/merge_requests/{n}"] = d["state"]  # opened/merged/closed
    except Exception as e:
        print("skip", path, n, e)

out = {"stars": stars, "prs": dict(sorted(prs.items())),
       "merged": sum(1 for s in prs.values() if s == "merged")}
old = None
try:
    old = json.load(open("assets/data/stats.json", encoding="utf-8"))
    old.pop("updated", None)
except Exception:
    pass
if old != out:  # only touch the file (and make a commit) when a number changed
    out["updated"] = datetime.date.today().isoformat()
    os.makedirs("assets/data", exist_ok=True)
    with open("assets/data/stats.json", "w", encoding="utf-8") as f:
        json.dump(out, f, indent=1)
        f.write("\n")
print(json.dumps(out)[:400])
