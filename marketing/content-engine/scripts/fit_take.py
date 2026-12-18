#!/usr/bin/env python3
"""Story + how-to films: fit a one-take narration to the film and split off the end card's line.

    python3 scripts/fit_take.py specs/<id>.json [speed]      (after scripts/voice.py has voiced the take)

The spec has one voice line per scene plus a LAST line for the Ghost Light end card (its own spec,
specs/<id>-end.json, joined with scripts/join.sh). This speeds the take up (default 1.15, George reads
slowly), rescales every word timing, fits each scene to its line (scene k starts 0.1s before line k),
cuts the end line out of the take into public/voice/<id>-end/end.mp3 and writes the end spec's line.
The original read is kept next to the take as take00.orig.mp3 (not committed).
"""
import json, os, subprocess, sys
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
path, speed = sys.argv[1], float(sys.argv[2]) if len(sys.argv) > 2 else 1.15
spec = json.load(open(path)); v = spec["voice"]; lines = v["lines"]; sc = spec["scenes"]
assert len(v["takes"]) == 1 and len(lines) == len(sc) + 1, "one take, one line per scene plus the end line"
take = os.path.join(ROOT, "public", v["takes"][0]["audio"]); orig = take.replace(".mp3", ".orig.mp3")
if v.get("lines_voiced"):
    print("read line by line by voice.py: nothing to speed up or cut"); sys.exit(0)
if v.get("speed"): sys.exit("already fitted")
lead = v["takes"][0]["at"]
os.replace(take, orig)
for l in lines:
    l["at"] = round(lead + (l["at"] - lead) / speed, 3); l["dur"] = round(l["dur"] / speed, 3)
    l["words"] = [{"w": w["w"], "s": round(w["s"] / speed, 3), "e": round(w["e"] / speed, 3)} for w in l["words"]]
end = lines[-1]


def quiet_cut(src, lo, hi):
    """The quietest 20 ms between lo and hi seconds of the sped take: where the read actually breathes.
    Word timings put the end line's first word right on the previous word's last sound (Kokoro has no gap
    in its timings), so cutting 0.15 s before it chopped the last word of the story (Canberk, 2026-12-14:
    "it's getting cut off"). This listens instead of trusting the timings."""
    import numpy as np
    raw = subprocess.run(["ffmpeg", "-v", "error", "-i", src, "-af", f"atempo={speed}", "-ac", "1", "-ar", "48000",
                          "-f", "s16le", "-"], capture_output=True, check=True).stdout
    x = np.frombuffer(raw, np.int16).astype(np.float32) / 32768
    sr, w = 48000, 480
    a, b = max(0, int(lo * sr)), min(len(x), int(hi * sr))
    if b - a < 3 * w:
        return (lo + hi) / 2
    seg = x[a:b]; n = len(seg) // w
    r = np.sqrt((seg[: n * w].reshape(n, w) ** 2).mean(1))
    r = np.convolve(r, np.ones(2) / 2, "same")
    return (a + (int(np.argmin(r)) + 1) * w) / sr


prev_end = lines[-2]["at"] - lead + lines[-2]["words"][-1]["e"] if len(lines) > 1 else 0.0
end_start = end["at"] - lead + (end["words"][0]["s"] if end.get("words") else 0.0)
cut = quiet_cut(orig, min(prev_end, end_start) - 0.08, max(prev_end, end_start) + 0.18)
shift = (end["at"] - lead) - cut  # end line words, measured from the cut
ff = ["ffmpeg", "-loglevel", "error", "-y", "-i", orig, "-af"]
subprocess.check_call(ff + [f"atempo={speed},atrim=0:{cut:.3f},afade=t=out:st={max(0, cut - 0.02):.3f}:d=0.02", "-b:a", "192k", take])
edir = os.path.join(ROOT, "public", "voice", spec["id"] + "-end"); os.makedirs(edir, exist_ok=True)
subprocess.check_call(ff + [f"atempo={speed},atrim={cut:.3f},asetpts=PTS-STARTPTS,afade=t=in:st=0:d=0.015", "-b:a", "192k",
                            os.path.join(edir, "end.mp3")])
for k, scene in enumerate(sc):
    start = 0 if k == 0 else lines[k]["at"] - 0.1
    scene["seconds"] = round(lines[k + 1]["at"] - 0.1 - start, 3) if k + 1 < len(sc) else round(lead + cut + 0.04 - start, 3)
v["speed"] = speed
json.dump(spec, open(path, "w"), indent=2, ensure_ascii=False)
ep = path.replace(".json", "-end.json")
if os.path.exists(ep):
    e = json.load(open(ep)); el = e["voice"]["lines"][0]
    el.update({"text": end["text"], "at": 0.0, "audio": f"voice/{spec['id']}-end/end.mp3", "dur": round(end["dur"] + shift, 3),
               "words": [{"w": w["w"], "s": round(max(0.0, w["s"] + shift), 3), "e": round(w["e"] + shift, 3)} for w in end["words"]]})
    json.dump(e, open(ep, "w"), indent=2, ensure_ascii=False)
print("fitted:", [s["seconds"] for s in sc], "total", round(sum(s["seconds"] for s in sc), 2), "end line", end["dur"])
