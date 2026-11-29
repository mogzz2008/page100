"""Narration for the demo.
Usage: python tts.py [--count N] [--engine edge|clone]
  N = total automated checks, spoken in s8.
  --engine clone uses /workspace/voice-clone/say.py "text" out.wav (Mohammad's own cloned voice, with his consent);
  default is clone when that script exists, else edge (en-US-AndrewNeural).
Writes out/<id>.mp3, out/words.json (word timings for captions) and out/durations.json.
"""
import json, asyncio, subprocess, sys, os, re

SAY = '/workspace/voice-clone/say.py'

# v3: Andrew reads warmer and less clipped than the Guy voice used for the first cuts.
VOICE = 'en-US-AndrewNeural'
RATE = '+8%'
PITCH = '+0Hz'

engine = sys.argv[sys.argv.index('--engine') + 1] if '--engine' in sys.argv else ('clone' if os.path.exists(SAY) else 'edge')
count = sys.argv[sys.argv.index('--count') + 1] if '--count' in sys.argv else 'Over a hundred'
os.makedirs('out', exist_ok=True)
scenes = json.load(open('scenes.json'))

def align(w, text):
    """Put the script's own tokens (with punctuation) on the voice's word timings, for readable captions."""
    norm = lambda x: re.sub(r'[^0-9a-z]', '', x.lower())
    toks = text.split(); out = []; i = j = 0
    while i < len(w) and j < len(toks):
        a, b, word = w[i]; nw, nt = norm(word), norm(toks[j])
        if not nt: j += 1; continue
        if not nw: i += 1; continue
        if nw == nt:
            out.append([a, b, toks[j]]); i += 1; j += 1
        elif nt.startswith(nw):      # one token spoken as several words ("seven-bit")
            acc, k = nw, i + 1
            while k < len(w) and len(acc) < len(nt): acc += norm(w[k][2]); k += 1
            if acc != nt: return w
            out.append([a, w[k - 1][1], toks[j]]); i = k; j += 1
        elif nw.startswith(nt):      # several tokens spoken as one word
            acc, k = nt, j + 1
            while k < len(toks) and len(acc) < len(nw): acc += norm(toks[k]); k += 1
            if acc != nw: return w
            out.append([a, b, ' '.join(toks[j:k])]); i += 1; j = k
        else:
            return w
    return out if j >= len(toks) - 1 else w

async def main():
    import edge_tts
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
        words[s['id']] = align(w, text)
    json.dump(words, open('out/words.json', 'w'), indent=0)

def clone():
    """Synthesize each scene with the cloned voice, then time the script's words with faster-whisper."""
    from faster_whisper import WhisperModel
    model = WhisperModel('small.en', device='cpu', compute_type='int8')
    words = {}
    for s in scenes:
        text = s['text'].replace('COUNT', count)
        wav = f"out/{s['id']}.wav"
        subprocess.run([sys.executable if not os.path.exists('/workspace/voice-clone/venv-xtts/bin/python') else '/workspace/voice-clone/venv-xtts/bin/python', SAY, text, wav], check=True)
        subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', wav, '-af', 'silenceremove=start_periods=1:start_threshold=-45dB,areverse,silenceremove=start_periods=1:start_threshold=-45dB,areverse',
                        '-ar', '24000', '-ac', '1', '-b:a', '160k', f"out/{s['id']}.mp3"], check=True)
        segs, _ = model.transcribe(f"out/{s['id']}.mp3", word_timestamps=True, language='en')
        asr = [w for sg in segs for w in sg.words]
        script = text.split()
        if len(asr) == len(script):
            words[s['id']] = [[w.start, w.end, t] for w, t in zip(asr, script)]
        else:  # spread the script words over the spoken span, weighted by length
            a, b = (asr[0].start, asr[-1].end) if asr else (0.0, 1.0)
            tot = sum(len(t) + 1 for t in script); t0 = a; w = []
            for t in script:
                d = (b - a) * (len(t) + 1) / tot; w.append([t0, t0 + d, t]); t0 += d
            words[s['id']] = w
        print(s['id'], 'asr words', len(asr), 'script words', len(script))
    json.dump(words, open('out/words.json', 'w'), indent=0)

print('engine:', engine)
if engine == 'clone':
    clone()
else:
    asyncio.run(main())
d = {}
for s in scenes:
    out = subprocess.run(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', f"out/{s['id']}.mp3"],
                         capture_output=True, text=True).stdout.strip()
    d[s['id']] = float(out)
json.dump(d, open('out/durations.json', 'w'), indent=1)
print(d, round(sum(d.values()), 1))
