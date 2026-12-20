"""Builds projects/<slug>.html: the shared shell (header, next-link, iPod, scripts) + <slug>.html in this folder.
Run: python3 tools/project-pages/assemble.py   (optional arg: output folder)"""
import sys, os, html
FR = os.path.dirname(os.path.abspath(__file__))
OUT = sys.argv[1] if len(sys.argv) > 1 else os.path.join(FR, "..", "..", "projects")
PAGES = {
    "bit-it": ("Bit It", "Bit It: A two-player platformer in a one-bit world. You only get through together.", "kinoklip", "Kinoklip", False),
    "kinoklip": ("Kinoklip", "Kinoklip: A GPU-accelerated video editor for Linux.", "kiri", "Kiri", False),
    "kiri": ("Kiri", "Kiri: Scrolling tiling windows for KDE Plasma 6.", "scroll-past-your-life", "Scroll past your life", False),
    "scroll-past-your-life": ("Scroll past your life", "Scroll past your life: Doom-scroll for five minutes. By the end you are eighty.", "blenda-maniac", "Blend’a Maniac", False),
    "blenda-maniac": ("Blend’a Maniac", "Blend’a Maniac: You are the blender. Smash fruit, keep the juice flowing.", "full-steam", "Full Steam", False),
    "full-steam": ("Full Steam", "Full Steam: Run a train: scan tickets, kick out the wrong passengers.", "movement", "Movement", False),
    "movement": ("Movement", "Movement: Fast first-person movement in the spirit of ULTRAKILL.", "platformer", "Platformer", True),
    "platformer": ("Platformer", "Platformer: A 3D platformer test in the spirit of Mario.", "bit-it", "Bit It", True),
}
T = """<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<link rel="icon" href="../assets/img/favicon.svg" type="image/svg+xml">
<link rel="icon" href="../assets/img/favicon.png" type="image/png">
<title>{title} · Matthew P.</title>
<meta name="description" content="{desc}">
<link rel="stylesheet" href="../assets/css/project.css?v=3">
<link rel="stylesheet" href="../assets/css/p-{slug}.css?v=12">
<link rel="stylesheet" href="../assets/css/ps1.css">
</head>
<body class="pp" data-page="{slug}">

<header class="top">
  <a class="name" href="../index.html">Matthew P.</a>
  <nav aria-label="Main">
    <a href="../index.html#work">Work</a>
    <a href="../index.html#about">About</a>
    <a href="../index.html#contact">Contact</a>
  </nav>
</header>

{main}
<nav class="proj-next" aria-label="More work">
  <a href="../index.html#work">← All work</a>
  <a href="{next}.html">Next: {nexttitle} →</a>
</nav>

<aside class="ipod" aria-label="Music player">
  <div class="screen">
    <span class="np">Now playing</span>
    <strong class="title">Inside of a Castle</strong>
    <span class="bar"><i></i></span>
  </div>
  <div class="wheel">
    <button class="prev" aria-label="Previous track">◀◀</button>
    <button class="play" aria-label="Play">▶</button>
    <button class="next" aria-label="Next track">▶▶</button>
  </div>
  <audio preload="none"></audio>
</aside>
<div class="ps1 ipod3d" data-model="ipod" aria-hidden="true"></div>

<script src="../assets/js/settings.js?v=1"></script>
<script src="../assets/js/main.js?v=2" defer></script>
<script src="../assets/js/project.js?v=8" defer></script>
<script src="../assets/js/edge.js?v=3" defer></script>
<script src="../assets/js/anim.js?v=1" defer></script>
<script src="../assets/js/stats.js" defer></script>
<script type="module" src="../assets/js/ps1.js?v=7"></script>
</body>
</html>
"""
for slug, (title, desc, nxt, nt, _) in PAGES.items():
    f = os.path.join(FR, slug + ".html")
    if not os.path.exists(f):
        continue
    main = open(f).read().rstrip() + "\n"
    open(os.path.join(OUT, slug + ".html"), "w").write(T.format(title=title, desc=html.escape(desc), slug=slug, main=main, next=nxt, nexttitle=nt))
    print("wrote", slug)
