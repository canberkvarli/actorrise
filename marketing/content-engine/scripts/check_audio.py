#!/usr/bin/env python3
"""Listen to a finished film by numbers before it goes to Buffer.

    python3 scripts/check_audio.py out/<id>.mp4 [more.mp4 ...]

Fails (exit 1) on what Canberk heard as "getting cut off" and "noise" (2026-12-11, 12-14):
  - a sound that stops dead (from louder than -26 dB to under -60 dB inside 30 ms, and gone after it)
  - a click (a sample that leaps off the waveform, ten times sharper than the sound around it)
  - dead air: pure digital silence for more than 0.3 s inside the film (the music bed is missing)
  - a film that ends loud (the last 100 ms above -40 dB) instead of fading out
  - a noise bed under the whole film (the quietest 5 percent of the film louder than -42 dB)
  - loudness off target (integrated outside -17.5 to -14.5 LUFS, or true peak above -1.0 dBTP)
"""
import json, re, subprocess, sys
import numpy as np

SR = 48000


def check(path):
    raw = subprocess.run(["ffmpeg", "-v", "error", "-i", path, "-ac", "1", "-ar", str(SR), "-f", "f32le", "-"],
                         capture_output=True, check=True).stdout
    x = np.frombuffer(raw, np.float32)
    w = int(0.01 * SR); n = len(x) // w
    db = 20 * np.log10(np.sqrt((x[: n * w].reshape(n, w) ** 2).mean(1)) + 1e-9)
    problems = []
    # a stop only counts when the sound is gone after it (quiet for 150 ms), not a gap between two words
    # a natural word end slides through -40 and -50 dB over 50 ms or more; a cut goes from loud to gone
    drops = [i / 100 for i in range(3, n - 15) if db[i - 3] > -26 and db[i] < -60 and db[i:i + 15].max() < -50]
    if drops:
        problems.append("stops dead at " + ", ".join(f"{t:.2f}s" for t in drops[:6]))
    # a click is a sample that leaps off the curve: its second difference is far bigger than any around it
    # (a loud voice moves fast but smoothly; a tick does not)
    dd = np.abs(x[1:-1] - (x[:-2] + x[2:]) / 2)
    k = int(0.005 * SR)
    local = np.convolve(dd, np.ones(2 * k) / (2 * k), "same")
    cand = np.where((dd > 0.05) & (dd > 10 * local))[0]
    # and it stands alone: an "s" is a burst of many sharp samples, a tick is one
    m = int(0.001 * SR)
    jumps = [i for i in cand if dd[i] > 2.5 * max(np.max(dd[max(0, i - m): max(0, i - 2)], initial=0),
                                                  np.max(dd[i + 3: i + m], initial=0))]
    if len(jumps):
        problems.append(f"{len(jumps)} click(s), first at {jumps[0] / SR:.2f}s")
    if db[-10:].mean() > -40:
        problems.append(f"ends loud ({db[-10:].mean():.0f} dB in the last 100 ms)")
    # dead air: a stretch of pure digital silence after the first half second (no music, no voice)
    z = (np.abs(x) < 1e-6).astype(np.int8)
    start = int(0.5 * SR)
    if len(z) > start:
        zz = np.concatenate([[0], z[start:-int(0.4 * SR)] if len(z) > start + int(0.4 * SR) else z[start:], [0]])
        d = np.diff(zz); runs = list(zip(np.where(d == 1)[0], np.where(d == -1)[0]))
        dead = [(a + start) / SR for a, b in runs if (b - a) > 0.3 * SR]
        if dead:
            problems.append("dead air (no music, no voice) at " + ", ".join(f"{t:.2f}s" for t in dead[:5]))
    floor = np.percentile(db, 5)
    if floor > -42:
        problems.append(f"noise bed: the quietest moments sit at {floor:.0f} dB")
    ln = subprocess.run(["ffmpeg", "-hide_banner", "-i", path, "-af", "loudnorm=print_format=json", "-f", "null", "-"],
                        capture_output=True, text=True).stderr
    j = json.loads(ln[ln.rindex("{"): ln.rindex("}") + 1])
    I, TP = float(j["input_i"]), float(j["input_tp"])
    if not -17.5 <= I <= -14.5:
        problems.append(f"loudness {I:.1f} LUFS")
    if TP > -1.0:
        problems.append(f"true peak {TP:.1f} dBTP")
    verdict = "OK" if not problems else "FIX: " + "; ".join(problems)
    print(f"{path}: {len(x) / SR:.1f}s, {I:.1f} LUFS, peak {TP:.1f} dBTP, floor {floor:.0f} dB -> {verdict}")
    return not problems


if __name__ == "__main__":
    ok = all([check(p) for p in sys.argv[1:]])
    sys.exit(0 if ok else 1)
