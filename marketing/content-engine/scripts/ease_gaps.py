#!/usr/bin/env python3
"""Ease every edge where a voice file goes into or comes out of silence.

    python3 scripts/ease_gaps.py public/voice/<id>/take00.mp3 [...]

Kokoro reads a sentence at a time and its chunks can start or stop on a loud sample, a tick you hear as
the voice "getting cut off" (Canberk, 2026-12-14). kokoro_tts.py eases every chunk since then; this
repairs older takes. Only the edges of real silences (60 ms or more under -50 dB, real pauses only, never the stop inside a word) are touched: a 6 ms
cosine fade out before each silence and in after it. Consonants and words are left exactly as they were.
"""
import os, subprocess, sys, tempfile
import numpy as np

SR = 48000
for p in sys.argv[1:]:
    raw = subprocess.run(["ffmpeg", "-v", "error", "-i", p, "-ac", "1", "-ar", str(SR), "-f", "f32le", "-"],
                         capture_output=True, check=True).stdout
    x = np.frombuffer(raw, np.float32).copy()
    w = int(0.0025 * SR); n = len(x) // w
    quiet = 20 * np.log10(np.sqrt((x[: n * w].reshape(n, w) ** 2).mean(1)) + 1e-9) < -50
    f = int(0.006 * SR); ramp = (0.5 + 0.5 * np.cos(np.linspace(0, np.pi, f))).astype(np.float32)
    edges, i = 0, 0
    while i < n:
        if quiet[i]:
            j = i
            while j < n and quiet[j]:
                j += 1
            if (j - i) * w >= 0.06 * SR:
                a = i * w
                if a > 0:
                    s = max(0, a - f); x[s:a] *= ramp[f - (a - s):]; edges += 1
                b = j * w
                if b < len(x):
                    e = min(len(x), b + f); x[b:e] *= ramp[::-1][: e - b]; edges += 1
            i = j
        else:
            i += 1
    with tempfile.TemporaryDirectory() as d:
        r = os.path.join(d, "a.f32"); x.tofile(r)
        subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "f32le", "-ar", str(SR), "-ac", "1", "-i", r,
                        "-b:a", "192k", p], check=True)
    print(f"{p}: eased {edges} silence edges")
