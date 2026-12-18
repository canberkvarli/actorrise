#!/usr/bin/env bash
# Join film parts into one video with hard cuts: scripts/join.sh out/<id>.mp4 out/<part1>.mp4 out/<part2>.mp4 ...
# Used for the "story + how-to" films (Canberk, 2026-11-10): a drawn story, then the Ghost Light end card.
# Each part is rendered on its own with render.sh; this re-encodes once at upload quality.
#
# Sound (Canberk, 2026-12-14: "something off with the audio, it's getting cut off. make sure it all sounds
# perfect"): when the first part has an end part (specs/<id>.json + specs/<id>-end.json) and asks for music,
# render.sh leaves the music out of both parts and this lays ONE bed under the whole joined film, so the
# music runs straight through the cut to the card and lands its knock on the card. The voice ducks the bed
# (sidechain on the real voice, not on guessed timings). Loudness is measured first and set with one fixed
# gain (two passes, linear), so nothing pumps; the last 0.3 s fades so the film never ends on a click.
set -euo pipefail
cd "$(dirname "$0")/.."
out="$1"; shift
args=(); filt=""; i=0
for p in "$@"; do args+=(-i "$p"); filt+="[$i:v:0]scale=1080:1920,setsar=1,fps=30[v$i];[$i:a:0]aresample=48000,aformat=channel_layouts=stereo[a$i];"; i=$((i+1)); done
cat=""; for ((k=0;k<i;k++)); do cat+="[v$k][a$k]"; done

# Which film is this? The parts can be named anything (out/<id>.mp4, out/<id>-story.mp4, a tmp copy...);
# the spec is found from any part's name, with or without -end/-story/-main/-part1, so the bed is never
# skipped by a file name (2026-12-18: a film went out with no music and dead air because of exactly that).
main=""
for p in "$@"; do
  b="$(basename "$p" .mp4)"
  for c in "$b" "${b%-end}" "${b%-story}" "${b%-main}" "${b%-part1}" "${b%-part2}"; do
    if [ -z "$main" ] && [ -f "specs/${c}.json" ] && [ -f "specs/${c}-end.json" ]; then main="$c"; fi
  done
done
[ -z "$main" ] && main="$(basename "$1" .mp4)"
spec="specs/${main}.json"
durs=(); for p in "$@"; do durs+=("$(ffprobe -v error -show_entries format=duration -of csv=p=0 "$p")"); done
total="$(python3 -c 'import sys; print(sum(map(float, sys.argv[1:])))' "${durs[@]}")"

bed=""; vol=""
if [ -f "$spec" ] && [ -f "specs/${main}-end.json" ] && [ -z "${KEEP_PART_MUSIC:-}" ] \
   && python3 -c 'import json,sys; sys.exit(0 if json.load(open(sys.argv[1])).get("music") else 1)' "$spec"; then
  # One bed for the joined length: the story's scenes stretched to part 1's real length, then the card.
  mkdir -p specs/_bed
  vol="$(python3 - "$spec" "specs/_bed/${main}-bed.json" "${durs[@]}" <<'EOF'
import json, sys
src, dst, durs = sys.argv[1], sys.argv[2], [float(d) for d in sys.argv[3:]]
s = json.load(open(src)); m = dict(s["music"])
sc = [{"type": x.get("type", "scene"), "seconds": x["seconds"]} for x in s["scenes"]]
k = durs[0] / max(sum(x["seconds"] for x in sc), 0.01)
for x in sc: x["seconds"] = round(x["seconds"] * k, 3)
for d in durs[1:]: sc.append({"type": "end", "seconds": round(d, 3)})
m["drop"] = len(s["scenes"])  # the knock lands as the card cuts in
json.dump({"id": s["id"] + "-bed", "music": m, "scenes": sc}, open(dst, "w"))
print(m.get("volume", 0.24))
EOF
)"
  python3 scripts/make_music.py "specs/_bed/${main}-bed.json" >/dev/null
  bed="public/music/${main}-bed.wav"
fi

fade_at="$(python3 -c "print(max(0.0, $total - 0.35))")"
if [ -n "$bed" ]; then
  args+=(-i "$bed")
  # [vo] is voice + effects (the parts as rendered); the bed ducks under it by about 9 dB while anyone speaks.
  graph="${filt}${cat}concat=n=$i:v=1:a=1[v][vo];[vo]asplit=2[vk][vm];[$i:a:0]aresample=48000,aformat=channel_layouts=stereo,volume=${vol},atrim=0:${total}[bd];[bd][vk]sidechaincompress=threshold=0.02:ratio=8:attack=25:release=400:makeup=1[bdk];[vm][bdk]amix=inputs=2:normalize=0:duration=first,apad,atrim=0:${total},afade=t=out:st=${fade_at}:d=0.3[a]"
else
  graph="${filt}${cat}concat=n=$i:v=1:a=1[v][vo];[vo]apad,atrim=0:${total},afade=t=out:st=${fade_at}:d=0.3[a]"
fi

# Pass 1: measure the joined mix. Pass 2: one fixed gain to -16 LUFS, peaks under -1.5 dBTP.
LN="$(ffmpeg -hide_banner "${args[@]}" -filter_complex "${graph};[v]nullsink;[a]loudnorm=I=-16:TP=-1.5:LRA=11:print_format=json[an]" -map "[an]" -f null - 2>&1 | python3 -c '
import json,sys; t=sys.stdin.read(); j=json.loads(t[t.rindex("{"):t.rindex("}")+1])
print("loudnorm=I=-16:TP=-1.5:LRA=11:linear=true:measured_I=%s:measured_TP=%s:measured_LRA=%s:measured_thresh=%s:offset=%s" % (j["input_i"], j["input_tp"], j["input_lra"], j["input_thresh"], j["target_offset"]))')"
ffmpeg -loglevel error -y "${args[@]}" -filter_complex "${graph};[a]${LN}[ao]" \
  -map "[v]" -map "[ao]" -c:v libx264 -preset slow -profile:v high -pix_fmt yuv420p -b:v 12M -maxrate 16M -bufsize 24M \
  -movflags +faststart -c:a aac -b:a 256k -ar 48000 "$out"
echo "joined $i parts -> $out${bed:+ (one music bed under the whole film)}"
# Never hand back a film with dead air: half a second of digital silence inside it means the bed is missing.
python3 scripts/check_audio.py "$out" || { echo "join.sh: the joined film failed check_audio.py, do not upload it" >&2; exit 1; }
