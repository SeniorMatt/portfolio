"""OLD generator (one shared template). The project pages are now built from tools/project-pages/
(one fragment per page + assemble.py). Running this would overwrite the redesigned pages, so it refuses
unless you pass --force."""
import sys
if "--force" not in sys.argv:
    sys.exit("build_projects.py is retired: edit tools/project-pages/<slug>.html and run python3 tools/project-pages/assemble.py")
import html, pathlib
ROOT = pathlib.Path(__file__).resolve().parent.parent
A = "../assets/"

P = [
 dict(slug="bit-it", title="Bit It", logo="img/bitit-logo.webp", dark=True, kind="Steam game · in development",
      pitch="A two-player platformer in a one-bit world. You only get through together.",
      video="video/bit-it-trailer.mp4", poster="video/bit-it-poster.jpg", controls=True,
      spec=[("Genre", "co-op platformer"), ("Players", "2"), ("Engine", "Godot 4 · C#"), ("Status", "coming soon on Steam")],
      text=[],
      links=[("Wishlist on Steam", "https://store.steampowered.com/app/4069270/"), ("Demo on Steam", "https://store.steampowered.com/app/4672550/")],
      shots=[("img/bitit-2.webp", 900, 506, "Bit It level with ladders and towers in the rain"),
             ("img/bitit-3.webp", 900, 506, "Bit It cutscene: a character says Hey… Dudes"),
             ("img/bitit-5.webp", 900, 506, "Bit It co-op puzzle room")]),
 dict(slug="kinoklip", title="Kinoklip", kind="Tool · open source · ★ 231",
      pitch="A GPU-accelerated video editor for Linux.",
      img=("img/kinoklip-edit.webp", 900, 506, "Kinoklip editing a clip on the timeline"),
      spec=[("Language", "C++"), ("Built with", "Qt 6 · FFmpeg"), ("Runs on", "Linux"), ("Stars", "231 on GitHub")],
      text=[], links=[("See on GitHub", "https://github.com/SeniorMatt/kinoklip")],
      shots=[("img/kinoklip-color.webp", 900, 506, "Kinoklip colour grading panel")]),
 dict(slug="kiri", title="Kiri", kind="Tool · open source · ★ 160",
      pitch="Scrolling tiling windows for KDE Plasma 6.",
      video="video/kiri.mp4", poster="video/kiri.jpg",
      spec=[("Style", "niri-style scrolling tiling"), ("For", "KDE Plasma 6"), ("Based on", "Karousel"), ("Stars", "160 on GitHub")],
      text=["Windows sit on an endless strip that you scroll sideways. It started as a fork of Karousel, and I keep working on it."],
      links=[("See on GitHub", "https://github.com/SeniorMatt/kiri")],
      extra='<p class="proj-kde">I also contributed to KDE Plasma itself. <a href="https://invent.kde.org/plasma/plasma-desktop/-/merge_requests/4081">My merge request →</a></p>'),
 dict(slug="scroll-past-your-life", title="Scroll past your life", kind="Game jam · GMTK 2026",
      pitch="Doom-scroll for five minutes. By the end you are eighty.",
      img=("img/jam-scroll.webp", 900, 506, "Scroll past your life: a tired boy staring at his phone"),
      spec=[("Jam", "GMTK Game Jam 2026"), ("Team", "solo"), ("Time", "4 days")],
      text=[], links=[("Play on itch.io", "https://matthewo-0.itch.io/scroll-past-your-life")],
      shots=[("img/jam-scroll-2.webp", 900, 506, "Scroll past your life, later in the game")]),
 dict(slug="blenda-maniac", title="Blend’a Maniac", kind="Game jam · Juniper Dev Jam",
      pitch="You are the blender. Smash fruit, keep the juice flowing.",
      img=("img/jam-blenda.webp", 900, 682, "Blend'a Maniac title screen with angry fruit"),
      spec=[("Jam", "Juniper Dev Jam"), ("Team", "4 people"), ("Time", "7 days")],
      text=[], links=[("Play on itch.io", "https://matthewo-0.itch.io/blenda-maniac")],
      shots=[("img/jam-blenda-2.webp", 900, 506, "Blend'a Maniac gameplay")]),
 dict(slug="full-steam", title="Full Steam", kind="Game jam · Jerbob’s Silly Jam",
      pitch="Run a train: scan tickets, kick out the wrong passengers.",
      img=("img/jam-steam.webp", 900, 739, "Full Steam: a black steam train on green grass"),
      spec=[("Jam", "Jerbob’s Silly Jam"), ("Time", "3 days")],
      text=[], links=[("Play on itch.io", "https://matthewo-0.itch.io/full-steam-game")]),
 dict(slug="movement", title="Movement", kind="Prototype",
      pitch="Fast first-person movement in the spirit of ULTRAKILL.",
      video="video/proto-movement.mp4", poster="video/proto-movement.jpg", loop=True,
      spec=[("Kind", "prototype"), ("Feel", "fast, first-person")], text=[], links=[], pad=True),
 dict(slug="platformer", title="Platformer", kind="Prototype",
      pitch="A 3D platformer test in the spirit of Mario.",
      video="video/proto-platformer.mp4", poster="video/proto-platformer.jpg", loop=True,
      spec=[("Kind", "prototype"), ("Feel", "3D platforming")], text=[], links=[], pad=True),
]

e = html.escape
def page(k, p):
    nxt = P[(k + 1) % len(P)]
    if p.get("video"):
        attrs = "controls preload=\"none\"" if p.get("controls") else "muted loop playsinline preload=\"none\" controls data-autoplay"
        media = f'<video {attrs} poster="{A}{p["poster"]}" width="1280" height="720"><source src="{A}{p["video"]}" type="video/mp4"></video>'
    else:
        s, w, h, alt = p["img"]
        media = f'<img src="{A}{s}" alt="{e(alt)}" width="{w}" height="{h}">'
    title = f'<img class="logo" src="{A}{p["logo"]}" alt="{e(p["title"])}" width="616" height="353">' if p.get("logo") else e(p["title"])
    spec = "".join(f'<div><dt>{e(a)}</dt><dd>{e(b)}</dd></div>' for a, b in p["spec"])
    text = "".join(f"<p>{e(t)}</p>" for t in p["text"])
    links = "".join(f'<a class="btn" href="{u}">{e(t)}</a>' for t, u in p["links"])
    links = f'<p class="links">{links}</p>' if links else ""
    shots = "".join(f'<figure class="print"><img src="{A}{s}" alt="{e(alt)}" width="{w}" height="{h}" loading="lazy"></figure>' for s, w, h, alt in p.get("shots", []))
    shots = f'<div class="proj-shots">{shots}</div>' if shots else ""
    pad = (f'<div class="proj-pad"><div class="pad3d ps1" data-model="gamepad" aria-label="My Xbox 360 controller in 3D. Drag to turn it.">'
           f'<img src="{A}img/gamepad.webp" alt="My white Xbox 360 controller" width="888" height="645" loading="lazy"></div>'
           f'<p>Played with this pad.</p></div>') if p.get("pad") else ""
    return f'''<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<link rel="icon" href="{A}img/favicon.svg" type="image/svg+xml">
<link rel="icon" href="{A}img/favicon.png" type="image/png">
<title>{e(p["title"])} · Matthew O.</title>
<meta name="description" content="{e(p["title"])}: {e(p["pitch"])}">
<link rel="stylesheet" href="{A}css/style.css">
<link rel="stylesheet" href="{A}css/ps1.css">
</head>
<body{' class="dark"' if p.get("dark") else ""}>

<header class="top">
  <a class="name" href="../index.html">Matthew O.</a>
  <nav aria-label="Main">
    <a href="../index.html#work">Work</a>
    <a href="../index.html#about">About</a>
    <a href="../index.html#contact">Contact</a>
  </nav>
</header>

<main class="proj">
  <p class="proj-kind">{e(p["kind"])}</p>
  <h1>{title}</h1>
  <p class="pitch">{e(p["pitch"])}</p>

  <div class="proj-media">{media}</div>

  <div class="proj-info">
    <div class="proj-text">{text}{links}{p.get("extra", "")}</div>
    <dl class="spec">{spec}</dl>
  </div>
  {pad}
  {shots}

  <nav class="proj-next" aria-label="More work">
    <a href="../index.html#work">← All work</a>
    <a href="{nxt["slug"]}.html">Next: {e(nxt["title"])} →</a>
  </nav>
</main>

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

<script src="{A}js/main.js" defer></script>
<script type="module" src="{A}js/ps1.js"></script>
</body>
</html>
'''

for k, p in enumerate(P):
    (ROOT / "projects" / f'{p["slug"]}.html').write_text(page(k, p))
print("built", len(P), "pages")
