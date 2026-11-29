#!/usr/bin/env python3
"""Compose the v3 1080p60 demo from /tmp/kiroween-v3/screen.mp4 (tools/record-v3.mjs) and the Kiro
terminal clip (video/out/kiro-clip.mp4, tools/kiro-clip.py). Sync is by construction: every scene is cut
to its recorded length, and its voice and captions are placed at that clip's start in the output."""
from __future__ import annotations
import json, subprocess, shutil
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
RAW_DIR = Path('/tmp/kiroween-v3')
OUT = ROOT / 'video' / 'out'
SCENES = json.loads((ROOT / 'video' / 'scenes.json').read_text())
WORDS = json.loads((OUT / 'words.json').read_text())
META = json.loads((RAW_DIR / 'meta.json').read_text())
DUR = META['dur']
FPS, W, H = 60, 1920, 1080
LEAD = 0.25  # voice starts this long after its picture
KIRO_LEN = 18.0

def run(cmd):
    print('+', ' '.join(str(c) for c in cmd)[:200], flush=True)
    subprocess.check_call(cmd, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)

def probe_dur(p):
    return float(subprocess.check_output(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', str(p)]).decode())

# 1. Sync: first raw frame where the 48px red marker is visible at the top-left.
raw = RAW_DIR / 'screen.mp4'
buf = subprocess.check_output(['ffmpeg', '-v', 'error', '-t', '6', '-i', str(raw), '-vf', 'crop=8:8:16:16,scale=1:1', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'])
sync = None
for i in range(len(buf) // 3):
    r, g, b = buf[3 * i:3 * i + 3]
    if r > 200 and g < 60 and b < 60:
        sync = i / FPS
        break
assert sync is not None, 'sync marker not found'
print('sync at', sync)

# 2. Clips
clips = RAW_DIR / 'clips'
shutil.rmtree(clips, ignore_errors=True); clips.mkdir()
enc = ['-c:v', 'libx264', '-preset', 'medium', '-crf', '17', '-pix_fmt', 'yuv420p', '-r', str(FPS), '-an']
timeline, paths, t = {}, [], 0.0
for i, s in enumerate(SCENES):
    sid = s['id']
    dest = clips / f'{i:02d}_{sid}.mp4'
    if sid == 's7':
        length = max(KIRO_LEN, DUR[sid] + 0.8)
        run(['ffmpeg', '-y', '-i', str(OUT / 'kiro-clip.mp4'), '-t', f'{length:.3f}', '-vf', f'fps={FPS},format=yuv420p', *enc, str(dest)])
    else:
        a, b = META['starts'][sid], META['ends'][sid]
        length = b - a
        run(['ffmpeg', '-y', '-ss', f'{sync + a:.3f}', '-i', str(raw), '-t', f'{length:.3f}', *enc, str(dest)])
    real = probe_dur(dest)
    timeline[sid] = (t, real)
    paths.append(dest)
    t += real
total = t
(clips / 'list.txt').write_text(''.join(f"file '{p}'\n" for p in paths))
video = clips / 'video.mp4'
run(['ffmpeg', '-y', '-f', 'concat', '-safe', '0', '-i', str(clips / 'list.txt'), '-c', 'copy', str(video)])
print('timeline', {k: (round(a, 2), round(b, 2)) for k, (a, b) in timeline.items()}, 'total', round(total, 2))

# 3. Captions from the voice's own word timings, chunked to <= 64 characters at natural breaks.
def ts(x):
    x = max(0, x); h = int(x // 3600); m = int(x % 3600 // 60); return f'{h}:{m:02d}:{x % 60:05.2f}'
# Page numbers are spelled out for the voice; captions show them as on screen.
SPOKEN = [('twenty-five rows of forty', '25 rows of 40'), ('forty by twenty-five', '40x25'), ('three twenty-one', '321'),
          ('three twenty', '320'), ('three ten', '310'), ('three hundred', '300'), ('one oh one', '101'), ('four hundred', '400'),
          ('six six six', '666'), ('eight oh one', '801'), ('seven hundred', '700')]
def digits(words):
    import re
    out, i = [], 0
    norm = lambda x: re.sub(r'[^0-9a-z-]', '', x.lower())
    while i < len(words):
        for phrase, rep in SPOKEN:
            n = len(phrase.split())
            seg = words[i:i + n]
            if len(seg) == n and ' '.join(norm(w[2]) for w in seg) == phrase:
                tail = re.sub(r'^.*?([^0-9A-Za-z-]*)$', r'\1', seg[-1][2])   # keep trailing punctuation
                out.append([seg[0][0], seg[-1][1], rep + tail]); i += n
                break
        else:
            out.append(words[i]); i += 1
    return out

events = []
for s in SCENES:
    base = timeline[s['id']][0] + LEAD
    chunk, start = [], None
    words = digits(WORDS[s['id']])
    for j, (a, b, w) in enumerate(words):
        if start is None: start = a
        chunk.append(w)
        text = ' '.join(chunk)
        nxt = words[j + 1][2] if j + 1 < len(words) else None
        brk = nxt is None or len(text) + 1 + len(nxt) > 64 or (len(text) > 34 and (w.endswith((',', '.', ':', '?')) or nxt in ('and', 'with', 'the')))
        if brk:
            end = words[j + 1][0] if nxt else b + 0.5
            events.append((base + start, base + min(end, b + 0.9), text))
            chunk, start = [], None
ass = RAW_DIR / 'captions.ass'
ass.write_text(f"""[Script Info]
ScriptType: v4.00+
PlayResX: {W}
PlayResY: {H}
WrapStyle: 2
ScaledBorderAndShadow: yes

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: Cap,DejaVu Sans,44,&H00FFFFFF,&H000000FF,&H00000000,&H00000000,-1,0,0,0,100,100,0.5,0,1,3,1,2,80,80,58,1

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
""" + ''.join(f"Dialogue: 0,{ts(a)},{ts(b)},Cap,,0,0,0,,{x}\n" for a, b, x in events))
capt = clips / 'captioned.mp4'
run(['ffmpeg', '-y', '-i', str(video), '-vf', f'ass={ass}:fontsdir=/usr/share/fonts/truetype/dejavu', '-c:v', 'libx264', '-preset', 'medium',
     '-crf', '17', '-pix_fmt', 'yuv420p', '-an', str(capt)])

# 4. Audio: voices at their clip starts, synth bed ducked under them, two-pass loudnorm to -14 LUFS.
inputs, parts, labs = [], [], []
for i, s in enumerate(SCENES):
    inputs += ['-i', str(OUT / f"{s['id']}.mp3")]
    d = int(round((timeline[s['id']][0] + LEAD) * 1000))
    parts.append(f'[{i}:a]aformat=sample_rates=48000:channel_layouts=stereo,adelay={d}|{d},apad=whole_dur={total:.3f}[v{i}]')
    labs.append(f'[v{i}]')
n = len(SCENES)
inputs += ['-i', str(OUT / 'synthbed.wav')]
parts.append(''.join(labs) + f'amix=inputs={n}:duration=longest:normalize=0,atrim=0:{total:.3f},asplit=2[voice][key]')
parts.append(f'[{n}:a]aformat=sample_rates=48000:channel_layouts=stereo,aloop=loop=-1:size=48000*9,atrim=0:{total:.3f},asetpts=PTS-STARTPTS,'
             f'afade=t=in:st=0:d=1.2,afade=t=out:st={total - 2.5:.3f}:d=2.4,volume=0.30[bed]')
parts.append('[bed][key]sidechaincompress=threshold=0.03:ratio=6:attack=12:release=300[duck]')
parts.append('[voice][duck]amix=inputs=2:duration=first:normalize=0[mix]')
premix = RAW_DIR / 'premix.wav'
run(['ffmpeg', '-y', *inputs, '-filter_complex', ';'.join(parts), '-map', '[mix]', '-c:a', 'pcm_s16le', str(premix)])
probe = subprocess.run(['ffmpeg', '-i', str(premix), '-af', 'loudnorm=I=-14:LRA=11:TP=-1.5:print_format=json', '-f', 'null', '-'],
                       capture_output=True, text=True).stderr
m = json.loads(probe[probe.rfind('{'):probe.rfind('}') + 1])
mix = RAW_DIR / 'mix.wav'
run(['ffmpeg', '-y', '-i', str(premix), '-af',
     f"loudnorm=I=-14:LRA=11:TP=-1.5:measured_I={m['input_i']}:measured_LRA={m['input_lra']}:measured_TP={m['input_tp']}:"
     f"measured_thresh={m['input_thresh']}:offset={m['target_offset']}:linear=true,aresample=48000", '-c:a', 'pcm_s16le', str(mix)])
final = ROOT / 'demo.mp4'
run(['ffmpeg', '-y', '-i', str(capt), '-i', str(mix), '-map', '0:v', '-map', '1:a', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '192k',
     '-movflags', '+faststart', '-shortest', str(final)])
json.dump({'timeline': timeline, 'total': total, 'sync': sync, 'captions': events}, open(OUT / 'compose-v3.json', 'w'), indent=1)
print('wrote', final, round(probe_dur(final), 2), 's')
