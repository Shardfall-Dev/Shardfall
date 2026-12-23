#!/usr/bin/env python3
"""Marketing video factory, step 3: compose, mix, subtitle and render one episode in 16:9, 9:16 and 1:1, and write everything the owner
needs to approve and publish it (titles, descriptions, captions, thumbnails, approval sheet). Nothing is uploaded.
usage: compose.py <episode.json> <work dir> <out dir> [--site URL] [--aspects land,vert,square]
Needs ffmpeg, Pillow, fontTools+brotli (the site's WOFF2 fonts are converted once into WORK/../fonts), node + playwright (to rasterise the logo SVG).
Inputs from the earlier steps: WORK/<land|vert>/<shot>/frame_*.jpg and <shot>.audio.json (shoot.js), WORK/voice/lines.json (narrate.py).
Rules (marketing/VIDEO_PRODUCTION.md): real frames only; straight cuts or short dissolves; staged shots carry the corner label; subtitles
burned into 9:16 and 1:1 (and 16:9 unless the episode says "burn16x9": false), an .srt for YouTube; music is our own cue, ducked under the
voice; the engine's own sound effects mixed low; loudness about -14 LUFS."""
import json, os, sys, subprocess, shutil, textwrap, datetime
from PIL import Image, ImageDraw, ImageFont, ImageFilter, ImageEnhance

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '../..'))
a = sys.argv[1:]
if len(a) < 3: sys.exit(__doc__)
def opt(k, d=None):
  return a[a.index('--' + k) + 1] if '--' + k in a else d
ep = json.load(open(a[0])); WORK = os.path.abspath(a[1]); OUT = os.path.abspath(a[2]); SITE = opt('site', ''); ASPECTS = opt('aspects', 'land,vert,square').split(',')
FPS = ep.get('fps', 30)
os.makedirs(OUT, exist_ok=True); TMP = os.path.join(WORK, 'compose'); os.makedirs(TMP, exist_ok=True)
SIZE = {'land': (1920, 1080), 'vert': (1080, 1920), 'square': (1080, 1080)}
SAFE = (110, 220, 810, 1250)   # x, y, w, h inside the 1080x1920 frame: clear of TikTok / Reels / Shorts buttons and caption (about 220 px top, 450 px bottom, 160 px right; the sides are cropped on tall phones)
SRC = {'land': 'land', 'vert': 'vert', 'square': 'land'}   # the square cut is the centre of the 16:9 take (1080 of 1920 wide, no scaling)
NIGHT, PARCH, GOLD, GOLDT = (20, 16, 12), (239, 227, 196), (201, 162, 74), (233, 207, 134)
SERIES = {'world': ('The World of Anniabreen', GOLD), 'death': ('Death Has Consequences', (150, 44, 44)), 'craft': ('Masters of Craft', (92, 140, 88)),
          'beyond': ('Beyond the City Walls', GOLD), 'life': ('Life in Anniabreen', PARCH), 'diary': ('Developer Diaries', PARCH), 'tales': ('Tales of Anniabreen', GOLD)}

def run(cmd): subprocess.run(cmd, check=True)

# ---------- fonts (the website's own, SIL OFL) ----------
FD = os.path.join(os.path.dirname(WORK.rstrip('/')), 'fonts'); os.makedirs(FD, exist_ok=True)
def font(name, size):
  ttf = os.path.join(FD, name + '.ttf')
  if not os.path.exists(ttf):
    from fontTools.ttLib import TTFont
    f = TTFont(os.path.join(ROOT, 'site/src/fonts', name + '.woff2')); f.flavor = None; f.save(ttf)
  return ImageFont.truetype(ttf, size)
CINZEL, GARA, FELL = 'cinzel-latin-700-normal', 'eb-garamond-latin-600-normal', 'im-fell-english-sc-latin-400-normal'

def logo_png(width):
  p = os.path.join(TMP, f'logo_{width}.png')
  if os.path.exists(p): return p
  svg = open(os.path.join(ROOT, 'site/src/img/logo.svg')).read()
  html = '<html><body style="margin:0;background:transparent"><div id="l" style="width:%dpx">%s</div></body></html>' % (width, svg.replace('<svg ', '<svg style="width:100%;height:auto;display:block" ', 1))
  hp = os.path.join(TMP, 'logo.html'); open(hp, 'w').write(html)
  js = ("const {chromium}=require('playwright');(async()=>{const b=await chromium.launch({executablePath:process.env.CHROME||'/opt/pw-browsers/chromium'});"
        "const pg=await b.newPage({viewport:{width:%d,height:%d}});await pg.goto('file://%s');"
        "await (await pg.$('#l')).screenshot({path:'%s',omitBackground:true});await b.close();})()") % (width + 20, width + 20, hp, p)
  env = dict(os.environ); env.setdefault('NODE_PATH', subprocess.run(['npm', 'root', '-g'], capture_output=True, text=True).stdout.strip())
  subprocess.run(['node', '-e', js], check=True, env=env); return p

# ---------- text drawing ----------
def outlined(d, xy, text, f, fill, stroke=(10, 8, 6), sw=3, anchor='la'):
  d.text(xy, text, font=f, fill=fill, stroke_width=sw, stroke_fill=stroke, anchor=anchor)
def wrap(text, f, maxw, d):
  words, lines, cur = text.split(), [], ''
  for w in words:
    t = (cur + ' ' + w).strip()
    if d.textlength(t, font=f) <= maxw or not cur: cur = t
    else: lines.append(cur); cur = w
  if cur: lines.append(cur)
  return lines

def subtitle_png(text, asp, path):
  W, H = SIZE[asp]; im = Image.new('RGBA', (W, H), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
  size = {'land': 46, 'vert': 58, 'square': 50}[asp]; f = font(GARA, size)
  lines = wrap(text, f, W * 0.78 if asp != 'vert' else SAFE[2] - 40, d)[:3]
  lh = int(size * 1.22); y0 = {'land': H - 90 - lh * len(lines), 'vert': SAFE[1] + SAFE[3] - 24 - lh * len(lines), 'square': H - 80 - lh * len(lines)}[asp]
  for i, ln in enumerate(lines):
    tw = d.textlength(ln, font=f); x = (W - tw) / 2; y = y0 + i * lh
    d.rectangle([x - 16, y - 4, x + tw + 16, y + lh - 2], fill=(20, 16, 12, 150))
  for i, ln in enumerate(lines): outlined(d, (W / 2, y0 + i * lh + lh / 2), ln, f, PARCH, anchor='mm')
  im.save(path)

def hook_png(asp, path):   # the series label and the episode's title, over the first shot (the event is the hook, not a logo)
  W, H = SIZE[asp]; im = Image.new('RGBA', (W, H), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
  name, col = SERIES.get(ep['series'], (ep['series'], GOLD))
  fs = {'land': 30, 'vert': 40, 'square': 32}[asp]; ft = {'land': 62, 'vert': 76, 'square': 62}[asp]
  y = {'land': 60, 'vert': SAFE[1] + 70, 'square': 60}[asp]
  band = Image.new('RGBA', (W, int(ft * 3.3)), (20, 16, 12, 0)); bd = ImageDraw.Draw(band)
  for i in range(band.height): bd.line([(0, i), (W, i)], fill=(20, 16, 12, int(150 * (1 - i / band.height))))
  im.alpha_composite(band, (0, max(0, y - 40)))
  outlined(d, (W / 2, y), name.upper(), font(CINZEL, fs), col, anchor='mt')
  HW = W * 0.88 if asp != 'vert' else SAFE[2] - 30
  tl = wrap(ep['hook'], font(CINZEL, ft), HW, d)
  while len(tl) > 2 and ft > 40:   # shrink a long hook until it fits on two lines, never cut it
    ft -= 4; tl = wrap(ep['hook'], font(CINZEL, ft), HW, d)
  for i, ln in enumerate(tl[:3]): outlined(d, (W / 2, y + fs + 18 + i * int(ft * 1.15)), ln, font(CINZEL, ft), GOLDT, sw=4, anchor='mt')
  im.save(path)

def staged_png(asp, path):
  W, H = SIZE[asp]; im = Image.new('RGBA', (W, H), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
  f = font(GARA, {'land': 28, 'vert': 34, 'square': 28}[asp]); t = 'Staged in-game scene'
  tw = d.textlength(t, font=f); x = W - tw - 34; y = {'land': 28, 'vert': SAFE[1] + 8, 'square': 28}[asp]
  if asp == 'vert': x = SAFE[0] + (SAFE[2] - tw) / 2
  d.rectangle([x - 12, y - 6, x + tw + 12, y + f.size + 8], fill=(20, 16, 12, 150)); outlined(d, (x, y), t, f, PARCH, sw=2)
  im.save(path)

def mark_png(asp, path):
  W, H = SIZE[asp]; im = Image.new('RGBA', (W, H), (0, 0, 0, 0))
  m = Image.open(os.path.join(ROOT, 'site/src/img/logo-mark-180.png')).convert('RGBA'); s = int(W * 0.075); m = m.resize((s, s), Image.LANCZOS)
  m.putalpha(m.getchannel('A').point(lambda v: int(v * 0.6)))
  pos = (W - s - 28, H - s - 28) if asp != 'vert' else (SAFE[0] + SAFE[2] - s - 12, SAFE[1] + 8)
  im.alpha_composite(m, pos); im.save(path)

def endcard_png(asp, path):
  W, H = SIZE[asp]; im = Image.new('RGB', (W, H), NIGHT)
  tex = os.path.join(ROOT, 'site/src/img/tex-stone.webp')
  if os.path.exists(tex):
    t = Image.open(tex).convert('RGB'); tl = Image.new('RGB', (W, H))
    for x in range(0, W, t.width):
      for y in range(0, H, t.height): tl.paste(t, (x, y))
    im = Image.blend(im, tl, 0.35)
  d = ImageDraw.Draw(im); lw = int(min(W, H) * (0.62 if asp != 'land' else 0.48))
  lg = Image.open(logo_png(lw)).convert('RGBA'); y = int(H * (0.18 if asp != 'vert' else 0.28))
  im.paste(lg, ((W - lg.width) // 2, y), lg); y += lg.height + int(H * 0.05)
  ln = ep.get('end', {}).get('line', 'Coming soon™')
  outlined(d, (W / 2, y), ln, font(CINZEL, {'land': 54, 'vert': 64, 'square': 54}[asp]), GOLDT, anchor='mt')
  d.line([(W / 2 - 160, y - 22), (W / 2 + 160, y - 22)], fill=GOLD, width=2)
  sub = ep.get('end', {}).get('sub', '')   # optional second line under the release line, e.g. "Visit anniabreen.com"
  if sub: outlined(d, (W / 2, y + 90), sub, font(GARA, {'land': 44, 'vert': 52, 'square': 44}[asp]), PARCH, anchor='mt')
  if SITE: outlined(d, (W / 2, y + (165 if sub else 100)), SITE.replace('https://', ''), font(GARA, 40), PARCH, anchor='mt')
  im.save(path)

# ---------- timeline ----------
shots = ep['shots']; rec = json.load(open(os.path.join(WORK, 'shots.json')))
XF = ep.get('dissolve', 0.3)             # seconds of a dissolve where a shot asks for one ("dissolve": true); otherwise a straight cut
END = ep.get('end', {}).get('seconds', 3.0)
tl, t = [], 0.0
for i, s in enumerate(shots):
  dur = round(s.get('seconds', 5), 3); xf = XF if (i and s.get('dissolve')) else 0.0
  start = t - xf; tl.append({'s': s, 'start': start, 'dur': dur, 'xf': xf}); t = start + dur
endxf = 0.5; tl_end = t - endxf; TOTAL = round(tl_end + END, 3)
lines = json.load(open(os.path.join(WORK, 'voice', 'lines.json'))) if os.path.exists(os.path.join(WORK, 'voice', 'lines.json')) else []

def staged_spans():
  return [(x['start'] + x['xf'], x['start'] + x['dur']) for x in tl if x['s'].get('staged')]

# ---------- audio (shared by every aspect) ----------
def audio():
  wav = os.path.join(TMP, 'mix.wav')
  inputs, parts = [], []
  m = ep.get('music', {}); cue = os.path.join(ROOT, 'assets/music/v1.1.0/MP3', m.get('cue', 's2-town-day') + '.mp3')
  inputs += ['-ss', str(m.get('start', 0)), '-t', str(TOTAL), '-i', cue]
  parts.append(f"[0:a]aresample=48000,aformat=channel_layouts=stereo,volume={m.get('gain', 0.55)},afade=t=in:d=0.6,afade=t=out:st={TOTAL - 1.6}:d=1.6[mus]")
  vo = []
  for ln in lines:
    k = inputs.count('-i'); inputs += ['-i', ln['file']]
    ms = int(ln['at'] * 1000); parts.append(f"[{k}:a]aresample=48000,aformat=channel_layouts=stereo,volume=1.6,adelay={ms}|{ms}[v{k}]"); vo.append(f'[v{k}]')
  sfx = []
  for x in tl:
    lf = os.path.join(WORK, 'land', x['s']['id'] + '.audio.json')
    if not os.path.exists(lf) or ep.get('engineSound') is False: continue
    w = os.path.join(TMP, x['s']['id'] + '.sfx.wav')
    run(['python3', '-I', os.path.join(ROOT, 'tools/trailer/audio_render.py'), lf, w, '--seconds', str(x['dur'])])
    k = inputs.count('-i'); inputs += ['-i', w]; ms = int(max(0, x['start']) * 1000)
    parts.append(f"[{k}:a]volume={x['s'].get('sfx', ep.get('sfx', 0.45))},adelay={ms}|{ms}[e{k}]"); sfx.append(f'[e{k}]')
  if vo:
    parts.append(f"{''.join(vo)}amix=inputs={len(vo)}:normalize=0,apad=whole_dur={TOTAL}[vox]")
    parts.append("[vox]asplit=2[vox1][vox2]")
    parts.append("[mus][vox1]sidechaincompress=threshold=0.03:ratio=6:attack=40:release=500[duck]")
    bed = '[duck]'; mixin = [bed, '[vox2]'] + sfx
  else: mixin = ['[mus]'] + sfx
  parts.append(f"{''.join(mixin)}amix=inputs={len(mixin)}:normalize=0,atrim=0:{TOTAL},loudnorm=I=-14:TP=-1.5:LRA=11[out]")
  run(['ffmpeg', '-v', 'error', '-y'] + inputs + ['-filter_complex', ';'.join(parts), '-map', '[out]', '-ar', '48000', '-ac', '2', wav])
  return wav

# ---------- video per aspect ----------
def render(asp, wav):
  W, H = SIZE[asp]; src = SRC[asp]; pre = os.path.join(TMP, asp); os.makedirs(pre, exist_ok=True)
  crop = 'crop=1080:1080:420:0,' if asp == 'square' else ''
  inputs, parts, labels = [], [], []
  for i, x in enumerate(tl):
    d = os.path.join(WORK, src, x['s']['id'])
    inputs += ['-framerate', str(FPS), '-i', os.path.join(d, 'frame_%05d.jpg')]
    if asp == 'vert' and ep.get('safeZone', True):   # tall take sits inside the platform safe rectangle over a blurred copy of itself: nothing is cut at the frame edge or hidden under the buttons
      sx, sy, sw, sh = SAFE
      parts.append(f"[{i}:v]split[bg{i}][fg{i}];[bg{i}]scale={W}:{H}:force_original_aspect_ratio=increase:flags=bilinear,crop={W}:{H},gblur=sigma=28,eq=brightness=-0.28[b{i}];[fg{i}]scale={sw}:{sh}:force_original_aspect_ratio=decrease:flags=lanczos[f{i}];[b{i}][f{i}]overlay=x={sx}+({sw}-w)/2:y={sy}+({sh}-h)/2,setsar=1,fps={FPS},trim=duration={x['dur']},setpts=PTS-STARTPTS,format=yuv420p,settb=1/{FPS}[s{i}]")
    else:
      parts.append(f"[{i}:v]{crop}scale={W}:{H}:flags=lanczos,setsar=1,fps={FPS},trim=duration={x['dur']},setpts=PTS-STARTPTS,format=yuv420p,settb=1/{FPS}[s{i}]")
  ec = os.path.join(pre, 'end.png'); endcard_png(asp, ec); k = len(tl)
  inputs += ['-loop', '1', '-framerate', str(FPS), '-t', str(END + endxf), '-i', ec]
  parts.append(f"[{k}:v]scale={W}:{H},setsar=1,fps={FPS},format=yuv420p,settb=1/{FPS}[s{k}]")
  cur, acc = '[s0]', tl[0]['dur']
  for i in range(1, len(tl) + 1):
    xf = tl[i]['xf'] if i < len(tl) else endxf; nxt = f'[x{i}]'
    if xf > 0: parts.append(f"{cur}[s{i}]xfade=transition=fade:duration={xf}:offset={acc - xf:.3f}{nxt}")
    else: parts.append(f"{cur}[s{i}]concat=n=2:v=1:a=0,settb=1/{FPS}{nxt}")
    acc = acc - xf + (tl[i]['dur'] if i < len(tl) else END + endxf); cur = nxt
  ov = []   # (png, start, end)
  hk = os.path.join(pre, 'hook.png'); hook_png(asp, hk); ov.append((hk, 0, ep.get('hookSeconds', 2.6)))
  if staged_spans():
    sp = os.path.join(pre, 'staged.png'); staged_png(asp, sp)
    for s0, s1 in staged_spans(): ov.append((sp, s0, s1))
  if asp != 'land':
    mk = os.path.join(pre, 'mark.png'); mark_png(asp, mk); ov.append((mk, 0, tl_end))
  if asp != 'land' or ep.get('burn16x9', True):
    for ln in lines:
      p = os.path.join(pre, f"sub_{ln['i']:02d}.png"); subtitle_png(ln['text'], asp, p); ov.append((p, ln['at'], ln['at'] + ln['dur'] + 0.25))
  for png, s0, s1 in ov:
    inputs += ['-loop', '1', '-i', png]; idx = inputs.count('-i') - 1
    nxt = f'[o{idx}]'; parts.append(f"{cur}[{idx}:v]overlay=0:0:enable='between(t,{s0:.3f},{s1:.3f})':shortest=1{nxt}"); cur = nxt
  parts.append(f"{cur}trim=duration={TOTAL},setpts=PTS-STARTPTS[vout]")
  ai = inputs.count('-i'); inputs += ['-i', wav]
  name = {'land': '16x9', 'vert': '9x16', 'square': '1x1'}[asp]; out = os.path.join(OUT, f"{ep['slug']}_{name}.mp4")
  run(['ffmpeg', '-v', 'error', '-y'] + inputs + ['-filter_complex', ';'.join(parts), '-map', '[vout]', '-map', f'{ai}:a',
       '-c:v', 'libx264', '-preset', 'medium', '-crf', '18', '-pix_fmt', 'yuv420p', '-r', str(FPS), '-c:a', 'aac', '-b:a', '192k',
       '-movflags', '+faststart', '-map_metadata', '-1', '-t', str(TOTAL), out])
  return out

# ---------- subtitles, thumbnails, copy ----------
def srt():
  def ts(x): ms = int(round(x * 1000)); return f"{ms // 3600000:02d}:{ms // 60000 % 60:02d}:{ms // 1000 % 60:02d},{ms % 1000:03d}"
  p = os.path.join(OUT, ep['slug'] + '.srt')
  with open(p, 'w') as f:
    for n, ln in enumerate(lines, 1): f.write(f"{n}\n{ts(ln['at'])} --> {ts(ln['at'] + ln['dur'] + 0.25)}\n{ln['text']}\n\n")
  return p

def thumb(asp, outname, size):
  th = ep.get('thumb', {}); sid = th.get('shot', shots[0]['id']); src = SRC[asp]
  d = os.path.join(WORK, src, sid); frames = sorted(f for f in os.listdir(d) if f.endswith('.jpg'))
  fr = frames[min(len(frames) - 1, int(th.get('t', 1.0) * FPS))]; im = Image.open(os.path.join(d, fr)).convert('RGB')
  if asp == 'square': im = im.crop((420, 0, 1500, 1080))
  if asp == 'vert' and ep.get('safeZone', True):
    sx, sy, sw, sh = SAFE; bg = im.resize(size, Image.BILINEAR).filter(ImageFilter.GaussianBlur(28)); bg = ImageEnhance.Brightness(bg).enhance(0.72)
    k = min(sw / im.width, sh / im.height); fg = im.resize((int(im.width * k), int(im.height * k)), Image.LANCZOS)
    bg.paste(fg, (sx + (sw - fg.width) // 2, sy + (sh - fg.height) // 2)); im = bg
  im = im.resize(size, Image.LANCZOS); W, H = size; dr = ImageDraw.Draw(im, 'RGBA')
  for i in range(int(H * 0.42)): dr.line([(0, H - 1 - i), (W, H - 1 - i)], fill=(20, 16, 12, int(215 * (1 - i / (H * 0.42)))))
  txt = th.get('text', ep['hook']); fsz = int(W * (0.075 if W > H else 0.095)); f = font(CINZEL, fsz)
  tl2 = wrap(txt.upper(), f, W * 0.9 if asp != 'vert' else SAFE[2] - 20, dr)[:3]; y = (H - int(H * 0.06) if asp != 'vert' else SAFE[1] + SAFE[3] - 30) - len(tl2) * int(fsz * 1.12)
  for i, ln in enumerate(tl2): outlined(dr, (W / 2, y + i * int(fsz * 1.12)), ln, f, GOLDT, sw=max(3, fsz // 18), anchor='mt')
  m = Image.open(os.path.join(ROOT, 'site/src/img/logo-mark-180.png')).convert('RGBA'); s = int(min(W, H) * 0.13); m = m.resize((s, s), Image.LANCZOS)
  im.paste(m, (int(W * 0.03), int(H * 0.04)) if asp != 'vert' else (SAFE[0] + 12, SAFE[1] + 12), m)
  p = os.path.join(OUT, outname); im.save(p, quality=90); return p

def approval(files):
  c = ep.get('copy', {}); slug = ep['slug']; ser = SERIES.get(ep['series'], (ep['series'],))[0]
  base = SITE or '[website]'
  def utm(src, med='video'): return f"{base}/?utm_source={src}&utm_medium={med}&utm_campaign={ep.get('phase', 'b')}-{ep['series']}-{slug}"
  staged = [x['s'] for x in tl if x['s'].get('staged')]
  builds = sorted({(r['build'], r['commit']) for r in rec.values()})
  tags = ' '.join(c.get('hashtags', ['#AnniabreenOnline', '#MMORPG', '#sandbox']))
  desc = c.get('description', ep['hook'])
  stg = ('\n\nStaged in-game scenes: ' + '; '.join(f"{x['id']}: {x['staged']}" for x in staged) + '. Filmed from the real game; nothing is a recorded player encounter.') if staged else '\n\nFilmed from the real game.'
  L = [f"# {ep['title']} — approval sheet", '', f"Series: **{ser}** · pillar: {ep.get('pillar', '')} · status: **draft, waiting for the owner**", '',
       '## Files', ''] + [f"- `{os.path.basename(f)}`" for f in files] + ['',
       '## Copy per platform', '',
       f"**YouTube (16:9)** — title: {c.get('youtube_title', ep['title'])}", '', '```', desc + stg + f"\n\nWebsite: {utm('youtube')}\n\n{tags}", '```', '',
       f"**YouTube Shorts / TikTok / Instagram Reels (9:16)** — title: {c.get('short_title', ep['hook'])}", '', '```', c.get('caption', desc) + (' (Staged in-game scene.)' if staged else '') + f"\n{tags}", '```',
       f"Links: Shorts {utm('shorts')} · TikTok bio link {utm('tiktok', 'bio')} · Instagram bio link {utm('instagram', 'bio')}", '',
       f"**X / Facebook (1:1 or 16:9)**", '', '```', c.get('post', c.get('caption', desc)) + f"\n{utm('x', 'post')}\n{' '.join(c.get('hashtags', ['#AnniabreenOnline'])[:3])}", '```', '',
       '## Checks', '',
       f"- Build filmed: {', '.join(f'{b} ({h})' for b, h in builds)}",
       f"- Feature rows shown (marketing/FEATURE_TRUTH.md, docs/website/FEATURE_STATUS.md): {', '.join(ep.get('truth', []))}",
       f"- Staged shots: {', '.join(x['id'] + ' — ' + x['staged'] for x in staged) if staged else 'none'} (corner label shown: {'yes' if staged else 'n/a'})",
       '- Online footage: none (offline engine on a virtual clock)' if not ep.get('online') else '- Online footage: test server, our own accounts',
       f"- Music: `{ep.get('music', {}).get('cue', 's2-town-day')}` (our own game cue, assets/music/v1.1.0) · Voice: Kokoro am_michael (synthetic)",
       f"- Length {TOTAL:.1f} s · loudness normalised to about -14 LUFS",
       '- [ ] No banned names or words · [ ] no "play now", counts or dates · [ ] legal line if Ultima Online is named · [ ] looks right on a phone', '',
       '## Narration', ''] + [f"{ln['at']:.1f} s — {ln['text']}" for ln in lines] + ['',
       '## Owner decision', '', '- [ ] approved  - [ ] changes:  - [ ] rejected', '', 'Published: (platform, link, date)', '']
  p = os.path.join(OUT, 'APPROVAL.md'); open(p, 'w').write('\n'.join(L)); return p

if __name__ == '__main__':
  wav = audio(); files = []
  for asp in ASPECTS: files.append(render(asp, wav)); print('rendered', files[-1])
  if lines: files.append(srt())
  files.append(thumb('land', 'thumbnail_16x9.jpg', (1280, 720)))
  if 'vert' in ASPECTS: files.append(thumb('vert', 'thumbnail_9x16.jpg', (1080, 1920)))
  for asp in ASPECTS: shutil.copy(os.path.join(TMP, asp, 'end.png'), os.path.join(TMP, f'end_{asp}.png'))
  shutil.copy(os.path.join(WORK, 'shots.json'), os.path.join(OUT, 'manifest.json')); files.append(os.path.join(OUT, 'manifest.json'))
  print('wrote', approval(files))
