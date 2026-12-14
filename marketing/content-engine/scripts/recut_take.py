#!/usr/bin/env python3
"""Repair a film whose story take was cut inside its last word (fitted before 2026-12-14).

    python3 scripts/recut_take.py specs/<id>.json

fit_take.py used to cut the take 0.15 s before the end line by the word timings and fade the last 50 ms,
which chopped the story's last word when the read had no pause there (Canberk, 2026-12-14: "it's getting
cut off"). The two halves are still on disk (take00.mp3 and <id>-end/end.mp3), so this undoes the fade,
joins them, finds the real pause, cuts there with short fades, and moves the cut in both specs.
"""
import json, os, subprocess, sys, tempfile
import numpy as np

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SR = 48000


def load(p):
    raw = subprocess.run(["ffmpeg", "-v", "error", "-i", p, "-ac", "1", "-ar", str(SR), "-f", "f32le", "-"],
                         capture_output=True, check=True).stdout
    return np.frombuffer(raw, np.float32).copy()


def save(x, p):
    with tempfile.TemporaryDirectory() as d:
        raw = os.path.join(d, "a.f32")
        x.astype(np.float32).tofile(raw)
        subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "f32le", "-ar", str(SR), "-ac", "1", "-i", raw,
                        "-b:a", "192k", p], check=True)


path = sys.argv[1]
spec = json.load(open(path)); sid = spec["id"]
take_p = os.path.join(ROOT, "public", spec["voice"]["takes"][0]["audio"])
end_p = os.path.join(ROOT, "public", "voice", sid + "-end", "end.mp3")
ep = path.replace(".json", "-end.json")
if not os.path.exists(end_p) or not os.path.exists(ep):
    sys.exit("no split end line here, nothing to repair")
if spec["voice"].get("recut"):
    sys.exit("already repaired")

take, end = load(take_p), load(end_p)
n = int(0.05 * SR)  # the old 50 ms linear fade out at the end of the take
g = np.linspace(1, 0, n, endpoint=False)
take[-n:] = take[-n:] / np.maximum(g, 0.3)
x = np.concatenate([take, end])
old = len(take) / SR

# the quietest 20 ms from just before the old cut to a quarter second after it
w = 480
lo, hi = int((old - 0.06) * SR), min(len(x), int((old + 0.28) * SR))
seg = x[lo:hi]; k = len(seg) // w
r = np.sqrt((seg[: k * w].reshape(k, w) ** 2).mean(1))
r = np.convolve(r, np.ones(2) / 2, "same")
cut_i = lo + (int(np.argmin(r)) + 1) * w
cut = cut_i / SR
a, b = x[:cut_i].copy(), x[cut_i:].copy()
fo, fi = int(0.02 * SR), int(0.015 * SR)
a[-fo:] *= np.linspace(1, 0, fo)
b[:fi] *= np.linspace(0, 1, fi)
save(a, take_p); save(b, end_p)

delta = cut - old  # > 0: the story runs a little longer, the card's line starts a little later in its file
spec["scenes"][-1]["seconds"] = round(spec["scenes"][-1]["seconds"] + delta, 3)
spec["voice"]["recut"] = round(delta, 3)
json.dump(spec, open(path, "w"), indent=2, ensure_ascii=False)
e = json.load(open(ep)); el = e["voice"]["lines"][0]
el["dur"] = round(el["dur"] - delta, 3)
el["words"] = [{"w": t["w"], "s": round(max(0.0, t["s"] - delta), 3), "e": round(t["e"] - delta, 3)} for t in el["words"]]
json.dump(e, open(ep, "w"), indent=2, ensure_ascii=False)
print(f"{sid}: cut moved {delta * 1000:+.0f} ms to the pause at {cut:.3f}s")
