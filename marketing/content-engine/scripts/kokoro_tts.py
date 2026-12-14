#!/usr/bin/env python3
"""Free voices: Kokoro-82M (Apache 2.0, commercial use allowed), run on this machine, no account, no key.

Replaces ElevenLabs for narration and scene partner lines (Canberk, 2026-12-07: cancelling ElevenLabs to
cut costs; he picked Kokoro's bm_george and bm_fable by ear). Kokoro gives word timings itself, so the
captions need no speech-to-text pass.

    tts(text, voice) -> {"audio_base64": <mp3>, "words": [{"w","s","e"}]}

First run builds a Python 3.12 venv at ~/.cache/ghostlight-kokoro (kokoro, soundfile, the small spaCy
English model) and re-runs the command inside it, then downloads the model (~330 MB) from Hugging Face;
set HF_TOKEN (a free Hugging Face account) so that download is never throttled. Exit code 2 when that is not possible here (the film renders without voices).
"""
import base64, os, re, shutil, subprocess, sys, tempfile

# Names the specs already use, mapped to Kokoro voices. b* = British (lang 'b'), a* = American (lang 'a').
VOICES = {"narrator": "bm_george", "george": "bm_george", "explainer": "bm_fable", "fable": "bm_fable",
          "liam": "bm_fable", "partner": "bf_emma", "lily": "bf_emma"}
RATE = 24000
_pipes = {}


VENV = os.path.expanduser("~/.cache/ghostlight-kokoro")
SPACY = ("https://github.com/explosion/spacy-models/releases/download/"
         "en_core_web_sm-3.8.0/en_core_web_sm-3.8.0-py3-none-any.whl")


def _ensure():
    """Kokoro needs Python 3.10 to 3.12 (the cloud's python3 is 3.13), so it lives in its own venv.
    When this Python cannot import it, build that venv once and re-run the same command inside it."""
    try:
        import kokoro, soundfile, numpy  # noqa: F401
        return
    except ImportError:
        pass
    vpy = os.path.join(VENV, "bin", "python")
    if os.path.realpath(sys.prefix) == os.path.realpath(VENV):
        print("kokoro is not importable even inside its venv", file=sys.stderr)
        sys.exit(2)
    try:
        if not os.path.exists(vpy):
            print("installing kokoro (first run on this machine)", file=sys.stderr)
            py = next((p for p in ("python3.12", "python3.11", "python3.10") if shutil.which(p)), None)
            if shutil.which("uv"):
                subprocess.run(["uv", "venv", "-q", "-p", py or "3.12", VENV], check=True)
                inst = ["uv", "pip", "install", "-q", "--python", vpy]
            else:
                if not py:
                    raise RuntimeError("no python3.10-3.12 and no uv")
                subprocess.run([py, "-m", "venv", VENV], check=True)
                inst = [vpy, "-m", "pip", "install", "-q"]
            subprocess.run(inst + ["kokoro>=0.9.4", "soundfile", "pip", SPACY], check=True)
    except Exception as e:
        print(f"kokoro install failed: {e}", file=sys.stderr)
        shutil.rmtree(VENV, ignore_errors=True)
        sys.exit(2)
    sys.stdout.flush(); sys.stderr.flush()
    os.execv(vpy, [vpy] + sys.argv)


def _pipe(lang):
    if lang not in _pipes:
        _ensure()
        from kokoro import KPipeline
        try:
            _pipes[lang] = KPipeline(lang_code=lang, repo_id="hexgrad/Kokoro-82M")
        except Exception as e:
            print(f"kokoro model unavailable: {e}", file=sys.stderr)
            sys.exit(2)
    return _pipes[lang]


def voice_name(v):
    v = (v or "narrator").strip()
    return VOICES.get(v.lower(), v if re.match(r"^[ab][fm]_\w+$", v) else "bm_george")


def tts(text, voice="narrator", speed=1.0):
    _ensure()
    import numpy as np, soundfile as sf
    v = voice_name(voice)
    # ElevenLabs v3 audio tags ([amused], [whispers]) are not read by Kokoro: drop them so they are not spoken.
    text = re.sub(r"\s+", " ", re.sub(r"\[[^\]]*\]", " ", text)).strip()
    audio, words, off, cur = [], [], 0.0, None
    for r in _pipe(v[0])(text, voice=v, speed=speed):
        a = np.asarray(r.audio, dtype=np.float32).copy()
        # Kokoro reads a sentence at a time and some chunks stop dead on their last sample: a 10 ms ease
        # in and out on every chunk so no sentence ever clicks off (Canberk, 2026-12-14: "getting cut off").
        k = min(len(a) // 4, int(0.01 * RATE))
        if k > 1:
            a[:k] *= np.linspace(0, 1, k, dtype=np.float32)
            a[-k:] *= np.linspace(1, 0, k, dtype=np.float32)
        for t in r.tokens or []:
            # A word is the tokens up to the next whitespace, the way text.split() counts it ("night," is one).
            if cur is None:
                cur = {"w": "", "s": None, "e": None}
            cur["w"] += t.text
            if t.start_ts is not None:
                cur["s"] = cur["s"] if cur["s"] is not None else off + t.start_ts
                cur["e"] = off + t.end_ts
            if t.whitespace:
                if cur["s"] is not None and re.search(r"\w", cur["w"]):
                    words.append(cur)
                cur = None
        if cur is not None and cur["s"] is not None and re.search(r"\w", cur["w"]):
            words.append(cur)
        cur = None
        audio.append(a)
        off += len(a) / RATE
    if not audio:
        sys.exit(f"kokoro produced no audio for: {text[:80]!r}")
    words = [{"w": w["w"], "s": round(w["s"], 3), "e": round(w["e"], 3)} for w in words]
    with tempfile.TemporaryDirectory() as d:
        wav, mp3 = os.path.join(d, "t.wav"), os.path.join(d, "t.mp3")
        sf.write(wav, np.concatenate(audio), RATE)
        # One consistent voice (Canberk, 2026-12-11: inconsistent sounds): cut rumble, even out the level,
        # soften the s sounds, and keep a clean high bitrate so the later speed-up does not add grit.
        subprocess.run(["ffmpeg", "-loglevel", "error", "-y", "-i", wav, "-af",
                        "highpass=f=70,acompressor=threshold=-22dB:ratio=2.5:attack=8:release=140:makeup=2,deesser=i=0.4",
                        "-ar", "48000", "-b:a", "192k", mp3], check=True)
        data = open(mp3, "rb").read()
    return {"audio_base64": base64.b64encode(data).decode(), "words": words}


if __name__ == "__main__":
    res = tts(sys.argv[1], sys.argv[2] if len(sys.argv) > 2 else "narrator")
    out = sys.argv[3] if len(sys.argv) > 3 else "kokoro-test.mp3"
    open(out, "wb").write(base64.b64decode(res["audio_base64"]))
    print(out, res["words"])
