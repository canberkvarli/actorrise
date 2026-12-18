#!/usr/bin/env python3
"""Voices for a reel: narration and scene partner lines (Kokoro, free; or ElevenLabs), with word timings.

    python3 scripts/voice.py specs/<id>.json      (render.sh runs it when ELEVENLABS_API_KEY is set)

What it voices:
  spec "voice": {"lines": [{"text": "...", "at": 1.2, "voice": "narrator"}], "subtitles": true}
      narration over the whole film; `at` is seconds from the start of the video.
  a "scene" beat's lines with "who": "PARTNER" (and "YOU" lines only if "voice_you": true)
      the scene partner reading; their timing inside the beat is laid out from the audio.

Each voiced line gets "audio" (a path under public/voice/<id>/) and "words":
[{"w": "word", "s": 0.12, "e": 0.40}] in seconds from the start of that line. The spec file is
updated in place, so a re-render never pays twice; delete "audio" from a line to re-voice it.

Engine: Kokoro by default (free, local, scripts/kokoro_tts.py; Canberk 2026-12-07, cancelling ElevenLabs).
VOICE_ENGINE=elevenlabs goes back to ElevenLabs, which needs ELEVENLABS_API_KEY and api.elevenlabs.io allowed. Exit code 2 = not available here (the
film renders without voices, and the subtitles fall back to the beat text).
Voices (ElevenLabs premade, commercial use on paid plans): narrator George (the Dora film voice, Canberk 2026-11-10) with Liam as the second voice ("explainer"), partner Lily. Override
per line with "voice": "<name or voice_id>", or per spec with "voices": {"narrator": id, "partner": id}.
"""
import base64, json, os, re, subprocess, sys, urllib.error, urllib.request

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
API = "https://api.elevenlabs.io/v1"
VOICES = {"narrator": "JBFqnCBsd6RMkjVDRZzb", "explainer": "JBFqnCBsd6RMkjVDRZzb", "liam": "TX3LPaxmHKxFdv7VOQHJ", "george": "JBFqnCBsd6RMkjVDRZzb", "partner": "pFZP5JQG7iQjIQuC4Bku", "lily": "pFZP5JQG7iQjIQuC4Bku"}
# eleven_v3 acts: it reads audio tags like [amused], [warmly], [whispers], [sighs], [excited]
# (Canberk, 2026-11-04: emotion and tone in every voice-over, never monotone).
MODEL = os.environ.get("ELEVENLABS_TTS_MODEL", "eleven_v3")
# v3 stability: 0.0 "Creative" acts the most but stutters and slurs ("gggghost light", Canberk 2026-11-12);
# 0.5 "Natural" keeps the acting and articulates. Articulation is the key in every video.
STABILITY = float(os.environ.get("ELEVENLABS_STABILITY", "0.5"))
ENGINE = os.environ.get("VOICE_ENGINE", "kokoro").lower()


def say(text, who, spec, key, clean=False):
    """One read of `text` in voice `who`, from the engine in use. Returns audio_base64 and word timings."""
    over = (spec.get("voices") or {}).get(who)
    if ENGINE == "kokoro":
        sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
        import kokoro_tts
        name = over if over and re.match(r"^[ab][fm]_\w+$", over) else who
        return kokoro_tts.tts(spoken(text), name)
    vid = over or VOICES.get(who.lower(), who)
    res = clean_take(text, vid, key) if clean else tts(text, vid, key)
    res["words"] = words_from_alignment(res.get("normalized_alignment") or res.get("alignment"))
    return res


def clean_words(text):
    """The words a listener should hear: tags removed, lowercased, punctuation stripped."""
    text = re.sub(r"\[[^\]]*\]", " ", text)
    return [w for w in re.sub(r"[^a-z0-9' ]", " ", text.lower().replace("-", " ")).split() if w]


def listen(audio, key):
    """Transcribe a take with ElevenLabs Scribe, so a stutter or a swallowed word is caught by ear."""
    b = "----gl" + os.urandom(8).hex()
    body = (f"--{b}\r\nContent-Disposition: form-data; name=\"model_id\"\r\n\r\nscribe_v1\r\n"
            f"--{b}\r\nContent-Disposition: form-data; name=\"file\"; filename=\"take.mp3\"\r\n"
            f"Content-Type: audio/mpeg\r\n\r\n").encode() + audio + f"\r\n--{b}--\r\n".encode()
    req = urllib.request.Request(f"{API}/speech-to-text", data=body, method="POST",
                                 headers={"xi-api-key": key, "Content-Type": f"multipart/form-data; boundary={b}"})
    try:
        with urllib.request.urlopen(req, timeout=120) as r:
            return json.load(r).get("text", "")
    except Exception as e:
        print(f"listen check skipped (speech-to-text failed: {e})", file=sys.stderr)
        return None


def take_score(heard, expected):
    """1.0 is a clean read. Stutters (g-ghost, ggghost, a doubled word) and swallowed words lower it."""
    import difflib
    heard = re.sub(r"\([^)]*\)", " ", heard)  # Scribe writes acted sounds as (laughs)
    fix = lambda t: re.sub(r"ghost\s*light", "ghost light", t, flags=re.I)
    heard, expected = fix(heard), fix(spoken(expected))
    h, x = clean_words(heard), clean_words(expected)
    score = difflib.SequenceMatcher(None, h, x).ratio()
    stutter = bool(re.search(r"\b(\w{1,3})-\1", heard.lower())) or bool(re.search(r"\b([a-z])\1{2,}", heard.lower()))
    doubled = any(h[i] == h[i + 1] and not any(x[j] == x[j + 1] == h[i] for j in range(len(x) - 1)) for i in range(len(h) - 1))
    return score - (0.3 if stutter else 0) - (0.15 if doubled else 0)


def clean_take(text, voice_id, key, tries=4):
    """Say it, listen back, and say it again when the read stutters or drops words. Keeps the best take."""
    best, best_score = None, -1.0
    for n in range(tries):
        res = tts(text, voice_id, key)
        heard = listen(base64.b64decode(res["audio_base64"]), key)
        if heard is None:
            return res
        sc = take_score(heard, text)
        print(f"take {n + 1}: {sc:.2f} heard: {heard[:160]}", file=sys.stderr)
        if sc > best_score:
            best, best_score = res, sc
        if sc >= 0.93:
            break
    if best_score < 0.93:
        print(f"WARNING: best take scored {best_score:.2f}; listen to it before it ships", file=sys.stderr)
    return best


def spoken(text):
    """What the voice actually says. "POV:" is for the screen only (Canberk, 2026-11-20): the narrator reads
    what comes after it, wherever it sits (after a v3 tag, or after another sentence)."""
    return re.sub(r"(^|(?<=\]\s)|(?<=[.!?]\s))POV\s*:\s*", "", text.strip(), flags=re.I)


def tts(text, voice_id, key, settings=None):
    text = spoken(text)
    body = {"text": text, "model_id": MODEL,
            "voice_settings": settings or ({"stability": STABILITY, "similarity_boost": 0.8} if MODEL.startswith("eleven_v3")
                                           else {"stability": 0.3, "similarity_boost": 0.8, "style": 0.6, "use_speaker_boost": True})}
    req = urllib.request.Request(f"{API}/text-to-speech/{voice_id}/with-timestamps?output_format=mp3_44100_128",
                                 data=json.dumps(body).encode(), method="POST",
                                 headers={"xi-api-key": key, "Content-Type": "application/json"})
    try:
        with urllib.request.urlopen(req, timeout=120) as r:
            return json.load(r)
    except urllib.error.HTTPError as e:
        sys.exit(f"ElevenLabs TTS failed: {e.code} {e.read()[:300]!r}")
    except Exception as e:
        print(f"ElevenLabs unreachable: {e}", file=sys.stderr)
        sys.exit(2)


def words_from_alignment(al):
    """Character timings -> word timings."""
    chars, starts, ends = al["characters"], al["character_start_times_seconds"], al["character_end_times_seconds"]
    out, cur, s0, tag = [], "", None, 0
    for c, s, e in zip(chars, starts, ends):
        # audio tags ([amused], [speaking softly]) are acted, not shown
        if c == "[":
            tag += 1; continue
        if c == "]":
            tag = max(0, tag - 1); continue
        if tag:
            continue
        if c.isspace():
            if cur:
                out.append({"w": cur, "s": round(s0, 3), "e": round(prev_e, 3)})
            cur, s0 = "", None
            continue
        if s0 is None:
            s0 = s
        cur += c
        prev_e = e
    if cur:
        out.append({"w": cur, "s": round(s0, 3), "e": round(prev_e, 3)})
    return out


def voice_line(line, spec, idx, key, default):
    if line.get("audio") and os.path.exists(os.path.join(ROOT, "public", line["audio"])):
        return False
    who = line.get("voice") or default
    # `say` is the acted script with audio tags; `text` stays clean for what is shown on screen.
    res = say(line.get("say") or line["text"], who, spec, key)
    rel = f"voice/{spec['id']}/{idx:02d}.mp3"
    path = os.path.join(ROOT, "public", rel)
    os.makedirs(os.path.dirname(path), exist_ok=True)
    open(path, "wb").write(base64.b64decode(res["audio_base64"]))
    line["audio"] = rel
    line["words"] = res["words"]
    line["dur"] = round(line["words"][-1]["e"] + 0.15, 3) if line["words"] else 1.0
    return True


def voice_take(spec, key):
    """Drawn films: the whole narration in ONE take (Canberk, 2026-11-09: line by line it lost energy and
    left gaps). One ElevenLabs request for all lines, so the read keeps its pace and energy; the word
    timings are split back per line for the captions, and the scenes are fitted to the lines."""
    v = spec.get("voice") or {}
    lines = v.get("lines") or []
    if not spec.get("scenes") or not lines or v.get("continuous") is False:
        return False
    if v.get("takes") and all(os.path.exists(os.path.join(ROOT, "public", x["audio"])) for x in v["takes"]):
        return False
    lead = float(v.get("take_at", 0.3))
    if ENGINE == "kokoro" and len({(l.get("voice") or v.get("voice") or "narrator") for l in lines}) == 1:
        return voice_lines(spec, lead)
    # Two voices can trade lines (Canberk, 2026-11-10: "him and another one switching"): each run of
    # consecutive lines in the same voice is one take; the runs follow each other with a short breath.
    runs = []
    for l in lines:
        who = l.get("voice") or v.get("voice") or "narrator"
        if runs and runs[-1][0] == who:
            runs[-1][1].append(l)
        else:
            runs.append([who, [l]])
    t, takes = lead, []
    for k, (who, group) in enumerate(runs):
        res = say(" ".join((l.get("say") or l["text"]).strip() for l in group), who, spec, key, clean=True)
        rel = f"voice/{spec['id']}/take{k:02d}.mp3"
        path = os.path.join(ROOT, "public", rel)
        os.makedirs(os.path.dirname(path), exist_ok=True)
        open(path, "wb").write(base64.b64decode(res["audio_base64"]))
        words = res["words"]
        i = 0
        for l in group:
            n = len(l["text"].split())
            ws = words[i:i + n] or words[-1:]
            i += n
            s0 = ws[0]["s"]
            l["at"] = round(t + s0, 3)
            l["words"] = [{"w": w["w"], "s": round(w["s"] - s0, 3), "e": round(w["e"] - s0, 3)} for w in ws]
            l["dur"] = round(ws[-1]["e"] - s0 + 0.15, 3)
            l.pop("audio", None)
        takes.append({"audio": rel, "at": round(t, 3), "voice": who})
        t += (words[-1]["e"] if words else 1.0) + 0.12
    v["takes"], v["take_at"] = takes, lead
    v.pop("take", None)
    spec["voice"] = v
    # Fit the scenes to the read: scene k starts as its line starts, so the picture follows the voice.
    sc = spec["scenes"]
    narrated = sc[:-1] if sc and sc[-1].get("type") == "end" and len(lines) == len(sc) - 1 else sc
    if len(lines) == len(narrated):
        for k, scene in enumerate(narrated):
            start = 0 if k == 0 else lines[k]["at"] - 0.1
            end = lines[k + 1]["at"] - 0.1 if k + 1 < len(lines) else lines[k]["at"] + lines[k]["dur"] + (0.5 if narrated is sc else 0.35)
            scene["seconds"] = round(max(1.2, end - start), 2)
        if narrated is not sc:
            sc[-1]["seconds"] = sc[-1].get("seconds", 2.4)
    else:
        print(f"WARNING: {len(lines)} voice lines for {len(sc)} scenes; write one line per scene so the picture follows the voice", file=sys.stderr)
    return True


READ_SPEED = float(os.environ.get("KOKORO_SPEED", "1.2"))
PAUSE = 0.32       # between two story lines: a breath, never a cut
PAUSE_HOOK = 0.42  # after the hook, so it lands
END_LEAD = 0.12    # silence before "That's Ghost Light" in the card's own file


def _decode(b64):
    """mp3 (base64) -> mono float32 at 48 kHz."""
    import numpy as np
    raw = subprocess.run(["ffmpeg", "-v", "error", "-i", "pipe:0", "-ac", "1", "-ar", "48000", "-f", "f32le", "-"],
                         input=base64.b64decode(b64), capture_output=True, check=True).stdout
    return np.frombuffer(raw, np.float32).copy()


def _write(x, path):
    import numpy as np, tempfile
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with tempfile.TemporaryDirectory() as d:
        r = os.path.join(d, "a.f32"); x.astype(np.float32).tofile(r)
        subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "f32le", "-ar", "48000", "-ac", "1", "-i", r,
                        "-b:a", "192k", path], check=True)


def _trim_silence(x, words):
    """Kokoro pads a read with silence at both ends; keep 40 ms before the first sound and the whole natural
    tail after the last word (to where it is really silent), so nothing is ever cut inside a word."""
    import numpy as np
    sr = 48000
    a = np.abs(x)
    loud = np.where(a > 10 ** (-50 / 20))[0]
    if not len(loud):
        return x, 0.0
    s = max(0, loud[0] - int(0.04 * sr))
    last_word_end = int((words[-1]["e"] if words else len(x) / sr) * sr)
    e = max(loud[-1] + int(0.06 * sr), last_word_end + int(0.08 * sr))
    e = min(len(x), e)
    y = x[s:e].copy()
    f = min(len(y) // 4, int(0.006 * sr))
    if f > 1:
        y[:f] *= np.linspace(0, 1, f)
        tail = min(len(y) // 4, int(0.025 * sr))
        y[-tail:] *= np.linspace(1, 0, tail)
    return y, s / sr


def voice_lines(spec, lead):
    """Kokoro, one line at a time, joined with real silence (Canberk, 2026-12-18: "sometimes the voice actor
    is getting cut off so badly... I need that continuity"). Kokoro reads a sentence at a time anyway, so
    a single take kept no energy; what it did do was force every later step (speed up, pauses, the end card
    split) to CUT the take at word timings that touch each other, which chopped words. Here nothing is ever
    cut: each line is read whole at the final speed, its natural tail kept, and the pauses are silence laid
    between whole lines. The end card's line is read into its own file. Word timings are exact per line."""
    import numpy as np
    sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
    import kokoro_tts
    v = spec["voice"]; lines = v["lines"]; sc = spec["scenes"]
    who = lines[0].get("voice") or v.get("voice") or "narrator"
    over = (spec.get("voices") or {}).get(who)
    name = over if over and re.match(r"^[ab][fm]_\w+$", over) else who
    has_end = len(lines) == len(sc) + 1
    story = lines[:-1] if has_end else lines
    pauses = v.get("pauses") or []
    sr = 48000
    parts, t = [np.zeros(int(lead * sr), np.float32)], lead
    for k, l in enumerate(story):
        res = kokoro_tts.tts(spoken(l.get("say") or l["text"]), name, speed=READ_SPEED)
        x, off = _trim_silence(_decode(res["audio_base64"]), res["words"])
        ws = [{"w": w["w"], "s": round(max(0.0, w["s"] - off), 3), "e": round(w["e"] - off, 3)} for w in res["words"]]
        l["at"], l["words"], l["dur"] = round(t, 3), ws, round(len(x) / sr, 3)
        l.pop("audio", None)
        parts.append(x); t += len(x) / sr
        if k + 1 < len(story):
            gap = float(pauses[k]) if k < len(pauses) else (PAUSE_HOOK if k == 0 else PAUSE)
            parts.append(np.zeros(int(gap * sr), np.float32)); t += gap
    parts.append(np.zeros(int(0.3 * sr), np.float32))
    rel = f"voice/{spec['id']}/take00.mp3"
    _write(np.concatenate(parts), os.path.join(ROOT, "public", rel))
    v["takes"], v["take_at"] = [{"audio": rel, "at": 0.0, "voice": who}], lead
    v["speed"] = READ_SPEED  # read at this speed already: fit_take.py has nothing to speed up or cut
    v["lines_voiced"] = True
    v.pop("take", None); v.pop("padded", None)
    # scene k starts 0.1 s before its line; the last story scene holds 0.45 s after the last word
    narrated = sc[:-1] if sc and sc[-1].get("type") == "end" and len(story) == len(sc) - 1 else sc
    if len(story) == len(narrated):
        for k, scene in enumerate(narrated):
            start = 0 if k == 0 else story[k]["at"] - 0.1
            end = story[k + 1]["at"] - 0.1 if k + 1 < len(story) else story[k]["at"] + story[k]["dur"] + 0.45
            scene["seconds"] = round(max(1.2, end - start), 3)
    else:
        print(f"WARNING: {len(story)} voice lines for {len(narrated)} scenes; write one line per scene", file=sys.stderr)
    if has_end:
        el = lines[-1]
        res = kokoro_tts.tts(spoken(el.get("say") or el["text"]), name, speed=READ_SPEED)
        x, off = _trim_silence(_decode(res["audio_base64"]), res["words"])
        ews = [{"w": w["w"], "s": round(max(0.0, w["s"] - off) + END_LEAD, 3), "e": round(w["e"] - off + END_LEAD, 3)} for w in res["words"]]
        erel = f"voice/{spec['id']}-end/end.mp3"
        _write(np.concatenate([np.zeros(int(END_LEAD * sr), np.float32), x, np.zeros(int(0.3 * sr), np.float32)]),
               os.path.join(ROOT, "public", erel))
        el["at"] = round(sum(s_["seconds"] for s_ in sc), 3)  # after the story: no caption, no sound in part 1
        el["words"] = [{"w": w["w"], "s": round(w["s"] - END_LEAD, 3), "e": round(w["e"] - END_LEAD, 3)} for w in ews]
        el["dur"] = round(len(x) / sr, 3)
        el.pop("audio", None)
        ep = os.path.join(ROOT, "specs", spec["id"] + "-end.json")
        if os.path.exists(ep):
            e = json.load(open(ep)); eline = e["voice"]["lines"][0]
            eline.update({"text": el["text"], "at": 0.0, "audio": erel, "dur": round(len(x) / sr + END_LEAD, 3), "words": ews})
            json.dump(e, open(ep, "w"), indent=2, ensure_ascii=False)
        else:
            print(f"note: no specs/{spec['id']}-end.json yet; the card's line is in {erel}", file=sys.stderr)
    spec["voice"] = v
    return True


def main(spec_path):
    key = os.environ.get("ELEVENLABS_API_KEY") or (open(os.environ["ELEVENLABS_KEY_FILE"]).read().strip() if os.environ.get("ELEVENLABS_KEY_FILE") else "")
    if not key and ENGINE != "kokoro":
        print("ELEVENLABS_API_KEY not set", file=sys.stderr)
        sys.exit(2)
    spec = json.load(open(spec_path))
    n, changed = 0, False
    if spec.get("scenes") and (spec.get("voice") or {}).get("continuous") is not False:
        changed |= voice_take(spec, key)
    else:
        for line in (spec.get("voice") or {}).get("lines", []):
            changed |= voice_line(line, spec, n, key, "narrator"); n += 1
    for b in spec.get("beats", []):
        if b.get("kind") != "scene":
            continue
        for line in b.get("lines", []):
            if line.get("who", "").upper() == "PARTNER" or b.get("voice_you"):
                changed |= voice_line(line, spec, n, key, "partner" if line.get("who", "").upper() == "PARTNER" else "narrator")
            n += 1
    # Scene beats end right after the last line (Canberk, 2026-11-04: it waited about 3 seconds).
    # Same timeline as sceneTimeline in ReelVideo.tsx: start 0.7, each line its length plus 0.45.
    for b in spec.get("beats", []):
        if b.get("kind") != "scene" or not b.get("lines"):
            continue
        t = b.get("start", 0.7)
        for i, l in enumerate(b["lines"]):
            d = l.get("dur") or (l["words"][-1]["e"] + 0.15 if l.get("words") else len(l["text"].split()) * 0.36 + 0.4)
            t += d + (0.45 if i < len(b["lines"]) - 1 else 0)
        secs = round(t + 0.6, 2)
        if b.get("seconds") != secs:
            b["seconds"] = secs; changed = True
    # Drawn films: the narration should run through the film, not two short lines (Canberk, 2026-11-04).
    if spec.get("scenes") and (spec.get("voice") or {}).get("lines"):
        total = sum(sc.get("seconds", 0) for sc in spec["scenes"])
        spoken = sum(l.get("dur", 0) for l in spec["voice"]["lines"])
        if total and spoken < 0.6 * total:
            print(f"WARNING: narration covers {spoken:.1f}s of {total:.1f}s; write a continuous voice-over", file=sys.stderr)
    if changed:
        json.dump(spec, open(spec_path, "w"), indent=2, ensure_ascii=False)
    print(spec_path, "voiced" if changed else "already voiced")


if __name__ == "__main__":
    main(sys.argv[1])
