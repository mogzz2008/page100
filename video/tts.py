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

def anchor_times(asr, script):
    """Time every script token: tokens that match a heard word (in order) are anchors; the rest are spread
    between neighbouring anchors by length. Robust to numbers heard as digits ("six six six" -> "666")."""
    norm = lambda x: re.sub(r'[^0-9a-z]', '', x.lower())
    if not asr:
        return [[i * 0.4, i * 0.4 + 0.4, t] for i, t in enumerate(script)]
    times = [None] * len(script); k = 0
    for i, t in enumerate(script):
        for j in range(k, min(k + 4, len(asr))):        # look a few heard words ahead
            if norm(asr[j][2]) == norm(t) and norm(t):
                times[i] = (asr[j][0], asr[j][1]); k = j + 1; break
    start, end = asr[0][0], asr[-1][1]
    if times[0] is None: times[0] = (start, None)
    if times[-1] is None: times[-1] = (None, end)
    i = 0
    while i < len(script):
        if times[i] is not None and times[i][0] is not None and times[i][1] is not None:
            i += 1; continue
        a = i - 1 if i > 0 else None
        b = i
        while b < len(script) and (times[b] is None or times[b][0] is None or times[b][1] is None) and not (b > i and times[b] and times[b][1] is None and times[b][0] is None):
            b += 1
            if b < len(script) and times[b] is not None and times[b][0] is not None and times[b][1] is not None: break
        t0 = times[a][1] if a is not None else start
        t1 = times[b][0] if b < len(script) and times[b] and times[b][0] is not None else end
        seg = list(range(i, min(b, len(script))))
        tot = sum(len(script[x]) + 1 for x in seg) or 1; c = t0
        for x in seg:
            d = (t1 - t0) * (len(script[x]) + 1) / tot; times[x] = (c, c + d); c += d
        i = b
    return [[a, b, t] for (a, b), t in zip(times, script)]

def clone():
    """Synthesize each scene with the cloned voice, then time the script's words with faster-whisper."""
    from faster_whisper import WhisperModel
    model = WhisperModel('small.en', device='cpu', compute_type='int8')
    words = {}
    for s in scenes:
        text = s['text'].replace('COUNT', count)
        say = s.get('say', s['text']).replace('COUNT', count)   # what the voice reads (same words, phonetic spellings)
        wav = f"out/{s['id']}.wav"
        pre = f"/workspace/voice-clone/kiroween/{s['id']}.wav"   # already rendered by the voice-clone job for this exact text?
        tsv = dict(l.rstrip('\n').split('\t', 1) for l in open('/workspace/voice-clone/kiroween/scenes.tsv') if '\t' in l) if os.path.exists('/workspace/voice-clone/kiroween/scenes.tsv') else {}
        if os.path.getsize(pre) if os.path.exists(pre) else 0:
            if tsv.get(s['id'], '').strip() == say.strip():
                subprocess.run(['cp', pre, wav], check=True)
            else:
                subprocess.run([SAY, say, wav, '--nfe', '16'], check=True)
        else:
            subprocess.run([SAY, say, wav, '--nfe', '16'], check=True)
        subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', wav, '-af', 'silenceremove=start_periods=1:start_threshold=-45dB,areverse,silenceremove=start_periods=1:start_threshold=-45dB,areverse',
                        '-ar', '24000', '-ac', '1', '-b:a', '160k', f"out/{s['id']}.mp3"], check=True)
        import numpy as np   # pass PCM: faster-whisper's own decoder trips over this PyAV version
        pcm = subprocess.run(['ffmpeg', '-v', 'error', '-i', f"out/{s['id']}.mp3", '-ac', '1', '-ar', '16000', '-f', 's16le', '-'], capture_output=True).stdout
        segs, _ = model.transcribe(np.frombuffer(pcm, np.int16).astype(np.float32) / 32768, word_timestamps=True, language='en', vad_filter=False, condition_on_previous_text=False)
        asr = [w for sg in segs for w in sg.words]
        script = text.split()
        words[s['id']] = anchor_times([(w.start, w.end, w.word) for w in asr], script)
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
