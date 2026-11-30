"""合成一段安静的氛围垫底音乐（原创，无版权问题）。usage: python bgm.py seconds out.wav"""
import sys, wave, numpy as np
SR = 48000; dur = float(sys.argv[1]); out = sys.argv[2]
N = int(dur * SR); t = np.arange(N) / SR
def hz(m): return 440 * 2 ** ((m - 69) / 12)
# slow progression, each chord 9.6 s with long crossfades (Cmaj9 – Am9 – Fmaj9 – G6/9)
chords = [[48, 55, 64, 71, 74], [45, 52, 60, 67, 71], [41, 53, 57, 64, 67], [43, 50, 59, 64, 69]]
L = 9.6; mix = np.zeros(N, np.float32)
rng = np.random.default_rng(7)
k = 0
while k * L < dur + L:
    notes = chords[k % 4]; s0 = k * L - 3.0; s1 = s0 + L + 6.0
    i0, i1 = max(0, int(s0 * SR)), min(N, int(s1 * SR))
    if i1 > i0:
        tt = t[i0:i1] - s0; env = np.sin(np.pi * np.clip(tt / (L + 6.0), 0, 1)) ** 2
        seg = np.zeros(i1 - i0, np.float32)
        for j, m in enumerate(notes):
            f = hz(m); ph = rng.uniform(0, 6.28)
            for det in (-0.0018, 0.0018):
                vib = 1 + 0.0012 * np.sin(2 * np.pi * 0.18 * tt + j)
                seg += (np.sin(2 * np.pi * f * (1 + det) * vib * tt + ph) + 0.22 * np.sin(4 * np.pi * f * (1 + det) * tt + ph)) * (0.5 if j == 0 else 0.32)
        mix[i0:i1] += seg * env
    k += 1
# gentle shimmer an octave up on random chord tones
for k in range(int(dur / 4.8)):
    m = chords[(k // 2) % 4][rng.integers(2, 5)] + 12; st = k * 4.8 + rng.uniform(0, 2)
    i0 = int(st * SR); i1 = min(N, i0 + int(5 * SR))
    if i0 >= N: break
    tt = t[i0:i1] - st; mix[i0:i1] += 0.07 * np.sin(2 * np.pi * hz(m) * tt) * np.exp(-tt / 1.6) * (1 - np.exp(-tt * 20))
# simple feedback-delay "reverb" + fade in/out
out_ = mix.copy()
for d, g in ((0.113, .35), (0.171, .3), (0.257, .25), (0.389, .2)):
    n = int(d * SR); out_[n:] += g * mix[:-n]
fade = np.minimum(1, np.minimum(t / 4, (dur - t) / 6)).clip(0, 1)
out_ = out_ * fade; out_ /= np.max(np.abs(out_)) + 1e-9; out_ *= .5
with wave.open(out, 'wb') as w:
    w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR); w.writeframes((out_ * 32767).astype(np.int16).tobytes())
