#!/usr/bin/env python3
"""Compose the 1080p60 Kiroween demo: zooms, burnt-in captions, ducked synth bed, -14 LUFS."""
from __future__ import annotations
import json, math, os, subprocess, textwrap, shutil
from pathlib import Path

ROOT = Path('/workspace/kiroween-page100')
RAW_DIR = Path('/tmp/kiroween-demo')
OUT_DIR = ROOT / 'video' / 'out'
SCENES = json.loads((ROOT / 'video' / 'scenes.json').read_text())
META = json.loads((RAW_DIR / 'meta.json').read_text())
STARTS_JS = META['starts']
# ffmpeg x11grab was started ~800ms before the JS clock. Cut the raw file
# with this preroll so composed t=0 is the JS t=0 (and 801 is on screen
# when the s7c line starts). Voice and captions use the JS times.
PREROLL = 0.80
RAW_AT = {k: v + PREROLL for k, v in STARTS_JS.items()}
STARTS = STARTS_JS  # composed timeline
BOXES = META.get('boxes', {})
DUR = META['dur']
FONT_DIR = str(ROOT / 'assets')
FONT_FILE = '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf'
BEDSTEAD = ROOT / 'assets' / 'bedstead.otf'
if BEDSTEAD.exists():
    FONT_FILE = str(BEDSTEAD)

W, H, FPS = 1920, 1080, 60
RAW = RAW_DIR / 'screen.mp4'
raw_dur = float(subprocess.check_output([
    'ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', str(RAW)
]).decode().strip())

# Scene end = start of next scene, last scene runs to raw end.
ids = [s['id'] for s in SCENES]
ends = {ids[i]: STARTS[ids[i + 1]] if i + 1 < len(ids) else raw_dur - PREROLL - 0.05 for i in range(len(ids))}
raw_ends = {ids[i]: RAW_AT[ids[i + 1]] if i + 1 < len(ids) else raw_dur - 0.05 for i in range(len(ids))}


def even(n):
    n = int(round(n))
    return n if n % 2 == 0 else n - 1


def zoom_expr(scene_id, t0, t1, box=None, z0=1.0, z1=1.28, hold=True):
    """Ken Burns zoom via zoompan. No commas in expressions (they split -vf)."""
    length = max(0.2, t1 - t0)
    if box:
        cx, cy = box['x'] + box['w'] / 2, box['y'] + box['h'] / 2
    else:
        cx, cy = W / 2, H / 2 - 20
    rise_frames = max(1, int(min(1.25, length * 0.35) * FPS))
    # Input is 1920x1080; scale 2x so zoompan can crop a 1920x1080 window.
    # z = z0 + (z1-z0) * on/(on+rise)
    z = f"{z0}+({z1}-{z0})*(on/(on+{rise_frames}))"
    # Center on (cx,cy) in the 2x image.
    x = f"max(0\,{cx*2}-(iw/zoom)/2)"
    y = f"max(0\,{cy*2}-(ih/zoom)/2)"
    return (
        f"scale=3840:2160,zoompan=z='{z}':x='{x}':y='{y}':d=1:s={W}x{H}:fps={FPS},"
        f"setsar=1,fps={FPS}"
    )


def wrap_caption(text, width=56):
    return textwrap.fill(text, width=width)


def write_ass(path: Path):
    # Dialogue times from STARTS, end at ends, style: teletext-ish cyan bar at bottom.
    header = f"""[Script Info]
ScriptType: v4.00+
PlayResX: {W}
PlayResY: {H}
WrapStyle: 0
ScaledBorderAndShadow: yes

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: Cap,DejaVu Sans,46,&H0014FFFF,&H000000FF,&H80000000,&H90000000,-1,0,0,0,100,100,0.4,0,1,3,0,2,120,120,70,1
Style: Soft,DejaVu Sans,36,&H00E8E0FF,&H000000FF,&H80000000,&H80000000,0,0,0,0,100,100,0.3,0,1,2,0,2,140,140,70,1

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
"""
    def ts(sec):
        if sec < 0: sec = 0
        h = int(sec // 3600)
        m = int((sec % 3600) // 60)
        s = sec % 60
        return f"{h:d}:{m:02d}:{s:05.2f}"

    ev = []
    for s in SCENES:
        a, b = STARTS[s['id']], ends[s['id']]
        body = wrap_caption(s['text']).replace('\n', '\\N')
        ev.append(f"Dialogue: 0,{ts(a)},{ts(b)},Cap,,0,0,0,,{body}")
    path.write_text(header + '\n'.join(ev) + '\n')


def run(cmd, **kw):
    print('+', ' '.join(str(c) if len(str(c)) < 160 else str(c)[:140] + '…' for c in cmd))
    subprocess.check_call(cmd, **kw)


# --- 1. Per-scene zoomed clips ---
tmpdir = RAW_DIR / 'clips'
if tmpdir.exists():
    shutil.rmtree(tmpdir)
tmpdir.mkdir()

# Hero zooms target the teletext screen.
screen_box = (BOXES.get('p666') or BOXES.get('index') or {}).get('screen')
screen_801 = (BOXES.get('p801') or BOXES.get('p666') or {}).get('screen')
# For s9 the .kiro card is already a full-frame overlay; slight zoom toward center.

plans = {
    's1':  dict(z0=1.0, z1=1.04, box=None),
    's2':  dict(z0=1.02, z1=1.08, box=screen_box),
    's3':  dict(z0=1.05, z1=1.14, box=screen_box),
    's4':  dict(z0=1.06, z1=1.16, box=screen_box),
    's5':  dict(z0=1.08, z1=1.16, box=screen_box),
    's6':  dict(z0=1.08, z1=1.16, box=screen_box),
    's7':  dict(z0=1.08, z1=1.18, box=screen_box),
    's7b': dict(z0=1.12, z1=1.42, box=screen_box),   # punch in on 666
    's7c': dict(z0=1.18, z1=1.48, box=screen_801),   # punch in on 801 ticker
    's8':  dict(z0=1.06, z1=1.16, box=screen_box),
    's9':  dict(z0=1.0, z1=1.22, box={'x': W*0.5-400, 'y': H*0.5-260, 'w': 800, 'h': 520}),
    's10': dict(z0=1.04, z1=1.0, box=None),
}

clip_paths = []
for i, s in enumerate(SCENES):
    sid = s['id']
    t0, t1 = RAW_AT[sid], raw_ends[sid]
    length = t1 - t0
    plan = plans[sid]
    filt = zoom_expr(sid, t0, t1, plan['box'], plan['z0'], plan['z1'])
    dest = tmpdir / f'{i:02d}_{sid}.mp4'
    # The editor paint pass can outlast its VO; speed the extra so the cut stays tight.
    if sid == 's8' and length > DUR[sid] + 2.2:
        speed = length / (DUR[sid] + 2.2)
        filt = filt + f',setpts=PTS/{speed:.4f}'
    run([
        'ffmpeg', '-y', '-ss', f'{t0:.3f}', '-i', str(RAW), '-t', f'{length:.3f}',
        '-vf', filt, '-an',
        '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '16', '-pix_fmt', 'yuv420p',
        str(dest),
    ], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    clip_paths.append(dest)

# Concat
lst = tmpdir / 'list.txt'
lst.write_text(''.join(f"file '{p}'\n" for p in clip_paths))
concat = tmpdir / 'video.mp4'
run([
    'ffmpeg', '-y', '-f', 'concat', '-safe', '0', '-i', str(lst),
    '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '16', '-pix_fmt', 'yuv420p',
    str(concat),
], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
vlen = float(subprocess.check_output([
    'ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', str(concat)
]).decode().strip())
print('concat', vlen)

# --- 2. Captions ---
ass = RAW_DIR / 'captions.ass'
write_ass(ass)
captioned = tmpdir / 'captioned.mp4'
# fontsdir: DejaVu is system; also pass bedstead just in case
run([
    'ffmpeg', '-y', '-i', str(concat),
    '-vf', f"ass={ass}:fontsdir=/usr/share/fonts/truetype/dejavu",
    '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '16', '-pix_fmt', 'yuv420p', '-an',
    str(captioned),
], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)

# --- 3. Voice mix (layout matching recorded starts) ---
voice = RAW_DIR / 'voice.wav'
# Build adelay filter from mp3s
inputs = ['-i', str(captioned)]
# voice tracks start at index 1
for s in SCENES:
    inputs += ['-i', str(OUT_DIR / f"{s['id']}.mp3")]
# music last
inputs += ['-i', str(OUT_DIR / 'synthbed.wav')]
n_voice = len(SCENES)
# adelay in ms, stereo
parts = []
mix_labs = []
for i, s in enumerate(SCENES):
    delay = max(0, int(round(STARTS[s['id']] * 1000)))
    parts.append(f'[{i+1}:a]aformat=sample_rates=44100:channel_layouts=stereo,adelay={delay}|{delay},apad=whole_dur={vlen:.3f}[v{i}]')
    mix_labs.append(f'[v{i}]')
parts.append(
    ''.join(mix_labs) + f'amix=inputs={n_voice}:duration=longest:dropout_transition=0:normalize=0,alimiter=limit=0.95[voiceall];[voiceall]asplit=2[voice][voice2]'
)
# Loop synth, fade, then sidechain duck under voice, then amix, then we'll loudnorm in pass 2
music_idx = n_voice + 1
parts.append(
    f'[{music_idx}:a]aformat=sample_rates=44100:channel_layouts=stereo,'
    f'aloop=loop=-1:size=44100*8,atrim=0:{vlen:.3f},asetpts=PTS-STARTPTS,'
    f'afade=t=in:st=0:d=1.6,afade=t=out:st={max(0, vlen-2.4):.3f}:d=2.2,'
    f'volume=0.22[bgraw]'
)
# sidechain: compress bg when voice is present
parts.append('[bgraw][voice2]sidechaincompress=threshold=0.032:ratio=7:attack=15:release=280:makeup=1.1[bg]')
parts.append('[voice][bg]amix=inputs=2:duration=first:dropout_transition=0:normalize=0[mix]')

filter_complex = ';'.join(parts)
premix = RAW_DIR / 'premix.wav'
run([
    'ffmpeg', '-y', *inputs, '-filter_complex', filter_complex,
    '-map', '[mix]', '-c:a', 'pcm_s16le', str(premix),
], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)

# Two-pass loudnorm to -14 LUFS
probe = subprocess.check_output([
    'ffmpeg', '-i', str(premix), '-af', 'loudnorm=I=-14:LRA=11:TP=-1.5:print_format=json',
    '-f', 'null', '-',
], stderr=subprocess.STDOUT).decode()
# The json is at the end of stderr
start = probe.rfind('{')
meas = json.loads(probe[start:])
print('loudnorm measured', {k: meas.get(k) for k in ('input_i', 'input_tp', 'input_lra', 'input_thresh')})
norm = RAW_DIR / 'mix.wav'
ln = (
    f"loudnorm=I=-14:LRA=11:TP=-1.5:"
    f"measured_I={meas['input_i']}:measured_LRA={meas['input_lra']}:"
    f"measured_TP={meas['input_tp']}:measured_thresh={meas['input_thresh']}:"
    f"offset={meas['target_offset']}:linear=true"
)
run([
    'ffmpeg', '-y', '-i', str(premix), '-af', ln, '-c:a', 'pcm_s16le', str(norm),
], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)

final = ROOT / 'demo.mp4'
run([
    'ffmpeg', '-y', '-i', str(captioned), '-i', str(norm),
    '-map', '0:v', '-map', '1:a',
    '-c:v', 'libx264', '-preset', 'medium', '-crf', '16', '-pix_fmt', 'yuv420p',
    '-c:a', 'aac', '-b:a', '192k',
    '-movflags', '+faststart', '-shortest',
    str(final),
], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)

# Report
info = subprocess.check_output([
    'ffprobe', '-v', 'error', '-select_streams', 'v:0',
    '-show_entries', 'stream=width,height,r_frame_rate,duration', '-show_entries', 'format=duration,size',
    '-of', 'json', str(final),
]).decode()
print('final', info)
# ebur128
ebu = subprocess.check_output([
    'ffmpeg', '-i', str(final), '-af', 'ebur128=framelog=verbose', '-f', 'null', '-',
], stderr=subprocess.STDOUT).decode()
for line in ebu.splitlines():
    if any(k in line for k in ('I:', 'True peak', 'LRA:', 'Threshold')) and 'Summary' not in line:
        if 'I:' in line or 'LRA:' in line or 'True peak' in line or 'TP:' in line:
            print(line.strip())
# print last 20 lines of ebu
print('--- ebu tail ---')
print('\n'.join(ebu.splitlines()[-25:]))
print('wrote', final)
