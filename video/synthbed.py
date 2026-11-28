"""Original retro synth bed for the demo. No third-party samples or copyrighted music."""
import math, wave, struct, os
import numpy as np

SR = 44100
BPM = 108
BARS = 4
BEATS_PER_BAR = 4
SECONDS = BARS * BEATS_PER_BAR * 60 / BPM  # 8.888... so 16 beats

def midi(n):
    return 440.0 * 2 ** ((n - 69) / 12)

def sq(freq, t, duty=0.5):
    return np.where((t * freq) % 1 < duty, 1.0, -1.0)

def tri(freq, t):
    return 2 * np.abs(2 * ((t * freq) % 1) - 1) - 1

def noise(n):
    return np.random.default_rng(7).uniform(-1, 1, n)

def lowpass(x, alpha=0.12):
    y = np.zeros_like(x)
    acc = 0.0
    for i, v in enumerate(x):
        acc += alpha * (v - acc)
        y[i] = acc
    return y

n = int(SR * SECONDS)
t = np.arange(n) / SR
beat = 60 / BPM

# i–VI–III–VII in A minor: Am, F, C, G — classic 80s loop
chords = [
    [57, 60, 64],  # A3 C4 E4
    [53, 57, 60],  # F3 A3 C4
    [48, 52, 55],  # C3 E3 G3
    [55, 59, 62],  # G3 B3 D4
]
bass_roots = [45, 41, 36, 43]  # A2 F2 C2 G2

bass = np.zeros(n)
arp = np.zeros(n)
pad = np.zeros(n)
hats = np.zeros(n)

for bar, (chord, root) in enumerate(zip(chords, bass_roots)):
    t0 = bar * 4 * beat
    i0 = int(t0 * SR)
    i1 = int((t0 + 4 * beat) * SR)
    sl = slice(i0, i1)
    tt = t[sl] - t0
    # two bass notes per bar (root, then fifth-ish)
    half = int(2 * beat * SR)
    def pluck(length, decay=2.2):
        e = np.exp(-np.linspace(0, decay, length))
        a = min(int(0.02 * SR), length)
        e[:a] *= np.linspace(0, 1, a)
        return e
    env_b = np.concatenate([pluck(half), pluck((i1 - i0) - half)])[: i1 - i0]
    fifth = root + 7
    freq_b = np.where(tt < 2 * beat, midi(root), midi(fifth))
    bass[sl] += sq(freq_b, tt, 0.48) * env_b * 0.55
    # 16th-note arpeggio
    step = beat / 4
    pattern = [chord[0], chord[1], chord[2], chord[1] + 12, chord[2], chord[1], chord[0] + 12, chord[2]]
    for k, note in enumerate(pattern * 2):
        s = int(k * step * SR)
        e = min(s + int(0.14 * SR), i1 - i0)
        if e <= s:
            continue
        te = np.arange(e - s) / SR
        env = np.exp(-te * 9) * np.minimum(te / 0.008, 1)
        arp[i0 + s : i0 + e] += tri(midi(note + 12), te) * env * 0.28
    # soft pad
    pad_env = np.sin(np.pi * np.clip(tt / (4 * beat), 0, 1)) ** 1.2
    for note in chord:
        pad[sl] += tri(midi(note), tt) * pad_env * 0.09
        pad[sl] += sq(midi(note) * 0.5, tt, 0.5) * pad_env * 0.04
    # closed hats on 8ths
    for k in range(8):
        s = int(k * (beat / 2) * SR)
        e = min(s + int(0.04 * SR), i1 - i0)
        te = np.arange(e - s) / SR
        hats[i0 + s : i0 + e] += noise(e - s) * np.exp(-te * 70) * (0.10 if k % 2 == 0 else 0.06)

mix = lowpass(bass, 0.22) + lowpass(arp, 0.35) + lowpass(pad, 0.08) + lowpass(hats, 0.6)
# Seamless loop: fade the last 20 ms into the first
fade = int(0.02 * SR)
ramp = np.linspace(1, 0, fade)
mix[-fade:] *= ramp
mix[-fade:] += mix[:fade] * (1 - ramp)
mix[:fade] = mix[-fade:]
# Normalize to -18 dBFS peak so it sits under speech after mix
peak = np.max(np.abs(mix)) or 1
mix = mix / peak * 10 ** (-18 / 20)
# Stereo slight width
left = mix
right = np.roll(mix, int(0.012 * SR)) * 0.92 + mix * 0.08
stereo = np.stack([left, right], axis=1)
pcm = np.clip(stereo, -1, 1)
os.makedirs('out', exist_ok=True)
path = 'out/synthbed.wav'
with wave.open(path, 'w') as w:
    w.setnchannels(2)
    w.setsampwidth(2)
    w.setframerate(SR)
    w.writeframes((pcm * 32767).astype(np.int16).tobytes())
print(f'wrote {path} {SECONDS:.3f}s peak=-18 dBFS')
