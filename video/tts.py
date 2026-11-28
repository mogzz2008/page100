import json, asyncio, edge_tts, subprocess

# Previous take used en-GB-RyanNeural at +6%, which reviewed as monotone.
# GuyNeural is tagged "Passion". Faster rate and a slightly higher pitch
# lift the delivery. SSML styles bloated clips to 50s in testing, so unused.
VOICE = 'en-US-GuyNeural'
RATE = '+14%'
PITCH = '+8Hz'

scenes = json.load(open('scenes.json'))

async def main():
    for s in scenes:
        path = f"out/{s['id']}.mp3"
        await edge_tts.Communicate(s['text'], VOICE, rate=RATE, pitch=PITCH).save(path)

asyncio.run(main())
d = {}
for s in scenes:
    out = subprocess.run(
        ['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', f"out/{s['id']}.mp3"],
        capture_output=True, text=True,
    ).stdout.strip()
    d[s['id']] = float(out)
json.dump(d, open('out/durations.json', 'w'), indent=1)
print(d, round(sum(d.values()), 1))
