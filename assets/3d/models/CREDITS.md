# Credits - 3D models and photo textures

All files were processed the same way unless noted: converted/kept as .glb, re-centred at the origin,
uniformly scaled so the largest dimension is 1.0, rotated about Y so the front/screen faces +Z (up = +Y).
No decimation was needed (all models are under 3.2k triangles). Embedded textures: only the Xbox controller has one (256x256 PNG, unchanged).
Source files were downloaded from Poly Pizza (poly.pizza); the license is stated on each model page.

## 3D models

| File | Title | Author | Source | License | Tris | Size |
|---|---|---|---|---|---|---|
| xbox360_controller_white.glb | "Videogame Controller" (white Xbox 360 pad) | Poly by Google | https://poly.pizza/m/6365MG_Pr_f | CC-BY 3.0 https://creativecommons.org/licenses/by/3.0/ | 1540 | 30 KB |
| ipod_classic_white.glb | "MP3 player" (white iPod-classic style) | Poly by Google | https://poly.pizza/m/42xOLZ3zPLm | CC-BY 3.0 | 346 | 9 KB |
| ipod_classic_black.glb | "MP3 player" (black iPod with click wheel) | Poly by Google | https://poly.pizza/m/1-LS9YxIN5A | CC-BY 3.0 | 3198 | 161 KB |
| laptop_black_boxy.glb | "Basic Laptop" | Stephen Faett | https://poly.pizza/m/0ZL6QLRkdjR | CC-BY 3.0 | 1088 | 59 KB |
| laptop_kenney_cc0.glb | "Laptop" | Kenney | https://poly.pizza/m/GnbwSUiVty | CC0 1.0 https://creativecommons.org/publicdomain/zero/1.0/ | 136 | 12 KB |
| crt_monitor.glb | "CRT Monitor" | Jarlan Perez | https://poly.pizza/m/8jVB0zIXKCv | CC-BY 3.0 | 896 | 52 KB |

Changes: recentred, rescaled to unit size, laptops and CRT rotated 180 degrees about Y so the screen faces +Z. Nothing else (vertex colours / materials kept).
christmas_tree.glb (snow mode only, assets/js/tree.js): "Christmas tree" by CHL (https://sketchfab.com/chl_), https://sketchfab.com/3d-models/christmas-tree-2683bbd6f802480cb36c901d357ff119, CC BY 4.0 https://creativecommons.org/licenses/by/4.0/ (Sketchfab), 2444 tris, 105 KB. Packed by tools/build_tree_glb.py: the one mesh is cut into its own loose parts (leaves, trunk, cane_*, bauble_*, gift_*) so each can be clicked, turned up +Y, centred on the trunk's axis, scaled to height 1.0; the 2048 px texture shrunk to 64 px (shown with nearest filtering). Nothing modelled. assets/img/tree-still.webp is a render of it (the placeholder before the 3D starts and the picture without WebGL).
psx_bookshelf.glb (the CD rack in "My taste", assets/js/discs.js): "PSX Style Wooden Bookshelf (Low Poly)" by profileFromHere (https://sketchfab.com/profileFromHere), https://sketchfab.com/3d-models/psx-style-wooden-bookshelf-low-poly-bf8be00f3d344ebdafd701fb90d65497, CC BY 4.0 https://creativecommons.org/licenses/by/4.0/ (Sketchfab), 76 tris, 35 KB. Packed by tools/build_bookshelf_glb.py: mesh and UVs unchanged, the 256 px texture shrunk to 128 px (nearest filtering), material set to non-metal. discs.js instances it in a ring and stretches it. Nothing modelled.
Note: no real ThinkPad mesh exists under CC0/CC-BY with a download that works without a login (Sketchfab downloads need an account), so laptop_black_boxy / laptop_kenney_cc0 are generic boxy laptops.

## Photo textures

Originals: /home/matthew/uni-portfolio/materials/Web Textures/  Retro crops (perspective-corrected, <=256 px, PNG): site-v2/assets/3d/tex/web/

| Output | Original file | Title / author | Source | License |
|---|---|---|---|---|
| tex/web/thinkpad_t60_deck.png (256x184, keyboard deck straight-on) | tp_t60_deck_CCBY_JoshCarlson.jpg | "IBM ThinkPad T60 (1)" - Josh Carlson | https://commons.wikimedia.org/wiki/File:IBM_ThinkPad_T60_(1).jpg | CC BY 2.0 https://creativecommons.org/licenses/by/2.0 |
| tex/web/thinkpad_lid_logo.png (256x256, matte black lid with ThinkPad logo) | tp_t410_lid.jpg | "Thinkpad logo on lid of Lenovo ThinkPad T410" - Pittigrilli | https://commons.wikimedia.org/wiki/File:Thinkpad_logo_on_lid_of_Lenovo_ThinkPad_T410_(2011)_how_it_looks_after_13_years_of_heavy_use.jpg | CC0 1.0 |
| tex/web/thinkpad_t61_rear_ports.png (256x28, rear port strip of a T61) | tp_380ed_t61.jpg | "ThinkPad 380ED and T61" - Matthew Lukens | https://commons.wikimedia.org/wiki/File:ThinkPad_380ED_and_T61_(3252175864).jpg | CC BY-SA 2.0 https://creativecommons.org/licenses/by-sa/2.0 |
| tex/web/ipod_classic_silver_front.png (154x256) | ipod_my.jpg | "My iPod Classic" - Dr GMC from Cairo, Egypt | https://commons.wikimedia.org/wiki/File:My_iPod_Classic_(13706877894).jpg | CC BY 2.0 |
| tex/web/ipod_classic_back.png (154x256, back with Apple logo/"iPod 80GB") | ipod80_b.jpg | "iPod classic 80 GB (A1238, YMV)" - Raimond Spekking | https://commons.wikimedia.org/wiki/File:IPod_classic_80_GB_(A1238,_YMV)-9876.jpg | CC BY-SA 4.0 https://creativecommons.org/licenses/by-sa/4.0 |

Changes: perspective-corrected crop, downscaled (area filter) to PNG. CC BY-SA: derived textures must be shared under the same license with attribution.
Caveat: the silver iPod's screen has a cracked glass; replace the screen area with a flat colour/emissive texture. The ThinkPad closed-lid-from-above and true side photos were not found under a free license (the lid logo texture is from a T410, same matte black lid style).

## Used on the site since 2026-11-30 (Sketchfab, CC BY 4.0; simplified and re-packed with gltf-transform)
- thinkpad_sf.glb: "Lenovo ThinkPad Laptop" by masanimations, https://sketchfab.com/3d-models/lenovo-thinkpad-laptop-c46575a1769040159db80dd60b727f7c
- ipod_sf.glb: "iPod Classic" by Timothy Ahene, https://sketchfab.com/3d-models/ipod-classic-13dbe30b0e45408c8bfaddfe6a4e8786
- xbox360_sf.glb: "XBOX 360 Controller" by joshuagoldenburgh, https://sketchfab.com/3d-models/xbox-360-controller-b2c37a2b0bce4145bff6672d105a5567
- owl_ai.glb: generated from the author's photo of his owl toy with Hunyuan3D-2.1 (Tencent), image-to-3D with texture; texture downsized to 1024 WebP.
- xbox360_case.glb: "Xbox 360 Game Box" by PepinoCosmico (CC BY 4.0), https://sketchfab.com/3d-models/xbox-360-game-box-fd9100a5ae304dc58a3fb6820d036f87 ; packed with gltf-transform (textures WebP; the original Left 4 Dead 2 label art was replaced by a plain wrap). On the site its label texture is replaced at runtime by assets/img/covers/<slug>.webp (made by tools/make_covers.py from the author's own screenshots and video frames; only the white XBOX 360 header band and the spine logo come from the original label texture).
- xbox_one_case.glb: "Xbox Game case" by Tonino (CC BY 4.0), https://sketchfab.com/3d-models/xbox-game-case-3011f68dc849456f82500e9dd7acfee2 ; only the closed case is kept (the open variant is dropped), its parts are re-parented so the front cover turns on its spine and the disc can lift out, vertex data quantized, packed by tools/build_caseview_glb.mjs (textures shrunk to small JPEGs). Used by assets/js/caseview.js, which paints each game's cover (assets/img/covers/<slug>.webp) onto its paper insert and disc at runtime.
- xbox_case.glb (no longer used on the site): "Original Xbox Case Battlefront II" by quentin.cdt (CC BY 4.0), https://sketchfab.com/3d-models/original-xbox-case-battlefront-ii-d5f7df5462b44a6d8340bf27bbde3dfe
- playdate_cb3d.glb: "PLAYDATE" by CB3D (CC BY 4.0), https://sketchfab.com/3d-models/playdate-868ca42e18854499aea5f8e1b4864781 ; packed into one glb with textures at 512 px; the yellow is matched to my own Playdate, and the screen texture shows my Playdate's clock (from my photo, 1-bit). Nothing modelled.
- corkboard_icevanilla.glb: "PSX-Style Cork Board, Notes, Polaroids & Pins" by Icevanilla (CC BY 4.0), https://sketchfab.com/3d-models/psx-style-cork-board-notes-polaroids-pins-92c8eed11d404a01b0ca2237919c79c6 ; the wall, both newspapers (and their printed image) and the handwritten paper sheets are left out, the handwriting on the texture atlas is blanked, textures packed at 512 px or less. On the main page (assets/js/board.js) the kit's own board, polaroids, post-its, pins and tape are moved, turned, scaled and cloned into a detective board; the photo and note faces show my own pictures and text, drawn at runtime. Nothing modelled.
- cd_jewel_case.glb: "CD + Jewel Case" by bloobloo (CC BY 4.0), https://sketchfab.com/3d-models/f6c8386e76e54918b551ebdd276479dd ; the open lid is turned shut on its own hinge, the CD (floating next to the case in the source) is put into the tray, parts re-parented and renamed, the cover UVs re-laid so a square cover fills the front, textures shrunk to small WebPs, packed with meshopt by tools/build_jewel_glb.mjs. Nothing modelled. Used by assets/js/discs.js, which puts each album's cover (assets/img/discs/<slug>.webp, album art from the iTunes Store and YouTube Music) on the front at runtime.
