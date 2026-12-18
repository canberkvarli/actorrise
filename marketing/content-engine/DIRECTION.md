# Creative direction (Canberk's, read this before anything else)

Canberk gives direction in the Content Studio session; it lands here. Newest first. When a line
here disagrees with SKILL.md, this file wins.

## 2026-12-18: the voice is never cut, and never dead air (wins over everything below)

Canberk: "sometimes the voice actor is getting cut off so badly. we gotta make sure this is not
happening. I need that continuity please. very important."

What was happening (measured): 12-19, 12-21 and 12-22 went out with NO music and up to 2.4 s of pure
digital silence. The parts render without music and join.sh adds the bed, but join.sh looked the film up
by the first part's file name; the run named the parts differently, so no bed, and every pause between
lines became dead air, so each line sounded chopped off. The run had also been inserting its own pauses
into the take by hand ("padded") at word timings that touch each other.

**Rules, from now on:**
- **Never edit the narration audio by hand.** No trimming, padding, splitting, speeding or splicing the
  take with your own ffmpeg or Python. `scripts/voice.py` makes it: with Kokoro it reads EACH LINE WHOLE
  at the final speed (`KOKORO_SPEED`, 1.2), keeps each line's natural tail, and lays real silence between
  whole lines (0.42 s after the hook, 0.32 s between the others). The card's line is read into its own
  file (`voice/<id>-end/end.mp3`) and written into `specs/<id>-end.json`. Nothing is ever cut.
- **Want a longer or shorter pause?** Put `"pauses": [0.5, 0.3, ...]` (seconds after each story line) in
  the spec's `voice`, delete `takes`, and run voice.py again. That is the only way to change timing.
- `fit_take.py` does nothing for these (it says so and exits 0). Do not run it with a speed.
- **join.sh now finds the film from any part's name** and runs `check_audio.py` on the result; it fails on
  dead air (more than 0.3 s of digital silence inside the film). If join.sh fails, do not upload.
- Write `specs/<id>-end.json` BEFORE running voice.py, so the card line lands in it.

## 2026-12-14: captions on, the music lifts at the app, nothing cut off (wins over the text and sound rules below)

Canberk: "something off with the audio, it's getting cut off. make sure it all sounds perfect", "we can
put captions, the subtitle, on whatever the person is saying", "when we show the app it's different tones,
more positive sounds, but we don't wanna show two polarities of negative and positive. holistic approach,
yet the solution is Ghost Light".

- **Captions on everything said**, word by word (`StoryCaptions`), except the hook line, which is already
  big on screen from frame 0. Over the app they sit above the phone. `"sub": false` is ignored now.
  Because the captions carry the words, a drawn beat needs no sign or label repeating what George says.
- **One piece of music, it lifts at the app.** The signature bed plays the same tune all the way; where
  the first `screens` scene starts, the same melody doubles an octave up on celesta and glockenspiel, a
  soft string chord rises under it and the keys open up (about half a bar, no switch). The story part is
  warm, never sad; the app part is brighter, never a jingle. The knock still lands on the card.
- **What was cutting off, fixed in the engine:**
  - the music stopped and restarted at the Ghost Light card (each part had its own bed). Now the parts
    render without music and `join.sh` lays one bed under the whole film, ducked under the voice, with
    a two-pass fixed-gain loudness and a 0.3 s fade at the very end.
  - `fit_take.py` cut the narration 0.15 s before the card line by word timings and chopped the story's
    last word when the read had no pause. It now cuts at the real pause it hears.
    `scripts/recut_take.py` repairs a film fitted the old way.
  - Kokoro chunks could start or stop on a loud sample: every chunk now eases in and out, and
    `scripts/ease_gaps.py` eases the edges of real pauses in older takes.
  - the tap clipped (peak above full scale) and the pop, punch and whoosh started on a hard edge: all four
    re-cut with soft edges and lower peaks.
- **Check before every upload:** `python3 scripts/check_audio.py out/<id>.mp4` must say OK (no sound that
  stops dead, no click, a fade at the end, no noise bed, -16 LUFS). If it says FIX, fix it, never upload.

## 2026-12-11: the sixteen bars design, every film; clean sound; almost no text (wins over everything below)

Canberk: "the background noises are terrible, inconsistent sounds", "follow the most viewed video, do that
design", "don't want too much text noise", "need the best of the best".

The numbers (Buffer, 2026-11-02 to 12-11, all channels): **sixteen bars** (2026-11-30) is the most viewed
film, 3,292 views (IG 1,595 with 17 saves, the most saves; TikTok 1,492; YouTube 205). Next: the tier list
2,443, types of actors 2,188 (the most likes, 210, and shares, 6). Everything from before 11-19 sat under 200.

**The design, every film (it replaces "rotate the look" and every format list below):**
- **Cut-paper collage, always.** Milo in his mustard scarf, the collage world, torn paper edges.
- **One real actor problem that gets worse in three drawn beats**, about 13 seconds: the hook (the
  situation), it gets worse, then the disaster with a physical gag (sixteen bars: the notice wants a
  monologue, he tips forty songs out of the tote, the sheet music buries his scarf). Broad and shareable,
  as in the 2026-11-26 block: something every actor has lived.
- **Then the fix, about 7 seconds of the real Ghost Light app** in his whole phone, one gliding finger.
- **Then the Ghost Light card**, "That's Ghost Light. Built by a working actor." About 23 seconds in all.
- **One voice**, George, in Milo's first person ("my tote has forty songs in it"), one flowing take.
- The ideas still change every day; the design does not.

**Text, almost none:**
- Frame 0: the hook, big, 8 words at most, one word in red. It is the cover.
- After that, at most one short line per drawn beat (4 words at most) or none. (Captions: see the
  2026-12-14 block, they are on now.) No counters, timers, stamps, sticky notes, scraps, labels, POV blocks or
  signs with words on them. If the picture tells it, no words.

**Sound, one family, enforced in code:**
- Music: one signature bed for every film (`make_music.py` ignores the spec's style; `MUSIC_ANY_STYLE=1`
  to override). Pitched instruments and a clean kick only: no hats, snares, vinyl, drones or risers.
- Effects: only `pop`, `punch`, `whoosh` and `cine/tap` play (`SFX_ALLOWED` in StoryVideo.tsx). Room tone,
  heartbeats, ticks, typing, boops, pings and stamps are silent even if a scene asks for them. Use few.
- Voice: Kokoro, cleaned in `kokoro_tts.py` (rumble cut, level evened, s sounds softened).

## 2026-11-26, night: drafts go to Buffer now, not TryPost (wins over every TryPost step below)

- Canberk does not want a monthly bill for posting. Drafts go to Buffer (free plan, 3 channels:
  TikTok, Instagram, YouTube, organization 6b088e9604b6403758c0a062).
- Buffer needs a public link to the video. `scripts/publish_media.sh out/<id>.mp4` pushes the film
  to the public `social-media` branch of this repo and prints a raw.githubusercontent.com link.
  Films older than 14 days are removed from that branch on each run.
- Then Buffer create_post with saveToDraft true, once per channel. Never schedule, never send.
  Canberk approves in Buffer.
- TryPost stays connected only for reading old numbers until it is cancelled.

## 2026-11-26, later: SHAREABLE, and never the same film twice (wins over everything below, including the formula just below)

Canberk: the ideas and the designs keep making "the same thing basically". People want to share and send
things to each other. Make it shareable, not something super specific.
- **The test for every idea: would an actor send this to an actor friend, or tag their scene partner, with
  "this is so us"?** If it only works for someone who needs one feature tonight, it is not the idea.
- **Broad, universal actor life first**: types of actors in every audition lobby, things only actors say,
  the stages of getting off book, what casting says vs what it means, every rehearsal ever, the actor
  friend who..., rating audition excuses, the callback group chat. Memes and POVs anyone in theatre gets in
  one second, funny first. No obscure play or character as the hook; a famous one (Juliet, Hamlet) is fine.
- **The app is the light touch at the end** (a few seconds, "...or just use Ghost Light"), not a tutorial.
  How-to films are at most 1 a week.
- **Captions invite sharing**: "send this to your scene partner", "tag the actor who does this", a question.
- **Never the same thing twice in a row**: rotate the FORMAT (POV, list "types of...", tier list, nature
  documentary, quiz, speedrun, fake text conversation, expectation vs reality) and the LOOK every film. No two
  films in a row share a format or a look; no format more than twice a week. Looks available now: collage,
  paper (the original ink drawings), noir, midnight, bold; doodle and manga get built next.
- The "two pillars" formula below is replaced by this: variety and shareability beat repeating a winner.

## 2026-11-26: the pattern in the winners, and the formula from here (wins over everything below)

30 days of numbers (Instagram views / saves; TikTok @ghostlight.app views):
- Winners: 1am off book (IG 1,540 / 21; TT 1,171), Dora "everyone brought Juliet" (1,425 / 16), inner
  monologue "whenever you're ready" (1,419 / 37), 112 pages (1,389 / 18; TT 742), reader on the train
  (1,263 / 11), Stop bringing Ophelia (1,197 / 11; TT 888), bus stop POV (TT 793).
- Losers: searched this week list (465), feature first hooks (Hold the Tape tab 153, Viola 147), generic
  "sides at noon" (137), AI actors (110 to 265), contemporary (117).
The pattern, all at once in every winner:
1. **A moment every actor has lived, with a clock or a crowd on it**: 1am before off book, 2:40 for a 3pm
   audition, the read-through of 112 pages, "whenever you're ready", the lobby of five Juliets.
2. **The hook is that moment, not the feature**: POV: ... / Stop bringing ... / a number. Never "Hold the Tape
   tab" or "Type Viola" as the opener.
3. **A concrete, named payoff**: a real piece and play (Orlando, Louisa in Schiller's Love and Intrigue, Dora
   in Shaw), or a real number (two scenes of 112 pages). Vague payoffs lose.
4. **Drawn story first, the real app second, about 25 to 35 seconds**; winners hold 10 to 13 seconds average.
5. **Saves come from a list in the caption** (the 3 questions, the 3 steps): keep a short numbered list.
Two pillars from here, weekly: 3 "last minute panic" films (POV: [time], [stake]) and 2 "Stop bringing X"
swaps (an overdone piece, then a real little used one that fits the same need), plus 1 format test (tier
list, nature documentary, speedrun) and 1 free slot. No data list posts, no feature first hooks.
Watch: the two collage films so far did 306 and 117 on Instagram (TikTok 793 for the bus stop). Too early to
call; if the next three collage films stay under 500 on Instagram while TikTok holds, tell Canberk.
Zero comments everywhere: end every caption with one short question actors want to answer ("What's your
overdone monologue?").

## 2026-11-24: no paper tear; real sound effects, not synthesised ones (wins over everything below)

Canberk: the paper tear and the whoosh "not good". The tear transition is retired (a spec that asks for
"tear" plays a hard cut). The whoosh, punch, riser and rip I synthesised from noise sound cheap. Replace them
with sounds generated by ElevenLabs Sound Effects (POST https://api.elevenlabs.io/v1/sound-generation,
ELEVENLABS_API_KEY, body {"text": ..., "duration_seconds": ..., "prompt_influence": 0.6}): a short, soft,
airy whoosh like a modern app ad transition (about 0.4s, not windy, not harsh), a tight bass punch (0.3s),
a clean riser (1.2s), a crisp UI pop and tap. Make 3 takes of each, listen to them by their waveform and
loudness (no clicks, no long tails), keep the best as public/sfx/whoosh.wav, punch.wav, riser.wav and commit
them. Keep every effect clearly under the voice. Until that is done, use whip and punch sparingly.

## 2026-11-23: the edit kit, catchy and modern (wins over everything below)

Canberk wants what people do on TikTok now: catchy, nice sounds and effects, transitions. Research said:
cut to the beat, something changes every 1 to 2 seconds, real transitions (whip, zoom punch, mask), sound
effects as punctuation (whoosh, pop, click), energetic voice, trending audio. Built into StoryVideo:
- **Transitions:** per scene `"in": "whip" | "punch" | "tear" | "cut" | "slide"`, or spec `"transition"` for
  all. whip = fast pan with motion blur and a whoosh; punch = hard cut punching in from 1.22x with a low
  thump; tear = the next scene tears up over the last with a paper rip (collage); cut = hard cut. Mix them:
  whip between places, punch on reveals and jokes, tear into the app half, cut on the beat. `slide` (the old
  slow pan) only when a scene needs to breathe.
- **New sounds** in public/sfx: whoosh, punch, riser (into the turn "So I opened Ghost Light"), rip; plus pop,
  boop, thud. Pops on words and taps, a riser before the turn. Always under the voice.
- **Pace:** nothing on screen stays still longer than about 1.5 seconds; split long beats into two scenes
  joined by a cut or punch. Scene changes land on a voice line start (they are fitted to the read).
- **Voice:** George faster and brighter, like telling a friend something great, still clean diction;
  [excited] or [playful] at a line start, short sentences.
- **Trending audio (Instagram):** when a reel would benefit, try search-instagram-audio-tool for a trending
  track and attach it to the Instagram draft with audio_volume about 12 and video_volume 100 (our mix stays
  on top). Note which track in the post notes.
- **Formats to make next (Canberk said yes to the brainstorm):** the monologue tier list, the nature
  documentary of the audition lobby, the speedrun (any%), then the dating profiles, guess the play in 3 words,
  things casting is tired of, a day in the life of the Juliet script, the horror trailer, app sound ASMR.
  All in the collage world with Milo, all ending on the real app and the Ghost Light card. Facts true.

## 2026-11-20, later: three new worlds, cut-paper collage first; the voice never says "POV" (wins over everything below)

Canberk saw three new concepts (reference/concepts/concepts.png and .html: A notebook doodle, B manga
panels, C cut-paper collage). "All three is good", and he really likes the cut-paper collage. A new concept
means new characters, new world and new drawing language, not a filter or a palette on the old drawings.
- **Cut-paper collage is built**: `"look": "collage"` plus src/collage.tsx (torn paper with soft shadows, no
  outlines, paper fibre, Archivo Black on torn cream cards, Caveat for handwritten scraps; CMilo, CPerson,
  CTitle, CNote, Place, CollageBg, CollageDefs) and a data driven `cutout` scene type for simple beats.
  Every film from now on is collage until the other two are built. New props for a film (a bus stop, a bed,
  a library desk) are new collage pieces made the same way: flat coloured paper shapes, filter "torn",
  never the outlined Ink drawings. Milo in paper: navy coat, mustard scarf, messy black hair, kraft tote.
  The `screens` scenes (real app screens in the phone) sit on the collage sheet as they are.
- People are real little paper bodies, never triangles (Canberk): neck, shoulders, two arms with hands,
  a dress or trousers, shoes, a hair style (long, bun, short, curly), poses (down, script, hip, wave), a
  slight idle sway and blink. Vary skin, hair and outfits across a crowd. Milo has arms too.
- Doodle (A) and manga (B) get built next and then each takes a series (one world per series).
- **"POV" is never spoken.** The hook on screen keeps "POV:", the voice starts after it ("you're the sixth
  Juliet today"). voice.py strips it from `say` as a safety net; write `say` without it anyway.

## 2026-11-20, afternoon: "sketch", a different way of drawing (wins over everything below)

Canberk on riso: "just different colors, not a different style of drawing." Right. The new style is
`"look": "sketch"`: graphite pencil on sketchbook paper. Every line is redrawn wobbly with a faint second
pass and pencil grain eaten into it, fills are pencil cross hatching, one red pencil accent. It changes the
line work itself, not the palette. Real app screens (`screens` scenes) never get the pencil filter, they stay
crisp at true size. Palette looks (riso, noir, midnight, bold) count as colour variations, not new styles;
a new STYLE must change how things are drawn (line, fill, texture, shapes).

## 2026-11-20: a new drawing style, "riso" (wins over everything below)

Canberk wants a new style for the next film. New look `"look": "riso"`: a two ink risograph print, riso
blue line work on cream stock, fluorescent pink as the second ink printed a few pixels off register (every
line carries a pink ghost), pink halftone dots, paper grain. Milo's design stays the same in every style.
The plan from here (Canberk agreed): one style per series so viewers recognise it from the first frame, plus
one test slot a week for a new style; a style that wins two weeks running gets its own series. A second
voice comes in as a CHARACTER talking back in short lines (the rival who always brings Juliet, Lily's
voice), never a second narrator; George stays Milo's inner voice.

## 2026-11-16, later: one brand, one actor, clickbait hooks (wins over everything below)

**Ghost Light is the only brand now (Canberk: "unified").** Never say or show "ActorRise" or
actorrise.com in a film, a caption, a title or a card. Every film closes on the Ghost Light card, every
caption says Ghost Light, "free on the App Store", "link in bio". Older blocks below that close some films
on ActorRise no longer apply.

**Milo, the actor in every drawn film.** One recurring drawn character so people follow a person, not a
format: Milo, a working actor in his late twenties, messy dark hair, a long mustard scarf, a tote bag
always overflowing with scripts. Same drawing every film (keep his design in one component and reuse it).
George is Milo's inner voice. Milo has running bits: the scarf gets caught on things, the tote bag spills,
he always ends up next to five Juliets. Other people around him stay simple outlines.

**Clickbait hooks, the way TikTok does it.** The first 1.5 seconds decide the reach. Every film opens with a
hook that is BOTH spoken first AND on screen as big bold text from frame 0 (it is also the cover frame):
- Calling out a mistake: "Stop bringing Juliet to auditions." "Casting is tired of this monologue."
- The secret: "The monologue nobody brings." "A 40 second comedic monologue nobody knows."
- POV: "POV: you're the sixth Juliet today." "POV: your reader is stuck on a train."
- Don't do X until: "Don't pick a Shakespeare monologue until you see this."
- The number: "Three weeks without saying a monologue out loud."
The payoff must be true: a real piece, a real feature, real counts. Never promise an outcome we can't
show (no "this books every time", no fake stats, no fake testimonials). Keep the whole film around 25s.

## 2026-11-16: no more AI actors; drawn + George is the format (wins over everything below)

Canberk, after two weeks of numbers: the AI generated actor films do not bring views, so they stop. No Omni
or Veo actors, no generated people on camera, for any feature. (Instagram, 30 days: the three drawn films
with George's voice did 1,422 / 1,414 / 1,259 views with 10 to 12 seconds average watch and 11 to 37 saves;
the AI actor films did 110 to 265 views, about 3 seconds average watch and almost no saves.)
Every film is the drawn paper world with George narrating: a relatable actor moment first (the Dora lobby,
the inner monologue at "whenever you're ready", the reader stuck on a train), then the real app in the drawn
phone. The "AI actors, always labelled" block below no longer applies; keep the AI VOICE label on posts.

## 2026-11-12: articulation is the key, and real screens are never zoomed (wins over everything below)

Canberk on the reader-on-the-train film ("good videos, really"), two fixes:

**The voice: articulation is the key in every video.**
- It stuttered "gggghost light". Cause: v3 at stability 0.0 ("Creative"). voice.py now uses 0.5 ("Natural")
  and LISTENS to every take (ElevenLabs speech to text): a stutter, a doubled word or a dropped word gets
  re-read, up to four times, best take kept. If the run prints "best take scored", listen and fix the line.
- One flowing telling, like someone telling a friend what happened, not a list of stops. Write the
  narration as connected sentences ("and", "so", "but", commas carry it on), not clipped fragments.
- One tag per line at most, at the start, and tags that move the same way (amused, then warmer), never a
  jolt like [panicking] then [conspiratorial] inside one line. No stacked exclamation marks.
- Endings drop. A sentence lands DOWN on its last word: "built by a working ac-tor." with the "tor"
  falling, not pitched up. End lines with a period, never "!" or "?", and give the closer its own short
  sentence: "[warmly] Ghost Light. Built by a working actor."
- Never open a line with "Ghost Light" straight after a tag; the hard G is where it stutters. Lead in
  with a word ("So you open Ghost Light.", "That's Ghost Light.") or let the end card carry the name.

**Real screens are never zoomed.** Scaling a screenshot broke the app's layout (blown up, cropped, the
bottom off the frame). The `screens` scene now keeps the screen at true size; the camera only glides the
phone up or down so the part that matters is in view, and `push` marks that spot with a soft spotlight and
an orange ring. Don't scale screenshots any other way either.
Later the same day: the phone in a `screens` scene is drawn WHOLE at true iPhone proportions (the screen is
exactly one screenshot tall, never a long phone with a dark band), lifted up into view; no glide, no `pan`
scrolling, no crop inside the app. The hand and the tap ring do the pointing. Capture screenshots at the
phone viewport (1170x2532), never full page.

## 2026-11-10, afternoon: the story + how-to, done right (wins over everything below)

Canberk on the first story + how-to film:
- **Name things.** It said "a skull" instead of Hamlet. Never describe a famous play or character by a
  prop or an image; say the name (Hamlet, Lady Macbeth, Ophelia). Read every narration line out loud in
  your head and ask: would an actor know exactly what this means?
- **Music: `"music": {"style": "beat"}`** for drawn and story + how-to films: an upbeat pop beat from the
  first second (kick, claps, hats, bass, plucks, a marimba hook). No more ambient beds (`bed`, `wood`,
  `pulse` felt "too cloudy"). It ducks under the voice and lands on the Ghost Light knock.
- **One voice: George**, the Dora voice, for the whole film, story and how-to. No second voice.
- **The how-to half is animated, inside the same drawn world** (not a raw screen recording cut on):
  StoryVideo `screens` scenes show REAL Ghost Light screenshots (captured with the recorder from the
  web preview, dark theme) in the drawn phone: each shot slides in, the camera pushes toward what
  matters, a drawn finger taps with an orange ripple. Shot and tap `at` values are scene-local frames
  (the first scene of a film also counts the preroll). Write one short headline per screens scene
  ("Tap Search.", "Say it your way."). Real screens only, never mocked.
- **The ending is the sharp Ghost Light card** (the ReelVideo end beat: dark, icon, "Ghost Light",
  App Store), line "Built by a working actor." Render it as its own one-beat ReelVideo spec with
  `"music": {"style": "beat"}` (just the knock and the bright notes) and join it after the story with
  scripts/join.sh. Not the drawn ticket ending.

## 2026-11-10: the Dora format, story then how-to (wins over everything below)

Canberk: the self tape example film (Callboard, generated actress, the intro) was bad: never make that
kind again (no generated walkthrough actors, no Callboard/"tape due" intros). The film that worked best is
the drawn Dora one ("Five actors in the lobby. Every single one brought Juliet... Up comes Dora"). So:
- **Main format: STORY + HOW-TO, about 30 seconds.** Part 1, about 15s: a drawn story in the Dora style
  (a funny, specific actor problem, new drawings, George narrating with acted tags). Part 2, about 15s: a
  real Ghost Light walkthrough recorded from the app (dark theme, frame "full", zooms on what matters),
  with the second voice (Liam, voice "explainer") saying exactly what to tap: "In Ghost Light, tap
  Search, type what you need, pick one, read it." Then the Ghost Light end card (Earnest ending).
  Render each part with render.sh (only part 2 has the end card), then scripts/join.sh out/<id>.mp4
  part1.mp4 part2.mp4. Voice lines can carry "voice": "explainer" so George and Liam trade lines.
- **George is the narrator again** (the Dora voice); Liam is the second voice. voice.py does both.
- **Safe zones:** nothing important in the top 250px (status bar, account name, Reels/For You header),
  the bottom 420px (caption, music, buttons) or the right 150px from y 900 down (like/comment column).
  Run scripts/safezone.sh out/<id>.mp4 <times> and look at it before uploading; fix anything red.
- At most 3 short captions on screen at once; the hook is the drawn story's first line, never a card.

## 2026-11-09, evening: one take, a clean mix, Ghost Light closes (wins over everything below)

Canberk on the off-book drawn film: the narration lost its flow and energy, the music and effects sat on
the voice, and it closed on ActorRise though the feature is Ghost Light's.
- **Narration is one take.** voice.py now voices all of a drawn film's lines in ONE request, so the read
  keeps its pace and energy, then splits the word timings back per line and fits each scene to its line
  (write one line per scene, the last line over the end card). Lines run straight into each other: no
  gaps of seconds between them.
- **Keep the energy up to the end.** Tags that lift: [playful], [conspiratorial], [excited], [delighted],
  [upbeat], [mischievously]. Use [sighs], [whispers], [deadpan] only briefly and early. The last line is
  always [upbeat], never [warmly] or [softly].
- **The voice sits on top.** The music bed ducks to about a third under the narration and comes back in
  the gaps; sound effects play at 60 percent and half that while the narrator speaks (StoryVideo DUCK and
  SFX_GAIN). Keep the bed `volume` about 0.14.
- **The end card says Ghost Light** (brand "Ghost Light", action "Free on the App Store") and so does the
  spoken last line, for anything the iPhone app does. ActorRise only for actorrise.com-only features.

## 2026-11-08: drawn films win, silent films step back (wins over everything below)

Canberk, after week one's numbers: the drawn films do fine, the tram and silent one-shot films don't.
- **Mix per week:** 3 drawn, 1 scene partner, 1 walkthrough or Tape room (the AI actor is fine), 1
  wildcard, at most 1 silent real one-shot (and only with a problem-first hook, never mood alone).
- **Drawn films have captions:** word by word narration captions are on by default (StoryVideo
  StoryCaptions: a dark bar near the bottom, the spoken word in orange, hidden on the end card). Set
  `"voice": {"subtitles": false}` only if a scene's own words would clash.
- **The narrator is Liam** (ElevenLabs TX3LPaxmHKxFdv7VOQHJ, energetic young American), Canberk's pick from
  samples/voices/ on 2026-11-09. voice.py uses him as "narrator" by default; George is retired. Still acted
  with v3 tags on every line.
- **House font everywhere, marker look included** (Montserrat removed from the marker look).

## 2026-11-06, 13:25: Tape room films are one continuous take (wins over everything below)

Canberk on the actor-in-the-app film: "it looks amazing". Next version: no playback/recap scene after
"cut"; the film stays one continuous take in the Tape room. He is building two things in Ghost Light
itself: the prompter highlights each word as the actor says it, and on "cut" the take shrinks like an
iPhone screenshot and flies into Tapes at the bottom right. When those ship (OTA), re-record the Tape
room film with them; until then do not fake either in the edit.

## 2026-11-06, 12:50: AI actors for feature demos, always labelled (wins over everything below)

Canberk approved a generated actor for the Tape room film ("that guy is perfect"). This replaces "no AI
people" for feature demos only:
- Generate with `scripts/omni.py` (Gemini Omni). The person is ordinary looking, natural, a real working
  actor at home, never model handsome. Speech natural and a little messy ("uhh... cut! yeah that didn't
  feel like it, let's go again").
- Check the voice is the same person all the way through; the first word sometimes comes out in another
  voice: patch it from a later line of his.
- **Disclosure, every time:** the AI label on each platform (Instagram is_ai_generated, TikTok is_aigc,
  YouTube is_ai_generated) AND a plain line in the caption: "The actor is AI generated."
- Show him inside the real app when the feature has a camera: FAKE_CAM = the generated clip, the scripted
  ear timed to his words, so the Tape room's own interface (script, REC, playback) frames him.

## 2026-11-06, 11:20: one text layer at a time (wins over everything below)

Canberk on the hands-free remake: "too much caption", the voice-over subtitles and the app's own
script text sat on top of each other. When the app shows text (a script, a monologue, a scene page),
NO voice-over subtitles and no extra captions over it: `"voice": {"subtitles": false}` for those
lines, or end the subtitles before the screen beat. At most a single big cue word (ACTION, CUT) away
from the app's text. Subtitles only over footage or cards that carry no text of their own.

## 2026-11-06, 01:00: say what the feature IS (wins over everything below)

Canberk on the Tape room remake: music, sound effects and the ending are perfect. The message was wrong.
- **Lead with the feature's plain job, never an edge case.** The Tape room is "self-tape hands free:
  say action, it rolls; say cut, it stops and plays the take back". The cut-inside-the-monologue trick is
  a detail for the App Store page, not the hook. Before writing any film, write the feature in one
  sentence a tired actor gets in two seconds, and make the film show exactly that.
- **Tape room film shape:** hook card (the problem: nobody to hit record) → the app's camera full frame
  with an actor in it → "Action!" → he performs two short lines → "Oof. Okay... cut." → it stops and
  the take plays straight back → one short narrator line → the Earnest ending.
- **People in footage:** a different person every film, someone who reads as an actor performing (an
  expressive man or woman mid-speech at home), never the same clip twice. Keep the voice lines short so
  lip movement and words never visibly fight.
- **Layout:** one idea per moment, big readable cue words (ACTION, CUT) in the house font, nothing
  crowding the app.

## 2026-11-05, evening: quiet music under everything, feature demos show the feature working

Canberk on the Tape room film: "beautiful ending and sounds", loved the guy doing the product, but
wanted a real demonstration, and: "without music it sounds really creepy."
- **Every film gets a very subtle background bed, drawn films too.** `"music": {"style": "bed"}`
  (soft held strings and a warm Rhodes, slow bright chords, no drums, no melody, nothing catchy),
  `volume` about 0.14 under a voice, 0.2 without. It still lands on the Earnest ending (woodblock
  knock, two kalimba notes, marimba chord). This replaces "no music bed" for drawn films. Real
  one-shot films may keep `pulse` if it is not sparse enough to feel empty; when in doubt, `bed`.
- **Feature demos show the feature actually working**, in one continuous take, not stock footage
  around a glimpse. If the feature is voice driven, say the cues in the voice-over (a second voice
  for the actor, e.g. Will, the narrator George for the explanation) and let the app react on screen.
  The Ghost Light web preview has a scripted ear (`{"say": "..."}` flow step) so the Tape room
  rolls on "action", keeps rolling on a "cut" in the script and stops on a lone "cut".
- **App footage fills the frame**: screen beat `"frame": "full"` (full height, blurred edges, no
  bezel) when a person is in the camera; a `focus` event pushes in on the line that matters.
  Real-looking camera: `FAKE_CAM=<file.y4m>` on the recorder, stock footage only.
- Captions on screen are the voice-over's word by word subtitles; keep them short and spoken.

## 2026-11-04, 15:25: silent films sound good, every video is sharp

- **Silent one-shot films:** `pulse` bed (volume about 0.4) and the Earnest ending, nothing else. No
  `chime`, no `tick`, no extra sound effects on the shot. The old loud end chime is gone for good.
- **End card line:** "For when everyone else has gone home." (Canberk liked it; the ghost light idea.)
- **Quality:** render.sh now uploads ~12 Mbps H.264 High with 256k audio, and pexels.py never takes a
  file narrower than 1080 when a bigger one exists. If the best file of a clip is under 1080 wide,
  pick another clip: upscaled footage looks soft after Instagram's own re-encode.
- **No black bars** still applies: check the first and last frames of every render are full bleed.

## 2026-11-04, 13:53: app recordings look like the phone, mostly dark

Canberk on the comedic walkthrough: "beautifully designed", but two web artefacts gave it away: a
square box behind the lamp logo (react-native-web drew its glow as a box-shadow) and a rectangle around
the typed words (the browser's focus outline). The recorder now hides both on every recording. Check the
first frames of every app recording for anything a real iPhone would not show (focus rings, scrollbars,
hover states, square shadows) before using it.
- **Ghost Light records in its dark theme by default** (the dark stage is the brand). About one
  walkthrough in three can be light for variety: `SCHEME=light` on the recorder. Pick the frame's look
  to match (dark app inside a dark or paper frame both work).

## 2026-11-04, 13:48: the Earnest ending is THE ending (wins over everything below)

Canberk on the re-rendered Earnest: "beautiful ending, I love it, keep that." Every film from now on:
- **Sound:** the `wood` bed (marimba, kalimba, woodblock) under walkthroughs, scene reads and drawn
  films, quiet (`volume` about 0.16 under a voice, 0.25 without). Real one-shot films keep `pulse`.
- **Ending:** snap end card, `seconds` 1.8, `beats` [0, 0.55, 1.1], `sfx` []. Hard cut in; the woodblock
  knock lands with the Ghost Light icon, a kalimba note with the line, another with the App Store button,
  the marimba chord rings, the video stops. No fade, no riser, no extra chime. make_music.py does this
  for `wood` and `pulse` automatically.

## 2026-11-04, 11:10: acted voices, no black bars (wins over everything below)

- **Every voice-over is acted, never monotone** (Canberk: "very important"). Voices run on ElevenLabs
  `eleven_v3`, which performs audio tags. Each voiced line gets a `say` field: the same words with tags
  for the feeling, e.g. `"say": "[wry] Five actors in the lobby. [sighs] Every single one brought Juliet."`.
  `text` stays clean for the screen. Pick tones that fit the moment and vary them line to line: [warmly],
  [amused], [conspiratorial], [delighted], [teasing], [whispers], [excited], [sighs], [laughs softly].
  The scene partner acts the character (Algernon teasing, a Chekhov sister weary). No line without a tag.
- **No black bars, ever.** Every frame is full bleed 1080x1920. No letterbox (removed from the cinema
  look), no footage scaled to fit with bars above and below: cover the frame. Instagram and TikTok show
  the full frame when a video is opened, so bars that hide in the grid crop show up there.

## 2026-11-04, late morning: wooden sounds and a sharp Ghost Light close (wins over everything below)

Canberk, on the comedic nine seconds walkthrough:
- **Music is wooden and organic.** Walkthroughs use `"music": {"style": "wood", "drop": "end"}` (marimba,
  kalimba, woodblock); real films keep `pulse`. No pizzicato, sunny, festive or build beds unless he asks.
- **Walkthroughs: no "Real app. No cuts." caption.** Let the phone fill the frame and zoom into it; never
  crop the top of the phone. Put the hook on the title card, with the key word in the accent colour.
- **The end lands and stops.** Snap end, about 1.8s: the Ghost Light icon on the drop, line and App Store
  on the next two beats, then the video ends. No fade out, no tail.

## 2026-11-05, small hours: the tram film is the reference (wins over everything below)

Canberk approved the tram film ("it was perfect, same vibe for that type") and gave notes on the others:
- **Real films: the tram woman film is the reference.** One everyday moment, one unbroken shot, three
  short lines, pulse sound, crisp Ghost Light close. Match its pace and restraint.
- **Drawn films: the voice-over runs through the whole film.** A real narration script, about 45 to 60
  words for a 20 second film, one line flowing into the next with almost no gaps. Never read a scene
  title, a heading or the text already on screen; tell the little story. voice.py warns when the
  narration covers less than 60 percent of the film; treat that warning as a failure and rewrite.
- **One font, the house font.** Playfair (and Playfair italic) everywhere: titles, subtitles, labels,
  the drawn films' notes and phones. No Montserrat, no typewriter, no caps looks. Every look uses it.
- **Scene reads:** the play's name sits above the script page as its own heading, not inside the
  card. The scene ends about 0.6s after the last line (voice.py sets the beat's length), then a hard
  cut to the end card. No rising sound before the ending (riser and crash only exist in `build`).
- **Rotate the features.** The monologue finder is fine, but no more than about once a week. Check the
  last runs in the Callboard log and pick a different feature: scene partner, bring your sides, run
  lines, memorise, the nightly speech, auditions board.

## 2026-11-04, late: real films are American ads (wins over everything below)

Canberk: "live action ones are like advertisements, think American advertisements." Real one-shot
films are cut like a polished US brand spot (Apple, Google, Nike style): one clear human moment,
warm and confident, three short punchy lines at most, the product as the answer, a crisp brand
close. No arty melancholy, no slow drift: it should feel like a 15 second ad that could air on TV.
Sound: the `pulse` style (a soft low thum like a heartbeat plus sparse natural pin/pon notes),
Canberk approved it. Not the `felt` piano (too melodic, like the intro of a song). No voice, no hiss.
`"music": {"style": "pulse"}` on every real film.

## 2026-11-04, night: who speaks, what you hear, who sees it first (wins over everything below)

Canberk watched the voiced films: the voice did not work on a one-shot film. So:
- **Voice-over belongs to the drawn films** (longer, story driven): a narrator (George) and, in
  scene films, the partner (Lily) reading the other character. Drawn films get voice plus the
  playful sounds (ping, tap, pop), no music bed.
- **Real one-shot films are silent movies.** No voice-over, no narration, no room-tone hiss or
  white noise. Under the shot: the `felt` music style, a soft solo piano like a silent film's
  accompanist, resolving on the end card. `"music": {"style": "felt"}`.
- **Nothing goes to Approvals until Canberk has watched it.** Runs upload to TryPost as DRAFTS
  (status "draft"), send him the mp4, and stop. He says go in the Content Studio and it is queued.

## 2026-11-04, scene reads and the ending (wins over everything below)

Canberk, after the Earnest scene read: "first scene is really good", the ending "can be much much better".
- **Scene beats name the characters.** Set `"names": {"PARTNER": "ALGERNON", "YOU": "JACK"}`: the partner's
  name carries a small sharp AI mark (SCENE PARTNER the first time, AI after), YOU is said once next to the
  actor's character, never "your line" over and over.
- **The cue line arrives word by word**, underlined as it comes, never the whole line at once.
- **No fade out endings, no added end sound.** End beat `"snap": true`, `"sfx": []`, `seconds` about 3. The
  music bed already builds and drops on the end card's first frame: hard cut, Ghost Light icon and name land
  on that drop, the line and App Store button on the next two beats (`"beats"`, default [0, 0.55, 1.1]).
  The music is the effect; nothing is laid on top of it.

## 2026-11-04, voices and scenes (wins over everything below)

Canberk bought the ElevenLabs Starter plan (commercial use). Build every film to use it:
- **Voiceover with word by word subtitles.** Spec `"voice": {"lines": [{"text": "...", "at": 0.4}]}`;
  `scripts/voice.py` (run by render.sh) voices each line with ElevenLabs (narrator George by default)
  and fills in the word timings, and the subtitles light up word by word in the day's look, above
  the bottom quarter. Short lines, spoken like an actor talking to an actor. Not every film needs a
  narrator: a silent real film with one line can be stronger. Roughly half the films voiced.
- **The scene partner, heard.** Beat `{"kind": "scene", "play": "...", "lines": [{"who": "PARTNER", "text": "..."}, {"who": "YOU", "text": "..."}]}`:
  a script page where the partner's lines light up as the voice (Lily) reads them and YOUR line is
  underlined as the cue. Public domain plays only (Earnest, Hamlet, Chekhov, Ibsen, Shaw...). Close on Ghost Light.
- **Sound effects from ElevenLabs** when a film needs a sound we do not have: `scripts/eleven.py sfx`
  (add the description to its list), then use it as a cue. Keep the ending light and short.
- **Real films beyond theatres.** Pexels has far more home footage than stage footage: someone on a
  couch checking their phone and putting it face down, pacing a kitchen with pages, at a window at
  night waiting, on the floor of a small flat with a script on their knees, on a bus or train
  reading. Same rules: one continuous shot, wide or medium wide, no closeups, the brand closes it.
- No AI-generated people, ever. AI video only for shots with no people (a phone lighting up on a
  table, two mugs, an empty chair), and only through an API we have.

## 2026-11-03, night: the ending sound (wins over everything below)

Canberk, after the cinema re-render of curtain at seven: "quieter chime please, very like faster,
maybe like a tap sound, not that crazy of a chime."
- The end card lands on one small, quick sound, not the full `chime`. Use `tap` (or `plink`) at
  vol 0.25 to 0.35, right as the icon settles (about 0.5s into the end beat). Short and soft.
- `chime` only if a film truly needs it, and then quiet (vol 0.3 or less). Never the loud bell.
- The cinema look (letterboxed, small subtitle lines under the action) is the one he likes for
  real films; text never sits on an actor's head.

## 2026-11-03, evening (wins over everything below)

Canberk, after the curtain film: "it's good, we need more like that."
- **More real one-shot films.** Next idea to film: the empty chair story from the drawn films, as
  live action. A wide shot from the house, someone alone on the stage, waiting for their partner
  who has not come. Same rules as Real films below: one shot, wide, no closeups, lines over it.
- **Endings are happy, not dark.** Close on one bright chime (sfx `chime`, a single bell ping
  with a fifth after it, about 0.9s into the end beat), not the low piano and timpani `reveal`.
  The end card can stay on the dark stage, but the sound lifts.
- **Drawn films: sound effects, not music.** Little to no music bed. Ping, pong, toing, boing,
  clicks, taps, pops on every move, so the drawing feels alive. Add those sounds to
  `public/sfx` when a drawn film needs one that does not exist.

## 2026-11-03, evening (wins over everything below)

- The real one-shot film worked. Make more like it: a wide shot from the audience, someone alone
  on a stage or in a rehearsal room, waiting for a partner who does not come, running lines to an
  empty chair, checking the time. The same moments as the drawn films, as live action.
- Real films use the **cinema** look by default (Canberk liked it on "from the house" and rejected
  "curtain at seven" for the midnight font). Rotate looks mainly across drawn films.
- Endings are happy, not dark: the end card lands with the bright `chime` (celesta and glockenspiel,
  the default now). Use `reveal` (the deep piano hit) only if a film truly needs weight.
- Drawn films: sound effects, not music. Playful and alive: `ping`, `pong`, `toing`, `plink`,
  `click`, `tap` (public/sfx/cine) plus the existing boops and pops, each on a real action
  (a note lands, a tap, a page flips, an idea arrives). No music bed in drawn films unless one
  moment truly needs it, and then quiet.

## 2026-11-03, looks (wins over everything below)

Canberk: "like ElevenLabs or a startup: different styles, different captions, different colours,
not just what I said." So every video picks a **look** (reel spec `"look"`): paper, noir, mono,
bold, marker, cinema, midnight (see LOOKS in `src/ReelVideo.tsx`: colours, serif or sans, caps,
how words arrive, how the key word is marked). Never the same look two days running, and not the
same look as the last video of the same kind. Captions on the posts vary too: a question one day, a
one-liner the next, a short list another. Drawn films can vary their palette the same way (ink
colour, paper tone, accent). The Ghost Light icon and name on the end card stay the same; everything
around them can change. Add new looks when a video needs one that does not exist.

## 2026-11-03, later (wins over the block below)

Two kinds of film, alternating, plus the occasional walkthrough:

**1. Drawn films (hand drawn, animated, the paper and ink world).**
- About the product and what it lets an actor do: bring your sides, rehearse a scene with the
  reader, find the piece by describing it, run lines, the nightly speech. Told as a little story.
- Always new drawings. Never reuse an image or a scene from an earlier film: no more actor at a
  pin board, no more night window, no more stack of books, unless the drawing is genuinely new.
  Every drawn film adds at least one new scene type to `src/StoryVideo.tsx` (or a new drawn
  component) and records its motifs in the log notes as `motifs=a,b,c`; before drawing, read the
  last 30 days of motifs and pick different ones.
- Show the app very little. The drawings are the point: people should be curious enough to go and
  look. At most a glimpse of a drawn screen, never a tour.

**2. Real films (live footage, one continuous scene).**
- ONE unbroken shot, about 10 seconds (8 to 14). No cuts, no closeups (closeups read as AI). Wide,
  from the audience: the camera sits in the house seats looking at the stage.
- Example: an actor on a chair on an empty stage, script in hand, checking the time; an empty chair
  facing them. Two or three short lines of text arrive over that same shot (broll beat `lines`), then
  the slow Ghost Light ending dissolves in. Nothing else.
- Build it as exactly two beats: one `broll` beat with `lines` (and `push` 0.03 to 0.06), then the
  `end` beat (`"bg": "ink"`, `"store": true`). Keep the footage's room sound low (`sound` 0.3) if it has any.
- Pexels searches that fit: "empty theater stage chair", "actor waiting stage", "theater rehearsal
  wide", "audience view stage". Reject a clip that cuts inside itself, is a closeup, or looks generated.

**3. Walkthroughs (now and then).** Only from the real Ghost Light app (`ghostlight-web/serve.sh`,
then the recorder with `APP=ghostlight`), never actorrise.com on a phone, which looks wrong.

## 2026-11-03

- Three engines, rotate them. Never the same engine two days running.
  1. **Cinematic** (the main one): one meaningful real life scene from stock footage, like a short
     film or an Apple / Anthropic ad. An actor waiting in an empty rehearsal room for a partner who
     is not coming. Lips moving over a script on a night train. Hands shaking outside an audition door.
     Very few words on screen, big and clean. The brand arrives at the end as the answer, and is
     the only place the product appears. No app walkthrough, no UI. 12 to 20 seconds.
  2. **Walkthrough**: the real app doing the thing, recorded live, with a hook and zooms. Ghost
     Light screens are recorded from the real app run as a web page (see below); web only features from
     actorrise.com.
  3. **Drawn**: the paper and ink story world, for comedy and for moments footage cannot show.
- Which brand closes which film: most films close on **Ghost Light** with the App Store button
  (end beat `"store": true`). Ghost Light has search, a scene partner and bring your sides too, so
  rehearsal moments can close on it. Close on ActorRise (actorrise.com) only when the film is about a
  web only part (auditions board, classes, Green Room).
- The ending is slow and gradual (Canberk, 2026-11-03): the last shot dissolves into a dark stage
  with the ghost light glow, the icon settles, then the name, the line, the App Store button, one
  after another. Give the end beat 3.5 to 4 seconds. Dark (`"bg": "ink"`) after footage, paper after drawn films.
- Ghost Light screens come from the real app: `ghostlight-web/serve.sh` builds it as a web page
  from a fresh copy plus `web-preview.patch`, then `BASE_URL=http://127.0.0.1:8099 APP=ghostlight`
  with the recorder. Never push anything to the ghostlight repo.
- Mix: cinematic films like the empty chair one are welcome, not every day.
- Sound: few sound effects, heavy and exactly on the cut (public/sfx/cine: impact when the line
  lands, reveal under the brand, switch for lights up, tick for waiting, heartbeat for nerves, room
  tone under silence). Footage keeps its own room sound low when it has some. Music is optional and
  quiet in cinematic films; silence plus one hit beats a busy bed. No whooshes, no pencil scratch spam.
- Text: speaks as the brand, never as the person in the footage. Nobody in stock footage is a user
  or says anything.
