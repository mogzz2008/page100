"""Narration for the demo. Usage: python tts.py [--count N]  (N = total automated checks, spoken in s8)."""
import json, asyncio, subprocess, sys, os
import edge_tts

# v3: Andrew reads warmer and less clipped than the Guy voice used for the first cuts.
VOICE = 'en-US-AndrewNeural'
RATE = '+8%'
PITCH = '+0Hz'

count = sys.argv[sys.argv.index('--count') + 1] if '--count' in sys.argv else 'Over a hundred'
os.makedirs('out', exist_ok=True)
scenes = json.load(open('scenes.json'))

async def main():
    words = {}
    for s in scenes:
        text = s['text'].replace('COUNT', count)
        com = edge_tts.Communicate(text, VOICE, rate=RATE, pitch=PITCH, boundary='WordBoundary')
        w = []
        with open(f"out/{s['id']}.mp3", 'wb') as fh:
            async for ch in com.stream():
                if ch['type'] == 'audio':
                    fh.write(ch['data'])
                elif ch['type'] == 'WordBoundary':
                    w.append([ch['offset'] / 1e7, (ch['offset'] + ch['duration']) / 1e7, ch['text']])
        words[s['id']] = w
    json.dump(words, open('out/words.json', 'w'), indent=0)

asyncio.run(main())
d = {}
for s in scenes:
    out = subprocess.run(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', f"out/{s['id']}.mp3"],
                         capture_output=True, text=True).stdout.strip()
    d[s['id']] = float(out)
json.dump(d, open('out/durations.json', 'w'), indent=1)
print(d, round(sum(d.values()), 1))
