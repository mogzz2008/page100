#!/usr/bin/env python3
"""Build video/out/kiro-clip.mp4 (1920x1080@60) from real asciinema recordings of the phase-3 Kiro CLI
sessions (docs/kiro-sessions/phase3/*.cast), rendered with agg. Segments are cut and sped up, never edited."""
import subprocess
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
CASTS = ROOT / 'docs' / 'kiro-sessions' / 'phase3'
WORK = Path('/tmp/kclip'); WORK.mkdir(exist_ok=True)
FONT = ROOT / 'assets' / 'bedstead.otf'
SEGMENTS = [  # cast, start s, end s, speed, crop y, label
    ('p3-t1-5', 0.0, 15.0, 2.5, 0, 'TASKS 1-5 · THE FETCH MCP SERVER READS THE LIVE MTA FEED'),
    ('p3-t6-7-12', 375.5, 391.0, 1.0, 420, 'TASKS 6-12 · A SAVE FIRES THE TEST HOOK · 1 FAILING · FIXED · 76/76'),
]
SCALE_W, CROP_H = 1760, 854

def run(cmd):
    print('+', ' '.join(map(str, cmd))[:180], flush=True)
    subprocess.check_call(cmd, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)

parts = []
for i, (cast, a, b, speed, y, label) in enumerate(SEGMENTS):
    gif = WORK / f'{cast}.gif'
    if not gif.exists():
        run(['agg', '--font-size', '26', '--font-family', 'DejaVu Sans Mono', '--theme', 'monokai', '--idle-time-limit', '999',
             '--fps-cap', '30', str(CASTS / f'{cast}.cast'), str(gif)])
    out = WORK / f'seg{i}.mp4'
    vf = (f"fps=60,crop=1878:{CROP_H}:0:{y},scale={SCALE_W}:-2:flags=lanczos,setpts=(PTS-STARTPTS)/{speed},"
          f"pad=1920:1080:80:118:color=0x0a0714,"
          f"drawbox=x=74:y=112:w={SCALE_W + 12}:h=ih*0+{int(CROP_H * SCALE_W / 1878) + 12}:color=0x1fffff@0.35:t=3,"
          f"drawtext=fontfile={FONT}:text='REAL KIRO CLI SESSION':x=80:y=26:fontsize=32:fontcolor=0xff1fff,"
          f"drawtext=fontfile={FONT}:text='{label} · {("REAL TIME" if speed == 1 else f"{speed}x")}':x=80:y=72:fontsize=24:fontcolor=0x1fffff,"
          f"format=yuv420p")
    run(['ffmpeg', '-y', '-ss', f'{a}', '-t', f'{b - a}', '-i', str(gif), '-vf', vf, '-r', '60', '-c:v', 'libx264', '-preset', 'medium',
         '-crf', '16', '-an', str(out)])
    parts.append(out)
lst = WORK / 'list.txt'
lst.write_text(''.join(f"file '{p}'\n" for p in parts))
dest = ROOT / 'video' / 'out' / 'kiro-clip.mp4'
run(['ffmpeg', '-y', '-f', 'concat', '-safe', '0', '-i', str(lst), '-vf', 'tpad=stop_mode=clone:stop_duration=1.2', '-c:v', 'libx264',
     '-preset', 'medium', '-crf', '16', '-pix_fmt', 'yuv420p', str(dest)])
print('wrote', dest)
