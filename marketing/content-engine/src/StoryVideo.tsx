import React from "react";
import {
  AbsoluteFill,
  Audio,
  Img,
  Sequence,
  interpolate,
  spring,
  staticFile,
  useCurrentFrame,
  useVideoConfig,
  Easing,
  Freeze,
} from "remotion";
import { evolvePath } from "@remotion/paths";
import { loadFont } from "@remotion/fonts";
import { CollageDefs, CollageBg, CMilo, CPerson, CTitle, CNote, CHook, CHeart, Place, P as CP, ease as cease } from "./collage";

export const FPS = 30;
const T = 22; // frames per camera move
// The first scene starts this many frames in, so frame 0 (the feed thumbnail and the
// first thing a scroller sees) already shows drawing instead of empty paper.
const PREROLL = 62;

// Anthropic-style warm paper + ink, Ghost Light orange as the only accent.
const C_PAPER = {
  paper: "#f2ece0",
  ink: "#211a15",
  inkSoft: "rgba(33,26,21,0.55)",
  orange: "#e8792b",
  stage: "#120b07",
  stageInk: "#efe6d8",
};
// The palette is mutable so a spec's look can restyle the whole sheet (set in StoryVideo).
const C = { ...C_PAPER };
/** Drawn looks. paper: warm paper, serif, orange italic key word. marker: off white, black sans,
 * a yellow highlighter swipe behind the key word (same idea as the reel's marker look). */
export type StoryLook = "paper" | "marker" | "midnight" | "bold" | "noir" | "riso" | "sketch" | "collage";
const HL = "#ffe15a";
// Fills for drawn shapes and pages; the look sets them (dark shapes on the midnight sheet).
let PAPER_FILL = "#f8f4ec";
let PAGE = "#ffffff";
let LOOK: StoryLook = "paper";
/** The dark sheets (midnight, noir): drawn shapes get dark fills and the ink is light. */
const DARK = () => LOOK === "midnight" || LOOK === "noir";
const F_PAPER = { serif: "Playfair", serifI: "PlayfairItalic", type: "CourierPrime", sans: "Montserrat" };
const F = { ...F_PAPER };
const applyLook = (look: StoryLook) => {
  LOOK = look;
  Object.assign(C, C_PAPER, look === "marker" ? { paper: "#f7f5f0", ink: "#141414", inkSoft: "rgba(20,20,20,0.55)" }
    // midnight (2026-11-17): the reel's midnight look for drawn films. Deep blue black sheet, cream ink, warm amber key word.
    : look === "midnight" ? { paper: "#0d1020", ink: "#f3efe6", inkSoft: "rgba(243,239,230,0.55)", orange: "#f2b75b" }
    // bold (2026-11-22): the reel's bold look for drawn films. Orange field, near black ink, the key word in white.
    : look === "bold" ? { paper: "#e8792b", ink: "#15100c", inkSoft: "rgba(21,16,12,0.6)", orange: "#ffffff" }
    // noir (2026-11-23): lights off. Warm near black sheet, cream ink, the brand orange as the only colour.
    : look === "noir" ? { paper: "#0d0b09", ink: "#f1ece2", inkSoft: "rgba(241,236,226,0.5)", orange: "#f08a3c" }
    // riso (2026-11-20, Canberk asked for a new style): a two ink risograph print. Riso blue line work on
    // cream stock, fluorescent pink as the second ink, printed a few pixels off register, halftone dots, grain.
    // sketch (2026-11-20): a different way of DRAWING, not a palette. Graphite pencil on sketchbook paper:
    // every line is redrawn wobbly and doubled like a quick pencil sketch, the fills go soft, one red pencil.
    // collage (2026-11-20): the cut-paper world (src/collage.tsx). Teal paper sheet, cream type, red accent.
    : look === "collage" ? { paper: "#1f5c5a", ink: "#f3ead8", inkSoft: "rgba(243,234,216,0.6)", orange: "#e8792b" }
    : look === "sketch" ? { paper: "#f3f0e8", ink: "#3b3a38", inkSoft: "rgba(59,58,56,0.5)", orange: "#d8452b" }
    : look === "riso" ? { paper: "#f2ead9", ink: "#2340a0", inkSoft: "rgba(35,64,160,0.55)", orange: "#ff3d7f" } : {});
  PAPER_FILL = look === "midnight" ? "#1a2038" : look === "noir" ? "#1c1916" : look === "riso" ? "#f6efe0" : look === "sketch" ? "url(#hatch)" : look === "collage" ? "#f3ead8" : "#f8f4ec";
  PAGE = look === "midnight" ? "#262d4a" : look === "noir" ? "#27231f" : look === "riso" ? "#fbf6ea" : "#ffffff";
  Object.assign(F, F_PAPER, {});
};
loadFont({ family: F.serif, url: staticFile("fonts/playfair.woff2"), weight: "600" });
loadFont({ family: F.serifI, url: staticFile("fonts/playfair-italic.woff2"), weight: "400", style: "italic" });
// House font everywhere (Canberk, 2026-11-04): the typewriter and sans families both load Playfair now.
loadFont({ family: F.type, url: staticFile("fonts/playfair-italic.woff2"), weight: "400", style: "italic" });
loadFont({ family: F.sans, url: staticFile("fonts/playfair.woff2"), weight: "600" });

// ---------- spec ----------
type Night = { type: "night"; seconds: number; time: string; cue: string };
type Books = { type: "books"; seconds: number; line1: string; line2: string; accent: string };
type Phone = {
  type: "phone";
  seconds: number;
  mode?: "search" | "read";
  line: string;
  accent: string;
  cue?: string;
  query?: string;
  chips?: string[];
  resultsCue?: string;
  results?: { character: string; source: string; meta: string; quote: string }[];
  read?: { tag: string; title: string; titleItalic: string; meta: string; text: string; mark?: number; note?: string };
  /** optional tap: local frame and screen point in video pixels */
  tap?: { at: number; x: number; y: number };
};
type Stage = { type: "stage"; seconds: number; time: string; cue: string; quote: string; accent: string };
type End = { type: "end"; seconds: number; brand: string; tagline: string; action: string; kicker?: string };
/** An email lands: card draws on, header rows appear, the body types in, one phrase gets underlined. */
type Email = {
  type: "email";
  seconds: number;
  line: string;
  accent: string;
  from: string;
  subject: string;
  body: string; // lines split by \n
  mark?: string; // phrase in the body to underline in orange
  cue?: string;
};
/** A waiting room full of identical Juliets, all holding the same page, all mouthing the same line. */
type Lobby = { type: "lobby"; seconds: number; line: string; accent: string; cue?: string; page: string; bubble: string; sign?: string; count?: number };
/** The panel from the actor's side: three tired faces, then one line lands and they wake up. */
type Panel = { type: "panel"; seconds: number; line: string; accent: string; cue?: string; quote: string; wakeAt?: number };
/** Real Ghost Light screenshots inside the drawn phone (Canberk, 2026-11-10: the how-to half should be
 *  animated, with better transitions): each shot slides in, the camera pushes toward what matters, a
 *  drawn finger taps with a ripple. Screens are real captures from the app, never mocked. */
type Screens = {
  type: "screens";
  seconds: number;
  line: string;
  accent: string;
  shots: { src: string; at: number; tap?: { x: number; y: number; at: number; hold?: number }; push?: { x: number; y: number; scale?: number; from?: number };
    /** move the shot up inside the phone by this share of its height, [from, to], so a low part (the tab bar) reaches the safe area */
    pan?: [number, number];
    /** cross fade in instead of sliding in (a shot that changes while the phone turns) */
    fade?: boolean;
    /** a drawn sticky note stuck on the phone (shares of the screen), from the story's own world: it sits over a part of the
     *  real screen that may not be filmed (a line of an in-copyright play in Tonight's speech). Never a fake screen. */
    note?: { x: number; y: number; w: number; h: number; text: string; rot?: number } }[];
  /** the drawn phone turns on its side at this scene frame (0 = it is already sideways), the way the actor turns it for casting */
  turn?: number;
  /** big spoken cue words under the sideways phone: what the actor says ("action", "cut") */
  cues?: { text: string; at: number; until?: number }[];
};
export type StoryScene = Screens | Night | Books | Thinking | Email | Phone | Notify | Stage | Lobby | Panel | Inbox | Bring | Runs | Kitchen | BookMode | Ten | Callback | Folder | Floor | Ready | Spiral | Rewind | Cafe | Train | Chair | Hall | Fumble | Gone | Thud | Dry | Scatter | Tally | Snap | Fresh | Notice | Tower | Buried | Cards | OneAm | Peeks | Pillow | SelfTape | Ophelias | Cutout | BusStop | LibDesk | Sofa | Scroll | Piano | Tier | Types | Says | Wild | Stages | Chat | Under | Opening | Speedrun | Quiz | Swipe | Casting | Trailer | Roll | Cue | Whisper | Dinner | Spotlight | Carol | Places | Wrapped | Tech | Rate | Holiday | Juggle | Duel | Strike | FreezeS | Resolve | Blank | Closing | HaveFun | Habitat | LateText | QuickChange | FirstBack | Flood | End;
/** Music bed made by scripts/make_music.py into public/music/<id>.wav (render.sh runs it). */
export type StoryMusic = { style: "sunny" | "pizzicato" | "build" | "festive" | "bed" | "wood" | "beat" | "pulse"; drop?: string | number; volume?: number; seed?: string };
/** Narration (scripts/voice.py fills audio + words); `at` is seconds from the start of the video. */
export type StoryVoice = { lines: { text: string; at: number; sub?: boolean; audio?: string; dur?: number; words?: { w: string; s: number; e: number }[] }[]; volume?: number; subtitles?: boolean; take?: string; take_at?: number; takes?: { audio: string; at: number; voice?: string }[] };
/** How a scene arrives (2026-11-23, the edit kit, Canberk: "catchy, nice sounds and effects, transitions"):
 *  slide = the paper camera pan (old default), whip = a fast whip pan with motion blur and a whoosh,
 *  punch = hard cut that punches in from 1.22x with a low thump, tear = the new scene tears up over the old
 *  one with a paper rip (collage), cut = a hard cut on the beat. Set per scene with "in", or for the
 *  whole film with spec "transition". */
export type StoryTransition = "slide" | "whip" | "punch" | "tear" | "cut";
export type StorySpec = { id: string; scenes: StoryScene[]; music?: StoryMusic; look?: StoryLook; voice?: StoryVoice; transition?: StoryTransition; hud?: StoryHud };
export const storyFrames = (s: StorySpec) =>
  s.scenes.reduce((n, sc) => n + Math.round(sc.seconds * FPS), 0);

// ---------- primitives ----------
const ease = Easing.bezier(0.33, 0, 0.2, 1);
const prog = (f: number, a: number, b: number) =>
  interpolate(f, [a, b], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: ease });

const SilentCtx = React.createContext(false);
/** A sound cue at a local frame. Skipped inside frozen pre-roll copies. */
/** Mix (Canberk, 2026-11-09: music and effects sat on top of the voice). Effects play at SFX_GAIN, and at
 *  half that while the narrator speaks; the music bed ducks to DUCK of its level under the voice. */
const SceneStartCtx = React.createContext(0);
const SFX_GAIN = 0.45;
/** The only sounds a film may make (Canberk, 2026-12-11: "the background noises are terrible, inconsistent
 *  sounds"). One family, recorded the same way: a pop when words land, a punch on a punch cut, a soft whoosh
 *  on a whip, a tap when the finger touches the phone. Every other cue in the scenes (room tone, heartbeat,
 *  ticks, typing, boops, pings, stamps...) is silent. Set SFX_ANY=1 at render time to hear the old ones. */
const SFX_ALLOWED = new Set(["pop", "punch", "whoosh", "cine/tap"]);
const SFX_ANY = typeof process !== "undefined" && (process.env as Record<string, string | undefined>)?.REMOTION_SFX_ANY === "1";
const DUCK = 0.35;
const SpeechCtx = React.createContext<[number, number][]>([]);
const speaking = (spans: [number, number][], f: number, pad = 6) => spans.some(([a, b]) => f >= a - pad && f <= b + pad);
const Sfx: React.FC<{ name: string; at: number; vol?: number; frames?: number }> = ({ name, at, vol = 1, frames }) => {
  const silent = React.useContext(SilentCtx);
  const spans = React.useContext(SpeechCtx);
  const abs = React.useContext(SceneStartCtx) + at;
  if (silent) return null;
  if (!SFX_ANY && !SFX_ALLOWED.has(name)) return null;
  const g = SFX_GAIN * (speaking(spans, abs, 2) ? 0.5 : 1);
  return (
    <Sequence from={at} durationInFrames={frames} layout="none">
      <Audio src={staticFile(`sfx/${name}.wav`)} volume={vol * g} />
    </Sequence>
  );
};
const typeFrames = (text: string) => Math.ceil(text.length * 1.3) + 2;

/** An ink line that draws itself on. */
const Ink: React.FC<{
  d: string;
  start: number;
  dur?: number;
  color?: string;
  w?: number;
  fill?: string;
}> = ({ d, start, dur = 18, color = C.ink, w = 6, fill }) => {
  const f = useCurrentFrame();
  const p = prog(f, start, start + dur);
  if (p <= 0) return null;
  const { strokeDasharray, strokeDashoffset } = evolvePath(p, d);
  return (
    <>
      {fill && <path d={d} fill={fill} opacity={prog(f, start + dur * 0.6, start + dur + 6)} />}
      <path
        d={d}
        fill="none"
        stroke={color}
        strokeWidth={w}
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeDasharray={strokeDasharray}
        strokeDashoffset={strokeDashoffset}
      />
    </>
  );
};

const Rise: React.FC<{ at: number; children: React.ReactNode; style?: React.CSSProperties }> = ({
  at,
  children,
  style,
}) => {
  const f = useCurrentFrame();
  const p = prog(f, at, at + 16);
  return (
    <div style={{ position: "relative", opacity: p, transform: `translateY(${(1 - p) * 24}px)`, ...style }}>
      {children}
    </div>
  );
};

/** Headline where one word is orange italic, like the app's own type. */
const Headline: React.FC<{ text: string; accent: string; color: string; size?: number }> = ({
  text,
  accent,
  color,
  size = 112,
}) => {
  const i = text.indexOf(accent);
  const before = i >= 0 ? text.slice(0, i) : text;
  const after = i >= 0 ? text.slice(i + accent.length) : "";
  return (
    <div style={{ fontFamily: F.serif, fontWeight: 600, fontSize: size, lineHeight: 1.06, color, textAlign: "center" }}>
      {before}
      {i >= 0 && (LOOK === "marker" || LOOK === "bold") && (
        <span style={{ position: "relative", display: "inline-block", color: C.ink, padding: "0 0.08em" }}>
          <span style={{ position: "absolute", left: "-0.04em", right: "-0.04em", top: "0.22em", bottom: "0.06em", background: LOOK === "bold" ? "#ffffff" : HL, transform: "rotate(-1.6deg) skewX(-8deg)", borderRadius: 6, zIndex: 0 }} />
          <span style={{ position: "relative" }}>{accent}</span>
        </span>
      )}
      {i >= 0 && LOOK !== "marker" && LOOK !== "bold" && (
        <span style={{ fontFamily: F.serifI, fontStyle: "italic", fontWeight: 400, color: C.orange }}>{accent}</span>
      )}
      {after}
    </div>
  );
};

const Cue: React.FC<{ text: string; color: string; at?: number }> = ({ text, color, at = 0 }) => {
  const f = useCurrentFrame();
  const n = Math.max(0, Math.floor((f - at) / 1.3));
  return (
    <div style={{ position: "relative", fontFamily: F.type, fontStyle: "italic", fontSize: 46, color, minHeight: 60, textAlign: "center" }}>
      {text.slice(0, n)}
    </div>
  );
};

const RISO_GRAIN = `url("data:image/svg+xml;utf8,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="300" height="300"><filter id="n"><feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2" stitchTiles="stitch"/><feColorMatrix values="0 0 0 0 0.14  0 0 0 0 0.2  0 0 0 0 0.5  0 0 0 0.55 0"/></filter><rect width="300" height="300" filter="url(#n)"/></svg>')}")`;
/** riso: halftone dots of the pink ink fading down the sheet, plus paper grain over everything. */
const RisoPaper: React.FC = () => (
  <AbsoluteFill style={{ background: C.paper }}>
    <AbsoluteFill style={{ backgroundImage: "radial-gradient(circle, rgba(255,61,127,0.32) 2.6px, transparent 3.2px)", backgroundSize: "15px 15px",
      WebkitMaskImage: "linear-gradient(180deg, rgba(0,0,0,0.9) 0%, rgba(0,0,0,0.15) 45%, rgba(0,0,0,0) 60%, rgba(0,0,0,0.5) 100%)",
      maskImage: "linear-gradient(180deg, rgba(0,0,0,0.9) 0%, rgba(0,0,0,0.15) 45%, rgba(0,0,0,0) 60%, rgba(0,0,0,0.5) 100%)" }} />
  </AbsoluteFill>
);
const RisoGrain: React.FC = () => (
  <AbsoluteFill style={{ backgroundImage: RISO_GRAIN, opacity: 0.22, mixBlendMode: "multiply", pointerEvents: "none" }} />
);

/** sketch: the pencil filter. Two displaced copies of every line (a firm stroke and a faint second pass)
 *  so it reads as drawn by hand, plus graphite grain eaten into the strokes. Real app screens never get it. */
const SketchDefs: React.FC = () => (
  <svg width={0} height={0} style={{ position: "absolute" }}>
    <defs>
      <pattern id="hatch" patternUnits="userSpaceOnUse" width="18" height="18" patternTransform="rotate(38)">
        <rect width="18" height="18" fill="#f7f5ef" />
        <line x1="0" y1="4" x2="18" y2="4" stroke="#3b3a38" strokeOpacity={0.33} strokeWidth={2.2} />
        <line x1="0" y1="12" x2="18" y2="13" stroke="#3b3a38" strokeOpacity={0.18} strokeWidth={1.6} />
      </pattern>
    </defs>
    <filter id="pencil" x="-3%" y="-3%" width="106%" height="106%" colorInterpolationFilters="sRGB">
      <feTurbulence type="fractalNoise" baseFrequency="0.022" numOctaves={2} seed={3} result="n1" />
      <feDisplacementMap in="SourceGraphic" in2="n1" scale={16} xChannelSelector="R" yChannelSelector="G" result="d1" />
      <feTurbulence type="fractalNoise" baseFrequency="0.03" numOctaves={2} seed={11} result="n2" />
      <feDisplacementMap in="SourceGraphic" in2="n2" scale={26} xChannelSelector="G" yChannelSelector="R" result="d2" />
      <feColorMatrix in="d2" type="matrix" values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 0.5 0" result="d2f" />
      <feTurbulence type="fractalNoise" baseFrequency="1.1" numOctaves={1} seed={5} result="g" />
      <feColorMatrix in="g" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 -1.6 1.45" result="ga" />
      <feMerge result="m"><feMergeNode in="d2f" /><feMergeNode in="d1" /></feMerge>
      <feComposite in="m" in2="ga" operator="in" />
    </filter>
  </svg>
);
const SketchPaper: React.FC = () => (
  <AbsoluteFill style={{ background: `radial-gradient(ellipse 95% 75% at 50% 42%, #faf8f3 0%, ${C.paper} 70%, #e6e1d6 100%)` }}>
    <AbsoluteFill style={{ backgroundImage: RISO_GRAIN, opacity: 0.12, mixBlendMode: "multiply", filter: "grayscale(1)" }} />
  </AbsoluteFill>
);

const Paper: React.FC = () => LOOK === "riso" ? <RisoPaper /> : LOOK === "sketch" ? <SketchPaper /> : LOOK === "collage" ? <CollageBg floorY={2400} /> : (
  <AbsoluteFill
    style={{
      background: LOOK === "noir"
        ? `radial-gradient(ellipse 90% 70% at 50% 45%, #1a1613 0%, ${C.paper} 62%, #050403 100%)`
        : DARK()
        ? `radial-gradient(ellipse 90% 70% at 50% 40%, #171c36 0%, ${C.paper} 62%, #070914 100%)`
        : LOOK === "marker"
        ? `radial-gradient(ellipse 90% 70% at 50% 40%, #fbfaf6 0%, ${C.paper} 65%, #ecebe6 100%)`
        : `radial-gradient(ellipse 90% 70% at 50% 40%, #f7f2e8 0%, ${C.paper} 60%, #e9e1d2 100%)`,
    }}
  />
);

const Glow: React.FC<{ glow?: number; y?: string }> = ({ glow = 1, y = "55%" }) => {
  const f = useCurrentFrame();
  const b = 0.85 + 0.15 * Math.sin(f / 20);
  return (
    <AbsoluteFill
      style={{
        background: `radial-gradient(ellipse 60% 38% at 50% ${y}, rgba(232,121,43,${0.22 * glow * b}) 0%, rgba(232,121,43,0) 70%)`,
      }}
    />
  );
};

// ---------- scenes ----------


const NightScene: React.FC<{ s: Night }> = ({ s }) => {
  const f = useCurrentFrame();
  const minute = interpolate(f, [10, 140], [200, 560], { extrapolateRight: "clamp" });
  const hour = minute / 12 + 330;
  return (
    <AbsoluteFill>
      <Sfx name="boop_lo" at={50} vol={0.7} />
      <Sfx name="typing" at={66} frames={typeFrames(s.cue)} vol={0.6} />
      <svg viewBox="0 0 1080 1920" style={{ position: "absolute", inset: 0 }}>
        <Ink d="M250 300 C 248 420, 252 640, 250 760 L 830 762 C 832 640, 828 420, 830 300 Z" start={0} dur={26} />
        <Ink d="M540 302 C 541 450, 539 610, 540 760" start={14} dur={14} w={5} />
        <Ink d="M252 530 C 400 528, 680 532, 828 530" start={20} dur={14} w={5} />
        <Ink
          d="M700 360 C 650 360, 615 400, 615 445 C 615 490, 650 525, 700 525 C 672 505, 655 478, 655 445 C 655 410, 672 382, 700 360 Z"
          start={28}
          dur={18}
          fill={C.orange}
          color={C.orange}
          w={4}
        />
        <Ink d="M340 380 l 0 30 M325 395 l 30 0" start={36} dur={8} w={4} />
        <Ink d="M420 620 l 0 22 M409 631 l 22 0" start={40} dur={8} w={4} />
        <Ink d="M540 980 m -130 0 a 130 130 0 1 0 260 0 a 130 130 0 1 0 -260 0" start={30} dur={22} />
        <g opacity={prog(f, 44, 52)}>
          <line x1={540} y1={980} x2={540 + 70 * Math.sin((hour * Math.PI) / 180)} y2={980 - 70 * Math.cos((hour * Math.PI) / 180)} stroke={C.ink} strokeWidth={8} strokeLinecap="round" />
          <line x1={540} y1={980} x2={540 + 105 * Math.sin((minute * Math.PI) / 180)} y2={980 - 105 * Math.cos((minute * Math.PI) / 180)} stroke={C.orange} strokeWidth={6} strokeLinecap="round" />
          <circle cx={540} cy={980} r={9} fill={C.ink} />
        </g>
      </svg>
      <AbsoluteFill style={{ justifyContent: "flex-end", paddingBottom: 560 }}>
        <Rise at={50}>
          <Headline text={s.time} accent="" color={C.ink} size={150} />
        </Rise>
        <div style={{ height: 20 }} />
        <Cue text={s.cue} color={C.orange} at={66} />
      </AbsoluteFill>
    </AbsoluteFill>
  );
};

const BooksScene: React.FC<{ s: Books }> = ({ s }) => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  const t = spring({ frame: f - 46, fps, config: { damping: 14, mass: 0.8 } });
  const bx = interpolate(t, [0, 1], [300, 810]);
  const by = 1000 - Math.sin(t * Math.PI) * 260 + t * 120;
  const books = [
    { y: 1080, x: 330, w: 420, r: -2 },
    { y: 1000, x: 360, w: 380, r: 3 },
    { y: 920, x: 320, w: 400, r: -4 },
    { y: 840, x: 370, w: 350, r: 2 },
    { y: 760, x: 345, w: 370, r: -1 },
  ];
  return (
    <AbsoluteFill>
      <Sfx name="boop_lo" at={18} vol={0.7} />
      <Sfx name="boop_hi" at={36} vol={0.7} />
      <Sfx name="toss" at={44} vol={0.8} />
      <Sfx name="thud" at={62} vol={0.6} />
      <svg viewBox="0 0 1080 1920" style={{ position: "absolute", inset: 0 }}>
        {books.map((b, i) => {
          const d = `M${b.x} ${b.y} C ${b.x + b.w * 0.3} ${b.y - 2}, ${b.x + b.w * 0.7} ${b.y + 2}, ${b.x + b.w} ${b.y} L ${b.x + b.w + 2} ${b.y + 70} C ${b.x + b.w * 0.6} ${b.y + 72}, ${b.x + b.w * 0.3} ${b.y + 68}, ${b.x - 2} ${b.y + 70} Z`;
          const spine = `M${b.x + 40} ${b.y + 8} C ${b.x + 41} ${b.y + 30}, ${b.x + 39} ${b.y + 45}, ${b.x + 40} ${b.y + 62}`;
          return (
            <g key={i} transform={`rotate(${b.r} ${b.x + b.w / 2} ${b.y + 35})`}>
              <Ink d={d} start={i * 6} dur={16} fill={i === 2 ? "rgba(232,121,43,0.25)" : "rgba(33,26,21,0.04)"} />
              <Ink d={spine} start={i * 6 + 10} dur={8} w={4} />
            </g>
          );
        })}
        <Ink d="M140 1158 C 400 1150, 700 1164, 940 1156" start={4} dur={20} w={4} color={C.inkSoft} />
        <g opacity={f > 46 ? 1 : 0} transform={`translate(${bx} ${by}) rotate(${t * 380})`}>
          <path d="M-34 -10 L -20 -34 L 8 -30 L 30 -18 L 36 8 L 18 32 L -10 34 L -32 18 Z M -20 -34 L 0 -4 L 30 -18 M 0 -4 L -10 34 M 0 -4 L -32 18" fill="#fbf8f1" stroke={C.ink} strokeWidth={4} strokeLinejoin="round" />
        </g>
      </svg>
      <AbsoluteFill style={{ paddingTop: 300, alignItems: "center" }}>
        <Rise at={18}>
          <Headline text={s.line1} accent="" color={C.ink} size={120} />
        </Rise>
        <Rise at={36}>
          <Headline text={s.line2} accent={s.accent} color={C.ink} size={120} />
        </Rise>
      </AbsoluteFill>
    </AbsoluteFill>
  );
};

/**
 * A left hand holding the phone from below. Slim thumb crossing the lower
 * left edge, palm out of frame, four small fingertips curling over the right edge.
 * Phone spans x 220..860 with its top at y 755.
 */
const HoldingHand: React.FC<{ start: number }> = ({ start }) => {
  const hand =
    "M60 1920 C 90 1820, 150 1730, 215 1660 C 250 1610, 268 1540, 290 1470 C 306 1420, 322 1376, 344 1352 C 362 1332, 392 1336, 398 1362 C 404 1388, 388 1420, 376 1450 C 360 1492, 350 1540, 352 1590 C 354 1640, 372 1690, 400 1740 C 430 1800, 470 1860, 500 1920 Z";
  const nail = "M352 1372 C 362 1356, 384 1356, 388 1376 C 390 1392, 380 1404, 368 1408";
  const joint = "M300 1600 C 318 1610, 336 1626, 346 1644";
  const palm = "M200 1830 C 250 1800, 300 1790, 350 1795";
  const tips = [1180, 1275, 1370, 1462];
  return (
    <svg viewBox="0 0 1080 1920" style={{ position: "absolute", inset: 0, transform: "translateY(270px)" }}>
      {tips.map((y, i) => {
        const x = 858;
        const w = i === 3 ? 40 : 48;
        const h = i === 3 ? 62 : 72;
        const d = `M${x} ${y} C ${x + w * 0.7} ${y - 2}, ${x + w} ${y + h * 0.22}, ${x + w} ${y + h * 0.5} C ${x + w} ${y + h * 0.8}, ${x + w * 0.7} ${y + h}, ${x} ${y + h} Z`;
        return <Ink key={i} d={d} start={start + 8 + i * 3} dur={10} fill={PAPER_FILL} w={5} />;
      })}
      <Ink d={hand} start={start} dur={22} fill={PAPER_FILL} w={6} />
      <Ink d={nail} start={start + 16} dur={8} w={4} color={C.inkSoft} />
      <Ink d={joint} start={start + 18} dur={6} w={4} color={C.inkSoft} />
      <Ink d={palm} start={start + 20} dur={8} w={4} color={C.inkSoft} />
    </svg>
  );
};

/** A right index finger that reaches in from the lower right and taps. */
/** `hold` keeps the finger down that many frames longer (a long press), with a second ripple. */
type FTap = { at: number; x: number; y: number; hold?: number };
/** ONE drawn finger for a run of taps (Canberk, 2026-11-15: overlapping fingers read as a stutter, "multiple
 *  fingers"). Taps close together share the same finger: it presses, then glides to the next spot instead of
 *  leaving while a second one arrives. Only taps far apart (over 70 frames) let it go and come back. */
const FingerTrack: React.FC<{ taps: FTap[]; ring?: boolean }> = ({ taps, ring = true }) => {
  const f = useCurrentFrame();
  const ts = [...taps].sort((p, q) => p.at - q.at);
  if (!ts.length || f < ts[0].at) return null;
  // arrive A (= at + 12, when the ripple fires), hold the press to P, then glide on
  const A: number[] = [], P: number[] = [];
  ts.forEach((t, k) => {
    const a0 = t.at + 12;
    A.push(k > 0 ? Math.max(a0, P[k - 1] + 6) : a0);
    P.push(A[k] + 8 + (t.hold ?? 0));
  });
  const stays = (k: number) => k + 1 < ts.length && ts[k + 1].at - ts[k].at <= 70;
  let k = 0;
  for (let j = 0; j < ts.length; j++) if (f >= (j === 0 || !stays(j - 1) ? ts[j].at : P[j - 1])) k = j;
  const ease = Easing.inOut(Easing.cubic);
  let x = ts[k].x, y = ts[k].y, away = 0;
  const entering = k === 0 || !stays(k - 1);
  if (entering && f < A[k]) away = 1 - Easing.out(Easing.cubic)(prog(f, ts[k].at, A[k]));
  if (!entering && f < A[k]) {
    const g = ease(prog(f, P[k - 1], A[k]));
    x = ts[k - 1].x + (ts[k].x - ts[k - 1].x) * g;
    y = ts[k - 1].y + (ts[k].y - ts[k - 1].y) * g;
  }
  if (!stays(k) && f > P[k] + 8) away = Easing.in(Easing.cubic)(prog(f, P[k] + 8, P[k] + 22));
  if (away >= 1 && f > P[k]) return null;
  const press = interpolate(f, [A[k] - 4, A[k], P[k] - 2, P[k] + 3], [0, 1, 1, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  // the finger is drawn once at the origin and moved as a whole, so it never redraws or doubles
  const dx = 0.387, dy = 0.922, nx = 0.922, ny = -0.387;
  const Q = (along: number, side: number) => `${(dx * along + nx * side).toFixed(1)} ${(dy * along + ny * side).toFixed(1)}`;
  const d = [`M${Q(0, -34)}`, `C ${Q(-46, -34)}, ${Q(-46, 34)}, ${Q(0, 34)}`, `L ${Q(380, 38)}`,
    `C ${Q(400, 110)}, ${Q(470, 170)}, ${Q(540, 160)}`, `L ${Q(900, 260)}`, `L ${Q(900, -60)}`, `L ${Q(420, -40)}`, "Z"].join(" ");
  const nail = `M${Q(10, -20)} C ${Q(-18, -18)}, ${Q(-18, 18)}, ${Q(10, 20)}`;
  const crease1 = `M${Q(150, -30)} C ${Q(156, -10)}, ${Q(156, 10)}, ${Q(150, 30)}`;
  const crease2 = `M${Q(300, -32)} C ${Q(306, -10)}, ${Q(306, 12)}, ${Q(300, 34)}`;
  const curled = `M${Q(400, 60)} C ${Q(420, 120)}, ${Q(470, 150)}, ${Q(520, 150)}`;
  const rp = prog(f, A[k] + 2, A[k] + 18);
  return (
    <>
      {ring && f >= A[k] && rp < 1 && (
        <div style={{ position: "absolute", left: ts[k].x - 70, top: ts[k].y - 70, width: 140, height: 140, borderRadius: "50%",
          border: `4px solid ${C.orange}`, opacity: 1 - rp, transform: `scale(${0.4 + rp})` }} />
      )}
      <svg viewBox="0 0 1080 1920" style={{ position: "absolute", inset: 0, overflow: "visible" }}>
        <g transform={`translate(${(x + away * 380).toFixed(1)} ${(y + 8 + away * 700 - press * 10).toFixed(1)})`}>
          <path d={d} fill={PAPER_FILL} stroke={C.ink} strokeWidth={6} strokeLinejoin="round" />
          <path d={nail} fill="none" stroke={C.inkSoft} strokeWidth={4} strokeLinecap="round" />
          <path d={crease1} fill="none" stroke={C.inkSoft} strokeWidth={3} strokeLinecap="round" />
          <path d={crease2} fill="none" stroke={C.inkSoft} strokeWidth={3} strokeLinecap="round" />
          <path d={curled} fill="none" stroke={C.ink} strokeWidth={5} strokeLinecap="round" />
        </g>
      </svg>
    </>
  );
};
const TapFinger: React.FC<FTap> = (t) => <FingerTrack taps={[t]} />;

// ---------- the thinking actor at the pin board (original character) ----------
const SKIN = "#a8704c";
const CORK = "#ecd9b8";

const Headshot: React.FC<{ x: number; y: number; at: number; tilt: number; hair?: boolean }> = ({ x, y, at, tilt, hair }) => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  const s = spring({ frame: f - at, fps, config: { damping: 12, mass: 0.6 } });
  if (f < at) return null;
  return (
    <g transform={`translate(${x} ${y}) rotate(${tilt}) scale(${0.6 + 0.4 * s})`} opacity={Math.min(1, s * 1.4)}>
      <rect x={-75} y={-95} width={150} height={190} fill="#fbf8f1" stroke={C.ink} strokeWidth={5} />
      <circle cx={0} cy={-25} r={32} fill={hair ? "#d8a27a" : "#c08a64"} stroke={C.ink} strokeWidth={4} />
      {hair && <path d="M-32 -30 C -34 -66, 34 -66, 32 -30 C 20 -46, -20 -46, -32 -30 Z" fill={C.ink} />}
      <path d="M-55 85 C -50 35, 50 35, 55 85" fill="rgba(33,26,21,0.12)" stroke={C.ink} strokeWidth={4} />
      <circle cx={0} cy={-95} r={10} fill={C.orange} stroke={C.ink} strokeWidth={3} />
    </g>
  );
};

const Sticky: React.FC<{ x: number; y: number; at: number; tilt: number; text: string; strike?: number }> = ({ x, y, at, tilt, text, strike }) => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  const s = spring({ frame: f - at, fps, config: { damping: 13, mass: 0.5 } });
  if (f < at) return null;
  const st = strike != null ? prog(f, strike, strike + 8) : 0;
  return (
    <g transform={`translate(${x} ${y}) rotate(${tilt}) scale(${0.6 + 0.4 * s})`} opacity={Math.min(1, s * 1.4)}>
      <rect x={-75} y={-70} width={150} height={140} fill="#f2cf3a" stroke={C.ink} strokeWidth={4} />
      <text x={0} y={10} textAnchor="middle" fontFamily={F.serifI} fontStyle="italic" fontSize={34} fill={C.ink}>
        {text}
      </text>
      {st > 0 && (
        <path d={`M-58 8 L ${-58 + 116 * st} ${8 - 6 * st}`} stroke={C.orange} strokeWidth={7} strokeLinecap="round" />
      )}
      <circle cx={0} cy={-70} r={10} fill={C.orange} stroke={C.ink} strokeWidth={3} />
    </g>
  );
};

const ScriptPage: React.FC<{ x: number; y: number; at: number; tilt: number }> = ({ x, y, at, tilt }) => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  const s = spring({ frame: f - at, fps, config: { damping: 12, mass: 0.6 } });
  if (f < at) return null;
  return (
    <g transform={`translate(${x} ${y}) rotate(${tilt}) scale(${0.6 + 0.4 * s})`} opacity={Math.min(1, s * 1.4)}>
      <rect x={-95} y={-125} width={190} height={250} fill="#ffffff" stroke={C.ink} strokeWidth={5} />
      {[0, 1, 2, 3, 4, 5, 6].map((i) => (
        <line key={i} x1={-70} x2={i % 3 === 2 ? 20 : 70} y1={-80 + i * 28} y2={-80 + i * 28} stroke="rgba(33,26,21,0.45)" strokeWidth={4} strokeLinecap="round" />
      ))}
      <circle cx={0} cy={-125} r={10} fill={C.orange} stroke={C.ink} strokeWidth={3} />
    </g>
  );
};

/** A seated actor behind a desk, pencil at the chin, looking up at the board. */
const ThinkingActor: React.FC<{ start: number }> = ({ start }) => {
  const f = useCurrentFrame();
  // the pencil taps the chin: small, regular, human
  const tap = Math.max(0, Math.sin((f - start) / 4)) * (f > start + 30 ? 1 : 0);
  const blink = (f % 70) > 66;
  const face = "M540 965 C 585 965 612 1000 612 1045 C 612 1095 582 1127 540 1127 C 498 1127 468 1095 468 1045 C 468 1000 495 965 540 965 Z";
  const hair = "M466 1040 C 452 1004 466 968 494 958 C 500 934 530 924 552 934 C 574 920 606 930 614 956 C 640 966 642 1004 618 1030 C 606 1012 590 1000 566 996 C 540 1006 504 1004 486 992 C 478 1008 470 1022 466 1040 Z";
  const torso = "M392 1402 C 400 1262 444 1192 516 1162 L 564 1162 C 636 1192 680 1262 688 1402 Z";
  const collar = "M516 1162 L 540 1196 L 564 1162";
  const restArm = "M430 1262 C 404 1322 412 1378 466 1394 L 612 1394";
  const raisedArm = "M646 1218 C 688 1282 706 1342 700 1394 C 690 1300 654 1196 616 1132";
  const hand = "M600 1100 C 622 1092 640 1108 636 1130 C 632 1150 610 1156 594 1146 C 580 1136 582 1108 600 1100 Z";
  const desk = "M100 1402 C 400 1398 700 1406 980 1400";
  const papers = "M210 1384 L 330 1370 L 338 1396 L 214 1404 Z M236 1370 L 346 1352 L 350 1376";
  const cup = "M808 1330 L 812 1396 L 862 1396 L 866 1330 Z M866 1344 C 890 1344 890 1376 864 1378";
  return (
    <svg viewBox="0 0 1080 1920" style={{ position: "absolute", inset: 0 }}>
      <Ink d={torso} start={start} dur={18} w={6} fill="rgba(232,121,43,0.42)" />
      <Ink d={collar} start={start + 10} dur={6} w={5} />
      <Ink d="M520 1124 L 518 1164 M560 1124 L 562 1164" start={start + 6} dur={6} w={6} />
      <Ink d={face} start={start + 4} dur={14} w={6} fill={SKIN} />
      <Ink d={hair} start={start + 12} dur={12} w={4} fill={C.ink} />
      <Ink d="M612 1036 C 626 1034 630 1058 612 1064" start={start + 14} dur={6} w={5} fill={SKIN} />
      {/* eyes look up and to the left, at the board */}
      {f > start + 16 && (
        <g>
          {blink ? (
            <path d="M500 1036 L 520 1036 M550 1036 L 570 1036" stroke={C.ink} strokeWidth={5} strokeLinecap="round" />
          ) : (
            <>
              <circle cx={507} cy={1032} r={6} fill={C.ink} />
              <circle cx={557} cy={1032} r={6} fill={C.ink} />
            </>
          )}
          <path d="M494 1012 C 504 1004 518 1004 526 1010 M548 1008 C 558 1000 574 1002 582 1010" stroke={C.ink} strokeWidth={5} fill="none" strokeLinecap="round" />
          <path d="M536 1046 C 528 1066 528 1078 542 1080" stroke={C.ink} strokeWidth={4} fill="none" strokeLinecap="round" />
          <path d="M520 1100 C 532 1104 546 1102 556 1096" stroke={C.ink} strokeWidth={4} fill="none" strokeLinecap="round" />
        </g>
      )}
      <Ink d={restArm} start={start + 16} dur={12} w={44} />
      <Ink d={restArm} start={start + 16} dur={12} w={32} color="#f0c6a0" />
      <Ink d={desk} start={start} dur={20} w={6} />
      <Ink d={papers} start={start + 20} dur={10} w={4} fill="#ffffff" />
      <Ink d={cup} start={start + 22} dur={10} w={5} fill="rgba(232,121,43,0.4)" />
      <Ink d="M822 1310 C 816 1294 828 1286 822 1270 M842 1310 C 836 1294 848 1286 842 1270" start={start + 30} dur={12} w={3} color={C.inkSoft} />
      <Ink d={raisedArm} start={start + 18} dur={14} w={44} />
      <Ink d={raisedArm} start={start + 18} dur={14} w={32} color="#f0c6a0" />
      {/* pencil in the hand, tapping the chin */}
      <g transform={`rotate(${-tap * 6} 600 1120)`} opacity={prog(f, start + 26, start + 32)}>
        <line x1={604} y1={1120} x2={662} y2={1012} stroke={C.ink} strokeWidth={22} strokeLinecap="round" />
        <line x1={604} y1={1120} x2={662} y2={1012} stroke="#f2cf3a" strokeWidth={14} strokeLinecap="round" />
        <path d="M662 1012 L 676 986 L 652 1004 Z" fill={C.ink} />
        <line x1={606} y1={1116} x2={614} y2={1102} stroke={C.orange} strokeWidth={14} strokeLinecap="round" />
      </g>
      <Ink d={hand} start={start + 24} dur={8} w={5} fill={SKIN} />
      {/* little thinking marks */}
      <Ink d="M432 950 l -26 -18 M446 916 l -14 -30 M474 896 l -2 -32" start={start + 40} dur={10} w={5} color={C.orange} />
    </svg>
  );
};

type Thinking = { type: "thinking"; seconds: number; line1: string; line2: string; accent: string; notes: string[]; strike?: number };

const ThinkingScene: React.FC<{ s: Thinking }> = ({ s }) => {
  const notes = s.notes.slice(0, 3);
  const strikeIdx = s.strike ?? 1;
  const strikeAt = 64;
  return (
    <AbsoluteFill>
      <Sfx name="pop" at={16} vol={0.5} />
      <Sfx name="pop" at={24} vol={0.5} />
      <Sfx name="pop" at={32} vol={0.5} />
      <Sfx name="boop_lo" at={18} vol={0.6} />
      <Sfx name="boop_hi" at={36} vol={0.6} />
      <Sfx name="pencil_short" at={strikeAt} vol={0.4} />
      <svg viewBox="0 0 1080 1920" style={{ position: "absolute", inset: 0 }}>
        <Ink d="M150 330 L 930 330 L 930 900 L 150 900 Z" start={0} dur={22} w={7} fill={CORK} />
        <Ink d="M178 356 L 902 356 L 902 874 L 178 874 Z" start={8} dur={18} w={3} color={C.inkSoft} />
        <Ink d="M285 412 C 360 380, 420 380, 475 392 C 560 410, 640 390, 720 400 C 760 520, 740 600, 720 690" start={44} dur={18} w={4} color={C.orange} />
      </svg>
      <svg viewBox="0 0 1080 1920" style={{ position: "absolute", inset: 0 }}>
        <Headshot x={285} y={505} at={14} tilt={-4} />
        <Headshot x={475} y={485} at={20} tilt={3} hair />
        <ScriptPage x={720} y={525} at={26} tilt={2} />
        {notes.map((t, i) => (
          <Sticky key={i} x={300 + i * 210} y={770 - (i % 2) * 18} at={30 + i * 6} tilt={i % 2 ? 4 : -5} text={t} strike={i === strikeIdx ? strikeAt : undefined} />
        ))}
      </svg>
      <ThinkingActor start={8} />
      <AbsoluteFill style={{ paddingTop: 270, alignItems: "center" }}>
        <Rise at={18}>
          <Headline text={s.line1} accent="" color={C.ink} size={92} />
        </Rise>
        <Rise at={36}>
          <Headline text={s.line2} accent={s.accent} color={C.ink} size={92} />
        </Rise>
      </AbsoluteFill>
    </AbsoluteFill>
  );
};

// ---------- the email that changes the week ----------
const EmailScene: React.FC<{ s: Email }> = ({ s }) => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  const L = 130, R = 950, Tt = 560, B = 1250;
  const card = `M${L + 30} ${Tt} C ${L + 300} ${Tt - 4}, ${R - 300} ${Tt + 4}, ${R - 30} ${Tt} C ${R - 8} ${Tt}, ${R} ${Tt + 10}, ${R} ${Tt + 30} L ${R + 2} ${B - 30} C ${R} ${B - 8}, ${R - 10} ${B}, ${R - 30} ${B} L ${L + 30} ${B + 2} C ${L + 8} ${B}, ${L} ${B - 10}, ${L} ${B - 30} L ${L - 2} ${Tt + 30} C ${L} ${Tt + 8}, ${L + 10} ${Tt}, ${L + 30} ${Tt} Z`;
  const env = `M${L + 60} ${Tt + 60} L ${L + 160} ${Tt + 60} L ${L + 160} ${Tt + 130} L ${L + 60} ${Tt + 130} Z M${L + 60} ${Tt + 62} L ${L + 110} ${Tt + 102} L ${L + 160} ${Tt + 62}`;
  const ping = spring({ frame: f - 16, fps, config: { damping: 9, mass: 0.5 } });
  const bodyAt = 34;
  const lines = s.body.split("\n");
  // characters revealed so far across all body lines
  const shown = Math.max(0, Math.floor((f - bodyAt) / 0.6));
  const bodyLen = s.body.replace(/\n/g, "").length;
  const markAt = bodyAt + bodyLen * 0.6 + 4;
  const under = prog(f, markAt, markAt + 10);
  let used = 0;
  return (
    <AbsoluteFill>
      <Sfx name="chime" at={16} vol={0.8} />
      <Sfx name="pop" at={18} vol={0.5} />
      <Sfx name="typing" at={bodyAt} frames={Math.ceil(bodyLen * 0.6)} vol={0.45} />
      <Sfx name="pencil_short" at={Math.round(markAt)} vol={0.4} />
      {s.cue && <Sfx name="boop_hi" at={Math.round(markAt) + 12} vol={0.6} />}
      <Glow glow={0.4} y="48%" />
      <svg viewBox="0 0 1080 1920" style={{ position: "absolute", inset: 0 }}>
        <Ink d={card} start={0} dur={24} w={6} fill="#fbf7ef" />
        <Ink d={env} start={10} dur={14} w={5} fill="rgba(232,121,43,0.3)" />
        <Ink d={`M${L + 50} ${Tt + 260} C ${L + 300} ${Tt + 256}, ${R - 300} ${Tt + 264}, ${R - 50} ${Tt + 260}`} start={22} dur={12} w={3} color={C.inkSoft} />
        {/* the little red dot of a new message */}
        <circle cx={L + 160} cy={Tt + 60} r={20 * ping} fill={C.orange} stroke={C.ink} strokeWidth={ping > 0.05 ? 4 : 0} />
      </svg>
      <AbsoluteFill style={{ alignItems: "center", paddingTop: 290 }}>
        <Rise at={8}>
          <Headline text={s.line} accent={s.accent} color={C.ink} size={112} />
        </Rise>
      </AbsoluteFill>
      <div style={{ position: "absolute", left: L + 200, top: Tt + 52, width: R - L - 250 }}>
        <Rise at={18}>
          <div style={{ fontFamily: F.sans, fontWeight: 600, fontSize: 24, letterSpacing: 3, color: C.inkSoft }}>FROM</div>
          <div style={{ fontFamily: F.serif, fontWeight: 600, fontSize: 44, color: C.ink, lineHeight: 1.1 }}>{s.from}</div>
        </Rise>
      </div>
      <div style={{ position: "absolute", left: L + 60, top: Tt + 170, width: R - L - 120 }}>
        <Rise at={24}>
          <div style={{ fontFamily: F.serifI, fontStyle: "italic", fontSize: 46, color: C.ink, lineHeight: 1.1 }}>{s.subject}</div>
        </Rise>
      </div>
      <div style={{ position: "absolute", left: L + 60, top: Tt + 300, width: R - L - 120 }}>
        {lines.map((l, i) => {
          const from = used;
          used += l.length;
          const vis = l.slice(0, Math.max(0, Math.min(l.length, shown - from)));
          const k = s.mark ? l.indexOf(s.mark) : -1;
          const content =
            k < 0 || vis.length < k + (s.mark?.length ?? 0) ? (
              vis
            ) : (
              <>
                {vis.slice(0, k)}
                <span
                  style={{
                    color: under > 0 ? C.orange : C.ink,
                    backgroundImage: `linear-gradient(${C.orange}, ${C.orange})`,
                    backgroundRepeat: "no-repeat",
                    backgroundPosition: "0 92%",
                    backgroundSize: `${under * 100}% 7px`,
                  }}
                >
                  {s.mark}
                </span>
                {vis.slice(k + (s.mark?.length ?? 0))}
              </>
            );
          return (
            <div key={i} style={{ fontFamily: F.type, fontStyle: "italic", fontSize: 44, color: C.ink, lineHeight: "70px", minHeight: 70 }}>
              {content}
            </div>
          );
        })}
      </div>
      {s.cue && (
        <div style={{ position: "absolute", left: 0, right: 0, top: B + 50 }}>
          <Cue text={s.cue} color={C.orange} at={Math.round(markAt) + 12} />
        </div>
      )}
    </AbsoluteFill>
  );
};

// ---------- the drawn app (no screenshots) ----------
// Phone body spans x 220..860, top y 755. Screen inset 22.
const APP = {
  bg: "#17100b",
  cream: "#f4ead9",
  dim: "rgba(244,234,217,0.55)",
  yellow: "#f2cf3a",
  line: "rgba(244,234,217,0.22)",
};
const PX = 220, PY = 755, PW = 640, PH = 1500, PI = 22;
const PH0 = PH;
const SX = PX + PI, SY = PY + PI, SW = PW - PI * 2;

const DrawnPhone: React.FC<{ start: number; children?: React.ReactNode; whole?: boolean; h?: number }> = ({ start, children, whole, h }) => {
  const f = useCurrentFrame();
  // whole: the bottom is drawn too (the phone is seen entire when it turns on its side); otherwise it runs off the frame.
  const PH = h ?? PH0;
  const body = whole ? `M${PX + 96} ${PY} L ${PX + PW - 96} ${PY} C ${PX + PW - 30} ${PY}, ${PX + PW} ${PY + 30}, ${PX + PW} ${PY + 96} L ${PX + PW} ${PY + PH - 96} C ${PX + PW} ${PY + PH - 30}, ${PX + PW - 30} ${PY + PH}, ${PX + PW - 96} ${PY + PH} L ${PX + 96} ${PY + PH} C ${PX + 30} ${PY + PH}, ${PX} ${PY + PH - 30}, ${PX} ${PY + PH - 96} L ${PX} ${PY + 96} C ${PX} ${PY + 30}, ${PX + 30} ${PY}, ${PX + 96} ${PY} Z` : `M${PX + 96} ${PY} L ${PX + PW - 96} ${PY} C ${PX + PW - 30} ${PY}, ${PX + PW} ${PY + 30}, ${PX + PW} ${PY + 96} L ${PX + PW} ${PY + PH} L ${PX} ${PY + PH} L ${PX} ${PY + 96} C ${PX} ${PY + 30}, ${PX + 30} ${PY}, ${PX + 96} ${PY} Z`;
  const screenOn = prog(f, start + 10, start + 22);
  return (
    <>
      <svg viewBox="0 0 1080 1920" style={{ position: "absolute", inset: 0, overflow: "visible" }}>
        <Ink d={body} start={start} dur={18} w={7} fill={PAPER_FILL} />
      </svg>
      <div
        style={{
          position: "absolute",
          left: SX,
          top: SY,
          width: SW,
          height: whole ? PH - PI * 2 : PH,
          borderRadius: 78,
          background: APP.bg,
          opacity: screenOn,
          overflow: "hidden",
        }}
      >
        <div style={{ position: "absolute", left: SW / 2 - 70, top: 20, width: 140, height: 40, borderRadius: 20, background: "#000" }} />
        {children}
      </div>
    </>
  );
};

/** Live search: headline, the query typing in, chips lighting, results sliding up. */
const SearchUI: React.FC<{ s: Phone }> = ({ s }) => {
  const f = useCurrentFrame();
  const q = s.query ?? "";
  const typeAt = 24;
  const typed = q.slice(0, Math.max(0, Math.floor((f - typeAt) / 1.15)));
  const doneAt = typeAt + q.length * 1.15;
  const caret = f < doneAt + 6 && Math.floor(f / 8) % 2 === 0;
  const results = s.results ?? [];
  const resAt = (s.tap?.at ?? doneAt + 10) + 16;
  const slideUp = prog(f, resAt, resAt + 18);
  return (
    <div style={{ position: "absolute", inset: 0 }}>
      {/* header + search lift away when results arrive */}
      <div style={{ position: "absolute", left: 0, right: 0, top: 0, transform: `translateY(${-slideUp * 190}px)` }}>
        <div style={{ position: "absolute", top: 120, width: SW, textAlign: "center", opacity: prog(f, 14, 26) * (1 - slideUp) }}>
          <div style={{ fontFamily: F.serif, fontWeight: 600, fontSize: 58, color: APP.cream, lineHeight: 1.05 }}>
            What do you
            <br />
            <span style={{ fontFamily: F.serifI, fontStyle: "italic", fontWeight: 400, color: C.orange }}>need</span> tonight?
          </div>
        </div>
        <div
          style={{
            position: "absolute",
            left: 34,
            top: 290,
            width: SW - 68,
            height: 92,
            borderRadius: 46,
            background: APP.cream,
            boxShadow: `6px 6px 0 ${APP.yellow}`,
            display: "flex",
            alignItems: "center",
            padding: "0 26px",
            fontFamily: F.sans,
            fontWeight: 600,
            fontSize: 25,
            color: "#2a1f17",
            opacity: prog(f, 18, 28),
            whiteSpace: "nowrap",
            overflow: "hidden",
          }}
        >
          <span style={{ marginRight: 14, fontSize: 32 }}>⌕</span>
          <span style={{ flex: 1, minWidth: 0, overflow: "hidden", whiteSpace: "nowrap" }}>
            {typed}
            <span style={{ opacity: caret ? 1 : 0, color: C.orange }}>|</span>
          </span>
          <span
            style={{
              width: 58,
              height: 58,
              borderRadius: 29,
              background: "#1b140f",
              color: APP.cream,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              fontSize: 30,
            }}
          >
            →
          </span>
        </div>
        <div style={{ position: "absolute", left: 34, top: 410, width: SW - 68, display: "flex", flexWrap: "wrap", gap: 14 }}>
          {(s.chips ?? []).map((c, i) => {
            const lit = f > doneAt + 2 + i * 4;
            return (
              <div
                key={i}
                style={{
                  fontFamily: F.type,
                  fontStyle: "italic",
                  fontSize: 26,
                  padding: "8px 22px",
                  borderRadius: 30,
                  background: lit ? APP.yellow : "transparent",
                  color: lit ? "#1b140f" : APP.dim,
                  border: `2px solid ${lit ? APP.yellow : APP.line}`,
                  opacity: prog(f, 22 + i * 2, 32 + i * 2),
                }}
              >
                {c}
              </div>
            );
          })}
        </div>
      </div>
      {/* results */}
      <div style={{ position: "absolute", left: 30, top: 330, width: SW - 60, opacity: slideUp, transform: `translateY(${(1 - slideUp) * 120}px)` }}>
        <div style={{ fontFamily: F.type, fontStyle: "italic", fontSize: 24, color: APP.dim, marginBottom: 6 }}>{s.resultsCue}</div>
        <div style={{ fontFamily: F.serif, fontWeight: 600, fontSize: 46, color: APP.cream, marginBottom: 22 }}>
          {results.length}{" "}
          <span style={{ fontFamily: F.serifI, fontStyle: "italic", fontWeight: 400, color: C.orange }}>monologues.</span>
        </div>
        {results.map((r, i) => {
          const p = prog(f, resAt + 6 + i * 6, resAt + 22 + i * 6);
          return (
            <div
              key={i}
              style={{
                background: "#f7f0e2",
                borderRadius: 14,
                padding: "20px 24px",
                marginBottom: 18,
                boxShadow: i === 0 ? `6px 6px 0 ${APP.yellow}` : "none",
                opacity: p,
                transform: `translateY(${(1 - p) * 40}px)`,
              }}
            >
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline" }}>
                <div style={{ fontFamily: F.serif, fontWeight: 600, fontSize: 36, color: "#1b140f" }}>{r.character}</div>
                <div style={{ fontFamily: F.type, fontSize: 20, color: "#6b5d50" }}>{r.meta}</div>
              </div>
              <div style={{ fontFamily: F.type, fontSize: 20, color: "#6b5d50", marginTop: 2 }}>{r.source}</div>
              <div style={{ fontFamily: F.type, fontSize: 22, color: "#2a1f17", marginTop: 10, lineHeight: 1.4 }}>{r.quote}</div>
            </div>
          );
        })}
      </div>
    </div>
  );
};

/** The chosen piece opens as a paper page inside the phone, lines appearing. */
const ReadUI: React.FC<{ s: Phone }> = ({ s }) => {
  const f = useCurrentFrame();
  const r = s.read!;
  const open = prog(f, 0, 16);
  const lines = r.text.split("\n");
  return (
    <div style={{ position: "absolute", inset: 0 }}>
      <div
        style={{
          position: "absolute",
          left: 26 + (1 - open) * 10,
          top: 90 + (1 - open) * 300,
          width: SW - 52,
          height: 1300,
          background: "#f7f0e2",
          borderRadius: 16,
          boxShadow: `8px 8px 0 ${APP.yellow}`,
          padding: "40px 38px",
          transform: `scale(${0.92 + 0.08 * open})`,
          transformOrigin: "50% 0%",
        }}
      >
        <div style={{ display: "inline-block", fontFamily: F.sans, fontWeight: 600, fontSize: 18, letterSpacing: 3, color: C.orange, border: `2px solid ${C.orange}`, padding: "4px 10px" }}>
          {r.tag}
        </div>
        <div style={{ fontFamily: F.serif, fontWeight: 600, fontSize: 66, color: "#1b140f", marginTop: 16, lineHeight: 1 }}>
          {r.title} <span style={{ fontFamily: F.serifI, fontStyle: "italic", fontWeight: 400 }}>{r.titleItalic}</span>
        </div>
        <div style={{ fontFamily: F.type, fontSize: 22, color: "#6b5d50", marginTop: 12 }}>{r.meta}</div>
        <div style={{ height: 2, background: "#ddd2c0", margin: "26px 0" }} />
        {lines.map((l, i) => (
          <div
            key={i}
            style={{
              fontFamily: F.type,
              fontSize: 28,
              color: "#1b140f",
              lineHeight: 1.5,
              opacity: prog(f, 18 + i * 9, 26 + i * 9),
              minHeight: l ? undefined : 24,
            }}
          >
            {l}
          </div>
        ))}
      </div>
    </div>
  );
};

/** The chosen page leaves the phone and becomes a marked-up script on the desk. */
const LiftedSheet: React.FC<{ s: Phone; at: number }> = ({ s, at }) => {
  const f = useCurrentFrame();
  const r = s.read!;
  const p = prog(f, at, at + 22);
  const lines = r.text.split("\n");
  const markLine = r.mark ?? 1;
  const underAt = at + 26;
  const noteAt = at + 38;
  const L = 100, Tp = 520, W = 880, LH = 64;
  const textTop = 300;
  const uy = Tp + textTop + markLine * LH + 72;
  const hy = uy - 2;
  const hl = `M${L + 58} ${hy + 2} C ${L + 250} ${hy - 2}, ${L + 480} ${hy + 3}, ${L + 700} ${hy - 1}`;
  return (
    <>
      <div
        style={{
          position: "absolute",
          left: L,
          top: Tp,
          width: W,
          height: 1180,
          background: "#fbf7ef",
          borderRadius: 10,
          border: `5px solid ${C.ink}`,
          boxShadow: `${14 * p}px ${22 * p}px 0 rgba(33,26,21,0.12)`,
          transform: `translateY(${(1 - p) * 220}px) rotate(${-2.5 * p}deg) scale(${0.94 + 0.06 * p})`,
          opacity: prog(f, at, at + 6),
          padding: "56px 64px",
        }}
      >
        <div style={{ display: "inline-block", fontFamily: F.sans, fontWeight: 600, fontSize: 24, letterSpacing: 4, color: C.orange, border: `3px solid ${C.orange}`, padding: "6px 14px" }}>
          {r.tag}
        </div>
        <div style={{ fontFamily: F.serif, fontWeight: 600, fontSize: 92, color: C.ink, marginTop: 20, lineHeight: 1 }}>
          {r.title} <span style={{ fontFamily: F.serifI, fontStyle: "italic", fontWeight: 400 }}>{r.titleItalic}</span>
        </div>
        <div style={{ fontFamily: F.type, fontSize: 30, color: "#6b5d50", marginTop: 16 }}>{r.meta}</div>
        <div style={{ height: 3, background: "#ddd2c0", margin: "34px 0 30px" }} />
        {lines.map((l, i) => (
          <div key={i} style={{ fontFamily: F.type, fontSize: 42, color: C.ink, lineHeight: `${LH}px` }}>
            {l}
          </div>
        ))}
      </div>
      {/* pencil marks live in scene space so they sit on the sheet */}
      <svg viewBox="0 0 1080 1920" style={{ position: "absolute", inset: 0, mixBlendMode: "multiply", transform: `rotate(${-2.5 * p}deg)`, transformOrigin: `${L + W / 2}px ${Tp + 590}px` }}>
        <g style={{ mixBlendMode: "multiply" }}>
          <Ink d={hl} start={underAt} dur={12} w={50} color="rgba(242,207,58,0.75)" />
        </g>
        <Ink d={`M${L + 712} ${uy - 6} C ${L + 740} ${uy - 20}, ${L + 760} ${uy - 40}, ${L + 770} ${uy - 66}`} start={noteAt - 4} dur={8} w={5} color={C.orange} />
      </svg>
      <div
        style={{
          position: "absolute",
          left: L + 730,
          top: uy - 190,
          width: 150,
          lineHeight: 1,
          transform: `rotate(${-8}deg)`,
          fontFamily: F.serifI,
          fontStyle: "italic",
          fontSize: 40,
          color: C.orange,
          opacity: prog(f, noteAt, noteAt + 8),
        }}
      >
        {(r.note ?? "").slice(0, Math.max(0, Math.floor((f - noteAt) / 1.2)))}
      </div>
    </>
  );
};

const ZOOM = 1.38;
const PhoneScene: React.FC<{ s: Phone; first: boolean }> = ({ s, first }) => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  const up = first ? spring({ frame: f - 2, fps, config: { damping: 18 } }) : 1;
  const lift = (1 - up) * 800;
  const mode = s.mode ?? "search";
  // camera pushes into the phone once it has landed
  const zoom = first ? 1 + (ZOOM - 1) * spring({ frame: f - 14, fps, config: { damping: 22 } }) : ZOOM;
  const sheetAt = 8;
  const putAway = mode === "read" ? prog(f, sheetAt, sheetAt + 22) : 0;
  return (
    <AbsoluteFill>
      {first && <Sfx name="pop" at={6} vol={0.8} />}
      <Sfx name="boop_hi" at={8} vol={0.6} />
      {s.cue && <Sfx name="typing" at={20} frames={typeFrames(s.cue)} vol={0.45} />}
      {mode === "search" && s.query && <Sfx name="typing" at={26} frames={Math.ceil(s.query.length * 1.15)} vol={0.45} />}
      {s.tap && <Sfx name="boop_lo" at={s.tap.at + 14} vol={0.7} />}
      {mode === "read" && <Sfx name="pencil_short" at={sheetAt + 26} vol={0.4} />}
      <Glow glow={0.6} y="72%" />
      <AbsoluteFill style={{ alignItems: "center", paddingTop: 270 }}>
        <Rise at={6}>
          <Headline text={s.line} accent={s.accent} color={C.ink} size={100} />
        </Rise>
        {s.cue && (
          <div style={{ position: "relative", marginTop: 14 }}>
            <Cue text={s.cue} color={C.inkSoft} at={20} />
          </div>
        )}
      </AbsoluteFill>
      <AbsoluteFill
        style={{
          transform: `translateY(${lift + putAway * 1600}px) scale(${zoom})`,
          transformOrigin: "540px 980px",
        }}
      >
        <DrawnPhone start={first ? 0 : -100}>{mode === "search" ? <SearchUI s={s} /> : <ReadUI s={s} />}</DrawnPhone>
        <HoldingHand start={first ? 8 : -100} />
        {s.tap && <TapFinger at={s.tap.at} x={s.tap.x} y={s.tap.y} />}
      </AbsoluteFill>
      {mode === "read" && <LiftedSheet s={s} at={sheetAt} />}
    </AbsoluteFill>
  );
};


const SHOT_H = Math.round(SW * 2.165); // iPhone screen proportions inside the drawn phone
const ScreensScene: React.FC<{ s: Screens; first: boolean }> = ({ s, first }) => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  const up = first ? spring({ frame: f - 2, fps, config: { damping: 18 } }) : 1;
  const shots = s.shots;
  // Canberk, 2026-11-12: zooming into a screenshot broke the app's own layout (cropped, blown up, the
  // bottom of the screen off the frame). So real screens are NEVER scaled. The phone stays at its true
  // size and the camera only glides up or down so the part that matters sits in view; `push` now marks
  // that spot with a soft spotlight and an orange ring instead of a zoom.
  const side = s.turn === undefined ? 0 : s.turn <= 0 ? 1 : spring({ frame: f - s.turn, fps, config: { damping: 16, mass: 0.9 } });
  const PCX = PX + PW / 2;
  // Canberk, 2026-11-12: the screen is exactly one iPhone screen tall (never a long phone, never a crop
  // or zoom inside the app). The whole phone is drawn, at true proportions, and moved up into view; the
  // hand and the tap ring do the pointing.
  const HN = SHOT_H + PI * 2, K = 0.82, PCYn = PY + HN / 2;
  const kk = interpolate(side, [0, 1], [K, 0.675]);
  const ty = (1 - side) * (440 - (PCYn - K * HN / 2)) + side * (664 - PCYn);
  const camT = `translateY(${(1 - up) * 900 + ty}px) rotate(${side * 90}deg) scale(${kk})`;
  const pzAt = (_i: number, _g: number) => 1;
  const panAt = (i: number, g: number) => {
    const sh = shots[i];
    if (!sh.pan || true) return 0; // never scroll inside a real screen (Canberk, 2026-11-12)
    const end = shots[i + 1] ? shots[i + 1].at : sh.at + 120;
    return interpolate(g, [sh.at + 4, Math.max(sh.at + 5, Math.min(end, sh.at + 26))], sh.pan, { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: Easing.inOut(Easing.cubic) });
  };
  const mapTap = (i: number) => {
    const sh = shots[i], t = sh.tap!, k = pzAt(i, t.at + 12);
    const ox = sh.push ? sh.push.x : 0.5, oy = sh.push ? sh.push.y : 0.5;
    return { x: ox + (t.x - ox) * k, y: oy + (t.y - oy) * k - panAt(i, t.at + 12) };
  };
  return (
    <AbsoluteFill>
      {first && <Sfx name="pop" at={6} vol={0.7} />}
      {shots.map((sh, i) => (i > 0 ? <Sfx key={`sl${i}`} name="slide" at={sh.at} vol={0.35} /> : null))}
      {shots.map((sh, i) => (sh.tap ? <Sfx key={`tp${i}`} name="boop_lo" at={sh.tap.at + 14} vol={0.55} /> : null))}
      <Glow glow={0.6} y="72%" />
      <AbsoluteFill style={{ alignItems: "center", paddingTop: 270 }}>
        <Rise at={4}><Headline text={s.line} accent={s.accent} color={C.ink} size={92} /></Rise>
      </AbsoluteFill>
      {s.turn !== undefined && s.turn > 0 && <Sfx name="slide" at={s.turn} vol={0.5} />}
      {(s.cues ?? []).map((cu, i) => <Sfx key={`cu${i}`} name="cine/ping" at={cu.at} vol={0.5} />)}
      {(s.cues ?? []).map((cu, i) => {
        if (f < cu.at || f > (cu.until ?? cu.at + 45)) return null;
        const pop = spring({ frame: f - cu.at, fps, config: { damping: 11, mass: 0.6 } });
        return (
          <AbsoluteFill key={`cw${i}`} style={{ alignItems: "center", paddingTop: 965 }}>
            <div style={{ fontFamily: F.serifI, fontStyle: "italic", fontSize: 150, lineHeight: 1, color: C.orange, transform: `scale(${0.6 + 0.4 * pop}) rotate(-3deg)`, opacity: Math.min(1, pop * 1.5) }}>{cu.text}</div>
          </AbsoluteFill>
        );
      })}
      <AbsoluteFill style={{ transform: camT, transformOrigin: `${PCX}px ${PCYn}px` }}>
        <DrawnPhone start={first ? 0 : -100} whole h={HN}>
          {shots.map((sh, i) => {
            const next = shots[i + 1];
            if (f < sh.at - 1 || (next && f > next.at + 12)) return null;
            const inP0 = i === 0 ? 1 : Easing.out(Easing.cubic)(prog(f, sh.at, sh.at + 12));
            const inP = sh.fade ? 1 : inP0;
            const outP = next ? Easing.in(Easing.cubic)(prog(f, next.at, next.at + 12)) : 0;
            const end = next ? next.at : sh.at + 120;
            void end;
            return (
              <div key={i} style={{ position: "absolute", left: 0, top: 0, width: SW, height: SHOT_H,
                transform: `translateX(${(1 - inP) * SW - (next?.fade ? 0 : outP * SW * 0.35)}px)`, opacity: sh.fade ? inP0 : next?.fade ? 1 : 1 - outP * 0.6,
                boxShadow: i > 0 && inP < 1 ? "-20px 0 40px rgba(0,0,0,0.35)" : undefined }}>
                <Img src={staticFile(sh.src)} style={{ width: SW, height: SHOT_H, objectFit: "cover",
                  objectPosition: "top" }} />
                {sh.note && (
                  <div style={{ position: "absolute", left: sh.note.x * SW, top: sh.note.y * SHOT_H, width: sh.note.w * SW, height: sh.note.h * SHOT_H,
                    background: HL, border: `5px solid ${C_PAPER.ink}`, transform: `rotate(${sh.note.rot ?? -2}deg)`, boxShadow: "0 10px 24px rgba(0,0,0,0.45)",
                    display: "flex", alignItems: "center", justifyContent: "center", fontFamily: F.serifI, fontStyle: "italic", fontSize: 78, color: C_PAPER.ink }}>
                    {sh.note.text}
                  </div>
                )}
                {sh.push && f >= sh.at + 6 && (() => {
                  const a = Easing.out(Easing.cubic)(prog(f, sh.at + 6, sh.at + 20)) * (next ? 1 - prog(f, next.at, next.at + 8) : 1);
                  const ring = spring({ frame: f - sh.at - 8, fps, config: { damping: 12, mass: 0.7 } });
                  const cx = sh.push!.x * SW, cy = sh.push!.y * SHOT_H;
                  return (
                    <>
                      <div style={{ position: "absolute", inset: 0, opacity: a,
                        background: `radial-gradient(circle at ${cx}px ${cy}px, rgba(0,0,0,0) 120px, rgba(0,0,0,0.5) 200px)` }} />
                      <div style={{ position: "absolute", left: cx - 125, top: cy - 125, width: 250, height: 250, borderRadius: "50%",
                        border: `6px solid ${C.orange}`, opacity: a, transform: `scale(${0.7 + 0.3 * ring})`, boxShadow: `0 0 30px ${C.orange}66` }} />
                    </>
                  );
                })()}
                {sh.tap && f >= sh.tap.at + 12 && f <= sh.tap.at + 40 + (sh.tap.hold ?? 0) && (() => {
                  // a held finger ripples twice
                  const h2 = sh.tap!.hold && f > sh.tap!.at + 34 ? sh.tap!.hold - 6 : 0;
                  const r = prog(f, sh.tap!.at + 12 + h2, sh.tap!.at + 34 + h2);
                  const m = mapTap(i);
                  return <div style={{ position: "absolute", left: m.x * SW - 60 * r, top: m.y * SHOT_H - 60 * r, width: 120 * r, height: 120 * r,
                    borderRadius: "50%", border: `5px solid ${C.orange}`, opacity: 1 - r }} />;
                })()}
              </div>
            );
          })}
        </DrawnPhone>
        <FingerTrack ring={false} taps={shots.flatMap((sh, i) => (sh.tap ? [{ at: sh.tap.at, hold: sh.tap.hold, x: SX + mapTap(i).x * SW, y: SY + mapTap(i).y * SHOT_H }] : []))} />
      </AbsoluteFill>
    </AbsoluteFill>
  );
};

// ---------- the seven o'clock knock (Ghost Light's tonight push) ----------
/**
 * Lock screen on the drawn phone. The clock ticks from `from` to `to`, then the
 * notification drops in with a chime and a finger taps it. Text matches
 * backend/app/services/push.py: title "Tonight's speech", body "<Character>, from <Play>."
 */
type Notify = {
  type: "notify";
  seconds: number;
  line: string;
  accent: string;
  cue?: string;
  from: string; // clock before, e.g. "6:59"
  to: string; // clock after, e.g. "7:00"
  day: string; // e.g. "Tuesday, November 3"
  app: string; // e.g. "GHOST LIGHT"
  title: string;
  body: string;
};

const NotifyScene: React.FC<{ s: Notify }> = ({ s }) => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  const up = spring({ frame: f - 2, fps, config: { damping: 18 } });
  const zoom = 1 + 0.16 * spring({ frame: f - 14, fps, config: { damping: 22 } });
  const tickAt = 40;
  const dropAt = tickAt + 6;
  const drop = spring({ frame: f - dropAt, fps, config: { damping: 13, mass: 0.6 } });
  const tapAt = dropAt + 26;
  const pressed = prog(f, tapAt + 14, tapAt + 20);
  const shownTime = f < tickAt ? s.from : s.to;
  const flip = interpolate(f, [tickAt - 3, tickAt, tickAt + 4], [1, 0.6, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  return (
    <AbsoluteFill>
      <Sfx name="pop" at={6} vol={0.8} />
      <Sfx name="boop_lo" at={tickAt} vol={0.55} />
      <Sfx name="chime" at={dropAt} vol={0.85} />
      <Sfx name="boop_hi" at={tapAt + 14} vol={0.7} />
      {s.cue && <Sfx name="typing" at={tapAt + 20} frames={typeFrames(s.cue)} vol={0.45} />}
      <Glow glow={0.5} y="62%" />
      <AbsoluteFill style={{ alignItems: "center", paddingTop: 270 }}>
        <Rise at={6}>
          <Headline text={s.line} accent={s.accent} color={C.ink} size={104} />
        </Rise>
        {s.cue && (
          <div style={{ position: "relative", marginTop: 14 }}>
            <Cue text={s.cue} color={C.inkSoft} at={tapAt + 20} />
          </div>
        )}
      </AbsoluteFill>
      <AbsoluteFill style={{ transform: `translateY(${(1 - up) * 800}px) scale(${zoom})`, transformOrigin: "540px 980px" }}>
        <DrawnPhone start={0}>
          {/* lock screen */}
          <div style={{ position: "absolute", top: 96, width: SW, textAlign: "center", opacity: prog(f, 14, 26) }}>
            <div style={{ fontFamily: F.sans, fontWeight: 600, fontSize: 26, letterSpacing: 2, color: APP.dim }}>{s.day}</div>
            <div
              style={{
                fontFamily: F.serif,
                fontWeight: 600,
                fontSize: 150,
                lineHeight: 1.05,
                color: f < tickAt ? APP.cream : C.orange,
                transform: `scaleY(${flip})`,
              }}
            >
              {shownTime}
            </div>
          </div>
          {/* the notification */}
          <div
            style={{
              position: "absolute",
              left: 26,
              top: 360,
              width: SW - 52,
              borderRadius: 28,
              background: "#f7f0e2",
              boxShadow: `6px 6px 0 ${APP.yellow}`,
              padding: "22px 24px",
              opacity: prog(f, dropAt, dropAt + 6),
              transform: `translateY(${(1 - drop) * -260}px) scale(${1 - pressed * 0.04})`,
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
              <div style={{ width: 44, height: 44, borderRadius: 11, background: C.orange, border: `3px solid ${C.ink}` }} />
              <div style={{ fontFamily: F.sans, fontWeight: 600, fontSize: 20, letterSpacing: 3, color: "#6b5d50", flex: 1 }}>{s.app}</div>
              <div style={{ fontFamily: F.type, fontSize: 20, color: "#6b5d50" }}>now</div>
            </div>
            <div style={{ fontFamily: F.serif, fontWeight: 600, fontSize: 38, color: "#1b140f", marginTop: 14 }}>{s.title}</div>
            <div style={{ fontFamily: F.type, fontSize: 24, color: "#2a1f17", marginTop: 6, lineHeight: 1.35, whiteSpace: "nowrap" }}>{s.body}</div>
          </div>
        </DrawnPhone>
        <HoldingHand start={8} />
        <TapFinger at={tapAt} x={560} y={1250} />
      </AbsoluteFill>
    </AbsoluteFill>
  );
};

// ---------- the audition room ----------
/** Simple line figure of an actor mid speech, one hand reaching out. */
const Actor: React.FC<{ start: number }> = ({ start }) => {
  const f = useCurrentFrame();
  const sway = Math.sin(f / 14) * 3;
  const head = "M540 650 C 568 650, 586 672, 586 700 C 586 730, 566 752, 540 752 C 514 752, 494 730, 494 700 C 494 672, 512 650, 540 650 Z";
  const hair = "M498 690 C 500 660, 520 646, 544 646 C 570 646, 588 664, 586 694 C 572 676, 552 668, 530 672 C 516 674, 506 682, 498 690 Z";
  const body = "M540 752 L 540 770 C 506 776, 486 800, 482 840 L 470 1000 L 610 1000 L 598 840 C 594 800, 574 776, 540 770";
  const armOut = "M590 800 C 640 820, 690 800, 730 760 M730 760 C 738 752, 746 748, 752 744";
  const armIn = "M490 800 C 470 860, 480 910, 530 900";
  const legs = "M500 1000 L 492 1150 L 470 1162 M580 1000 L 590 1150 L 614 1162";
  return (
    <svg viewBox="0 0 1080 1920" style={{ position: "absolute", inset: 0, transform: `rotate(${sway * 0.2}deg)`, transformOrigin: "540px 1160px" }}>
      <Ink d={head} start={start} dur={12} w={6} fill={PAPER_FILL} />
      <Ink d={hair} start={start + 8} dur={10} w={4} fill={C.ink} />
      <Ink d={body} start={start + 10} dur={16} w={6} fill="rgba(232,121,43,0.35)" />
      <Ink d={armOut} start={start + 20} dur={12} w={6} />
      <Ink d={armIn} start={start + 22} dur={10} w={6} />
      <Ink d={legs} start={start + 24} dur={12} w={6} />
    </svg>
  );
};

/** Two casting people seen from behind at a table, papers and a cup. */
const CastingTable: React.FC<{ start: number }> = ({ start }) => {
  const p1 = "M300 1500 C 300 1420, 330 1380, 380 1370 C 350 1350, 340 1320, 344 1290 C 350 1250, 380 1230, 410 1232 C 446 1234, 470 1262, 468 1298 C 466 1330, 454 1350, 436 1368 C 490 1378, 520 1420, 522 1500 Z";
  const hair1 = "M346 1296 C 344 1252, 376 1228, 410 1230 C 448 1232, 472 1262, 466 1300 C 450 1280, 420 1272, 392 1278 C 372 1282, 356 1290, 346 1296 Z";
  const p2 = "M600 1500 C 600 1430, 628 1392, 676 1380 C 652 1360, 642 1330, 646 1300 C 652 1262, 682 1244, 712 1246 C 748 1248, 770 1276, 768 1310 C 766 1340, 754 1360, 736 1378 C 786 1390, 812 1430, 814 1500 Z";
  const bun = "M712 1238 C 726 1238, 736 1226, 734 1212 C 732 1198, 718 1192, 706 1196 C 692 1200, 688 1216, 694 1228 C 698 1234, 704 1238, 712 1238 Z";
  const table = "M90 1500 C 400 1494, 700 1506, 990 1498 M90 1500 L 90 1530 L 990 1528 L 990 1498 M160 1530 L 160 1640 M920 1528 L 920 1640";
  const papers = "M190 1478 L 290 1470 L 296 1496 L 194 1502 Z M840 1480 L 900 1476 L 902 1498 L 842 1500 Z";
  const cup = "M520 1440 L 524 1496 L 566 1496 L 570 1440 Z M570 1452 C 590 1452, 590 1478, 568 1480";
  const steam = "M534 1420 C 528 1404, 540 1396, 534 1380 M552 1420 C 546 1404, 558 1396, 552 1380";
  return (
    <svg viewBox="0 0 1080 1920" style={{ position: "absolute", inset: 0 }}>
      <Ink d={p1} start={start} dur={18} w={6} fill={PAPER_FILL} />
      <Ink d={hair1} start={start + 10} dur={10} w={4} fill={C.ink} />
      <Ink d={p2} start={start + 6} dur={18} w={6} fill={PAPER_FILL} />
      <Ink d={bun} start={start + 16} dur={8} w={4} fill={C.ink} />
      <Ink d={table} start={start + 4} dur={22} w={6} />
      <Ink d={papers} start={start + 16} dur={10} w={4} fill="#ffffff" />
      <Ink d={cup} start={start + 18} dur={10} w={5} fill="rgba(232,121,43,0.4)" />
      <Ink d={steam} start={start + 26} dur={12} w={3} color={C.inkSoft} />
    </svg>
  );
};

const StageScene: React.FC<{ s: Stage }> = ({ s }) => {
  const f = useCurrentFrame();
  const lights = prog(f, 34, 50);
  const bubbleAt = 58;
  const bubble = prog(f, bubbleAt, bubbleAt + 12);
  return (
    <AbsoluteFill>
      <Sfx name="chime" at={34} vol={0.7} />
      <Sfx name="typing" at={40} frames={typeFrames(s.cue)} vol={0.45} />
      <Sfx name="pop" at={bubbleAt} vol={0.6} />
      <Sfx name="boop_hi" at={bubbleAt + 14} vol={0.55} />
      {/* lights up: a warm cone onto the actor */}
      <svg viewBox="0 0 1080 1920" style={{ position: "absolute", inset: 0 }}>
        <path d="M470 300 L 610 300 L 820 1180 L 260 1180 Z" fill={`rgba(232,121,43,${0.16 * lights})`} />
        <ellipse cx={540} cy={1170} rx={260} ry={34} fill={`rgba(232,121,43,${0.22 * lights})`} />
        {/* stage: floor and wings */}
        <Ink d="M60 1170 C 400 1162, 700 1176, 1020 1166" start={0} dur={20} w={5} />
        <Ink d="M60 300 C 140 360, 200 360, 260 300 C 330 360, 400 360, 470 300 M610 300 C 680 360, 750 360, 820 300 C 880 360, 950 360, 1020 300" start={4} dur={22} w={5} />
        <Ink d="M80 306 C 110 600, 70 900, 110 1166 M150 320 C 170 600, 140 900, 170 1166 M1000 306 C 970 600, 1010 900, 970 1166 M930 320 C 910 600, 940 900, 910 1166" start={10} dur={22} w={4} color={C.inkSoft} />
      </svg>
      <Actor start={14} />
      <CastingTable start={22} />
      <AbsoluteFill style={{ paddingTop: 270, paddingLeft: 90 }}>
        <Rise at={30}>
          <div style={{ fontFamily: F.serif, fontWeight: 600, fontSize: 92, color: C.ink, lineHeight: 1.1 }}>{s.time}</div>
        </Rise>
        <div style={{ position: "relative", marginTop: 4, textAlign: "left" }}>
          <div style={{ fontFamily: F.type, fontStyle: "italic", fontSize: 44, color: C.orange }}>
            {s.cue.slice(0, Math.max(0, Math.floor((f - 40) / 1.3)))}
          </div>
        </div>
      </AbsoluteFill>
      {/* speech bubble from the casting table */}
      <div
        style={{
          position: "absolute",
          left: 520,
          top: 1550,
          width: 500,
          transform: `scale(${0.6 + 0.4 * bubble})`,
          transformOrigin: "30% 0%",
          opacity: bubble,
        }}
      >
        <svg viewBox="0 0 440 260" preserveAspectRatio="none" style={{ position: "absolute", inset: 0, width: 500, height: 300, overflow: "visible" }}>
          <path
            d="M40 40 C 120 26, 320 26, 404 42 C 432 48, 440 70, 438 120 C 436 170, 428 196, 400 202 C 320 216, 200 216, 120 206 L 80 240 L 90 202 C 50 196, 22 186, 18 130 C 14 80, 18 46, 40 40 Z"
            fill="#fffdf8"
            stroke={C.ink}
            strokeWidth={5}
            strokeLinejoin="round"
            transform="scale(1,-1) translate(0,-250)"
          />
        </svg>
        <div style={{ position: "relative", padding: "72px 44px 0 50px", fontFamily: F.serif, fontWeight: 600, fontSize: 40, lineHeight: 1.15, color: C.ink }}>
          {(() => {
            const i = s.quote.indexOf(s.accent);
            return i < 0 ? (
              s.quote
            ) : (
              <>
                {s.quote.slice(0, i)}
                <span style={{ fontFamily: F.serifI, fontStyle: "italic", fontWeight: 400, color: C.orange }}>{s.accent}</span>
                {s.quote.slice(i + s.accent.length)}
              </>
            );
          })()}
        </div>
      </div>
    </AbsoluteFill>
  );
};

// ---------- the ticket ----------
const EndScene: React.FC<{ s: End }> = ({ s }) => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  const iconPop = spring({ frame: f - 14, fps, config: { damping: 14 } });
  const stampAt = 40;
  const stamp = spring({ frame: f - stampAt, fps, config: { damping: 11, mass: 0.6 } });
  const L = 110, R = 970, Tt = 640, B = 1180, notch = 40, perfX = 770;
  const ticket = `M${L} ${Tt} L ${R} ${Tt} L ${R} ${(Tt + B) / 2 - notch} C ${R - notch * 1.2} ${(Tt + B) / 2 - notch}, ${R - notch * 1.2} ${(Tt + B) / 2 + notch}, ${R} ${(Tt + B) / 2 + notch} L ${R} ${B} L ${L} ${B} L ${L} ${(Tt + B) / 2 + notch} C ${L + notch * 1.2} ${(Tt + B) / 2 + notch}, ${L + notch * 1.2} ${(Tt + B) / 2 - notch}, ${L} ${(Tt + B) / 2 - notch} Z`;
  const perf = Array.from({ length: 13 }, (_, i) => `M${perfX} ${Tt + 20 + i * 40} L ${perfX} ${Tt + 40 + i * 40}`).join(" ");
  const inner = `M${L + 26} ${Tt + 26} L ${perfX - 26} ${Tt + 26} L ${perfX - 26} ${B - 26} L ${L + 26} ${B - 26} Z`;
  return (
    <AbsoluteFill>
      <Sfx name="pop" at={14} vol={0.8} />
      <Sfx name="thud" at={stampAt + 2} vol={0.9} />
      <Sfx name="boop_lo" at={stampAt + 4} vol={0.5} />
      <Sfx name="boop_hi" at={58} vol={0.6} />
      <Glow glow={0.45} y="48%" />
      <AbsoluteFill style={{ alignItems: "center", paddingTop: 440 }}>
        <Cue text={s.kicker ?? "(now playing.)"} color={C.orange} at={4} />
      </AbsoluteFill>
      <svg viewBox="0 0 1080 1920" style={{ position: "absolute", inset: 0 }}>
        <Ink d={ticket} start={0} dur={22} w={6} fill="#fbf7ef" />
        <Ink d={inner} start={10} dur={18} w={3} color={C.inkSoft} />
        <Ink d={perf} start={14} dur={14} w={4} color={C.inkSoft} />
      </svg>
      {/* left side: icon + name */}
      <div style={{ position: "absolute", left: L + 60, top: Tt + 78, display: "flex", alignItems: "center", gap: 36 }}>
        {s.brand === "Ghost Light" && <div
          style={{
            width: 200,
            height: 200,
            borderRadius: 46,
            overflow: "hidden",
            transform: `scale(${iconPop}) rotate(${(1 - iconPop) * -8}deg)`,
            boxShadow: "0 18px 40px rgba(33,26,21,0.3)",
          }}
        >
          <Img src={staticFile("icon.png")} style={{ width: 200, height: 200 }} />
        </div>}
        <div style={{ position: "relative" }}>
          <Rise at={18}>
            {/* Ghost Light, or a web brand ("ActorRise" splits into Actor / Rise), no app icon for the web */}
            {(() => {
              const b = s.brand === "Ghost Light" ? ["Ghost", "Light"] : s.brand.match(/^([A-Z][a-z]+)(.*)$/)?.slice(1, 3) ?? [s.brand, ""];
              const sz = s.brand === "Ghost Light" ? 64 : 96;
              return (<>
                <div style={{ fontFamily: F.serif, fontWeight: 600, fontSize: sz, color: C.ink, lineHeight: 1 }}>{b[0]}</div>
                <div style={{ fontFamily: F.serifI, fontStyle: "italic", fontSize: sz, color: C.orange, lineHeight: 1.05 }}>{b[1]}</div>
              </>);
            })()}
          </Rise>
        </div>
      </div>
      <div style={{ position: "absolute", left: L + 60, top: Tt + 330, width: perfX - L - 110 }}>
        <Rise at={26}>
          <div style={{ fontFamily: F.type, fontStyle: "italic", fontSize: 34, color: C.inkSoft }}>{s.tagline}</div>
          <div style={{ fontFamily: F.sans, fontWeight: 600, fontSize: 26, letterSpacing: 4, color: C.ink, marginTop: 30 }}>
            ADMIT ONE ACTOR
          </div>
        </Rise>
      </div>
      {/* stub: the FREE stamp */}
      <div
        style={{
          position: "absolute",
          left: perfX + 18,
          top: (Tt + B) / 2 - 90,
          width: R - perfX - 40,
          height: 180,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          transform: `rotate(-14deg) scale(${f < stampAt ? 0 : 2.2 - 1.2 * stamp})`,
          opacity: f < stampAt ? 0 : Math.min(1, stamp * 1.5),
        }}
      >
        <div
          style={{
            border: `6px solid ${C.orange}`,
            borderRadius: 14,
            padding: "10px 18px",
            fontFamily: F.sans,
            fontWeight: 600,
            fontSize: 52,
            letterSpacing: 4,
            color: C.orange,
          }}
        >
          FREE
        </div>
      </div>
      <AbsoluteFill style={{ alignItems: "center", paddingTop: B + 70 }}>
        <Rise at={58}>
          <div style={{ fontFamily: F.serif, fontWeight: 600, fontSize: 56, color: C.ink }}>
            {s.action.includes(" on ") ? (<>{s.action.split(" on ")[0]} <span style={{ fontFamily: F.serifI, fontStyle: "italic", fontWeight: 400, color: C.orange }}>on the App Store.</span></>)
              : (<span style={{ fontFamily: F.serifI, fontStyle: "italic", fontWeight: 400, color: C.orange }}>{s.action}</span>)}
          </div>
        </Rise>
      </AbsoluteFill>
    </AbsoluteFill>
  );
};

// ---------- lobby: a row of identical Juliets ----------
const Juliet: React.FC<{ x: number; start: number; page: string; bubble: string; k: number }> = ({ x, start, page, bubble, k }) => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  const pop = spring({ frame: f - start, fps, config: { damping: 11, mass: 0.6 } });
  if (f < start) return null;
  // every Juliet mouths the same line at the same time
  const talk = Math.sin((f - 30) / 3.2) > 0.1 && f > 36;
  const bob = Math.sin((f + k * 7) / 9) * 3;
  const y0 = 690;
  const bubbleP = prog(f, 40 + k * 3, 52 + k * 3);
  return (
    <g transform={`translate(${x} ${y0 + bob}) scale(${pop}) translate(${-x} ${-y0})`}>
      {/* hair: a bun and two curls, the same on every one */}
      <circle cx={x + 26} cy={y0 - 52} r={22} fill={C.ink} />
      <path d={`M${x - 44} ${y0 + 6} C ${x - 58} ${y0 - 60}, ${x + 58} ${y0 - 60}, ${x + 44} ${y0 + 6} C ${x + 30} ${y0 - 30}, ${x - 30} ${y0 - 30}, ${x - 44} ${y0 + 6} Z`} fill={C.ink} />
      <circle cx={x} cy={y0} r={42} fill={PAPER_FILL} stroke={C.ink} strokeWidth={5} />
      <circle cx={x - 14} cy={y0 - 2} r={4.5} fill={C.ink} />
      <circle cx={x + 14} cy={y0 - 2} r={4.5} fill={C.ink} />
      {talk ? <ellipse cx={x} cy={y0 + 20} rx={8} ry={9} fill={C.ink} /> : <path d={`M${x - 8} ${y0 + 20} L ${x + 8} ${y0 + 20}`} stroke={C.ink} strokeWidth={4} strokeLinecap="round" />}
      {/* the same dress */}
      <path d={`M${x - 26} ${y0 + 44} L ${x + 26} ${y0 + 44} L ${x + 58} ${y0 + 250} L ${x - 58} ${y0 + 250} Z`} fill="rgba(20,20,20,0.06)" stroke={C.ink} strokeWidth={5} strokeLinejoin="round" />
      {/* the same page */}
      <g transform={`rotate(${k % 2 ? 4 : -4} ${x} ${y0 + 150})`}>
        <rect x={x - 46} y={y0 + 100} width={92} height={112} rx={4} fill="#ffffff" stroke={C.ink} strokeWidth={4} />
        <text x={x} y={y0 + 140} textAnchor="middle" fontFamily={F_PAPER.sans} fontWeight={600} fontSize={17} letterSpacing={1.5} fill={C.ink}>{page}</text>
        <path d={`M${x - 30} ${y0 + 160} L ${x + 30} ${y0 + 160} M${x - 30} ${y0 + 176} L ${x + 22} ${y0 + 176} M${x - 30} ${y0 + 192} L ${x + 28} ${y0 + 192}`} stroke={C.inkSoft} strokeWidth={3} strokeLinecap="round" />
      </g>
      {/* the same line, in a little bubble */}
      <g opacity={bubbleP} transform={`translate(0 ${(1 - bubbleP) * 14})`}>
        <path d={`M${x - 80} ${y0 - 160} C ${x - 82} ${y0 - 198}, ${x + 82} ${y0 - 198}, ${x + 80} ${y0 - 160} C ${x + 80} ${y0 - 128}, ${x + 20} ${y0 - 124}, ${x + 6} ${y0 - 124} L ${x - 6} ${y0 - 100} L ${x - 14} ${y0 - 124} C ${x - 40} ${y0 - 124}, ${x - 80} ${y0 - 132}, ${x - 80} ${y0 - 160} Z`} fill="#ffffff" stroke={C.ink} strokeWidth={4} strokeLinejoin="round" />
        <text x={x} y={y0 - 152} textAnchor="middle" fontFamily={F.type} fontStyle="italic" fontSize={21} fill={C.ink}>{bubble}</text>
      </g>
    </g>
  );
};

const LobbyScene: React.FC<{ s: Lobby }> = ({ s }) => {
  const f = useCurrentFrame();
  const n = s.count ?? 5;
  const xs = Array.from({ length: n }, (_, k) => 150 + (k * 710) / (n - 1)); // keep clear of the right 140px (platform UI)
  return (
    <AbsoluteFill>
      {xs.map((_, k) => (
        <Sfx key={k} name={k % 2 ? "boop_hi" : "pop"} at={8 + k * 5} vol={0.55} />
      ))}
      <Sfx name="cine/plink" at={42} vol={0.45} />
      <Sfx name="cine/plink" at={48} vol={0.4} />
      <Sfx name="cine/pong" at={58} vol={0.45} />
      {s.cue && <Sfx name="typing" at={70} frames={typeFrames(s.cue)} vol={0.45} />}
      <svg viewBox="0 0 1080 1920" style={{ position: "absolute", inset: 0 }}>
        {/* the wall, the sign, the bench */}
        <Ink d="M40 470 C 300 466, 780 474, 1040 468" start={0} dur={16} w={4} color={C.inkSoft} />
        <Ink d="M380 330 L 700 330 L 700 410 L 380 410 Z" start={2} dur={16} w={5} fill="#ffffff" />
        <Ink d="M60 952 C 380 946, 700 956, 1020 950 M90 952 L 90 1040 M990 950 L 990 1040" start={4} dur={20} w={6} />
        {xs.map((x, k) => (
          <Juliet key={k} x={x} start={8 + k * 5} page={s.page} bubble={s.bubble} k={k} />
        ))}
      </svg>
      <div style={{ position: "absolute", left: 380, top: 330, width: 320, height: 80, display: "flex", alignItems: "center", justifyContent: "center", opacity: prog(f, 10, 18), fontFamily: F_PAPER.sans, fontWeight: 600, fontSize: 30, letterSpacing: 6, color: C.ink }}>
        {s.sign ?? "AUDITIONS"}
      </div>
      <AbsoluteFill style={{ justifyContent: "flex-start", alignItems: "center", paddingTop: 1110 }}>
        <Rise at={58}>
          <Headline text={s.line} accent={s.accent} color={C.ink} size={104} />
        </Rise>
        <div style={{ height: 18 }} />
        {s.cue && <Cue text={s.cue} color={C.orange} at={70} />}
      </AbsoluteFill>
    </AbsoluteFill>
  );
};

// ---------- panel: three tired faces wake up ----------
const PanelHead: React.FC<{ x: number; start: number; awake: number; k: number }> = ({ x, start, awake, k }) => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  const pop = spring({ frame: f - start, fps, config: { damping: 14 } });
  if (f < start) return null;
  const y = 860 - awake * 18; // they sit up
  const tilt = (1 - awake) * (k === 1 ? -12 : k === 0 ? 8 : 5);
  const brow = awake * 16;
  return (
    <g transform={`translate(0 ${(1 - pop) * 80}) rotate(${tilt} ${x} ${y + 60})`} opacity={pop}>
      <path d={`M${x - 80} ${y + 210} C ${x - 84} ${y + 40}, ${x + 84} ${y + 40}, ${x + 80} ${y + 210}`} fill="rgba(20,20,20,0.06)" stroke={C.ink} strokeWidth={5} />
      <circle cx={x} cy={y} r={60} fill={PAPER_FILL} stroke={C.ink} strokeWidth={5} />
      {k === 0 && <path d={`M${x - 58} ${y - 18} C ${x - 40} ${y - 74}, ${x + 40} ${y - 74}, ${x + 58} ${y - 18} C ${x + 30} ${y - 44}, ${x - 30} ${y - 44}, ${x - 58} ${y - 18} Z`} fill={C.ink} />}
      {k === 1 && <path d={`M${x - 44} ${y - 40} l 0 -10 M${x - 22} ${y - 52} l 0 -12 M${x} ${y - 58} l 0 -12 M${x + 22} ${y - 52} l 0 -12 M${x + 44} ${y - 40} l 0 -10`} stroke={C.ink} strokeWidth={5} strokeLinecap="round" />}
      {k === 2 && <g><circle cx={x - 22} cy={y - 2} r={20} fill="none" stroke={C.ink} strokeWidth={4} /><circle cx={x + 22} cy={y - 2} r={20} fill="none" stroke={C.ink} strokeWidth={4} /><path d={`M${x - 2} ${y - 2} L ${x + 2} ${y - 2}`} stroke={C.ink} strokeWidth={4} /></g>}
      {/* brows lift */}
      <path d={`M${x - 34} ${y - 26 - brow} L ${x - 12} ${y - 30 - brow} M${x + 12} ${y - 30 - brow} L ${x + 34} ${y - 26 - brow}`} stroke={C.ink} strokeWidth={5} strokeLinecap="round" />
      {/* eyes: tired lines, then wide open */}
      {awake < 0.5 ? (
        <path d={`M${x - 30} ${y} L ${x - 14} ${y} M${x + 14} ${y} L ${x + 30} ${y}`} stroke={C.ink} strokeWidth={5} strokeLinecap="round" />
      ) : (
        <g><circle cx={x - 22} cy={y - 2} r={7 + awake * 3} fill={C.ink} /><circle cx={x + 22} cy={y - 2} r={7 + awake * 3} fill={C.ink} /></g>
      )}
      {awake < 0.5 ? (
        <path d={`M${x - 14} ${y + 30} C ${x - 4} ${y + 24}, ${x + 4} ${y + 24}, ${x + 14} ${y + 30}`} fill="none" stroke={C.ink} strokeWidth={4} strokeLinecap="round" />
      ) : (
        <path d={`M${x - 20} ${y + 24} C ${x - 8} ${y + 44}, ${x + 8} ${y + 44}, ${x + 20} ${y + 24}`} fill="none" stroke={C.ink} strokeWidth={5} strokeLinecap="round" />
      )}
    </g>
  );
};

const PanelScene: React.FC<{ s: Panel }> = ({ s }) => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  const wakeAt = s.wakeAt ?? 46;
  const bubble = prog(f, wakeAt - 14, wakeAt - 2);
  const awake = spring({ frame: f - wakeAt, fps, config: { damping: 9, mass: 0.6 } });
  const zz = f < wakeAt ? 1 : 1 - prog(f, wakeAt, wakeAt + 6);
  // a pen springs out of a hand when they wake
  const pen = spring({ frame: f - wakeAt - 2, fps, config: { damping: 12 } });
  return (
    <AbsoluteFill>
      <Sfx name="pop" at={wakeAt - 14} vol={0.6} />
      <Sfx name="cine/ping" at={wakeAt} vol={0.5} />
      <Sfx name="cine/toing" at={wakeAt + 4} vol={0.45} />
      <Sfx name="cine/tap" at={wakeAt + 18} vol={0.4} />
      {s.cue && <Sfx name="typing" at={wakeAt + 24} frames={typeFrames(s.cue)} vol={0.45} />}
      {/* the quote, from the actor (off frame, in front of the table) */}
      <div style={{ position: "absolute", left: 110, top: 250, width: 860, opacity: bubble, transform: `scale(${0.7 + 0.3 * bubble})`, transformOrigin: "50% 100%" }}>
        <svg viewBox="0 0 860 250" style={{ position: "absolute", inset: 0, width: 860, height: 250, overflow: "visible" }}>
          <path d="M40 30 C 200 14, 660 14, 820 30 C 852 34, 860 60, 858 120 C 856 180, 848 200, 820 206 C 660 220, 520 220, 470 214 L 430 262 L 420 214 C 300 216, 120 214, 40 206 C 12 200, 4 180, 2 120 C 0 60, 8 34, 40 30 Z" fill="#ffffff" stroke={C.ink} strokeWidth={5} strokeLinejoin="round" />
        </svg>
        <div style={{ position: "relative", height: 220, display: "flex", alignItems: "center", justifyContent: "center", fontFamily: F.type, fontStyle: "italic", fontSize: 54, color: C.ink, textAlign: "center", padding: "0 40px" }}>
          {s.quote}
        </div>
      </div>
      <svg viewBox="0 0 1080 1920" style={{ position: "absolute", inset: 0 }}>
        {[260, 540, 820].map((x, k) => (
          <PanelHead key={k} x={x} start={2 + k * 4} awake={awake} k={k} />
        ))}
        {/* zzz over the middle one */}
        <g opacity={zz * prog(f, 12, 20)}>
          <text x={600} y={700 - (f % 40) * 0.6} fontFamily={F_PAPER.sans} fontWeight={600} fontSize={40} fill={C.inkSoft}>z</text>
          <text x={636} y={660 - (f % 40) * 0.6} fontFamily={F_PAPER.sans} fontWeight={600} fontSize={30} fill={C.inkSoft}>z</text>
        </g>
        {/* the pen flies up */}
        {f > wakeAt && (
          <g transform={`translate(${880 + pen * 40} ${1010 - Math.sin(pen * Math.PI) * 220}) rotate(${pen * 300})`}>
            <path d="M-40 0 L 40 0" stroke={C.ink} strokeWidth={9} strokeLinecap="round" />
            <path d="M40 0 L 52 0" stroke={C.orange} strokeWidth={9} strokeLinecap="round" />
          </g>
        )}
        {/* the table, seen from the actor's side */}
        <Ink d="M70 1050 C 380 1044, 700 1054, 1010 1046 L 1000 1086 C 700 1092, 380 1088, 80 1090 Z" start={0} dur={18} w={6} fill={PAPER_FILL} />
        <Ink d="M130 1090 L 130 1180 M950 1088 L 950 1180" start={10} dur={10} w={6} />
        {/* coffee cups and paper on the table */}
        <Ink d="M330 1048 L 334 1006 L 376 1006 L 380 1048" start={14} dur={10} w={4} />
        <Ink d="M600 1046 L 700 1040 L 704 1048" start={16} dur={8} w={4} />
      </svg>
      <AbsoluteFill style={{ justifyContent: "flex-start", alignItems: "center", paddingTop: 1210 }}>
        <Rise at={wakeAt + 10}>
          <Headline text={s.line} accent={s.accent} color={C.ink} size={104} />
        </Rise>
        <div style={{ height: 18 }} />
        {s.cue && <Cue text={s.cue} color={C.orange} at={wakeAt + 24} />}
      </AbsoluteFill>
    </AbsoluteFill>
  );
};

// ---------- sides at noon: an envelope opens and the pages fly out (2026-11-10) ----------
/** A drawn envelope with a 12:00 postmark; the flap lifts and the sides fly out to the right. */
type Inbox = { type: "inbox"; seconds: number; line: string; accent: string; cue?: string; time?: string; pages?: number };
const FlyingPage: React.FC<{ at: number; k: number; x0: number; y0: number; x1: number; y1: number; label: string }> = ({ at, k, x0, y0, x1, y1, label }) => {
  const f = useCurrentFrame();
  const p = prog(f, at, at + 26);
  if (f < at) return null;
  // a soft arc: up first, then away
  const x = x0 + (x1 - x0) * p;
  const y = y0 + (y1 - y0) * p - Math.sin(p * Math.PI) * (260 + k * 60);
  const rot = (k % 2 ? 1 : -1) * (8 + 30 * p) + p * 20;
  const s = 0.6 + 0.4 * Math.min(1, p * 3);
  return (
    <g transform={`translate(${x} ${y}) rotate(${rot}) scale(${s})`}>
      <rect x={-80} y={-104} width={160} height={208} rx={6} fill="#ffffff" stroke={C.ink} strokeWidth={5} />
      <text x={0} y={-62} textAnchor="middle" fontFamily={F_PAPER.sans} fontWeight={600} fontSize={22} letterSpacing={3} fill={C.ink}>{label}</text>
      <path d="M-52 -30 L 52 -30 M-52 -4 L 40 -4 M-52 22 L 50 22 M-52 48 L 30 48" stroke={C.inkSoft} strokeWidth={5} strokeLinecap="round" />
      <path d="M-52 74 L 20 74" stroke={C.orange} strokeWidth={6} strokeLinecap="round" />
    </g>
  );
};
const InboxScene: React.FC<{ s: Inbox }> = ({ s }) => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  const n = s.pages ?? 3;
  const L = 200, R = 880, Tt = 720, B = 1120;
  const flapOpen = prog(f, 24, 36);
  const stamp = spring({ frame: f - 12, fps, config: { damping: 10, mass: 0.6 } });
  const flyAt = (k: number) => 36 + k * 9;
  // the envelope gives a little hop each time a page leaves
  const hop = Array.from({ length: n }, (_, k) => Math.max(0, 1 - Math.abs(f - flyAt(k)) / 4)).reduce((a, b) => Math.max(a, b), 0);
  const flapTip = Tt + (1 - flapOpen) * 210 - flapOpen * 150;
  return (
    <AbsoluteFill>
      <Sfx name="pop" at={4} vol={0.5} />
      <Sfx name="thud" at={13} vol={0.55} />
      <Sfx name="cine/click" at={26} vol={0.5} />
      {Array.from({ length: n }, (_, k) => (
        <Sfx key={k} name={k === n - 1 ? "cine/toing" : "cine/plink"} at={flyAt(k)} vol={0.45} />
      ))}
      {s.cue && <Sfx name="typing" at={74} frames={typeFrames(s.cue)} vol={0.4} />}
      <Glow glow={0.35} y="48%" />
      <svg viewBox="0 0 1080 1920" style={{ position: "absolute", inset: 0 }}>
        <g transform={`translate(0 ${-hop * 14})`}>
          {/* back of the envelope */}
          <Ink d={`M${L} ${Tt} L ${R} ${Tt} L ${R} ${B} L ${L} ${B} Z`} start={0} dur={20} w={6} fill="#fbf7ef" />
          {Array.from({ length: n }, (_, k) => (
            <FlyingPage key={k} at={flyAt(k)} k={k} x0={540 - 40 + k * 40} y0={Tt + 60} x1={1260 + k * 80} y1={420 + k * 160} label={k === 0 ? "SIDES" : `P. ${k + 1}`} />
          ))}
          {/* the front pocket over the pages */}
          <Ink d={`M${L} ${B} L 540 ${Tt + 210} L ${R} ${B}`} start={8} dur={14} w={5} />
          <path d={`M${L + 3} ${B - 2} L 540 ${Tt + 214} L ${R - 3} ${B - 2} Z`} fill="#fbf7ef" opacity={prog(f, 14, 22)} />
          <path d={`M${L} ${B} L 540 ${Tt + 210} L ${R} ${B}`} fill="none" stroke={C.ink} strokeWidth={5} strokeLinejoin="round" opacity={prog(f, 20, 22)} />
          {/* the flap lifts */}
          <path d={`M${L} ${Tt} L 540 ${flapTip} L ${R} ${Tt} Z`} fill={flapOpen > 0.5 ? "#f3ecdf" : "#fbf7ef"} stroke={C.ink} strokeWidth={5} strokeLinejoin="round" opacity={prog(f, 16, 22)} />
        </g>
        {/* the postmark: a clock at twelve */}
        <g transform={`translate(${R - 110} ${Tt - 150}) rotate(-12) scale(${stamp})`} opacity={Math.min(1, stamp * 1.4)}>
          <circle r={86} fill="none" stroke={C.orange} strokeWidth={6} />
          <circle r={70} fill="none" stroke={C.orange} strokeWidth={3} strokeDasharray="6 8" />
          <path d="M0 0 L 0 -48 M0 0 L 0 -34" stroke={C.orange} strokeWidth={8} strokeLinecap="round" />
          <circle r={7} fill={C.orange} />
          <text y={44} textAnchor="middle" fontFamily={F_PAPER.sans} fontWeight={600} fontSize={26} letterSpacing={2} fill={C.orange}>{s.time ?? "12:00"}</text>
        </g>
      </svg>
      <AbsoluteFill style={{ justifyContent: "flex-start", alignItems: "center", paddingTop: 1220 }}>
        <Rise at={50}>
          <Headline text={s.line} accent={s.accent} color={C.ink} size={112} />
        </Rise>
        <div style={{ height: 18 }} />
        {s.cue && <Cue text={s.cue} color={C.orange} at={74} />}
      </AbsoluteFill>
    </AbsoluteFill>
  );
};

// ---------- bring them in: the pages land in the phone, the reader's line lights ----------
type Bring = { type: "bring"; seconds: number; line: string; accent: string; cue?: string; label?: string; title?: string; partner?: string; you?: string; pages?: number };
const BringScene: React.FC<{ s: Bring }> = ({ s }) => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  const n = s.pages ?? 3;
  const X = 330, Y = 330, W = 420, H = 820;
  const body = `M${X + 60} ${Y} L ${X + W - 60} ${Y} C ${X + W - 20} ${Y}, ${X + W} ${Y + 20}, ${X + W} ${Y + 60} L ${X + W} ${Y + H - 60} C ${X + W} ${Y + H - 20}, ${X + W - 20} ${Y + H}, ${X + W - 60} ${Y + H} L ${X + 60} ${Y + H} C ${X + 20} ${Y + H}, ${X} ${Y + H - 20}, ${X} ${Y + H - 60} L ${X} ${Y + 60} C ${X} ${Y + 20}, ${X + 20} ${Y}, ${X + 60} ${Y} Z`;
  const landAt = (k: number) => 8 + k * 8 + 20;
  const lastLand = landAt(n - 1);
  const screen = prog(f, 4, 14);
  const flash = Array.from({ length: n }, (_, k) => Math.max(0, 1 - Math.abs(f - landAt(k)) / 5)).reduce((a, b) => Math.max(a, b), 0);
  const rows = prog(f, lastLand + 2, lastLand + 14);
  const lit = prog(f, lastLand + 18, lastLand + 26);
  const under = prog(f, lastLand + 34, lastLand + 46);
  // the reader's little sound wave while its line is lit
  const wave = (k: number) => 10 + Math.abs(Math.sin((f + k * 5) / 3)) * 22 * lit * (1 - under * 0.7);
  const sx = X + 18, sw = W - 36;
  return (
    <AbsoluteFill>
      {Array.from({ length: n }, (_, k) => (
        <Sfx key={k} name={k % 2 ? "boop_hi" : "pop"} at={landAt(k)} vol={0.55} />
      ))}
      <Sfx name="cine/ping" at={lastLand + 18} vol={0.5} />
      <Sfx name="pencil_short" at={lastLand + 34} vol={0.4} />
      <Sfx name="cine/tap" at={lastLand + 46} vol={0.4} />
      {s.cue && <Sfx name="typing" at={lastLand + 50} frames={typeFrames(s.cue)} vol={0.4} />}
      <Glow glow={0.5} y="38%" />
      <svg viewBox="0 0 1080 1920" style={{ position: "absolute", inset: 0 }}>
        <Ink d={body} start={0} dur={16} w={7} fill={PAPER_FILL} />
      </svg>
      <div style={{ position: "absolute", left: sx, top: Y + 18, width: sw, height: H - 36, borderRadius: 46, background: APP.bg, opacity: screen, overflow: "hidden" }}>
        <div style={{ position: "absolute", left: sw / 2 - 50, top: 14, width: 100, height: 28, borderRadius: 14, background: "#000" }} />
        <div style={{ position: "absolute", inset: 0, background: `rgba(242,207,58,${flash * 0.1})` }} />
        <div style={{ position: "absolute", left: 34, right: 34, top: 80, opacity: rows }}>
          <div style={{ fontFamily: F_PAPER.sans, fontWeight: 600, fontSize: 18, letterSpacing: 3, color: APP.dim }}>{s.label ?? "YOUR SIDES"}</div>
          <div style={{ fontFamily: F_PAPER.serifI, fontStyle: "italic", fontSize: 34, color: APP.cream, marginTop: 6, whiteSpace: "nowrap" }}>{s.title ?? "Callback, six o'clock"}</div>
          <div style={{ height: 1, background: APP.line, margin: "22px 0 28px" }} />
          {/* the reader's line, lit */}
          <div style={{ position: "relative", borderRadius: 14, padding: "16px 16px", background: `rgba(242,207,58,${0.16 * lit})`, border: `2px solid rgba(242,207,58,${0.7 * lit})` }}>
            <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
              <div style={{ fontFamily: F_PAPER.sans, fontWeight: 600, fontSize: 18, letterSpacing: 3, color: lit > 0.5 ? APP.yellow : APP.dim }}>{s.partner ?? "READER"}</div>
              <div style={{ display: "flex", gap: 4, alignItems: "center", height: 34 }}>
                {[0, 1, 2, 3, 4].map((k) => (
                  <div key={k} style={{ width: 5, height: wave(k), borderRadius: 3, background: APP.yellow, opacity: lit }} />
                ))}
              </div>
            </div>
            {[0.92, 0.78, 0.6].map((w, k) => (
              <div key={k} style={{ height: 10, width: `${w * 100}%`, borderRadius: 5, background: lit > 0.5 ? "rgba(244,234,217,0.85)" : APP.line, marginTop: 14 }} />
            ))}
          </div>
          {/* your line, the cue, underlined */}
          <div style={{ padding: "26px 16px 0" }}>
            <div style={{ fontFamily: F_PAPER.sans, fontWeight: 600, fontSize: 18, letterSpacing: 3, color: APP.cream }}>{s.you ?? "YOU"}</div>
            {[0.86, 0.52].map((w, k) => (
              <div key={k} style={{ position: "relative", height: 10, width: `${w * 100}%`, borderRadius: 5, background: APP.line, marginTop: 14 }}>
                {k === 0 && <div style={{ position: "absolute", left: 0, top: 18, height: 5, width: `${under * 100}%`, borderRadius: 3, background: C.orange }} />}
              </div>
            ))}
          </div>
          <div style={{ padding: "30px 16px 0", opacity: 0.6 }}>
            <div style={{ fontFamily: F_PAPER.sans, fontWeight: 600, fontSize: 18, letterSpacing: 3, color: APP.dim }}>{s.partner ?? "READER"}</div>
            {[0.7, 0.9].map((w, k) => (
              <div key={k} style={{ height: 10, width: `${w * 100}%`, borderRadius: 5, background: APP.line, marginTop: 14 }} />
            ))}
          </div>
        </div>
      </div>
      {/* the pages arrive from the left and slip into the screen */}
      <svg viewBox="0 0 1080 1920" style={{ position: "absolute", inset: 0 }}>
        {Array.from({ length: n }, (_, k) => {
          const at = 8 + k * 8;
          const p = prog(f, at, landAt(k));
          if (f < at || p >= 1) return null;
          const x = -200 + (540 + 200) * p;
          const y = 560 + k * 120 - Math.sin(p * Math.PI) * 220;
          const sc = 1 - 0.75 * p;
          return (
            <g key={k} transform={`translate(${x} ${y}) rotate(${(1 - p) * (k % 2 ? 40 : -30)}) scale(${sc})`} opacity={1 - prog(f, landAt(k) - 4, landAt(k))}>
              <rect x={-80} y={-104} width={160} height={208} rx={6} fill="#ffffff" stroke={C.ink} strokeWidth={5} />
              <path d="M-52 -30 L 52 -30 M-52 -4 L 40 -4 M-52 22 L 50 22 M-52 48 L 30 48" stroke={C.inkSoft} strokeWidth={5} strokeLinecap="round" />
            </g>
          );
        })}
      </svg>
      <AbsoluteFill style={{ justifyContent: "flex-start", alignItems: "center", paddingTop: 1230 }}>
        <Rise at={lastLand + 20}>
          <Headline text={s.line} accent={s.accent} color={C.ink} size={104} />
        </Rise>
        <div style={{ height: 18 }} />
        {s.cue && <Cue text={s.cue} color={C.orange} at={lastLand + 50} />}
      </AbsoluteFill>
    </AbsoluteFill>
  );
};

// ---------- the afternoon: a clock spins noon to six, a run ticks off each time round ----------
type Runs = { type: "runs"; seconds: number; line: string; accent: string; cue?: string; runs?: number; from?: number; to?: number };
const RunsScene: React.FC<{ s: Runs }> = ({ s }) => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  const runs = s.runs ?? 4;
  const from = s.from ?? 12, to = s.to ?? 18; // hours, 24h
  const cx = 540, cy = 720, r = 290;
  const spinA = 16, spinB = 16 + 92;
  const t = prog(f, spinA, spinB);
  const hours = from + (to - from) * t;
  const hourDeg = (hours % 12) * 30;
  const minDeg = (hours - from) * 360;
  const runAt = (k: number) => Math.round(spinA + ((k + 1) / runs) * (spinB - spinA));
  const settle = spring({ frame: f - spinB, fps, config: { damping: 8, mass: 0.5 } });
  const wob = f > spinB ? (1 - settle) * 6 : 0;
  const ticks = Array.from({ length: 12 }, (_, k) => {
    const a = (k * 30 * Math.PI) / 180;
    const r0 = k % 3 === 0 ? r - 46 : r - 30;
    return `M${cx + Math.sin(a) * r0} ${cy - Math.cos(a) * r0} L ${cx + Math.sin(a) * (r - 12)} ${cy - Math.cos(a) * (r - 12)}`;
  }).join(" ");
  const face = `M${cx} ${cy - r} C ${cx + r * 0.56} ${cy - r - 2}, ${cx + r + 2} ${cy - r * 0.56}, ${cx + r} ${cy} C ${cx + r - 2} ${cy + r * 0.56}, ${cx + r * 0.56} ${cy + r + 2}, ${cx} ${cy + r} C ${cx - r * 0.56} ${cy + r - 2}, ${cx - r - 2} ${cy + r * 0.56}, ${cx - r} ${cy} C ${cx - r + 2} ${cy - r * 0.56}, ${cx - r * 0.56} ${cy - r - 2}, ${cx} ${cy - r} Z`;
  const tallyX = (k: number) => 540 - ((runs - 1) * 92) / 2 + k * 92;
  const hand = (deg: number, len: number, w: number, col: string) => (
    <path d={`M${cx} ${cy + 24} L ${cx} ${cy - len}`} stroke={col} strokeWidth={w} strokeLinecap="round" transform={`rotate(${deg + wob} ${cx} ${cy})`} />
  );
  return (
    <AbsoluteFill>
      <Sfx name="cine/tick" at={spinA} vol={0.35} frames={spinB - spinA} />
      {Array.from({ length: runs }, (_, k) => (
        <Sfx key={k} name={k === runs - 1 ? "cine/toing" : "cine/ping"} at={runAt(k)} vol={0.45} />
      ))}
      {s.cue && <Sfx name="typing" at={spinB + 22} frames={typeFrames(s.cue)} vol={0.4} />}
      <Glow glow={0.4} y="38%" />
      <svg viewBox="0 0 1080 1920" style={{ position: "absolute", inset: 0 }}>
        {/* the clock on the wall: a nail, a face, the hands */}
        <Ink d={`M${cx} ${cy - r - 70} L ${cx - 60} ${cy - r + 6} M${cx} ${cy - r - 70} L ${cx + 60} ${cy - r + 6}`} start={0} dur={10} w={4} color={C.inkSoft} />
        <circle cx={cx} cy={cy - r - 70} r={9} fill={C.ink} opacity={prog(f, 2, 6)} />
        <Ink d={face} start={2} dur={20} w={7} fill="#fbf7ef" />
        <Ink d={ticks} start={10} dur={12} w={6} />
        {/* the afternoon sweeps round in orange behind the hands */}
        {t > 0 && (() => {
          const a0 = ((from % 12) * 30 * Math.PI) / 180, a1 = (hourDeg * Math.PI) / 180 + (hours >= 18 ? 0 : 0);
          const rr = r - 70;
          const large = hourDeg - (from % 12) * 30 > 180 ? 1 : 0;
          const x0 = cx + Math.sin(a0) * rr, y0 = cy - Math.cos(a0) * rr;
          const x1 = cx + Math.sin(a1) * rr, y1 = cy - Math.cos(a1) * rr;
          return <path d={`M${cx} ${cy} L ${x0} ${y0} A ${rr} ${rr} 0 ${large} 1 ${x1} ${y1} Z`} fill="rgba(232,121,43,0.16)" />;
        })()}
        <g opacity={prog(f, 14, 20)}>
          {hand(minDeg, r - 64, 8, C.ink)}
          {hand(hourDeg, r - 130, 13, C.orange)}
          <circle cx={cx} cy={cy} r={16} fill={C.ink} />
        </g>
        {/* one tally mark per run with the reader */}
        {Array.from({ length: runs }, (_, k) => (
          <Ink key={k} d={`M${tallyX(k) - 6} 1110 C ${tallyX(k) - 2} 1150, ${tallyX(k) + 4} 1190, ${tallyX(k) + 6} 1230`} start={runAt(k) - 4} dur={6} w={12} color={k === runs - 1 ? C.orange : C.ink} />
        ))}
      </svg>
      <AbsoluteFill style={{ justifyContent: "flex-start", alignItems: "center", paddingTop: 1290 }}>
        <Rise at={spinB + 6}>
          <Headline text={s.line} accent={s.accent} color={C.ink} size={104} />
        </Rise>
        <div style={{ height: 18 }} />
        {s.cue && <Cue text={s.cue} color={C.orange} at={spinB + 22} />}
      </AbsoluteFill>
    </AbsoluteFill>
  );
};


// ---------- 2026-11-12: the kitchen table, the cancelled partner, Script · Cues · Off book, ten o'clock ----------
/** A mug in ink: body, handle, optional steam. (x, y) is the bottom centre. */
const Mug: React.FC<{ x: number; y: number; start: number; steam?: number; flip?: boolean }> = ({ x, y, start, steam = 1, flip }) => {
  const f = useCurrentFrame();
  const s = flip ? -1 : 1;
  const body = `M${x - 62} ${y - 150} L ${x + 62} ${y - 150} L ${x + 54} ${y - 10} C ${x + 52} ${y + 2}, ${x + 44} ${y + 6}, ${x + 34} ${y + 6} L ${x - 34} ${y + 6} C ${x - 44} ${y + 6}, ${x - 52} ${y + 2}, ${x - 54} ${y - 10} Z`;
  const handle = `M${x + s * 60} ${y - 120} C ${x + s * 120} ${y - 124}, ${x + s * 118} ${y - 40}, ${x + s * 56} ${y - 44}`;
  return (
    <>
      <Ink d={body} start={start} dur={14} w={6} fill="#fbf7ef" />
      <Ink d={handle} start={start + 8} dur={8} w={6} />
      {[0, 1].map((k) => {
        const sx = x - 20 + k * 40;
        const wob = Math.sin((f + k * 20) / 8) * 10;
        const d = `M${sx} ${y - 172} C ${sx + 20 + wob} ${y - 200}, ${sx - 20 - wob} ${y - 230}, ${sx + wob * 0.5} ${y - 262}`;
        return <path key={k} d={d} fill="none" stroke={C.inkSoft} strokeWidth={5} strokeLinecap="round" opacity={steam * prog(f, start + 16, start + 26) * (0.6 + 0.4 * Math.sin((f + k * 13) / 10))} />;
      })}
    </>
  );
};

/** The script on the table: a few pages, slightly fanned. */
const Pages: React.FC<{ x: number; y: number; start: number; label?: string }> = ({ x, y, start, label = "SCENE" }) => {
  const f = useCurrentFrame();
  const o = prog(f, start, start + 10);
  return (
    <g opacity={o} transform={`translate(0 ${(1 - o) * 20})`}>
      {[-6, 3].map((r, k) => (
        <g key={k} transform={`rotate(${r} ${x} ${y - 30})`}>
          <path d={`M${x - 120} ${y - 26} L ${x + 120} ${y - 26} L ${x + 132} ${y + 2} L ${x - 132} ${y + 2} Z`} fill="#ffffff" stroke={C.ink} strokeWidth={5} strokeLinejoin="round" />
        </g>
      ))}
      <path d={`M${x - 110} ${y - 30} L ${x + 110} ${y - 30} L ${x + 124} ${y} L ${x - 124} ${y} Z`} fill="#ffffff" stroke={C.ink} strokeWidth={5} strokeLinejoin="round" />
      <text x={x} y={y - 8} textAnchor="middle" fontFamily={F_PAPER.sans} fontWeight={600} fontSize={20} letterSpacing={4} fill={C.ink}>{label}</text>
    </g>
  );
};

type Kitchen = { type: "kitchen"; seconds: number; line: string; accent: string; cue?: string; text: string; buzzAt?: number; slideAt?: number };
const KitchenScene: React.FC<{ s: Kitchen }> = ({ s }) => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  const buzzAt = s.buzzAt ?? 66, slideAt = s.slideAt ?? 112;
  const TY = 1010; // table top
  const buzz = f >= buzzAt && f < buzzAt + 26 ? Math.sin(f * 2.6) * 7 * (f < buzzAt + 10 || f > buzzAt + 14 ? 1 : 0) : 0;
  const bub = spring({ frame: f - (buzzAt + 6), fps, config: { damping: 11, mass: 0.6 } });
  const slide = prog(f, slideAt, slideAt + 18);
  const bx = 780 + slide * 520;
  return (
    <AbsoluteFill>
      <Sfx name="cine/tap" at={18} vol={0.35} />
      <Sfx name="boop_lo" at={buzzAt} vol={0.55} />
      <Sfx name="boop_lo" at={buzzAt + 14} vol={0.55} />
      <Sfx name="pop" at={buzzAt + 6} vol={0.55} />
      <Sfx name="slide" at={slideAt} vol={0.5} />
      {s.cue && <Sfx name="typing" at={slideAt + 22} frames={typeFrames(s.cue)} vol={0.4} />}
      <Glow glow={0.35} y="44%" />
      <svg viewBox="0 0 1080 1920" style={{ position: "absolute", inset: 0 }}>
        {/* the pendant lamp over the table */}
        <Ink d="M540 0 L 540 300" start={0} dur={8} w={4} color={C.inkSoft} />
        <Ink d="M470 360 C 470 300, 610 300, 610 360 Z" start={4} dur={10} w={6} fill="#fbf7ef" />
        <circle cx={540} cy={372} r={14} fill={C.orange} opacity={prog(f, 12, 18)} />
        {/* the table */}
        <Ink d={`M60 ${TY} L 1020 ${TY}`} start={2} dur={14} w={7} />
        <Ink d={`M60 ${TY + 30} L 1020 ${TY + 30}`} start={8} dur={14} w={4} color={C.inkSoft} />
        <Ink d={`M140 ${TY + 30} L 150 ${TY + 200} M940 ${TY + 30} L 930 ${TY + 200}`} start={12} dur={10} w={6} />
        <Pages x={520} y={TY} start={22} label="SCENE 4" />
        <Mug x={260} y={TY} start={14} />
        <g transform={`translate(${bx - 780} 0) rotate(${slide * 6} 780 ${TY})`}>
          <Mug x={780} y={TY} start={18} steam={1 - prog(f, slideAt - 10, slideAt)} flip />
        </g>
        {/* the phone face up on the table, buzzing */}
        <g transform={`translate(${buzz} 0)`}>
          <path d={`M600 ${TY - 4} L 720 ${TY - 4} L 734 ${TY - 26} L 586 ${TY - 26} Z`} fill={APP.bg} stroke={C.ink} strokeWidth={5} strokeLinejoin="round" opacity={prog(f, 26, 32)} />
          {f >= buzzAt && f < buzzAt + 26 && (
            <path d={`M570 ${TY - 50} L 556 ${TY - 66} M750 ${TY - 50} L 764 ${TY - 66} M660 ${TY - 46} L 660 ${TY - 70}`} stroke={C.orange} strokeWidth={5} strokeLinecap="round" />
          )}
        </g>
        {/* the text, in a bubble */}
        <g transform={`translate(660 ${TY - 120}) scale(${Math.max(0, bub)}) translate(-660 ${-(TY - 120)})`} opacity={Math.min(1, Math.max(0, bub) * 1.4)}>
          <path d={`M330 ${TY - 330} L 990 ${TY - 330} C 1012 ${TY - 330}, 1020 ${TY - 320}, 1020 ${TY - 300} L 1020 ${TY - 190} C 1020 ${TY - 170}, 1012 ${TY - 160}, 990 ${TY - 160} L 700 ${TY - 160} L 668 ${TY - 112} L 652 ${TY - 160} L 330 ${TY - 160} C 308 ${TY - 160}, 300 ${TY - 170}, 300 ${TY - 190} L 300 ${TY - 300} C 300 ${TY - 320}, 308 ${TY - 330}, 330 ${TY - 330} Z`} fill="#ffffff" stroke={C.ink} strokeWidth={5} strokeLinejoin="round" />
          <text x={660} y={TY - 228} textAnchor="middle" fontFamily={F.type} fontStyle="italic" fontSize={46} fill={C.ink}>{s.text}</text>
        </g>
      </svg>
      <AbsoluteFill style={{ justifyContent: "flex-start", alignItems: "center", paddingTop: 1240 }}>
        <Rise at={buzzAt + 20}>
          <Headline text={s.line} accent={s.accent} color={C.ink} size={112} />
        </Rise>
        <div style={{ height: 18 }} />
        {s.cue && <Cue text={s.cue} color={C.orange} at={slideAt + 22} />}
      </AbsoluteFill>
    </AbsoluteFill>
  );
};

/** The phone: the partner's line always shown, yours fades from Script to Cues to Off book; "line?" gives the next words. */
type BookMode = { type: "book"; seconds: number; line: string; accent: string; cue?: string; cuesAt?: number; offAt?: number; askAt?: number; ask?: string; partner?: string; you?: string };
const BookScene: React.FC<{ s: BookMode }> = ({ s }) => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  const cuesAt = s.cuesAt ?? 70, offAt = s.offAt ?? 110, askAt = s.askAt ?? 150;
  const X = 300, Y = 250, W = 480, H = 900;
  const body = `M${X + 64} ${Y} L ${X + W - 64} ${Y} C ${X + W - 20} ${Y}, ${X + W} ${Y + 20}, ${X + W} ${Y + 64} L ${X + W} ${Y + H - 64} C ${X + W} ${Y + H - 20}, ${X + W - 20} ${Y + H}, ${X + W - 64} ${Y + H} L ${X + 64} ${Y + H} C ${X + 20} ${Y + H}, ${X} ${Y + H - 20}, ${X} ${Y + H - 64} L ${X} ${Y + 64} C ${X} ${Y + 20}, ${X + 20} ${Y}, ${X + 64} ${Y} Z`;
  const screen = prog(f, 4, 14);
  const mode = f < cuesAt ? 0 : f < offAt ? 1 : 2;
  // the pill under the active tab slides
  const tabX = interpolate(prog(f, cuesAt, cuesAt + 8) + prog(f, offAt, offAt + 8), [0, 1, 2], [0, 1, 2]);
  const lit = prog(f, 16, 24) * (1 - prog(f, cuesAt - 6, cuesAt));
  const wave = (k: number) => 8 + Math.abs(Math.sin((f + k * 5) / 3)) * 20 * lit;
  // your words: three rows of word widths (px). Cues keeps the first two words of the first row.
  const rows = [[70, 46, 92, 58], [84, 40, 66, 96], [56, 88, 50]];
  const flat = rows.flatMap((r, ri) => r.map((w, wi) => ({ w, ri, wi })));
  const giveFrom = 0, giveN = 3; // "line?" gives the first three words
  const giveAt = (k: number) => askAt + 12 + k * 5;
  const sayAt = (k: number) => askAt + 36 + (k - giveN) * 4;
  const ask = spring({ frame: f - askAt, fps, config: { damping: 11, mass: 0.6 } });
  const sx = X + 20, sw = W - 40;
  const TABS = ["Script", "Cues", "Off book"];
  return (
    <AbsoluteFill>
      <Sfx name="cine/ping" at={16} vol={0.4} />
      <Sfx name="cine/switch" at={cuesAt} vol={0.55} />
      <Sfx name="cine/switch" at={offAt} vol={0.55} />
      <Sfx name="pop" at={askAt} vol={0.45} />
      {Array.from({ length: giveN }, (_, k) => <Sfx key={k} name="cine/plink" at={giveAt(k)} vol={0.4} />)}
      <Sfx name="cine/toing" at={sayAt(flat.length - 1) + 4} vol={0.45} />
      {s.cue && <Sfx name="typing" at={offAt + 10} frames={typeFrames(s.cue)} vol={0.4} />}
      <Glow glow={0.5} y="36%" />
      <svg viewBox="0 0 1080 1920" style={{ position: "absolute", inset: 0 }}>
        <Ink d={body} start={0} dur={16} w={7} fill={PAPER_FILL} />
      </svg>
      <div style={{ position: "absolute", left: sx, top: Y + 20, width: sw, height: H - 40, borderRadius: 48, background: APP.bg, opacity: screen, overflow: "hidden" }}>
        <div style={{ position: "absolute", left: sw / 2 - 52, top: 14, width: 104, height: 28, borderRadius: 14, background: "#000" }} />
        {/* Script · Cues · Off book */}
        <div style={{ position: "absolute", left: 26, right: 26, top: 72, height: 62, borderRadius: 31, border: `2px solid ${APP.line}` }}>
          <div style={{ position: "absolute", top: 4, bottom: 4, left: `calc(4px + ${tabX} * (100% - 8px) / 3)`, width: "calc((100% - 8px) / 3)", borderRadius: 27, background: C.orange }} />
          <div style={{ position: "absolute", inset: 0, display: "flex" }}>
            {TABS.map((t, k) => (
              <div key={t} style={{ flex: 1, display: "flex", alignItems: "center", justifyContent: "center", fontFamily: F_PAPER.sans, fontWeight: 600, fontSize: 23, color: k === mode ? "#1b120c" : APP.dim, whiteSpace: "nowrap" }}>{t}</div>
            ))}
          </div>
        </div>
        <div style={{ position: "absolute", left: 30, right: 30, top: 178 }}>
          {/* the partner's line: always shown, read aloud */}
          <div style={{ borderRadius: 14, padding: "16px 16px", background: `rgba(242,207,58,${0.16 * lit})`, border: `2px solid rgba(242,207,58,${0.7 * lit})` }}>
            <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
              <div style={{ fontFamily: F_PAPER.sans, fontWeight: 600, fontSize: 18, letterSpacing: 3, color: lit > 0.5 ? APP.yellow : APP.dim }}>{s.partner ?? "PARTNER"}</div>
              <div style={{ display: "flex", gap: 4, alignItems: "center", height: 30 }}>
                {[0, 1, 2, 3, 4].map((k) => <div key={k} style={{ width: 5, height: wave(k), borderRadius: 3, background: APP.yellow, opacity: lit }} />)}
              </div>
            </div>
            {[0.94, 0.72].map((w, k) => <div key={k} style={{ height: 11, width: `${w * 100}%`, borderRadius: 5, background: "rgba(244,234,217,0.8)", marginTop: 14 }} />)}
          </div>
          {/* your line */}
          <div style={{ padding: "34px 16px 0" }}>
            <div style={{ fontFamily: F_PAPER.sans, fontWeight: 600, fontSize: 18, letterSpacing: 3, color: APP.cream }}>{s.you ?? "YOU"}</div>
            {rows.map((r, ri) => (
              <div key={ri} style={{ display: "flex", gap: 12, marginTop: 18 }}>
                {r.map((w, wi) => {
                  const k = flat.findIndex((q) => q.ri === ri && q.wi === wi);
                  const given = k >= giveFrom && k < giveFrom + giveN && f >= giveAt(k);
                  const said = k >= giveN && f >= sayAt(k);
                  const shown = mode === 0 || (mode === 1 && ri === 0 && wi < 2) || given || said;
                  const pop = given ? spring({ frame: f - giveAt(k), fps, config: { damping: 9, mass: 0.4 } }) : 1;
                  return (
                    <div key={wi} style={{ width: w * 1.15, height: 22, borderRadius: 6,
                      background: given ? C.orange : shown ? "rgba(244,234,217,0.85)" : "transparent",
                      border: shown || given ? "none" : `2px dashed ${APP.line}`,
                      transform: `scale(${given ? 0.6 + 0.4 * pop : 1})` }} />
                  );
                })}
              </div>
            ))}
          </div>
          <div style={{ padding: "40px 16px 0", opacity: 0.55 }}>
            <div style={{ fontFamily: F_PAPER.sans, fontWeight: 600, fontSize: 18, letterSpacing: 3, color: APP.dim }}>{s.partner ?? "PARTNER"}</div>
            {[0.8, 0.6].map((w, k) => <div key={k} style={{ height: 11, width: `${w * 100}%`, borderRadius: 5, background: "rgba(244,234,217,0.55)", marginTop: 14 }} />)}
          </div>
        </div>
      </div>
      {/* the whisper, outside the phone */}
      <svg viewBox="0 0 1080 1920" style={{ position: "absolute", inset: 0 }}>
        <g transform={`translate(190 690) scale(${Math.max(0, ask)}) translate(-190 -690)`} opacity={Math.min(1, Math.max(0, ask) * 1.4) * (1 - prog(f, askAt + 60, askAt + 72))}>
          <path d="M80 600 C 60 600, 52 610, 52 630 L 52 700 C 52 720, 60 730, 80 730 L 220 730 L 282 778 L 250 730 L 270 730 C 290 730, 298 720, 298 700 L 298 630 C 298 610, 290 600, 270 600 Z" fill="#ffffff" stroke={C.ink} strokeWidth={5} strokeLinejoin="round" />
          <text x={175} y={682} textAnchor="middle" fontFamily={F.type} fontStyle="italic" fontSize={50} fill={C.ink}>{s.ask ?? "line?"}</text>
        </g>
      </svg>
      <AbsoluteFill style={{ justifyContent: "flex-start", alignItems: "center", paddingTop: 1230 }}>
        <Rise at={cuesAt - 10}>
          <Headline text={s.line} accent={s.accent} color={C.ink} size={92} />
        </Rise>
        <div style={{ height: 14 }} />
        {s.cue && <Cue text={s.cue} color={C.orange} at={offAt + 10} />}
      </AbsoluteFill>
    </AbsoluteFill>
  );
};

/** Back at the table at ten: one mug, the phone propped against it, the clock clicks over, a stamp on the script. */
type Ten = { type: "ten"; seconds: number; line: string; accent: string; cue?: string; stamp?: string; tickAt?: number };
const TenScene: React.FC<{ s: Ten }> = ({ s }) => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  const tickAt = s.tickAt ?? 34;
  const TY = 1010, cx = 540, cy = 470, r = 190;
  // 9:58, 9:59, 10:00: the minute hand clicks twice
  const mins = 58 + (f >= tickAt - 16 ? 1 : 0) + (f >= tickAt ? 1 : 0);
  const kick = (at: number) => (f >= at ? (1 - spring({ frame: f - at, fps, config: { damping: 7, mass: 0.4 } })) * 5 : 0);
  const minDeg = mins * 6 + kick(tickAt - 16) + kick(tickAt);
  const hourDeg = (9 + mins / 60) * 30;
  const stamp = spring({ frame: f - (tickAt + 14), fps, config: { damping: 10, mass: 0.6 } });
  const face = `M${cx} ${cy - r} C ${cx + r * 0.56} ${cy - r - 2}, ${cx + r + 2} ${cy - r * 0.56}, ${cx + r} ${cy} C ${cx + r - 2} ${cy + r * 0.56}, ${cx + r * 0.56} ${cy + r + 2}, ${cx} ${cy + r} C ${cx - r * 0.56} ${cy + r - 2}, ${cx - r - 2} ${cy + r * 0.56}, ${cx - r} ${cy} C ${cx - r + 2} ${cy - r * 0.56}, ${cx - r * 0.56} ${cy - r - 2}, ${cx} ${cy - r} Z`;
  const ticks = Array.from({ length: 12 }, (_, k) => {
    const a = (k * 30 * Math.PI) / 180;
    const r0 = k % 3 === 0 ? r - 34 : r - 22;
    return `M${cx + Math.sin(a) * r0} ${cy - Math.cos(a) * r0} L ${cx + Math.sin(a) * (r - 10)} ${cy - Math.cos(a) * (r - 10)}`;
  }).join(" ");
  const hand = (deg: number, len: number, w: number, col: string) => (
    <path d={`M${cx} ${cy + 18} L ${cx} ${cy - len}`} stroke={col} strokeWidth={w} strokeLinecap="round" transform={`rotate(${deg} ${cx} ${cy})`} />
  );
  return (
    <AbsoluteFill>
      <Sfx name="cine/tick" at={tickAt - 16} vol={0.5} />
      <Sfx name="cine/tick" at={tickAt} vol={0.55} />
      <Sfx name="thud" at={tickAt + 15} vol={0.7} />
      <Sfx name="cine/toing" at={tickAt + 18} vol={0.4} />
      {s.cue && <Sfx name="typing" at={tickAt + 34} frames={typeFrames(s.cue)} vol={0.4} />}
      <Glow glow={0.5} y="58%" />
      <svg viewBox="0 0 1080 1920" style={{ position: "absolute", inset: 0 }}>
        <Ink d={face} start={0} dur={16} w={7} fill="#fbf7ef" />
        <Ink d={ticks} start={8} dur={10} w={5} />
        <g opacity={prog(f, 10, 16)}>
          {hand(hourDeg, r - 90, 12, C.orange)}
          {hand(minDeg, r - 44, 7, C.ink)}
          <circle cx={cx} cy={cy} r={13} fill={C.ink} />
        </g>
        <Ink d={`M60 ${TY} L 1020 ${TY}`} start={2} dur={12} w={7} />
        <Ink d={`M60 ${TY + 30} L 1020 ${TY + 30}`} start={6} dur={12} w={4} color={C.inkSoft} />
        <Mug x={300} y={TY} start={8} steam={0.5} />
        {/* the phone propped against the mug, screen glowing */}
        <g opacity={prog(f, 12, 20)} transform={`rotate(-10 430 ${TY})`}>
          <rect x={380} y={TY - 236} width={124} height={232} rx={18} fill={APP.bg} stroke={C.ink} strokeWidth={5} />
          <rect x={396} y={TY - 214} width={92} height={10} rx={5} fill={C.orange} />
          <rect x={396} y={TY - 190} width={70} height={8} rx={4} fill="rgba(244,234,217,0.7)" />
          <rect x={396} y={TY - 172} width={84} height={8} rx={4} fill="rgba(244,234,217,0.7)" />
        </g>
        <Pages x={720} y={TY} start={14} label="SCENE 4" />
        {/* the stamp lands on the script */}
        <g transform={`translate(720 ${TY - 110}) rotate(-10) scale(${f < tickAt + 14 ? 0 : 2 - stamp})`} opacity={f < tickAt + 14 ? 0 : Math.min(1, stamp * 1.5)}>
          <rect x={-150} y={-46} width={300} height={92} rx={12} fill="rgba(251,247,239,0.9)" stroke={C.orange} strokeWidth={7} />
          <text x={0} y={18} textAnchor="middle" fontFamily={F_PAPER.sans} fontWeight={600} fontSize={50} letterSpacing={5} fill={C.orange}>{s.stamp ?? "OFF BOOK"}</text>
        </g>
      </svg>
      <AbsoluteFill style={{ justifyContent: "flex-start", alignItems: "center", paddingTop: 1240 }}>
        <Rise at={tickAt + 6}>
          <Headline text={s.line} accent={s.accent} color={C.ink} size={112} />
        </Rise>
        <div style={{ height: 18 }} />
        {s.cue && <Cue text={s.cue} color={C.orange} at={tickAt + 34} />}
      </AbsoluteFill>
    </AbsoluteFill>
  );
};

/** Pencil speed streaks that sweep across while the camera moves. */
const Streaks: React.FC<{ seed: number }> = ({ seed }) => {
  const f = useCurrentFrame();
  const rows = [0, 1, 2, 3, 4, 5, 6].map((k) => {
    const r = Math.sin((seed + 1) * 97.3 + k * 13.7) * 0.5 + 0.5;
    const y = 260 + k * 220 + r * 90;
    const w = 3 + Math.round(r * 5);
    const len = 0.45 + r * 0.4;
    const delay = Math.round(r * 5);
    const d = `M1180 ${y} C 900 ${y - 8 + r * 16}, 500 ${y + 10 - r * 20}, -100 ${y + 4}`;
    return { d, w, len, delay, orange: k === 2 + (seed % 3) };
  });
  return (
    <svg viewBox="0 0 1080 1920" style={{ position: "absolute", inset: 0 }}>
      {rows.map((r, i) => {
        const p = interpolate(f - r.delay, [0, T + 2], [0, 1 + r.len], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
        const head = Math.min(1, p);
        const tail = Math.max(0, p - r.len);
        if (head <= tail) return null;
        const total = 1400;
        return (
          <path
            key={i}
            d={r.d}
            fill="none"
            stroke={r.orange ? C.orange : C.ink}
            strokeOpacity={r.orange ? 0.7 : 0.4}
            strokeWidth={r.w}
            strokeLinecap="round"
            pathLength={total}
            strokeDasharray={`${(head - tail) * total} ${total * 2}`}
            strokeDashoffset={-tail * total}
          />
        );
      })}
    </svg>
  );
};

// ---------- one continuous sheet: the camera slides from scene to scene ----------

/** One ink thread along the bottom of the whole sheet, drawing ahead of the camera,
 * with a little loop at every scene boundary. It ties the scenes into one take. */
const Thread: React.FC<{ slots: number; cam: number }> = ({ slots, cam }) => {
  const y = 1810;
  let d = `M-60 ${y}`;
  for (let k = 0; k < slots; k++) {
    const x0 = k * 1080;
    // a soft wave through the scene
    d += ` C ${x0 + 200} ${y - 22}, ${x0 + 420} ${y + 22}, ${x0 + 620} ${y}`;
    d += ` C ${x0 + 760} ${y - 16}, ${x0 + 900} ${y + 14}, ${x0 + 1010} ${y}`;
    if (k < slots - 1) {
      const bx = x0 + 1080;
      // the loop at the boundary
      d += ` C ${bx + 40} ${y - 6}, ${bx + 70} ${y - 70}, ${bx + 30} ${y - 90}`;
      d += ` C ${bx - 10} ${y - 108}, ${bx - 50} ${y - 60}, ${bx - 10} ${y - 30}`;
      d += ` C ${bx + 20} ${y - 6}, ${bx + 50} ${y + 2}, ${bx + 70} ${y}`;
    }
  }
  d += ` L ${slots * 1080 + 80} ${y}`;
  const totalW = slots * 1080 + 140;
  const head = Math.min(1, Math.max(0, (cam + 860 + 60) / totalW));
  const L = 10000;
  return (
    <svg
      viewBox={`0 0 ${totalW} 1920`}
      style={{ position: "absolute", left: 0, top: 0, width: totalW, height: 1920, transform: `translateX(${-cam}px)` }}
    >
      <path
        d={d}
        fill="none"
        stroke={C.ink}
        strokeOpacity={0.55}
        strokeWidth={5}
        strokeLinecap="round"
        pathLength={L}
        strokeDasharray={`${head * L} ${L}`}
      />
    </svg>
  );
};


// ---------- the funny callback: a laptop email, a folder of tragedies, the floor (2026-11-14) ----------
/** A drawn face that gets more desperate: panic 0..1 adds sweat drops, wide eyes and a wobbly mouth;
 *  hope 0..1 turns it into a grin (lit by a phone). */
const Face: React.FC<{ x: number; y: number; r?: number; panic?: number; hope?: number; tilt?: number; start?: number }> = ({ x, y, r = 78, panic = 0, hope = 0, tilt = 0, start = 0 }) => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  const pop = spring({ frame: f - start, fps, config: { damping: 12, mass: 0.6 } });
  if (f < start) return null;
  const k = r / 78;
  const eye = 6 + panic * 6 - hope * 1;
  const drops = Math.round(panic * 3);
  const shake = panic > 0.6 ? Math.sin(f * 1.9) * 3 * panic : 0;
  return (
    <g transform={`translate(${x + shake} ${y}) rotate(${tilt}) scale(${k * pop})`}>
      <circle cx={0} cy={0} r={78} fill={PAPER_FILL} stroke={C.ink} strokeWidth={6} />
      {/* hair */}
      <path d="M-74 -18 C -70 -80, 60 -96, 76 -24 C 50 -52, -20 -60, -74 -18 Z" fill={DARK() ? "#b9823f" : C.ink} />
      {/* brows: up in panic, relaxed in hope */}
      <path d={`M-40 ${-26 - panic * 12} L -14 ${-30 - panic * 4 + hope * 4} M14 ${-30 - panic * 4 + hope * 4} L 40 ${-26 - panic * 12}`} stroke={C.ink} strokeWidth={6} strokeLinecap="round" />
      <circle cx={-26} cy={-4} r={eye} fill={C.ink} />
      <circle cx={26} cy={-4} r={eye} fill={C.ink} />
      {hope > 0.5 ? (
        <path d="M-30 26 C -14 52, 14 52, 30 26 Z" fill={C.ink} stroke={C.ink} strokeWidth={5} strokeLinejoin="round" />
      ) : panic > 0.3 ? (
        <path d={`M-28 38 C -18 ${28 + Math.sin(f / 2) * 4}, -8 ${46 - Math.sin(f / 2) * 4}, 0 36 C 8 ${28 + Math.sin(f / 2) * 4}, 18 ${46 - Math.sin(f / 2) * 4}, 28 36`} fill="none" stroke={C.ink} strokeWidth={5} strokeLinecap="round" />
      ) : (
        <path d="M-22 30 C -8 40, 8 40, 22 30" fill="none" stroke={C.ink} strokeWidth={5} strokeLinecap="round" />
      )}
      {Array.from({ length: drops }, (_, i) => {
        const dy = ((f * 1.4 + i * 17) % 40);
        return <path key={i} d={`M${86 + i * 16} ${-40 + i * 26 + dy} c -8 12, -8 22, 0 22 c 8 0, 8 -10, 0 -22 Z`} fill="#bfe3f2" stroke={C.ink} strokeWidth={3} />;
      })}
    </g>
  );
};

/** The callback email arrives on a drawn laptop; the key word gets circled; you peek over the lid. */
type Callback = { type: "callback"; seconds: number; line: string; accent: string; cue?: string; from: string; subject: string; body: string; mark?: string };
const CallbackScene: React.FC<{ s: Callback }> = ({ s }) => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  const L = 190, R = 890, Tt = 600, B = 1040;
  const ping = spring({ frame: f - 14, fps, config: { damping: 9, mass: 0.5 } });
  const bodyAt = 30;
  const lines = s.body.split("\n");
  const shown = Math.max(0, Math.floor((f - bodyAt) / 0.7));
  const bodyLen = s.body.replace(/\n/g, "").length;
  const markAt = Math.round(bodyAt + bodyLen * 0.7 + 4);
  let used = 0;
  return (
    <AbsoluteFill>
      <Sfx name="chime" at={14} vol={0.7} />
      <Sfx name="typing" at={bodyAt} frames={Math.ceil(bodyLen * 0.7)} vol={0.4} />
      <Sfx name="pencil_short" at={markAt} vol={0.5} />
      <Sfx name="cine/toing" at={markAt + 8} vol={0.45} />
      {s.cue && <Sfx name="boop_hi" at={markAt + 18} vol={0.5} />}
      <Glow glow={0.45} y="42%" />
      <svg viewBox="0 0 1080 1920" style={{ position: "absolute", inset: 0 }}>
        {/* the laptop: lid, screen, base on a desk */}
        <Ink d={`M${L} ${Tt + 20} C ${L} ${Tt}, ${L + 10} ${Tt - 4}, ${L + 30} ${Tt - 4} L ${R - 30} ${Tt - 2} C ${R - 10} ${Tt - 2}, ${R} ${Tt + 8}, ${R} ${Tt + 26} L ${R + 2} ${B} L ${L - 2} ${B + 2} Z`} start={0} dur={20} w={6} fill="#fbf7ef" />
        <Ink d={`M${L - 70} ${B + 2} L ${R + 70} ${B} L ${R + 30} ${B + 46} L ${L - 30} ${B + 48} Z`} start={10} dur={14} w={6} fill={PAPER_FILL} />
        <Ink d={`M60 ${B + 50} C 380 ${B + 46}, 700 ${B + 54}, 1020 ${B + 48}`} start={14} dur={14} w={4} color={C.inkSoft} />
        <Ink d={`M${L + 40} ${Tt + 150} C ${L + 260} ${Tt + 146}, ${R - 260} ${Tt + 154}, ${R - 40} ${Tt + 150}`} start={20} dur={10} w={3} color={C.inkSoft} />
        <circle cx={R - 50} cy={Tt + 46} r={18 * ping} fill={C.orange} stroke={C.ink} strokeWidth={ping > 0.05 ? 4 : 0} />
        {/* the circle around the key word */}
        {s.mark && <Ink d="M628 802 C 678 776, 808 778, 824 820 C 838 862, 738 892, 668 886 C 598 880, 578 850, 600 822 C 614 806, 638 798, 668 794" start={markAt} dur={12} w={6} color={C.orange} />}
        {/* you, peeking over the lid */}
        <Face x={150} y={1180} r={78} panic={prog(f, markAt + 6, markAt + 30) * 0.75} start={markAt - 6} tilt={-8} />
      </svg>
      <AbsoluteFill style={{ alignItems: "center", paddingTop: 280 }}>
        <Rise at={8}>
          <Headline text={s.line} accent={s.accent} color={C.ink} size={104} />
        </Rise>
      </AbsoluteFill>
      <div style={{ position: "absolute", left: L + 40, top: Tt + 30, width: R - L - 120 }}>
        <Rise at={16}>
          <div style={{ fontFamily: F.sans, fontWeight: 600, fontSize: 24, letterSpacing: 3, color: C.inkSoft }}>{s.from}</div>
          <div style={{ fontFamily: F.serifI, fontStyle: "italic", fontSize: 44, color: C.ink, lineHeight: 1.15 }}>{s.subject}</div>
        </Rise>
      </div>
      <div style={{ position: "absolute", left: L + 70, top: Tt + 200, width: R - L - 120 }}>
        {lines.map((l, i) => {
          const from = used;
          used += l.length;
          const vis = l.slice(0, Math.max(0, Math.min(l.length, shown - from)));
          return (
            <div key={i} style={{ fontFamily: F.type, fontStyle: "italic", fontSize: 58, color: C.ink, lineHeight: "92px", minHeight: 92 }}>{vis}</div>
          );
        })}
      </div>
      {s.cue && (
        <div style={{ position: "absolute", left: 300, right: 60, top: 1210 }}>
          <Cue text={s.cue} color={C.orange} at={markAt + 18} />
        </div>
      )}
    </AbsoluteFill>
  );
};

/** Your folder of speeches: the page flips, and flips, and every one gets a TRAGIC stamp. */
type FolderPage = { name: string; play: string; quote: string; icon: "blood" | "river" | "skull" | "dagger" };
type Folder = { type: "folder"; seconds: number; line: string; accent: string; cue?: string; pages: FolderPage[]; stamp?: string; every?: number; first?: number; flips?: number[] };
const PageIcon: React.FC<{ icon: FolderPage["icon"]; x: number; y: number }> = ({ icon, x, y }) => (
  <g transform={`translate(${x} ${y})`}>
    {icon === "blood" && <g><path d="M0 -50 C -30 -6, -36 14, -36 26 C -36 48, -18 60, 0 60 C 18 60, 36 48, 36 26 C 36 14, 30 -6, 0 -50 Z" fill="#c8402a" stroke={C.ink} strokeWidth={5} /><path d="M54 30 c -8 12, -8 20, 0 20 c 8 0, 8 -8, 0 -20 Z" fill="#c8402a" stroke={C.ink} strokeWidth={4} /></g>}
    {icon === "river" && <g><path d="M-80 30 C -60 14, -40 46, -20 30 C 0 14, 20 46, 40 30 C 60 14, 80 46, 100 30 M-80 60 C -60 44, -40 76, -20 60 C 0 44, 20 76, 40 60 C 60 44, 80 76, 100 60" fill="none" stroke="#3d7fa6" strokeWidth={6} strokeLinecap="round" /><circle cx={0} cy={-20} r={14} fill={C.orange} stroke={C.ink} strokeWidth={4} /><path d="M0 -6 L 0 22 M-16 -30 l -14 -10 M16 -30 l 14 -10" stroke={C.ink} strokeWidth={4} strokeLinecap="round" /></g>}
    {icon === "skull" && <g><path d="M-42 10 C -50 -50, 50 -50, 42 10 C 40 26, 30 30, 26 36 L 26 52 L -26 52 L -26 36 C -30 30, -40 26, -42 10 Z" fill="#ffffff" stroke={C.ink} strokeWidth={5} strokeLinejoin="round" /><circle cx={-16} cy={0} r={11} fill={C.ink} /><circle cx={16} cy={0} r={11} fill={C.ink} /><path d="M-10 52 L -10 40 M0 52 L 0 40 M10 52 L 10 40" stroke={C.ink} strokeWidth={4} /></g>}
    {icon === "dagger" && <g><path d="M0 -60 L 12 20 L -12 20 Z" fill="#e8e3da" stroke={C.ink} strokeWidth={5} strokeLinejoin="round" /><path d="M-34 20 L 34 20 M0 20 L 0 56" stroke={C.ink} strokeWidth={9} strokeLinecap="round" /></g>}
  </g>
);
const FolderScene: React.FC<{ s: Folder }> = ({ s }) => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  const every = s.every ?? 44;
  const first = s.first ?? 20;
  const n = s.pages.length;
  // page k is on top from flip k (frame first + k*every, or flips[k] to land on the spoken names)
  const flipAt = (k: number) => s.flips?.[k] ?? first + k * every;
  let cur = 0;
  for (let k = 0; k < n; k++) if (f >= flipAt(k)) cur = k;
  const fp = prog(f, flipAt(cur), flipAt(cur) + 10); // the page turning onto the right side
  const X0 = 540, Y0 = 640, W = 360, H = 560; // spine at X0, right page X0..X0+W
  const stamp = (k: number) => spring({ frame: f - (flipAt(k) + 14), fps, config: { damping: 10, mass: 0.5 } });
  const pageBody = (p: FolderPage) => (
    <g>
      <rect x={0} y={0} width={W} height={H} rx={8} fill="#ffffff" stroke={C.ink} strokeWidth={5} />
      <text x={W / 2} y={84} textAnchor="middle" fontFamily={F_PAPER.sans} fontWeight={600} fontSize={p.name.length > 10 ? 29 : 40} letterSpacing={2} fill={C.ink}>{p.name}</text>
      <text x={W / 2} y={128} textAnchor="middle" fontFamily={F.serifI} fontStyle="italic" fontSize={30} fill={C.inkSoft}>{p.play}</text>
      <path d={`M40 156 L ${W - 40} 156`} stroke={C.inkSoft} strokeWidth={3} />
      <text x={W / 2} y={214} textAnchor="middle" fontFamily={F.type} fontStyle="italic" fontSize={32} fill={C.ink}>{p.quote}</text>
      <PageIcon icon={p.icon} x={W / 2} y={350} />
      <path d={`M50 460 L ${W - 60} 460 M50 496 L ${W - 110} 496`} stroke={C.inkSoft} strokeWidth={4} strokeLinecap="round" />
    </g>
  );
  const prev = cur > 0 ? s.pages[cur - 1] : null;
  const panic = Math.min(1, Math.max(0, (f - flipAt(0)) / Math.max(1, flipAt(n - 1) + 30 - flipAt(0))));
  return (
    <AbsoluteFill>
      {s.pages.map((_, k) => (
        <React.Fragment key={k}>
          <Sfx name="toss" at={flipAt(k)} vol={0.45} />
          <Sfx name="thud" at={flipAt(k) + 14} vol={0.55} />
          <Sfx name={k === n - 1 ? "cine/pong" : "cine/plink"} at={flipAt(k) + 18} vol={0.4} />
        </React.Fragment>
      ))}
      {s.cue && <Sfx name="typing" at={flipAt(n - 1) + 30} frames={typeFrames(s.cue)} vol={0.4} />}
      <svg viewBox="0 0 1080 1920" style={{ position: "absolute", inset: 0 }}>
        {/* the binder: covers, rings */}
        <Ink d={`M${X0 - W - 26} ${Y0 - 20} L ${X0 + W + 26} ${Y0 - 20} L ${X0 + W + 26} ${Y0 + H + 22} L ${X0 - W - 26} ${Y0 + H + 22} Z`} start={0} dur={18} w={6} fill="rgba(232,121,43,0.22)" />
        {/* left page: the back of the last one you turned */}
        <g opacity={prog(f, 8, 16)} transform={`translate(${X0 - W} ${Y0})`}>
          <rect x={0} y={0} width={W} height={H} rx={8} fill="#fbf7ef" stroke={C.ink} strokeWidth={5} />
          {prev && <g opacity={0.35}><text x={W / 2} y={84} textAnchor="middle" fontFamily={F_PAPER.sans} fontWeight={600} fontSize={34} letterSpacing={3} fill={C.ink}>{prev.name}</text></g>}
          {prev && (
            <g transform={`translate(${W / 2} ${H / 2}) rotate(-12) scale(0.8)`} opacity={0.5}>
              <rect x={-150} y={-44} width={300} height={88} rx={6} fill="none" stroke="#c8402a" strokeWidth={7} />
              <text x={0} y={18} textAnchor="middle" fontFamily={F_PAPER.sans} fontWeight={600} fontSize={52} letterSpacing={8} fill="#c8402a">{s.stamp ?? "TRAGIC"}</text>
            </g>
          )}
        </g>
        {/* the right page: the current speech, turning in from the left */}
        {f >= flipAt(0) && (
          <g transform={`translate(${X0} ${Y0}) scale(${cur === 0 ? fp : Math.abs(2 * fp - 1) * (fp < 0.5 ? -1 : 1)} 1)`}>
            {cur > 0 && fp < 0.5 ? <rect x={0} y={0} width={W} height={H} rx={8} fill="#fbf7ef" stroke={C.ink} strokeWidth={5} /> : pageBody(s.pages[cur])}
            {(cur === 0 || fp >= 0.5) && (
              <g transform={`translate(${W / 2} ${H - 150}) rotate(-12) scale(${1.8 - 0.8 * Math.min(1, stamp(cur))})`} opacity={Math.min(1, Math.max(0, stamp(cur)) * 1.6)}>
                <rect x={-150} y={-44} width={300} height={88} rx={6} fill="rgba(255,255,255,0.6)" stroke="#c8402a" strokeWidth={7} />
                <text x={0} y={18} textAnchor="middle" fontFamily={F_PAPER.sans} fontWeight={600} fontSize={52} letterSpacing={8} fill="#c8402a">{s.stamp ?? "TRAGIC"}</text>
              </g>
            )}
          </g>
        )}
        {/* the rings on the spine */}
        {[Y0 + 90, Y0 + H / 2, Y0 + H - 90].map((y, i) => (
          <Ink key={i} d={`M${X0 - 26} ${y} C ${X0 - 26} ${y - 30}, ${X0 + 26} ${y - 30}, ${X0 + 26} ${y}`} start={10 + i * 2} dur={8} w={7} />
        ))}
        {/* you, getting more desperate with every page */}
        <Face x={130} y={1160} r={78} panic={panic} start={6} tilt={6} />
      </svg>
      <AbsoluteFill style={{ alignItems: "center", paddingTop: 280 }}>
        <Rise at={10}>
          <Headline text={s.line} accent={s.accent} color={C.ink} size={104} />
        </Rise>
      </AbsoluteFill>
      {s.cue && (
        <div style={{ position: "absolute", left: 300, right: 60, top: 1250 }}>
          <Cue text={s.cue} color={C.orange} at={flipAt(n - 1) + 30} />
        </div>
      )}
    </AbsoluteFill>
  );
};

/** On the floor among the tragedies; the phone comes up and lights your face. */
type Floor = { type: "floor"; seconds: number; line: string; accent: string; cue?: string; litAt?: number; stamp?: string };
const FloorScene: React.FC<{ s: Floor }> = ({ s }) => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  const litAt = s.litAt ?? 40;
  const lift = spring({ frame: f - (litAt - 16), fps, config: { damping: 14 } });
  const lit = prog(f, litAt, litAt + 10);
  const FY = 1160;
  const scattered = [
    { x: 170, y: FY - 30, r: -18 }, { x: 830, y: FY - 20, r: 14 }, { x: 640, y: FY + 40, r: -6 }, { x: 300, y: FY + 60, r: 9 }, { x: 900, y: FY + 70, r: -22 },
  ];
  const px = 520, py = 760 + (1 - lift) * 260;
  return (
    <AbsoluteFill>
      <Sfx name="thud" at={4} vol={0.5} />
      <Sfx name="toss" at={8} vol={0.4} />
      <Sfx name="boop_hi" at={litAt} vol={0.55} />
      <Sfx name="cine/ping" at={litAt + 4} vol={0.5} />
      {s.cue && <Sfx name="typing" at={litAt + 16} frames={typeFrames(s.cue)} vol={0.4} />}
      {/* the phone's warm light on the dim room */}
      <AbsoluteFill style={{ background: `rgba(33,26,21,${0.1 * (1 - lit)})` }} />
      <AbsoluteFill style={{ background: `radial-gradient(circle 360px at ${px}px ${py + 40}px, rgba(232,121,43,${0.42 * lit}) 0%, rgba(232,121,43,0) 100%)` }} />
      <svg viewBox="0 0 1080 1920" style={{ position: "absolute", inset: 0 }}>
        <Ink d={`M40 ${FY} C 380 ${FY - 4}, 700 ${FY + 6}, 1040 ${FY}`} start={0} dur={14} w={5} color={C.inkSoft} />
        {scattered.map((p, i) => (
          <g key={i} transform={`translate(${p.x} ${p.y}) rotate(${p.r})`} opacity={prog(f, 4 + i * 3, 10 + i * 3)}>
            <rect x={-70} y={-46} width={140} height={92} rx={4} fill="#ffffff" stroke={C.ink} strokeWidth={4} />
            <rect x={-54} y={-16} width={108} height={32} rx={3} fill="none" stroke="#c8402a" strokeWidth={4} />
            <text x={0} y={9} textAnchor="middle" fontFamily={F_PAPER.sans} fontWeight={600} fontSize={20} letterSpacing={3} fill="#c8402a">{s.stamp ?? "TRAGIC"}</text>
          </g>
        ))}
        {/* you, flat on your back: body, legs, the arm holding the phone up */}
        <Ink d={`M400 ${FY - 70} C 520 ${FY - 80}, 640 ${FY - 70}, 740 ${FY - 64} L 900 ${FY - 110} M740 ${FY - 64} L 920 ${FY - 40}`} start={6} dur={18} w={8} />
        <path d={`M440 ${FY - 74} L ${px - 10} ${py + 120}`} stroke={C.ink} strokeWidth={8} strokeLinecap="round" opacity={prog(f, litAt - 18, litAt - 12)} />
        <g transform={`translate(${px} ${py})`} opacity={prog(f, litAt - 18, litAt - 12)}>
          <rect x={-46} y={-6} width={92} height={170} rx={16} fill={APP.bg} stroke={C.ink} strokeWidth={6} />
          <rect x={-36} y={6} width={72} height={146} rx={10} fill={lit > 0 ? `rgba(242,207,58,${0.25 + 0.6 * lit})` : APP.bg} />
          {lit > 0.5 && <path d="M-22 48 L 22 48 M-22 74 L 14 74 M-22 100 L 18 100" stroke={APP.bg} strokeWidth={6} strokeLinecap="round" opacity={lit} />}
          {lit > 0 && <path d="M-80 -30 L -100 -50 M80 -30 L 100 -50 M0 -40 L 0 -66" stroke={C.orange} strokeWidth={6} strokeLinecap="round" opacity={1 - prog(f, litAt + 10, litAt + 26)} />}
        </g>
        <Face x={330} y={FY - 96} r={82} panic={0.9 * (1 - lit)} hope={lit} tilt={-78 + lit * 18} start={2} />
      </svg>
      <AbsoluteFill style={{ alignItems: "center", paddingTop: 280 }}>
        <Rise at={Math.min(litAt + 4, 26)}>
          <Headline text={s.line} accent={s.accent} color={C.ink} size={104} />
        </Rise>
      </AbsoluteFill>
      {s.cue && (
        <div style={{ position: "absolute", left: 60, right: 60, top: 1240 }}>
          <Cue text={s.cue} color={C.orange} at={litAt + 16} />
        </div>
      )}
    </AbsoluteFill>
  );
};


// ---------- my inner monologue at every audition (2026-11-15) ----------
/** A thought cloud that pops: a rounded bubble with one or two lines, little circles trailing to the head. */
const Cloud: React.FC<{ x: number; y: number; w: number; h?: number; at: number; text: string; size?: number; hot?: boolean; to?: [number, number] }> = ({ x, y, w, h = 150, at, text, size = 44, hot, to }) => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  if (f < at) return null;
  const pop = spring({ frame: f - at, fps, config: { damping: 9, mass: 0.5 } });
  const lines = text.split("\n");
  const wob = Math.sin((f + x) / 9) * 4;
  return (
    <g>
      {to && [0.5, 0.74].map((t, i) => {
        const bx = x + (to[0] - x) * t, by = y + (to[1] - y) * t;
        return <circle key={i} cx={bx} cy={by} r={(16 - i * 6) * Math.min(1, pop)} fill="#ffffff" stroke={C.ink} strokeWidth={4} />;
      })}
      <g transform={`translate(${x} ${y + wob}) scale(${pop})`}>
        <rect x={-w / 2} y={-h / 2} width={w} height={h} rx={h / 2} fill={hot ? HL : "#ffffff"} stroke={C.ink} strokeWidth={6} />
        {lines.map((l, i) => (
          <text key={i} x={0} y={(i - (lines.length - 1) / 2) * (size * 1.16) + size * 0.34} textAnchor="middle" fontFamily={F.sans} fontWeight={600} fontSize={size} fill={C.ink}>{l}</text>
        ))}
      </g>
    </g>
  );
};

/** The audition room: one casting person behind a table says the line; you stand on your mark, smiling,
 *  and a thought leaks out. `calm` is the same room the next day: the thought is a good one. */
type Ready = { type: "ready"; seconds: number; line: string; accent: string; say: string; thought: string; calm?: boolean; sayAt?: number; thinkAt?: number };
const ReadyScene: React.FC<{ s: Ready }> = ({ s }) => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  const sayAt = s.sayAt ?? 24, thinkAt = s.thinkAt ?? 80;
  const say = spring({ frame: f - sayAt, fps, config: { damping: 11, mass: 0.5 } });
  const panic = s.calm ? 0 : prog(f, thinkAt - 12, thinkAt + 24) * 0.85;
  const hope = s.calm ? prog(f, thinkAt - 8, thinkAt + 4) : 0;
  const talk = f > sayAt && f < sayAt + 40 ? Math.abs(Math.sin(f / 2.2)) : 0;
  const sayLines = s.say.split("\n");
  const AX = 770, AY = 830;
  return (
    <AbsoluteFill>
      <Sfx name="pop" at={sayAt} vol={0.6} />
      <Sfx name={s.calm ? "cine/ping" : "cine/toing"} at={thinkAt} vol={0.5} />
      {!s.calm && <Sfx name="cine/heartbeat" at={thinkAt + 8} vol={0.5} />}
      <Glow glow={0.4} y="48%" />
      <svg viewBox="0 0 1080 1920" style={{ position: "absolute", inset: 0 }}>
        {/* the floor and your mark, a taped X */}
        <Ink d="M60 1290 C 380 1284, 700 1296, 1020 1288" start={0} dur={14} w={4} color={C.inkSoft} />
        <Ink d={`M${AX - 44} 1262 L ${AX + 44} 1310 M${AX + 44} 1262 L ${AX - 44} 1310`} start={8} dur={10} w={9} color={C.orange} />
        {/* the casting person: body, head, bun, glasses, a pen */}
        <Ink d="M150 1090 C 150 1010, 190 982, 256 978 C 322 982, 362 1010, 362 1090" start={2} dur={14} w={6} fill="rgba(20,20,20,0.07)" />
        <circle cx={256} cy={912} r={66} fill={PAPER_FILL} stroke={C.ink} strokeWidth={6} opacity={prog(f, 4, 10)} />
        <g opacity={prog(f, 8, 14)}>
          <path d="M194 900 C 196 846, 316 846, 320 900 C 290 868, 224 868, 194 900 Z" fill={C.ink} />
          <circle cx={256} cy={836} r={24} fill={C.ink} />
          <circle cx={234} cy={912} r={19} fill="none" stroke={C.ink} strokeWidth={5} />
          <circle cx={280} cy={912} r={19} fill="none" stroke={C.ink} strokeWidth={5} />
          <path d="M253 912 L 261 912" stroke={C.ink} strokeWidth={5} />
          <circle cx={234} cy={913} r={5} fill={C.ink} />
          <circle cx={280} cy={913} r={5} fill={C.ink} />
          <ellipse cx={257} cy={950} rx={12} ry={3 + talk * 9} fill={C.ink} />
        </g>
        {/* the table, a clipboard, a paper cup */}
        <Ink d="M60 1092 C 200 1086, 340 1096, 470 1090 L 464 1130 C 340 1136, 200 1132, 66 1134 Z" start={0} dur={16} w={6} fill={PAPER_FILL} />
        <Ink d="M100 1134 L 100 1286 M430 1132 L 430 1286" start={8} dur={10} w={6} />
        <Ink d="M300 1088 L 312 1030 L 392 1036 L 386 1090" start={12} dur={10} w={5} fill="#ffffff" />
        <Ink d="M324 1050 L 372 1054 M322 1068 L 366 1071" start={18} dur={8} w={3} color={C.inkSoft} />
        <Ink d="M120 1090 L 124 1044 L 164 1044 L 168 1090" start={14} dur={8} w={5} fill="rgba(232,121,43,0.4)" />
        {/* you: body, stiff arms, legs, on the mark */}
        <Ink d={`M${AX} ${AY + 92} L ${AX} ${AY + 112} C ${AX - 62} ${AY + 122}, ${AX - 84} ${AY + 160}, ${AX - 88} ${AY + 216} L ${AX - 92} ${AY + 330} L ${AX + 92} ${AY + 330} L ${AX + 88} ${AY + 216} C ${AX + 84} ${AY + 160}, ${AX + 62} ${AY + 122}, ${AX} ${AY + 112}`} start={10} dur={16} w={6} fill="rgba(232,121,43,0.35)" />
        <Ink d={`M${AX - 84} ${AY + 170} C ${AX - 122} ${AY + 230}, ${AX - 124} ${AY + 290}, ${AX - 112} ${AY + 340} M${AX + 84} ${AY + 170} C ${AX + 122} ${AY + 230}, ${AX + 124} ${AY + 290}, ${AX + 112} ${AY + 340}`} start={18} dur={10} w={6} />
        <Ink d={`M${AX - 44} ${AY + 330} L ${AX - 46} ${AY + 440} L ${AX - 70} ${AY + 450} M${AX + 44} ${AY + 330} L ${AX + 46} ${AY + 440} L ${AX + 70} ${AY + 450}`} start={22} dur={10} w={6} />
        <Face x={AX} y={AY} r={94} panic={panic} hope={hope} start={12} />
        {/* what the panel says */}
        <g transform={`translate(300 640) scale(${say})`} opacity={Math.min(1, say * 1.5)}>
          <path d="M-220 -84 C -120 -100, 120 -100, 220 -84 C 250 -78, 256 -50, 254 0 C 252 54, 246 78, 220 84 C 120 96, 20 96, -10 92 L -40 150 L -56 92 C -120 94, -180 92, -220 84 C -248 78, -254 54, -256 0 C -254 -50, -250 -78, -220 -84 Z" fill="#ffffff" stroke={C.ink} strokeWidth={6} strokeLinejoin="round" />
          {sayLines.map((l, i) => (
            <text key={i} x={0} y={(i - (sayLines.length - 1) / 2) * 60 + 16} textAnchor="middle" fontFamily={F.type} fontStyle="italic" fontSize={52} fill={C.ink}>{l}</text>
          ))}
        </g>
        {/* what you think */}
        <Cloud x={775} y={590} w={350} h={s.thought.includes("\n") ? 150 : 124} at={thinkAt} text={s.thought} size={46} hot={s.calm} to={[AX + 10, AY - 60]} />
      </svg>
      <AbsoluteFill style={{ alignItems: "center", paddingTop: 290 }}>
        <Rise at={6}>
          <Headline text={s.line} accent={s.accent} color={C.ink} size={92} />
        </Rise>
      </AbsoluteFill>
    </AbsoluteFill>
  );
};

/** The spiral: your head in the middle, and one thought after another pops out around it. */
type Spiral = { type: "spiral"; seconds: number; line: string; accent: string; thoughts: string[]; at?: number[] };
const SPIRAL_D = (() => {
  let d = "";
  for (let i = 0; i <= 150; i++) {
    const th = i * 0.21, r = 150 + i * 1.9;
    d += `${i ? "L" : "M"}${(Math.cos(th) * r).toFixed(1)} ${(Math.sin(th) * r).toFixed(1)} `;
  }
  return d;
})();
const SpiralScene: React.FC<{ s: Spiral }> = ({ s }) => {
  const f = useCurrentFrame();
  const HX = 540, HY = 900;
  const at = (k: number) => s.at?.[k] ?? 30 + k * 38;
  const n = s.thoughts.length;
  const spots = [
    { x: 300, y: 610, w: 430 }, { x: 772, y: 700, w: 396 }, { x: 270, y: 1085, w: 420 }, { x: 650, y: 1228, w: 520 },
  ];
  const panic = Math.min(1, 0.35 + 0.65 * prog(f, at(0), at(n - 1) + 10));
  return (
    <AbsoluteFill>
      {s.thoughts.map((_, k) => (
        <React.Fragment key={k}>
          <Sfx name="pop" at={at(k)} vol={0.6} />
          <Sfx name={k === n - 1 ? "cine/pong" : k % 2 ? "boop_hi" : "boop_lo"} at={at(k) + 4} vol={0.45} />
        </React.Fragment>
      ))}
      <svg viewBox="0 0 1080 1920" style={{ position: "absolute", inset: 0 }}>
        <g transform={`translate(${HX} ${HY}) rotate(${-f * 2.4})`} opacity={0.5 * prog(f, 6, 30)}>
          <path d={SPIRAL_D} fill="none" stroke={C.inkSoft} strokeWidth={5} strokeLinecap="round" strokeDasharray="26 16" />
        </g>
        {s.thoughts.map((t, k) => {
          const p = spots[k % spots.length];
          return <Cloud key={k} x={p.x} y={p.y} w={p.w} at={at(k)} text={t} hot={k === n - 1} to={[HX + (p.x < HX ? -70 : 70), HY + (p.y < HY ? -90 : 90)]} />;
        })}
        <Face x={HX} y={HY} r={128} panic={panic} start={2} />
      </svg>
      <AbsoluteFill style={{ alignItems: "center", paddingTop: 290 }}>
        <Rise at={8}>
          <Headline text={s.line} accent={s.accent} color={C.ink} size={92} />
        </Rise>
      </AbsoluteFill>
    </AbsoluteFill>
  );
};

/** Rewind: a cassette spins backwards, the day card flips to the night before, and you are calm. */
type Rewind = { type: "rewind"; seconds: number; line: string; accent: string; from: string; to: string; flipAt?: number };
const RewindScene: React.FC<{ s: Rewind }> = ({ s }) => {
  const f = useCurrentFrame();
  const flipAt = s.flipAt ?? 50;
  const fp = prog(f, flipAt, flipAt + 12);
  const after = fp >= 0.5;
  const spin = -f * (after ? 4 : 22);
  const lit = prog(f, flipAt + 16, flipAt + 26);
  const blink = 0.55 + 0.45 * Math.sin(f / 2.5);
  const Reel: React.FC<{ x: number }> = ({ x }) => (
    <g transform={`translate(${x} 720)`}>
      <circle r={58} fill="#ffffff" stroke={C.ink} strokeWidth={6} />
      <g transform={`rotate(${spin})`}>
        {[0, 120, 240].map((a) => <path key={a} d="M0 -18 L 0 -50" transform={`rotate(${a})`} stroke={C.ink} strokeWidth={8} strokeLinecap="round" />)}
        <circle r={16} fill={C.ink} />
      </g>
    </g>
  );
  return (
    <AbsoluteFill>
      <Sfx name="slide" at={6} vol={0.5} />
      <Sfx name="slide" at={22} vol={0.45} />
      <Sfx name="cine/switch" at={flipAt} vol={0.5} />
      <Sfx name="cine/ping" at={flipAt + 16} vol={0.5} />
      <AbsoluteFill style={{ background: `radial-gradient(circle 330px at 690px 1210px, rgba(232,121,43,${0.36 * lit}) 0%, rgba(232,121,43,0) 100%)` }} />
      <svg viewBox="0 0 1080 1920" style={{ position: "absolute", inset: 0 }}>
        {/* the cassette */}
        <Ink d="M270 570 L 810 570 C 826 570, 836 580, 836 596 L 836 846 C 836 862, 826 872, 810 872 L 270 872 C 254 872, 244 862, 244 846 L 244 596 C 244 580, 254 570, 270 570 Z" start={0} dur={16} w={6} fill={PAPER_FILL} />
        <Ink d="M300 620 L 780 620 L 780 812 L 300 812 Z" start={6} dur={12} w={4} fill="rgba(232,121,43,0.2)" />
        <g opacity={prog(f, 10, 16)}>
          <Reel x={420} />
          <Reel x={660} />
          <rect x={488} y={690} width={104} height={60} rx={8} fill="#ffffff" stroke={C.ink} strokeWidth={5} />
          {/* the rewind arrows */}
          <g transform="translate(540 938)" opacity={after ? 0.25 : blink}>
            <path d="M-6 -34 L -62 0 L -6 34 Z M62 -34 L 6 0 L 62 34 Z" fill={C.orange} stroke={C.ink} strokeWidth={5} strokeLinejoin="round" />
          </g>
          {!after && [0, 1, 2].map((i) => <path key={i} d={`M${880 + i * 34} ${650 + i * 50} l ${60 - ((f * 9 + i * 20) % 60)} 0`} stroke={C.inkSoft} strokeWidth={5} strokeLinecap="round" />)}
        </g>
        {/* the day card flips */}
        <g transform={`translate(540 1050) scale(1 ${Math.abs(2 * fp - 1)})`} opacity={prog(f, 12, 18)}>
          <rect x={-250} y={-52} width={500} height={104} rx={8} fill={after ? HL : "#ffffff"} stroke={C.ink} strokeWidth={6} />
          <text x={0} y={16} textAnchor="middle" fontFamily={F.sans} fontWeight={600} fontSize={44} letterSpacing={3} fill={C.ink}>{after ? s.to : s.from}</text>
        </g>
        {/* you, and the phone that lights up */}
        <Face x={470} y={1215} r={76} panic={after ? 0 : 0.8} hope={after ? prog(f, flipAt + 14, flipAt + 22) : 0} start={14} />
        <g transform={`translate(690 1210) rotate(8)`} opacity={prog(f, flipAt + 8, flipAt + 14)}>
          <rect x={-44} y={-78} width={88} height={160} rx={16} fill={APP.bg} stroke={C.ink} strokeWidth={6} />
          <rect x={-34} y={-66} width={68} height={136} rx={10} fill={lit > 0 ? `rgba(242,207,58,${0.25 + 0.6 * lit})` : APP.bg} />
          {lit > 0 && <path d="M-74 -100 L -92 -122 M74 -100 L 92 -122 M0 -108 L 0 -136" stroke={C.orange} strokeWidth={6} strokeLinecap="round" opacity={1 - prog(f, flipAt + 26, flipAt + 44)} />}
        </g>
      </svg>
      <AbsoluteFill style={{ alignItems: "center", paddingTop: 290 }}>
        <Rise at={8}>
          <Headline text={s.line} accent={s.accent} color={C.ink} size={92} />
        </Rise>
      </AbsoluteFill>
    </AbsoluteFill>
  );
};

// ---------- the reader is stuck on the train (2026-11-16) ----------
/** A café across the street from the audition: the wall clock at 2:40, the building with its sign in the
 *  window, your sides and a coffee on the table. */
type Cafe = { type: "cafe"; seconds: number; line: string; accent: string; sign?: string; at?: string; page?: string };
const CafeScene: React.FC<{ s: Cafe }> = ({ s }) => {
  const f = useCurrentFrame();
  const CX = 810, CY = 700, R = 104;
  const tick = Math.floor(f / 15);
  const minA = 240 + tick * 1.2, hourA = 80;
  const hand = (a: number, len: number) => `M${CX} ${CY} L ${CX + len * Math.sin((a * Math.PI) / 180)} ${CY - len * Math.cos((a * Math.PI) / 180)}`;
  const steam = (x: number, k: number) => `M${x} 1118 c ${-14 + Math.sin((f + k) / 7) * 8} -22, ${14 + Math.sin((f + k) / 9) * 8} -40, 0 -64`;
  return (
    <AbsoluteFill>
      <Sfx name="cine/tick" at={PREROLL + 6} vol={0.5} />
      <Sfx name="cine/tick" at={PREROLL + 36} vol={0.5} />
      <Sfx name="boop_lo" at={PREROLL + 20} vol={0.5} />
      <svg viewBox="0 0 1080 1920" style={{ position: "absolute", inset: 0 }}>
        {/* the window, and the audition building across the street */}
        <Ink d="M120 560 L 660 560 L 660 990 L 120 990 Z" start={0} dur={18} w={7} fill="rgba(232,121,43,0.08)" />
        <Ink d="M390 562 L 390 988 M122 760 L 658 760" start={10} dur={12} w={4} color={C.inkSoft} />
        <g opacity={prog(f, 12, 22)}>
          <path d="M200 988 L 200 640 L 580 640 L 580 988" fill={PAPER_FILL} stroke={C.ink} strokeWidth={5} strokeLinejoin="round" />
          <path d="M180 640 L 390 590 L 600 640 Z" fill={PAPER_FILL} stroke={C.ink} strokeWidth={5} strokeLinejoin="round" />
          <rect x={240} y={676} width={300} height={62} fill={C.orange} stroke={C.ink} strokeWidth={5} />
          <text x={390} y={720} textAnchor="middle" fontFamily={F.sans} fontWeight={600} fontSize={38} letterSpacing={4} fill="#fff">{s.sign ?? "AUDITIONS"}</text>
          <path d="M340 988 L 340 840 C 340 800, 440 800, 440 840 L 440 988" fill="rgba(33,26,21,0.12)" stroke={C.ink} strokeWidth={5} />
          <rect x={236} y={800} width={70} height={90} fill="none" stroke={C.ink} strokeWidth={4} />
          <rect x={474} y={800} width={70} height={90} fill="none" stroke={C.ink} strokeWidth={4} />
          <rect x={352} y={770} width={76} height={40} fill="#ffffff" stroke={C.ink} strokeWidth={4} />
          <text x={390} y={800} textAnchor="middle" fontFamily={F.sans} fontWeight={600} fontSize={28} fill={C.ink}>{s.at ?? "3:00"}</text>
        </g>
        {/* the wall clock: twenty to three */}
        <Ink d={`M${CX} ${CY} m -${R} 0 a ${R} ${R} 0 1 0 ${R * 2} 0 a ${R} ${R} 0 1 0 -${R * 2} 0`} start={6} dur={16} w={7} fill="#ffffff" />
        <g opacity={prog(f, 16, 22)}>
          {[0, 90, 180, 270].map((a) => <path key={a} d={`M${CX} ${CY - R + 12} L ${CX} ${CY - R + 30}`} transform={`rotate(${a} ${CX} ${CY})`} stroke={C.ink} strokeWidth={6} strokeLinecap="round" />)}
          <path d={hand(hourA, 52)} stroke={C.ink} strokeWidth={10} strokeLinecap="round" />
          <path d={hand(minA, 80)} stroke={C.orange} strokeWidth={7} strokeLinecap="round" />
          <circle cx={CX} cy={CY} r={9} fill={C.ink} />
          <text x={CX} y={CY + R + 62} textAnchor="middle" fontFamily={F.serif} fontWeight={600} fontSize={56} fill={C.ink}>2:40</text>
        </g>
        {/* you at the table, coffee, the sides */}
        <Ink d="M330 1236 C 330 1170, 420 1150, 500 1150 C 580 1150, 670 1170, 670 1236" start={14} dur={12} w={6} fill="rgba(232,121,43,0.35)" />
        <Face x={500} y={1078} r={78} panic={0.25 + 0.4 * prog(f, PREROLL + 30, PREROLL + 70)} start={12} />
        <Ink d="M90 1236 C 380 1228, 700 1242, 990 1234" start={2} dur={16} w={8} />
        <Ink d="M130 1238 L 150 1420 M950 1236 L 930 1420" start={12} dur={10} w={6} color={C.inkSoft} />
        <Ink d="M196 1150 L 204 1228 L 276 1228 L 284 1150 Z M284 1168 c 40 0, 40 44, -4 44" start={18} dur={10} w={5} fill="#ffffff" />
        <path d={steam(224, 0)} fill="none" stroke={C.inkSoft} strokeWidth={4} strokeLinecap="round" opacity={prog(f, 26, 34)} />
        <path d={steam(256, 30)} fill="none" stroke={C.inkSoft} strokeWidth={4} strokeLinecap="round" opacity={prog(f, 26, 34)} />
        <g transform="translate(790 1186) rotate(-7)" opacity={prog(f, 20, 28)}>
          <rect x={-104} y={-62} width={208} height={112} fill="#ffffff" stroke={C.ink} strokeWidth={5} />
          <text x={0} y={-22} textAnchor="middle" fontFamily={F.sans} fontWeight={600} fontSize={26} letterSpacing={2} fill={C.ink}>{s.page ?? "THE BEAR"}</text>
          <path d="M-80 0 L 80 0 M-80 20 L 60 20 M-80 38 L 72 38" stroke={C.inkSoft} strokeWidth={4} strokeLinecap="round" />
        </g>
      </svg>
      <AbsoluteFill style={{ alignItems: "center", paddingTop: 290 }}>
        <Rise at={6}><Headline text={s.line} accent={s.accent} color={C.ink} size={92} /></Rise>
      </AbsoluteFill>
    </AbsoluteFill>
  );
};

/** The little train stops between stations; the reader's text floats up out of it. */
type Train = { type: "train"; seconds: number; line: string; accent: string; text: string; stopAt?: number; textAt?: number; flag?: string };
const TrainScene: React.FC<{ s: Train }> = ({ s }) => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  const stopAt = s.stopAt ?? 30, textAt = s.textAt ?? 44;
  const TY = 1130;
  const roll = interpolate(f, [0, stopAt], [-520, 130], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: Easing.out(Easing.cubic) });
  const jolt = f >= stopAt && f < stopAt + 10 ? Math.sin((f - stopAt) * 1.6) * (10 - (f - stopAt)) * 0.8 : 0;
  const pop = spring({ frame: f - textAt, fps, config: { damping: 11, mass: 0.5 } });
  const lines = s.text.split("\n");
  const wheel = (x: number) => <circle cx={x} cy={TY - 22} r={22} fill="#ffffff" stroke={C.ink} strokeWidth={6} />;
  const blink = 0.5 + 0.5 * Math.sin(f / 3);
  return (
    <AbsoluteFill>
      <Sfx name="cine/tick" at={4} vol={0.4} />
      <Sfx name="cine/tick" at={14} vol={0.4} />
      <Sfx name="thud" at={stopAt} vol={0.6} />
      <Sfx name="cine/toing" at={stopAt + 4} vol={0.4} />
      <Sfx name="pop" at={textAt} vol={0.6} />
      <svg viewBox="0 0 1080 1920" style={{ position: "absolute", inset: 0 }}>
        {/* the track, and the stop it never reaches */}
        <Ink d={`M40 ${TY} C 360 ${TY - 4}, 700 ${TY + 4}, 1040 ${TY}`} start={0} dur={14} w={7} />
        {Array.from({ length: 13 }, (_, i) => <path key={i} d={`M${70 + i * 78} ${TY + 4} l -10 26`} stroke={C.inkSoft} strokeWidth={5} strokeLinecap="round" opacity={prog(f, 4 + i, 8 + i)} />)}
        <g opacity={prog(f, 8, 16)}>
          <path d={`M880 ${TY} L 880 ${TY - 250}`} stroke={C.ink} strokeWidth={7} strokeLinecap="round" />
          <path d={`M880 ${TY - 250} L 720 ${TY - 250} L 700 ${TY - 212} L 720 ${TY - 174} L 880 ${TY - 174} Z`} fill={C.orange} stroke={C.ink} strokeWidth={5} strokeLinejoin="round" />
          <text x={796} y={TY - 198} textAnchor="middle" fontFamily={F.sans} fontWeight={600} fontSize={30} letterSpacing={2} fill="#fff">{s.flag ?? "AUDITION"}</text>
        </g>
        {/* the train: an engine and one car, your reader at the window */}
        <g transform={`translate(${roll + jolt} 0)`}>
          <rect x={0} y={TY - 190} width={250} height={150} rx={18} fill={PAPER_FILL} stroke={C.ink} strokeWidth={6} />
          <rect x={266} y={TY - 190} width={250} height={150} rx={18} fill="rgba(232,121,43,0.3)" stroke={C.ink} strokeWidth={6} />
          <path d={`M250 ${TY - 100} L 266 ${TY - 100}`} stroke={C.ink} strokeWidth={8} />
          <path d={`M516 ${TY - 150} L 560 ${TY - 150} C 590 ${TY - 150}, 600 ${TY - 110}, 600 ${TY - 40} L 516 ${TY - 40}`} fill="rgba(232,121,43,0.3)" stroke={C.ink} strokeWidth={6} strokeLinejoin="round" />
          {[30, 140].map((x) => <rect key={x} x={x} y={TY - 164} width={84} height={66} rx={8} fill="#ffffff" stroke={C.ink} strokeWidth={5} />)}
          {[296, 406].map((x) => <rect key={x} x={x} y={TY - 164} width={84} height={66} rx={8} fill="#ffffff" stroke={C.ink} strokeWidth={5} />)}
          <Face x={338} y={TY - 128} r={27} panic={f > stopAt ? 0.7 : 0} start={0} />
          {wheel(56)}{wheel(194)}{wheel(322)}{wheel(460)}{wheel(560)}
          {f > stopAt && <text x={616} y={TY - 180} fontFamily={F.serif} fontWeight={600} fontSize={96} fill={C.orange} opacity={blink}>!</text>}
          {f <= stopAt && [0, 1, 2].map((i) => <path key={i} d={`M${-30 - i * 34} ${TY - 150 + i * 44} l -60 0`} stroke={C.inkSoft} strokeWidth={5} strokeLinecap="round" />)}
        </g>
        {/* the text from the train */}
        <g transform={`translate(520 730) scale(${pop})`} opacity={Math.min(1, pop * 1.5)}>
          <path d="M-400 -120 C -200 -134, 200 -134, 400 -120 C 430 -114, 436 -70, 434 0 C 432 76, 426 108, 400 114 C 200 126, -30 126, -70 122 L -110 196 L -128 122 C -240 124, -330 122, -400 114 C -428 108, -434 76, -436 0 C -434 -70, -430 -114, -400 -120 Z" fill="#ffffff" stroke={C.ink} strokeWidth={6} strokeLinejoin="round" />
          {lines.map((l, i) => (
            <text key={i} x={0} y={(i - (lines.length - 1) / 2) * 66 + 16} textAnchor="middle" fontFamily={F.type} fontStyle="italic" fontSize={54} fill={C.ink}>{l}</text>
          ))}
        </g>
      </svg>
      <AbsoluteFill style={{ alignItems: "center", paddingTop: 290 }}>
        <Rise at={6}><Headline text={s.line} accent={s.accent} color={C.ink} size={92} /></Rise>
      </AbsoluteFill>
    </AbsoluteFill>
  );
};

/** The chair across the table, with the part's name on it and nobody in it; your sides shake.
 *  `calm` is the same table a minute later: the phone sits on the chair and reads the part. */
type Chair = { type: "chair"; seconds: number; line: string; accent: string; tag: string; page?: string; calm?: boolean };
const ChairScene: React.FC<{ s: Chair }> = ({ s }) => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  const shake = s.calm ? 0 : Math.sin(f * 1.7) * 5 * prog(f, 16, 40);
  const lit = s.calm ? spring({ frame: f - 12, fps, config: { damping: 12 } }) : 0;
  const TY = 1200, KX = 760;
  const wave = (i: number) => 0.25 + 0.75 * Math.abs(Math.sin(f / 4 + i * 1.3));
  return (
    <AbsoluteFill>
      {!s.calm && <Sfx name="cine/heartbeat" at={14} vol={0.5} />}
      {!s.calm && <Sfx name="cine/toing" at={8} vol={0.4} />}
      {s.calm && <Sfx name="cine/ping" at={12} vol={0.5} />}
      {s.calm && <Sfx name="boop_hi" at={20} vol={0.5} />}
      <AbsoluteFill style={{ background: `radial-gradient(circle 300px at ${KX}px 1010px, rgba(232,121,43,${0.34 * lit}) 0%, rgba(232,121,43,0) 100%)` }} />
      <svg viewBox="0 0 1080 1920" style={{ position: "absolute", inset: 0 }}>
        {/* the chair */}
        <Ink d={`M${KX - 90} ${TY + 180} L ${KX - 90} 800 C ${KX - 90} 770, ${KX + 90} 770, ${KX + 90} 800 L ${KX + 90} ${TY + 180}`} start={0} dur={16} w={8} />
        <Ink d={`M${KX - 88} 880 L ${KX + 88} 880 M${KX - 88} 960 L ${KX + 88} 960`} start={10} dur={10} w={6} color={C.inkSoft} />
        <Ink d={`M${KX - 110} 1090 L ${KX + 110} 1090 L ${KX + 110} 1118 L ${KX - 110} 1118 Z`} start={8} dur={10} w={6} fill={PAPER_FILL} />
        {/* the name tag on the chair */}
        <g transform={`translate(${KX} 820) rotate(${-4 + Math.sin(f / 14) * 2})`} opacity={prog(f, 12, 20)}>
          <path d="M-40 -34 L 0 -66 L 40 -34" fill="none" stroke={C.ink} strokeWidth={4} />
          <rect x={-128} y={-34} width={256} height={76} rx={6} fill="#ffffff" stroke={C.ink} strokeWidth={5} />
          <text x={0} y={18} textAnchor="middle" fontFamily={F.sans} fontWeight={600} fontSize={42} letterSpacing={3} fill={C.ink}>{s.tag}</text>
        </g>
        {s.calm ? (
          <g transform={`translate(${KX} 1004)`} opacity={Math.min(1, lit * 1.4)}>
            <rect x={-50} y={-90} width={100} height={178} rx={18} fill={APP.bg} stroke={C.ink} strokeWidth={6} />
            <rect x={-38} y={-76} width={76} height={150} rx={10} fill={`rgba(242,207,58,${0.3 + 0.55 * lit})`} />
            {[0, 1, 2, 3, 4].map((i) => <rect key={i} x={-28 + i * 13} y={-wave(i) * 30} width={7} height={wave(i) * 60} rx={3} fill={APP.bg} />)}
            {[0, 1].map((i) => <path key={i} d={`M${-84 - i * 30} ${-40 - i * 16} C ${-110 - i * 34} -10, ${-110 - i * 34} 20, ${-84 - i * 30} ${50 + i * 16}`} fill="none" stroke={C.orange} strokeWidth={6} strokeLinecap="round" opacity={wave(i + 2)} />)}
          </g>
        ) : (
          <g opacity={prog(f, 18, 30)}>
            <circle cx={KX} cy={985} r={58} fill="none" stroke={C.inkSoft} strokeWidth={5} strokeDasharray="14 12" />
            <text x={KX} y={1012} textAnchor="middle" fontFamily={F.serif} fontWeight={600} fontSize={78} fill={C.inkSoft}>?</text>
          </g>
        )}
        {/* the table between you */}
        <Ink d={`M150 ${TY} C 380 ${TY - 6}, 640 ${TY + 6}, 900 ${TY}`} start={2} dur={14} w={8} />
        <Ink d={`M210 ${TY + 2} L 226 ${TY + 200} M840 ${TY + 2} L 824 ${TY + 200}`} start={10} dur={10} w={6} color={C.inkSoft} />
        {/* you, and the sides in your hand */}
        <Ink d={`M150 ${TY - 4} C 150 ${TY - 80}, 230 ${TY - 104}, 300 ${TY - 104} C 370 ${TY - 104}, 450 ${TY - 80}, 450 ${TY - 4}`} start={8} dur={12} w={6} fill="rgba(232,121,43,0.35)" />
        <Face x={300} y={1014} r={84} panic={s.calm ? 0 : 0.85 * prog(f, 10, 30)} hope={s.calm ? prog(f, 14, 24) : 0} start={6} />
        <g transform={`translate(${498 + shake} ${1120 + shake * 0.6}) rotate(${8 + shake * 1.4})`} opacity={prog(f, 14, 22)}>
          <rect x={-74} y={-92} width={148} height={184} fill="#ffffff" stroke={C.ink} strokeWidth={5} />
          <text x={0} y={-52} textAnchor="middle" fontFamily={F.sans} fontWeight={600} fontSize={22} letterSpacing={1.5} fill={C.ink}>{s.page ?? "THE BEAR"}</text>
          <path d="M-54 -22 L 54 -22 M-54 2 L 40 2 M-54 26 L 50 26 M-54 50 L 30 50" stroke={C.inkSoft} strokeWidth={4} strokeLinecap="round" />
          {!s.calm && [0, 1].map((i) => <path key={i} d={`M${92 + i * 18} ${-70 + i * 60} l 16 -8`} stroke={C.ink} strokeWidth={4} strokeLinecap="round" opacity={0.5 + 0.5 * Math.sin(f + i)} />)}
        </g>
      </svg>
      <AbsoluteFill style={{ alignItems: "center", paddingTop: 290 }}>
        <Rise at={6}><Headline text={s.line} accent={s.accent} color={C.ink} size={92} /></Rise>
      </AbsoluteFill>
    </AbsoluteFill>
  );
};


// ---------- the spark and the phone that was not ready (2026-11-17, the Tape tab held) ----------
/** A four point spark: the feeling of a scene finally landing. */
const sparkD = (R: number, r = R * 0.2) => `M0 ${-R} Q ${r} ${-r} ${R} 0 Q ${r} ${r} 0 ${R} Q ${-r} ${r} ${-R} 0 Q ${-r} ${-r} 0 ${-R} Z`;
const Spark: React.FC<{ x: number; y: number; k?: number; at?: number; ghost?: boolean }> = ({ x, y, k = 1, at = 0, ghost }) => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  const pop = spring({ frame: f - at, fps, config: { damping: 9, mass: 0.5 } });
  if (f < at) return null;
  const pulse = 1 + 0.1 * Math.sin(f / 4);
  if (ghost) return (
    <g transform={`translate(${x} ${y}) scale(${k * pop})`}>
      <path d={sparkD(70)} fill="none" stroke={C.inkSoft} strokeWidth={5} strokeDasharray="12 12" strokeLinejoin="round" />
    </g>
  );
  return (
    <g transform={`translate(${x} ${y}) scale(${k * pop * pulse}) rotate(${Math.sin(f / 9) * 8})`}>
      <circle r={120} fill={C.orange} opacity={0.14 + 0.06 * Math.sin(f / 5)} />
      <path d={sparkD(70)} fill={C.orange} stroke={C.ink} strokeWidth={5} strokeLinejoin="round" />
      {[[-96, -70, 16], [100, -54, 12], [84, 82, 14]].map(([sx, sy, sr], i) => (
        <path key={i} transform={`translate(${sx} ${sy})`} d={sparkD(sr)} fill={C.orange} opacity={0.4 + 0.6 * Math.abs(Math.sin(f / 6 + i * 2))} />
      ))}
    </g>
  );
};
/** A drawn face with nothing left in it: sad brows, heavy lids, a small frown. */
const FlatFace: React.FC<{ x: number; y: number; r?: number; start?: number }> = ({ x, y, r = 84, start = 0 }) => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  const pop = spring({ frame: f - start, fps, config: { damping: 12, mass: 0.6 } });
  if (f < start) return null;
  const sag = 4 * Math.sin(f / 16);
  return (
    <g transform={`translate(${x} ${y + sag}) rotate(-7) scale(${(r / 78) * pop})`}>
      <circle cx={0} cy={0} r={78} fill={PAPER_FILL} stroke={C.ink} strokeWidth={6} />
      <path d="M-74 -18 C -70 -80, 60 -96, 76 -24 C 50 -52, -20 -60, -74 -18 Z" fill={DARK() ? "#b9823f" : C.ink} />
      <path d="M-42 -20 L -16 -32 M16 -32 L 42 -20" stroke={C.ink} strokeWidth={6} strokeLinecap="round" />
      <path d="M-36 -2 C -30 6, -20 6, -14 -2 M14 -2 C 20 6, 30 6, 36 -2" fill="none" stroke={C.ink} strokeWidth={6} strokeLinecap="round" />
      <path d="M-20 42 C -8 30, 8 30, 20 42" fill="none" stroke={C.ink} strokeWidth={5} strokeLinecap="round" />
    </g>
  );
};
/** A night window; stars inside it. */
const NightWindow: React.FC<{ x: number; y: number; w: number; h: number; start?: number }> = ({ x, y, w, h, start = 0 }) => {
  const f = useCurrentFrame();
  return (
    <>
      <Ink d={`M${x} ${y} L ${x + w} ${y} L ${x + w} ${y + h} L ${x} ${y + h} Z`} start={start} dur={16} w={7} fill={DARK() ? "#05070f" : "rgba(33,26,21,0.12)"} />
      <Ink d={`M${x + w / 2} ${y + 2} L ${x + w / 2} ${y + h - 2} M${x + 2} ${y + h / 2} L ${x + w - 2} ${y + h / 2}`} start={start + 8} dur={10} w={4} color={C.inkSoft} />
      <Ink d={`M${x - 22} ${y + h + 4} L ${x + w + 22} ${y + h + 4}`} start={start + 6} dur={8} w={8} />
      {[[0.2, 0.22], [0.72, 0.16], [0.3, 0.7], [0.82, 0.62]].map(([a, b], i) => (
        <circle key={i} cx={x + w * a} cy={y + h * b} r={4} fill={C.ink} opacity={prog(f, start + 14, start + 20) * (0.35 + 0.5 * Math.abs(Math.sin(f / 11 + i)))} />
      ))}
    </>
  );
};

/** The hallway, one lamp, and the scene finally lands: a spark over your head. calm: it is caught, the phone is rolling. */
type Hall = { type: "hall"; seconds: number; line: string; accent: string; page?: string; calm?: boolean; sparkAt?: number };
const HallScene: React.FC<{ s: Hall }> = ({ s }) => {
  const f = useCurrentFrame();
  const FY = 1400, LX = 836;
  const sparkAt = s.sparkAt ?? 26;
  const lit = 0.85 + 0.15 * Math.sin(f / 13);
  const rec = Math.floor(f / 12) % 2 === 0;
  return (
    <AbsoluteFill>
      <Sfx name="cine/switch" at={8} vol={0.4} />
      <Sfx name="cine/ping" at={sparkAt} vol={0.6} />
      {s.calm && <Sfx name="boop_hi" at={sparkAt + 10} vol={0.5} />}
      <AbsoluteFill style={{ background: `radial-gradient(circle 520px at ${LX}px 900px, rgba(242,183,91,${0.26 * lit * prog(f, 8, 18)}) 0%, rgba(242,183,91,0) 100%)` }} />
      <svg viewBox="0 0 1080 1920" style={{ position: "absolute", inset: 0 }}>
        {/* the hallway: the floor, a door, the skirting running away */}
        <Ink d={`M50 ${FY} C 380 ${FY - 8}, 700 ${FY + 8}, 1030 ${FY}`} start={0} dur={16} w={8} />
        <Ink d={`M96 ${FY - 2} L 96 800 L 316 800 L 316 ${FY - 2}`} start={4} dur={16} w={7} fill={PAPER_FILL} />
        <Ink d="M130 850 L 282 850 L 282 1060 L 130 1060 Z M130 1110 L 282 1110 L 282 1340 L 130 1340 Z" start={14} dur={12} w={4} color={C.inkSoft} />
        <circle cx={290} cy={1088} r={10} fill={C.ink} opacity={prog(f, 18, 24)} />
        {/* the one lamp */}
        <Ink d={`M${LX} ${FY - 2} L ${LX} 900 M${LX - 56} ${FY - 2} L ${LX + 56} ${FY - 2}`} start={6} dur={12} w={7} />
        <Ink d={`M${LX - 84} 900 L ${LX + 84} 900 L ${LX + 52} 770 L ${LX - 52} 770 Z`} start={10} dur={12} w={7} fill={`rgba(242,183,91,${0.55 * lit})`} />
        {/* you, mid speech, the pages in your hand */}
        <Ink d={`M410 ${FY - 4} C 410 1250, 470 1180, 550 1180 C 630 1180, 690 1250, 690 ${FY - 4}`} start={10} dur={12} w={6} fill="rgba(232,121,43,0.35)" />
        <Face x={550} y={1082} r={86} hope={prog(f, sparkAt, sparkAt + 10)} start={8} />
        {!s.calm && (
          <g transform={`translate(726 1262) rotate(${9 + Math.sin(f / 10) * 3})`} opacity={prog(f, 14, 22)}>
            <rect x={-84} y={-98} width={168} height={196} fill={PAGE} stroke={C.ink} strokeWidth={5} />
            <text x={0} y={-56} textAnchor="middle" fontFamily={F.sans} fontWeight={600} fontSize={22} letterSpacing={1.5} fill={C.ink}>{s.page ?? "THE SEAGULL"}</text>
            <path d="M-60 -24 L 60 -24 M-60 2 L 44 2 M-60 28 L 54 28 M-60 54 L 30 54" stroke={C.inkSoft} strokeWidth={4} strokeLinecap="round" />
          </g>
        )}
        {s.calm && (
          <g opacity={prog(f, 6, 14)}>
            {/* the phone on its side, on a stack of plays, rolling */}
            <path d={`M196 ${FY - 4} L 196 ${FY - 44} L 396 ${FY - 44} L 396 ${FY - 4} M210 ${FY - 44} L 210 ${FY - 84} L 384 ${FY - 84} L 384 ${FY - 44}`} fill={PAPER_FILL} stroke={C.ink} strokeWidth={5} strokeLinejoin="round" />
            <rect x={186} y={FY - 216} width={224} height={126} rx={18} fill={APP.bg} stroke={C.ink} strokeWidth={6} />
            <circle cx={214} cy={FY - 188} r={9} fill="#e5484d" opacity={rec ? 1 : 0.25} />
            <circle cx={384} cy={FY - 153} r={15} fill="none" stroke="#f4ead9" strokeWidth={4} />
            <circle cx={384} cy={FY - 153} r={8} fill="#e5484d" />
            <circle cx={290} cy={FY - 160} r={22} fill="none" stroke="rgba(244,234,217,0.7)" strokeWidth={4} />
            <path d={`M262 ${FY - 108} C 262 ${FY - 132}, 318 ${FY - 132}, 318 ${FY - 108}`} fill="none" stroke="rgba(244,234,217,0.7)" strokeWidth={4} />
          </g>
        )}
        <Spark x={550} y={886} at={sparkAt} />
      </svg>
      <AbsoluteFill style={{ alignItems: "center", paddingTop: 290 }}>
        <Rise at={6}><Headline text={s.line} accent={s.accent} color={C.ink} size={92} /></Rise>
      </AbsoluteFill>
    </AbsoluteFill>
  );
};

/** You grab the phone: unlock, swipe, the wrong app, the camera, flip it. The spark floats out of the window. */
type Fumble = { type: "fumble"; seconds: number; line: string; accent: string; steps: string[]; at?: number[] };
const FumbleIcon: React.FC<{ k: number }> = ({ k }) => {
  const st = { fill: "none", stroke: APP.cream, strokeWidth: 9, strokeLinecap: "round" as const, strokeLinejoin: "round" as const };
  return k === 0 ? (<g><rect x={-46} y={-10} width={92} height={74} rx={10} {...st} /><path d="M-28 -10 L -28 -34 C -28 -72, 28 -72, 28 -34 L 28 -10" {...st} /></g>)
    : k === 1 ? (<g><path d="M-70 20 L 60 20 M26 -14 L 62 20 L 26 54" {...st} /><path d="M-70 -30 L -10 -30" {...st} opacity={0.4} /></g>)
    : k === 2 ? (<g><rect x={-52} y={-66} width={104} height={132} rx={12} {...st} /><path d="M-30 -40 L 30 -40 M-30 -6 L -22 -6 M-4 -6 L 4 -6 M22 -6 L 30 -6 M-30 26 L -22 26 M-4 26 L 4 26 M22 26 L 30 26" {...st} strokeWidth={8} /><path d="M-74 -86 L 74 86 M74 -86 L -74 86" stroke="#e5484d" strokeWidth={12} strokeLinecap="round" /></g>)
    : k === 3 ? (<g><path d="M-70 -36 L -34 -36 L -20 -58 L 20 -58 L 34 -36 L 70 -36 L 70 52 L -70 52 Z" {...st} /><circle cx={0} cy={8} r={26} {...st} /></g>)
    : (<g><path d="M-58 -10 C -50 -62, 30 -70, 56 -30 M56 -62 L 58 -28 L 24 -30" {...st} /><path d="M58 14 C 50 66, -30 74, -56 34 M-56 66 L -58 32 L -24 34" {...st} /></g>);
};
const FumbleScene: React.FC<{ s: Fumble }> = ({ s }) => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  const total = Math.round(s.seconds * FPS);
  const n = s.steps.length;
  const ats = s.at ?? s.steps.map((_, i) => 14 + Math.round(((total - 50) * i) / n));
  let k = -1; ats.forEach((a, i) => { if (f >= a) k = i; });
  const since = k >= 0 ? f - ats[k] : 0;
  const pop = k >= 0 ? spring({ frame: since, fps, config: { damping: 10, mass: 0.5 } }) : 0;
  const shake = Math.sin(f * 1.5) * 5;
  // the spark drifts off, up and out through the window
  const d = Easing.inOut(Easing.cubic)(prog(f, 16, total - 6));
  const sx = interpolate(d, [0, 1], [250, 800]), sy = interpolate(d, [0, 0.5, 1], [820, 640, 716]) + Math.sin(f / 7) * 14;
  const PXc = 610, PYc = 1104;
  return (
    <AbsoluteFill>
      {ats.map((a, i) => <Sfx key={i} name={i === 2 ? "thud" : "cine/tap"} at={a} vol={i === 2 ? 0.5 : 0.6} />)}
      <Sfx name="cine/toing" at={ats[2] + 4} vol={0.35} />
      <svg viewBox="0 0 1080 1920" style={{ position: "absolute", inset: 0 }}>
        <NightWindow x={650} y={580} w={300} h={290} start={0} />
        {/* you, eyes on the phone */}
        <Ink d="M96 1400 C 96 1220, 160 1150, 250 1150 C 340 1150, 404 1220, 404 1400" start={6} dur={12} w={6} fill="rgba(232,121,43,0.35)" />
        <Face x={250} y={1052} r={84} panic={0.2 + 0.75 * prog(f, 20, total - 20)} tilt={8} start={4} />
        {/* the phone, in two hands */}
        <g transform={`translate(${PXc + shake} ${PYc}) rotate(${-4 + shake * 0.5})`} opacity={prog(f, 6, 14)}>
          <rect x={-170} y={-270} width={340} height={540} rx={46} fill={APP.bg} stroke={C.ink} strokeWidth={7} />
          <rect x={-44} y={-250} width={88} height={24} rx={12} fill="#000" />
          {k >= 0 && (
            <g transform={`scale(${0.7 + 0.3 * pop})`} opacity={Math.min(1, pop * 1.6)}>
              <g transform="translate(0 -40) scale(1.25)"><FumbleIcon k={k} /></g>
              <text x={0} y={130} textAnchor="middle" fontFamily={F.sans} fontWeight={600} fontSize={50} fill={k === 2 ? "#e5484d" : APP.cream}>{s.steps[k]}</text>
            </g>
          )}
          {s.steps.map((_, i) => <circle key={i} cx={(i - (n - 1) / 2) * 30} cy={222} r={7} fill={i <= k ? APP.yellow : "rgba(244,234,217,0.25)"} />)}
          {/* thumbs */}
          <path d="M-196 150 C -150 120, -110 150, -120 200 C -130 240, -180 250, -210 230" fill={PAPER_FILL} stroke={C.ink} strokeWidth={6} strokeLinejoin="round" transform={`rotate(${Math.sin(f * 0.9) * 6} -170 200)`} />
          <path d="M196 90 C 150 60, 110 90, 120 140 C 130 180, 180 190, 210 170" fill={PAPER_FILL} stroke={C.ink} strokeWidth={6} strokeLinejoin="round" transform={`rotate(${Math.cos(f * 1.1) * 7} 170 140)`} />
        </g>
        <Spark x={sx} y={sy} k={interpolate(d, [0, 0.75, 1], [0.9, 0.7, 0.18])} at={0} />
      </svg>
      <AbsoluteFill style={{ alignItems: "center", paddingTop: 290 }}>
        <Rise at={6}><Headline text={s.line} accent={s.accent} color={C.ink} size={92} /></Rise>
      </AbsoluteFill>
    </AbsoluteFill>
  );
};

/** The camera is finally open. The spark is not: it is a dot in the night, and then it is not there. */
type Gone = { type: "gone"; seconds: number; line: string; accent: string; outAt?: number };
const GoneScene: React.FC<{ s: Gone }> = ({ s }) => {
  const f = useCurrentFrame();
  const outAt = s.outAt ?? 34;
  const far = 1 - prog(f, outAt, outAt + 10);
  return (
    <AbsoluteFill>
      <Sfx name="cine/pong" at={8} vol={0.45} />
      <Sfx name="cine/plink" at={outAt} vol={0.4} />
      <svg viewBox="0 0 1080 1920" style={{ position: "absolute", inset: 0 }}>
        <NightWindow x={560} y={600} w={380} h={420} start={0} />
        {/* the spark, far off, going out */}
        <g transform={`translate(${800 + f * 0.5} ${760 - f * 0.6})`} opacity={far}>
          <path d={sparkD(20 - Math.min(10, f / 5))} fill={C.orange} />
        </g>
        {/* where it was */}
        <Spark x={300} y={900} at={10} ghost />
        <Ink d="M150 1400 C 150 1240, 214 1196, 300 1196 C 386 1196, 450 1240, 450 1400" start={4} dur={12} w={6} fill="rgba(232,121,43,0.35)" />
        <FlatFace x={300} y={1104} r={86} start={4} />
        {/* the phone, camera open at last, hanging from one hand */}
        <g transform={`translate(600 1290) rotate(${24 + Math.sin(f / 12) * 4})`} opacity={prog(f, 10, 18)}>
          <rect x={-74} y={-128} width={148} height={256} rx={24} fill={APP.bg} stroke={C.ink} strokeWidth={6} />
          <g transform="translate(0 -6) scale(0.62)"><FumbleIcon k={3} /></g>
          <circle cx={0} cy={92} r={15} fill="none" stroke={APP.cream} strokeWidth={4} />
        </g>
        <Ink d="M50 1400 C 380 1392, 700 1408, 1030 1400" start={0} dur={16} w={8} />
        {/* a sigh */}
        {[0, 1, 2].map((i) => <path key={i} d={`M${410 + i * 34} ${1150 - i * 12} q 14 -10 28 0`} fill="none" stroke={C.inkSoft} strokeWidth={5} strokeLinecap="round" opacity={prog(f, 20 + i * 5, 26 + i * 5) * (1 - prog(f, 44 + i * 5, 54 + i * 5))} />)}
      </svg>
      <AbsoluteFill style={{ alignItems: "center", paddingTop: 290 }}>
        <Rise at={6}><Headline text={s.line} accent={s.accent} color={C.ink} size={92} /></Rise>
      </AbsoluteFill>
    </AbsoluteFill>
  );
};

/** Word by word captions for the narration (Canberk, 2026-11-08: drawn films need captions). Ink on a
 *  soft paper pill above the bottom quarter, the spoken word in orange. Hidden on the end card. */

// ---------- the read-through, the dry highlighter, the pages in the air (2026-11-19, bring your sides: scan and map) ----------
/** The first read-through: the whole script lands on the table with a thud, and you are in very little of it.
 *  `calm` is the same table after: the big script shut, your few scenes in a slim, lit set of pages. */
type Thud = { type: "thud"; seconds: number; line: string; accent: string; title: string; pages: string; tent?: string; slim?: string; calm?: boolean; /** scene frame the script lands on (the first scene of a film starts 62 frames in) */ landAt?: number };
const ThudScene: React.FC<{ s: Thud }> = ({ s }) => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  const TY = 1180, BX = 600, BW = 380, BH = 132;
  const LAND = s.landAt ?? 10;
  const drop = s.calm ? 1 : spring({ frame: f - (LAND - 8), fps, config: { damping: 9, mass: 0.7, stiffness: 160 } });
  const y = TY - BH - (1 - drop) * 620;
  const squash = s.calm ? 0 : Math.max(0, 1 - Math.abs(f - LAND - 2) / 5) * 0.08;
  const lit = s.calm ? spring({ frame: f - 10, fps, config: { damping: 12 } }) : 0;
  const dust = s.calm ? 0 : prog(f, LAND, LAND + 22);
  return (
    <AbsoluteFill>
      {!s.calm && <Sfx name="thud" at={LAND} vol={0.9} />}
      {!s.calm && <Sfx name="cine/toing" at={LAND + 16} vol={0.35} />}
      {s.calm && <Sfx name="cine/ping" at={10} vol={0.5} />}
      {s.calm && <Sfx name="boop_hi" at={18} vol={0.5} />}
      <AbsoluteFill style={{ background: `radial-gradient(circle 280px at 330px 1070px, rgba(232,121,43,${0.36 * lit}) 0%, rgba(232,121,43,0) 100%)` }} />
      <svg viewBox="0 0 1080 1920" style={{ position: "absolute", inset: 0 }}>
        {/* the read-through table */}
        <Ink d={`M90 ${TY} C 360 ${TY - 8}, 700 ${TY + 8}, 990 ${TY}`} start={0} dur={14} w={8} />
        <Ink d={`M170 ${TY + 2} L 190 ${TY + 210} M910 ${TY + 2} L 890 ${TY + 210}`} start={8} dur={10} w={6} color={C.inkSoft} />
        {/* you, behind the table */}
        <Ink d={`M150 ${TY - 4} C 150 ${TY - 86}, 240 ${TY - 110}, 320 ${TY - 110} C 400 ${TY - 110}, 490 ${TY - 86}, 490 ${TY - 4}`} start={4} dur={12} w={6} fill="rgba(232,121,43,0.35)" />
        <Face x={320} y={TY - 200} r={88} panic={s.calm ? 0 : 0.8 * prog(f, LAND + 4, LAND + 26)} hope={s.calm ? prog(f, 12, 22) : 0} start={4} />
        {/* the name tent */}
        {s.tent && !s.calm && (
          <g transform={`translate(330 ${TY - 2})`} opacity={prog(f, 6, 14)}>
            <path d="M-78 0 L -62 -62 L 62 -62 L 78 0 Z" fill="#ffffff" stroke={C.ink} strokeWidth={5} strokeLinejoin="round" />
            <text x={0} y={-18} textAnchor="middle" fontFamily={F.sans} fontWeight={600} fontSize={36} letterSpacing={3} fill={C.ink}>{s.tent}</text>
          </g>
        )}
        {/* the script: a brick of pages */}
        <g transform={`translate(${s.calm ? BX + 30 : BX} ${y + BH * squash}) scale(${1 + squash} ${1 - squash})`} opacity={s.calm ? 0.55 : 1}>
          <path d={`M0 0 L 46 -40 L ${BW + 46} -40 L ${BW} 0 Z`} fill="#ffffff" stroke={C.ink} strokeWidth={6} strokeLinejoin="round" />
          <rect x={0} y={0} width={BW} height={BH} fill={PAPER_FILL} stroke={C.ink} strokeWidth={6} />
          <path d={`M${BW} 0 L ${BW + 46} -40 L ${BW + 46} ${BH - 40} L ${BW} ${BH} Z`} fill={PAPER_FILL} stroke={C.ink} strokeWidth={6} strokeLinejoin="round" />
          {Array.from({ length: 9 }, (_, i) => <path key={i} d={`M8 ${13 * (i + 1)} L ${BW - 8} ${13 * (i + 1)}`} stroke={C.inkSoft} strokeWidth={3} />)}
          <text x={BW / 2 + 22} y={-10} textAnchor="middle" fontFamily={F.sans} fontWeight={600} fontSize={26} letterSpacing={4} fill={C.ink} transform="skewX(-48)" style={{ transformOrigin: `${BW / 2 + 22}px -10px` }}>{s.title}</text>
        </g>
        {/* how many pages */}
        {!s.calm && (
          <g transform={`translate(${BX + BW - 150} ${TY - BH - 170}) rotate(7) scale(${spring({ frame: f - LAND - 6, fps, config: { damping: 9, mass: 0.5 } })})`}>
            <rect x={-122} y={-46} width={244} height={92} rx={8} fill={HL} stroke={C.ink} strokeWidth={6} />
            <text x={0} y={16} textAnchor="middle" fontFamily={F.sans} fontWeight={600} fontSize={50} fill={C.ink}>{s.pages}</text>
          </g>
        )}
        {/* dust off the table */}
        {!s.calm && dust > 0 && dust < 1 && [-1, 1].map((d) => [0, 1, 2].map((i) => (
          <circle key={`${d}${i}`} cx={BX + BW / 2 + d * (BW / 2 + 30 + dust * (50 + i * 34))} cy={TY - 14 - dust * (20 + i * 22)} r={(16 - i * 3) * (1 - dust * 0.4)} fill="none" stroke={C.inkSoft} strokeWidth={4} opacity={1 - dust} />
        )))}
        {/* after: your scenes, slim and lit */}
        {s.calm && (
          <g transform={`translate(560 ${TY - 96}) rotate(${-6 + Math.sin(f / 16) * 1.5}) scale(${0.6 + 0.4 * lit})`} opacity={Math.min(1, lit * 1.5)}>
            <rect x={-96} y={-124} width={192} height={236} fill="#ffffff" stroke={C.ink} strokeWidth={4} transform="rotate(5)" />
            <rect x={-96} y={-124} width={192} height={236} fill="#ffffff" stroke={C.ink} strokeWidth={6} />
            <text x={0} y={-70} textAnchor="middle" fontFamily={F.sans} fontWeight={600} fontSize={34} letterSpacing={3} fill={C.ink}>{s.tent ?? ""}</text>
            <text x={0} y={-28} textAnchor="middle" fontFamily={F.serifI} fontStyle="italic" fontSize={30} fill={C.orange}>{s.slim ?? ""}</text>
            <path d="M-66 6 L 66 6 M-66 32 L 44 32 M-66 58 L 58 58 M-66 84 L 26 84" stroke={C.inkSoft} strokeWidth={5} strokeLinecap="round" />
          </g>
        )}
      </svg>
      <AbsoluteFill style={{ alignItems: "center", paddingTop: 290 }}>
        <Rise at={6}><Headline text={s.line} accent={s.accent} color={C.ink} size={92} /></Rise>
      </AbsoluteFill>
    </AbsoluteFill>
  );
};

/** Hunting for your lines with a highlighter: the pages flip, one name gets the yellow, and the pen runs dry halfway. */
type Dry = { type: "dry"; seconds: number; line: string; accent: string; names: string[]; mine: string; head?: string; dryAt?: number };
const DryScene: React.FC<{ s: Dry }> = ({ s }) => {
  const f = useCurrentFrame();
  const PXL = 250, PYT = 640, PWD = 580, PHT = 640, ROW = 74;
  const dryAt = s.dryAt ?? 62;
  const flips = Math.min(46, 3 + Math.floor(prog(f, 8, dryAt + 30) * 44));
  const rows = s.names.slice(0, 7);
  const mineIdx = rows.map((n, i) => (n === s.mine ? i : -1)).filter((i) => i >= 0);
  // the pen works through the rows that are yours: the first swipe is full, the second dies halfway
  const seg = (k: number) => prog(f, 22 + k * 26, 40 + k * 26);
  const cur = seg(1) > 0 ? 1 : 0;
  const rowY = (i: number) => PYT + 150 + i * ROW;
  const penRow = mineIdx[Math.min(cur, mineIdx.length - 1)] ?? 0;
  const penP = seg(cur);
  const scratch = f > dryAt ? Math.sin(f * 1.6) * 26 : 0;
  const penX = PXL + 150 + penP * (cur === 1 ? 200 : 370) + scratch;
  const penY = rowY(penRow) - 6;
  return (
    <AbsoluteFill>
      <Sfx name="pencil_long" at={22} vol={0.5} />
      <Sfx name="pencil_short" at={48} vol={0.5} />
      <Sfx name="cine/toing" at={dryAt} vol={0.45} />
      <Sfx name="pencil_short" at={dryAt + 12} vol={0.35} />
      <svg viewBox="0 0 1080 1920" style={{ position: "absolute", inset: 0 }}>
        {/* the pages behind */}
        <rect x={PXL + 18} y={PYT + 14} width={PWD} height={PHT} fill="#ffffff" stroke={C.inkSoft} strokeWidth={4} />
        <rect x={PXL + 9} y={PYT + 7} width={PWD} height={PHT} fill="#ffffff" stroke={C.inkSoft} strokeWidth={4} />
        <Ink d={`M${PXL} ${PYT} L ${PXL + PWD} ${PYT} L ${PXL + PWD} ${PYT + PHT} L ${PXL} ${PYT + PHT} Z`} start={0} dur={14} w={6} fill="#ffffff" />
        <g opacity={prog(f, 6, 16)}>
          <text x={PXL + 40} y={PYT + 70} fontFamily={F.sans} fontWeight={600} fontSize={30} letterSpacing={4} fill={C.ink}>{s.head ?? ""}</text>
          <text x={PXL + PWD - 40} y={PYT + 70} textAnchor="end" fontFamily={F.sans} fontWeight={600} fontSize={30} fill={C.inkSoft}>{`p. ${flips}`}</text>
          <path d={`M${PXL + 40} ${PYT + 92} L ${PXL + PWD - 40} ${PYT + 92}`} stroke={C.inkSoft} strokeWidth={3} />
          {rows.map((n, i) => {
            const k = mineIdx.indexOf(i);
            const p = k < 0 ? 0 : seg(k);
            const full = k === 0;
            return (
              <g key={i}>
                {k >= 0 && p > 0 && (full ? (
                  <rect x={PXL + 32} y={rowY(i) - 34} width={(PWD - 64) * p} height={48} fill={HL} opacity={0.9} />
                ) : (
                  <>
                    <rect x={PXL + 32} y={rowY(i) - 34} width={Math.min(150, 330 * p)} height={48} fill={HL} opacity={0.75} />
                    {p > 0.45 && [0, 1, 2, 3].map((j) => <path key={j} d={`M${PXL + 190 + j * 34} ${rowY(i) - 26 + (j % 2) * 18} l 24 ${j % 2 ? -8 : 8}`} stroke={HL} strokeWidth={7} strokeLinecap="round" opacity={Math.max(0, 0.8 - j * 0.22) * prog(f, dryAt - 10 + j * 3, dryAt + j * 3)} />)}
                  </>
                ))}
                <text x={PXL + 40} y={rowY(i)} fontFamily={F.sans} fontWeight={600} fontSize={30} letterSpacing={2} fill={n === s.mine ? C.ink : C.inkSoft}>{n}</text>
                <path d={`M${PXL + 250} ${rowY(i) - 10} L ${PXL + PWD - 50 - ((i * 53) % 120)} ${rowY(i) - 10}`} stroke={C.inkSoft} strokeWidth={6} strokeLinecap="round" opacity={0.6} />
              </g>
            );
          })}
        </g>
        {/* the highlighter */}
        {f >= 16 && (
          <g transform={`translate(${penX} ${penY}) rotate(${38 + (f > dryAt ? Math.sin(f * 1.6) * 5 : 0)})`} opacity={prog(f, 16, 22)}>
            <path d="M-10 0 L 10 0 L 16 -34 L -16 -34 Z" fill={f > dryAt ? "#e9e2c4" : HL} stroke={C.ink} strokeWidth={5} strokeLinejoin="round" />
            <rect x={-30} y={-250} width={60} height={216} rx={12} fill={PAPER_FILL} stroke={C.ink} strokeWidth={6} />
            <rect x={-30} y={-110} width={60} height={46} fill={HL} stroke={C.ink} strokeWidth={5} />
          </g>
        )}
        {/* dry */}
        {f > dryAt + 4 && [0, 1, 2].map((i) => <path key={i} d={`M${penX + 70 + i * 26} ${penY - 70 - i * 30} l 22 -14`} stroke={C.ink} strokeWidth={5} strokeLinecap="round" opacity={0.4 + 0.6 * Math.abs(Math.sin(f / 3 + i))} />)}
      </svg>
      <AbsoluteFill style={{ alignItems: "center", paddingTop: 290 }}>
        <Rise at={6}><Headline text={s.line} accent={s.accent} color={C.ink} size={92} /></Rise>
      </AbsoluteFill>
    </AbsoluteFill>
  );
};

/** The director moves a scene and your marked pages go up in the air, out of order. */
type Scatter = { type: "scatter"; seconds: number; line: string; accent: string; say: string; labels: string[]; goAt?: number };
const ScatterScene: React.FC<{ s: Scatter }> = ({ s }) => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  const goAt = s.goAt ?? 34;
  const CX = 560, CY = 1150;
  const spots: [number, number, number][] = [[-330, -280, -24], [-70, -340, 14], [210, -330, 32], [330, -150, -18], [-360, -90, 20], [120, -200, -36]];
  return (
    <AbsoluteFill>
      <Sfx name="pop" at={8} vol={0.6} />
      <Sfx name="toss" at={goAt} vol={0.8} />
      <Sfx name="slide" at={goAt + 6} vol={0.4} />
      <Sfx name="cine/toing" at={goAt + 14} vol={0.4} />
      <svg viewBox="0 0 1080 1920" style={{ position: "absolute", inset: 0 }}>
        {/* the director, off to the side, and what they said */}
        <Cloud x={400} y={625} w={600} h={160} at={8} text={s.say} size={42} hot />
        {/* you */}
        <Ink d={`M${CX - 170} ${CY + 180} C ${CX - 170} ${CY + 90}, ${CX - 80} ${CY + 64}, ${CX} ${CY + 64} C ${CX + 80} ${CY + 64}, ${CX + 170} ${CY + 90}, ${CX + 170} ${CY + 180}`} start={2} dur={12} w={6} fill="rgba(232,121,43,0.35)" />
        <Face x={CX} y={CY} r={92} panic={0.9 * prog(f, goAt - 4, goAt + 14)} start={4} />
        {/* the pages */}
        {s.labels.slice(0, 6).map((lab, i) => {
          const sp = spots[i];
          const go = spring({ frame: f - goAt - i * 2, fps, config: { damping: 13, mass: 0.8 } });
          const drift = Math.max(0, f - goAt - 14);
          const x = CX + 150 + (sp[0] - 150) * go + Math.sin((f + i * 20) / 11) * 14 * go;
          const y = CY + 120 + (sp[1] - 120) * go + drift * 0.9 + Math.cos((f + i * 31) / 13) * 12 * go;
          const rot = 6 + (sp[2] - 6) * go + Math.sin((f + i * 17) / 9) * 12 * go;
          return (
            <g key={i} transform={`translate(${x} ${y}) rotate(${rot})`} opacity={prog(f, 4, 12)}>
              <rect x={-66} y={-84} width={132} height={168} fill="#ffffff" stroke={C.ink} strokeWidth={5} />
              <text x={0} y={-44} textAnchor="middle" fontFamily={F.sans} fontWeight={600} fontSize={24} letterSpacing={2} fill={C.ink}>{lab}</text>
              <rect x={-48} y={-22} width={74} height={18} fill={HL} opacity={i % 2 ? 0.9 : 0} />
              <path d="M-48 -12 L 48 -12 M-48 12 L 34 12 M-48 36 L 44 36 M-48 60 L 20 60" stroke={C.inkSoft} strokeWidth={4} strokeLinecap="round" />
            </g>
          );
        })}
      </svg>
      <AbsoluteFill style={{ alignItems: "center", paddingTop: 290 }}>
        <Rise at={6}><Headline text={s.line} accent={s.accent} color={C.ink} size={92} /></Rise>
      </AbsoluteFill>
    </AbsoluteFill>
  );
};

// ---------- the tally sheet, the snapped pencil, the fresh ink (2026-11-20, nobody brings that one: Benedick) ----------
/** The casting director, seen over the top of the sheet: glasses, tired lines for eyes, then wide awake. */
const Caster: React.FC<{ x: number; y: number; awake: number; start?: number; k?: number }> = ({ x, y, awake, start = 0, k = 1 }) => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  if (f < start) return null;
  const pop = spring({ frame: f - start, fps, config: { damping: 13, mass: 0.6 } });
  const lift = awake * 22;
  return (
    <g transform={`translate(${x} ${y - lift}) scale(${k * pop}) rotate(${(1 - awake) * 7})`}>
      <path d="M-128 196 C -128 96, -60 78, 0 78 C 60 78, 128 96, 128 196 Z" fill={PAPER_FILL} stroke={C.ink} strokeWidth={6} strokeLinejoin="round" />
      <circle cx={0} cy={0} r={86} fill={PAPER_FILL} stroke={C.ink} strokeWidth={6} />
      <path d="M-84 -20 C -92 -74, -40 -104, 8 -98 C 52 -96, 86 -66, 84 -22 C 60 -56, 20 -70, -20 -62 C -48 -58, -70 -44, -84 -20 Z" fill={DARK() ? "#8f95b8" : C.ink} />
      <path d={`M-46 ${-34 - awake * 16} L -14 ${-38 - awake * 12} M14 ${-38 - awake * 12} L 46 ${-34 - awake * 16}`} stroke={C.ink} strokeWidth={6} strokeLinecap="round" />
      <circle cx={-30} cy={-4} r={25} fill="none" stroke={C.ink} strokeWidth={5} />
      <circle cx={30} cy={-4} r={25} fill="none" stroke={C.ink} strokeWidth={5} />
      <path d="M-5 -6 L 5 -6" stroke={C.ink} strokeWidth={5} />
      {awake < 0.5 ? (
        <path d="M-42 -2 L -18 -2 M18 -2 L 42 -2" stroke={C.ink} strokeWidth={6} strokeLinecap="round" />
      ) : (
        <g><circle cx={-30} cy={-6} r={6 + awake * 5} fill={C.ink} /><circle cx={30} cy={-6} r={6 + awake * 5} fill={C.ink} /></g>
      )}
      {awake < 0.5 ? (
        <path d="M-20 44 C -8 36, 8 36, 20 44" fill="none" stroke={C.ink} strokeWidth={5} strokeLinecap="round" />
      ) : (
        <ellipse cx={0} cy={44} rx={13} ry={9 + awake * 7} fill={C.ink} />
      )}
    </g>
  );
};
/** Tally marks in fives: four strokes and a slash. `n` marks are down so far. */
const TallyMarks: React.FC<{ x: number; y: number; n: number; per?: number; color?: string }> = ({ x, y, n, per = 3, color = C.ink }) => (
  <g>
    {Array.from({ length: n }, (_, i) => {
      const g = Math.floor(i / 5), j = i % 5, row = Math.floor(g / per), col = g % per;
      const gx = x + col * 176, gy = y + row * 104;
      return j < 4
        ? <path key={i} d={`M${gx + j * 26} ${gy} l ${(i % 3) - 1} 66`} stroke={color} strokeWidth={7} strokeLinecap="round" />
        : <path key={i} d={`M${gx - 16} ${gy + 54} L ${gx + 96} ${gy + 10}`} stroke={color} strokeWidth={7} strokeLinecap="round" />;
    })}
  </g>
);
const SheetBoard: React.FC<{ x: number; y: number; w: number; h: number; head: string; start?: number; children?: React.ReactNode }> = ({ x, y, w, h, head, start = 0, children }) => {
  const f = useCurrentFrame();
  return (
    <g>
      <Ink d={`M${x} ${y} L ${x + w} ${y} L ${x + w} ${y + h} L ${x} ${y + h} Z`} start={start} dur={14} w={6} fill={PAGE} />
      <g opacity={prog(f, start + 6, start + 14)}>
        <rect x={x + w / 2 - 90} y={y - 30} width={180} height={56} rx={10} fill={PAPER_FILL} stroke={C.ink} strokeWidth={6} />
        <text x={x + 44} y={y + 96} fontFamily={F.sans} fontWeight={600} fontSize={32} letterSpacing={5} fill={C.inkSoft}>{head}</text>
        <path d={`M${x + 44} ${y + 120} L ${x + w - 44} ${y + 120}`} stroke={C.inkSoft} strokeWidth={3} />
        {children}
      </g>
    </g>
  );
};
/** The casting director's tally sheet: one name, ticked again and again. */
type Tally = { type: "tally"; seconds: number; line: string; accent: string; head: string; name: string; marks?: number; from?: number; every?: number };
const TallyScene: React.FC<{ s: Tally }> = ({ s }) => {
  const f = useCurrentFrame();
  const X = 170, Y = 610, W = 720, H = 640;
  const total = s.marks ?? 23, from = s.from ?? 20, every = s.every ?? 5;
  const n = Math.max(0, Math.min(total, Math.floor((f - from) / every) + 1));
  const g = Math.floor(Math.max(0, n - 1) / 5), j = Math.max(0, n - 1) % 5;
  const px = X + 70 + (g % 3) * 176 + j * 26, py = Y + 300 + Math.floor(g / 3) * 104 + 66;
  return (
    <AbsoluteFill>
      {Array.from({ length: total }, (_, i) => (i % 2 === 0 ? <Sfx key={i} name="cine/tick" at={from + i * every} vol={0.3} /> : null))}
      <svg viewBox="0 0 1080 1920" style={{ position: "absolute", inset: 0 }}>
        <SheetBoard x={X} y={Y} w={W} h={H} head={s.head}>
          <text x={X + 44} y={Y + 220} fontFamily={F.sans} fontWeight={600} fontSize={84} letterSpacing={6} fill={C.orange}>{s.name}</text>
          <TallyMarks x={X + 70} y={Y + 300} n={n} />
        </SheetBoard>
        {f >= from - 6 && (
          <g transform={`translate(${px + 8} ${py + 4}) rotate(${142 + Math.sin(f / 1.6) * 4})`} opacity={prog(f, from - 6, from)}>
            <path d="M0 0 L -13 -40 L 13 -40 Z" fill={PAPER_FILL} stroke={C.ink} strokeWidth={5} strokeLinejoin="round" />
            <rect x={-13} y={-270} width={26} height={230} fill={C.orange} stroke={C.ink} strokeWidth={5} />
            <rect x={-13} y={-300} width={26} height={30} fill="#d9898a" stroke={C.ink} strokeWidth={5} />
          </g>
        )}
      </svg>
      <AbsoluteFill style={{ alignItems: "center", paddingTop: 290 }}>
        <Rise at={6}><Headline text={s.line} accent={s.accent} color={C.ink} size={92} /></Rise>
      </AbsoluteFill>
    </AbsoluteFill>
  );
};
/** One more walks in saying the same name; one more tick, and the pencil snaps. */
type Snap = { type: "snap"; seconds: number; line: string; accent: string; say: string; inAt?: number; snapAt?: number };
const SnapScene: React.FC<{ s: Snap }> = ({ s }) => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  const inAt = s.inAt ?? 40, snapAt = s.snapAt ?? 110;
  const open = prog(f, inAt - 14, inAt);
  const walk = spring({ frame: f - inAt, fps, config: { damping: 14 } });
  const sn = f >= snapAt ? spring({ frame: f - snapAt, fps, config: { damping: 8, mass: 0.5 } }) : 0;
  const press = prog(f, snapAt - 26, snapAt);
  const DX = 700, DY = 640;
  return (
    <AbsoluteFill>
      <Sfx name="cine/click" at={inAt - 14} vol={0.6} />
      <Sfx name="pop" at={inAt + 12} vol={0.6} />
      <Sfx name="pencil_short" at={snapAt - 24} vol={0.6} />
      <Sfx name="cine/impact" at={snapAt} vol={0.5} />
      <Sfx name="cine/toing" at={snapAt + 6} vol={0.5} />
      <svg viewBox="0 0 1080 1920" style={{ position: "absolute", inset: 0 }}>
        {/* the door, and one more of him */}
        <Ink d={`M${DX} ${DY + 440} L ${DX} ${DY} L ${DX + 210} ${DY} L ${DX + 210} ${DY + 440}`} start={0} dur={14} w={6} />
        <path d={`M${DX} ${DY} L ${DX + 210 - open * 150} ${DY + open * 26} L ${DX + 210 - open * 150} ${DY + 440 + open * 22} L ${DX} ${DY + 440} Z`} fill={PAPER_FILL} stroke={C.ink} strokeWidth={6} strokeLinejoin="round" opacity={prog(f, 8, 16)} />
        {f >= inAt && (
          <g transform={`translate(${(1 - walk) * 90} 0)`} opacity={Math.min(1, walk * 1.4)}>
            <path d={`M${DX + 40} ${DY + 440} C ${DX + 40} ${DY + 300}, ${DX + 80} ${DY + 270}, ${DX + 130} ${DY + 270} C ${DX + 180} ${DY + 270}, ${DX + 220} ${DY + 300}, ${DX + 220} ${DY + 440} Z`} fill="rgba(232,121,43,0.35)" stroke={C.ink} strokeWidth={6} strokeLinejoin="round" />
            <Face x={DX + 130} y={DY + 190} r={70} hope={1} start={inAt} />
          </g>
        )}
        {f >= inAt + 12 && (() => {
          const bp = spring({ frame: f - inAt - 12, fps, config: { damping: 9, mass: 0.5 } });
          return (
            <g transform={`translate(${DX - 70} ${DY + 20 + Math.sin(f / 9) * 4}) scale(${bp})`}>
              <rect x={-190} y={-62} width={380} height={124} rx={62} fill={PAGE} stroke={C.ink} strokeWidth={6} />
              <path d="M110 58 L 150 104 L 150 56 Z" fill={PAGE} stroke={C.ink} strokeWidth={6} strokeLinejoin="round" />
              <text x={0} y={18} textAnchor="middle" fontFamily={F.serifI} fontStyle="italic" fontSize={58} fill={C.orange}>{s.say}</text>
            </g>
          );
        })()}
        {/* the casting director and the desk */}
        <Caster x={300} y={930} awake={0} start={4} />
        <Ink d={`M80 1140 C 300 1132, 520 1148, 640 1140`} start={2} dur={14} w={8} />
        {/* the pencil: pressed down, then in two */}
        <g transform={`translate(${560 + sn * 30} ${1120 + press * 6}) rotate(${-32 + sn * 26})`}>
          <path d="M0 0 L -13 -40 L 13 -40 Z" fill={PAPER_FILL} stroke={C.ink} strokeWidth={5} strokeLinejoin="round" />
          <rect x={-13} y={-150} width={26} height={110} fill={C.orange} stroke={C.ink} strokeWidth={5} />
        </g>
        <g transform={`translate(${560 - 80 + sn * 16} ${1120 - 128 - sn * 120 + press * 6}) rotate(${-32 - sn * 52})`}>
          <rect x={-13} y={-130} width={26} height={130} fill={C.orange} stroke={C.ink} strokeWidth={5} />
          <rect x={-13} y={-160} width={26} height={30} fill="#d9898a" stroke={C.ink} strokeWidth={5} />
        </g>
        {f >= snapAt && f < snapAt + 20 && [0, 1, 2, 3, 4].map((i) => {
          const a = -150 + i * 34, r0 = 34 + sn * 20, r1 = 74 + sn * 40;
          return <path key={i} d={`M${500 + Math.cos(a * Math.PI / 180) * r0} ${985 + Math.sin(a * Math.PI / 180) * r0} L ${500 + Math.cos(a * Math.PI / 180) * r1} ${985 + Math.sin(a * Math.PI / 180) * r1}`} stroke={C.orange} strokeWidth={7} strokeLinecap="round" opacity={1 - prog(f, snapAt + 6, snapAt + 20)} />;
        })}
        {f >= snapAt + 2 && (
          <text x={560} y={1290} textAnchor="middle" fontFamily={F.serifI} fontStyle="italic" fontSize={96} fill={C.orange} transform={`rotate(-6 560 1290) scale(1)`} opacity={Math.min(1, sn * 1.5)}>snap.</text>
        )}
      </svg>
      <AbsoluteFill style={{ alignItems: "center", paddingTop: 290 }}>
        <Rise at={6}><Headline text={s.line} accent={s.accent} color={C.ink} size={92} /></Rise>
      </AbsoluteFill>
    </AbsoluteFill>
  );
};
/** The next name goes down in fresh ink, and the casting director looks up. */
type Fresh = { type: "fresh"; seconds: number; line: string; accent: string; head: string; old: string; name: string; from: string; writeAt?: number; fromAt?: number; upAt?: number };
const FreshScene: React.FC<{ s: Fresh }> = ({ s }) => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  const X = 150, Y = 590, W = 780, H = 470;
  const wAt = s.writeAt ?? 40, fAt = s.fromAt ?? wAt + 60, upAt = s.upAt ?? fAt + 40;
  const n = Math.max(0, Math.min(s.name.length, Math.floor((f - wAt) / 2)));
  const up = f >= upAt ? spring({ frame: f - upAt, fps, config: { damping: 10, mass: 0.6 } }) : 0;
  const glint = 0.5 + 0.5 * Math.sin(f / 5);
  return (
    <AbsoluteFill>
      <Sfx name="pencil_long" at={wAt} vol={0.6} />
      <Sfx name="cine/ping" at={wAt + s.name.length * 2 + 4} vol={0.5} />
      <Sfx name="pencil_short" at={fAt} vol={0.4} />
      <Sfx name="boop_hi" at={upAt} vol={0.6} />
      <AbsoluteFill style={{ background: `radial-gradient(circle 330px at 540px ${Y + 300}px, rgba(242,183,91,${0.2 * prog(f, wAt, wAt + 40)}) 0%, rgba(242,183,91,0) 100%)` }} />
      <svg viewBox="0 0 1080 1920" style={{ position: "absolute", inset: 0 }}>
        <SheetBoard x={X} y={Y} w={W} h={H} head={s.head}>
          <text x={X + 44} y={Y + 186} fontFamily={F.sans} fontWeight={600} fontSize={40} letterSpacing={4} fill={C.inkSoft}>{s.old}</text>
          <g opacity={0.55}><TallyMarks x={X + 330} y={Y + 142} n={15} per={3} color={C.inkSoft} /></g>
          <path d={`M${X + 44} ${Y + 236} L ${X + W - 44} ${Y + 236}`} stroke={C.inkSoft} strokeWidth={3} />
          <text x={X + 44} y={Y + 336} fontFamily={F.serifI} fontStyle="italic" fontSize={86} fill={C.orange}>{s.name.slice(0, n)}</text>
          <text x={X + 48} y={Y + 410} fontFamily={F.sans} fontWeight={600} fontSize={38} letterSpacing={3} fill={C.ink} opacity={prog(f, fAt, fAt + 12)}>{s.from}</text>
          {n >= s.name.length && [0, 1, 2].map((i) => (
            <path key={i} d={`M${X + W - 96 + i * 22} ${Y + 262 - i * 16} l 0 -22 M${X + W - 107 + i * 22} ${Y + 251 - i * 16} l 22 0`} stroke={C.orange} strokeWidth={5} strokeLinecap="round" opacity={0.3 + 0.7 * Math.abs(Math.sin(f / 6 + i))} />
          ))}
        </SheetBoard>
        {/* the pen */}
        {f >= wAt - 8 && n < s.name.length && (
          <g transform={`translate(${X + 56 + (n / s.name.length) * 640} ${Y + 340}) rotate(${30 + Math.sin(f / 1.5) * 3})`} opacity={prog(f, wAt - 8, wAt)}>
            <path d="M0 0 L -12 -44 L 12 -44 Z" fill={C.orange} stroke={C.ink} strokeWidth={5} strokeLinejoin="round" />
            <rect x={-15} y={-250} width={30} height={206} rx={8} fill={PAPER_FILL} stroke={C.ink} strokeWidth={5} />
          </g>
        )}
        <circle cx={X + 60} cy={Y + 350} r={6 + glint * 3} fill={C.orange} opacity={n > 0 ? 0.8 : 0} />
        {/* the casting director, over the bottom edge of the sheet */}
        <Caster x={540} y={1172 + (1 - up) * 22} awake={up} start={6} k={0.8} />
        {up > 0.3 && [-1, 1].map((d) => [0, 1].map((i) => (
          <path key={`${d}${i}`} d={`M${540 + d * (118 + i * 34)} ${1086 - i * 32} l ${d * 26} -20`} stroke={C.orange} strokeWidth={6} strokeLinecap="round" opacity={Math.min(1, up)} />
        )))}
      </svg>
      <AbsoluteFill style={{ alignItems: "center", paddingTop: 290 }}>
        <Rise at={6}><Headline text={s.line} accent={s.accent} color={C.ink} size={92} /></Rise>
      </AbsoluteFill>
    </AbsoluteFill>
  );
};

// ---------- Milo (Canberk, 2026-11-16: one recurring actor in every drawn film) ----------
/** Milo: a working actor in his late twenties. Messy dark hair, a long mustard scarf, a tote bag always overflowing
 *  with scripts. The same drawing every film: use this component, never redraw him. George is his inner voice. */
const MUSTARD = "#dba423";
const Milo: React.FC<{ x: number; y: number; r?: number; panic?: number; hope?: number; tilt?: number; start?: number; /** where his tote bag sits (video px), if it is in the shot */ tote?: [number, number]; /** the tote tips and the scripts slide out (0 to 1) */ spill?: number }> = ({ x, y, r = 84, panic = 0, hope = 0, tilt = 0, start = 0, tote, spill = 0 }) => {
  const f = useCurrentFrame();
  if (f < start) return null;
  const k = r / 78, op = prog(f, start, start + 8);
  const swing = Math.sin(f / 12) * 4 + panic * Math.sin(f / 3) * 3;
  return (
    <>
      {tote && (
        <g transform={`translate(${tote[0]} ${tote[1]}) rotate(${-6 + spill * 62}) scale(${k})`} opacity={op}>
          {[[-34, -14, -16], [0, -26, 4], [32, -12, 18]].map(([px, py, pr], i) => (
            <g key={i} transform={`translate(${px + spill * (30 + i * 16)} ${py - 78 - spill * (40 + i * 34)}) rotate(${pr + spill * i * 14})`}>
              <rect x={-30} y={-44} width={60} height={88} fill="#ffffff" stroke={C.ink} strokeWidth={4} />
              <path d="M-18 -24 L 18 -24 M-18 -8 L 10 -8 M-18 8 L 16 8" stroke={C.inkSoft} strokeWidth={4} strokeLinecap="round" />
            </g>
          ))}
          <path d="M-44 -70 C -44 -150, 44 -150, 44 -70" fill="none" stroke={C.ink} strokeWidth={8} strokeLinecap="round" />
          <path d="M-74 -72 L 74 -72 L 64 84 L -64 84 Z" fill="#efe2c6" stroke={C.ink} strokeWidth={6} strokeLinejoin="round" />
          <path d="M-36 -6 L 36 -6 M-36 16 L 20 16" stroke={C.inkSoft} strokeWidth={5} strokeLinecap="round" />
        </g>
      )}
      <Face x={x} y={y} r={r} panic={panic} hope={hope} tilt={tilt} start={start} />
      <g transform={`translate(${x} ${y}) rotate(${tilt}) scale(${k})`} opacity={op}>
        {/* the hair: never combed */}
        <path d="M-78 -16 L -92 -58 L -62 -50 L -60 -96 L -30 -68 L -10 -112 L 12 -72 L 40 -104 L 46 -64 L 84 -78 L 76 -20 C 50 -52, -20 -60, -74 -18 Z" fill={DARK() ? "#3a2a22" : C.ink} stroke={C.ink} strokeWidth={5} strokeLinejoin="round" />
        {/* the mustard scarf: wound once, one long end */}
        <g transform={`rotate(${swing} 34 96)`}>
          <path d="M16 92 L 60 86 L 86 300 L 44 308 Z" fill={MUSTARD} stroke={C.ink} strokeWidth={6} strokeLinejoin="round" />
          <path d="M50 306 l 2 22 M62 304 l 4 22 M74 302 l 6 22" stroke={C.ink} strokeWidth={5} strokeLinecap="round" />
          <path d="M34 150 L 68 144 M40 210 L 76 204" stroke="rgba(33,26,21,0.35)" strokeWidth={5} strokeLinecap="round" />
        </g>
        <path d="M-62 56 C -30 92, 30 92, 62 56 L 68 98 C 30 130, -30 130, -68 98 Z" fill={MUSTARD} stroke={C.ink} strokeWidth={6} strokeLinejoin="round" />
        <path d="M-40 92 C -14 108, 14 108, 40 92" fill="none" stroke="rgba(33,26,21,0.35)" strokeWidth={5} strokeLinecap="round" />
      </g>
    </>
  );
};

// ---------- Milo's corkboard of searched names (2026-11-22, backstage list: what actors searched this week) ----------
/** Index cards pinned to cork. Each card shows a name; at its `flips` frame it turns over to its count of speeches
 *  (real numbers from the library on the day), or, with `ask`, to an empty search bar with a blinking cursor.
 *  4 cards sit 2 by 2 on the board (the hook scene), 3 in a column, 1 big. `milo`: he stands under the board;
 *  `snag`: his scarf is caught on the card's pin and the tote spills when the card turns. */
type Cards = { type: "cards"; seconds: number; line: string; accent: string; cards: { name: string; count?: number; unit?: string; ask?: boolean }[];
  /** scene frame each card turns over (the first scene of a film starts 62 frames in); none = the names stay up */
  flips?: number[]; milo?: boolean; snag?: boolean; size?: number };
const CardsScene: React.FC<{ s: Cards }> = ({ s }) => {
  const f = useCurrentFrame();
  const n = s.cards.length;
  const lay: { x: number; y: number; w: number; h: number; fs: number; rot: number }[] =
    n >= 4 ? [[290, 850], [690, 836], [286, 1082], [694, 1090]].map(([x, y], i) => ({ x, y, w: 356, h: 196, fs: 46, rot: [-3, 2.5, 2, -2.5][i] }))
    : n === 1 ? [{ x: 500, y: 800, w: 720, h: 380, fs: 104, rot: -2 }]
    : s.cards.map((_, i) => ({ x: 500, y: 660 + i * 262, w: 700, h: 226, fs: 62, rot: [-1.6, 1.4, -1][i % 3] }));
  const board = n >= 4 ? [70, 706, 840, 520] : n === 1 ? [90, 560, 820, 480] : [100, 510, 800, 820];
  const split = (t: string) => { const out: string[] = []; let cur = ""; for (const w of t.split(" ")) { if ((cur + " " + w).trim().length > 15 && cur) { out.push(cur); cur = w; } else cur = (cur + " " + w).trim(); } if (cur) out.push(cur); return out; };
  const flipOf = (i: number) => s.flips?.[i];
  const snagAt = flipOf(0) ?? 9999;
  const mx = n === 1 ? 300 : 250, my = n === 1 ? 1250 : 1362;
  return (
    <AbsoluteFill>
      {s.cards.map((_, i) => <Sfx key={`p${i}`} name="pop" at={6 + i * 5} vol={0.4} />)}
      {s.cards.map((_, i) => flipOf(i) != null ? <Sfx key={`f${i}`} name={s.cards[i].ask ? "cine/toing" : "toss"} at={flipOf(i)!} vol={0.5} /> : null)}
      {s.cards.map((c, i) => flipOf(i) != null && !c.ask ? <Sfx key={`n${i}`} name="cine/ping" at={flipOf(i)! + 7} vol={0.4} /> : null)}
      <svg viewBox="0 0 1080 1920" style={{ position: "absolute", inset: 0 }}>
        {/* the corkboard */}
        <rect x={board[0] + 12} y={board[1] + 14} width={board[2]} height={board[3]} fill="rgba(21,16,12,0.18)" />
        <Ink d={`M${board[0]} ${board[1]} L ${board[0] + board[2]} ${board[1]} L ${board[0] + board[2]} ${board[1] + board[3]} L ${board[0]} ${board[1] + board[3]} Z`} start={0} dur={14} w={12} color="#6b4a2c" fill={CORK} />
        {[[0.13, 0.2], [0.82, 0.12], [0.5, 0.55], [0.2, 0.86], [0.9, 0.8], [0.66, 0.34]].map(([a, b], i) => (
          <circle key={i} cx={board[0] + a * board[2]} cy={board[1] + b * board[3]} r={5} fill="rgba(107,74,44,0.35)" opacity={prog(f, 10, 18)} />
        ))}
        {s.cards.map((c, i) => {
          const L = lay[i], at = 4 + i * 5, fl = flipOf(i);
          const land = prog(f, at, at + 10);
          if (land <= 0) return null;
          const p = fl == null ? 0 : prog(f, fl, fl + 12);
          const sx = Math.abs(Math.cos(p * Math.PI)), back = p > 0.5;
          const lines = split(c.name), lh = L.fs * 1.12;
          const blink = Math.floor(f / 9) % 2 === 0;
          return (
            <g key={i} transform={`translate(${L.x} ${L.y - (1 - land) * 40}) rotate(${L.rot + Math.sin(p * Math.PI) * 4})`} opacity={land}>
              <g transform={`scale(${Math.max(0.02, sx)} ${1 + Math.sin(p * Math.PI) * 0.06})`}>
                <rect x={-L.w / 2 + 8} y={-L.h / 2 + 10} width={L.w} height={L.h} fill="rgba(21,16,12,0.22)" />
                <rect x={-L.w / 2} y={-L.h / 2} width={L.w} height={L.h} fill={back && !c.ask ? "#15100c" : "#fffdf7"} stroke="#15100c" strokeWidth={6} />
                {!back && (
                  <>
                    <path d={`M${-L.w / 2 + 24} ${-L.h / 2 + 34} L ${L.w / 2 - 24} ${-L.h / 2 + 34}`} stroke="rgba(203,75,0,0.55)" strokeWidth={3} />
                    {lines.map((t, k) => (
                      <text key={k} x={0} y={(k - (lines.length - 1) / 2) * lh + L.fs * 0.36 + 10} textAnchor="middle" fontFamily={F.serif} fontWeight={600} fontSize={L.fs} fill="#15100c">{t}</text>
                    ))}
                  </>
                )}
                {back && !c.ask && (
                  <>
                    <text x={-L.w * 0.2} y={L.h * 0.26} textAnchor="middle" fontFamily={F.serif} fontWeight={600} fontSize={L.h * 0.74} fill="#f08a3c">{c.count}</text>
                    <text x={L.w * 0.16} y={-6} textAnchor="middle" fontFamily={F.serifI} fontStyle="italic" fontSize={L.fs * 0.74} fill="#fbf7f0">{c.unit ?? (c.count === 1 ? "speech" : "speeches")}</text>
                    <text x={L.w * 0.16} y={L.fs * 0.74} textAnchor="middle" fontFamily={F.serif} fontWeight={600} fontSize={L.fs * 0.5} fill="rgba(251,247,240,0.7)">{c.name.length > 18 ? c.name.slice(0, 17) + "…" : c.name}</text>
                  </>
                )}
                {back && c.ask && (
                  <>
                    <rect x={-L.w / 2 + 44} y={-62} width={L.w - 88} height={124} rx={62} fill="#15100c" />
                    <circle cx={-L.w / 2 + 116} cy={-4} r={22} fill="none" stroke="#fbf7f0" strokeWidth={7} />
                    <path d={`M${-L.w / 2 + 132} 12 L ${-L.w / 2 + 150} 30`} stroke="#fbf7f0" strokeWidth={7} strokeLinecap="round" />
                    {blink && <rect x={-L.w / 2 + 180} y={-32} width={7} height={64} fill="#f08a3c" />}
                  </>
                )}
              </g>
              {/* the pin */}
              <circle cx={0} cy={-L.h / 2 + 4} r={n === 1 ? 20 : 14} fill="#c0392b" stroke="#15100c" strokeWidth={5} />
            </g>
          );
        })}
        {/* Milo under his board */}
        {s.milo && (
          <>
            {s.snag && (
              <g opacity={prog(f, 8, 16)}>
                {/* the scarf, caught on the pin again */}
                <path d={`M${mx + 20} ${my + 78} L ${mx + 62} ${my + 96} L ${lay[0].x - lay[0].w / 2 + 96 + Math.sin(f / 5) * 3} ${lay[0].y + lay[0].h / 2 - 4} L ${lay[0].x - lay[0].w / 2 + 56} ${lay[0].y + lay[0].h / 2 - 10} Z`} fill={MUSTARD} stroke="#15100c" strokeWidth={6} strokeLinejoin="round" />
                <circle cx={lay[0].x - lay[0].w / 2 + 76} cy={lay[0].y + lay[0].h / 2 - 12} r={18} fill="#c0392b" stroke="#15100c" strokeWidth={5} />
              </g>
            )}
            <Ink d={`M${mx - 170} ${my + 200} C ${mx - 170} ${my + 110}, ${mx - 80} ${my + 84}, ${mx} ${my + 84} C ${mx + 80} ${my + 84}, ${mx + 170} ${my + 110}, ${mx + 170} ${my + 200}`} start={4} dur={12} w={6} fill={LOOK === "bold" ? "#f8f4ec" : "rgba(232,121,43,0.35)"} />
            <Milo x={mx} y={my} r={n === 1 ? 84 : 74} tilt={s.snag ? 10 : -6} panic={s.snag ? 0.7 * (1 - prog(f, snagAt, snagAt + 14)) : 0} hope={s.snag ? prog(f, snagAt + 6, snagAt + 22) : 0.4} start={4}
              tote={n === 1 ? [720, 1330] : [590, 1420]} spill={s.snag ? prog(f, snagAt - 26, snagAt - 6) : 0} />
          </>
        )}
      </svg>
      {/* the hook: big, bold, there from frame 0 (it is the cover) */}
      <AbsoluteFill style={{ alignItems: "center", padding: "262px 60px 0" }}>
        <Rise at={2}><Headline text={s.line} accent={s.accent} color={C.ink} size={s.size ?? 92} /></Rise>
      </AbsoluteFill>
    </AbsoluteFill>
  );
};

// ---------- the audition notice, the tower of Complete Works, buried (2026-11-21, story + how-to: Viola) ----------
/** The notice on the wall: the play, the part circled in orange, what to bring. You look up at it, and the question marks start. */
type Notice = { type: "notice"; seconds: number; line: string; accent: string; head: string; play: string; role: string; ask: string; /** scene frame the circle goes round the part (the first scene of a film starts 62 frames in) */ circleAt?: number; /** scene frame the question marks start */ askAt?: number };
const NoticeScene: React.FC<{ s: Notice }> = ({ s }) => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  const at = s.circleAt ?? 40, ask = s.askAt ?? 72;
  const NX = 640, NY = 880, NW = 560, NH = 520, NK = 0.8;
  const sway = Math.sin(f / 26) * 1.2 - 2;
  const marks: [number, number, number][] = [[110, 1130, 0], [190, 1050, 12], [335, 1040, 24]];
  return (
    <AbsoluteFill>
      <Sfx name="pencil_long" at={at} vol={0.5} />
      {marks.map((m, i) => <Sfx key={i} name={i === 2 ? "cine/toing" : "pop"} at={ask + m[2]} vol={0.45} />)}
      <svg viewBox="0 0 1080 1920" style={{ position: "absolute", inset: 0 }}>
        <g transform={`translate(${NX} ${NY}) scale(${NK}) translate(${-NX} ${-NY}) rotate(${sway} ${NX} ${NY - NH / 2})`}>
          <rect x={NX - NW / 2 + 12} y={NY - NH / 2 + 12} width={NW} height={NH} fill="rgba(33,26,21,0.12)" />
          <Ink d={`M${NX - NW / 2} ${NY - NH / 2} L ${NX + NW / 2} ${NY - NH / 2} L ${NX + NW / 2} ${NY + NH / 2} L ${NX - NW / 2} ${NY + NH / 2} Z`} start={0} dur={14} w={6} fill="#ffffff" />
          <g opacity={prog(f, 8, 18)}>
            <text x={NX} y={NY - 172} textAnchor="middle" fontFamily={F.sans} fontWeight={600} fontSize={34} letterSpacing={10} fill={C.inkSoft}>{s.head}</text>
            <text x={NX} y={NY - 92} textAnchor="middle" fontFamily={F.serifI} fontStyle="italic" fontSize={64} fill={C.ink}>{s.play}</text>
            <path d={`M${NX - 200} ${NY - 54} L ${NX + 200} ${NY - 54}`} stroke={C.inkSoft} strokeWidth={3} />
            <text x={NX} y={NY + 76} textAnchor="middle" fontFamily={F.sans} fontWeight={600} fontSize={112} letterSpacing={8} fill={C.ink}>{s.role}</text>
            <text x={NX} y={NY + 190} textAnchor="middle" fontFamily={F.serifI} fontStyle="italic" fontSize={50} fill={C.ink}>{s.ask}</text>
          </g>
          {/* the part, circled */}
          <Ink d={`M${NX - 214} ${NY + 44} C ${NX - 230} ${NY - 52}, ${NX + 190} ${NY - 70}, ${NX + 226} ${NY + 26} C ${NX + 250} ${NY + 124}, ${NX - 190} ${NY + 140}, ${NX - 222} ${NY + 36}`} start={at} dur={16} w={8} color={C.orange} />
          {/* the pin */}
          <circle cx={NX} cy={NY - NH / 2 + 30} r={16} fill={C.orange} stroke={C.ink} strokeWidth={5} opacity={prog(f, 4, 10)} />
        </g>
        {/* you, looking up at it */}
        <Ink d="M130 1440 C 130 1350, 220 1324, 300 1324 C 380 1324, 470 1350, 470 1440" start={4} dur={12} w={6} fill="rgba(232,121,43,0.35)" />
        <Milo x={300} y={1240} r={84} tilt={8} panic={0.55 * prog(f, ask, ask + 24)} start={4} tote={[620, 1340]} />
        {marks.map((m, i) => {
          const p = spring({ frame: f - ask - m[2], fps, config: { damping: 9, mass: 0.5 } });
          return p <= 0 ? null : (
            <text key={i} x={m[0]} y={m[1] - Math.sin((f + i * 9) / 9) * 8} textAnchor="middle" fontFamily={F.serif} fontWeight={600} fontSize={110 * p} fill={i === 1 ? C.orange : C.ink} transform={`rotate(${(i - 1) * 14} ${m[0]} ${m[1]})`}>?</text>
          );
        })}
      </svg>
      {/* the hook: big, bold, there from frame 0 (it is the cover) */}
      <AbsoluteFill style={{ alignItems: "center", padding: "262px 56px 0" }}>
        <Rise at={2}><Headline text={s.line} accent={s.accent} color={C.ink} size={100} /></Rise>
      </AbsoluteFill>
    </AbsoluteFill>
  );
};

/** One book of the tower: a fat spine with its title, sticky notes poking out of the pages. */
const TOME_H = 64;
const TOMES: [number, number, number, string][] = [
  [0, 340, 0, "COMPLETE WORKS"], [-16, 300, -2, "SHAKESPEARE"], [14, 320, 1.5, "THE COMEDIES"], [-8, 290, -1, "COMPLETE WORKS"],
  [18, 310, 2, "ALL THE PLAYS"], [-14, 280, -2, "COMPLETE WORKS"], [8, 300, 1, "THE PLAYS"], [-4, 270, -1.5, "COMPLETE WORKS"]];
const Tome: React.FC<{ w: number; label: string; k: number; notes?: number }> = ({ w, label, k, notes = 0 }) => (
  <g>
    {Array.from({ length: Math.min(3, Math.max(0, Math.floor(notes))) }, (_, j) => {
      const right = (k + j) % 2 === 0;
      return <rect key={j} x={right ? w / 2 - 6 : -w / 2 - 34} y={-TOME_H + 8 + j * 17} width={40} height={15} fill={j === 1 ? "#ffb7a3" : HL} stroke={C.ink} strokeWidth={3} />;
    })}
    <rect x={-w / 2} y={-TOME_H} width={w} height={TOME_H} rx={7} fill={k % 3 === 1 ? "#f3c39c" : PAPER_FILL} stroke={C.ink} strokeWidth={6} />
    <path d={`M${-w / 2 + 28} ${-TOME_H} L ${-w / 2 + 28} 0 M${w / 2 - 28} ${-TOME_H} L ${w / 2 - 28} 0`} stroke={C.inkSoft} strokeWidth={3} />
    <text x={0} y={-TOME_H / 2 + 9} textAnchor="middle" fontFamily={F.sans} fontWeight={600} fontSize={23} letterSpacing={3} fill={C.ink}>{label}</text>
  </g>
);

/** Every Complete Works you own lands on the floor, one on another, taller than you, bristling with sticky notes; you flip pages beside it. */
type Tower = { type: "tower"; seconds: number; line: string; accent: string; from?: number; every?: number };
const TowerScene: React.FC<{ s: Tower }> = ({ s }) => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  const FY = 1270, TX = 700;
  const from = s.from ?? 8, every = s.every ?? 10;
  const n = TOMES.length;
  const landed = Math.max(0, Math.min(n, Math.floor((f - from) / every) + 1));
  const tall = landed / n;
  const lean = Math.sin(f / 8) * tall * tall * 2.6;
  const flip = (f % 14) / 14;
  return (
    <AbsoluteFill>
      {TOMES.map((_, i) => <Sfx key={i} name="thud" at={from + i * every} vol={0.3 + i * 0.03} />)}
      {TOMES.map((_, i) => (i % 2 ? <Sfx key={`n${i}`} name="pop" at={from + i * every + 14} vol={0.35} /> : null))}
      <Sfx name="pencil_short" at={from + 30} vol={0.4} />
      <Sfx name="cine/toing" at={from + n * every + 6} vol={0.4} />
      <svg viewBox="0 0 1080 1920" style={{ position: "absolute", inset: 0 }}>
        {/* the floor */}
        <Ink d={`M80 ${FY} C 360 ${FY - 8}, 720 ${FY + 8}, 1000 ${FY}`} start={0} dur={14} w={8} />
        {/* the tower */}
        <g transform={`rotate(${lean} ${TX} ${FY})`}>
          {TOMES.map(([dx, w, tilt, label], i) => {
            const land = from + i * every;
            if (f < land - 8) return null;
            const d = spring({ frame: f - land + 8, fps, config: { damping: 11, mass: 0.6, stiffness: 170 } });
            return (
              <g key={i} transform={`translate(${TX + dx} ${FY - 4 - i * TOME_H - (1 - d) * 760}) rotate(${tilt + (1 - d) * 10})`}>
                <Tome w={w} label={label} k={i} notes={(f - land - 10) / 7} />
              </g>
            );
          })}
        </g>
        {/* you, cross legged beside it, flipping */}
        <Ink d={`M130 ${FY - 2} C 130 ${FY - 96}, 220 ${FY - 124}, 300 ${FY - 124} C 380 ${FY - 124}, 470 ${FY - 96}, 470 ${FY - 2}`} start={2} dur={12} w={6} fill="rgba(232,121,43,0.35)" />
        <Milo x={300} y={FY - 214} r={86} tilt={6} panic={0.15 + 0.6 * tall} start={2} tote={[112, FY - 74]} />
        <g transform={`translate(330 ${FY - 62})`} opacity={prog(f, 6, 14)}>
          <path d="M0 0 C -40 -22, -100 -22, -136 -6 L -136 52 C -100 36, -40 36, 0 58 Z" fill="#ffffff" stroke={C.ink} strokeWidth={5} strokeLinejoin="round" />
          <path d="M0 0 C 40 -22, 100 -22, 136 -6 L 136 52 C 100 36, 40 36, 0 58 Z" fill="#ffffff" stroke={C.ink} strokeWidth={5} strokeLinejoin="round" />
          <path d={`M0 2 C ${Math.cos(flip * Math.PI) * 60} ${-30 - Math.sin(flip * Math.PI) * 70}, ${Math.cos(flip * Math.PI) * 110} ${-20 - Math.sin(flip * Math.PI) * 60}, ${Math.cos(flip * Math.PI) * 132} ${-4 - Math.sin(flip * Math.PI) * 30}`} fill="none" stroke={C.ink} strokeWidth={5} strokeLinecap="round" />
          <rect x={96} y={-22} width={34} height={18} fill={HL} stroke={C.ink} strokeWidth={3} transform="rotate(-8 96 -22)" />
        </g>
        {/* it is taller than you now */}
        {tall >= 1 && [0, 1, 2].map((i) => <path key={i} d={`M${TX + 210 + i * 22} ${FY - n * TOME_H + 30 + i * 46} l 26 ${-10 + i * 10}`} stroke={C.ink} strokeWidth={5} strokeLinecap="round" opacity={0.3 + 0.7 * Math.abs(Math.sin(f / 4 + i))} />)}
      </svg>
      <AbsoluteFill style={{ alignItems: "center", paddingTop: 290 }}>
        <Rise at={6}><Headline text={s.line} accent={s.accent} color={C.ink} size={92} /></Rise>
      </AbsoluteFill>
    </AbsoluteFill>
  );
};

/** The tower tips and buries you. Sticky notes flutter down; then one hand comes up out of the heap, holding a phone. */
type Buried = { type: "buried"; seconds: number; line: string; accent: string; tipAt?: number; handAt?: number };
const BuriedScene: React.FC<{ s: Buried }> = ({ s }) => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  const FY = 1270, TX = 700;
  const tipAt = s.tipAt ?? 30, handAt = s.handAt ?? tipAt + 44;
  const n = TOMES.length;
  const heap: [number, number, number][] = [[250, FY, -4], [450, FY - 6, 8], [340, FY - 66, -12], [200, FY - 118, 22], [490, FY - 108, -26], [350, FY - 146, 6], [262, FY - 206, -18], [430, FY - 200, 30]];
  const wob = Math.sin(f / 3.2) * prog(f, 0, tipAt) * 5;
  const hand = spring({ frame: f - handAt, fps, config: { damping: 11, mass: 0.7 } });
  const hit = prog(f, tipAt + 8, tipAt + 30);
  return (
    <AbsoluteFill>
      <Sfx name="cine/toing" at={Math.max(0, tipAt - 22)} vol={0.5} />
      <Sfx name="toss" at={tipAt} vol={0.7} />
      {[0, 1, 2].map((i) => <Sfx key={i} name="thud" at={tipAt + 12 + i * 5} vol={0.8 - i * 0.15} />)}
      <Sfx name="cine/ping" at={handAt + 4} vol={0.55} />
      <AbsoluteFill style={{ background: `radial-gradient(circle 250px at 392px ${FY - 500}px, rgba(232,121,43,${0.4 * hand}) 0%, rgba(232,121,43,0) 100%)` }} />
      <svg viewBox="0 0 1080 1920" style={{ position: "absolute", inset: 0 }}>
        <Ink d={`M80 ${FY} C 360 ${FY - 8}, 720 ${FY + 8}, 1000 ${FY}`} start={-20} dur={10} w={8} />
        {/* you, for one more second */}
        <Ink d={`M130 ${FY - 2} C 130 ${FY - 96}, 220 ${FY - 124}, 300 ${FY - 124} C 380 ${FY - 124}, 470 ${FY - 96}, 470 ${FY - 2}`} start={-20} dur={10} w={6} fill="rgba(232,121,43,0.35)" />
        <Milo x={300} y={FY - 214} r={86} tilt={10} panic={0.4 + 0.6 * prog(f, tipAt - 18, tipAt)} start={-20} tote={[112, FY - 74]} spill={prog(f, tipAt + 6, tipAt + 20)} />
        {/* the hand that makes it out, with the phone */}
        {hand > 0.01 && (
          <g transform={`translate(392 ${FY - 150 - hand * 200}) rotate(${-6 + Math.sin(f / 10) * 3})`}>
            <path d="M0 150 L 0 10" stroke={C.ink} strokeWidth={56} strokeLinecap="round" />
            <path d="M0 150 L 0 10" stroke="#f0b98e" strokeWidth={44} strokeLinecap="round" />
            <g transform="translate(0 -92) rotate(8)">
              <rect x={-62} y={-112} width={124} height={224} rx={22} fill={C.stage} stroke={C.ink} strokeWidth={7} />
              <rect x={-48} y={-94} width={96} height={188} rx={10} fill="#2a1a10" />
              <rect x={-34} y={-70} width={68} height={12} rx={6} fill={C.orange} opacity={0.6 + 0.4 * Math.sin(f / 6)} />
              <path d="M-34 -36 L 34 -36 M-34 -10 L 20 -10 M-34 16 L 30 16" stroke="rgba(239,230,216,0.5)" strokeWidth={7} strokeLinecap="round" />
            </g>
            <circle cx={0} cy={2} r={36} fill="#f0b98e" stroke={C.ink} strokeWidth={6} />
            <path d="M-30 -8 L 30 -8 M-32 8 L 32 8" stroke={C.ink} strokeWidth={4} strokeLinecap="round" opacity={0.5} />
          </g>
        )}
        {/* the tower, standing, then all of it on you */}
        {TOMES.map(([dx, w, tilt, label], i) => {
          const go = spring({ frame: f - tipAt - (n - 1 - i) * 0.6, fps, config: { damping: 14, mass: 0.9, stiffness: 120 } });
          const a = (wob * Math.PI) / 180;
          const sx = TX + dx - Math.sin(a) * i * TOME_H * 2.2, sy = FY - 4 - i * TOME_H;
          const [hx, hy, hr] = heap[i];
          const x = sx + (hx - sx) * go, y = sy + (hy - sy) * go - Math.sin(Math.min(1, go) * Math.PI) * (40 + i * 26);
          return (
            <g key={i} transform={`translate(${x} ${y}) rotate(${tilt - wob * (i / n) * 2 + (hr - tilt) * go})`}>
              <Tome w={w} label={label} k={i} notes={3 * (1 - prog(f, tipAt, tipAt + 6))} />
            </g>
          );
        })}
        {/* the scarf got caught, as always: its end sticks out of the heap */}
        {f > tipAt + 14 && (
          <g transform={`translate(545 ${FY - 30}) rotate(${-64 + Math.sin(f / 9) * 5})`} opacity={prog(f, tipAt + 14, tipAt + 20)}>
            <path d="M-20 0 L 20 0 L 26 150 L -16 154 Z" fill={MUSTARD} stroke={C.ink} strokeWidth={6} strokeLinejoin="round" />
            <path d="M-10 152 l 0 22 M4 152 l 3 22 M18 150 l 6 22" stroke={C.ink} strokeWidth={5} strokeLinecap="round" />
          </g>
        )}
        {/* dust, and the sticky notes coming down after */}
        {hit > 0 && hit < 1 && [0, 1, 2, 3].map((i) => (
          <circle key={i} cx={(i % 2 ? 560 : 130) + (i % 2 ? 1 : -1) * hit * (30 + i * 24)} cy={FY - 24 - hit * (24 + i * 18)} r={(20 - i * 3) * (1 - hit * 0.4)} fill="none" stroke={C.inkSoft} strokeWidth={4} opacity={1 - hit} />
        ))}
        {f > tipAt + 4 && Array.from({ length: 9 }, (_, i) => {
          const t = f - tipAt - 4 - i * 2;
          if (t < 0) return null;
          const x = 640 - i * 52 + Math.sin((t + i * 13) / 9) * 30, y = Math.min(FY - 12 - (i % 3) * 4, 700 + i * 22 + t * (6 + (i % 3)));
          return <rect key={i} x={x} y={y} width={40} height={30} fill={i % 3 === 1 ? "#ffb7a3" : HL} stroke={C.ink} strokeWidth={3} transform={`rotate(${y >= FY - 24 ? i * 23 : t * (5 + i)} ${x + 20} ${y + 15})`} />;
        })}
      </svg>
      <AbsoluteFill style={{ alignItems: "center", paddingTop: 290 }}>
        <Rise at={6}><Headline text={s.line} accent={s.accent} color={C.ink} size={92} /></Rise>
      </AbsoluteFill>
    </AbsoluteFill>
  );
};

// ---------- 1am, off book tomorrow (2026-11-23, story + how-to: Run it with the lines hidden) ----------
const BED_FLOOR = 1310, BED_TOP = 1150;
const SKIN_LIT = "#f0b98e";
/** Milo's bed from the side, lights off: headboard on the left, the mattress, the footboard, an alarm clock on a shelf above the
 *  headboard. `pillow` up = propped against the headboard (he is sitting), flat = he has given up. */
const BedFrame: React.FC<{ start?: number; clock?: string; pillow?: "up" | "flat" }> = ({ start = 0, clock, pillow = "up" }) => {
  const f = useCurrentFrame();
  const soft = DARK() ? "#3a3632" : "#ffffff";
  return (
    <>
      <Ink d={`M60 ${BED_FLOOR} C 360 ${BED_FLOOR - 8}, 720 ${BED_FLOOR + 8}, 1020 ${BED_FLOOR}`} start={start} dur={14} w={8} />
      <Ink d={`M110 ${BED_FLOOR} L 110 880 C 110 846, 152 846, 152 880 L 152 ${BED_FLOOR} Z`} start={start + 2} dur={12} w={6} fill={PAPER_FILL} />
      <Ink d={`M770 ${BED_FLOOR} L 770 1092 C 770 1066, 802 1066, 802 1092 L 802 ${BED_FLOOR} Z`} start={start + 2} dur={12} w={6} fill={PAPER_FILL} />
      <Ink d={`M152 ${BED_TOP} L 770 ${BED_TOP} L 770 1238 L 152 1238 Z`} start={start + 4} dur={12} w={6} fill={PAGE} />
      <g opacity={prog(f, start + 6, start + 14)}>
        {pillow === "up" ? (
          <g transform="translate(206 1046) rotate(9)"><rect x={-44} y={-112} width={88} height={224} rx={38} fill={soft} stroke={C.ink} strokeWidth={6} /></g>
        ) : (
          <g transform="translate(262 1126)"><rect x={-112} y={-30} width={224} height={60} rx={28} fill={soft} stroke={C.ink} strokeWidth={6} /></g>
        )}
        {clock && (
          <>
            <path d="M70 794 L 272 794" stroke={C.ink} strokeWidth={6} strokeLinecap="round" />
            <rect x={86} y={702} width={170} height={86} rx={14} fill="#070605" stroke={C.ink} strokeWidth={5} />
            <text x={171} y={766} textAnchor="middle" fontFamily={F.sans} fontWeight={600} fontSize={58} letterSpacing={2} fill={C_PAPER.orange}>{clock}</text>
          </>
        )}
      </g>
    </>
  );
};
/** The page he keeps peeking at, lying on the blanket: the part's name on it. */
const BedPage: React.FC<{ x: number; y: number; label: string; hot?: number }> = ({ x, y, label, hot = 0 }) => (
  <g transform={`translate(${x} ${y}) rotate(${12 - hot * 6}) scale(${1 + hot * 0.12})`}>
    <rect x={-62} y={-80} width={124} height={160} fill="#ffffff" stroke={hot > 0.3 ? C_PAPER.orange : C_PAPER.ink} strokeWidth={5 + hot * 3} />
    <text x={0} y={-44} textAnchor="middle" fontFamily={F.sans} fontWeight={600} fontSize={19} letterSpacing={3} fill={C_PAPER.ink}>{label}</text>
    <path d="M-42 -22 L 42 -22 M-42 0 L 30 0 M-42 22 L 40 22 M-42 44 L 18 44" stroke="rgba(33,26,21,0.45)" strokeWidth={5} strokeLinecap="round" />
  </g>
);
const blanketFill = () => (DARK() ? "#2b2723" : "#e9dec8");
/** The blanket when he sits up: over his chest, a bump for the knees. */
const BLANKET_UP = `M236 ${BED_TOP} C 236 1116, 300 1102, 380 1106 C 440 1106, 468 1040, 540 1036 C 612 1034, 640 1100, 700 1124 C 735 1136, 760 1140, 770 ${BED_TOP} L 770 1238 L 236 1238 Z`;
const BLANKET_DOWN = `M392 ${BED_TOP} C 410 1072, 520 1050, 610 1074 C 690 1094, 750 1124, 770 ${BED_TOP} L 770 1238 L 392 1238 Z`;

/** The hook scene. 1am, lights off, Milo sitting up in bed with the phone, its glow on the ceiling; the clock ticks over. */
type OneAm = { type: "oneam"; seconds: number; line: string; accent: string; clock?: [string, string]; /** scene frame the clock ticks over (the first scene of a film starts 62 frames in) */ tickAt?: number; page: string };
const OneAmScene: React.FC<{ s: OneAm }> = ({ s }) => {
  const f = useCurrentFrame();
  const tick = s.tickAt ?? 150, clock = s.clock ?? ["1:00", "1:01"];
  const fl = 0.86 + 0.14 * Math.sin(f / 7);
  const worry = prog(f, tick, tick + 20);
  return (
    <AbsoluteFill>
      <Sfx name="cine/tick" at={tick} vol={0.6} />
      <Sfx name="cine/heartbeat" at={tick + 6} vol={0.35} />
      {/* the phone's glow: on him, and thrown up on the ceiling */}
      <AbsoluteFill style={{ background: `radial-gradient(circle 300px at 470px 985px, rgba(232,121,43,${0.34 * fl}) 0%, rgba(232,121,43,0) 100%)` }} />
      <AbsoluteFill style={{ background: `radial-gradient(ellipse 330px 74px at 430px 660px, rgba(232,121,43,${0.3 * fl}) 0%, rgba(232,121,43,0) 100%)` }} />
      <svg viewBox="0 0 1080 1920" style={{ position: "absolute", inset: 0 }}>
        <path d="M505 960 L 160 660 L 700 660 Z" fill={`rgba(232,121,43,${0.05 * fl})`} />
        <BedFrame start={0} clock={f < tick ? clock[0] : clock[1]} />
        <Ink d={`M214 ${BED_TOP + 4} C 214 1082, 272 1052, 330 1052 C 388 1052, 446 1082, 446 ${BED_TOP + 4}`} start={2} dur={12} w={6} fill="rgba(232,121,43,0.35)" />
        <Milo x={330} y={958} r={84} tilt={5} panic={0.25 + 0.4 * worry} start={2} tote={[892, 1222]} />
        <Ink d={BLANKET_UP} start={4} dur={12} w={6} fill={blanketFill()} />
        <g opacity={prog(f, 10, 18)}>
          <path d="M300 1160 L 740 1160 M330 1196 L 760 1196" stroke={C.inkSoft} strokeWidth={4} strokeLinecap="round" strokeDasharray="14 16" />
          <BedPage x={676} y={1070} label={s.page} />
          {/* the phone on his knees */}
          <g transform="translate(508 1004) rotate(-14)">
            <rect x={-38} y={-66} width={76} height={132} rx={14} fill={C_PAPER.stage} stroke={C.ink} strokeWidth={6} />
            <path d="M-38 -40 L -52 -34 L -52 30 L -38 40" fill={`rgba(232,121,43,${0.7 * fl})`} />
          </g>
          <circle cx={500} cy={1050} r={26} fill={SKIN_LIT} stroke={C.ink} strokeWidth={6} />
          {/* the scarf, still on, hanging off the side of the bed */}
          <g transform={`translate(262 1232) rotate(${Math.sin(f / 14) * 3})`}>
            <path d="M-20 0 L 20 0 L 24 64 L -18 68 Z" fill={MUSTARD} stroke={C.ink} strokeWidth={6} strokeLinejoin="round" />
            <path d="M-12 68 l 0 16 M2 67 l 2 16 M16 66 l 4 16" stroke={C.ink} strokeWidth={5} strokeLinecap="round" />
          </g>
        </g>
      </svg>
      {/* the hook: big, bold, there from frame 0 (it is the cover) */}
      <AbsoluteFill style={{ alignItems: "center", padding: "262px 56px 0" }}>
        <Rise at={2}><Headline text={s.line} accent={s.accent} color={C.ink} size={98} /></Rise>
      </AbsoluteFill>
    </AbsoluteFill>
  );
};

/** He says a line, he peeks at the page, he says a line, he peeks. Over the bed, where the sheep should be, pages hop the fence
 *  and a counter of peeks climbs. */
type Peeks = { type: "peeks"; seconds: number; line: string; accent: string; from?: number; every?: number; /** the count he is already on */ count?: number; page: string };
const PeeksScene: React.FC<{ s: Peeks }> = ({ s }) => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  const from = s.from ?? 30, every = s.every ?? 24, c0 = s.count ?? 12;
  const total = Math.max(1, Math.floor((s.seconds * FPS + T - from) / every));
  const n = f < from ? -1 : Math.floor((f - from) / every);
  const ph = f < from ? 1 : ((f - from) % every) / every;
  const pk = ph < 0.5 ? Math.sqrt(Math.sin(ph * 2 * Math.PI)) : 0;
  const bump = spring({ frame: f - from - Math.max(0, n) * every, fps, config: { damping: 9, mass: 0.4 } });
  const fl = 0.86 + 0.14 * Math.sin(f / 7);
  const BX = 742, BY = 664;
  return (
    <AbsoluteFill>
      {Array.from({ length: total }, (_, i) => <Sfx key={i} name={i % 2 ? "cine/pong" : "pop"} at={from + i * every} vol={0.4} />)}
      <AbsoluteFill style={{ background: `radial-gradient(circle 300px at 470px 985px, rgba(232,121,43,${0.3 * fl}) 0%, rgba(232,121,43,0) 100%)` }} />
      <svg viewBox="0 0 1080 1920" style={{ position: "absolute", inset: 0 }}>
        <BedFrame start={0} clock="1:07" />
        <Ink d={`M214 ${BED_TOP + 4} C 214 1082, 272 1052, 330 1052 C 388 1052, 446 1082, 446 ${BED_TOP + 4}`} start={2} dur={12} w={6} fill="rgba(232,121,43,0.35)" />
        <Milo x={330 + pk * 16} y={958} r={84} tilt={-3 + pk * 19} panic={0.35 + 0.35 * Math.min(1, Math.max(0, n) / 5)} start={2} tote={[892, 1222]} />
        <Ink d={BLANKET_UP} start={4} dur={12} w={6} fill={blanketFill()} />
        <g opacity={prog(f, 8, 16)}>
          <path d="M300 1160 L 740 1160 M330 1196 L 760 1196" stroke={C.inkSoft} strokeWidth={4} strokeLinecap="round" strokeDasharray="14 16" />
          {/* the peek: his eyes go to the page */}
          <path d="M420 985 L 606 1050" stroke={C.orange} strokeWidth={6} strokeLinecap="round" strokeDasharray="6 18" opacity={pk} />
          <BedPage x={676} y={1070} label={s.page} hot={pk} />
          <g transform="translate(508 1004) rotate(-14)">
            <rect x={-38} y={-66} width={76} height={132} rx={14} fill={C_PAPER.stage} stroke={C.ink} strokeWidth={6} />
            <path d="M-38 -40 L -52 -34 L -52 30 L -38 40" fill={`rgba(232,121,43,${0.7 * fl})`} />
          </g>
          <circle cx={500} cy={1050} r={26} fill={SKIN_LIT} stroke={C.ink} strokeWidth={6} />
          {/* mouthing the line, between peeks */}
          {[0, 1, 2].map((i) => (
            <path key={i} d={`M${432 + i * 20} ${972 - i * 10} q ${12 + i * 4} ${14 + i * 5}, 0 ${28 + i * 10}`} fill="none" stroke={C.ink} strokeWidth={5} strokeLinecap="round"
              opacity={(1 - pk) * (f >= from ? 0.25 + 0.75 * Math.abs(Math.sin(f / 3 + i)) : 0.6)} />
          ))}
          <g transform={`translate(262 1232) rotate(${Math.sin(f / 14) * 3})`}>
            <path d="M-20 0 L 20 0 L 24 64 L -18 68 Z" fill={MUSTARD} stroke={C.ink} strokeWidth={6} strokeLinejoin="round" />
            <path d="M-12 68 l 0 16 M2 67 l 2 16 M16 66 l 4 16" stroke={C.ink} strokeWidth={5} strokeLinecap="round" />
          </g>
        </g>
        {/* where the sheep should be */}
        <circle cx={436} cy={826} r={11} fill={PAPER_FILL} stroke={C.ink} strokeWidth={5} opacity={prog(f, 10, 16)} />
        <circle cx={486} cy={782} r={17} fill={PAPER_FILL} stroke={C.ink} strokeWidth={5} opacity={prog(f, 14, 20)} />
        <Ink d={`M${BX - 236} ${BY} C ${BX - 236} ${BY - 196}, ${BX + 236} ${BY - 196}, ${BX + 236} ${BY} C ${BX + 236} ${BY + 196}, ${BX - 236} ${BY + 196}, ${BX - 236} ${BY} Z`} start={16} dur={14} w={6} fill={PAPER_FILL} />
        <g opacity={prog(f, 24, 32)}>
          {/* the fence */}
          <path d={`M${BX - 96} ${BY + 54} L ${BX + 96} ${BY + 54} M${BX - 96} ${BY + 86} L ${BX + 96} ${BY + 86} M${BX - 66} ${BY + 34} L ${BX - 66} ${BY + 112} M${BX} ${BY + 34} L ${BX} ${BY + 112} M${BX + 66} ${BY + 34} L ${BX + 66} ${BY + 112}`} stroke={C.ink} strokeWidth={7} strokeLinecap="round" />
          <text x={BX} y={BY - 62} textAnchor="middle" fontFamily={F.serifI} fontStyle="italic" fontSize={58} fill={C.ink}>
            peeks: <tspan fontFamily={F.serif} fontStyle="normal" fontWeight={600} fontSize={58 + 16 * (1 - Math.min(1, bump)) * (n >= 0 ? 1 : 0)} fill={C.orange}>{c0 + Math.max(0, n + 1)}</tspan>
          </text>
          {/* a page hops the fence for every peek */}
          {Array.from({ length: total }, (_, i) => {
            const t = f - from - i * every;
            if (t < 0 || t > 22) return null;
            const p = t / 22;
            return (
              <g key={i} transform={`translate(${BX - 150 + p * 300} ${BY + 74 - Math.sin(p * Math.PI) * 112}) rotate(${-20 + p * 220})`}>
                <rect x={-20} y={-27} width={40} height={54} fill="#ffffff" stroke={C_PAPER.ink} strokeWidth={4} />
                <path d="M-11 -11 L 11 -11 M-11 2 L 7 2 M-11 14 L 10 14" stroke="rgba(33,26,21,0.5)" strokeWidth={3} strokeLinecap="round" />
              </g>
            );
          })}
        </g>
      </svg>
      <AbsoluteFill style={{ alignItems: "center", paddingTop: 290 }}>
        <Rise at={6}><Headline text={s.line} accent={s.accent} color={C.ink} size={92} /></Rise>
      </AbsoluteFill>
    </AbsoluteFill>
  );
};

/** He drops flat and pulls the pillow over his face (the scarf is caught on the bedpost, the tote goes over). Then the turn:
 *  the pillow comes off and one arm comes up out of the blanket with the phone. */
type Pillow = { type: "pillow"; seconds: number; line: string; accent: string; dropAt?: number; turnAt?: number; mutter?: string };
const PillowScene: React.FC<{ s: Pillow }> = ({ s }) => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  const dropAt = s.dropAt ?? 16, turnAt = s.turnAt ?? 56;
  const d = spring({ frame: f - dropAt, fps, config: { damping: 12, mass: 0.7, stiffness: 160 } });
  const o = spring({ frame: f - turnAt, fps, config: { damping: 13, mass: 0.7 } });
  const hand = spring({ frame: f - turnAt - 4, fps, config: { damping: 11, mass: 0.7 } });
  const soft = DARK() ? "#3a3632" : "#ffffff";
  return (
    <AbsoluteFill>
      <Sfx name="toss" at={dropAt} vol={0.6} />
      <Sfx name="thud" at={dropAt + 5} vol={0.7} />
      <Sfx name="cine/toing" at={dropAt + 10} vol={0.35} />
      <Sfx name="cine/ping" at={turnAt + 6} vol={0.55} />
      <AbsoluteFill style={{ background: `radial-gradient(circle 280px at 566px ${1010 - hand * 150}px, rgba(232,121,43,${0.42 * hand}) 0%, rgba(232,121,43,0) 100%)` }} />
      <svg viewBox="0 0 1080 1920" style={{ position: "absolute", inset: 0 }}>
        <BedFrame start={0} clock="1:12" pillow="flat" />
        {/* the scarf, caught on the bedpost as always, pulled tight */}
        <g opacity={prog(f, 6, 12)}>
          <path d={`M124 872 L 148 858 L 262 ${1040 + Math.sin(f / 5) * 3} L 236 1058 Z`} fill={MUSTARD} stroke={C.ink} strokeWidth={6} strokeLinejoin="round" />
          <circle cx={132} cy={864} r={17} fill={MUSTARD} stroke={C.ink} strokeWidth={6} />
        </g>
        <Milo x={302} y={1070} r={84} tilt={-80} panic={0.5 * (1 - o)} hope={o} start={2} tote={[892, 1222]} spill={prog(f, dropAt + 6, dropAt + 20)} />
        {/* the arm that comes up with the phone */}
        {hand > 0.01 && (
          <g transform={`translate(566 ${1094 - hand * 200}) rotate(${-5 + Math.sin(f / 10) * 3})`}>
            <path d="M0 150 L 0 10" stroke={C.ink} strokeWidth={56} strokeLinecap="round" />
            <path d="M0 150 L 0 10" stroke={SKIN_LIT} strokeWidth={44} strokeLinecap="round" />
            <g transform="translate(0 -92) rotate(8)">
              <rect x={-62} y={-112} width={124} height={224} rx={22} fill={C_PAPER.stage} stroke={C.ink} strokeWidth={7} />
              <rect x={-48} y={-94} width={96} height={188} rx={10} fill="#2a1a10" />
              <rect x={-34} y={-70} width={68} height={12} rx={6} fill={C_PAPER.orange} opacity={0.6 + 0.4 * Math.sin(f / 6)} />
              <path d="M-34 -36 L 34 -36 M-34 -10 L 20 -10 M-34 16 L 30 16" stroke="rgba(239,230,216,0.5)" strokeWidth={7} strokeLinecap="round" />
            </g>
            <circle cx={0} cy={2} r={36} fill={SKIN_LIT} stroke={C.ink} strokeWidth={6} />
          </g>
        )}
        <Ink d={BLANKET_DOWN} start={4} dur={12} w={6} fill={blanketFill()} />
        <path d="M430 1160 L 740 1160 M450 1196 L 760 1196" stroke={C.inkSoft} strokeWidth={4} strokeLinecap="round" strokeDasharray="14 16" opacity={prog(f, 10, 18)} />
        {/* the pillow, over his face */}
        {f >= dropAt && (
          <g transform={`translate(${306 - o * 30} ${1050 - (1 - d) * 520 - o * 190}) rotate(${-8 - o * 34})`}>
            <rect x={-132} y={-72} width={264} height={144} rx={62} fill={soft} stroke={C.ink} strokeWidth={6} />
            <path d="M-70 -20 C -30 -34, 30 -34, 70 -20" fill="none" stroke={C.inkSoft} strokeWidth={5} strokeLinecap="round" />
          </g>
        )}
        {s.mutter && f >= dropAt + 12 && f < turnAt + 6 && (
          <text x={500} y={930 - prog(f, dropAt + 12, turnAt) * 20} textAnchor="middle" fontFamily={F.serifI} fontStyle="italic" fontSize={70} fill={C.inkSoft}
            opacity={prog(f, dropAt + 12, dropAt + 18) * (1 - prog(f, turnAt, turnAt + 6))} transform={`rotate(-6 500 930)`}>{s.mutter}</text>
        )}
      </svg>
      <AbsoluteFill style={{ alignItems: "center", padding: "290px 56px 0" }}>
        <Rise at={turnAt}><Headline text={s.line} accent={s.accent} color={C.ink} size={92} /></Rise>
      </AbsoluteFill>
    </AbsoluteFill>
  );
};

// ---------- take fourteen of a self tape (2026-11-24, backstage: the Tape room's own words and countdown) ----------
/** Milo's self tape corner at home: a floor lamp, his mark taped on the floor, the phone propped on the windowsill with its
 *  red dot on, and a clapper on the floor that counts the takes. Three beats share the room:
 *  hook (take 14, the hook as big text from frame 0), doubts (his inner voice: one thought bubble after another, the lamp
 *  glows hotter on the first), slump (the clapper flips on, he slides down the wall, the scarf is caught on the lamp and
 *  pulls it over, the tote spills; then the turn: the phone on the sill lights up). */
type SelfTape = { type: "selftape"; seconds: number; line: string; accent: string; beat: "hook" | "doubts" | "slump"; count?: number;
  /** scene frames the clapper flips to the next take */ flips?: number[]; thoughts?: string[]; at?: number[]; slumpAt?: number; turnAt?: number };
const ST_FLOOR = 1384, ST_LX = 150, ST_MX = 440, ST_MY = 930;
const SelfTapeScene: React.FC<{ s: SelfTape }> = ({ s }) => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  const flips = s.flips ?? [], thoughts = s.thoughts ?? [];
  const at = (k: number) => s.at?.[k] ?? 30 + k * 34;
  const slumpAt = s.beat === "slump" ? s.slumpAt ?? 30 : 1e6, turnAt = s.beat === "slump" ? s.turnAt ?? 62 : 1e6;
  const d = spring({ frame: f - slumpAt, fps, config: { damping: 12, mass: 0.8, stiffness: 150 } });
  const o = spring({ frame: f - turnAt, fps, config: { damping: 13, mass: 0.7 } });
  const passed = flips.filter((x) => f >= x).length;
  const last = passed ? flips[passed - 1] : -100;
  const bump = spring({ frame: f - last, fps, config: { damping: 8, mass: 0.4 } });
  const hot = s.beat === "doubts" ? prog(f, at(0), at(0) + 14) * (1 - prog(f, at(1) + 10, at(1) + 30) * 0.6) : 0;
  const fl = 0.9 + 0.1 * Math.sin(f / 6);
  const tiltL = d * 15;
  const rad = (tiltL * Math.PI) / 180;
  // where the lamp shade's near corner is once the lamp leans (the scarf is tied to it)
  const hx = ST_LX + Math.cos(rad) * 60 + Math.sin(rad) * 520, hy = ST_FLOOR - Math.cos(rad) * 520 + Math.sin(rad) * 60;
  const my = ST_MY + d * 236, mtilt = d * 12;
  const panic = s.beat === "hook" ? 0.3 : s.beat === "doubts" ? Math.min(0.95, 0.35 + 0.6 * prog(f, at(0), at(Math.max(0, thoughts.length - 1)) + 10)) : 0.7 * (1 - o);
  const spots = [{ x: 286, y: 652, w: 430 }, { x: 772, y: 668, w: 410 }, { x: 250, y: 1150, w: 440 }, { x: 706, y: 1124, w: 480 }];
  const rec = Math.sin(f / 5) > -0.2 ? 1 : 0.25;
  return (
    <AbsoluteFill>
      {flips.map((x, i) => <React.Fragment key={i}><Sfx name="cine/click" at={x} vol={0.7} /><Sfx name="thud" at={x + 2} vol={0.45} /></React.Fragment>)}
      {thoughts.map((_, k) => <React.Fragment key={k}><Sfx name="pop" at={at(k)} vol={0.6} /><Sfx name={k % 2 ? "boop_hi" : "boop_lo"} at={at(k) + 4} vol={0.4} /></React.Fragment>)}
      {s.beat === "slump" && <><Sfx name="toss" at={slumpAt} vol={0.6} /><Sfx name="thud" at={slumpAt + 6} vol={0.7} /><Sfx name="cine/toing" at={slumpAt + 9} vol={0.4} /><Sfx name="cine/ping" at={turnAt + 4} vol={0.55} /></>}
      {/* the lamp's light, hotter when he starts to doubt it */}
      <AbsoluteFill style={{ background: `radial-gradient(circle ${430 + hot * 120}px at ${ST_LX + d * 130}px 900px, rgba(232,121,43,${(0.3 + hot * 0.3) * fl}) 0%, rgba(232,121,43,0) 100%)` }} />
      <AbsoluteFill style={{ background: `radial-gradient(circle 250px at 800px 960px, rgba(232,121,43,${0.5 * o}) 0%, rgba(232,121,43,0) 100%)` }} />
      <svg viewBox="0 0 1080 1920" style={{ position: "absolute", inset: 0 }}>
        <defs><clipPath id="stfloor"><rect x={0} y={0} width={1080} height={ST_FLOOR} /></clipPath></defs>
        <Ink d={`M50 ${ST_FLOOR} C 360 ${ST_FLOOR - 8}, 720 ${ST_FLOOR + 8}, 1030 ${ST_FLOOR}`} start={0} dur={14} w={8} />
        {/* the window, night outside, and the sill the phone leans on */}
        <Ink d="M690 742 L 916 742 L 916 1030 L 690 1030 Z" start={2} dur={14} w={6} fill={DARK() ? "#070605" : "#dfe7ee"} />
        <g opacity={prog(f, 10, 18)}>
          <path d="M803 742 L 803 1030 M690 880 L 916 880" stroke={C.ink} strokeWidth={5} />
          <circle cx={862} cy={800} r={22} fill="#f1ece2" opacity={0.85} />
          <path d="M664 1036 L 942 1036" stroke={C.ink} strokeWidth={12} strokeLinecap="round" />
          {/* the phone, propped, its red dot on */}
          <g transform="translate(796 968) rotate(-7)">
            <rect x={-34} y={-62} width={68} height={124} rx={13} fill={C_PAPER.stage} stroke={C.ink} strokeWidth={6} />
            <rect x={-22} y={-44} width={44} height={10} rx={5} fill={C_PAPER.orange} opacity={o} />
            <circle cx={0} cy={-46} r={5} fill={C.ink} opacity={1 - o} />
          </g>
          <circle cx={752} cy={912} r={11} fill="#e5484d" opacity={rec * (1 - o)} />
        </g>
        {/* his mark */}
        <Ink d={`M${ST_MX - 46} ${ST_FLOOR - 22} L ${ST_MX + 46} ${ST_FLOOR + 22} M${ST_MX + 46} ${ST_FLOOR - 22} L ${ST_MX - 46} ${ST_FLOOR + 22}`} start={8} dur={10} w={9} color={C.orange} />
        {/* the clapper that counts the takes */}
        <g transform={`translate(786 1232) rotate(${-3 + (1 - Math.min(1, bump)) * (passed ? 8 : 0)})`} opacity={prog(f, 12, 20)}>
          <rect x={-112} y={-36} width={224} height={120} rx={8} fill={PAGE} stroke={C.ink} strokeWidth={6} />
          <g transform={`rotate(${-9 - (1 - Math.min(1, bump)) * (passed ? 16 : 0)} -112 -42)`}>
            <rect x={-112} y={-74} width={224} height={34} rx={6} fill={C.ink} />
            {[0, 1, 2, 3].map((i) => <path key={i} d={`M${-86 + i * 54} -74 l 22 0 l -18 34 l -22 0 Z`} fill={C.paper} />)}
          </g>
          <text x={-92} y={38} fontFamily={F.sans} fontWeight={600} fontSize={34} letterSpacing={4} fill={C.ink}>TAKE</text>
          <text x={62} y={62} textAnchor="middle" fontFamily={F.serif} fontWeight={600} fontSize={92 + 14 * (1 - Math.min(1, bump)) * (passed ? 1 : 0)} fill={C.orange}>{(s.count ?? 14) + passed}</text>
        </g>
        {/* the floor lamp; in the slump the scarf pulls it over */}
        <g transform={`rotate(${tiltL} ${ST_LX} ${ST_FLOOR})`}>
          <Ink d={`M${ST_LX} ${ST_FLOOR} L ${ST_LX} 900`} start={2} dur={12} w={9} />
          <Ink d={`M${ST_LX - 56} ${ST_FLOOR} L ${ST_LX + 56} ${ST_FLOOR}`} start={2} dur={8} w={12} />
          <Ink d={`M${ST_LX - 84} 900 L ${ST_LX - 54} 790 L ${ST_LX + 54} 790 L ${ST_LX + 84} 900 Z`} start={4} dur={12} w={6} fill={`rgba(232,121,43,${0.75 + hot * 0.25})`} />
        </g>
        {/* Milo on his mark */}
        <g clipPath="url(#stfloor)">
          <g transform={`translate(0 ${d * 236}) rotate(${mtilt} ${ST_MX} ${ST_MY + 330})`}>
            <Ink d={`M${ST_MX} ${ST_MY + 92} L ${ST_MX} ${ST_MY + 112} C ${ST_MX - 62} ${ST_MY + 122}, ${ST_MX - 84} ${ST_MY + 160}, ${ST_MX - 88} ${ST_MY + 216} L ${ST_MX - 92} ${ST_MY + 330} L ${ST_MX + 92} ${ST_MY + 330} L ${ST_MX + 88} ${ST_MY + 216} C ${ST_MX + 84} ${ST_MY + 160}, ${ST_MX + 62} ${ST_MY + 122}, ${ST_MX} ${ST_MY + 112}`} start={4} dur={14} w={6} fill={DARK() ? "#2b2723" : "rgba(232,121,43,0.35)"} />
            <Ink d={`M${ST_MX - 84} ${ST_MY + 170} C ${ST_MX - 122} ${ST_MY + 230}, ${ST_MX - 124} ${ST_MY + 290}, ${ST_MX - 112} ${ST_MY + 340} M${ST_MX + 84} ${ST_MY + 170} C ${ST_MX + 122} ${ST_MY + 230}, ${ST_MX + 124} ${ST_MY + 290}, ${ST_MX + 112} ${ST_MY + 340}`} start={10} dur={10} w={6} />
          </g>
          <g opacity={1 - d}>
            <Ink d={`M${ST_MX - 44} ${ST_MY + 330} L ${ST_MX - 46} ${ST_MY + 446} L ${ST_MX - 70} ${ST_MY + 452} M${ST_MX + 44} ${ST_MY + 330} L ${ST_MX + 46} ${ST_MY + 446} L ${ST_MX + 70} ${ST_MY + 452}`} start={12} dur={10} w={6} />
          </g>
        </g>
        {/* sitting: his legs out in front of him */}
        {d > 0.05 && <path d={`M${ST_MX + 50} ${ST_FLOOR - 40} L ${ST_MX + 236} ${ST_FLOOR - 30} L ${ST_MX + 250} ${ST_FLOOR - 78} M${ST_MX + 40} ${ST_FLOOR - 14} L ${ST_MX + 206} ${ST_FLOOR - 10} L ${ST_MX + 218} ${ST_FLOOR - 56}`} fill="none" stroke={C.ink} strokeWidth={6} strokeLinecap="round" strokeLinejoin="round" opacity={d} />}
        {/* the scarf, caught on the lamp as always, pulled tight */}
        {s.beat === "slump" && (
          <g opacity={prog(f, 6, 12)}>
            <path d={`M${hx} ${hy - 10} L ${hx + 8} ${hy + 22} L ${ST_MX - 30} ${my + 96} L ${ST_MX - 52} ${my + 62} Z`} fill={MUSTARD} stroke={C.ink} strokeWidth={6} strokeLinejoin="round" />
            <circle cx={hx} cy={hy + 4} r={16} fill={MUSTARD} stroke={C.ink} strokeWidth={6} />
          </g>
        )}
        <Milo x={ST_MX + d * 14} y={my} r={84} tilt={mtilt} panic={panic} hope={o} start={4} tote={[584, ST_FLOOR - 92]} spill={prog(f, slumpAt + 6, slumpAt + 20)} />
        {/* saying it again, between doubts */}
        {s.beat === "hook" && [0, 1, 2].map((i) => (
          <path key={i} d={`M${ST_MX + 104 + i * 22} ${ST_MY + 4 - i * 12} q ${12 + i * 4} ${14 + i * 5}, 0 ${28 + i * 10}`} fill="none" stroke={C.ink} strokeWidth={5} strokeLinecap="round" opacity={0.25 + 0.75 * Math.abs(Math.sin(f / 3 + i))} />
        ))}
        {/* what the inner voice says */}
        {thoughts.map((t, k) => {
          if (f < at(k)) return null;
          const sp = spots[k % spots.length], pop = spring({ frame: f - at(k), fps, config: { damping: 9, mass: 0.5 } });
          const ls = t.split("\n"), h = ls.length > 1 ? 156 : 112, wob = Math.sin((f + sp.x) / 9) * 4;
          const tx = ST_MX + (sp.x < ST_MX ? -60 : 70), ty = ST_MY + (sp.y < ST_MY ? -92 : 70);
          return (
            <g key={k}>
              {[0.52, 0.76].map((u, i) => <circle key={i} cx={sp.x + (tx - sp.x) * u} cy={sp.y + (ty - sp.y) * u} r={(15 - i * 6) * Math.min(1, pop)} fill="#f1ece2" stroke={C_PAPER.ink} strokeWidth={4} />)}
              <g transform={`translate(${sp.x} ${sp.y + wob}) scale(${pop})`}>
                <rect x={-sp.w / 2} y={-h / 2} width={sp.w} height={h} rx={h / 2} fill={k === 0 && hot > 0.3 ? "#f6b37c" : "#f1ece2"} stroke={C_PAPER.ink} strokeWidth={6} />
                {ls.map((l, i) => <text key={i} x={0} y={(i - (ls.length - 1) / 2) * 52 + 15} textAnchor="middle" fontFamily={F.sans} fontWeight={600} fontSize={44} fill={C_PAPER.ink}>{l}</text>)}
              </g>
            </g>
          );
        })}
      </svg>
      {/* hook beat: big, bold, there from frame 0 (it is the cover) */}
      <AbsoluteFill style={{ alignItems: "center", padding: `${s.beat === "hook" ? 262 : 290}px 56px 0` }}>
        <Rise at={s.beat === "slump" ? turnAt : s.beat === "hook" ? 2 : 6}><Headline text={s.line} accent={s.accent} color={C.ink} size={s.beat === "hook" ? 96 : 92} /></Rise>
      </AbsoluteFill>
    </AbsoluteFill>
  );
};

// ---------- Milo among the Ophelias (2026-11-25, Nobody Brings: "Stop bringing Ophelia.") ----------
/** An audition lobby where every actor but Milo holds the same Ophelia page. Three beats, like the self tape:
 *  `hook` (the room, the hook big from frame 0), `five` (each one's bubble pops with the same line and a count),
 *  `snag` (a tighter drawing: he backs away, the scarf is caught on a folding chair, the tote spills, the phone lights up). */
type Ophelias = { type: "ophelias"; seconds: number; line: string; accent: string; beat: "hook" | "five" | "snag"; page?: string; bubble?: string;
  /** scene frames the five bubbles pop (the first scene of a film starts 62 frames in) */ at?: number[]; /** snag beat: scene frames he starts backing away, the scarf pulls tight, the phone comes up */ backAt?: number; snagAt?: number; turnAt?: number };
const OpheliaFig: React.FC<{ x: number; y: number; k?: number; page: string; seed: number; lean?: number }> = ({ x, y, k = 1, page, seed, lean = 0 }) => {
  const f = useCurrentFrame();
  const talk = Math.sin((f + seed * 5) / 3.1) > 0.05;
  const bob = Math.sin((f + seed * 11) / 10) * 3;
  return (
    <g transform={`translate(${x} ${y + bob}) rotate(${lean}) scale(${k})`}>
      {/* long loose hair, the same on every one */}
      <path d="M-52 -4 C -66 -78, 66 -78, 52 -4 L 62 132 C 44 146, 32 118, 28 62 L -28 62 C -32 118, -44 146, -62 132 Z" fill={C.ink} />
      {/* the same dress */}
      <path d="M-28 44 L 28 44 L 64 262 L -64 262 Z" fill="#dfe7ee" stroke={C.ink} strokeWidth={5} strokeLinejoin="round" />
      <circle cx={0} cy={0} r={44} fill={PAPER_FILL} stroke={C.ink} strokeWidth={5} />
      <path d="M-44 -12 C -30 -40, 30 -40, 44 -12 C 24 -22, -24 -22, -44 -12 Z" fill={C.ink} />
      {/* the same flowers in the hair */}
      {[[-32, -30], [-11, -41], [11, -41], [32, -30]].map(([fx, fy], i) => (
        <g key={i}>
          <circle cx={fx} cy={fy} r={10} fill="#ffffff" stroke={C.ink} strokeWidth={3.5} />
          <circle cx={fx} cy={fy} r={4} fill={i % 2 ? C.orange : MUSTARD} />
        </g>
      ))}
      <circle cx={-15} cy={2} r={4.5} fill={C.ink} />
      <circle cx={15} cy={2} r={4.5} fill={C.ink} />
      {talk ? <ellipse cx={0} cy={23} rx={7} ry={8} fill={C.ink} /> : <path d="M-8 23 L 8 23" stroke={C.ink} strokeWidth={4} strokeLinecap="round" />}
      {/* the same page */}
      <g transform={`rotate(${seed % 2 ? 4 : -4} 0 160)`}>
        <rect x={-56} y={98} width={112} height={132} rx={4} fill="#ffffff" stroke={C.ink} strokeWidth={4} />
        <text x={0} y={136} textAnchor="middle" fontFamily={F_PAPER.sans} fontWeight={700} fontSize={20} letterSpacing={1.5} fill={C_PAPER.orange}>{page}</text>
        <path d="M-38 158 L 38 158 M-38 176 L 28 176 M-38 194 L 34 194 M-38 212 L 18 212" stroke={C_PAPER.inkSoft} strokeWidth={3} strokeLinecap="round" />
        <circle cx={-56} cy={150} r={11} fill={PAPER_FILL} stroke={C.ink} strokeWidth={4} />
        <circle cx={56} cy={176} r={11} fill={PAPER_FILL} stroke={C.ink} strokeWidth={4} />
      </g>
    </g>
  );
};
/** Milo from the neck down, standing (the head, hair and scarf are the Milo component). */
const MiloStanding: React.FC<{ x: number; y: number; start?: number; legs?: number }> = ({ x, y, start = 4, legs = 1 }) => (
  <>
    <Ink d={`M${x} ${y + 92} L ${x} ${y + 112} C ${x - 62} ${y + 122}, ${x - 84} ${y + 160}, ${x - 88} ${y + 216} L ${x - 92} ${y + 330} L ${x + 92} ${y + 330} L ${x + 88} ${y + 216} C ${x + 84} ${y + 160}, ${x + 62} ${y + 122}, ${x} ${y + 112}`} start={start} dur={14} w={6} fill="#f6d2b4" />
    <Ink d={`M${x - 84} ${y + 170} C ${x - 122} ${y + 230}, ${x - 124} ${y + 290}, ${x - 112} ${y + 340} M${x + 84} ${y + 170} C ${x + 122} ${y + 230}, ${x + 124} ${y + 290}, ${x + 112} ${y + 340}`} start={start + 6} dur={10} w={6} />
    <g opacity={legs}>
      <Ink d={`M${x - 44} ${y + 330} L ${x - 46} ${y + 446} L ${x - 70} ${y + 452} M${x + 44} ${y + 330} L ${x + 46} ${y + 446} L ${x + 70} ${y + 452}`} start={start + 8} dur={10} w={6} />
    </g>
  </>
);
const OP_FLOOR = 1462;
// ---------- cutout: a generic cut-paper collage scene (look "collage", src/collage.tsx) ----------
/** Build a collage beat from data: a wall and floor of paper, a cast placed on the sheet, handwritten scraps.
 *  The line is the torn title card at the top (the hook on the first scene: there from frame 0, the cover).
 *  New props for a film (a bus stop, a bed) go in new collage components built from the pieces in collage.tsx. */
type CastMember = { who: "milo" | "person"; x: number; y: number; s?: number; at?: number; dress?: string; top?: string; hair?: string; skin?: string; long?: boolean;
  outfit?: "dress" | "trousers"; hairStyle?: "long" | "bun" | "short" | "curly"; arms?: "down" | "script" | "hip" | "wave";
  /** frame windows when this one talks (mouth flaps) */ talk?: [number, number][]; panic?: number; flip?: boolean; tote?: boolean; from?: "top" | "left" | "right" };
type Cutout = { type: "cutout"; seconds: number; line: string; accent?: string; wall?: string; floor?: string; floorY?: number; titleY?: number;
  cast: CastMember[]; notes?: { text: string; x: number; y: number; rot?: number; at?: number; size?: number }[] };
const CutoutScene: React.FC<{ s: Cutout }> = ({ s }) => {
  const f = useCurrentFrame();
  const talking = (w?: [number, number][]) => (w ?? []).some(([a, b]) => f >= a && f <= b) ? 0.5 + 0.5 * Math.abs(Math.sin(f / 2.2)) : 0;
  return (
    <AbsoluteFill>
      <CollageBg wall={s.wall} floor={s.floor} floorY={s.floorY} />
      <svg viewBox="0 0 1080 1920" style={{ position: "absolute", inset: 0 }}>
        {s.cast.map((c, i) => (
          <Place key={i} at={c.at ?? 0} from={c.from}>
            {c.who === "milo"
              ? <CMilo x={c.x} y={c.y} s={c.s} panic={c.panic} talk={talking(c.talk)} flip={c.flip} tote={c.tote} />
              : <CPerson x={c.x} y={c.y} s={c.s} dress={c.dress ?? CP.red} top={c.top} hair={c.hair} skin={c.skin} long={c.long} outfit={c.outfit} hairStyle={c.hairStyle} arms={c.arms} seed={i} talk={talking(c.talk)} />}
          </Place>
        ))}
        {(s.notes ?? []).map((n, i) => <CNote key={i} text={n.text} x={n.x} y={n.y} rot={n.rot} at={n.at ?? 0} size={n.size} />)}
      </svg>
      <CTitle text={s.line} accent={s.accent} y={s.titleY ?? 260} />
    </AbsoluteFill>
  );
};

// ---------- libdesk: asked for contemporary, got Chekhov, cut-paper collage (2026-11-27) ----------
/** Milo asks a paper librarian for something written this century. Three beats: "hook" (the desk, the hook card
 *  from frame 0, Chekhov already on the desk), "ask" (his ask on a scrap, The Seagull slides across the desk),
 *  "pile" (Ibsen lands on it, then the Complete Shakespeare drops on his scarf and the dust rises).
 *  All new torn paper pieces: shelves of paper spines, the desk, the books, the dust. */
type LibDesk = { type: "libdesk"; beat: "hook" | "ask" | "pile"; seconds: number; line: string; accent?: string;
  hook?: string[]; red?: number[]; ask?: string; askAt?: number; slideAt?: number; ibsenAt?: number; shakesAt?: number };
const LIB = { wall: "#24423f", shelf: "#3a2a20", wood: "#a9713d", woodDark: "#7d4f28", floor: "#b5532e", dust: "#efe4cc",
  spines: ["#b5532e", "#e2a72a", "#2d3e66", "#5f8f5a", "#c8361b", "#d9cbb0", "#7b3f6a", "#1f5c5a", "#8a5a3c"] };
const LIB_DESK = 1170, LIB_FLOOR = 1500, LIB_STACK = 470;
/** The library: a wall of paper spines on three shelves, the floor, a QUIET card. */
const LibraryWall: React.FC = () => (
  <svg viewBox="0 0 1080 1920" style={{ position: "absolute", inset: 0 }}>
    <rect width={1080} height={1920} fill={LIB.wall} filter="url(#fibre)" />
    <rect x={30} y={590} width={1020} height={640} fill={LIB.shelf} filter="url(#torn)" />
    {[0, 1, 2].map((r) => {
      let x = 52; const out: React.ReactNode[] = [];
      for (let k = 0; x < 1000; k++) {
        const w = 34 + ((k * 37 + r * 53) % 40), h = 128 + ((k * 29 + r * 17) % 44), lean = (k * 7 + r * 3) % 11 === 0 ? 7 : 0;
        out.push(<rect key={k} x={x} y={612 + r * 204 + (180 - h)} width={w} height={h} fill={LIB.spines[(k * 5 + r * 2) % LIB.spines.length]} filter="url(#tornS)" transform={lean ? `rotate(${lean} ${x} ${792 + r * 204})` : undefined} />);
        x += w + 7;
      }
      return <g key={r}>{out}<rect x={30} y={792 + r * 204} width={1020} height={16} fill="#241812" /></g>;
    })}
    <rect x={-30} y={LIB_FLOOR} width={1140} height={460} fill={LIB.floor} filter="url(#torn)" />
  </svg>
);
/** The desk: one long wooden sheet with a darker front panel and a little QUIET card. Drawn over the librarian's legs. */
const LibraryDesk: React.FC = () => (
  <g>
    <rect x={330} y={LIB_DESK} width={800} height={LIB_FLOOR - LIB_DESK + 16} fill={LIB.woodDark} filter="url(#torn)" />
    <rect x={300} y={LIB_DESK - 14} width={860} height={54} fill={LIB.wood} filter="url(#torn)" />
    <g transform="rotate(-3 900 1300)"><rect x={800} y={1262} width={200} height={84} fill={CP.cream} filter="url(#tornS)" />
      <text x={900} y={1322} textAnchor="middle" fontFamily="ArchivoBlack" fontSize={44} fill={CP.ink}>QUIET</text></g>
  </g>
);
/** A paper book lying flat, its spine to us: the name in Archivo Black, a year on a handwritten line. (x = middle, y = its bottom) */
const PBook: React.FC<{ x: number; y: number; w: number; h: number; fill: string; name: string; sub?: string; rot?: number; ink?: string }> = ({ x, y, w, h, fill, name, sub, rot = 0, ink = CP.cream }) => (
  <g transform={`translate(${x} ${y}) rotate(${rot})`}>
    <rect x={-w / 2} y={-h} width={w} height={h} fill={fill} filter="url(#torn)" />
    <rect x={-w / 2 + 14} y={-h + 8} width={10} height={h - 16} fill={ink} opacity={0.5} />
    <text x={sub ? -w / 2 + 40 : 0} y={-h / 2 + (sub && h > 110 ? -4 : 15)} textAnchor={sub ? "start" : "middle"} fontFamily="ArchivoBlack" fontSize={sub && h > 110 ? 46 : 40} fill={ink}>{name}</text>
    {sub && (h > 110
      ? <text x={-w / 2 + 40} y={-h / 2 + 46} fontFamily="Caveat" fontSize={46} fill={ink}>{sub}</text>
      : <text x={w / 2 - 22} y={-h / 2 + 15} textAnchor="end" fontFamily="Caveat" fontSize={44} fill={ink}>{sub}</text>)}
  </g>
);
const LibDeskScene: React.FC<{ s: LibDesk }> = ({ s }) => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  const talkNow = (a: number, b: number) => f >= a && f <= b ? 0.45 + 0.55 * Math.abs(Math.sin(f / 2.3)) : 0;
  const MX = 196, MS = 0.84, LX = 770, LY = 1392, LS = 1.0;
  const Librarian: React.FC<{ arms?: "down" | "hip" | "script" | "wave"; talk?: number }> = ({ arms = "down", talk = 0 }) =>
    <CPerson x={LX} y={LY} s={LS} outfit="dress" dress={CP.green} top="#7b3f6a" hair="#8f8a84" hairStyle="bun" skin={CP.skin2} arms={arms} talk={talk} seed={3} />;
  const top = LIB_DESK - 14; // books sit on the desk top
  if (s.beat === "hook") {
    return (
      <AbsoluteFill>
        <Sfx name="slide" at={PREROLL + 2} vol={0.45} />
        <Sfx name="thud" at={PREROLL + 14} vol={0.45} />
        <LibraryWall />
        <svg viewBox="0 0 1080 1920" style={{ position: "absolute", inset: 0 }}>
          <Librarian arms="hip" />
          <LibraryDesk />
          <PBook x={LIB_STACK} y={top} w={380} h={84} fill={CP.red} name="CHEKHOV" sub="1896" rot={-2} />
          <CMilo x={MX} y={LIB_FLOOR + 8} s={MS} flip panic={0.55} />
        </svg>
        <CHook lines={s.hook ?? [s.line]} red={s.red} />
      </AbsoluteFill>
    );
  }
  if (s.beat === "ask") {
    const askAt = s.askAt ?? 8, slideAt = s.slideAt ?? 80;
    const k = spring({ frame: f - slideAt, fps, config: { damping: 14, mass: 0.8, stiffness: 90 } });
    const bx = 760 + (LIB_STACK - 760) * k;
    return (
      <AbsoluteFill>
        <Sfx name="pop" at={askAt} vol={0.5} />
        <Sfx name="slide" at={slideAt} vol={0.6} />
        <Sfx name="thud" at={slideAt + 12} vol={0.5} />
        <LibraryWall />
        <svg viewBox="0 0 1080 1920" style={{ position: "absolute", inset: 0 }}>
          <Librarian arms={f > slideAt - 6 ? "hip" : "down"} />
          <LibraryDesk />
          {f >= slideAt && <PBook x={bx} y={top} w={380} h={84} fill={CP.red} name="CHEKHOV" sub="1896" rot={-2 * k} />}
          <CMilo x={MX} y={LIB_FLOOR + 8} s={MS} flip talk={talkNow(askAt, slideAt - 4)} panic={f > slideAt + 10 ? 0.6 : 0} />
          {s.ask && <CNote text={s.ask} x={420} y={690} rot={-3} size={58} at={askAt} />}
        </svg>
        <CTitle text={s.line} accent={s.accent} y={262} />
      </AbsoluteFill>
    );
  }
  // pile: Ibsen lands on Chekhov, then the Complete Shakespeare drops on the scarf and the dust rises
  const ibsenAt = s.ibsenAt ?? 30, shakesAt = s.shakesAt ?? 80;
  const drop = (at: number) => { const k = interpolate(f, [at - 9, at], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: Easing.in(Easing.quad) }); return (1 - k) * -1100; };
  const squash = f >= shakesAt ? Math.max(0, 1 - (f - shakesAt) / 10) : 0;
  const shake = f >= shakesAt ? Math.sin((f - shakesAt) * 1.9) * 7 * Math.max(0, 1 - (f - shakesAt) / 14) : 0;
  const pinned = f >= shakesAt;
  const nx = MX - 30 * MS, ny = LIB_FLOOR + 8 - 400 * MS; // the scarf at his neck (he is flipped)
  const tug = pinned ? Math.sin((f - shakesAt) / 5) * 0.5 + 0.5 : 0;
  return (
    <AbsoluteFill>
      <Sfx name="thud" at={ibsenAt} vol={0.5} />
      <Sfx name="cine/impact" at={shakesAt} vol={0.55} />
      <Sfx name="cine/toing" at={shakesAt + 10} vol={0.5} />
      <LibraryWall />
      <svg viewBox="0 0 1080 1920" style={{ position: "absolute", inset: 0 }}>
        <g transform={`translate(0 ${shake})`}>
          <Librarian arms={f > shakesAt + 8 ? "hip" : "down"} />
          <LibraryDesk />
          <CMilo x={MX} y={LIB_FLOOR + 8} s={MS} flip panic={pinned ? 1 : f > ibsenAt ? 0.6 : 0.3} talk={talkNow(0, ibsenAt - 12)} />
          <PBook x={LIB_STACK} y={top + squash * 6} w={380} h={84} fill={CP.red} name="CHEKHOV" sub="1896" rot={-2} />
          {f >= ibsenAt - 9 && <PBook x={LIB_STACK + 16} y={top - 84 + drop(ibsenAt) + squash * 5} w={350} h={84} fill={CP.navy} name="IBSEN" sub="1879" rot={2} />}
          {/* the scarf: pulled tight from his neck up into the stack, caught under Shakespeare */}
          {pinned && <path d={`M${nx + 62} ${ny - 4} L ${LIB_STACK - 150 + tug * 4} ${top - 176} l 46 6 L ${nx + 104} ${ny + 30} Z`} fill={CP.mustard} filter="url(#tornS)" />}
          {f >= shakesAt - 9 && (
            <g transform={`translate(${LIB_STACK + 4} ${top - 168 + drop(shakesAt)}) scale(${1 + squash * 0.06} ${1 - squash * 0.1})`}>
              <PBook x={0} y={0} w={470} h={168} fill={CP.kraft} ink={CP.ink} name="SHAKESPEARE" sub="the complete works, 1623" rot={-1} />
            </g>
          )}
        </g>
        {/* dust: pale paper puffs rising off the stack */}
        {pinned && Array.from({ length: 9 }).map((_, k) => {
          const t = Math.min(1, (f - shakesAt - k * 1.5) / (38 + k * 4)); if (t <= 0) return null;
          const dx = (k - 4) * 66 + Math.sin(k * 2.1 + t * 3) * 22, dy = -t * (150 + (k % 3) * 70);
          return <circle key={k} cx={LIB_STACK + dx} cy={top - 60 + dy + (k % 2) * 50} r={(20 + (k % 4) * 9) * (0.5 + t)} fill={LIB.dust} opacity={0.8 * (1 - t)} filter="url(#tornS)" />;
        })}
      </svg>
      <CTitle text={s.line} accent={s.accent} y={262} />
    </AbsoluteFill>
  );
};

// ---------- sofa: three weeks without saying a monologue out loud, cut-paper collage (2026-11-28) ----------
/** Milo on the sofa on a Sunday, his audition folder on the shelf above him. Three beats: "hook" (the room, Milo
 *  flat on the sofa, the hook card from frame 0, the scarf trailing to the spilled tote), "dust" (close on the
 *  shelf: dust settles on the folder, a paper spider comes down its thread and hangs a tiny sign), "tomorrow"
 *  (the tear-off calendar keeps flipping to TOMORROW while a pot plant grows over the folder).
 *  All new torn paper pieces: the sofa, the cushion, the shelf, the folder, the spider, the calendar, the plant. */
type Sofa = { type: "sofa"; beat: "hook" | "dust" | "tomorrow"; seconds: number; line: string; accent?: string;
  hook?: string[]; red?: number[]; note?: string; noteAt?: number; spiderAt?: number; sign?: string; flips?: number[]; growAt?: number };
const SOFA = { wall: "#3b3552", floor: "#b5532e", sofa: "#5f8f5a", sofaDark: "#47704a", shelf: "#a9713d", folder: "#c8361b", dust: "#efe4cc", leaf: "#3f7d4e", leaf2: "#6aa35f", pot: "#b5532e" };
/** The audition folder: a red paper folder standing on the shelf, a cream label. (x = middle, y = its bottom) */
const PFolder: React.FC<{ x: number; y: number; k?: number; dust?: number }> = ({ x, y, k = 1, dust = 0 }) => (
  <g transform={`translate(${x} ${y}) scale(${k})`}>
    <rect x={-150} y={-208} width={300} height={208} fill={SOFA.folder} filter="url(#torn)" transform="rotate(-2)" />
    <rect x={-150} y={-232} width={120} height={40} fill={SOFA.folder} filter="url(#tornS)" transform="rotate(-2)" />
    <rect x={-112} y={-150} width={224} height={84} fill={CP.cream} filter="url(#tornS)" transform="rotate(-2)" />
    <text x={0} y={-94} textAnchor="middle" fontFamily="ArchivoBlack" fontSize={38} fill={CP.ink} transform="rotate(-2)">AUDITIONS</text>
    {dust > 0 && <rect x={-156} y={-226} width={312} height={26} fill={SOFA.dust} opacity={0.9 * dust} filter="url(#tornS)" transform="rotate(-2)" />}
  </g>
);
/** The shelf wall, close: a plum wall, one long wooden shelf. */
const ShelfWall: React.FC<{ y: number }> = ({ y }) => (
  <svg viewBox="0 0 1080 1920" style={{ position: "absolute", inset: 0 }}>
    <rect width={1080} height={1920} fill={SOFA.wall} filter="url(#fibre)" />
    <rect x={60} y={y} width={960} height={44} fill={SOFA.shelf} filter="url(#torn)" />
    <rect x={150} y={y + 44} width={34} height={90} fill="#7d4f28" filter="url(#tornS)" />
    <rect x={896} y={y + 44} width={34} height={90} fill="#7d4f28" filter="url(#tornS)" />
  </svg>
);
const SofaScene: React.FC<{ s: Sofa }> = ({ s }) => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  if (s.beat === "hook") {
    const FL = 1400;
    return (
      <AbsoluteFill>
        <Sfx name="cine/plink" at={PREROLL + 4} vol={0.45} />
        <Sfx name="thud" at={PREROLL + 30} vol={0.35} />
        <svg viewBox="0 0 1080 1920" style={{ position: "absolute", inset: 0 }}>
          <rect width={1080} height={1920} fill={SOFA.wall} filter="url(#fibre)" />
          <rect x={-30} y={FL} width={1140} height={560} fill={SOFA.floor} filter="url(#torn)" />
          {/* the shelf above the sofa, the folder already a little dusty */}
          <rect x={470} y={900} width={470} height={30} fill={SOFA.shelf} filter="url(#torn)" />
          <PFolder x={700} y={900} k={0.78} dust={0.7} />
          {/* the sofa: back, seat, two arms, a cushion */}
          <rect x={120} y={1010} width={800} height={250} rx={40} fill={SOFA.sofaDark} filter="url(#torn)" />
          <rect x={150} y={1206} width={740} height={150} fill={SOFA.sofa} filter="url(#torn)" />
          <rect x={196} y={1090} width={150} height={120} rx={26} fill={CP.pink} filter="url(#torn)" transform="rotate(-8 270 1150)" />
          {/* Milo flat on his back, head on the cushion, staring at the ceiling */}
          <g transform="translate(800 1150) rotate(-90)"><CMilo x={0} y={0} s={0.8} tote={false} panic={0.35} /></g>
          <rect x={80} y={1120} width={110} height={290} rx={36} fill={SOFA.sofa} filter="url(#torn)" />
          <rect x={880} y={1120} width={110} height={290} rx={36} fill={SOFA.sofa} filter="url(#torn)" />
          {/* the scarf trails off the sofa to the tote, which has tipped over on the floor */}
          <path d="M452 1196 l44 4 l-20 236 l150 30 l-6 40 l-190 -36 z" fill={CP.mustard} filter="url(#tornS)" />
          <g transform="rotate(-78 640 1440)">
            <rect x={590} y={1380} width={130} height={140} fill={CP.kraft} filter="url(#torn)" />
          </g>
          <rect x={690} y={1404} width={96} height={70} fill={CP.white} filter="url(#tornS)" transform="rotate(14 738 1440)" />
          <rect x={770} y={1430} width={90} height={66} fill={CP.cream} filter="url(#tornS)" transform="rotate(-9 815 1463)" />
          {/* slow Zs */}
          {[0, 1, 2].map((k) => { const t = ((f + k * 22) % 66) / 66; return <text key={k} x={300 + k * 34 + t * 30} y={1010 - t * 150 - k * 26} fontFamily="ArchivoBlack" fontSize={34 + k * 12} fill={CP.cream} opacity={0.75 * (1 - t)}>z</text>; })}
        </svg>
        <CHook lines={s.hook ?? [s.line]} red={s.red} />
      </AbsoluteFill>
    );
  }
  const SH = 1150, FX = 400; // shelf top, folder middle
  const Milo = (panic: number) => <CMilo x={140} y={1650} s={0.7} flip tote={false} panic={panic} />;
  if (s.beat === "dust") {
    const spiderAt = s.spiderAt ?? 60, noteAt = s.noteAt ?? 6;
    const dust = cease(f, 4, 50);
    const drop = spring({ frame: f - spiderAt, fps, config: { damping: 9, mass: 0.7, stiffness: 70 } });
    const sy = 560 + drop * 330, sx = FX + 370 + Math.sin(f / 11) * 8;
    const signK = spring({ frame: f - spiderAt - 22, fps, config: { damping: 10, mass: 0.5 } });
    return (
      <AbsoluteFill>
        <Sfx name="pop" at={noteAt} vol={0.45} />
        <Sfx name="cine/toing" at={spiderAt} vol={0.5} />
        <Sfx name="cine/plink" at={spiderAt + 22} vol={0.5} />
        <ShelfWall y={SH} />
        <svg viewBox="0 0 1080 1920" style={{ position: "absolute", inset: 0 }}>
          <PFolder x={FX} y={SH} k={1.2} dust={dust} />
          {/* dust motes settling */}
          {Array.from({ length: 10 }).map((_, k) => { const t = ((f + k * 13) % 80) / 80; return <circle key={k} cx={330 + k * 44 + Math.sin(k * 3 + f / 20) * 12} cy={700 + t * 200} r={5 + (k % 3) * 2} fill={SOFA.dust} opacity={0.7 * (1 - t) * dust} />; })}
          {/* the spider: a thread, a round body, eight legs, two eyes, and its tiny sign */}
          {f >= spiderAt && (
            <g>
              <rect x={sx - 1.5} y={540} width={3} height={sy - 540} fill={CP.cream} opacity={0.8} />
              <g transform={`translate(${sx} ${sy})`}>
                <g filter="url(#tornS)">
                  {[-1, 1].map((d) => [0, 1, 2, 3].map((k) => <rect key={`${d}${k}`} x={d > 0 ? 18 : -62} y={-16 + k * 12} width={44} height={6} rx={3} fill={CP.ink} transform={`rotate(${d * (-28 + k * 18)} ${d * 18} ${-13 + k * 12})`} />))}
                  <circle cx={0} cy={0} r={34} fill={CP.ink} />
                  <circle cx={-11} cy={-6} r={8} fill={CP.white} /><circle cx={11} cy={-6} r={8} fill={CP.white} />
                  <circle cx={-10} cy={-5} r={3.5} fill={CP.ink} /><circle cx={12} cy={-5} r={3.5} fill={CP.ink} />
                </g>
                {signK > 0.02 && (
                  <g transform={`translate(0 ${40}) scale(${signK}) rotate(${Math.sin(f / 9) * 4})`}>
                    <rect x={-1.5} y={0} width={3} height={34} fill={CP.cream} />
                    <rect x={-150} y={32} width={300} height={86} fill={CP.white} filter="url(#tornS)" />
                    <text x={0} y={92} textAnchor="middle" fontFamily="Caveat" fontSize={46} fill={CP.ink}>{s.sign ?? "home sweet home"}</text>
                  </g>
                )}
              </g>
            </g>
          )}
          {Milo(f > spiderAt + 10 ? 0.7 : 0.2)}
          {s.note && <CNote text={s.note} x={330} y={770} rot={-4} size={60} at={noteAt} />}
        </svg>
        <CTitle text={s.line} accent={s.accent} y={262} />
      </AbsoluteFill>
    );
  }
  // tomorrow: the calendar keeps flipping to TOMORROW, the plant grows over the folder
  const flips = s.flips ?? [20, 44, 68], growAt = s.growAt ?? 50;
  const grow = cease(f, growAt, growAt + 50);
  const leaves: [number, number, number, number][] = [[-250, -70, 30, 0.02], [-210, -150, -30, 0.1], [-150, -220, 20, 0.2], [-90, -270, -40, 0.3], [-20, -250, 35, 0.4], [50, -280, -20, 0.5],
    [110, -230, 40, 0.6], [150, -150, -35, 0.68], [90, -120, 20, 0.76], [10, -150, -25, 0.84], [-70, -110, 30, 0.9], [170, -60, -15, 0.96]];
  return (
    <AbsoluteFill>
      {flips.map((a, k) => <Sfx key={k} name="toss" at={a} vol={0.45} />)}
      <Sfx name="cine/toing" at={growAt + 46} vol={0.45} />
      <ShelfWall y={SH} />
      <svg viewBox="0 0 1080 1920" style={{ position: "absolute", inset: 0 }}>
        <PFolder x={FX} y={SH} k={1.2} dust={1} />
        {/* the pot at the end of the shelf and its vine creeping over the folder */}
        <path d={`M${FX + 300} ${SH - 80} q -60 -150 -250 -190 q -160 -30 -300 60`} fill="none" stroke={SOFA.leaf} strokeWidth={12} strokeLinecap="round" strokeDasharray={900} strokeDashoffset={900 * (1 - grow)} />
        <path d={`M${FX + 240} ${SH} l 20 -96 h 110 l 20 96 z`} fill={SOFA.pot} filter="url(#torn)" />
        {leaves.map(([dx, dy, r, at], k) => { const q = spring({ frame: f - growAt - at * 50, fps, config: { damping: 9, mass: 0.5 } }); if (q < 0.02) return null;
          return <g key={k} transform={`translate(${FX + 40 + dx} ${SH + dy}) rotate(${r}) scale(${q})`}><ellipse cx={0} cy={0} rx={62} ry={30} fill={k % 2 ? SOFA.leaf2 : SOFA.leaf} filter="url(#tornS)" /></g>; })}
        {/* the tear-off calendar: every page says TOMORROW */}
        <g transform="translate(250 730)">
          <rect x={-140} y={-150} width={280} height={300} fill={CP.white} filter="url(#torn)" />
          <rect x={-140} y={-150} width={280} height={64} fill={CP.red} />
          <text x={0} y={-104} textAnchor="middle" fontFamily="ArchivoBlack" fontSize={34} fill={CP.cream}>I'LL DO ONE</text>
          <text x={0} y={36} textAnchor="middle" fontFamily="ArchivoBlack" fontSize={40} fill={CP.ink}>TOMORROW</text>
          <text x={0} y={104} textAnchor="middle" fontFamily="Caveat" fontSize={46} fill={CP.ink}>{`(day ${22 + flips.filter((a) => f >= a + 8).length})`}</text>
          {flips.map((a, k) => { const t = interpolate(f, [a, a + 16], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" }); if (t <= 0 || t >= 1) return null;
            return <g key={k} transform={`translate(${t * 260} ${t * t * 520}) rotate(${t * 70})`} opacity={1 - t * 0.3}><rect x={-140} y={-86} width={280} height={236} fill={CP.cream} filter="url(#tornS)" /><text x={0} y={36} textAnchor="middle" fontFamily="ArchivoBlack" fontSize={40} fill={CP.ink}>TOMORROW</text></g>; })}
        </g>
        {Milo(0.3 + 0.7 * grow)}
      </svg>
      <CTitle text={s.line} accent={s.accent} y={262} />
    </AbsoluteFill>
  );
};

// ---------- scroll: the notice says ninety seconds, the speech is three minutes, cut-paper collage (2026-11-29) ----------
/** Milo's favourite speech is a paper scroll. Four beats: "hook" (he holds it up, it drops to the floor and rolls
 *  away, the hook card from frame 0, the tote already tipped over), "unroll" (the hallway slides by, the roll
 *  keeps going with his scarf wound into it, a time flag pops up at every half minute, the ninety second one in
 *  red), "notice" (the audition notice on the wall, the fat roll with its length slapped on it, the scarf pulled
 *  tight), "page" (after the app: the scroll snaps back to one page with its real length on a tag).
 *  All new torn paper pieces: the scroll, the roll, the hallway doors, the time flags, the notice. */
type Scroll = { type: "scroll"; beat: "hook" | "unroll" | "notice" | "page"; seconds: number; line: string; accent?: string;
  hook?: string[]; red?: number[]; /** what the scroll is, two short lines */ label?: [string, string];
  /** unroll: the time flags, and which one the notice stops at */ marks?: string[]; stop?: number; stopNote?: string;
  /** notice: its lines (the last one is the limit, in red), the length slapped on the roll */ notice?: string[]; tag?: string; tagAt?: number; ringAt?: number;
  /** page: the real length of the piece he found */ len?: string; name?: string; snapAt?: number; lenAt?: number };
const SCR = { wall: "#2c5a52", hall: "#3d3a5c", floor: "#8a4b2f", door: "#2a2030", doorTrim: "#d9cbb0", paper: "#fbf7ee", rule: "#b9ad96", skirt: "#e6d9bf" };
const SCR_FL = 1180;
/** The end of the scroll, still rolled: a paper disc with its spiral, turning as it goes. (x, y = its middle) */
const PRoll: React.FC<{ x: number; y: number; r: number; turn?: number }> = ({ x, y, r, turn = 0 }) => (
  <g transform={`translate(${x} ${y})`}>
    <circle r={r} fill={SCR.paper} filter="url(#torn)" />
    <g transform={`rotate(${turn})`}>
      <circle r={r * 0.68} fill={SCR.rule} opacity={0.55} /><circle r={r * 0.5} fill={SCR.paper} />
      <circle r={r * 0.3} fill={SCR.rule} opacity={0.55} /><circle r={r * 0.14} fill={SCR.paper} />
      <rect x={-3} y={-r * 0.95} width={6} height={r * 0.5} fill={SCR.rule} />
    </g>
  </g>
);
/** The scroll lying along the floor from x1 to x2: a long cream band with the lines of the speech across it. */
const PBand: React.FC<{ x1: number; x2: number; y: number; h?: number; shift?: number }> = ({ x1, x2, y, h = 112, shift = 0 }) => {
  if (x2 - x1 < 6) return null;
  const ticks: React.ReactNode[] = [];
  for (let x = x1 + 22 - (((shift % 26) + 26) % 26); x < x2 - 14; x += 26) { const k = Math.round((x + shift) / 26); if (x > x1 + 8) ticks.push(<rect key={k} x={x} y={y + 16 + (k % 5 === 0 ? 14 : 0)} width={6} height={h - 34 - ((k * 7) % 4) * 10} fill={SCR.rule} opacity={k % 9 === 0 ? 0 : 0.75} />); }
  return <g><rect x={x1} y={y} width={x2 - x1} height={h} fill={SCR.paper} filter="url(#torn)" />{ticks}</g>;
};
const ScrollScene: React.FC<{ s: Scroll }> = ({ s }) => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  const N = Math.round(s.seconds * fps);
  const BY = SCR_FL + 44; // top of the band on the floor
  const Room: React.FC<{ wall?: string }> = ({ wall = SCR.wall }) => (
    <g>
      <rect width={1080} height={1920} fill={wall} filter="url(#fibre)" />
      <rect x={-30} y={SCR_FL} width={1140} height={820} fill={SCR.floor} filter="url(#torn)" />
      <rect x={-30} y={SCR_FL - 26} width={1140} height={30} fill={SCR.skirt} filter="url(#tornS)" />
    </g>
  );
  if (s.beat === "hook") {
    const lf = f - PREROLL, MX = 300, MS = 0.86, MY = SCR_FL + 10;
    const barY = MY - 216 * MS, x1 = MX - 132 * MS, x2 = MX + 150 * MS;
    const roll = cease(lf, 10, Math.max(40, N - 8));
    const rx = x2 + 40 + roll * (1240 - x2);
    return (
      <AbsoluteFill>
        <Sfx name="cine/plink" at={PREROLL + 3} vol={0.45} />
        <Sfx name="slide" at={PREROLL + 10} vol={0.5} />
        <svg viewBox="0 0 1080 1920" style={{ position: "absolute", inset: 0 }}>
          <Room />
          {/* the tote, tipped over behind him, scripts sliding out */}
          <g transform="rotate(-80 92 1130)"><rect x={40} y={1070} width={130} height={140} fill={CP.kraft} filter="url(#torn)" /></g>
          <rect x={18} y={SCR_FL + 6} width={96} height={70} fill={CP.white} filter="url(#tornS)" transform={`rotate(12 66 ${SCR_FL + 40})`} />
          <rect x={-20} y={SCR_FL + 56} width={90} height={66} fill={CP.cream} filter="url(#tornS)" transform={`rotate(-9 25 ${SCR_FL + 90})`} />
          <CMilo x={MX} y={MY} s={MS} tote={false} talk={lf > 4 && lf < N - 20 ? 0.4 + 0.4 * Math.abs(Math.sin(f / 2.4)) : 0} />
          {/* the scroll: a sheet hanging from his hands to the floor, then away along it */}
          <rect x={x1} y={barY} width={x2 - x1} height={BY + 112 - barY} fill={SCR.paper} filter="url(#torn)" />
          {Array.from({ length: 5 }).map((_, k) => <rect key={k} x={x1 + 26} y={barY + 150 + k * 24} width={(x2 - x1 - 52) * (k === 4 ? 0.6 : 1)} height={6} fill={SCR.rule} opacity={0.75} />)}
          {s.label && (<>
            <text x={(x1 + x2) / 2} y={barY + 74} textAnchor="middle" fontFamily="ArchivoBlack" fontSize={40} fill={CP.ink}>{s.label[0].toUpperCase()}</text>
            <text x={(x1 + x2) / 2} y={barY + 122} textAnchor="middle" fontFamily="Caveat" fontSize={42} fill={CP.red}>{s.label[1]}</text></>)}
          <PBand x1={x2 - 8} x2={Math.min(1120, rx)} y={BY} />
          <rect x={x1 - 14} y={barY - 18} width={x2 - x1 + 28} height={38} rx={19} fill={SCR.skirt} filter="url(#tornS)" />
          <circle cx={x1 + 4} cy={barY} r={19} fill={CP.skin} filter="url(#tornS)" /><circle cx={x2 - 4} cy={barY} r={19} fill={CP.skin} filter="url(#tornS)" />
          <PRoll x={rx} y={BY + 50} r={66} turn={roll * 900} />
        </svg>
        <CHook lines={s.hook ?? [s.line]} red={s.red} />
      </AbsoluteFill>
    );
  }
  if (s.beat === "unroll") {
    const SPEED = 11, pan = f * SPEED, RX = 800, MXu = 150, MSu = 0.72, MYu = SCR_FL + 12;
    const marks = s.marks ?? [], stop = s.stop ?? -1;
    const at = (k: number) => Math.round(N * (0.1 + 0.8 * (k / Math.max(1, marks.length - 1))));
    const hop = -Math.abs(Math.sin(f / 3.2)) * 16;
    const nx = MXu + 34 * MSu, ny = MYu + hop - 396 * MSu;
    return (
      <AbsoluteFill>
        {marks.map((_, k) => <Sfx key={k} name={k === stop ? "thud" : "pop"} at={at(k)} vol={k === stop ? 0.55 : 0.4} />)}
        <svg viewBox="0 0 1080 1920" style={{ position: "absolute", inset: 0 }}>
          <Room wall={SCR.hall} />
          {/* the hallway going by: doors with their numbers, a neighbour looking out, a pot plant */}
          {Array.from({ length: 6 }).map((_, k) => { const x = 620 + k * 700 - pan; if (x < -340 || x > 1120) return null;
            return (<g key={k}>
              <rect x={x - 16} y={606} width={312} height={SCR_FL - 606} fill={SCR.doorTrim} filter="url(#torn)" />
              <rect x={x} y={622} width={280} height={SCR_FL - 622} fill={k % 3 === 1 ? "#17110d" : SCR.door} />
              {k % 3 !== 1 && <circle cx={x + 236} cy={920} r={13} fill={CP.mustard} />}
              <rect x={x + 96} y={670} width={88} height={56} fill={CP.cream} filter="url(#tornS)" />
              <text x={x + 140} y={712} textAnchor="middle" fontFamily="ArchivoBlack" fontSize={36} fill={CP.ink}>{`${2 + Math.floor(k / 3)}${"ABC"[k % 3]}`}</text>
              {k % 3 === 1 && <CPerson x={x + 140} y={SCR_FL - 2} s={0.84} outfit="trousers" top={CP.red} hair={CP.hair2} hairStyle="curly" skin={CP.skin3} arms="hip" seed={k} />}
            </g>); })}
          {[0, 1].map((k) => { const x = 1180 + k * 1400 - pan; if (x < -200 || x > 1200) return null;
            return <g key={k}><ellipse cx={x} cy={970} rx={46} ry={110} fill={CP.green} filter="url(#torn)" transform={`rotate(-14 ${x} 1060)`} /><ellipse cx={x + 40} cy={990} rx={40} ry={96} fill="#3f7d4e" filter="url(#torn)" transform={`rotate(16 ${x} 1060)`} />
              <path d={`M${x - 50} 1060 h 100 l -16 ${SCR_FL - 1060} h -68 z`} fill={CP.rust} filter="url(#torn)" /></g>; })}
          <PBand x1={-40} x2={RX} y={BY} shift={pan} />
          {/* a flag at every half minute, planted as the roll passes; the notice stops at the red one */}
          {marks.map((m, k) => { const a = at(k); if (f < a) return null; const x = RX - 30 - (f - a) * SPEED; if (x < -200) return null;
            const q = spring({ frame: f - a, fps, config: { damping: 9, mass: 0.5 } }), red = k === stop;
            return (<g key={k} transform={`translate(${x} ${BY + 16}) scale(${q}) rotate(${red ? -5 : 4})`}>
              <rect x={-4} y={-150} width={8} height={156} fill={CP.ink} />
              <rect x={-2} y={red ? -300 : -214} width={red ? 330 : 170} height={red ? 172 : 86} fill={red ? CP.red : CP.white} filter="url(#tornS)" />
              <text x={red ? 163 : 83} y={red ? -212 : -154} textAnchor="middle" fontFamily="ArchivoBlack" fontSize={red ? 76 : 50} fill={red ? CP.cream : CP.ink}>{m}</text>
              {red && s.stopNote && <text x={163} y={-152} textAnchor="middle" fontFamily="Caveat" fontSize={44} fill={CP.cream}>{s.stopNote}</text>}
            </g>); })}
          {/* Milo towed along by his scarf, which is wound into the roll */}
          <path d={`M${nx} ${ny - 12} L ${RX - 20} ${BY + 6} l 10 28 L ${nx} ${ny + 26} Z`} fill={CP.mustard} filter="url(#tornS)" />
          <g transform={`translate(0 ${hop}) rotate(9 ${MXu} ${MYu})`}><CMilo x={MXu} y={MYu} s={MSu} tote={false} panic={0.85} talk={0.5 + 0.5 * Math.abs(Math.sin(f / 2.6))} /></g>
          <PRoll x={RX} y={BY + 50} r={62} turn={f * 11} />
        </svg>
        <CTitle text={s.line} accent={s.accent} y={262} />
      </AbsoluteFill>
    );
  }
  if (s.beat === "notice") {
    const ringAt = s.ringAt ?? Math.round(N * 0.3), tagAt = s.tagAt ?? Math.round(N * 0.62);
    const nt = s.notice ?? ["AUDITIONS", "90 SECONDS"];
    const ring = cease(f, ringAt, ringAt + 9);
    const tq = spring({ frame: f - tagAt, fps, config: { damping: 10, mass: 0.6, stiffness: 160 } });
    const hit = f >= tagAt ? Math.sin((f - tagAt) * 1.7) * 9 * Math.max(0, 1 - (f - tagAt) / 14) : 0;
    const MXn = 236, MYn = 1322, MSn = 0.8, RXn = 690, RYn = 1128, tug = f >= tagAt ? Math.sin((f - tagAt) / 4) * 8 : 0;
    const nx = MXn + tug + 34 * MSn, ny = MYn - 396 * MSn;
    return (
      <AbsoluteFill>
        <Sfx name="pop" at={ringAt} vol={0.5} />
        <Sfx name="cine/impact" at={tagAt} vol={0.5} />
        <Sfx name="cine/toing" at={tagAt + 9} vol={0.45} />
        <svg viewBox="0 0 1080 1920" style={{ position: "absolute", inset: 0 }}>
          <rect width={1080} height={1920} fill={SCR.wall} filter="url(#fibre)" />
          <rect x={-30} y={1290} width={1140} height={680} fill={SCR.floor} filter="url(#torn)" />
          {/* the notice, pinned */}
          <g transform="translate(0 -270) rotate(-2 540 800)">
            <rect x={130} y={560} width={820} height={130 + nt.length * 104} fill={CP.white} filter="url(#torn)" />
            {nt.map((l, k) => { const last = k === nt.length - 1;
              return <text key={k} x={540} y={682 + k * 104 + (last ? 16 : 0)} textAnchor="middle" fontFamily="ArchivoBlack" fontSize={last ? 76 : k === 0 ? 46 : 60} fill={last ? CP.red : CP.ink}>{l.toUpperCase()}</text>; })}
            <rect x={540 - 330 * ring} y={720 + (nt.length - 1) * 104} width={660 * ring} height={12} rx={6} fill={CP.red} />
            <circle cx={540} cy={578} r={22} fill={CP.red} filter="url(#tornS)" />
          </g>
          {/* the scarf, pulled tight into the roll */}
          <path d={`M${nx} ${ny - 10} L ${RXn - 60} ${RYn - 30} l 6 34 L ${nx} ${ny + 28} Z`} fill={CP.mustard} filter="url(#tornS)" />
          <CMilo x={MXn + tug} y={MYn} s={MSn} tote={false} panic={f >= tagAt ? 1 : 0.45} talk={f < ringAt + 20 ? 0.4 + 0.4 * Math.abs(Math.sin(f / 2.5)) : 0} />
          <g transform={`translate(0 ${hit})`}>
            <PBand x1={-40} x2={RXn - 90} y={RYn + 66} h={90} />
            <PRoll x={RXn} y={RYn} r={150} turn={-18 + Math.sin(f / 16) * 3} />
            {s.label && <g transform={`translate(${RXn + 60} ${RYn - 214}) rotate(3)`}><rect x={-200} y={-46} width={400} height={74} fill={CP.white} filter="url(#tornS)" /><text x={0} y={8} textAnchor="middle" fontFamily="Caveat" fontSize={50} fill={CP.ink}>{`${s.label[0]}, ${s.label[1]}`}</text></g>}
            {f >= tagAt && s.tag && (
              <g transform={`translate(${RXn + 20} ${RYn - 30}) rotate(-7) scale(${2.4 - 1.4 * Math.min(1, tq)})`} opacity={Math.min(1, tq * 2)}>
                <rect x={-150} y={-76} width={300} height={152} fill={CP.red} filter="url(#torn)" />
                <text x={0} y={36} textAnchor="middle" fontFamily="ArchivoBlack" fontSize={104} fill={CP.cream}>{s.tag}</text>
              </g>)}
          </g>
        </svg>
        
      </AbsoluteFill>
    );
  }
  // page: the scroll snaps back into one page
  const snapAt = s.snapAt ?? 2, lenAt = s.lenAt ?? snapAt + 12;
  const k = cease(f, snapAt, snapAt + 9), MXp = 430, MSp = 0.98, MYp = SCR_FL + 10;
  const px = MXp - 150, py = MYp - 330 * MSp, pq = spring({ frame: f - lenAt, fps, config: { damping: 9, mass: 0.5 } });
  return (
    <AbsoluteFill>
      <Sfx name="cine/toing" at={snapAt} vol={0.5} />
      <Sfx name="pop" at={lenAt} vol={0.5} />
      <svg viewBox="0 0 1080 1920" style={{ position: "absolute", inset: 0 }}>
        <Room />
        <CMilo x={MXp} y={MYp} s={MSp} tote={false} talk={0.3 + 0.3 * Math.abs(Math.sin(f / 2.6))} />
        {k < 1 && <><rect x={px + 6} y={py + 240} width={214} height={(1 - k) * (BY + 112 - py - 240)} fill={SCR.paper} filter="url(#torn)" /><PBand x1={px + 200} x2={px + 200 + (1 - k) * 980} y={BY + (1 - k) * 0 - k * (BY - py - 200)} /></>}
        <g transform={`rotate(${-5 + (1 - k) * 4} ${px + 110} ${py + 140})`}>
          <rect x={px} y={py} width={220} height={282} fill={SCR.paper} filter="url(#torn)" />
          {s.name && <text x={px + 110} y={py + 52} textAnchor="middle" fontFamily="Caveat" fontSize={36} fill={CP.red}>{s.name}</text>}
          {Array.from({ length: 7 }).map((_, j) => <rect key={j} x={px + 24} y={py + 80 + j * 26} width={172 * (j === 6 ? 0.55 : 1)} height={6} fill={SCR.rule} opacity={0.8} />)}
          <circle cx={px + 26} cy={py + 268} r={19} fill={CP.skin} filter="url(#tornS)" /><circle cx={px + 196} cy={py + 268} r={19} fill={CP.skin} filter="url(#tornS)" />
        </g>
        {s.len && pq > 0.02 && (
          <g transform={`translate(${px + 330} ${py - 20}) rotate(6) scale(${pq})`}>
            <rect x={-120} y={-64} width={240} height={128} fill={CP.green} filter="url(#torn)" />
            <text x={0} y={30} textAnchor="middle" fontFamily="ArchivoBlack" fontSize={84} fill={CP.cream}>{s.len}</text>
          </g>)}
      </svg>
      <CTitle text={s.line} accent={s.accent} y={262} />
    </AbsoluteFill>
  );
};

// ---------- piano: sixteen bars and no monologue, cut-paper collage (2026-11-30) ----------
/** Milo at a musical audition. Three beats: "hook" (the notice pinned on the wall asks for sixteen bars AND a one
 *  minute monologue, the hook card from frame 0), "tote" (he tips the tote out: sheet music fountains across the
 *  floor, a counter runs up to forty, not one speech), "avalanche" (the pile of songs slides off the rehearsal
 *  piano and buries his scarf). All new torn paper pieces: the upright piano, the sheets of music, the notice. */
type Piano = { type: "piano"; beat: "hook" | "tote" | "avalanche"; seconds: number; line: string; accent?: string;
  hook?: string[]; red?: number[]; /** hook: the notice, last line in red */ notice?: string[]; ringAt?: number;
  /** tote: how many songs, the word under the number, and the scrap that lands after */ count?: number; unit?: string; scrap?: string; scrapAt?: number;
  /** avalanche: when the pile goes, and the scrap after it lands */ slideAt?: number; note?: string };
const PNO = { wall: "#7a2f4b", wall2: "#23505c", wall3: "#3b3566", floor: "#c9923f", skirt: "#f0e2c4", wood: "#3f241b", woodHi: "#65392a", rule: "#9a8f78" };
const PNO_FL = 1200;
const prand = (k: number, m: number) => { const v = Math.sin(k * 127.1 + m * 311.7) * 43758.5453; return v - Math.floor(v); };
/** One sheet of music: a white page, three staves, a few notes. (x, y) = its middle. */
const PSheet: React.FC<{ x: number; y: number; rot?: number; s?: number; k?: number }> = ({ x, y, rot = 0, s = 1, k = 0 }) => (
  <g transform={`translate(${x} ${y}) rotate(${rot}) scale(${s})`}>
    <rect x={-62} y={-80} width={124} height={160} fill={k % 3 === 1 ? CP.cream : CP.white} filter="url(#tornS)" />
    {[0, 1, 2].map((b) => (<g key={b}>
      {[0, 1, 2, 3, 4].map((l) => <rect key={l} x={-48} y={-58 + b * 46 + l * 6} width={96} height={2} fill={PNO.rule} />)}
      {[0, 1, 2].map((n) => { const nx = -34 + n * 30 + ((b * 7 + k * 3) % 9), ny = -34 + b * 46 - ((n * 5 + b * 3 + k) % 4) * 6;
        return <g key={n}><ellipse cx={nx} cy={ny} rx={7} ry={5} fill={CP.ink} transform={`rotate(-18 ${nx} ${ny})`} /><rect x={nx + 5} y={ny - 26} width={2.5} height={26} fill={CP.ink} /></g>; })}
    </g>))}
  </g>
);
/** The rehearsal room upright. (x, y) = bottom left corner on the floor, w wide. */
const PUpright: React.FC<{ x: number; y: number; w?: number }> = ({ x, y, w = 430 }) => (
  <g>
    <rect x={x} y={y - 440} width={w} height={440} fill={PNO.wood} filter="url(#torn)" />
    <rect x={x - 18} y={y - 464} width={w + 36} height={36} fill={PNO.woodHi} filter="url(#tornS)" />
    <rect x={x + 70} y={y - 400} width={w - 140} height={120} fill={PNO.woodHi} filter="url(#tornS)" />
    <rect x={x - 26} y={y - 250} width={w + 52} height={70} fill={PNO.woodHi} filter="url(#torn)" />
    <rect x={x - 12} y={y - 242} width={w + 24} height={36} fill={CP.white} />
    {Array.from({ length: Math.floor((w + 24) / 26) }).map((_, k) => <rect key={`l${k}`} x={x - 12 + k * 26} y={y - 242} width={2} height={36} fill={PNO.rule} />)}
    {Array.from({ length: Math.floor((w + 24) / 26) - 1 }).map((_, k) => (k % 7 === 2 || k % 7 === 6) ? null : <rect key={`b${k}`} x={x + 6 + k * 26} y={y - 242} width={15} height={22} fill={CP.ink} />)}
    <rect x={x + w / 2 - 44} y={y - 30} width={30} height={14} rx={6} fill={CP.mustard} /><rect x={x + w / 2 + 14} y={y - 30} width={30} height={14} rx={6} fill={CP.mustard} />
  </g>
);
const PianoScene: React.FC<{ s: Piano }> = ({ s }) => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  const N = Math.round(s.seconds * fps);
  const Room: React.FC<{ wall: string }> = ({ wall }) => (
    <g>
      <rect width={1080} height={1920} fill={wall} filter="url(#fibre)" />
      <rect x={-30} y={PNO_FL} width={1140} height={800} fill={PNO.floor} filter="url(#torn)" />
      <rect x={-30} y={PNO_FL - 26} width={1140} height={30} fill={PNO.skirt} filter="url(#tornS)" />
    </g>
  );
  if (s.beat === "hook") {
    const lf = f - PREROLL, nt = s.notice ?? ["Musical auditions", "16 bars", "and a one minute", "monologue"];
    const ringAt = PREROLL + (s.ringAt ?? Math.round((N - PREROLL) * 0.5)), ring = cease(f, ringAt, ringAt + 9);
    const NX = 432, NW = 490, NY = 700, sizes = [31, 84, 33, 60], ys = [66, 158, 214, 290];
    return (
      <AbsoluteFill>
        <Sfx name="cine/plink" at={PREROLL + 3} vol={0.45} />
        <Sfx name="pop" at={ringAt} vol={0.5} />
        <svg viewBox="0 0 1080 1920" style={{ position: "absolute", inset: 0 }}>
          <Room wall={PNO.wall} />
          {/* a strip of the piano at the edge of the room, a few songs already on it */}
          <PUpright x={690} y={PNO_FL + 6} w={470} />
          <PSheet x={800} y={PNO_FL - 500} rot={-7} k={1} /><PSheet x={880} y={PNO_FL - 512} rot={5} k={2} />
          {/* the audition notice, pinned */}
          <g transform={`rotate(2 ${NX + NW / 2} ${NY + 170})`}>
            <rect x={NX} y={NY} width={NW} height={340} fill={CP.white} filter="url(#torn)" />
            {nt.slice(0, 4).map((l, k) => <text key={k} x={NX + NW / 2} y={NY + ys[k]} textAnchor="middle" fontFamily="ArchivoBlack" fontSize={sizes[k]} fill={k === 3 ? CP.red : CP.ink}>{l.toUpperCase()}</text>)}
            <rect x={NX + NW / 2 - 215 * ring} y={NY + 304} width={430 * ring} height={11} rx={5} fill={CP.red} />
            <circle cx={NX + NW / 2} cy={NY + 16} r={20} fill={CP.mustard} filter="url(#tornS)" />
          </g>
          <CMilo x={176} y={PNO_FL + 24} s={0.84} panic={f >= ringAt ? 0.8 : 0.15} talk={lf > 4 && lf < N - PREROLL - 6 ? 0.4 + 0.4 * Math.abs(Math.sin(f / 2.4)) : 0} />
        </svg>
        <CHook lines={s.hook ?? [s.line]} red={s.red} />
      </AbsoluteFill>
    );
  }
  if (s.beat === "tote") {
    const total = s.count ?? 40, SH = 24, T0 = 5, GAP = Math.max(1.4, (N * 0.62 - T0) / SH), FLY = 15;
    const TX = 610, TY = PNO_FL + 44; // the tote, on its side, mouth to the right
    const prog = Math.min(1, Math.max(0, (f - T0) / (SH * GAP)));
    const shown = Math.round(total * cease(f, T0, T0 + SH * GAP));
    const scrapAt = s.scrapAt ?? Math.round(T0 + SH * GAP + 6);
    const cq = spring({ frame: f - T0, fps, config: { damping: 10, mass: 0.6 } });
    const bump = shown >= total ? spring({ frame: f - Math.round(T0 + SH * GAP), fps, config: { damping: 7, mass: 0.5 } }) : 0;
    return (
      <AbsoluteFill>
        <Sfx name="slide" at={T0} vol={0.45} />
        {Array.from({ length: 6 }).map((_, k) => <Sfx key={k} name="pop" at={Math.round(T0 + FLY + k * GAP * 4)} vol={0.3} />)}
        <Sfx name="thud" at={Math.round(T0 + SH * GAP)} vol={0.5} />
        <svg viewBox="0 0 1080 1920" style={{ position: "absolute", inset: 0 }}>
          <Room wall={PNO.wall2} />
          <CMilo x={200} y={PNO_FL + 20} s={0.8} tote={false} panic={0.35 + prog * 0.6} talk={0.35 + 0.4 * Math.abs(Math.sin(f / 2.5))} />
          {/* the songs, landed and landing */}
          {Array.from({ length: SH }).map((_, k) => { const a = T0 + k * GAP; if (f < a) return null;
            const t = Math.min(1, (f - a) / FLY), e = 1 - (1 - t) * (1 - t);
            const lx = 130 + prand(k, 1) * 760, ly = PNO_FL + 70 + prand(k, 2) * 230, r1 = (prand(k, 3) - 0.5) * 70;
            const x = TX + (lx - TX) * e, y = TY - 60 + (ly - TY + 60) * e - Math.sin(Math.PI * t) * (260 + prand(k, 4) * 280);
            return <PSheet key={k} x={x} y={y} rot={r1 + (1 - t) * 240 * (k % 2 ? 1 : -1)} s={0.86 + prand(k, 5) * 0.3} k={k} />; })}
          {/* the tote tipped over, still pouring */}
          <g transform={`rotate(${-74 + Math.sin(f / 2) * (prog < 1 ? 3 : 0)} ${TX} ${TY})`}>
            <rect x={TX - 78} y={TY - 180} width={156} height={180} fill={CP.kraft} filter="url(#torn)" />
            <rect x={TX - 52} y={TY - 232} width={14} height={62} fill={CP.kraft} /><rect x={TX + 38} y={TY - 232} width={14} height={62} fill={CP.kraft} />
          </g>
          {/* the count */}
          <g transform={`translate(700 790) rotate(-5) scale(${cq * (1 + bump * 0.12)})`}>
            <rect x={-190} y={-124} width={380} height={236} fill={CP.red} filter="url(#torn)" />
            <text x={0} y={18} textAnchor="middle" fontFamily="ArchivoBlack" fontSize={150} fill={CP.cream}>{shown}</text>
            <text x={0} y={82} textAnchor="middle" fontFamily="ArchivoBlack" fontSize={46} fill={CP.cream}>{(s.unit ?? "songs").toUpperCase()}</text>
          </g>
          {s.scrap && <CNote text={s.scrap} x={700} y={1010} rot={-4} size={58} at={scrapAt} />}
        </svg>
        <CTitle text={s.line} accent={s.accent} y={262} />
      </AbsoluteFill>
    );
  }
  // avalanche: the pile slides off the piano and buries his scarf
  const slideAt = s.slideAt ?? Math.round(N * 0.28), PX = 520, PW = 430, SH = 16, hitAt = slideAt + 15;
  const lean = cease(f, slideAt - 8, slideAt), tug = cease(f, hitAt, hitAt + 6);
  const MX = 214, MY = PNO_FL + 22, MS = 0.8;
  const wob = f >= hitAt ? Math.sin((f - hitAt) / 3.4) * 2.5 : 0;
  const nx = MX + 34 * MS + tug * 54, ny = MY - 396 * MS + tug * 46;
  return (
    <AbsoluteFill>
      <Sfx name="slide" at={slideAt} vol={0.55} />
      <Sfx name="thud" at={hitAt} vol={0.6} />
      <Sfx name="cine/toing" at={hitAt + 8} vol={0.45} />
      <svg viewBox="0 0 1080 1920" style={{ position: "absolute", inset: 0 }}>
        <Room wall={PNO.wall3} />
        <PUpright x={PX} y={PNO_FL + 6} w={PW} />
        {/* the scarf: its tail runs along the floor to the piano, and goes tight when the pile lands */}
        <path d={`M${nx} ${ny} L ${MX + 96 + tug * 60} ${PNO_FL + 52 - tug * 150} L ${PX - 60 - tug * 40} ${PNO_FL + 62 + tug * 20}`} fill="none" stroke={CP.mustard} strokeWidth={34} strokeLinejoin="round" strokeLinecap="round" filter="url(#tornS)" />
        <g transform={`rotate(${tug * 15 + wob} ${MX} ${MY})`}><CMilo x={MX} y={MY} s={MS} tote={false} panic={f >= slideAt ? 1 : 0.3} talk={0.35 + 0.4 * Math.abs(Math.sin(f / 2.5))} /></g>
        {/* forty songs on the lid, then on the scarf */}
        {Array.from({ length: SH }).map((_, k) => { const a = slideAt + k * 0.9, t = Math.min(1, Math.max(0, (f - a) / 14)), e = t * t;
          const sx = PX + 60 + (k % 8) * 44 + lean * -20, sy = PNO_FL - 478 - Math.floor(k / 8) * 22 - (k % 3) * 5, sr = (prand(k, 6) - 0.5) * 16 - lean * 10;
          const lx = 340 + prand(k, 7) * 330, ly = PNO_FL + 44 + prand(k, 8) * 150, lr = (prand(k, 9) - 0.5) * 90;
          const x = sx + (lx - sx) * (1 - (1 - t) * (1 - t)), y = sy + (ly - sy) * e;
          return <PSheet key={k} x={x} y={y} rot={sr + (lr - sr) * t - Math.sin(Math.PI * t) * 120} s={1.04} k={k} />; })}
        {s.note && <CNote text={s.note} x={640} y={640} rot={3} size={58} at={hitAt + 6} />}
      </svg>
      <CTitle text={s.line} accent={s.accent} y={262} />
    </AbsoluteFill>
  );
};

// ---------- tier: the stage door tier list, cut-paper collage (2026-12-01) ----------
/** Milo ranks every monologue he hears at the stage door on a paper S to F board. Four beats: "hook" (the empty
 *  board, the hook card from frame 0), "door" (the callback line in the rain, his scarf shut in the stage door, the
 *  actors ahead muttering), "cards" (a paper card slams onto the board for each famous piece he hears), "top" (the
 *  find from Ghost Light lands in S with a big hit). All new torn paper pieces: the tier board, the cards, the stage
 *  door, the rain. Rankings are Milo's taste, never a claim about casting. */
type TierCard = { name: string; play: string; tier: string; said?: string; note?: string; at?: number; /** cards: frame the muttering starts; a tally that ticks up before the slam */ say?: number; count?: number };
type Tier = { type: "tier"; beat: "hook" | "door" | "cards" | "top"; seconds: number; line: string; accent?: string;
  hook?: string[]; red?: number[]; /** door: what the line mutters */ mutters?: string[];
  /** cards: one per slam; top: the ones already ranked */ cards?: TierCard[];
  /** top: the find, its length tag, a line of it (public domain only), when it lands */ find?: TierCard & { len?: string }; quote?: string[]; hitAt?: number };
const TIERS = ["S", "A", "B", "C", "D", "F"];
const TCOL: Record<string, string> = { S: "#c8361b", A: "#d9742a", B: "#e2a72a", C: "#5f8f5a", D: "#2f7d86", F: "#5b5470" };
const TR = { back: "#161d20", strip: "#27383a", wall: "#3d2a4d", wall2: "#22454a", floor: "#c9923f", brick: "#6a2f2a", brickHi: "#7d3a31", pave: "#2a313c", puddle: "#3c4a5c", door: "#2f6b4f", doorDark: "#1f4a37", rain: "#cfe3ea" };
/** One ranked card: the character in Archivo Black, the play in handwriting. Centred on (0, 0). */
const TCardPiece: React.FC<{ c: TierCard; w: number; h: number; fill?: string }> = ({ c, w, h, fill = CP.cream }) => (
  <g>
    <rect x={-w / 2} y={-h / 2} width={w} height={h} fill={fill} filter="url(#torn)" />
    <text x={0} y={-2} textAnchor="middle" fontFamily="ArchivoBlack" fontSize={Math.min(40, Math.floor((w - 28) / (c.name.length * 0.74)))} fill={CP.ink}>{c.name.toUpperCase()}</text>
    <text x={0} y={h / 2 - 14} textAnchor="middle" fontFamily="Caveat" fontSize={30} fill={CP.red}>{c.play}</text>
  </g>
);
/** The board: six torn rows, S to F, each with its coloured letter. `placed` cards sit in their rows; a card with
 *  `at` slams in at that frame (from big, with a shake). (x, y) = top left; w wide, rows rowH tall. */
const TBoard: React.FC<{ x: number; y: number; w: number; rowH: number; placed?: TierCard[]; wave?: boolean; glow?: number }> = ({ x, y, w, rowH, placed = [], wave, glow = 1e9 }) => {
  const f = useCurrentFrame();
  const LW = 112, cw = 236, ch = rowH - 30;
  let shake = 0; placed.forEach((c) => { if (c.at !== undefined && f >= c.at && f < c.at + 8) shake = Math.sin((f - c.at) * 2.4) * (8 - (f - c.at)) * 1.6; });
  const inRow: Record<string, number> = {};
  return (
    <g transform={`translate(${shake} ${shake * 0.5})`}>
      <rect x={x - 18} y={y - 18} width={w + 36} height={rowH * 6 + 36} fill={TR.back} filter="url(#torn)" />
      {TIERS.map((t, k) => { const ry = y + k * rowH; const pulse = wave ? Math.max(0, 1 - Math.abs(((f / 5) % 9) - k) ) : 0;
        const g = t === "S" && f >= glow ? 0.5 + 0.5 * Math.sin((f - glow) / 2.2) : 0;
        return (<g key={t}>
          <rect x={x + LW + 8} y={ry + 6} width={w - LW - 8} height={rowH - 12} fill={g ? "#3a2f2a" : TR.strip} filter="url(#tornS)" />
          <g transform={`translate(${x + LW / 2} ${ry + rowH / 2}) scale(${1 + pulse * 0.14 + g * 0.1}) rotate(${(k % 2 ? 2 : -2)})`}>
            <rect x={-LW / 2} y={-rowH / 2 + 6} width={LW} height={rowH - 12} fill={TCOL[t]} filter="url(#tornS)" />
            <text x={0} y={rowH * 0.2} textAnchor="middle" fontFamily="ArchivoBlack" fontSize={rowH * 0.58} fill={CP.cream}>{t}</text>
          </g>
        </g>); })}
      {placed.map((c, i) => { const k = TIERS.indexOf(c.tier); const n = inRow[c.tier] ?? 0; inRow[c.tier] = n + 1;
        const cx = x + LW + 30 + cw / 2 + n * (cw + 14), cy = y + k * rowH + rowH / 2;
        if (c.at !== undefined && f < c.at - 5) return null;
        const t = c.at === undefined ? 1 : Math.min(1, Math.max(0, (f - (c.at - 5)) / 5)), e = t * t;
        const sc = 2.6 - 1.6 * e, settle = c.at !== undefined && f >= c.at ? Math.sin((f - c.at) / 1.6) * Math.max(0, 5 - (f - c.at)) : 0;
        return <g key={i} transform={`translate(${cx} ${cy - (1 - e) * 220}) rotate(${(i % 2 ? 3 : -4) + (1 - e) * 14 + settle}) scale(${sc})`} opacity={Math.min(1, t * 2.5)}><TCardPiece c={c} w={cw} h={ch} /></g>; })}
    </g>
  );
};
/** Paper rain: thin slanted strips falling for ever. */
const TRain: React.FC<{ n?: number; seed?: number; op?: number }> = ({ n = 46, seed = 0, op = 0.5 }) => {
  const f = useCurrentFrame();
  return <g opacity={op}>{Array.from({ length: n }).map((_, k) => { const x = prand(k, 11 + seed) * 1240 - 60, sp = 30 + prand(k, 12 + seed) * 16;
    const y = ((prand(k, 13 + seed) * 2100 + f * sp) % 2100) - 120;
    return <rect key={k} x={x - (y / 2100) * 90} y={y} width={5} height={50 + prand(k, 14) * 30} rx={2} fill={TR.rain} transform={`rotate(8 ${x} ${y})`} />; })}</g>;
};
const TierScene: React.FC<{ s: Tier }> = ({ s }) => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  const N = Math.round(s.seconds * fps);
  const talk = 0.35 + 0.4 * Math.abs(Math.sin(f / 2.4));
  const Room: React.FC<{ wall: string }> = ({ wall }) => (
    <g>
      <rect width={1080} height={1920} fill={wall} filter="url(#fibre)" />
      <rect x={-30} y={1500} width={1140} height={460} fill={TR.floor} filter="url(#torn)" />
    </g>
  );
  if (s.beat === "hook") {
    const lf = f - PREROLL;
    const q = spring({ frame: lf - 22, fps, config: { damping: 8, mass: 0.5 } });
    return (
      <AbsoluteFill>
        <Sfx name="cine/plink" at={PREROLL + 3} vol={0.4} />
        <Sfx name="pop" at={PREROLL + 22} vol={0.45} />
        <svg viewBox="0 0 1080 1920" style={{ position: "absolute", inset: 0 }}>
          <Room wall={TR.wall} />
          <TBoard x={356} y={712} w={560} rowH={120} wave />
          {/* the first card, still unranked, hovering over the board */}
          <g transform={`translate(${690 + Math.sin(f / 7) * 14} ${800 + Math.cos(f / 5) * 10}) rotate(${Math.sin(f / 9) * 5}) scale(${0.9 + q * 0.12})`}>
            <rect x={-118} y={-52} width={236} height={104} fill={CP.cream} filter="url(#torn)" />
            <text x={0} y={22} textAnchor="middle" fontFamily="ArchivoBlack" fontSize={64} fill={CP.red}>?</text>
          </g>
          <CMilo x={186} y={1480} s={0.72} panic={0.2} talk={lf > 4 && lf < N - PREROLL - 6 ? talk : 0} />
        </svg>
        <CHook lines={s.hook ?? [s.line]} red={s.red} />
      </AbsoluteFill>
    );
  }
  if (s.beat === "door") {
    const FL = 1270, DX = 690, DW = 214, DY = 742;
    const mut = s.mutters ?? [];
    const MX = 560, MY = FL + 44, MS = 0.64;
    const tug = cease(f, 4, 12), wob = Math.sin(f / 3.2) * 2.4;
    const lean = -(9 * tug + wob);
    const rad = (lean * Math.PI) / 180, nx0 = 62 * MS, ny0 = -392 * MS;
    const nx = MX + nx0 * Math.cos(rad) - ny0 * Math.sin(rad), ny = MY + nx0 * Math.sin(rad) + ny0 * Math.cos(rad);
    const people = [{ x: 108, dress: "#7b3f6a", hair: CP.hair2, skin: CP.skin, hs: "long" as const }, { x: 258, dress: CP.green, hair: CP.hair, skin: CP.skin3, hs: "short" as const, outfit: "trousers" as const }, { x: 404, dress: CP.rust, hair: "#8a3b1e", skin: CP.skin2, hs: "bun" as const }];
    return (
      <AbsoluteFill>
        <Sfx name="cine/toing" at={6} vol={0.4} />
        {mut.map((_, k) => <Sfx key={k} name="pop" at={12 + k * 13} vol={0.32} />)}
        <svg viewBox="0 0 1080 1920" style={{ position: "absolute", inset: 0 }}>
          <rect width={1080} height={1920} fill={TR.brick} filter="url(#fibre)" />
          {Array.from({ length: 26 }).map((_, k) => <rect key={k} x={prand(k, 21) * 1020} y={560 + prand(k, 22) * 660} width={92} height={34} fill={TR.brickHi} opacity={0.75} filter="url(#tornS)" />)}
          <TRain seed={0} op={0.38} />
          <rect x={-30} y={FL} width={1140} height={700} fill={TR.pave} filter="url(#torn)" />
          {[[150, 1400, 150], [520, 1450, 190], [860, 1380, 120]].map(([px, py, pw], k) => <ellipse key={k} cx={px} cy={py} rx={pw} ry={20} fill={TR.puddle} filter="url(#tornS)" />)}
          {/* the stage door, its lamp and its sign */}
          <circle cx={DX + DW / 2} cy={DY - 150} r={70 + Math.sin(f / 6) * 4} fill={CP.mustard} opacity={0.22} />
          <circle cx={DX + DW / 2} cy={DY - 150} r={26} fill="#f6d58a" filter="url(#tornS)" />
          <g transform={`rotate(-2 ${DX + DW / 2} ${DY - 70})`}><rect x={DX - 46} y={DY - 108} width={DW + 92} height={76} fill={CP.cream} filter="url(#torn)" />
            <text x={DX + DW / 2} y={DY - 52} textAnchor="middle" fontFamily="ArchivoBlack" fontSize={36} fill={CP.ink}>STAGE DOOR</text></g>
          <rect x={DX - 16} y={DY - 14} width={DW + 32} height={FL - DY + 20} fill={TR.doorDark} filter="url(#torn)" />
          <rect x={DX} y={DY} width={DW} height={FL - DY + 4} fill={TR.door} filter="url(#tornS)" />
          <rect x={DX + 40} y={DY + 44} width={DW - 80} height={120} fill={TR.doorDark} filter="url(#tornS)" />
          <circle cx={DX + DW - 30} cy={DY + 290} r={13} fill={CP.mustard} />
          {/* the scarf: shut in the door, pulled tight to his neck, a tail poking out the other side */}
          <path d={`M${nx} ${ny} L ${DX + 4} ${DY + 250}`} fill="none" stroke={CP.mustard} strokeWidth={30} strokeLinecap="round" filter="url(#tornS)" />
          <rect x={DX - 8} y={DY + 236} width={20} height={34} fill={TR.doorDark} />
          {/* the line: three actors running their pieces under their breath */}
          {people.map((p, k) => <CPerson key={k} x={p.x} y={FL + 40 + (k % 2) * 8} s={0.6} dress={p.dress} hair={p.hair} skin={p.skin} hairStyle={p.hs} outfit={p.outfit} arms="script" seed={k + 3} talk={0.4 + 0.5 * Math.abs(Math.sin((f + k * 9) / 2.3))} />)}
          <g transform={`rotate(${lean} ${MX} ${MY})`}><CMilo x={MX} y={MY} s={MS} panic={0.75} talk={talk} tote={false} /></g>
          {mut.map((m, k) => <CNote key={k} text={m} x={[200, 360, 290][k % 3]} y={[820, 730, 620][k % 3]} rot={[-5, 4, -2][k % 3]} size={46} at={12 + k * 13} />)}
          <TRain n={18} seed={5} op={0.5} />
        </svg>
        <CTitle text={s.line} accent={s.accent} y={262} />
      </AbsoluteFill>
    );
  }
  const BX = 262, BY = 640, BW = 660, RH = 136;
  const Pinned: React.FC<{ panic: number }> = ({ panic }) => (
    <g>
      {/* still pinned: the scarf runs off the edge of the sheet, tight */}
      <path d={`M${120 + 40} ${1490 - 250} L -30 ${1490 - 330 + Math.sin(f / 3) * 4}`} fill="none" stroke={CP.mustard} strokeWidth={26} strokeLinecap="round" filter="url(#tornS)" />
      <g transform={`rotate(${4 + Math.sin(f / 3.2) * 1.6} 120 1490)`}><CMilo x={128} y={1490} s={0.6} panic={panic} talk={talk} tote={false} /></g>
    </g>
  );
  if (s.beat === "cards") {
    const cards = (s.cards ?? []).map((c, k) => ({ ...c, at: c.at ?? Math.round(10 + (k * (N - 30)) / Math.max(1, (s.cards ?? []).length)) }));
    const sayAt = (k: TierCard) => k.say ?? (k.at ?? 0) - 16;
    let cur = 0; cards.forEach((c, k) => { if (f >= sayAt(c)) cur = k; });
    const c = cards[cur]; const since = f - sayAt(c);
    const ticks = c.count ? Math.max(0, Math.min(c.count, Math.floor(((f - sayAt(c) - 22) / Math.max(1, c.at - 8 - sayAt(c) - 22)) * c.count) + 1)) : 0;
    const tickGap = c.count ? Math.max(1, (c.at - 8 - sayAt(c) - 22) / c.count) : 1;
    const who = [{ dress: "#7b3f6a", hair: CP.hair2, skin: CP.skin, hs: "long" as const }, { dress: CP.green, hair: CP.hair, skin: CP.skin3, hs: "short" as const, outfit: "trousers" as const }, { dress: CP.rust, hair: "#8a3b1e", skin: CP.skin2, hs: "bun" as const }][cur % 3];
    const bq = spring({ frame: since, fps, config: { damping: 10, mass: 0.5 } });
    return (
      <AbsoluteFill>
        {cards.map((k, i) => <React.Fragment key={i}><Sfx name="pop" at={sayAt(k)} vol={0.3} />{k.count ? Array.from({ length: k.count }).map((_, j) => <Sfx key={j} name="boop_hi" at={Math.round(sayAt(k) + 22 + j * Math.max(1, (k.at - 8 - sayAt(k) - 22) / k.count))} vol={0.22} />) : null}<Sfx name="thud" at={k.at} vol={0.7} />{i > 0 && <Sfx name="punch" at={k.at} vol={0.3} />}</React.Fragment>)}
        <Sfx name="riser" at={N - 40} vol={0.32} />
        <svg viewBox="0 0 1080 1920" style={{ position: "absolute", inset: 0 }}>
          <Room wall={TR.wall2} />
          <TBoard x={BX} y={BY} w={BW} rowH={RH} placed={cards} />
          {cards.map((k, i) => k.note && f >= k.at + 4 ? <CNote key={i} text={k.note} x={BX + 112 + 30 + 236 + 136} y={BY + TIERS.indexOf(k.tier) * RH + RH / 2 + 6} rot={-3} size={38} w={296} at={k.at + 4} /> : null)}
          <Pinned panic={0.5 + 0.1 * cur} />
          {/* who is muttering it, and the first words */}
          <g transform={`translate(${-140 * (1 - bq)} 0)`}><CPerson x={150} y={590} s={0.52} dress={who.dress} hair={who.hair} skin={who.skin} hairStyle={who.hs} outfit={who.outfit} arms="script" seed={cur} talk={0.5 + 0.5 * Math.abs(Math.sin(f / 2.2))} /></g>
          <g transform={`translate(${620 + 60 * (1 - bq)} 430) rotate(${cur % 2 ? 2 : -2}) scale(${0.6 + 0.4 * bq})`} opacity={Math.min(1, bq * 2)}>
            <path d="M-330 20 l-50 34 l56 -4 z" fill={CP.white} />
            <rect x={-330} y={-100} width={660} height={200} fill={CP.white} filter="url(#torn)" />
            <text x={0} y={-22} textAnchor="middle" fontFamily="ArchivoBlack" fontSize={Math.min(34, Math.floor(610 / ((c.name.length + c.play.length + 2) * 0.76)))} fill={CP.red}>{`${c.name}, ${c.play}`.toUpperCase()}</text>
            <text x={0} y={52} textAnchor="middle" fontFamily="Caveat" fontSize={72} fill={CP.ink}>{c.said ?? ""}</text>
          </g>
          {c.count && since >= 22 && ticks > 0 ? (
            <g transform={`translate(880 560) rotate(8) scale(${1 + 0.18 * Math.max(0, 1 - ((f - sayAt(c) - 22) % tickGap) / 4)})`}>
              <rect x={-74} y={-50} width={148} height={100} fill={CP.red} filter="url(#torn)" />
              <text x={0} y={24} textAnchor="middle" fontFamily="ArchivoBlack" fontSize={66} fill={CP.cream}>{`x${ticks}`}</text>
            </g>) : null}
        </svg>
      </AbsoluteFill>
    );
  }
  // top: the find lands in S
  const hit = s.hitAt ?? 16, find = s.find ?? { name: "?", play: "", tier: "S" };
  const placed: TierCard[] = [...(s.cards ?? []).map((c) => ({ ...c, at: undefined })), { ...find, tier: "S", at: hit }];
  const qt = s.quote ?? [];
  const lq = spring({ frame: f - hit - 6, fps, config: { damping: 9, mass: 0.5 } });
  return (
    <AbsoluteFill>
      <Sfx name="punch" at={hit} vol={0.75} />
      <Sfx name="thud" at={hit} vol={0.9} />
      <Sfx name="cine/ping" at={hit + 5} vol={0.45} />
      {[0, 1, 2].map((k) => <Sfx key={k} name="pop" at={hit + 12 + k * 7} vol={0.3} />)}
      <svg viewBox="0 0 1080 1920" style={{ position: "absolute", inset: 0 }}>
        <Room wall={TR.wall} />
        <TBoard x={BX} y={BY} w={BW} rowH={RH} placed={placed} glow={hit} />
        {/* paper confetti off the hit */}
        {f >= hit && Array.from({ length: 22 }).map((_, k) => { const t = (f - hit) / 30, a = prand(k, 31) * Math.PI * 2, v = 260 + prand(k, 32) * 420;
          const x = BX + 112 + 150 + Math.cos(a) * v * Math.min(1, t * 1.6), y = BY + RH / 2 + Math.sin(a) * v * 0.7 * Math.min(1, t * 1.6) + t * t * 150;
          if (y > 1500 || t > 3.4) return null;
          return <rect key={k} x={x} y={y} width={22} height={14} fill={[CP.mustard, CP.red, CP.cream, CP.pink, CP.green][k % 5]} transform={`rotate(${f * (6 + k) + k * 40} ${x + 11} ${y + 7})`} filter="url(#tornS)" />; })}
        {find.len && f >= hit + 6 && (
          <g transform={`translate(${BX + 112 + 30 + 236 + 100} ${BY + RH / 2}) rotate(6) scale(${lq})`}>
            <rect x={-78} y={-44} width={156} height={88} fill={CP.mustard} filter="url(#torn)" />
            <text x={0} y={20} textAnchor="middle" fontFamily="ArchivoBlack" fontSize={54} fill={CP.ink}>{find.len}</text>
          </g>)}
        {find.note && <CNote text={find.note} x={BX + 112 + 30 + 300} y={BY + RH + RH / 2 + 4} rot={-3} size={44} w={420} at={hit + 16} />}
        <Pinned panic={f >= hit ? 0.95 : 0.4} />
        {/* a line of the speech (public domain) */}
        <g transform="rotate(-1.5 540 420)">
          <rect x={86} y={276} width={908} height={56 + qt.length * 78} fill={CP.white} filter="url(#torn)" />
          {qt.map((l, k) => <text key={k} x={540} y={356 + k * 78} textAnchor="middle" fontFamily="Caveat" fontSize={66} fill={k === 0 ? CP.red : CP.ink}>{l}</text>)}
        </g>
      </svg>
    </AbsoluteFill>
  );
};

// ---------- busstop: a love confession at the bus stop, cut-paper collage (2026-11-26) ----------
/** Milo rehearses a love confession into his phone at a bus stop at dusk, paper hearts rising. Three beats:
 *  "hook" (the stop, the hook card from frame 0), "bus" (the bus pulls up, the doors open, he steps on mid
 *  sentence and his scarf stays hooked on the stop sign), "inside" (the passengers lean in, one hands him a
 *  tissue, one asks what it is from). All new torn paper pieces; nothing from the outlined Ink world. */
type BusStop = { type: "busstop"; beat: "hook" | "bus" | "inside"; seconds: number; line: string; accent?: string;
  /** hook beat: the hook on the lines it should break on, and which lines are red */ hook?: string[]; red?: number[];
  /** a line of the speech on a handwritten scrap */ scrap?: string; scrapAt?: number;
  busAt?: number; doorAt?: number; walkAt?: number; leanAt?: number; tissueAt?: number; ask?: string; askAt?: number };
const DUSK = { sky: "#3a3463", plum: "#7b3f6a", ember: "#c9573a", gold: "#eba650", sun: "#f6d58a", far: "#28244a", road: "#2a2934", curb: "#565369", glass: "#bfe0d6", bus: "#c8361b", busDark: "#8f2413" };
const BS_FLOOR = 1232, BS_DY = 112; // everything in the street is drawn for a floor at 1232, then moved down
/** The street at dusk: three torn bands of sunset, a paper sun, far buildings with lit windows, the road. */
const DuskStreet: React.FC = () => (
  <svg viewBox="0 0 1080 1920" style={{ position: "absolute", inset: 0 }}>
    <rect width={1080} height={1920} fill={DUSK.sky} filter="url(#fibre)" />
    <g transform={`translate(0 ${BS_DY})`}>
    <rect x={-30} y={800} width={1140} height={460} fill={DUSK.plum} filter="url(#torn)" />
    <circle cx={846} cy={1010} r={104} fill={DUSK.sun} filter="url(#torn)" />
    <rect x={-30} y={960} width={1140} height={300} fill={DUSK.ember} filter="url(#torn)" />
    <rect x={-30} y={1090} width={1140} height={170} fill={DUSK.gold} filter="url(#torn)" />
    {[[30, 250, 190], [250, 330, 150], [690, 210, 170], [880, 300, 230]].map(([x, h, w], k) => (
      <g key={k}>
        <rect x={x} y={BS_FLOOR - h} width={w} height={h + 10} fill={DUSK.far} filter="url(#torn)" />
        {[0, 1, 2, 3].map((j) => ((k + j) % 3 ? <rect key={j} x={x + 26 + (j % 2) * 62} y={BS_FLOOR - h + 34 + Math.floor(j / 2) * 70} width={30} height={36} fill={DUSK.gold} opacity={0.85} filter="url(#tornS)" /> : null))}
      </g>
    ))}
    <rect x={-30} y={BS_FLOOR} width={1140} height={720} fill={DUSK.road} filter="url(#torn)" />
    <rect x={-30} y={BS_FLOOR} width={1140} height={30} fill={DUSK.curb} />
    </g>
  </svg>
);
/** The stop: a pole, a red BUS sign, a little timetable. (x = the pole) */
const StopSign: React.FC<{ x: number }> = ({ x }) => (
  <g>
    <rect x={x - 10} y={690} width={20} height={BS_FLOOR - 690} fill="#b9b4a6" filter="url(#torn)" />
    <rect x={x - 88} y={610} width={176} height={120} rx={16} fill={CP.red} filter="url(#torn)" />
    <text x={x} y={692} textAnchor="middle" fontFamily="ArchivoBlack" fontSize={58} fill={CP.cream}>BUS</text>
    <rect x={x - 40} y={860} width={80} height={110} fill={CP.white} filter="url(#tornS)" transform={`rotate(-3 ${x} 915)`} />
    {[0, 1, 2, 3].map((k) => <rect key={k} x={x - 26} y={880 + k * 20} width={52 - (k % 2) * 16} height={7} fill={CP.ink} opacity={0.55} transform={`rotate(-3 ${x} 915)`} />)}
  </g>
);
/** Hearts that keep rising from (x, y), each on its own drift, fading as they climb `rise` px. */
const Hearts: React.FC<{ x: number; y: number; from?: number; rise?: number; n?: number }> = ({ x, y, from = 0, rise = 190, n = 6 }) => {
  const f = useCurrentFrame();
  return (
    <>
      {Array.from({ length: n }).map((_, k) => {
        const period = 46, t = ((f - from + 400 - k * (period / n) * 1.0) % period) / period;
        if (f < from) return null;
        const hx = x + Math.sin(k * 2.4 + t * 3.2) * (34 + k * 9) + (k % 2 ? 26 : -22);
        const hy = y - t * rise;
        return <g key={k} transform={`translate(${hx} ${hy}) rotate(${Math.sin(k + t * 4) * 16}) scale(${0.55 + 0.6 * Math.sin(Math.min(1, t * 2.4) * Math.PI / 2)})`} opacity={t < 0.75 ? 1 : (1 - t) * 4}>
          <CHeart r={k % 3 === 0 ? 30 : 22} fill={k % 2 ? CP.pink : CP.red} />
        </g>;
      })}
    </>
  );
};
const BusStopScene: React.FC<{ s: BusStop }> = ({ s }) => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  const talk = 0.45 + 0.55 * Math.abs(Math.sin(f / 2.3));
  if (s.beat === "hook") {
    const MX = 600, MY = BS_FLOOR + 14, MS = 0.95;
    return (
      <AbsoluteFill>
        <Sfx name="cine/plink" at={PREROLL + 4} vol={0.5} />
        <Sfx name="cine/ping" at={PREROLL + 34} vol={0.4} />
        <DuskStreet />
        <svg viewBox="0 0 1080 1920" style={{ position: "absolute", inset: 0 }}>
          <g transform={`translate(0 ${BS_DY})`}>
            <StopSign x={210} />
            <CMilo x={MX} y={MY} s={MS} talk={talk} phone={1} />
            <Hearts x={MX - 150 * MS} y={MY - 590 * MS} rise={170} />
          </g>
        </svg>
        <CHook lines={s.hook ?? [s.line]} red={s.red} />
      </AbsoluteFill>
    );
  }
  if (s.beat === "bus") {
    const busAt = s.busAt ?? 14, doorAt = s.doorAt ?? 58, walkAt = s.walkAt ?? 74;
    const arrive = spring({ frame: f - busAt, fps, config: { damping: 15, mass: 1.1, stiffness: 70 } });
    const BX = 430 + (1 - arrive) * 900; // the bus's left edge
    const rock = f > busAt + 26 ? Math.sin((f - busAt - 26) / 3) * 4 * Math.max(0, 1 - (f - busAt - 26) / 16) : 0;
    const open = cease(f, doorAt, doorAt + 12);
    const walk = cease(f, walkAt, walkAt + 34);
    const MS = 0.88, DOOR = 430 + 170; // the doorway's middle, once the bus has stopped
    const mx = 330 + (DOOR - 330) * walk, my = BS_FLOOR + 14 - walk * 44 - Math.abs(Math.sin(walk * Math.PI * 3)) * 16 * (walk < 1 ? 1 : 0);
    const POLE = 150;
    const taut = cease(f, walkAt + 24, walkAt + 36);
    const twang = f > walkAt + 36 ? Math.sin((f - walkAt - 36) / 1.6) * 7 * Math.max(0, 1 - (f - walkAt - 36) / 18) : 0;
    const nx = mx + 30 * MS, ny = my - 400 * MS; // the scarf at his neck
    return (
      <AbsoluteFill>
        <Sfx name="slide" at={busAt} vol={0.5} />
        <Sfx name="thud" at={busAt + 24} vol={0.5} />
        <Sfx name="pop" at={doorAt} vol={0.6} />
        <Sfx name="boop_lo" at={walkAt + 6} vol={0.4} />
        <Sfx name="boop_hi" at={walkAt + 18} vol={0.4} />
        <Sfx name="cine/toing" at={walkAt + 34} vol={0.6} />
        <DuskStreet />
        <svg viewBox="0 0 1080 1920" style={{ position: "absolute", inset: 0 }}>
          <g transform={`translate(0 ${BS_DY})`}>
          <StopSign x={POLE} />
          {/* the bus: one long red sheet, a cream stripe, pale glass with heads behind it, wheels, a route number */}
          <g transform={`translate(${BX} ${rock})`}>
            <rect x={0} y={640} width={900} height={540} rx={40} fill={DUSK.bus} filter="url(#torn)" />
            <rect x={0} y={1010} width={900} height={40} fill={CP.cream} />
            <rect x={300} y={590} width={250} height={84} rx={10} fill={CP.ink} filter="url(#torn)" />
            <text x={425} y={652} textAnchor="middle" fontFamily="ArchivoBlack" fontSize={54} fill={DUSK.gold}>24</text>
            {[330, 520].map((wx, k) => (
              <g key={k}>
                <rect x={wx} y={720} width={160} height={210} fill={DUSK.glass} filter="url(#tornS)" />
                <circle cx={wx + 80} cy={842} r={44} fill={k ? CP.skin3 : CP.skin2} filter="url(#tornS)" />
                <path d={`M${wx + 34} 842 q46 -84 92 0 q-46 -30 -92 0 z`} fill={k ? CP.hair : CP.hair2} filter="url(#tornS)" />
                <rect x={wx + 26} y={886} width={108} height={44} rx={18} fill={k ? CP.green : CP.navy} />
              </g>
            ))}
            {/* the doorway (lit inside), then the two doors folding back */}
            <rect x={80} y={720} width={180} height={440} fill="#f6d9a0" filter="url(#tornS)" />
            <rect x={80} y={1120} width={180} height={40} fill={DUSK.busDark} />
            <rect x={80 - open * 4} y={720} width={90 * (1 - open * 0.82)} height={440} fill={DUSK.busDark} filter="url(#tornS)" />
            <rect x={170 + 90 * open * 0.82 + open * 4} y={720} width={90 * (1 - open * 0.82)} height={440} fill={DUSK.busDark} filter="url(#tornS)" />
            <circle cx={22} cy={1090} r={22} fill={DUSK.sun} filter="url(#tornS)" />
            {[330, 720].map((cx, k) => (<g key={k} filter="url(#torn)"><circle cx={cx} cy={1180} r={74} fill={CP.ink} /><circle cx={cx} cy={1180} r={30} fill={CP.kraft} /></g>))}
          </g>
          {/* the scarf stays hooked on the stop sign: slack, then tight */}
          {walk > 0.05 && (
            <path d={`M${POLE + 70} ${640 + twang} Q ${(POLE + nx) / 2} ${(640 + ny) / 2 + (1 - taut) * 150 + twang}, ${nx} ${ny - 16} L ${nx} ${ny + 22} Q ${(POLE + nx) / 2} ${(640 + ny) / 2 + (1 - taut) * 150 + 40 + twang}, ${POLE + 70} ${682 + twang} Z`} fill={CP.mustard} filter="url(#tornS)" />
          )}
          <CMilo x={mx} y={my} s={MS} talk={talk} phone={1} panic={taut * 0.5} />
          <Hearts x={mx - 150 * MS} y={my - 590 * MS} rise={150} n={5} />
          </g>
          {s.scrap && <CNote text={s.scrap} x={540} y={606} rot={-2} size={54} at={s.scrapAt ?? 6} />}
        </svg>
        <CTitle text={s.line} accent={s.accent} y={262} />
      </AbsoluteFill>
    );
  }
  // inside the bus: he is still going, everyone leans in, a tissue arrives
  const leanAt = s.leanAt ?? 14, tissueAt = s.tissueAt ?? 70, askAt = s.askAt ?? 110;
  const lean = cease(f, leanAt, leanAt + 26);
  const MX = 520, MY = 1262, MS = 0.86;
  const give = spring({ frame: f - tissueAt, fps, config: { damping: 12, mass: 0.6 } });
  const lights = (k: number) => 1080 - ((f * 9 + k * 300) % 1500);
  const Lean: React.FC<{ x: number; y: number; deg: number; children: React.ReactNode }> = ({ x, y, deg, children }) => <g transform={`rotate(${deg * lean} ${x} ${y})`}>{children}</g>;
  return (
    <AbsoluteFill>
      <Sfx name="slide" at={leanAt} vol={0.35} />
      <Sfx name="pop" at={tissueAt} vol={0.6} />
      <Sfx name="cine/ping" at={askAt} vol={0.5} />
      <svg viewBox="0 0 1080 1920" style={{ position: "absolute", inset: 0 }}>
        <rect width={1080} height={1920} fill={CP.cream} filter="url(#fibre)" />
        <g transform="translate(0 96)">
        {/* the windows: dusk going by, street lights sliding past */}
        {[40, 386, 732].map((wx, k) => (
          <g key={k}>
            <rect x={wx} y={640} width={308} height={270} fill={DUSK.sky} filter="url(#torn)" />
            <rect x={wx + 6} y={820} width={296} height={84} fill={DUSK.ember} />
            {[0, 1, 2, 3, 4].map((j) => { const lx = lights(j); return lx > wx + 20 && lx < wx + 288 ? <circle key={j} cx={lx} cy={730} r={16} fill={DUSK.sun} /> : null; })}
          </g>
        ))}
        <rect x={-30} y={930} width={1140} height={340} fill={CP.tealDeep} filter="url(#torn)" />
        <rect x={-30} y={1262} width={1140} height={700} fill={DUSK.road} filter="url(#torn)" />
        {/* the rail and its hanging straps */}
        <rect x={-20} y={596} width={1120} height={16} fill={CP.mustard} filter="url(#tornS)" />
        {[150, 400, 690, 940].map((sx, k) => <g key={k} transform={`rotate(${Math.sin((f + k * 9) / 7) * 5} ${sx} 604)`}><rect x={sx - 5} y={604} width={10} height={54} fill={CP.ink} /><rect x={sx - 24} y={654} width={48} height={34} rx={12} fill={CP.kraft} filter="url(#tornS)" /></g>)}
        {/* passengers, each a different little paper body, all leaning in */}
        <Lean x={150} y={1270} deg={9}><CPerson x={150} y={1270} s={0.8} top={CP.green} dress={CP.green} outfit="trousers" hairStyle="bun" hair={CP.hair} skin={CP.skin3} seed={1} /></Lean>
        <Lean x={318} y={1236} deg={7}><CPerson x={318} y={1236} s={0.7} dress={CP.pink} top={CP.white} hairStyle="curly" hair={CP.hair2} skin={CP.skin} seed={2} /></Lean>
        <Lean x={964} y={1270} deg={-9}><CPerson x={964} y={1270} s={0.78} dress={CP.navy} top={CP.kraft} outfit="trousers" hairStyle="short" hair="#8d8a84" skin={CP.skin2} seed={3} /></Lean>
        <Lean x={800} y={1246} deg={-6}><CPerson x={800} y={1246} s={0.8} dress={CP.rust} top={CP.rust} hairStyle="long" hair={CP.hair} skin={CP.skin2} seed={4} talk={f >= askAt && f < askAt + 34 ? talk : 0} /></Lean>
        {/* the two seats in front of the ones sitting */}
        <rect x={40} y={1070} width={230} height={220} rx={30} fill={CP.red} filter="url(#torn)" />
        <rect x={860} y={1076} width={230} height={214} rx={30} fill={CP.red} filter="url(#torn)" />
        <CMilo x={MX} y={MY} s={MS} talk={talk} phone={1} />
        <Hearts x={MX - 150 * MS} y={MY - 590 * MS} rise={130} n={4} />
        {/* the tissue: an arm comes across from the woman on the right */}
        {f >= tissueAt && (
          <g opacity={Math.min(1, give * 1.5)}>
            <line x1={768} y1={1000} x2={768 - 96 * give} y2={1000 + 24 * give} stroke={CP.rust} strokeWidth={30} strokeLinecap="round" filter="url(#tornS)" />
            <circle cx={768 - 110 * give} cy={1000 + 28 * give} r={17} fill={CP.skin2} filter="url(#tornS)" />
            <rect x={768 - 110 * give - 62} y={1000 + 28 * give - 34} width={62} height={62} fill={CP.white} filter="url(#tornS)" transform={`rotate(${12 + Math.sin(f / 5) * 5} ${768 - 110 * give - 30} ${1000 + 28 * give})`} />
          </g>
        )}
        {s.ask && <CNote text={s.ask} x={790} y={640} rot={4} size={56} at={askAt} />}
        </g>
      </svg>
      <CTitle text={s.line} accent={s.accent} y={262} />
    </AbsoluteFill>
  );
};

const OpheliasScene: React.FC<{ s: Ophelias }> = ({ s }) => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  const page = s.page ?? "OPHELIA", bubble = s.bubble ?? "O, what a noble mind";
  if (s.beat === "snag") {
    const backAt = s.backAt ?? 8, snagAt = s.snagAt ?? 34, turnAt = s.turnAt ?? 70;
    const back = spring({ frame: f - backAt, fps, config: { damping: 200 }, durationInFrames: Math.max(8, snagAt - backAt) });
    const yank = spring({ frame: f - snagAt, fps, config: { damping: 7, mass: 0.6, stiffness: 180 } });
    const o = spring({ frame: f - turnAt, fps, config: { damping: 13, mass: 0.7 } });
    const mx = 600 - back * 250 + yank * 54, my = 990, tilt = -yank * 11 + (f >= snagAt ? Math.sin((f - snagAt) / 2.2) * 5 * Math.max(0, 1 - (f - snagAt) / 22) : 0);
    const CX = 790, CY = 1058; // the chair's near post, where the scarf is caught
    const taut = prog(f, snagAt - 6, snagAt);
    const nx = mx + 44, ny = my + 104;
    const sag = (1 - taut) * 130;
    const spill = prog(f, snagAt + 4, snagAt + 18);
    return (
      <AbsoluteFill>
        <Sfx name="slide" at={backAt} vol={0.35} />
        <Sfx name="cine/toing" at={snagAt} vol={0.6} />
        <Sfx name="toss" at={snagAt + 4} vol={0.6} />
        <Sfx name="thud" at={snagAt + 10} vol={0.6} />
        <Sfx name="cine/ping" at={turnAt + 4} vol={0.55} />
        <AbsoluteFill style={{ background: `radial-gradient(circle 300px at ${mx - 150}px ${my + 250}px, rgba(232,121,43,${0.5 * o}) 0%, rgba(232,121,43,0) 100%)` }} />
        <svg viewBox="0 0 1080 1920" style={{ position: "absolute", inset: 0 }}>
          <Ink d={`M50 ${OP_FLOOR} C 360 ${OP_FLOOR - 8}, 720 ${OP_FLOOR + 8}, 1030 ${OP_FLOOR}`} start={0} dur={14} w={8} />
          {/* three of them behind, still at it, leaning in to look */}
          <Ink d="M560 906 C 700 900, 860 910, 1020 904 M586 906 L 586 980" start={2} dur={14} w={6} color={C.inkSoft} />
          <g opacity={prog(f, 2, 10)}>
            {[[650, 730, 0], [800, 700, 1], [925, 742, 2]].map(([ox, oy, k]) => <OpheliaFig key={k} x={ox} y={oy} k={0.62} page={page} seed={k + 2} lean={-4 - k * 2} />)}
          </g>
          {/* the folding chair that has his scarf */}
          <g opacity={prog(f, 2, 10)} transform={`rotate(${-yank * 5 * Math.max(0, 1 - (f - snagAt) / 26)} 820 ${OP_FLOOR})`}>
            <path d={`M${CX} ${CY} L ${CX + 10} ${OP_FLOOR} M${CX + 150} ${CY + 4} L ${CX + 140} ${OP_FLOOR} M${CX + 6} 1262 L ${CX + 144} 1262 M${CX + 8} 1262 L ${CX - 50} ${OP_FLOOR} M${CX + 144} 1262 L ${CX + 110} ${OP_FLOOR}`} fill="none" stroke={C.ink} strokeWidth={9} strokeLinecap="round" />
            <rect x={CX - 2} y={CY + 16} width={156} height={84} rx={10} fill="#efe2c6" stroke={C.ink} strokeWidth={6} />
            <path d={`M${CX - 30} 1262 L ${CX + 150} 1262`} stroke={C.ink} strokeWidth={14} strokeLinecap="round" />
          </g>
          {/* the scarf: slack as he backs away, then tight */}
          <path d={`M${nx} ${ny - 16} Q ${(nx + CX) / 2} ${(ny + CY) / 2 + sag}, ${CX - 4} ${CY - 12} L ${CX + 6} ${CY + 26} Q ${(nx + CX) / 2} ${(ny + CY) / 2 + sag + 44}, ${nx - 6} ${ny + 26} Z`} fill={MUSTARD} stroke={C.ink} strokeWidth={6} strokeLinejoin="round" />
          <circle cx={CX + 2} cy={CY + 6} r={20} fill={MUSTARD} stroke={C.ink} strokeWidth={6} />
          <g transform={`rotate(${tilt} ${mx} ${my + 452})`}>
            <MiloStanding x={mx} y={my} start={0} />
            {/* the phone comes up in his hand */}
            <g opacity={o} transform={`translate(${mx - 150} ${my + 300 - o * 70}) rotate(-12)`}>
              <rect x={-36} y={-66} width={72} height={132} rx={14} fill={C_PAPER.stage} stroke={C.ink} strokeWidth={6} />
              <rect x={-22} y={-44} width={44} height={10} rx={5} fill={C_PAPER.orange} />
              <path d="M-20 -18 L 20 -18 M-20 2 L 12 2" stroke="rgba(239,230,216,0.6)" strokeWidth={5} strokeLinecap="round" />
            </g>
          </g>
          <Milo x={mx} y={my} r={84} tilt={tilt} panic={0.75 * (1 - o) * Math.max(0.4, taut)} hope={o} start={0} tote={[654, OP_FLOOR - 92]} spill={spill} />
          {f >= snagAt && f < turnAt + 6 && [0, 1, 2].map((i) => {
            const p = spring({ frame: f - snagAt - i * 3, fps, config: { damping: 9, mass: 0.5 } });
            return <path key={i} d={`M${(nx + CX) / 2 - 40 + i * 44} ${(ny + CY) / 2 - 56 - i * 10} l ${-6 + i * 6} -44`} stroke={C.orange} strokeWidth={8} strokeLinecap="round" opacity={Math.min(1, p) * (1 - prog(f, turnAt - 6, turnAt + 6))} />;
          })}
        </svg>
        <AbsoluteFill style={{ alignItems: "center", padding: "290px 56px 0" }}>
          <Rise at={turnAt}><Headline text={s.line} accent={s.accent} color={C.ink} size={92} /></Rise>
        </AbsoluteFill>
      </AbsoluteFill>
    );
  }
  const five = s.beat === "five";
  const at = (k: number) => (five ? s.at?.[k] ?? 14 + k * 20 : 1e6);
  // three behind, two in front, Milo in the middle of them
  const figs: [number, number, number][] = [[176, 742, 0.86], [520, 716, 0.86], [848, 742, 0.86], [164, 1100, 1.02], [846, 1100, 1.02]];
  const bub: [number, number][] = [[196, 566], [556, 520], [800, 600], [250, 940], [770, 952]];
  const MX = 506, MY = 1010;
  const popped = figs.filter((_, k) => f >= at(k)).length;
  const panic = five ? Math.min(0.95, 0.3 + 0.14 * popped) : 0.3;
  const look = five ? 0 : Math.sin(f / 9) * 7;
  return (
    <AbsoluteFill>
      {figs.map((_, k) => (five ? <React.Fragment key={k}><Sfx name="pop" at={at(k)} vol={0.6} /><Sfx name={k % 2 ? "boop_hi" : "boop_lo"} at={at(k) + 3} vol={0.4} /></React.Fragment> : null))}
      <svg viewBox="0 0 1080 1920" style={{ position: "absolute", inset: 0 }}>
        <Ink d={`M50 ${OP_FLOOR} C 360 ${OP_FLOOR - 8}, 720 ${OP_FLOOR + 8}, 1030 ${OP_FLOOR}`} start={0} dur={14} w={8} />
        {/* the bench the back three sit along */}
        <Ink d="M70 968 C 380 962, 700 972, 1010 966 M96 968 L 96 1050 M984 966 L 984 1050" start={2} dur={16} w={6} color={C.inkSoft} />
        {figs.slice(0, 3).map(([x, y, k], i) => <OpheliaFig key={i} x={x} y={y} k={k} page={page} seed={i} lean={(1 - i) * -3} />)}
        <MiloStanding x={MX} y={MY} />
        <Milo x={MX} y={MY} r={84} tilt={look} panic={panic} start={0} tote={[676, OP_FLOOR - 86]} />
        {figs.slice(3).map(([x, y, k], i) => <OpheliaFig key={i + 3} x={x} y={y} k={k} page={page} seed={i + 3} lean={i ? -5 : 5} />)}
        {/* the same line out of every mouth, counted */}
        {figs.map(([x, y, k], i) => {
          if (f < at(i)) return null;
          const pop = spring({ frame: f - at(i), fps, config: { damping: 9, mass: 0.5 } });
          const [bx, by] = bub[i], w = 336, h = 84, wob = Math.sin((f + i * 13) / 9) * 3;
          const hx = x + (bx > x ? 20 : -20) * k, hy = y - 50 * k;
          return (
            <g key={i}>
              {[0.45, 0.75].map((u, j) => <circle key={j} cx={bx + (hx - bx) * u} cy={by + 40 + (hy - by - 40) * u} r={(12 - j * 5) * Math.min(1, pop)} fill="#ffffff" stroke={C_PAPER.ink} strokeWidth={4} />)}
              <g transform={`translate(${bx} ${by + wob}) scale(${pop})`}>
                <rect x={-w / 2} y={-h / 2} width={w} height={h} rx={h / 2} fill="#ffffff" stroke={C_PAPER.ink} strokeWidth={5} />
                <text x={10} y={10} textAnchor="middle" fontFamily={F.serifI} fontStyle="italic" fontSize={31} fill={C_PAPER.ink}>{bubble}</text>
                <circle cx={-w / 2 + 6} cy={-h / 2 + 4} r={25} fill={C_PAPER.orange} stroke={C_PAPER.ink} strokeWidth={5} />
                <text x={-w / 2 + 6} y={-h / 2 + 15} textAnchor="middle" fontFamily={F_PAPER.sans} fontWeight={700} fontSize={30} fill="#ffffff">{i + 1}</text>
              </g>
            </g>
          );
        })}
      </svg>
      {/* hook beat: big, bold, there from frame 0 (it is the cover) */}
      <AbsoluteFill style={{ alignItems: "center", padding: `${five ? 286 : 262}px 56px 0` }}>
        <Rise at={five ? 6 : 2}><Headline text={s.line} accent={s.accent} color={C.ink} size={five ? 92 : 112} /></Rise>
      </AbsoluteFill>
    </AbsoluteFill>
  );
};

// ---------- types of actors at every audition (2026-12-02, wildcard list, paper look) ----------
/** A shareable list: one card per type of actor in the audition hallway, the number and the name as the headline,
 *  Milo at the left edge watching each one go by; the last card is Milo himself, phone up. Original ink drawings. */
type Types = { type: "types"; beat: "hook" | "warmup" | "unprepared" | "speaker" | "juliets" | "sides" | "milo"; seconds: number; line: string; accent?: string; in?: StoryTransition;
  /** scene frame of the beat's reveal (the stamp, the mum's bubble, the fifth Juliet), defaults per beat */ hitAt?: number };
type Pose = "down" | "up" | "shrug" | "phone" | "page" | "hips";
/** A plain drawn person in the paper ink style. (0,0) is the head's centre; feet at y 396. */
const TPerson: React.FC<{ x: number; y: number; k?: number; shirt?: string; hair?: "short" | "bun" | "curly" | "long"; pose?: Pose; talk?: boolean; smug?: boolean; tilt?: number; eyes?: number; start?: number; sway?: number }> = ({ x, y, k = 1, shirt = "#dfe7ee", hair = "short", pose = "down", talk, smug, tilt = 0, eyes = 0, start = 0, sway = 0 }) => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  if (f < start) return null;
  const pop = spring({ frame: f - start, fps, config: { damping: 12, mass: 0.6 } });
  const mouthOpen = talk && Math.sin(f / 2.6) > 0;
  const a = pose === "up" ? sway : 0;
  const arms: Record<Pose, string> = {
    down: "M-64 112 C -84 170, -88 210, -82 252 M64 112 C 84 170, 88 210, 82 252",
    up: `M-60 108 C -86 60, ${-96 + a} 0, ${-80 + a} -64 M60 108 C 86 60, ${96 + a} 0, ${80 + a} -64`,
    shrug: "M-64 112 L -116 168 L -142 112 M64 112 L 116 168 L 142 112",
    phone: "M-64 112 C -84 170, -88 210, -82 252 M64 112 C 100 140, 130 150, 160 120",
    page: "M-64 112 C -70 160, -50 180, -26 176 M64 112 C 70 160, 50 180, 26 176",
    hips: "M-64 112 L -104 176 L -58 230 M64 112 L 104 176 L 58 230",
  };
  return (
    <g transform={`translate(${x} ${y + (1 - pop) * 30}) rotate(${tilt} 0 396) scale(${k})`} opacity={Math.min(1, pop * 1.5)}>
      <path d="M-30 252 L -34 388 L -62 396 M30 252 L 34 388 L 62 396" fill="none" stroke={C.ink} strokeWidth={6} strokeLinecap="round" strokeLinejoin="round" />
      <path d="M-30 52 L 30 52 L 70 120 L 60 254 L -60 254 L -70 120 Z" fill={shirt} stroke={C.ink} strokeWidth={6} strokeLinejoin="round" />
      <path d={arms[pose]} fill="none" stroke={C.ink} strokeWidth={6} strokeLinecap="round" strokeLinejoin="round" />
      {pose === "phone" && (
        <g transform="translate(168 112) rotate(-10)">
          <rect x={-26} y={-46} width={52} height={92} rx={10} fill={C_PAPER.stage} stroke={C.ink} strokeWidth={5} />
          <rect x={-16} y={-30} width={32} height={8} rx={4} fill={C_PAPER.orange} />
        </g>
      )}
      {pose === "page" && (
        <g transform="rotate(-4 0 180)">
          <rect x={-56} y={130} width={112} height={132} rx={4} fill="#ffffff" stroke={C.ink} strokeWidth={4} />
          <path d="M-38 160 L 38 160 M-38 180 L 28 180 M-38 200 L 34 200 M-38 220 L 18 220" stroke={C.inkSoft} strokeWidth={3} strokeLinecap="round" />
        </g>
      )}
      {hair === "long" && <path d="M-52 -6 C -64 -76, 64 -76, 52 -6 L 60 110 C 40 120, 30 90, 28 50 L -28 50 C -30 90, -40 120, -60 110 Z" fill={C.ink} />}
      {hair === "bun" && <circle cx={22} cy={-58} r={22} fill={C.ink} />}
      <circle cx={0} cy={0} r={50} fill={PAPER_FILL} stroke={C.ink} strokeWidth={5} />
      {hair === "short" && <path d="M-48 -14 C -44 -62, 44 -68, 50 -16 C 30 -36, -16 -40, -48 -14 Z" fill={C.ink} />}
      {hair === "bun" && <path d="M-50 -8 C -46 -60, 46 -60, 50 -8 C 30 -34, -30 -34, -50 -8 Z" fill={C.ink} />}
      {hair === "long" && <path d="M-50 -8 C -40 -58, 40 -58, 50 -8 C 26 -30, -26 -30, -50 -8 Z" fill={C.ink} />}
      {hair === "curly" && [[-38, -30], [-14, -46], [12, -48], [36, -32], [-46, -6], [46, -8]].map(([cx, cy], i) => <circle key={i} cx={cx} cy={cy} r={17} fill={C.ink} />)}
      <circle cx={-16 + eyes} cy={2} r={5} fill={C.ink} />
      <circle cx={16 + eyes} cy={2} r={5} fill={C.ink} />
      {mouthOpen ? <ellipse cx={0} cy={24} rx={9} ry={11} fill={C.ink} />
        : smug ? <path d="M-16 22 C -4 32, 10 30, 20 18" fill="none" stroke={C.ink} strokeWidth={4} strokeLinecap="round" />
        : <path d="M-10 24 L 10 24" stroke={C.ink} strokeWidth={4} strokeLinecap="round" />}
    </g>
  );
};
/** A speech bubble in ink, tail pointing at (tx, ty). */
const TBubble: React.FC<{ x: number; y: number; w: number; text: string; at: number; tx: number; ty: number; size?: number; hot?: boolean; h?: number }> = ({ x, y, w, text, at, tx, ty, size = 40, hot, h = 96 }) => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  if (f < at) return null;
  const p = spring({ frame: f - at, fps, config: { damping: 10, mass: 0.5 } });
  const wob = Math.sin((f + x) / 9) * 3;
  return (
    <g transform={`translate(${x} ${y + wob}) scale(${p})`}>
      <path d={`M${-24} ${h / 2 - 6} L ${tx - x} ${ty - y} L ${24} ${h / 2 - 6} Z`} fill={hot ? C_PAPER.orange : "#ffffff"} stroke={C.ink} strokeWidth={5} strokeLinejoin="round" />
      <rect x={-w / 2} y={-h / 2} width={w} height={h} rx={h / 2} fill={hot ? C_PAPER.orange : "#ffffff"} stroke={C.ink} strokeWidth={5} />
      <text x={0} y={size * 0.35} textAnchor="middle" fontFamily={F.serifI} fontStyle="italic" fontSize={size} fill={hot ? "#ffffff" : C_PAPER.ink}>{text}</text>
    </g>
  );
};
const T_FLOOR = 1470;
const TypesScene: React.FC<{ s: Types }> = ({ s }) => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  const b = s.beat;
  const hit = s.hitAt ?? ({ hook: 30, warmup: 20, unprepared: 40, speaker: 22, juliets: 40, sides: 20, milo: 14 } as Record<string, number>)[b];
  // Milo at the left edge of every card, watching each type go by (not on the hook or his own card)
  const watcher = b !== "hook" && b !== "milo";
  const react = b === "juliets" ? Math.min(0.9, prog(f, 10, hit + 20)) : b === "warmup" ? 0.5 : b === "sides" ? 0.4 : 0.2;
  const floor = <Ink d={`M40 ${T_FLOOR} C 360 ${T_FLOOR - 8}, 720 ${T_FLOOR + 8}, 1040 ${T_FLOOR}`} start={0} dur={12} w={8} />;
  const wall = (
    <>
      {/* the hallway: a door with the sign, a strip of skirting */}
      <Ink d="M820 700 L 820 1468 M1000 700 L 1000 1468 M820 700 L 1000 700" start={2} dur={14} w={6} color={C.inkSoft} />
      <Ink d="M40 1380 L 1040 1380" start={2} dur={12} w={4} color={C.inkSoft} />
    </>
  );
  const sway = Math.sin(f / 4) * 26;
  let body: React.ReactNode = null;
  if (b === "hook") {
    const row: [number, string, "short" | "bun" | "curly" | "long", Pose][] = [[130, "#f2c9a0", "bun", "page"], [300, "#cfe3d4", "short", "up"], [470, "#f3d9e4", "long", "page"], [640, "#dfe7ee", "curly", "phone"], [800, "#efe2c6", "short", "shrug"]];
    body = (
      <>
        <Ink d="M60 1240 L 1020 1240 M90 1240 L 90 1330 M990 1240 L 990 1330" start={0} dur={14} w={7} color={C.inkSoft} />
        {row.map(([x, sh, h, p], i) => <TPerson key={i} x={x} y={930} k={0.8} shirt={sh} hair={h} pose={p} talk={i === 2} smug={i === 4} start={i * 3} sway={p === "up" ? sway : 0} />)}
        <g transform="translate(540 700)">
          <rect x={-150} y={-46} width={300} height={92} fill="#ffffff" stroke={C.ink} strokeWidth={6} transform="rotate(-2)" />
          <text x={0} y={16} textAnchor="middle" fontFamily={F_PAPER.sans} fontWeight={600} fontSize={42} letterSpacing={6} fill={C_PAPER.orange} transform="rotate(-2)">AUDITIONS</text>
        </g>
      </>
    );
  } else if (b === "warmup") {
    body = (
      <>
        {wall}
        <TPerson x={560} y={940} k={1.25} shirt="#cfe3d4" hair="short" pose="up" talk sway={sway} tilt={Math.sin(f / 6) * 7} />
        {[0, 1, 2].map((i) => <path key={i} d={`M${400 - i * 40} ${880 - i * 30} C ${380 - i * 40} ${820 - i * 30}, ${420 - i * 40} ${770 - i * 30}, ${450 - i * 40} ${750 - i * 30}`} fill="none" stroke={C.orange} strokeWidth={6} strokeLinecap="round" opacity={0.4 + 0.6 * Math.abs(Math.sin(f / 5 + i))} />)}
        <TBubble x={700} y={700} w={420} text="MEE MAY MAH MOH" at={hit} tx={620} ty={860} size={40} />
        <TBubble x={300} y={620} w={300} text="BRRRRRR" at={hit + 22} tx={470} ty={840} size={40} />
      </>
    );
  } else if (b === "unprepared") {
    const stamp = spring({ frame: f - hit, fps, config: { damping: 9, mass: 0.6 } });
    body = (
      <>
        {wall}
        <TPerson x={560} y={940} k={1.25} shirt="#f3d9e4" hair="long" pose="shrug" smug />
        <TBubble x={600} y={700} w={560} text="I didn't prepare at all." at={30} tx={580} ty={860} size={42} />
        {f >= hit && (
          <g transform={`translate(560 1200) rotate(-12) scale(${0.3 + stamp * 0.7})`} opacity={Math.min(1, stamp * 1.4)}>
            <rect x={-230} y={-70} width={460} height={140} rx={12} fill="none" stroke={C.orange} strokeWidth={12} />
            <text x={0} y={30} textAnchor="middle" fontFamily={F_PAPER.sans} fontWeight={600} fontSize={84} letterSpacing={6} fill={C.orange}>NAILED IT</text>
          </g>
        )}
        <Spark x={330} y={1020} k={0.35} at={hit + 4} />
        <Spark x={800} y={1080} k={0.28} at={hit + 8} />
      </>
    );
  } else if (b === "speaker") {
    const rings = [0, 1, 2].map((i) => ((f + i * 8) % 24) / 24);
    body = (
      <>
        {wall}
        <TPerson x={500} y={940} k={1.25} shirt="#efe2c6" hair="curly" pose="phone" talk={f < hit} />
        {f >= hit && rings.map((r, i) => <path key={i} d={`M${740 + r * 60} ${1010 - r * 50} a ${40 + r * 50} ${40 + r * 50} 0 0 1 0 ${80 + r * 100}`} fill="none" stroke={C.orange} strokeWidth={6} opacity={1 - r} />)}
        <TBubble x={470} y={700} w={340} text="To be, or not..." at={2} tx={500} ty={860} size={40} />
        <TBubble x={720} y={810} w={560} h={110} text="MUM: LOUDER, DARLING!" at={hit} tx={720} ty={1040} size={42} hot />
      </>
    );
  } else if (b === "juliets") {
    const xs = [270, 420, 570, 720, 870];
    const at = (i: number) => (i === 0 ? 28 : hit + (i - 1) * 7);
    body = (
      <>
        {xs.map((x, i) => (
          <g key={i}>
            <Sfx name="pop" at={at(i)} vol={0.5} />
            <g transform="translate(0 300)"><Juliet x={x} start={at(i)} page="JULIET" bubble="Gallop apace" k={i} /></g>
            {f >= at(i) && (
              <g transform={`translate(${x + 40} 1260) scale(${spring({ frame: f - at(i), fps, config: { damping: 9 } })})`}>
                <circle r={30} fill={i === 4 ? C_PAPER.orange : "#ffffff"} stroke={C.ink} strokeWidth={5} />
                <text y={12} textAnchor="middle" fontFamily={F_PAPER.sans} fontWeight={600} fontSize={34} fill={i === 4 ? "#ffffff" : C.ink}>{i + 1}</text>
              </g>
            )}
          </g>
        ))}
      </>
    );
  } else if (b === "sides") {
    const look = Math.sin(f / 7);
    body = (
      <>
        {wall}
        <Ink d="M200 1250 L 900 1250 M230 1250 L 230 1340 M870 1250 L 870 1340" start={0} dur={12} w={7} color={C.inkSoft} />
        <TPerson x={340} y={1010} k={0.8} shirt="#dfe7ee" hair="bun" pose="page" />
        <TPerson x={740} y={1010} k={0.8} shirt="#f2c9a0" hair="short" pose="page" />
        {/* the inspector leans over both of them, eyes going side to side */}
        <TPerson x={540 + look * 60} y={840} k={1.05} shirt="#cfe3d4" hair="curly" pose="hips" tilt={look * 14} eyes={look * 9} />
        <TBubble x={540} y={660} w={340} text="ooh, whose is that?" at={hit} tx={540 + look * 60} ty={790} size={34} />
      </>
    );
  } else {
    // Milo's own card: the one who found a piece nobody else brought
    const o = spring({ frame: f - hit, fps, config: { damping: 13, mass: 0.7 } });
    body = (
      <>
        <AbsoluteFill style={{ background: `radial-gradient(circle 420px at 540px 1060px, rgba(232,121,43,${0.38 * o}) 0%, rgba(232,121,43,0) 100%)` }} />
        <svg viewBox="0 0 1080 1920" style={{ position: "absolute", inset: 0 }}>
          {floor}
          {[[150, "#f3d9e4", "long"], [850, "#dfe7ee", "bun"]].map(([x, sh, h], i) => <TPerson key={i} x={x as number} y={1080} k={0.7} shirt={sh as string} hair={h as "long"} pose="page" eyes={i ? -8 : 8} />)}
          <g transform="translate(540 960) scale(0.95)">
            <MiloStanding x={0} y={0} start={0} />
            <g opacity={o} transform={`translate(${-150} ${300 - o * 90}) rotate(-12)`}>
              <rect x={-40} y={-72} width={80} height={144} rx={14} fill={C_PAPER.stage} stroke={C.ink} strokeWidth={6} />
              <rect x={-24} y={-48} width={48} height={10} rx={5} fill={C_PAPER.orange} />
              <path d="M-22 -20 L 22 -20 M-22 0 L 14 0" stroke="rgba(239,230,216,0.6)" strokeWidth={5} strokeLinecap="round" />
            </g>
            <Milo x={0} y={0} r={84} hope={o} tilt={-4 + Math.sin(f / 10) * 3} start={0} tote={[170, 360]} />
          </g>
          <Spark x={300} y={820} k={0.3} at={hit + 6} />
          <Spark x={800} y={860} k={0.24} at={hit + 10} />
        </svg>
      </>
    );
    return (
      <AbsoluteFill>
        <Sfx name="cine/ping" at={hit + 2} vol={0.5} />
        {body}
        <AbsoluteFill style={{ alignItems: "center", padding: "286px 60px 0" }}>
          <Rise at={2}><Headline text={s.line} accent={s.accent ?? ""} color={C.ink} size={96} /></Rise>
        </AbsoluteFill>
      </AbsoluteFill>
    );
  }
  const sfx: Record<string, [string, number, number][]> = {
    hook: [["pop", 4, 0.4], ["pop", 10, 0.4]],
    warmup: [["boop_lo", hit, 0.5], ["boop_hi", hit + 22, 0.5]],
    unprepared: [["pop", 30, 0.5], ["thud", hit, 0.7], ["cine/ping", hit + 5, 0.4]],
    speaker: [["pop", 2, 0.4], ["cine/toing", hit, 0.55]],
    juliets: [["thud", hit + 21, 0.5]],
    sides: [["pop", hit, 0.5]],
  };
  return (
    <AbsoluteFill>
      {(sfx[b] ?? []).map(([n, a, v], i) => <Sfx key={i} name={n} at={a} vol={v} />)}
      <svg viewBox="0 0 1080 1920" style={{ position: "absolute", inset: 0 }}>
        {floor}
        {body}
        {watcher && (
          <g transform="translate(120 1080) scale(0.5)">
            <MiloStanding x={0} y={0} start={0} />
            <Milo x={0} y={0} r={84} panic={react} tilt={6 + Math.sin(f / 9) * 4} start={0} />
          </g>
        )}
      </svg>
      {/* the headline: on the hook it is the cover, there from frame 0 */}
      <AbsoluteFill style={{ alignItems: "center", padding: `${b === "hook" ? 270 : 286}px 60px 0` }}>
        <Rise at={b === "hook" ? 0 : 2}><Headline text={s.line} accent={s.accent ?? ""} color={C.ink} size={b === "hook" ? 120 : 96} /></Rise>
      </AbsoluteFill>
    </AbsoluteFill>
  );
};


// ---------- what the director says vs what they mean (2026-12-03, expectation vs reality split screen, bold look) ----------
/** Split screen: left card "THEY SAY" with the director drawn talking, right card "THEY MEAN" in ink, empty until the
 *  reveal lands with a hard punch and a thump. Milo reacts in the corner of the right card. Original drawings. */
type Says = { type: "says"; beat: "hook" | "top" | "interesting" | "fun" | "behind" | "monday"; seconds: number; line: string; accent?: string; in?: StoryTransition;
  /** what the director says (left card) */ say?: string; /** what they mean (right card, lands at hitAt) */ mean?: string;
  /** scene frame of the reveal */ hitAt?: number; /** Milo's panic, 0 to 1 */ panic?: number };
const SaysProp: React.FC<{ beat: Says["beat"]; at: number }> = ({ beat, at }) => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  if (f < at) return null;
  const p = spring({ frame: f - at, fps, config: { damping: 10, mass: 0.6 } });
  const W = "#f8f4ec", O = "#e8792b";
  let g: React.ReactNode = null;
  if (beat === "top") {
    const hand = (f - at) * 9;
    g = (<>
      <circle r={74} fill="none" stroke={W} strokeWidth={8} />
      {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map((i) => <path key={i} d="M0 -62 L 0 -52" stroke={W} strokeWidth={5} transform={`rotate(${i * 30})`} />)}
      <path d="M0 0 L 0 -46" stroke={O} strokeWidth={8} strokeLinecap="round" transform={`rotate(${-4 + Math.min(hand, 4)})`} />
      <path d="M0 0 L 0 -60" stroke={W} strokeWidth={5} strokeLinecap="round" transform={`rotate(${hand})`} />
      <text y={124} textAnchor="middle" fontFamily={F_PAPER.serif} fontWeight={600} fontSize={40} fill={O}>11:59 PM</text>
    </>);
  } else if (beat === "interesting") {
    g = (<>
      <path d="M-62 -62 L 62 62 M62 -62 L -62 62" stroke={O} strokeWidth={22} strokeLinecap="round" />
    </>);
  } else if (beat === "fun") {
    g = (<>
      <rect x={-62} y={-80} width={124} height={160} rx={6} fill={W} transform="rotate(-6)" />
      <path d="M-40 -44 L 40 -44" stroke="rgba(21,16,12,0.25)" strokeWidth={4} transform="rotate(-6)" />
      <text y={6} textAnchor="middle" fontFamily={F_PAPER.serifI} fontStyle="italic" fontSize={30} fill="#15100c" transform="rotate(-6)">notes:</text>
      <text y={54} textAnchor="middle" fontFamily={F_PAPER.serif} fontSize={40} fill={O} transform="rotate(-6)">...</text>
    </>);
  } else if (beat === "behind") {
    g = (<>
      <path d="M-70 10 C -60 -40, 60 -40, 70 10 Z" fill="#d9a35b" />
      <rect x={-72} y={8} width={144} height={18} fill="#7fb069" />
      <rect x={-72} y={26} width={144} height={14} fill="#c4473a" />
      <path d="M-72 40 L 72 40 L 66 60 L -66 60 Z" fill="#d9a35b" />
      <path d="M-90 -70 L 90 90 M90 -70 L -90 90" stroke={O} strokeWidth={16} strokeLinecap="round" />
    </>);
  } else if (beat === "monday") {
    g = (<>
      <rect x={-80} y={-80} width={160} height={160} rx={10} fill={W} />
      <rect x={-80} y={-80} width={160} height={46} rx={10} fill={O} />
      <text y={-46} textAnchor="middle" fontFamily={F_PAPER.serif} fontWeight={600} fontSize={32} fill={W}>MON</text>
      <text y={50} textAnchor="middle" fontFamily={F_PAPER.serif} fontWeight={600} fontSize={78} fill="#15100c">1</text>
      <ellipse rx={104} ry={98} fill="none" stroke={O} strokeWidth={8} transform="rotate(-8)" />
    </>);
  }
  return <g transform={`translate(720 1030) scale(${p})`}>{g}</g>;
};
const SaysScene: React.FC<{ s: Says }> = ({ s }) => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  const b = s.beat;
  const hook = b === "hook";
  const hit = s.hitAt ?? 36;
  const landed = !hook && f >= hit;
  const slam = landed ? spring({ frame: f - hit, fps, config: { damping: 9, mass: 0.5 } }) : 0;
  const shake = landed && f - hit < 8 ? Math.sin((f - hit) * 2.4) * (8 - (f - hit)) * 1.6 : 0;
  const flash = landed ? Math.max(0, 1 - (f - hit) / 5) : 0;
  const top = hook ? 760 : 330, bottom = 1400;
  const L = { x: 40, w: 440 }, R = { x: 500, w: 440 };
  const panic = s.panic ?? 0.4;
  const card = (x: number, w: number, bg: string, extra?: React.CSSProperties): React.CSSProperties => ({ position: "absolute", left: x, top, width: w, height: bottom - top, background: bg, border: "6px solid #15100c", borderRadius: 4, ...extra });
  const tag = (t: string, color: string) => <div style={{ position: "absolute", top: 24, left: 0, right: 0, textAlign: "center", fontFamily: F.serif, fontWeight: 600, fontSize: 34, letterSpacing: 6, color }}>{t}</div>;
  return (
    <AbsoluteFill>
      {!hook && <Sfx name="pop" at={3} vol={0.4} />}
      {landed && <Sfx name="punch" at={hit} vol={0.8} />}
      {hook && <><Sfx name="pop" at={6} vol={0.4} /><Sfx name="pop" at={12} vol={0.4} /></>}
      {/* the two cards */}
      <div style={card(L.x, L.w, "#f8f4ec", { transform: "rotate(-1deg)" })}>
        {tag("THEY SAY", "#e8792b")}
        {s.say && <Rise at={3} style={{ position: "absolute", top: 96, left: 26, right: 26 }}>
          <div style={{ fontFamily: F.serifI, fontStyle: "italic", fontSize: 62, lineHeight: 1.1, color: "#15100c", textAlign: "center" }}>“{s.say}”</div>
        </Rise>}
      </div>
      <div style={card(R.x, R.w, "#15100c", { transform: `rotate(1deg) translate(${shake}px, ${-shake * 0.5}px)` })}>
        {tag("THEY MEAN", "#e8792b")}
        {landed && s.mean && <div style={{ position: "absolute", top: 96, left: 26, right: 26, transform: `scale(${1.35 - 0.35 * slam})`, opacity: Math.min(1, slam * 1.6) }}>
          <div style={{ fontFamily: F.serif, fontWeight: 600, fontSize: 64, lineHeight: 1.08, color: "#f8f4ec", textAlign: "center" }}>{s.mean}</div>
        </div>}
        {hook && <div style={{ position: "absolute", top: 120, left: 0, right: 0, textAlign: "center", fontFamily: F.serif, fontWeight: 600, fontSize: 120, color: "#e8792b" }}>?</div>}
      </div>
      <svg viewBox="0 0 1080 1920" style={{ position: "absolute", inset: 0 }}>
        {/* the director, talking, on the left card */}
        <TPerson x={260} y={hook ? 1000 : 940} k={hook ? 0.95 : 1.05} shirt="#dfe7ee" hair="curly" pose="page" talk={!hook && f < hit} smug={landed} sway={0} />
        <SaysProp beat={b} at={hit + 2} />
        {/* Milo in the corner of the right card, reacting */}
        <g transform={`translate(${hook ? 720 : 840} ${hook ? 1110 : 1250}) scale(${hook ? 0.55 : 0.42})`}>
          <MiloStanding x={0} y={0} start={0} />
          <Milo x={0} y={0} r={84} panic={landed ? panic : hook ? 0.15 : 0.1} tilt={Math.sin(f / 9) * 4 + (landed ? -6 : 0)} start={0} />
        </g>
      </svg>
      {flash > 0 && <AbsoluteFill style={{ background: `rgba(255,255,255,${flash * 0.5})` }} />}
      {hook && <AbsoluteFill style={{ alignItems: "center", padding: "270px 60px 0" }}>
        <Headline text={s.line} accent={s.accent ?? ""} color={C.ink} size={116} />
      </AbsoluteFill>}
    </AbsoluteFill>
  );
};

// ---------- 2026-12-04: the nature documentary of the audition hallway (collage) ----------
/** A wildlife film of the audition hallway: a documentary viewfinder over the collage sheet, ferns in the
 *  foreground like the camera is hiding in the bushes. beats: hook (the long shot), herd (warming up as one),
 *  juliet (the sixth of the morning), listen (pretending not to listen), predator (a clipboard; the herd freezes),
 *  snag (the scarf on the fire extinguisher), trick (one survival trick: the phone), last (nobody else brought it). */
type Wild = { type: "wild"; beat: "hook" | "herd" | "juliet" | "listen" | "predator" | "snag" | "trick" | "last"; seconds: number; line: string; accent?: string; in?: StoryTransition;
  hook?: string[]; red?: number[]; hitAt?: number; label?: string; find?: { name: string; play: string; author: string; len?: string } };
const WD = { wall: "#2f6b66", wallDeep: "#24524f", floor: "#a9502f", door: "#6b3b24", doorDark: "#4a2817", fern: "#3f7a3a", fern2: "#2f5e2c", sign: "#f3ead8", ext: "#c8361b" };
const W_FL = 1330;
/** The hallway: wall, skirting, doors with little signs, the fire extinguisher, a row of chairs. */
const WHall: React.FC<{ dark?: number; ext?: number; doorOpen?: number }> = ({ dark = 0, ext = 900, doorOpen = 0 }) => (
  <g>
    <rect width={1080} height={1920} fill={WD.wall} filter="url(#fibre)" />
    <rect x={-30} y={W_FL - 40} width={1140} height={44} fill={WD.wallDeep} filter="url(#tornS)" />
    {[150, 560].map((dx, k) => (
      <g key={k}>
        <rect x={dx} y={W_FL - 560} width={210} height={524} fill={WD.doorDark} filter="url(#torn)" />
        <rect x={dx + 10} y={W_FL - 550} width={190} height={514} fill={WD.door} filter="url(#tornS)" transform={k === 1 && doorOpen > 0 ? `translate(${dx + 10} 0) scale(${1 - doorOpen * 0.75} 1) translate(${-(dx + 10)} 0)` : undefined} />
        <g transform={`rotate(${k ? 2 : -2} ${dx + 105} ${W_FL - 620})`}><rect x={dx + 5} y={W_FL - 660} width={200} height={70} fill={WD.sign} filter="url(#tornS)" />
          <text x={dx + 105} y={W_FL - 612} textAnchor="middle" fontFamily="ArchivoBlack" fontSize={30} fill={CP.ink}>{k ? "AUDITIONS" : "STUDIO B"}</text></g>
      </g>
    ))}
    {/* the fire extinguisher on its bracket */}
    <g transform={`translate(${ext} ${W_FL - 330})`} filter="url(#torn)">
      <rect x={-10} y={-20} width={20} height={30} fill={CP.ink} />
      <rect x={-36} y={0} width={72} height={190} rx={30} fill={WD.ext} />
      <rect x={-30} y={70} width={60} height={50} fill={CP.cream} />
      <path d="M 20 10 q 50 20 30 90" fill="none" stroke={CP.ink} strokeWidth={12} strokeLinecap="round" />
    </g>
    <rect x={-30} y={W_FL} width={1140} height={700} fill={WD.floor} filter="url(#torn)" />
    {dark > 0 && <rect width={1080} height={1920} fill="#0d1414" opacity={dark} />}
  </g>
);
/** The ferns in front of the lens and the documentary viewfinder (corners, a blinking REC). */
const WFerns: React.FC<{ sway?: number }> = ({ sway = 0 }) => {
  const f = useCurrentFrame();
  const leaf = (x: number, y: number, r: number, c: string, k: number) => (
    <g key={k} transform={`translate(${x} ${y}) rotate(${r + Math.sin((f + k * 13) / 11) * (3 + sway)})`}>
      <path d="M0 0 C -30 -160, -10 -330, 0 -420 C 10 -330, 30 -160, 0 0 Z" fill={c} filter="url(#torn)" />
    </g>);
  return <g>{[[-20, 1990, 24, WD.fern2], [40, 1990, 8, WD.fern], [110, 2000, -10, WD.fern2], [1100, 1990, -24, WD.fern2], [1040, 1990, -6, WD.fern], [970, 2010, 14, WD.fern2]].map(([x, y, r, c], k) => leaf(x as number, y as number, r as number, c as string, k))}</g>;
};
const WFinder: React.FC = () => {
  const f = useCurrentFrame();
  const c = "rgba(251,247,238,0.85)", L = 70, m = 56, top = 150, bot = 1500;
  return (
    <g>
      {[[m, top, 1, 1], [1080 - m, top, -1, 1], [m, bot, 1, -1], [1080 - m, bot, -1, -1]].map(([x, y, sx, sy], k) => (
        <path key={k} d={`M${x} ${y + sy * L} L${x} ${y} L${x + sx * L} ${y}`} fill="none" stroke={c} strokeWidth={7} />))}
      {Math.floor(f / 15) % 2 === 0 && <circle cx={m + 40} cy={top + 44} r={13} fill={CP.red} />}
      <text x={m + 64} y={top + 56} fontFamily="ArchivoBlack" fontSize={32} fill={c}>REC</text>
    </g>
  );
};
/** A field guide tag: Archivo heading, Caveat note, on a torn card. */
const WTag: React.FC<{ x: number; y: number; head: string; note?: string; at?: number; rot?: number; w?: number }> = ({ x, y, head, note, at = 0, rot = -3, w = 420 }) => (
  <Place at={at} x={x} y={y}>
    <g transform={`rotate(${rot})`}>
      <rect x={-w / 2} y={-62} width={w} height={note ? 150 : 100} fill={CP.cream} filter="url(#torn)" />
      <text x={0} y={-2} textAnchor="middle" fontFamily="ArchivoBlack" fontSize={40} fill={CP.red}>{head}</text>
      {note && <text x={0} y={60} textAnchor="middle" fontFamily="Caveat" fontSize={50} fill={CP.ink}>{note}</text>}
    </g>
  </Place>
);
const WildScene: React.FC<{ s: Wild }> = ({ s }) => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  const N = Math.round(s.seconds * fps);
  const b = s.beat;
  const hit = s.hitAt ?? ({ hook: 30, herd: 10, juliet: 34, listen: 30, predator: 26, snag: 14, trick: 10, last: 16 } as Record<string, number>)[b];
  const talk = 0.35 + 0.4 * Math.abs(Math.sin(f / 2.4));
  const crowd = [
    { dress: "#7b3f6a", hair: CP.hair2, skin: CP.skin, hs: "long" as const, outfit: "dress" as const },
    { dress: CP.green, hair: CP.hair, skin: CP.skin3, hs: "short" as const, outfit: "trousers" as const },
    { dress: CP.mustard, hair: "#8a3b1e", skin: CP.skin2, hs: "bun" as const, outfit: "dress" as const },
    { dress: CP.navy, hair: CP.hair, skin: CP.skin2, hs: "curly" as const, outfit: "trousers" as const },
    { dress: CP.pink, hair: CP.hair2, skin: CP.skin3, hs: "long" as const, outfit: "dress" as const },
  ];
  const title = s.line ? <CTitle text={s.line} accent={s.accent} y={262} /> : null;
  const frame = (inner: React.ReactNode, opts?: { dark?: number; doorOpen?: number; ext?: number }) => (
    <svg viewBox="0 0 1080 1920" style={{ position: "absolute", inset: 0 }}>
      <WHall dark={opts?.dark} doorOpen={opts?.doorOpen} ext={opts?.ext} />
      {inner}
      <WFerns />
      <WFinder />
    </svg>
  );
  if (b === "hook") {
    const lf = f - PREROLL;
    const px = 880 + Math.sin(f / 10) * 60;
    return (
      <AbsoluteFill>
        <Sfx name="cine/room" at={PREROLL} vol={0.25} />
        <Sfx name="cine/plink" at={PREROLL + 3} vol={0.35} />
        {frame(<>
          {crowd.map((p, k) => <CPerson key={k} x={110 + k * 140} y={W_FL + 60 + (k % 2) * 10} s={0.46} dress={p.dress} hair={p.hair} skin={p.skin} hairStyle={p.hs} outfit={p.outfit} arms={k % 2 ? "script" : "wave"} seed={k} talk={0.3 + 0.4 * Math.abs(Math.sin((f + k * 7) / 2.6))} />)}
          <CMilo x={px} y={W_FL + 80} s={0.5} panic={0.25} flip={Math.cos(f / 10) < 0} talk={lf > 4 ? 0 : 0} />
        </>)}
        <CHook lines={s.hook ?? [s.line]} red={s.red} y={262} size={74} />
      </AbsoluteFill>
    );
  }
  if (b === "herd") {
    // four actors warming up in sync: arms up, arms on hips, on the beat ("as one")
    const up = Math.floor(f / 9) % 2 === 0;
    return (
      <AbsoluteFill>
        {Array.from({ length: Math.floor(N / 9) }).map((_, k) => <Sfx key={k} name="pop" at={k * 9 + 1} vol={0.22} />)}
        {frame(<>
          {crowd.slice(0, 4).map((p, k) => (
            <g key={k} transform={`translate(0 ${up ? -14 : 0})`}>
              <CPerson x={170 + k * 230} y={W_FL + 130} s={0.66} dress={p.dress} hair={p.hair} skin={p.skin} hairStyle={p.hs} outfit={p.outfit} arms={up ? "wave" : "hip"} seed={0} talk={up ? 0.9 : 0.2} />
            </g>))}
          <WTag x={540} y={720} head="THE HERD" note="very loud, very together" at={hit} rot={-2} w={560} />
        </>)}
        {title}
      </AbsoluteFill>
    );
  }
  if (b === "juliet") {
    return (
      <AbsoluteFill>
        <Sfx name="pop" at={6} vol={0.35} />
        <Sfx name="punch" at={hit} vol={0.7} />
        {frame(<>
          {/* five Juliets behind, all on the same page */}
          {crowd.map((p, k) => <CPerson key={k} x={110 + k * 210} y={W_FL + 40} s={0.42} dress={p.dress} hair={p.hair} skin={p.skin} hairStyle="long" outfit="dress" arms="script" seed={k + 2} talk={0.3 + 0.4 * Math.abs(Math.sin((f + k * 5) / 2.4))} />)}
          {/* the sixth, up front */}
          <Place at={4} x={0} y={0}><CPerson x={560} y={W_FL + 230} s={0.86} dress={CP.red} hair={CP.hair2} skin={CP.skin} hairStyle="long" outfit="dress" arms="script" seed={9} talk={talk} /></Place>
          <WTag x={560} y={720} head="COMMON JULIET" note="sixth sighting today" at={hit} rot={3} w={600} />
        </>)}
        {title}
      </AbsoluteFill>
    );
  }
  if (b === "listen") {
    const lean = 6 * cease(f, 4, 20) + Math.sin(f / 5) * 1.5;
    return (
      <AbsoluteFill>
        <Sfx name="cine/tick" at={hit} vol={0.4} />
        {frame(<>
          {/* two actors gossiping on the right; little sound arcs fly left to Milo's ear */}
          <CPerson x={760} y={W_FL + 180} s={0.68} dress={crowd[0].dress} hair={crowd[0].hair} skin={crowd[0].skin} hairStyle="bun" outfit="dress" arms="hip" seed={3} talk={talk} />
          <CPerson x={940} y={W_FL + 190} s={0.68} dress={crowd[3].dress} hair={crowd[3].hair} skin={crowd[3].skin} hairStyle="curly" outfit="trousers" arms="down" seed={4} talk={0.3 + 0.4 * Math.abs(Math.sin((f + 4) / 2.2))} />
          {[0, 1, 2].map((k) => { const t = ((f + k * 8) % 24) / 24; return <path key={k} d={`M${640 - t * 260} ${1020 - k * 4} q 18 30 0 60`} fill="none" stroke={CP.cream} strokeWidth={8} opacity={1 - t} strokeLinecap="round" />; })}
          <g transform={`rotate(${lean} 300 ${W_FL + 200})`}><CMilo x={300} y={W_FL + 200} s={0.78} panic={0.1} flip tote={false} /></g>
                    <CNote text="(listening)" x={430} y={860} rot={5} size={60} at={hit} />
        </>)}
        {title}
      </AbsoluteFill>
    );
  }
  if (b === "predator") {
    const open = cease(f, 20, 32);
    const enter = cease(f, 28, 42);
    const frozen = f >= hit;
    const shake = frozen && f - hit < 8 ? Math.sin((f - hit) * 2.6) * (8 - (f - hit)) * 1.4 : 0;
    const herd = crowd.slice(0, 3).map((p, k) => (
      <CPerson key={k} x={110 + k * 170} y={W_FL + 150} s={0.6} dress={p.dress} hair={p.hair} skin={p.skin} hairStyle={p.hs} outfit={p.outfit} arms={k === 1 ? "wave" : "script"} seed={k} talk={frozen ? 0 : talk} />));
    return (
      <AbsoluteFill style={{ transform: `translate(${shake}px, 0)` }}>
        <Sfx name="cine/switch" at={22} vol={0.4} />
        <Sfx name="punch" at={hit} vol={0.85} />
        {frame(<>
          {frozen ? <Freeze frame={hit}>{herd}</Freeze> : herd}
          <g transform={`translate(${(1 - enter) * 140} 0)`}>
            <CPerson x={700} y={W_FL + 120} s={0.74} dress={CP.ink} top="#3b3b3b" hair={CP.hair} skin={CP.skin} hairStyle="short" outfit="trousers" arms="script" seed={6} talk={f > hit - 8 && f < hit + 10 ? 0.9 : 0} />
            {/* the clipboard */}
            <g transform={`translate(700 ${W_FL + 120 - 0.74 * 250}) rotate(-4)`} filter="url(#torn)">
              <rect x={-62} y={-72} width={124} height={150} fill="#8a5a3c" />
              <rect x={-50} y={-56} width={100} height={124} fill={CP.white} />
              <rect x={-22} y={-84} width={44} height={22} fill="#b8b8b8" />
            </g>
          </g>
          {frozen && <CNote text="Next!" x={720} y={860} rot={-4} size={78} at={hit} />}
          <WTag x={300} y={760} head="CASTING" note="the herd freezes" at={hit + 6} rot={-3} w={500} />
        </>, { doorOpen: open })}
        {frozen && f - hit < 5 && <AbsoluteFill style={{ background: `rgba(255,255,255,${(1 - (f - hit) / 5) * 0.4})` }} />}
        {title}
      </AbsoluteFill>
    );
  }
  if (b === "snag") {
    const MX = 640, MY = W_FL + 190, MS = 0.78;
    const tug = cease(f, hit, hit + 8), wob = f >= hit ? Math.sin(f / 2.2) * 2.5 : 0;
    const lean = 10 * tug + wob;
    const rad = (lean * Math.PI) / 180, nx0 = -62 * MS, ny0 = -392 * MS;
    const nx = MX + nx0 * Math.cos(rad) - ny0 * Math.sin(rad), ny = MY + nx0 * Math.sin(rad) + ny0 * Math.cos(rad);
    const EX = 250, EY = W_FL - 330 + 90;
    return (
      <AbsoluteFill>
        <Sfx name="cine/toing" at={hit} vol={0.55} />
        <Sfx name="thud" at={hit + 6} vol={0.4} />
        {frame(<>
          <path d={`M${nx} ${ny} Q ${(nx + EX) / 2} ${ny - 30 + 40 * (1 - tug)} ${EX + 30} ${EY - 60}`} fill="none" stroke={CP.mustard} strokeWidth={30} strokeLinecap="round" filter="url(#tornS)" />
          <g transform={`rotate(${lean} ${MX} ${MY})`}><CMilo x={MX} y={MY} s={MS} panic={f >= hit ? 0.9 : 0.3} talk={f >= hit ? talk : 0} /></g>
          <CNote text="snag." x={300} y={840} rot={-6} size={64} at={hit + 4} />
        </>, { ext: EX })}
        {title}
      </AbsoluteFill>
    );
  }
  if (b === "trick") {
    const glow = cease(f, hit, hit + 16);
    return (
      <AbsoluteFill>
        <Sfx name="riser" at={Math.max(0, (s.count?.[0] ?? 30) - 30)} vol={0.5} />
        <Sfx name="cine/ping" at={hit + 8} vol={0.45} />
        {frame(<>
          <circle cx={430} cy={W_FL - 230} r={90 + glow * 220} fill="#f6d9a0" opacity={0.35 * glow} />
          {[0, 1, 2, 3, 4, 5].map((k) => { const a = (k / 6) * Math.PI * 2 + f / 12, r = 160 + 40 * Math.sin(f / 6 + k);
            return <path key={k} d="M0 -16 L4 -4 L16 0 L4 4 L0 16 L-4 4 L-16 0 L-4 -4 Z" fill={CP.mustard} opacity={glow} transform={`translate(${430 + Math.cos(a) * r} ${W_FL - 230 + Math.sin(a) * r}) scale(${1 + 0.3 * Math.sin(f / 3 + k)})`} />; })}
          <CMilo x={560} y={W_FL + 200} s={0.8} phone={1} panic={0.1} />
        </>, { dark: 0.45 })}
        {title}
      </AbsoluteFill>
    );
  }
  // last: back in the hallway, the herd on Juliet, Milo with the one nobody else brought
  const fd = s.find;
  return (
    <AbsoluteFill>
      <Sfx name="pop" at={hit} vol={0.4} />
      <Sfx name="cine/chime" at={hit + 10} vol={0.35} />
      {frame(<>
        {crowd.slice(0, 4).map((p, k) => <CPerson key={k} x={100 + k * 150} y={W_FL + 110} s={0.5} dress={p.dress} hair={p.hair} skin={p.skin} hairStyle="long" outfit={p.outfit} arms="script" seed={k} talk={0.3 + 0.4 * Math.abs(Math.sin((f + k * 6) / 2.4))} />)}
        <CMilo x={850} y={W_FL + 200} s={0.72} panic={0} talk={0} />
        {fd && (
          <Place at={hit} x={540} y={760}>
            <g transform="rotate(-2)">
              <rect x={-330} y={-120} width={660} height={260} fill={CP.cream} filter="url(#torn)" />
              <text x={0} y={-46} textAnchor="middle" fontFamily="ArchivoBlack" fontSize={34} fill={CP.red}>RARE SPECIES</text>
              <text x={0} y={22} textAnchor="middle" fontFamily="ArchivoBlack" fontSize={60} fill={CP.ink}>{fd.name.toUpperCase()}</text>
              <text x={0} y={80} textAnchor="middle" fontFamily="Caveat" fontSize={48} fill={CP.ink}>{fd.play}, {fd.author}</text>
              <text x={0} y={126} textAnchor="middle" fontFamily="Caveat" fontSize={40} fill={CP.ink}>{fd.len ? `${fd.len}, ` : ""}seen in this hallway: once</text>
            </g>
          </Place>
        )}
      </>)}
      {title}
    </AbsoluteFill>
  );
};

// ---------- the cast group chat (2026-12-06, wildcard fake text conversation, paper look) ----------
/** A shareable fake group chat the night before opening: a drawn phone, messages pop in one by one with
 *  typing dots first, the chat scrolls as it fills, the director's "one small note" is a wall of text,
 *  Milo's own message carries a real Ghost Light screenshot, read receipts tick up. The people are roles,
 *  never real people. Original drawings; the only real image is the app screenshot. */
type ChatMsg = { who: string; text?: string; me?: boolean; wall?: boolean; img?: string; read?: string };
type Chat = { type: "chat"; beat: string; seconds: number; line: string; accent?: string; in?: StoryTransition;
  /** every message in the chat so far; the last `fresh` ones arrive in this scene */ msgs: ChatMsg[]; fresh?: number;
  /** the clock in the phone's status bar */ time?: string; /** the big tag above the phone (who is typing) */ tag?: string;
  /** scene frame the (first) fresh message lands */ hitAt?: number; /** Milo's face beside the tag, grinning */ milo?: boolean };
const CHAT_WALL = "1. Act one. More energy. 2. Act two. Less energy. 3. Whoever keeps touching the sofa, stop. 4. The pause before the kiss is now a pause. 5. Everyone in the dance, smile with your eyes, not your teeth. 6. Act three is fine. 7. Actually act three. 8. Projection. 9. Remember why we do this. 10. Bring the energy back from act one. 11. Call is still 5:30. 12. Love you all, sleep.";
const ChatBubble: React.FC<{ m: ChatMsg; at: number; fresh: boolean }> = ({ m, at, fresh }) => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  if (fresh && f < at) return null;
  const p = fresh ? spring({ frame: f - at, fps, config: { damping: 12, mass: 0.5 } }) : 1;
  const bg = m.me ? C_PAPER.orange : "#ffffff";
  return (
    <div style={{ display: "flex", flexDirection: "column", alignItems: m.me ? "flex-end" : "flex-start", margin: "0 0 18px", transform: `scale(${0.6 + 0.4 * p})`, transformOrigin: m.me ? "right bottom" : "left bottom", opacity: Math.min(1, p * 1.6) }}>
      {!m.me && <div style={{ fontFamily: F_PAPER.sans, fontWeight: 700, fontSize: 26, letterSpacing: 2, color: C_PAPER.orange, margin: "0 0 6px 18px" }}>{m.who.toUpperCase()}</div>}
      {m.text && (
        <div style={{ maxWidth: m.wall ? 560 : 520, background: bg, border: `5px solid ${C_PAPER.ink}`, borderRadius: 34, borderBottomLeftRadius: m.me ? 34 : 8, borderBottomRightRadius: m.me ? 8 : 34,
          padding: m.wall ? "22px 28px" : "18px 28px", fontFamily: m.wall ? F_PAPER.sans : F_PAPER.serif, fontWeight: m.wall ? 500 : 600, fontSize: m.wall ? 30 : 46, lineHeight: m.wall ? 1.38 : 1.15, color: m.me ? "#ffffff" : C_PAPER.ink }}>
          {m.text}
        </div>
      )}
      {m.img && (
        <div style={{ marginTop: 10, border: `5px solid ${C_PAPER.ink}`, borderRadius: 26, overflow: "hidden", width: 230, height: 498, background: "#120d0b" }}>
          <Img src={staticFile(m.img)} style={{ width: 230, height: 498, objectFit: "cover", objectPosition: "top" }} />
        </div>
      )}
      {m.read && <div style={{ fontFamily: F_PAPER.sans, fontSize: 24, color: C_PAPER.inkSoft, margin: "6px 12px 0" }}>{m.read}</div>}
    </div>
  );
};
const ChatScene: React.FC<{ s: Chat }> = ({ s }) => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  const fresh = s.fresh ?? 1;
  const hit = s.hitAt ?? 16;
  const n = s.msgs.length;
  const firstFresh = n - fresh;
  const at = (i: number) => hit + (i - firstFresh) * 26;
  const typing = fresh > 0 && f < hit && s.beat !== "hook";
  const hook = s.beat === "hook";
  // the director's wall scrolls up past the top of the phone
  const wallIdx = s.msgs.findIndex((m) => m.wall);
  const wallFresh = wallIdx >= firstFresh && wallIdx >= 0;
  const scroll = wallFresh && f >= at(wallIdx) ? interpolate(f, [at(wallIdx) + 4, at(wallIdx) + 70], [520, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: Easing.inOut(Easing.cubic) }) : 0;
  const tagP = spring({ frame: f - 2, fps, config: { damping: 11, mass: 0.5 } });
  const PH_TOP = 640, PH_L = 110, PH_W = 790, PH_H = 860;
  return (
    <AbsoluteFill>
      {fresh > 0 && s.msgs.slice(firstFresh).map((m, k) => <Sfx key={k} name="pop" at={at(firstFresh + k)} vol={0.6} />)}
      {typing && <Sfx name="typing" at={1} vol={0.3} frames={Math.max(4, hit - 2)} />}
      {wallFresh && <Sfx name="thud" at={at(wallIdx) + 2} vol={0.5} />}
      {hook ? (
        <AbsoluteFill style={{ alignItems: "center", padding: "280px 70px 0" }}><Headline text={s.line} accent={s.accent ?? ""} color={C.ink} size={96} /></AbsoluteFill>
      ) : (
        <div style={{ position: "absolute", top: 300, left: 0, right: 0, textAlign: "center" }}>
          <div style={{ fontFamily: F.type, fontSize: 40, letterSpacing: 6, color: C.orange }}>{s.time ?? ""}</div>
          <div style={{ fontFamily: F.serif, fontWeight: 600, fontSize: 104, lineHeight: 1.05, color: C.ink, transform: `scale(${1.25 - 0.25 * tagP})`, opacity: Math.min(1, tagP * 1.5) }}>{s.milo ? "" : s.tag}</div>
        </div>
      )}
      {s.milo && (
        <svg viewBox="0 0 1080 1920" style={{ position: "absolute", inset: 0 }}>
          <Milo x={540} y={478} r={78} hope={1} tilt={Math.sin(f / 9) * 6} start={0} />
        </svg>
      )}
      {/* the phone */}
      <div style={{ position: "absolute", left: PH_L, top: PH_TOP, width: PH_W, height: PH_H, background: PAPER_FILL, border: `8px solid ${C.ink}`, borderRadius: 64, overflow: "hidden", boxShadow: "0 18px 40px rgba(33,26,21,0.18)" }}>
        <div style={{ position: "absolute", left: 0, right: 0, top: 0, height: 128, borderBottom: `5px solid ${C.ink}`, background: "#ffffff", zIndex: 2, display: "flex", alignItems: "center", padding: "0 34px", gap: 22 }}>
          <div style={{ width: 70, height: 70, borderRadius: 35, background: C_PAPER.orange, border: `5px solid ${C.ink}`, display: "flex", alignItems: "center", justifyContent: "center", fontFamily: F.serif, fontWeight: 600, fontSize: 34, color: "#ffffff" }}>OC</div>
          <div>
            <div style={{ fontFamily: F_PAPER.sans, fontWeight: 700, fontSize: 34, color: C_PAPER.ink }}>Opening night cast</div>
            <div style={{ fontFamily: F_PAPER.sans, fontSize: 24, color: C_PAPER.inkSoft }}>{typing ? `${s.msgs[firstFresh]?.who ?? ""} is typing...` : "14 people"}</div>
          </div>
        </div>
        <div style={{ position: "absolute", left: 26, right: 26, top: 128, bottom: 24, display: "flex", flexDirection: "column", justifyContent: "flex-end", overflow: "hidden" }}>
          <div style={{ transform: `translateY(${scroll}px)` }}>
            {s.msgs.map((m, i) => (
              <ChatBubble key={i} m={m.wall ? { ...m, text: CHAT_WALL } : m} at={at(i)} fresh={i >= firstFresh} />
            ))}
            {typing && (
              <div style={{ display: "inline-flex", gap: 12, background: "#ffffff", border: `5px solid ${C_PAPER.ink}`, borderRadius: 34, padding: "22px 30px", marginBottom: 18 }}>
                {[0, 1, 2].map((k) => <div key={k} style={{ width: 18, height: 18, borderRadius: 9, background: C_PAPER.ink, opacity: 0.3 + 0.7 * Math.max(0, Math.sin((f - k * 4) / 3)) }} />)}
              </div>
            )}
          </div>
        </div>
      </div>
    </AbsoluteFill>
  );
};
// ---------- the understudy (2026-12-07, POV with a ticking clock, noir look) ----------
/** Noon to 7:30: the lead lost their voice and the understudy is on tonight. Every beat carries the clock at
 *  the top (a ticking face and the time), the moment drawn below: the phone call, the costume three sizes too
 *  big, lines on the bus (then the real Ghost Light run screen), the cast hugging him like he is off to war,
 *  the wings with his heart thumping, the curtain going up and the first line, PERFECT. Original drawings. */
type Under = { type: "under"; beat: "hook" | "call" | "costume" | "bus" | "hugs" | "wings" | "curtain"; seconds: number; line: string; accent?: string; in?: StoryTransition;
  /** the clock: "12:04" and its label ("THE CALL") */ time?: string; label?: string; /** a short line drawn in the scene */ quote?: string;
  /** scene frame of the turn (the stamp) */ hitAt?: number };
const UnderClock: React.FC<{ time: string; label?: string }> = ({ time, label }) => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  const p = spring({ frame: f, fps, config: { damping: 11, mass: 0.5 } });
  const [h, m] = time.split(":").map((t) => parseInt(t, 10));
  const tick = Math.floor(f / 15);
  const ma = ((m + tick * 0.5) / 60) * 360, ha = (((h % 12) + m / 60) / 12) * 360;
  return (
    <div style={{ position: "absolute", top: 262, left: 0, right: 0, display: "flex", justifyContent: "center", alignItems: "center", gap: 30, transform: `scale(${1.25 - 0.25 * p})`, opacity: Math.min(1, p * 1.5) }}>
      <svg width={120} height={120} viewBox="-60 -60 120 120">
        <circle r={52} fill={PAPER_FILL} stroke={C.ink} strokeWidth={6} />
        {Array.from({ length: 12 }).map((_, i) => <path key={i} d="M0 -44 L 0 -36" stroke={C.ink} strokeWidth={4} transform={`rotate(${i * 30})`} />)}
        <path d="M0 0 L 0 -24" stroke={C.ink} strokeWidth={7} strokeLinecap="round" transform={`rotate(${ha})`} />
        <path d="M0 0 L 0 -38" stroke={C.orange} strokeWidth={5} strokeLinecap="round" transform={`rotate(${ma})`} />
        <circle r={5} fill={C.ink} />
      </svg>
      <div>
        <div style={{ fontFamily: F.serif, fontWeight: 600, fontSize: 118, lineHeight: 1, color: C.ink }}>{time}<span style={{ fontSize: 54, color: C.orange }}> PM</span></div>
        {label && <div style={{ fontFamily: F.type, fontSize: 34, letterSpacing: 7, color: C.orange, marginTop: 6 }}>{label}</div>}
      </div>
    </div>
  );
};
/** A cast mate: a plain outline person, arms out for the hug. */
const UnderMate: React.FC<{ x: number; y: number; s?: number; lean?: number; hair?: "long" | "short" | "bun"; arms?: number }> = ({ x, y, s = 1, lean = 0, hair = "short", arms = 1 }) => (
  <g transform={`translate(${x} ${y}) rotate(${lean}) scale(${s})`}>
    <path d="M-70 120 C -70 40, 70 40, 70 120 L 80 400 L -80 400 Z" fill={PAPER_FILL} stroke={C.ink} strokeWidth={6} strokeLinejoin="round" />
    <circle cx={0} cy={0} r={58} fill="#e9c3a2" stroke={C.ink} strokeWidth={6} />
    {hair === "long" && <path d="M-62 -6 C -70 -80, 70 -80, 62 -6 L 66 90 L 40 90 L 44 0 C 20 -30, -20 -30, -44 0 L -40 90 L -66 90 Z" fill={DARK() ? "#5a3e2e" : C.ink} stroke={C.ink} strokeWidth={5} />}
    {hair === "short" && <path d="M-58 -10 C -60 -76, 60 -76, 58 -10 C 30 -40, -30 -40, -58 -10 Z" fill={DARK() ? "#3d342c" : C.ink} stroke={C.ink} strokeWidth={5} />}
    {hair === "bun" && <><circle cx={0} cy={-70} r={26} fill="#8a5a3a" stroke={C.ink} strokeWidth={5} /><path d="M-58 -10 C -60 -76, 60 -76, 58 -10 C 30 -40, -30 -40, -58 -10 Z" fill="#8a5a3a" stroke={C.ink} strokeWidth={5} /></>}
    <path d="M-20 18 Q 0 32 20 18" stroke="#15100c" strokeWidth={5} fill="none" strokeLinecap="round" />
    <path d="M-22 -6 L -22 2 M22 -6 L 22 2" stroke="#15100c" strokeWidth={6} strokeLinecap="round" />
    <path d={`M-66 130 C -120 ${190 - arms * 60}, -150 ${230 - arms * 120}, -170 ${260 - arms * 140} M66 130 C 120 ${190 - arms * 60}, 150 ${230 - arms * 120}, 170 ${260 - arms * 140}`} stroke={C.ink} strokeWidth={10} fill="none" strokeLinecap="round" />
  </g>
);
const UnderScene: React.FC<{ s: Under }> = ({ s }) => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  const b = s.beat;
  const hit = s.hitAt ?? 40;
  const after = f >= hit;
  const q = (at: number, text: string, top: number, size = 58) => (
    <Rise at={at} style={{ position: "absolute", top, left: 80, right: 160 }}>
      <div style={{ fontFamily: F.serifI, fontStyle: "italic", fontSize: size, lineHeight: 1.12, color: C.ink, textAlign: "center" }}>“{text}”</div>
    </Rise>
  );
  const phone = (x: number, y: number, rot: number, buzz: number) => (
    <g transform={`translate(${x + Math.sin(f * 2.3) * buzz} ${y}) rotate(${rot + Math.sin(f * 3.1) * buzz})`}>
      <rect x={-46} y={-86} width={92} height={172} rx={16} fill="#15100c" stroke={C.ink} strokeWidth={6} />
      <rect x={-36} y={-70} width={72} height={130} rx={6} fill={buzz > 0 ? C.orange : "#2b2622"} />
    </g>
  );
  let art: React.ReactNode = null;
  let over: React.ReactNode = null;
  let sfx: React.ReactNode = null;
  if (b === "hook") {
    // noon, the phone buzzing on the table, Milo frozen mid sandwich
    const ring = f % 24 < 14 ? 6 : 0;
    art = (<>
      <path d="M120 1380 L 960 1380" stroke={C.ink} strokeWidth={8} strokeLinecap="round" />
      <MiloStanding x={380} y={1000} start={0} legs={0} />
      <Milo x={380} y={1000} r={92} panic={0.7} tilt={Math.sin(f / 8) * 4} start={0} />
      <g transform="translate(700 1330)">{phone(0, 0, -78, ring)}</g>
      {ring > 0 && [0, 1, 2].map((i) => <path key={i} d={`M${760 + i * 26} ${1200 - i * 20} q 20 -30 0 -60`} stroke={C.orange} strokeWidth={6} fill="none" strokeLinecap="round" opacity={0.8 - i * 0.2} />)}
      <text x={700} y={1180} textAnchor="middle" fontFamily={F.type} fontSize={34} fill={C.orange} letterSpacing={3}>STAGE MANAGER</text>
    </>);
    over = <AbsoluteFill style={{ alignItems: "center", padding: "280px 60px 0" }}><Headline text={s.line} accent={s.accent ?? ""} color={C.ink} size={96} /></AbsoluteFill>;
    sfx = <><Sfx name="cine/ping" at={2} vol={0.4} /><Sfx name="cine/ping" at={26} vol={0.4} /><Sfx name="cine/ping" at={50} vol={0.4} /></>;
  } else if (b === "call") {
    art = (<>
      <MiloStanding x={540} y={900} start={0} legs={0} />
      <Milo x={540} y={900} r={100} panic={after ? 1 : 0.4} tilt={after ? Math.sin(f / 2) * 2 : -4} start={0} />
      <g transform="translate(668 890)">{phone(0, 0, 14, 0)}</g>
      {after && <text x={540} y={760} textAnchor="middle" fontFamily={F.serif} fontWeight={600} fontSize={150} fill={C.orange}
        transform={`translate(540 700) scale(${1.4 - 0.4 * spring({ frame: f - hit, fps, config: { damping: 9, mass: 0.5 } })}) translate(-540 -700)`}>!!</text>}
    </>);
    over = <>{s.quote && q(8, s.quote, 1380, 64)}</>;
    sfx = <><Sfx name="cine/tick" at={0} vol={0.5} />{after && <Sfx name="punch" at={hit} vol={0.6} />}</>;
  } else if (b === "costume") {
    // the mirror and the lead's costume: shoulders past his elbows, sleeves past his hands, the hem on the floor
    const sag = Math.sin(f / 10) * 3;
    art = (<>
      <rect x={200} y={560} width={680} height={900} rx={340} fill={PAPER_FILL} stroke={C.ink} strokeWidth={8} />
      <rect x={224} y={584} width={632} height={852} rx={316} fill="none" stroke="rgba(241,236,226,0.18)" strokeWidth={4} />
      {[0, 1, 2, 3, 4, 5].map((i) => <circle key={i} cx={540 + Math.cos(Math.PI + i * Math.PI / 5) * 360} cy={900 + Math.sin(Math.PI + i * Math.PI / 5) * 360} r={14} fill="#f2c46b" opacity={0.6 + 0.4 * Math.sin(f / 6 + i)} />)}
      <g transform={`translate(0 ${sag})`}>
        <path d="M330 1110 C 360 1050, 720 1050, 750 1110 L 800 1450 L 280 1450 Z" fill="#2a2a3a" stroke={C.ink} strokeWidth={7} strokeLinejoin="round" />
        <path d="M335 1115 C 280 1200, 250 1320, 262 1430 L 330 1430 C 330 1330, 350 1240, 380 1180" fill="#2a2a3a" stroke={C.ink} strokeWidth={6} />
        <path d="M745 1115 C 800 1200, 830 1320, 818 1430 L 750 1430 C 750 1330, 730 1240, 700 1180" fill="#2a2a3a" stroke={C.ink} strokeWidth={6} />
        {[1180, 1260, 1340].map((y) => <circle key={y} cx={540} cy={y} r={11} fill={C.orange} />)}
        <g transform="translate(660 1150) rotate(10)"><rect x={-56} y={-26} width={112} height={52} fill="#fffdf7" stroke={C.ink} strokeWidth={4} />
          <text y={10} textAnchor="middle" fontFamily={F.type} fontSize={26} fill="#15100c">LEAD</text>
          {after && <path d="M-48 2 L 48 -4" stroke={C.orange} strokeWidth={6} strokeLinecap="round" />}
        </g>
        {after && <text x={700} y={1110} fontFamily={F.serifI} fontStyle="italic" fontSize={46} fill={C.orange} transform="rotate(8 700 1110)">Milo</text>}
      </g>
      <Milo x={540} y={980} r={84} panic={0.5} tilt={-6 + sag} start={0} />
    </>);
    over = <>{s.quote && q(8, s.quote, 1400, 54)}</>;
    sfx = <><Sfx name="cine/tick" at={0} vol={0.5} />{after && <Sfx name="pencil_short" at={hit} vol={0.5} />}</>;
  } else if (b === "bus") {
    const run = f * 22;
    art = (<>
      <rect x={110} y={580} width={860} height={420} rx={40} fill="#1b1410" stroke={C.ink} strokeWidth={8} />
      <clipPath id="underbus"><rect x={114} y={584} width={852} height={412} rx={36} /></clipPath>
      <g clipPath="url(#underbus)">
        <rect x={114} y={584} width={852} height={412} fill="#3a2418" />
        {[0, 1, 2, 3, 4, 5].map((i) => { const x = 1100 - ((run + i * 250) % 1400); const h = 160 + (i % 3) * 70; return <g key={i}>
          <rect x={x - 90} y={996 - h} width={150} height={h} fill="#14100d" />
          {[0, 1, 2].map((k) => <rect key={k} x={x - 70 + k * 40} y={1010 - h + 30} width={18} height={24} fill="#f2b75b" opacity={0.8} />)}
        </g>; })}
      </g>
      <path d="M150 1040 L 930 1040" stroke={C.ink} strokeWidth={8} />
      <g transform={`translate(0 ${Math.sin(f / 2.5) * 3})`}>
        <MiloStanding x={540} y={1110} start={0} legs={0} />
        <Milo x={540} y={1110} r={84} panic={0.2} hope={0.3} tilt={8} start={0} />
        <g transform="translate(470 1330)">{phone(0, 0, -12, 0)}</g>
      </g>
      {[0, 1, 2].map((i) => { const t = (f + i * 14) % 42; return <text key={i} x={650 + t * 3} y={1060 - t * 4} fontFamily={F.serifI} fontStyle="italic" fontSize={40} fill={C.inkSoft} opacity={1 - t / 42}>mm mm</text>; })}
    </>);
    sfx = <><Sfx name="cine/tick" at={0} vol={0.5} /><Sfx name="slide" at={2} vol={0.3} /></>;
  } else if (b === "hugs") {
    const close = spring({ frame: f - 4, fps, config: { damping: 13, mass: 0.7 } });
    art = (<>
      <path d="M90 1440 L 990 1440" stroke={C.ink} strokeWidth={6} />
      <UnderMate x={170 + close * 110} y={1000} s={0.95} lean={12 * close} hair="long" arms={close} />
      <UnderMate x={910 - close * 110} y={1000} s={0.95} lean={-12 * close} hair="bun" arms={close} />
      <UnderMate x={300 + close * 60} y={880} s={0.8} lean={8 * close} hair="short" arms={close} />
      <UnderMate x={780 - close * 60} y={880} s={0.8} lean={-8 * close} hair="long" arms={close} />
      <MiloStanding x={540} y={960} start={0} legs={0} />
      <Milo x={540} y={960} r={92} panic={0.6} hope={0.3} tilt={Math.sin(f / 5) * 3} start={0} />
      {after && [0, 1, 2].map((i) => <text key={i} x={300 + i * 240} y={720 - ((f - hit) * 2 + i * 30) % 90} textAnchor="middle" fontFamily={F.serif} fontWeight={600} fontSize={60} fill={C.orange} opacity={0.9}>♥</text>)}
    </>);
    over = <>{s.quote && q(10, s.quote, 1400, 54)}</>;
    sfx = <><Sfx name="cine/tick" at={0} vol={0.5} />{after && <Sfx name="pop" at={hit} vol={0.5} />}</>;
  } else if (b === "wings") {
    // the wings: black flats, a slice of stage light, his heart louder than anything
    const beat = (f % 22) / 22, thump = Math.max(0, 1 - beat * 4);
    art = (<g transform={`translate(540 1000) scale(${1 + thump * 0.025}) translate(-540 -1000)`}>
      <rect x={60} y={540} width={300} height={920} fill="#060504" stroke={C.ink} strokeWidth={5} />
      <rect x={720} y={540} width={300} height={920} fill="#060504" stroke={C.ink} strokeWidth={5} />
      <path d="M720 540 L 520 1460 L 1020 1460 L 1020 540 Z" fill="rgba(242,183,91,0.16)" />
      <MiloStanding x={500} y={980} start={0} legs={0} />
      <Milo x={500} y={980} r={88} panic={0.9} tilt={Math.sin(f / 3) * 2} start={0} />
      <g transform={`translate(500 1180) scale(${0.8 + thump * 0.6})`}>
        <path d="M0 30 C -60 -10, -50 -60, -18 -60 C -4 -60, 0 -48, 0 -40 C 0 -48, 4 -60, 18 -60 C 50 -60, 60 -10, 0 30 Z" fill={C.orange} stroke={C.ink} strokeWidth={4} />
      </g>
    </g>);
    sfx = <><Sfx name="cine/tick" at={0} vol={0.5} />{Array.from({ length: Math.ceil(s.seconds * 30 / 22) }).map((_, i) => <Sfx key={i} name="cine/heartbeat" at={i * 22} vol={0.8} frames={22} />)}</>;
  } else if (b === "curtain") {
    // the curtain flies, the spotlight, the first line, and the stamp
    const up = prog(f, 4, 26);
    const stamp = spring({ frame: f - hit, fps, config: { damping: 9, mass: 0.6 } });
    art = (<>
      <path d="M440 520 L 640 520 L 900 1440 L 180 1440 Z" fill="rgba(242,183,91,0.14)" opacity={up} />
      <ellipse cx={540} cy={1430} rx={340} ry={50} fill="rgba(242,183,91,0.24)" opacity={up} />
      <path d="M90 1440 L 990 1440" stroke={C.ink} strokeWidth={6} />
      <MiloStanding x={540} y={960} start={0} legs={0} />
      <Milo x={540} y={960} r={90} panic={0} hope={1} tilt={-4} start={0} />
      <g transform={`translate(0 ${-up * 980})`}>
        <rect x={60} y={500} width={960} height={960} fill="#7a2410" stroke={C.ink} strokeWidth={6} />
        {Array.from({ length: 9 }).map((_, i) => <path key={i} d={`M${120 + i * 105} 500 C ${150 + i * 105} 900, ${100 + i * 105} 1100, ${120 + i * 105} 1460`} stroke="rgba(0,0,0,0.35)" strokeWidth={10} fill="none" />)}
      </g>
      {after && <g transform={`translate(540 760) rotate(-8) scale(${2 - stamp})`} opacity={Math.min(1, stamp * 2)}>
        <rect x={-300} y={-82} width={600} height={164} rx={10} fill="none" stroke={C.orange} strokeWidth={12} />
        <text y={44} textAnchor="middle" fontFamily={F.serif} fontWeight={600} fontSize={124} fill={C.orange} letterSpacing={6}>PERFECT.</text>
      </g>}
    </>);
    over = <>{s.quote && f > 30 && q(30, s.quote, 1478, 54)}</>;
    sfx = <><Sfx name="cine/tick" at={0} vol={0.5} /><Sfx name="whoosh" at={4} vol={0.5} />{after && <><Sfx name="punch" at={hit} vol={0.8} /><Sfx name="cine/reveal" at={hit + 2} vol={0.4} /></>}</>;
  }
  return (
    <AbsoluteFill>
      {sfx}
      <svg viewBox="0 0 1080 1920" style={{ position: "absolute", inset: 0 }}>{b === "costume" || b === "hugs" ? <g transform="translate(540 560) scale(0.9) translate(-540 -560)">{art}</g> : art}</svg>
      {b !== "hook" && s.time && <UnderClock time={s.time} label={s.label} />}
      {over}
    </AbsoluteFill>
  );
};
// ---------- opening night: what you pictured vs what happened (2026-12-08, expectation vs reality, bold look) ----------
/** Stacked cards, not side by side (the 12-03 film was left/right): a golden PICTURED card on top, dreamy, with
 *  sparkles; a plain HAPPENED card below that stays blank until the reveal punches in with a thump, a flash and a
 *  shake. beats: hook (the closed curtain, Milo peeking through), ovation (a standing house vs one laugh in the
 *  silence), change (the eight second quick change vs the shirt inside out all act two), lines (every line ticked
 *  vs a page skipped and a minute of improv), flowers (a bouquet vs one gas station carnation, best gift ever),
 *  hug (the cast hug in the wings, Milo in the middle). Original drawings. */
type Opening = { type: "opening"; beat: "hook" | "ovation" | "change" | "lines" | "flowers" | "hug"; seconds: number; line: string; accent?: string; in?: StoryTransition;
  /** short line under the PICTURED drawing */ pictured?: string; /** short line under the HAPPENED drawing, lands at hitAt */ happened?: string;
  /** scene frame of the reveal */ hitAt?: number };
const OPN = { gold: "#ffd27a", goldDeep: "#f2b046", white: "#f8f4ec", ink: "#15100c", soft: "rgba(21,16,12,0.35)", red: "#b8321f", pink: "#ff7eb6", green: "#4f8a3a", orange: "#e8792b" };
const OpSpark: React.FC<{ x: number; y: number; r?: number; ph?: number }> = ({ x, y, r = 14, ph = 0 }) => {
  const f = useCurrentFrame();
  const k = 0.55 + 0.45 * Math.abs(Math.sin((f + ph) / 9));
  return <path transform={`translate(${x} ${y}) scale(${k})`} d={`M0 ${-r * 2} Q 3 -3 ${r * 2} 0 Q 3 3 0 ${r * 2} Q -3 3 ${-r * 2} 0 Q -3 -3 0 ${-r * 2} Z`} fill={OPN.white} />;
};
/** Rows of audience heads from behind. up: arms waving; laugher: index of the one head that laughs. */
const OpHouse: React.FC<{ up: boolean; laugher?: number; dim?: boolean }> = ({ up, laugher = -1, dim }) => {
  const f = useCurrentFrame();
  const heads: React.ReactNode[] = [];
  let n = 0;
  [[-100, 7, 0], [-10, 8, 46], [80, 7, 0]].forEach(([y, count, off], r) => {
    for (let i = 0; i < count; i++) {
      const x = -330 + off + i * 100 + (r === 1 ? -46 : 0);
      const me = n === laugher;
      const wave = up ? Math.sin((f + i * 7 + r * 11) / 5) * 10 : 0;
      const bob = up ? Math.abs(Math.sin((f + i * 5 + r * 3) / 6)) * -10 : 0;
      heads.push(
        <g key={n} transform={`translate(${x} ${y + bob})`}>
          {up && <path d={`M-22 18 L ${-40 + wave} -50 M22 18 L ${40 - wave} -50`} stroke={OPN.ink} strokeWidth={8} strokeLinecap="round" />}
          <path d="M-42 80 C -42 30, 42 30, 42 80 Z" fill={me ? OPN.orange : dim ? "#4a3f36" : OPN.ink} />
          <circle r={30} fill={me ? OPN.orange : dim ? "#4a3f36" : OPN.ink} stroke={OPN.ink} strokeWidth={4} />
        </g>);
      n++;
    }
  });
  return <g>{heads}</g>;
};
/** Milo standing, scaled, with an optional inside out shirt (the label up at the neck, the seams outside). */
const OpMilo: React.FC<{ x: number; y: number; k: number; panic?: number; hope?: number; tilt?: number; inside?: boolean }> = ({ x, y, k, panic = 0, hope = 0, tilt = 0, inside }) => (
  <g transform={`translate(${x} ${y}) scale(${k})`}>
    <MiloStanding x={0} y={0} start={0} legs={0} />
    {inside && <g>
      <path d="M-74 180 L -84 320 M74 180 L 84 320" stroke={OPN.orange} strokeWidth={6} strokeDasharray="12 10" />
      <path d="M-60 140 L 60 140" stroke={OPN.orange} strokeWidth={6} strokeDasharray="12 10" />
      <g transform="translate(0 104) rotate(-10)"><rect x={-26} y={-34} width={52} height={44} fill="#ffffff" stroke={OPN.ink} strokeWidth={4} /><text y={-4} textAnchor="middle" fontFamily={F.type} fontSize={22} fill={OPN.ink}>XL</text></g>
    </g>}
    <Milo x={0} y={0} r={84} panic={panic} hope={hope} tilt={tilt} start={0} />
  </g>
);
const OpPage: React.FC<{ x: number; y: number; rot?: number; n: string; ticks?: number; w?: number }> = ({ x, y, rot = 0, n, ticks = 0, w = 230 }) => (
  <g transform={`translate(${x} ${y}) rotate(${rot})`}>
    <rect x={-w / 2} y={-150} width={w} height={300} rx={4} fill="#ffffff" stroke={OPN.ink} strokeWidth={5} />
    <text x={w / 2 - 18} y={-118} textAnchor="end" fontFamily={F.type} fontSize={26} fill={OPN.ink}>{n}</text>
    {[0, 1, 2, 3, 4].map((i) => <g key={i}>
      <path d={`M${-w / 2 + 26} ${-74 + i * 48} L ${w / 2 - (i % 2 ? 70 : 50)} ${-74 + i * 48}`} stroke={OPN.soft} strokeWidth={8} strokeLinecap="round" />
      {i < ticks && <path d={`M${w / 2 - 44} ${-80 + i * 48} l 10 12 l 22 -26`} stroke={OPN.orange} strokeWidth={7} fill="none" strokeLinecap="round" strokeLinejoin="round" />}
    </g>)}
  </g>
);
const OpCarnation: React.FC<{ x: number; y: number; k?: number; rot?: number }> = ({ x, y, k = 1, rot = 0 }) => (
  <g transform={`translate(${x} ${y}) rotate(${rot}) scale(${k})`}>
    <path d="M0 0 C 6 80, -6 160, 0 230" stroke={OPN.green} strokeWidth={9} fill="none" strokeLinecap="round" />
    <path d="M0 120 C 30 100, 50 110, 56 90 C 30 90, 14 100, 0 120 Z" fill={OPN.green} />
    {[0, 1, 2, 3, 4, 5, 6, 7].map((i) => <circle key={i} cx={Math.cos(i * 0.8) * 22} cy={-10 + Math.sin(i * 0.8) * 16} r={22} fill={OPN.pink} stroke={OPN.ink} strokeWidth={3} />)}
  </g>
);
const OpeningScene: React.FC<{ s: Opening }> = ({ s }) => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  const b = s.beat;
  const hit = s.hitAt ?? 40;
  const landed = b !== "hook" && b !== "hug" && f >= hit;
  const slam = landed ? spring({ frame: f - hit, fps, config: { damping: 9, mass: 0.5 } }) : 0;
  const shake = landed && f - hit < 8 ? Math.sin((f - hit) * 2.4) * (8 - (f - hit)) * 1.8 : 0;
  const flash = landed ? Math.max(0, 1 - (f - hit) / 5) : 0;
  const pin = spring({ frame: f - 2, fps, config: { damping: 12, mass: 0.6 } });
  const X = 70, W = 840, CX = X + W / 2;
  const TOP = { y: 300, h: 560 }, BOT = { y: 900, h: 560 };
  const tag = (t: string, y: number, color: string, bg: string) => (
    <div style={{ position: "absolute", top: y - 26, left: CX - 170, width: 340, textAlign: "center", background: bg, border: `5px solid ${OPN.ink}`, fontFamily: F.serif, fontWeight: 600, fontSize: 38, letterSpacing: 8, color, padding: "4px 0", transform: "rotate(-2deg)" }}>{t}</div>
  );
  const capt = (t: string, y: number, color: string, at: number, scale = 1) => (
    <Rise at={at} style={{ position: "absolute", top: y, left: X + 30, width: W - 60 }}>
      <div style={{ fontFamily: F.serif, fontWeight: 600, fontSize: 46, lineHeight: 1.08, color, textAlign: "center", transform: `scale(${scale})` }}>{t}</div>
    </Rise>
  );
  // the PICTURED drawing (centre CX, 570) and the HAPPENED drawing (centre CX, 1150)
  let pic: React.ReactNode = null, hap: React.ReactNode = null, extra: React.ReactNode = null, sfx: React.ReactNode = null;
  if (b === "ovation") {
    pic = <g transform={`translate(${CX} 590) scale(0.95)`}><OpHouse up />
      {[0, 1].map((i) => <text key={i} x={i ? 250 : -250} y={-150 - Math.abs(Math.sin((f + i * 9) / 8)) * 14} textAnchor="middle" fontFamily={F.serif} fontWeight={600} fontSize={48} fill={OPN.ink}>BRAVO!</text>)}</g>;
    hap = <g transform={`translate(${CX} 1190) scale(0.95)`}><OpHouse up={false} laugher={10} dim />
      {landed && <g transform={`translate(${-330 + 46 - 46 + 3 * 100} -150) scale(${slam})`}>
        <path d="M-90 -60 L 90 -60 L 90 30 L 20 30 L 0 70 L -10 30 L -90 30 Z" fill="#ffffff" stroke={OPN.ink} strokeWidth={6} strokeLinejoin="round" />
        <text y={4} textAnchor="middle" fontFamily={F.serif} fontWeight={600} fontSize={64} fill={OPN.orange}>HA!</text></g>}
      <text x={300} y={-150} textAnchor="middle" fontFamily={F.serifI} fontStyle="italic" fontSize={40} fill={OPN.soft}>silence</text></g>;
    sfx = <>{landed && <Sfx name="cine/impact" at={hit + 1} vol={0.3} />}</>;
  } else if (b === "change") {
    pic = <g>
      <OpMilo x={CX - 190} y={445} k={0.6} hope={0.7} />
      <g transform={`translate(${CX + 170} 570)`}>
        <circle r={120} fill={OPN.white} stroke={OPN.ink} strokeWidth={8} />
        <rect x={-18} y={-150} width={36} height={30} fill={OPN.ink} />
        <path d={`M0 0 L ${Math.sin(f / 4) * 80} ${-Math.cos(f / 4) * 80}`} stroke={OPN.orange} strokeWidth={8} strokeLinecap="round" />
        <text y={60} textAnchor="middle" fontFamily={F.serif} fontWeight={600} fontSize={56} fill={OPN.ink}>0:08</text>
      </g></g>;
    hap = <g>
      <OpMilo x={CX - 190} y={1045} k={0.6} panic={0.6} tilt={-6} inside={landed} />
      {landed && <g transform={`translate(${CX + 170} 1150) rotate(-6) scale(${slam})`}>
        <rect x={-150} y={-90} width={300} height={180} fill={OPN.white} stroke={OPN.ink} strokeWidth={6} />
        <text y={-14} textAnchor="middle" fontFamily={F.serif} fontWeight={600} fontSize={64} fill={OPN.ink}>ACT 2</text>
        <text y={52} textAnchor="middle" fontFamily={F.serifI} fontStyle="italic" fontSize={38} fill={OPN.orange}>still inside out</text></g>}</g>;
  } else if (b === "lines") {
    pic = <g><OpPage x={CX - 90} y={580} rot={-4} n="p.42" ticks={Math.min(5, Math.floor(prog(f, 6, 30) * 5.99))} />
      <g transform={`translate(${CX + 200} 560) rotate(8)`}><rect x={-110} y={-56} width={220} height={112} fill="none" stroke={OPN.ink} strokeWidth={8} /><text y={24} textAnchor="middle" fontFamily={F.serif} fontWeight={600} fontSize={64} fill={OPN.ink}>100%</text></g></g>;
    const flyP = landed ? prog(f, hit, hit + 24) : 0;
    const secs = landed ? Math.min(60, Math.floor((f - hit) * 1.6)) : 0;
    hap = <g>
      {landed && <><OpPage x={CX - 250} y={1150} rot={-6} n="p.42" w={190} />
        <OpPage x={CX - 30} y={1150} rot={5} n="p.44" w={190} />
        <g transform={`translate(${CX - 140 + flyP * 260} ${1150 - flyP * 260}) rotate(${flyP * 200}) scale(${1 - flyP * 0.5})`} opacity={1 - flyP * 0.6}><OpPage x={0} y={0} n="p.43" w={160} /></g>
        <g transform={`translate(${CX + 230} 1100) scale(${slam})`}>
          <rect x={-120} y={-70} width={240} height={140} rx={10} fill={OPN.ink} />
          <text y={-18} textAnchor="middle" fontFamily={F.type} fontSize={28} fill={OPN.gold} letterSpacing={3}>IMPROV</text>
          <text y={46} textAnchor="middle" fontFamily={F.type} fontWeight={700} fontSize={60} fill="#ffffff">{`${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, "0")}`}</text></g>
        {[0, 1, 2].map((i) => <text key={i} x={CX - 300 + i * 220} y={1010 - Math.abs(Math.sin((f + i * 6) / 6)) * 10} textAnchor="middle" fontFamily={F.serif} fontWeight={600} fontSize={60} fill={OPN.orange} opacity={f > hit + 8 + i * 4 ? 1 : 0}>?</text>)}</>}
    </g>;
    sfx = <>{landed && <Sfx name="toss" at={hit + 2} vol={0.4} />}</>;
  } else if (b === "flowers") {
    const bunch = [[-70, -40, "#ff7eb6"], [0, -70, "#ffffff"], [70, -40, "#b8321f"], [-40, 10, "#f2b046"], [40, 10, "#ff7eb6"], [-100, 20, "#ffffff"], [100, 20, "#f2b046"], [0, -10, "#b8321f"]] as [number, number, string][];
    pic = <g>
      <g transform={`translate(${CX - 200} 560)`}><rect x={-110} y={-170} width={220} height={320} fill="#6b3b24" stroke={OPN.ink} strokeWidth={6} /><rect x={-90} y={-150} width={180} height={52} fill={OPN.white} stroke={OPN.ink} strokeWidth={4} /><text y={-114} textAnchor="middle" fontFamily={F.type} fontSize={24} fill={OPN.ink}>STAGE DOOR</text><circle cx={70} cy={10} r={10} fill={OPN.gold} /></g>
      <g transform={`translate(${CX + 160} 560) rotate(${Math.sin(f / 10) * 3})`}>
        <path d="M-120 0 L 120 0 L 10 220 Z" fill={OPN.white} stroke={OPN.ink} strokeWidth={6} strokeLinejoin="round" />
        {bunch.map(([x, y, c], i) => <circle key={i} cx={x} cy={y} r={40} fill={c} stroke={OPN.ink} strokeWidth={4} />)}
        <path d="M-10 150 q -40 30 -60 10 M20 150 q 40 30 60 10" stroke={OPN.red} strokeWidth={8} fill="none" />
      </g></g>;
    const heart = landed ? spring({ frame: f - hit - 22, fps, config: { damping: 8, mass: 0.5 } }) : 0;
    hap = <g>{landed && <>
      <g transform={`translate(${CX - 120} 1130) rotate(-8) scale(${slam})`}>
        <path d="M-70 -60 L 70 -60 L 18 200 L -18 200 Z" fill="rgba(255,255,255,0.55)" stroke={OPN.ink} strokeWidth={4} strokeLinejoin="round" />
        <OpCarnation x={0} y={-40} k={1} />
        <g transform="translate(40 110) rotate(10)"><rect x={-62} y={-36} width={124} height={72} rx={8} fill={OPN.gold} stroke={OPN.ink} strokeWidth={4} /><text y={-4} textAnchor="middle" fontFamily={F.type} fontSize={20} fill={OPN.ink}>GAS & SNACKS</text><text y={26} textAnchor="middle" fontFamily={F.type} fontWeight={700} fontSize={26} fill={OPN.ink}>$2.99</text></g>
      </g>
      {heart > 0 && <g transform={`translate(${CX + 200} 1120) scale(${heart * 1.6})`}><path d="M0 40 C -80 -14, -66 -80, -24 -80 C -6 -80, 0 -64, 0 -54 C 0 -64, 6 -80, 24 -80 C 66 -80, 80 -14, 0 40 Z" fill={OPN.red} stroke={OPN.ink} strokeWidth={4} /></g>}
      {heart > 0 && <text x={CX + 200} y={1290} textAnchor="middle" fontFamily={F.serifI} fontStyle="italic" fontSize={46} fill={OPN.ink} opacity={Math.min(1, heart)}>best gift ever</text>}
    </>}</g>;
    sfx = <>{landed && <Sfx name="pop" at={hit + 22} vol={0.5} />}</>;
  } else if (b === "hug") {
    const close = spring({ frame: f - 4, fps, config: { damping: 13, mass: 0.7 } });
    extra = <svg viewBox="0 0 1080 1920" style={{ position: "absolute", inset: 0 }}>
      <rect x={X} y={TOP.y} width={W} height={BOT.y + BOT.h - TOP.y} fill="#ffe4a8" stroke={OPN.ink} strokeWidth={6} />
      <rect x={X + 3} y={TOP.y + 3} width={160} height={BOT.y + BOT.h - TOP.y - 6} fill={OPN.ink} />
      <rect x={X + W - 163} y={TOP.y + 3} width={160} height={BOT.y + BOT.h - TOP.y - 6} fill={OPN.ink} />
      <path d={`M${X + 163} ${TOP.y} L ${CX - 120} ${BOT.y + BOT.h} L ${CX + 120} ${BOT.y + BOT.h} L ${X + W - 163} ${TOP.y} Z`} fill="rgba(255,210,122,0.35)" />
      <g transform={`translate(${CX} 900) scale(0.82) translate(-540 -1000)`}>
        <UnderMate x={190 + close * 110} y={1000} s={0.95} lean={12 * close} hair="long" arms={close} />
        <UnderMate x={890 - close * 110} y={1000} s={0.95} lean={-12 * close} hair="bun" arms={close} />
        <UnderMate x={310 + close * 60} y={880} s={0.8} lean={8 * close} hair="short" arms={close} />
        <UnderMate x={770 - close * 60} y={880} s={0.8} lean={-8 * close} hair="long" arms={close} />
        <MiloStanding x={540} y={960} start={0} legs={0} />
        <Milo x={540} y={960} r={92} panic={0.2} hope={1} tilt={Math.sin(f / 5) * 3} start={0} />
      </g>
      {f > hit && [0, 1, 2].map((i) => <text key={i} x={CX - 220 + i * 220} y={560 - ((f - hit) * 2 + i * 30) % 90} textAnchor="middle" fontFamily={F.serif} fontWeight={600} fontSize={64} fill={OPN.orange}>♥</text>)}
    </svg>;
    sfx = <><Sfx name="whoosh" at={2} vol={0.4} />{f >= hit && <Sfx name="pop" at={hit} vol={0.5} />}</>;
  }
  if (b === "hook") {
    const sway = Math.sin(f / 14) * 6;
    return (
      <AbsoluteFill>
        <Sfx name="pop" at={6} vol={0.4} />
        <svg viewBox="0 0 1080 1920" style={{ position: "absolute", inset: 0 }}>
          <rect x={X} y={800} width={W} height={660} fill={OPN.ink} />
          <path d={`M${X} 800 L ${X + W} 800 L ${X + W} 870 Q ${CX} 920 ${X} 870 Z`} fill={OPN.goldDeep} stroke={OPN.ink} strokeWidth={6} />
          {Array.from({ length: 9 }).map((_, i) => <circle key={i} cx={X + 60 + i * 90} cy={836} r={10} fill={Math.floor(f / 8 + i) % 2 ? OPN.white : OPN.gold} />)}
          <path d={`M${X + 10} 880 L ${CX - 8 + sway} 880 C ${CX - 30 + sway} 1100, ${CX - 10} 1300, ${CX - 20} 1450 L ${X + 10} 1450 Z`} fill={OPN.red} stroke={OPN.ink} strokeWidth={6} />
          <path d={`M${X + W - 10} 880 L ${CX + 8 + sway} 880 C ${CX + 30 + sway} 1100, ${CX + 10} 1300, ${CX + 20} 1450 L ${X + W - 10} 1450 Z`} fill={OPN.red} stroke={OPN.ink} strokeWidth={6} />
          {Array.from({ length: 4 }).map((_, i) => <path key={i} d={`M${X + 90 + i * 85} 890 C ${X + 110 + i * 85} 1150, ${X + 70 + i * 85} 1300, ${X + 90 + i * 85} 1440`} stroke="rgba(0,0,0,0.3)" strokeWidth={10} fill="none" />)}
          {Array.from({ length: 4 }).map((_, i) => <path key={i} d={`M${X + W - 90 - i * 85} 890 C ${X + W - 110 - i * 85} 1150, ${X + W - 70 - i * 85} 1300, ${X + W - 90 - i * 85} 1440`} stroke="rgba(0,0,0,0.3)" strokeWidth={10} fill="none" />)}
          <Milo x={CX + sway} y={1120} r={80} panic={0.35} hope={0.5} tilt={Math.sin(f / 9) * 5} start={0} />
        </svg>
        <AbsoluteFill style={{ alignItems: "center", padding: "270px 60px 0" }}>
          <Headline text={s.line} accent={s.accent ?? ""} color={C.ink} size={98} />
        </AbsoluteFill>
      </AbsoluteFill>
    );
  }
  return (
    <AbsoluteFill>
      <Sfx name="pop" at={3} vol={0.4} />
      {landed && <><Sfx name="punch" at={hit} vol={0.8} /></>}
      {sfx}
      {b === "hug" ? <>{extra}{tag("AND THEN", TOP.y + 4, OPN.white, OPN.orange)}{s.happened && <Rise at={10} style={{ position: "absolute", top: BOT.y + BOT.h - 96, left: CX - 300, width: 600 }}><div style={{ background: OPN.white, border: `5px solid ${OPN.ink}`, fontFamily: F.serif, fontWeight: 600, fontSize: 44, color: OPN.ink, textAlign: "center", padding: "6px 0" }}>{s.happened}</div></Rise>}</> : <>
        {/* PICTURED: warm, golden, a dream */}
        <div style={{ position: "absolute", left: X, top: TOP.y, width: W, height: TOP.h, background: `radial-gradient(ellipse at 50% 40%, #fff3cf 0%, ${OPN.gold} 70%)`, border: `6px solid ${OPN.ink}`, transform: `rotate(-0.8deg) scale(${0.96 + 0.04 * pin})` }} />
        {/* HAPPENED: flat, plain, real */}
        <div style={{ position: "absolute", left: X, top: BOT.y, width: W, height: BOT.h, background: OPN.white, border: `6px solid ${OPN.ink}`, transform: `rotate(0.8deg) translate(${shake}px, ${-shake * 0.5}px)` }} />
        <svg viewBox="0 0 1080 1920" style={{ position: "absolute", inset: 0 }}>
          <g opacity={Math.min(1, pin * 1.4)}>{pic}</g>
          {[[X + 60, TOP.y + 90, 3], [X + W - 60, TOP.y + 120, 11], [X + 90, TOP.y + TOP.h - 140, 19], [X + W - 90, TOP.y + TOP.h - 170, 27]].map(([x, y, ph], i) => <OpSpark key={i} x={x} y={y} ph={ph} />)}
          <g transform={`translate(${shake} ${-shake * 0.5})`}>{hap}</g>
        </svg>
        {tag("PICTURED", TOP.y + 4, OPN.ink, OPN.white)}
        {tag("HAPPENED", BOT.y + 4, OPN.white, OPN.ink)}
        {s.pictured && capt(s.pictured, TOP.y + TOP.h - 80, OPN.ink, 8)}
        {landed && s.happened && <div style={{ position: "absolute", top: BOT.y + BOT.h - 80, left: X + 30, width: W - 60, textAlign: "center", fontFamily: F.serif, fontWeight: 600, fontSize: 46, lineHeight: 1.08, color: OPN.ink, transform: `translate(${shake}px, 0) scale(${1.3 - 0.3 * slam})`, opacity: Math.min(1, slam * 1.6) }}>{s.happened}</div>}
      </>}
      {flash > 0 && <AbsoluteFill style={{ background: `rgba(255,255,255,${flash * 0.5})` }} />}
    </AbsoluteFill>
  );
};
// ---------- the 5 stages of getting off book (2026-12-05, wildcard stages list, midnight look) ----------
/** One stage per beat: a small "STAGE n / 5" tag and the stage's name at the top, its moment drawn below.
 *  denial (the closed script on the night train), highlighters (the page turns every colour), the shower
 *  (Milo performing to shampoo bottles), LINE? (a blank face, then a cut to black on a thump), off book
 *  (the spotlight, until "from the top" and the pages fly out of his head). Original drawings. */
type Stages = { type: "stages"; beat: "hook" | "denial" | "highlight" | "shower" | "line" | "offbook"; seconds: number; line: string; accent?: string; in?: StoryTransition;
  /** the stage's number and name */ n?: number; name?: string; /** a short spoken quote drawn in the scene */ quote?: string;
  /** scene frame of the turn (the cut to black, "from the top") */ hitAt?: number };
const STAGE_HL = ["#ffe15a", "#ff7eb6", "#7be08a", "#6fc3ff", "#ffad5a"];
const StagesTag: React.FC<{ n: number; name: string; struck?: number }> = ({ n, name, struck = 0 }) => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  const p = spring({ frame: f, fps, config: { damping: 11, mass: 0.5 } });
  return (
    <div style={{ position: "absolute", top: 268, left: 0, right: 0, textAlign: "center" }}>
      <div style={{ fontFamily: F.type, fontSize: 38, letterSpacing: 8, color: C.orange }}>STAGE {n} / 5</div>
      <div style={{ position: "relative", display: "inline-block", fontFamily: F.serif, fontWeight: 600, fontSize: 124, lineHeight: 1.05, color: C.ink, transform: `scale(${1.3 - 0.3 * p})`, opacity: Math.min(1, p * 1.5) }}>
        {name}
        {struck > 0 && <div style={{ position: "absolute", left: -10, top: "52%", height: 14, width: `${struck * 104}%`, background: C.orange, borderRadius: 7, transform: "rotate(-4deg)" }} />}
      </div>
    </div>
  );
};
const StagesScript: React.FC<{ x: number; y: number; w: number; h: number; rot?: number; closed?: boolean; label?: string }> = ({ x, y, w, h, rot = 0, closed, label = "SCRIPT" }) => (
  <g transform={`translate(${x} ${y}) rotate(${rot})`}>
    <rect x={-w / 2} y={-h / 2} width={w} height={h} rx={6} fill={closed ? "#e9dcc0" : PAGE} stroke={C.ink} strokeWidth={5} />
    {closed ? <text y={10} textAnchor="middle" fontFamily={F.type} fontSize={Math.round(w / 6)} fill="#15100c">{label}</text>
      : [0, 1, 2, 3, 4].map((i) => <path key={i} d={`M${-w / 2 + 14} ${-h / 2 + 22 + i * 18} L ${w / 2 - 14 - (i % 2) * 20} ${-h / 2 + 22 + i * 18}`} stroke={C.inkSoft} strokeWidth={4} strokeLinecap="round" />)}
  </g>
);
const StagesScene: React.FC<{ s: Stages }> = ({ s }) => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  const b = s.beat;
  const hit = s.hitAt ?? 40;
  const after = f >= hit;
  const q = (at: number, text: string, top: number, size = 58) => (
    <Rise at={at} style={{ position: "absolute", top, left: 70, right: 70 }}>
      <div style={{ fontFamily: F.serifI, fontStyle: "italic", fontSize: size, lineHeight: 1.12, color: C.ink, textAlign: "center" }}>“{text}”</div>
    </Rise>
  );
  let art: React.ReactNode = null;
  let over: React.ReactNode = null;
  let sfx: React.ReactNode = null;
  if (b === "hook") {
    art = (<>
      {/* the night window, the moon, Milo with the script he has not opened */}
      <rect x={150} y={760} width={300} height={360} rx={8} fill={PAPER_FILL} stroke={C.ink} strokeWidth={6} />
      <path d="M300 760 L 300 1120 M150 940 L 450 940" stroke={C.ink} strokeWidth={5} />
      <circle cx={380} cy={830} r={34} fill="#f2e6c4" />
      <circle cx={396} cy={820} r={30} fill={PAPER_FILL} />
      <MiloStanding x={660} y={930} start={0} />
      <Milo x={660} y={930} r={84} panic={0.25 + 0.2 * Math.sin(f / 7)} tilt={Math.sin(f / 10) * 5} start={0} />
      <StagesScript x={560} y={1170} w={130} h={170} rot={-10} closed />
      {[1, 2, 3, 4, 5].map((i) => {
        const p = spring({ frame: f - 4 - i * 5, fps, config: { damping: 10, mass: 0.5 } });
        return (<g key={i} transform={`translate(${190 + (i - 1) * 175} 1400) scale(${Math.max(0, p)})`}>
          <circle r={44} fill="none" stroke={C.orange} strokeWidth={6} />
          <text y={18} textAnchor="middle" fontFamily={F.serif} fontWeight={600} fontSize={52} fill={C.orange}>{i}</text>
        </g>);
      })}
    </>);
    over = <AbsoluteFill style={{ alignItems: "center", padding: "280px 60px 0" }}><Headline text={s.line} accent={s.accent ?? ""} color={C.ink} size={112} /></AbsoluteFill>;
    sfx = <>{[1, 2, 3, 4, 5].map((i) => <Sfx key={i} name="pop" at={4 + i * 5} vol={0.35} />)}</>;
  } else if (b === "denial") {
    // the night train: the window streams past, the script stays shut on his lap
    const run = f * 26;
    art = (<>
      <rect x={110} y={600} width={860} height={420} rx={40} fill="#070914" stroke={C.ink} strokeWidth={8} />
      <clipPath id="trainwin"><rect x={114} y={604} width={852} height={412} rx={36} /></clipPath>
      <g clipPath="url(#trainwin)">
        {[0, 1, 2, 3, 4, 5].map((i) => { const x = 1100 - ((run + i * 260) % 1400); return <g key={i}>
          <path d={`M${x} 700 L ${x} 1016`} stroke="#3a4266" strokeWidth={10} />
          <circle cx={x} cy={700} r={16} fill="#f2b75b" opacity={0.85} />
          <path d={`M${x - 220} ${820 + (i % 3) * 50} L ${x - 60} ${820 + (i % 3) * 50}`} stroke="rgba(243,239,230,0.25)" strokeWidth={4} strokeLinecap="round" />
        </g>; })}
      </g>
      <rect x={110} y={1030} width={860} height={34} rx={10} fill={PAPER_FILL} stroke={C.ink} strokeWidth={5} />
      <g transform={`translate(0 ${Math.sin(f / 3) * 3})`}>
        <MiloStanding x={540} y={1090} start={0} legs={0} />
        <Milo x={540} y={1090} r={84} panic={0} hope={0.6} tilt={-8 + Math.sin(f / 14) * 3} start={0} />
        <StagesScript x={540} y={1360} w={170} h={110} rot={4} closed />
      </g>
      {f > hit && <text x={660} y={1010} fontFamily={F.serif} fontWeight={600} fontSize={60} fill={C.orange} opacity={0.6 + 0.4 * Math.sin(f / 5)}>z z z</text>}
    </>);
    over = <>{s.quote && q(10, s.quote, 640, 62)}</>;
    sfx = <Sfx name="slide" at={2} vol={0.3} />;
  } else if (b === "highlight") {
    // the page: one colour per line, faster and faster, until every word is highlighted
    const rows = 13;
    const every = Math.max(2, Math.round(hit / rows));
    art = (<>
      <g transform={`rotate(-2 540 1000)`}>
        <rect x={210} y={560} width={660} height={860} rx={8} fill={PAGE} stroke={C.ink} strokeWidth={6} />
        {Array.from({ length: rows }).map((_, i) => {
          const y = 630 + i * 60, w = 520 - (i % 4) * 46;
          const p = prog(f, 4 + i * every, 4 + i * every + every);
          return <g key={i}>
            {p > 0 && <path d={`M250 ${y} L ${250 + w * p} ${y}`} stroke={STAGE_HL[i % 5]} strokeWidth={40} strokeLinecap="butt" opacity={0.8} />}
            <path d={`M262 ${y} L ${250 + w} ${y}`} stroke={DARK() ? "rgba(243,239,230,0.6)" : C.inkSoft} strokeWidth={8} strokeLinecap="round" strokeDasharray="44 14" />
          </g>;
        })}
      </g>
      {/* the highlighters */}
      {STAGE_HL.map((c, i) => <g key={i} transform={`translate(${920 - i * 0} ${600 + i * 70}) rotate(-30)`}>
        <rect x={-14} y={-60} width={28} height={110} rx={8} fill={c} stroke={C.ink} strokeWidth={4} />
      </g>)}
      <Milo x={170} y={1380} r={70} panic={0.3} hope={0.4} tilt={14} start={0} />
    </>);
    sfx = <>{Array.from({ length: rows }).map((_, i) => i % 2 === 0 ? <Sfx key={i} name="pencil_short" at={4 + i * every} vol={0.35} /> : null)}</>;
    over = <>{f > hit && <Rise at={hit} style={{ position: "absolute", top: 1440, left: 0, right: 0 }}><div style={{ fontFamily: F.type, fontSize: 40, color: C.orange, textAlign: "center" }}>every line. every colour.</div></Rise>}</>;
  } else if (b === "shower") {
    // the shower: tiles, steam, Milo giving everything to an audience of shampoo bottles
    art = (<>
      <rect x={110} y={560} width={860} height={900} fill={PAPER_FILL} stroke={C.ink} strokeWidth={6} />
      {Array.from({ length: 7 }).map((_, i) => <path key={"v" + i} d={`M${110 + (i + 1) * 107} 560 L ${110 + (i + 1) * 107} 1460`} stroke="rgba(243,239,230,0.12)" strokeWidth={3} />)}
      {Array.from({ length: 8 }).map((_, i) => <path key={"h" + i} d={`M110 ${560 + (i + 1) * 100} L 970 ${560 + (i + 1) * 100}`} stroke="rgba(243,239,230,0.12)" strokeWidth={3} />)}
      {/* shower head and water */}
      <path d="M520 560 L 520 610 L 420 640" stroke={C.ink} strokeWidth={10} fill="none" strokeLinecap="round" />
      <ellipse cx={400} cy={650} rx={50} ry={16} fill="#9aa3c4" stroke={C.ink} strokeWidth={4} />
      {Array.from({ length: 14 }).map((_, i) => { const y = 680 + ((f * 22 + i * 61) % 300); return <path key={i} d={`M${362 + (i % 7) * 13} ${y} l -4 22`} stroke="#8fc6ff" strokeWidth={4} strokeLinecap="round" opacity={0.7} />; })}
      {/* steam */}
      {[0, 1, 2].map((i) => <circle key={i} cx={240 + i * 90} cy={760 - ((f * 2 + i * 40) % 140)} r={50 + i * 10} fill="rgba(243,239,230,0.08)" />)}
      {/* Milo, arm up, mid speech (no scarf in the shower... except the scarf) */}
      <path d={`M470 1080 C 520 ${980 - Math.abs(Math.sin(f / 6)) * 50}, 560 ${900 - Math.abs(Math.sin(f / 6)) * 60}, 600 ${860 - Math.abs(Math.sin(f / 6)) * 70}`} stroke={C.ink} strokeWidth={10} fill="none" strokeLinecap="round" />
      <path d="M300 1080 C 360 1040, 480 1040, 520 1080 L 540 1460 L 280 1460 Z" fill="#f6d2b4" stroke={C.ink} strokeWidth={6} />
      <Milo x={410} y={980} r={92} panic={0} hope={1} tilt={-10 + Math.sin(f / 6) * 6} start={0} />
      {/* the audience: a shelf of shampoo bottles with eyes */}
      <rect x={640} y={1240} width={290} height={18} fill="#9aa3c4" stroke={C.ink} strokeWidth={4} />
      {[0, 1, 2].map((i) => { const sw = Math.sin(f / 8 + i) * (after ? 8 : 3); const x = 690 + i * 95; return <g key={i} transform={`translate(${x} 1240) rotate(${sw})`}>
        <rect x={-34} y={-150 + i * 10} width={68} height={150 - i * 10} rx={16} fill={["#ff7eb6", "#7be08a", "#6fc3ff"][i]} stroke={C.ink} strokeWidth={4} />
        <rect x={-12} y={-176 + i * 10} width={24} height={28} rx={4} fill="#f3efe6" stroke={C.ink} strokeWidth={4} />
        <circle cx={-12} cy={-100 + i * 10} r={7} fill="#15100c" /><circle cx={12} cy={-100 + i * 10} r={7} fill="#15100c" />
        {after && <path d={`M-12 ${-76 + i * 10} Q 0 ${-64 + i * 10} 12 ${-76 + i * 10}`} stroke="#15100c" strokeWidth={4} fill="none" strokeLinecap="round" />}
      </g>; })}
      {after && <text x={785} y={1040} textAnchor="middle" fontFamily={F.serifI} fontStyle="italic" fontSize={64} fill={C.orange} transform={`rotate(-6 785 1040)`}>bravo!</text>}
    </>);
    sfx = <><Sfx name="slide" at={2} vol={0.3} />{after && <Sfx name="chime" at={hit} vol={0.4} />}</>;
  } else if (b === "line") {
    // the blank: his face, nothing behind the eyes, then black
    art = (<>
      <Milo x={540} y={1010} r={150} panic={0.9} tilt={Math.sin(f / 2) * (f < hit ? 1.5 : 0)} start={0} />
      {f >= 48 && <text x={540} y={700} textAnchor="middle" fontFamily={F.serif} fontWeight={600} fontSize={210} fill={C.orange} transform={`translate(540 630) scale(${1.4 - 0.4 * spring({ frame: f - 48, fps, config: { damping: 9, mass: 0.5 } })}) translate(-540 -630)`}>LINE?</text>}
      {[0, 1, 2].map((i) => <circle key={i} cx={460 + i * 80} cy={790} r={14} fill={C.ink} opacity={prog(f, 6 + i * 6, 10 + i * 6)} />)}
    </>);
    over = <>{after && <AbsoluteFill style={{ background: "#000" }} />}</>;
    sfx = <><Sfx name="pop" at={48} vol={0.5} /><Sfx name="thud" at={hit} vol={0.9} /></>;
  } else if (b === "offbook") {
    // the spotlight, the confidence, and then "from the top": every page flies out of his head
    const fly = after ? Math.min(1, (f - hit) / 22) : 0;
    art = (<>
      <path d="M440 520 L 640 520 L 900 1460 L 180 1460 Z" fill="rgba(242,183,91,0.12)" />
      <ellipse cx={540} cy={1440} rx={340} ry={50} fill="rgba(242,183,91,0.22)" />
      <path d="M90 1460 L 990 1460" stroke={C.ink} strokeWidth={6} />
      <MiloStanding x={540} y={960} start={0} legs={0.0} />
      <Milo x={540} y={960} r={88} panic={after ? 1 : 0} hope={after ? 0 : 1} tilt={after ? Math.sin(f / 2) * 3 : -6} start={0} />
      {after && Array.from({ length: 12 }).map((_, i) => {
        const a = (-160 + i * 26) * Math.PI / 180, d = 120 + fly * (360 + (i % 3) * 90);
        return <g key={i} transform={`translate(${540 + Math.cos(a) * d} ${900 + Math.sin(a) * d * 0.9 - fly * 80}) rotate(${i * 37 + fly * 220})`} opacity={1 - Math.max(0, fly - 0.85) * 4}>
          <rect x={-34} y={-44} width={68} height={88} fill={PAGE} stroke={C.ink} strokeWidth={4} />
          <path d="M-20 -22 L 20 -22 M-20 -6 L 14 -6 M-20 10 L 18 10" stroke={C.inkSoft} strokeWidth={4} strokeLinecap="round" />
        </g>;
      })}
      {after && <g transform={`translate(180 760) scale(${spring({ frame: f - hit, fps, config: { damping: 10, mass: 0.5 } })})`}>
        <path d="M-150 -70 L 170 -70 L 170 50 L 30 50 L 60 110 L -10 50 L -150 50 Z" fill={PAGE} stroke={C.ink} strokeWidth={5} strokeLinejoin="round" />
        <text x={10} y={6} textAnchor="middle" fontFamily={F.serifI} fontStyle="italic" fontSize={52} fill={C.ink}>From the top!</text>
      </g>}
    </>);
    sfx = <>{after && <><Sfx name="punch" at={hit} vol={0.7} /><Sfx name="whoosh" at={hit + 2} vol={0.6} /></>}</>;
  }
  const tagName = s.name ?? "";
  return (
    <AbsoluteFill>
      {sfx}
      <svg viewBox="0 0 1080 1920" style={{ position: "absolute", inset: 0 }}>{art}</svg>
      {b !== "hook" && s.n && <StagesTag n={s.n} name={tagName} struck={b === "offbook" && after ? prog(f, hit + 4, hit + 14) : 0} />}
      {over}
    </AbsoluteFill>
  );
};

// ---------- the speedrun, any% (2026-12-09, storyhowto, midnight look) ----------
/** A game speedrun in the drawn world: the hook with a 00:00.00 timer under it, the door notice and the tote
 *  that spills four three minute plays, a 3 2 1 GO countdown, then the real app run (screens scenes) under the
 *  HUD below, and a NEW WORLD RECORD stamp with the real time. Original drawings. */
type Speedrun = { type: "speedrun"; beat: "hook" | "notice" | "go" | "record"; seconds: number; line: string; accent?: string; in?: StoryTransition;
  /** the notice's ask */ ask?: string; /** the record: the real time and the real splits */ time?: string; splits?: { label: string; t: number }[];
  /** scene frame of the turn (the spill, GO, the stamp) */ hitAt?: number; /** go beat: scene frames of 3, 2, 1, GO (on the spoken words) */ count?: number[] };
/** The run's clock over the film (spec "hud"): `go` is the film second the clock starts, each split has its real
 *  time `t` (seconds into the real run) and the film second `at` it lands. Between splits the clock runs at real
 *  speed and holds at the next split's real time, so every number shown is real. */
export type StoryHud = { go: number; from?: number; until: number; splits: { label: string; t: number; at: number }[] };
const fmtRun = (v: number) => {
  const cs = Math.max(0, Math.floor(v * 100 + 1e-6));
  const m = Math.floor(cs / 6000), s = Math.floor((cs % 6000) / 100), c = cs % 100;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}.${String(c).padStart(2, "0")}`;
};
const hudValue = (h: StoryHud, x: number) => {
  if (x < h.go) return 0;
  const sp = [...h.splits].sort((a, b) => a.at - b.at);
  let i = -1; sp.forEach((s, k) => { if (x >= s.at) i = k; });
  if (i === sp.length - 1) return sp[i].t;
  const base = i < 0 ? 0 : sp[i].t, from = i < 0 ? h.go : sp[i].at;
  return Math.min(sp[i + 1].t, base + (x - from));
};
const SR = { hud: "#05070f", line: "rgba(243,239,230,0.3)", green: "#7be08a", gold: "#f2b75b", red: "#ff6b5a" };
const SpeedrunHud: React.FC<{ h: StoryHud }> = ({ h }) => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  const x = f / FPS;
  if (x < (h.from ?? h.go) || x >= h.until) return null;
  const v = hudValue(h, x);
  const done = h.splits.filter((s) => x >= s.at);
  const running = x >= h.go && done.length < h.splits.length;
  return (
    <AbsoluteFill style={{ pointerEvents: "none" }}>
      <div style={{ position: "absolute", top: 262, left: 40, right: 40, height: 150, background: SR.hud, border: `3px solid ${SR.line}`, borderRadius: 18, display: "flex", alignItems: "center", padding: "0 26px", gap: 18 }}>
        <div style={{ display: "flex", flexDirection: "column", gap: 6, flex: 1, minWidth: 0 }}>
          <div style={{ fontFamily: F.serif, fontWeight: 600, fontSize: 24, letterSpacing: 4, color: SR.gold }}>AUDITION MONOLOGUE · ANY%</div>
          <div style={{ display: "flex", flexWrap: "wrap", gap: "4px 14px" }}>
            {h.splits.map((s, k) => {
              const on = x >= s.at;
              const pop = on ? spring({ frame: f - Math.round(s.at * FPS), fps, config: { damping: 10, mass: 0.4 } }) : 0;
              return <div key={k} style={{ fontFamily: F.serif, fontWeight: 600, fontVariantNumeric: "tabular-nums", fontSize: 25, color: on ? SR.green : "rgba(243,239,230,0.35)", transform: `scale(${on ? 1.25 - 0.25 * pop : 1})` }}>
                {s.label} {on ? s.t.toFixed(2) : "--.--"}
              </div>;
            })}
          </div>
        </div>
        <div style={{ fontFamily: F.serif, fontWeight: 600, fontVariantNumeric: "tabular-nums", fontSize: 70, color: running ? "#f3efe6" : SR.green, letterSpacing: -1 }}>{fmtRun(v)}</div>
      </div>
    </AbsoluteFill>
  );
};
const SpeedrunSplitSfx: React.FC<{ h: StoryHud }> = ({ h }) => (
  <>{h.splits.map((s, k) => <Sfx key={k} name="pop" at={Math.round(s.at * FPS)} vol={0.55} />)}</>
);
/** A play script on the floor with its running time on a tag. */
const SrPlay: React.FC<{ x: number; y: number; rot: number; title: string; s?: number }> = ({ x, y, rot, title, s = 1 }) => (
  <g transform={`translate(${x} ${y}) rotate(${rot}) scale(${s})`}>
    <rect x={-80} y={-105} width={160} height={210} rx={6} fill="#e9dcc0" stroke={C.ink} strokeWidth={5} />
    <text y={-40} textAnchor="middle" fontFamily={F.serif} fontWeight={600} fontSize={26} fill="#15100c">{title}</text>
    <path d="M-50 -10 L 50 -10 M-50 14 L 40 14" stroke="rgba(21,16,12,0.35)" strokeWidth={5} strokeLinecap="round" />
    <rect x={-58} y={40} width={116} height={50} rx={6} fill={SR.red} stroke={C.ink} strokeWidth={4} />
    <text y={77} textAnchor="middle" fontFamily={F.serif} fontWeight={600} fontSize={32} fill="#fff">3:00</text>
  </g>
);
const SpeedrunScene: React.FC<{ s: Speedrun }> = ({ s }) => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  const b = s.beat;
  const hit = s.hitAt ?? 30;
  let art: React.ReactNode = null, over: React.ReactNode = null, sfx: React.ReactNode = null;
  if (b === "hook") {
    // the hook, there from frame 0 (the cover), the clock at zero under it, Milo at the start line
    const bounce = Math.abs(Math.sin(f / 6)) * 14;
    art = (<>
      <path d="M140 1370 L 940 1370" stroke={C.ink} strokeWidth={6} />
      {Array.from({ length: 10 }).map((_, i) => <rect key={i} x={160 + i * 76} y={1380} width={38} height={22} fill={i % 2 ? C.ink : "transparent"} stroke={C.ink} strokeWidth={3} />)}
      <g transform={`translate(0 ${-bounce})`}>
        <MiloStanding x={540} y={940} start={0} legs={1} />
        <Milo x={540} y={940} r={84} panic={0} hope={0.7} tilt={Math.sin(f / 9) * 5} start={0} />
      </g>
    </>);
    over = (<AbsoluteFill style={{ alignItems: "center", padding: "290px 60px 0" }}>
      <Headline text={s.line} accent={s.accent ?? ""} color={C.ink} size={104} />
      <div style={{ marginTop: 26, background: SR.hud, border: `3px solid ${SR.line}`, borderRadius: 18, padding: "8px 30px", fontFamily: F.serif, fontWeight: 600, fontVariantNumeric: "tabular-nums", fontSize: 96, color: "#f3efe6", opacity: 0.6 + 0.4 * Math.round((Math.sin(f / 5) + 1) / 2) }}>00:00.00</div>
    </AbsoluteFill>);
  } else if (b === "notice") {
    // the audition notice on the door, then his tote spills four plays that each run three minutes
    const spill = prog(f, hit, hit + 14);
    const ask = s.ask ?? "";
    art = (<>
      <rect x={120} y={430} width={470} height={1010} rx={10} fill={PAPER_FILL} stroke={C.ink} strokeWidth={7} />
      <rect x={160} y={480} width={390} height={300} fill="none" stroke={C.inkSoft} strokeWidth={4} />
      <circle cx={540} cy={960} r={16} fill={C.orange} stroke={C.ink} strokeWidth={4} />
      <g transform={`translate(355 1000) rotate(-3) scale(${spring({ frame: f - 2, fps, config: { damping: 12, mass: 0.5 } })})`}>
        <rect x={-190} y={-200} width={380} height={400} fill="#fbf6ea" stroke={C.ink} strokeWidth={5} />
        <circle cx={0} cy={-184} r={10} fill={SR.red} />
        <text y={-120} textAnchor="middle" fontFamily={F.serif} fontWeight={600} fontSize={46} fill="#15100c">AUDITIONS</text>
        <text y={-60} textAnchor="middle" fontFamily={F.serif} fontWeight={600} fontSize={28} fill="#15100c">bring one monologue:</text>
        {ask.split("\n").map((l, i) => <text key={i} y={10 + i * 56} textAnchor="middle" fontFamily={F.serifI} fontStyle="italic" fontSize={50} fill={SR.red}>{l}</text>)}
        <path d={`M-150 ${30 + 56 * Math.max(0, ask.split("\n").length - 1) + 22} L ${-150 + 300 * prog(f, 10, 26)} ${30 + 56 * Math.max(0, ask.split("\n").length - 1) + 22}`} stroke={SR.red} strokeWidth={6} strokeLinecap="round" />
      </g>
      <MiloStanding x={800} y={860} start={0} legs={1} />
      <Milo x={800} y={860} r={80} panic={f >= hit ? 0.9 : 0.1} hope={f < hit ? 0.3 : 0} tilt={f >= hit ? Math.sin(f / 2) * 3 : -6} start={0} />
      {/* the tote, then four plays on the floor, each with its running time */}
      <g transform={`translate(${880} ${1230}) rotate(${-6 + spill * 70})`}>
        <path d="M-44 -70 C -44 -150, 44 -150, 44 -70" fill="none" stroke={C.ink} strokeWidth={8} strokeLinecap="round" />
        <path d="M-74 -72 L 74 -72 L 64 84 L -64 84 Z" fill="#c9a24a" stroke={C.ink} strokeWidth={6} strokeLinejoin="round" />
      </g>
      {spill > 0 && [["HAMLET", -14], ["MEDEA", 9], ["SAINT JOAN", -6], ["ELECTRA", 12]].map(([t, r], i) => {
        const p = spring({ frame: f - hit - i * 4, fps, config: { damping: 11, mass: 0.6 } });
        return <SrPlay key={i} x={880 - p * (130 + i * 150)} y={1280 + p * (150 + (i % 2) * 50)} rot={(r as number) * p} title={t as string} s={0.9} />;
      })}
    </>);
    over = <>{f >= hit + 10 && <Rise at={hit + 10} style={{ position: "absolute", top: 1180, left: 60, width: 420 }}>
      <div style={{ fontFamily: F.serif, fontWeight: 600, fontVariantNumeric: "tabular-nums", fontSize: 40, color: SR.red, textAlign: "center", transform: "rotate(-4deg)" }}>every one: 3:00</div></Rise>}</>;
    sfx = <><Sfx name="pencil_short" at={10} vol={0.4} /><Sfx name="toss" at={hit} vol={0.6} />{[0, 1, 2, 3].map((i) => <Sfx key={i} name="thud" at={hit + 6 + i * 4} vol={0.35} />)}</>;
  } else if (b === "go") {
    // 3, 2, 1, GO: one number a beat, a riser under it, a punch on GO
    const step = Math.max(6, Math.round(hit / 4));
    const [c3, c2, c1, cg] = s.count ?? [hit - step * 3, hit - step * 2, hit - step, hit];
    const n = f < c3 ? "" : f < c2 ? "3" : f < c1 ? "2" : f < cg ? "1" : "GO";
    const at = n === "GO" ? cg : n === "1" ? c1 : n === "2" ? c2 : c3;
    const p = spring({ frame: f - at, fps, config: { damping: 9, mass: 0.5 } });
    art = (<>
      <MiloStanding x={540} y={1150} start={0} legs={1} />
      <Milo x={540} y={1150} r={80} panic={n === "GO" ? 0 : 0.4} hope={n === "GO" ? 1 : 0} tilt={n === "GO" ? -10 : 0} start={0} />
    </>);
    over = (<AbsoluteFill style={{ alignItems: "center", paddingTop: 470 }}>
      <div style={{ fontFamily: F.serif, fontWeight: 600, fontSize: n === "GO" ? 330 : 380, lineHeight: 1, color: n === "GO" ? SR.green : C.ink, transform: `scale(${1.5 - 0.5 * p})`, opacity: Math.min(1, p * 2) }}>{n === "GO" ? "GO!" : n}</div>
    </AbsoluteFill>);
    sfx = <><Sfx name="riser" at={Math.max(0, (s.count?.[0] ?? 30) - 30)} vol={0.5} /><Sfx name="boop_lo" at={c3} vol={0.5} /><Sfx name="boop_lo" at={c2} vol={0.5} /><Sfx name="boop_lo" at={c1} vol={0.5} /><Sfx name="boop_hi" at={cg} vol={0.6} /><Sfx name="punch" at={cg} vol={0.6} /></>;
    if (n === "GO") over = <>{over}<AbsoluteFill style={{ background: `rgba(123,224,138,${Math.max(0, 0.35 - (f - cg) * 0.05)})` }} /></>;
  } else if (b === "record") {
    // NEW WORLD RECORD with the real time, the real splits under it, Milo with his arms up
    const p = spring({ frame: f - hit, fps, config: { damping: 8, mass: 0.6 } });
    art = (<>
      {Array.from({ length: 26 }).map((_, i) => {
        const t = Math.max(0, f - hit); const x = 80 + ((i * 137) % 920), y = 300 + t * (9 + (i % 5) * 2) - ((i * 71) % 300);
        return <rect key={i} x={x} y={y} width={18} height={30} fill={[SR.gold, SR.green, SR.red, "#6fc3ff"][i % 4]} transform={`rotate(${t * 9 + i * 30} ${x} ${y})`} opacity={f >= hit ? 1 : 0} />;
      })}
      <MiloStanding x={540} y={1080} start={0} legs={1} />
      <path d={`M460 1240 L 380 ${1080 - 30 * p} M620 1240 L 700 ${1080 - 30 * p}`} stroke={C.ink} strokeWidth={10} strokeLinecap="round" />
      <Milo x={540} y={1080} r={80} panic={0} hope={1} tilt={Math.sin(f / 5) * 6} start={0} />
    </>);
    over = (<AbsoluteFill style={{ alignItems: "center", paddingTop: 290 }}>
      <div style={{ transform: `rotate(-6deg) scale(${f >= hit ? 1.6 - 0.6 * p : 0})`, border: `10px solid ${SR.red}`, borderRadius: 16, padding: "10px 34px", textAlign: "center", background: "rgba(13,16,32,0.85)" }}>
        <div style={{ fontFamily: F.serif, fontWeight: 600, fontVariantNumeric: "tabular-nums", fontSize: 70, lineHeight: 1.05, color: SR.red, letterSpacing: 4 }}>NEW WORLD<br />RECORD</div>
        <div style={{ fontFamily: F.serif, fontWeight: 600, fontVariantNumeric: "tabular-nums", fontSize: 104, color: "#f3efe6" }}>{s.time}</div>
      </div>
      <div style={{ marginTop: 36, display: "flex", flexWrap: "wrap", justifyContent: "center", gap: "8px 26px", maxWidth: 820 }}>
        {(s.splits ?? []).map((x, k) => <Rise key={k} at={hit + 8 + k * 3}><div style={{ fontFamily: F.serif, fontWeight: 600, fontVariantNumeric: "tabular-nums", fontSize: 42, color: SR.green }}>{x.label} {x.t.toFixed(2)}</div></Rise>)}
      </div>
    </AbsoluteFill>);
    sfx = <><Sfx name="punch" at={hit} vol={0.8} /><Sfx name="chime" at={hit + 3} vol={0.6} /></>;
  }
  return (
    <AbsoluteFill>
      {sfx}
      <svg viewBox="0 0 1080 1920" style={{ position: "absolute", inset: 0 }}>{art}</svg>
      {over}
    </AbsoluteFill>
  );
};

/** Captions on everything that is said (Canberk, 2026-12-14: "we can put captions, the subtitle, on whatever
 *  the person is saying"). The one line left out is the hook, which is already on screen big from frame 0.
 *  "sub": false in older specs is ignored; set REMOTION_CAPTIONS=spec to go back to per-line choices. */
const CAPTIONS_ALL = !(typeof process !== "undefined" && (process.env as Record<string, string | undefined>)?.REMOTION_CAPTIONS === "spec");
const norm = (x?: string) => (x ?? "").toLowerCase().replace(/[^a-z0-9 ]/g, "").replace(/\s+/g, " ").trim();
const StoryCaptions: React.FC<{ lines: StoryVoice["lines"]; until: number; hook?: string; high?: [number, number][] }> = ({ lines, until, hook, high = [] }) => {
  const f = useCurrentFrame();
  const t = f / FPS;
  if (t >= until) return null;
  const dur = (l: StoryVoice["lines"][number]) => l.dur ?? (l.words?.length ? l.words[l.words.length - 1].e + 0.15 : l.text.split(" ").length * 0.36 + 0.4);
  const isHook = (l: StoryVoice["lines"][number], i: number) => i === 0 && !!hook && (norm(hook).includes(norm(l.text)) || norm(l.text).includes(norm(hook)));
  const shown = (l: StoryVoice["lines"][number], i: number) => (CAPTIONS_ALL ? !isHook(l, i) : l.sub !== false);
  const line = lines.find((l, i) => shown(l, i) && t >= l.at - 0.05 && t <= l.at + dur(l) + 0.25);
  if (!line) return null;
  const lt = t - line.at;
  const all = line.words?.length ? line.words : line.text.split(" ").map((w, i) => ({ w, s: i * 0.34, e: i * 0.34 + 0.3 }));
  // Show the narration in short chunks (at most 6 words) so a long line never fills the screen.
  const chunks: typeof all[] = [];
  for (let i = 0; i < all.length; i += 6) chunks.push(all.slice(i, i + 6));
  const chunk = chunks.find((c, i) => lt < (chunks[i + 1]?.[0].s ?? Infinity) - 0.02) ?? chunks[chunks.length - 1];
  const op = interpolate(lt, [-0.05, 0.1, dur(line) + 0.05, dur(line) + 0.25], [0, 1, 1, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  // Over the app the phone fills the middle and the bottom: the caption sits above the phone instead
  // (under the top safe zone), so it never covers the app.
  const up = high.some(([a, b]) => t >= a && t < b);
  return (
    <AbsoluteFill style={{ justifyContent: up ? "flex-start" : "flex-end", alignItems: "center", padding: up ? "285px 150px 0 80px" : "0 170px 450px 80px", opacity: op, pointerEvents: "none" }}>
      <div style={{ background: DARK() ? "#05070f" : LOOK === "collage" ? "#1f2a2a" : C.ink, border: DARK() ? "2px solid rgba(243,239,230,0.28)" : undefined, borderRadius: 22, padding: "16px 28px", boxShadow: "0 8px 30px rgba(33,26,21,0.25)",
        textAlign: "center", fontFamily: F.serif, fontWeight: 600, fontSize: 50, lineHeight: 1.2, color: "#fbf7f0", maxWidth: 830 }}>
        {chunk.map((w, i) => {
          const on = lt >= w.s - 0.02;
          const now = on && lt <= w.e + 0.08;
          return <span key={i} style={{ opacity: on ? 1 : 0.45, color: now ? "#f5a35c" : undefined, marginRight: 14, display: "inline-block" }}>{w.w}</span>;
        })}
      </div>
    </AbsoluteFill>
  );
};

// ---------- guess the play in three words (2026-12-10, wildcard quiz, paper look) ----------
/** A shareable five round quiz: three paper ink word cards slam in as George reads them, a 3 2 1 countdown
 *  ring ticks in the quiet, then the answer stamps down across the cards. Milo keeps score on a card in the
 *  corner (ticks for the ones he gets; round five his guess bubble says the wrong play and gets a cross).
 *  Only famous plays, named, never described. Original drawings. */
type Quiz = { type: "quiz"; beat: "hook" | "clue" | "answer"; seconds: number; line: string; accent?: string; in?: StoryTransition;
  /** 1 to 5 */ round?: number; /** the three clue words */ words?: string[]; /** the answer stamp */ answer?: string;
  /** scene frames each card lands (from the voice) */ cardsAt?: number[]; /** scene frame the countdown starts (clue) */ countAt?: number;
  /** frames per countdown number */ countStep?: number; /** scene frame the stamp lands (answer) */ hitAt?: number;
  /** Milo's ticks so far, before this answer: "y" right, "n" wrong */ marks?: string; /** Milo got this one (answer beats) */ right?: boolean;
  /** Milo's wrong guess bubble, shown in the countdown and crossed at the answer */ guess?: string };
const QuizCard: React.FC<{ word: string; i: number; at: number; small?: number }> = ({ word, i, at, small = 0 }) => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  if (f < at) return null;
  const p = spring({ frame: f - at, fps, config: { damping: 10, mass: 0.45 } });
  const rot = [-3, 2.5, -1.5][i % 3];
  const top = 430 + i * 215 - small * i * 20;
  return (
    <div style={{ position: "absolute", left: 150, width: 720, top, height: 180, background: PAGE, border: `6px solid ${C.ink}`, borderRadius: 10,
      boxShadow: "8px 10px 0 rgba(33,26,21,0.16)", transform: `rotate(${rot}deg) scale(${(1.5 - 0.5 * p) * (1 - small * 0.1)})`, opacity: Math.min(1, p * 2) * (1 - small * 0.7),
      display: "flex", alignItems: "center", justifyContent: "center" }}>
      <div style={{ position: "absolute", top: 14, left: 22, fontFamily: F.type, fontSize: 28, color: C.orange, letterSpacing: 3 }}>{i + 1}</div>
      <div style={{ fontFamily: F.serif, fontWeight: 600, fontSize: word.length > 10 ? 96 : 116, color: C.ink, letterSpacing: -1 }}>{word}</div>
    </div>
  );
};
const QuizScore: React.FC<{ marks: string; fresh?: "y" | "n"; at?: number; guess?: string; guessAt?: number; crossAt?: number }> = ({ marks, fresh, at = 0, guess, guessAt = 0, crossAt = 1e9 }) => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  const all = marks + (fresh && f >= at ? fresh : "");
  const got = all.split("").filter((m) => m === "y").length;
  const pk = fresh && f >= at ? spring({ frame: f - at, fps, config: { damping: 8, mass: 0.4 } }) : 1;
  const sad = all.endsWith("n") ? 1 : 0;
  const gp = guess && f >= guessAt ? spring({ frame: f - guessAt, fps, config: { damping: 11, mass: 0.5 } }) : 0;
  return (
    <>
      <svg viewBox="0 0 1080 1920" style={{ position: "absolute", inset: 0 }}>
        <Milo x={200} y={1330} r={76} panic={sad * 0.8} hope={sad ? 0 : 0.6} tilt={Math.sin(f / 10) * 5 - sad * 8} start={0} />
        {/* the score card in his hand */}
        <g transform={`translate(560 1340) rotate(-3) scale(${0.9 + 0.1 * pk})`}>
          <rect x={-250} y={-80} width={500} height={160} rx={10} fill={PAGE} stroke={C.ink} strokeWidth={6} />
          <text x={-224} y={-34} fontFamily={F.type} fontSize={28} fill={C.orange} letterSpacing={3}>MILO'S SCORE</text>
          {[0, 1, 2, 3, 4].map((k) => {
            const m = all[k];
            const x = -200 + k * 72;
            return <g key={k} transform={`translate(${x} 30)`}>
              <rect x={-26} y={-26} width={52} height={52} rx={6} fill="none" stroke={C.inkSoft} strokeWidth={4} />
              {m === "y" && <path d="M-16 0 L -4 14 L 18 -16" stroke={C.ink} strokeWidth={8} fill="none" strokeLinecap="round" strokeLinejoin="round" />}
              {m === "n" && <path d="M-15 -15 L 15 15 M15 -15 L -15 15" stroke={C.orange} strokeWidth={8} strokeLinecap="round" />}
            </g>;
          })}
          <text x={226} y={46} textAnchor="end" fontFamily={F.serif} fontWeight={600} fontSize={64} fill={C.ink}>{got}/5</text>
        </g>
      </svg>
      {guess && gp > 0 && (
        <div style={{ position: "absolute", left: 120, top: 1110, transform: `scale(${gp})`, transformOrigin: "left bottom" }}>
          <div style={{ position: "relative", background: PAGE, border: `5px solid ${C.ink}`, borderRadius: 30, borderBottomLeftRadius: 6, padding: "14px 26px",
            fontFamily: F.serifI, fontStyle: "italic", fontSize: 50, color: C.ink, whiteSpace: "nowrap" }}>
            {guess}
            {f >= crossAt && <svg width="100%" height="100%" viewBox="0 0 100 100" preserveAspectRatio="none" style={{ position: "absolute", inset: 0 }}>
              <path d={`M6 ${50 + 4} L ${6 + 88 * prog(f, crossAt, crossAt + 6)} ${50 - 4}`} stroke={C.orange} strokeWidth={6} vectorEffect="non-scaling-stroke" strokeLinecap="round" style={{ strokeWidth: 9 }} />
            </svg>}
          </div>
        </div>
      )}
    </>
  );
};
const QuizScene: React.FC<{ s: Quiz }> = ({ s }) => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  const words = s.words ?? [];
  const cardsAt = s.cardsAt ?? [4, 14, 24];
  const marks = s.marks ?? "";
  const roundTag = s.round ? (
    <div style={{ position: "absolute", top: 292, left: 0, right: 0, textAlign: "center", fontFamily: F.type, fontSize: 40, letterSpacing: 8, color: C.orange }}>
      ROUND {s.round} OF 5
    </div>
  ) : null;
  if (s.beat === "hook") {
    // the hook big from frame 0; three blank cards with question marks fan in below, Milo with his score card
    const qs = ["?", "?", "?"];
    return (
      <AbsoluteFill>
        <AbsoluteFill style={{ alignItems: "center", padding: "280px 70px 0" }}><Headline text={s.line} accent={s.accent ?? ""} color={C.ink} size={104} /></AbsoluteFill>
        {qs.map((q, i) => {
          const p = spring({ frame: f - 6 - i * 6, fps, config: { damping: 11, mass: 0.5 } });
          return <div key={i} style={{ position: "absolute", left: 120 + i * 290, top: 770, width: 250, height: 330, background: PAGE, border: `6px solid ${C.ink}`, borderRadius: 12,
            boxShadow: "8px 10px 0 rgba(33,26,21,0.16)", transform: `rotate(${(i - 1) * 7}deg) translateY(${(1 - p) * 160}px)`, opacity: Math.min(1, p * 2),
            display: "flex", alignItems: "center", justifyContent: "center", fontFamily: F.serif, fontWeight: 600, fontSize: 190, color: C.orange }}>{q}</div>;
        })}
        {[0, 1, 2].map((i) => <Sfx key={i} name="pop" at={6 + i * 6} vol={0.45} />)}
        <QuizScore marks="" />
      </AbsoluteFill>
    );
  }
  if (s.beat === "clue") {
    const step = s.countStep ?? 17;
    const c0 = s.countAt ?? (cardsAt[2] + 18);
    const k = Math.floor((f - c0) / step);
    const n = f >= c0 && k < 3 ? 3 - k : 0;
    const within = f >= c0 ? ((f - c0) % step) / step : 0;
    const pk = n ? spring({ frame: (f - c0) % step, fps, config: { damping: 9, mass: 0.35 } }) : 0;
    return (
      <AbsoluteFill>
        {roundTag}
        {words.map((w, i) => <QuizCard key={i} word={w} i={i} at={cardsAt[i]} />)}
        {words.map((_, i) => <Sfx key={i} name="punch" at={cardsAt[i]} vol={0.45} />)}
        {[0, 1, 2].map((i) => <Sfx key={"t" + i} name="cine/tick" at={c0 + i * step} vol={0.75} />)}
        {n > 0 && (
          <svg viewBox="0 0 1080 1920" style={{ position: "absolute", inset: 0 }}>
            <g transform={`translate(790 1150) scale(${1.2 - 0.2 * pk})`}>
              <circle r={92} fill={C.orange} stroke={C.ink} strokeWidth={7} />
              <circle r={74} fill="none" stroke="#fffdf7" strokeWidth={10} strokeDasharray={2 * Math.PI * 74} strokeDashoffset={2 * Math.PI * 74 * within} transform="rotate(-90)" strokeLinecap="round" />
              <text y={42} textAnchor="middle" fontFamily={F.serif} fontWeight={600} fontSize={120} fill="#fffdf7">{n}</text>
            </g>
          </svg>
        )}
        <QuizScore marks={marks} guess={s.guess} guessAt={c0} />
      </AbsoluteFill>
    );
  }
  // answer: the cards stay, the stamp lands across them
  const hit = s.hitAt ?? 2;
  const p = f >= hit ? spring({ frame: f - hit, fps, config: { damping: 10, mass: 0.6 } }) : 0;
  const ans = s.answer ?? s.line;
  return (
    <AbsoluteFill>
      {roundTag}
      {words.map((w, i) => <QuizCard key={i} word={w} i={i} at={-30} small={Math.min(1, p)} />)}
      {f >= hit && (
        <div style={{ position: "absolute", left: 90, right: 90, top: 620, display: "flex", justifyContent: "center", transform: `rotate(-7deg) scale(${2.2 - 1.2 * p})`, opacity: Math.min(1, p * 3) }}>
          <div style={{ border: `12px solid ${C.orange}`, borderRadius: 18, padding: "26px 40px", background: PAPER_FILL, textAlign: "center", boxShadow: "10px 12px 0 rgba(33,26,21,0.14)" }}>
            <div style={{ fontFamily: F.type, fontSize: 34, letterSpacing: 8, color: C.orange }}>IT'S</div>
            <div style={{ fontFamily: F.serif, fontWeight: 600, fontSize: ans.length > 12 ? 104 : 136, lineHeight: 1.02, color: C.orange }}>{ans}</div>
          </div>
        </div>
      )}
      <Sfx name="thud" at={hit} vol={0.7} />
      <Sfx name={s.right ? "chime" : "boop_lo"} at={hit + 8} vol={0.45} />
      <QuizScore marks={marks} fresh={s.right ? "y" : "n"} at={hit + 8} guess={s.guess} guessAt={-30} crossAt={hit + 8} />
    </AbsoluteFill>
  );
};

// ---------- swipe: if famous characters had dating profiles, cut-paper collage (2026-12-11) ----------
/** Milo on his sofa swiping a paper dating app. hook: the sofa, the glowing phone, the hook card big from frame 0.
 *  card: one profile in the paper phone (a cut-paper portrait, a name, handwritten bio lines that land as they are
 *  read), stamped NOPE and swiped left on the last word, or LIKE and swiped right. match: IT'S A MATCH, hearts burst.
 *  Famous characters are named, never described by a prop alone. Original drawings, no app's real branding. */
type Swipe = { type: "swipe"; beat: "hook" | "card" | "match"; seconds: number; line: string; accent?: string; in?: StoryTransition;
  hook?: string[]; red?: number[];
  /** the profile */ who?: "hamlet" | "lady" | "romeo" | "phantom" | "match"; name?: string; place?: string; bio?: string[];
  /** scene frames each bio line lands (default spread over the read) */ bioAt?: number[];
  /** left = NOPE, right = LIKE */ dir?: "left" | "right"; /** scene frame the card flies (default near the end) */ swipeAt?: number; /** scene frame the NOPE / LIKE stamp lands */ stampAt?: number };
const SWP = { wall: "#3b3552", floor: "#b5532e", sofa: "#5f8f5a", sofaDark: "#47704a", phone: "#1f2a2a", screen: "#fbf7ee", nope: "#c8361b", like: "#4f8a3a", gold: "#e2a72a" };
const SW_PHOTO: Record<string, string> = { hamlet: "#7a8fa6", lady: "#e2a72a", romeo: "#e98aa0", phantom: "#2b2433", match: "#5f8f5a" };
/** The portrait inside a profile photo window, centred on x = 540, the head about y = 610. */
const SwPortrait: React.FC<{ who: string }> = ({ who }) => {
  const f = useCurrentFrame();
  if (who === "hamlet") return (
    <g>
      <CPerson x={510} y={1040} s={1} outfit="trousers" top="#1f2a2a" hair={CP.hair} hairStyle="short" arms="down" seed={1} />
      {/* he holds up a skull and talks to it */}
      <g transform={`translate(680 ${640 + Math.sin(f / 10) * 4})`} filter="url(#tornS)">
        <rect x={-12} y={40} width={24} height={110} rx={10} fill="#1f2a2a" />
        <circle cx={0} cy={44} r={20} fill={CP.skin} />
        <circle cx={0} cy={0} r={44} fill={CP.white} /><rect x={-24} y={30} width={48} height={28} rx={6} fill={CP.white} />
        <circle cx={-16} cy={-2} r={11} fill="#1f2a2a" /><circle cx={16} cy={-2} r={11} fill="#1f2a2a" />
        <rect x={-14} y={34} width={4} height={14} fill="#1f2a2a" /><rect x={-2} y={34} width={4} height={14} fill="#1f2a2a" /><rect x={10} y={34} width={4} height={14} fill="#1f2a2a" />
      </g>
    </g>
  );
  if (who === "lady") return (
    <g>
      <CPerson x={540} y={1040} s={1} dress={CP.red} hair="#8a3a1c" hairStyle="long" arms="hip" seed={2} />
      {/* a paper crown */}
      <path d="M484 556 l14 -52 l20 32 l22 -44 l22 44 l20 -32 l14 52 z" fill={SWP.gold} filter="url(#tornS)" />
    </g>
  );
  if (who === "romeo") return (
    <g>
      <CPerson x={540} y={1040} s={1} outfit="trousers" top={CP.teal} hair={CP.hair2} hairStyle="curly" arms="script" seed={3} />
      {/* a rose instead of a script */}
      <rect x={480} y={734} width={120} height={100} fill={SW_PHOTO.romeo} />
      <g transform="translate(560 720) rotate(-18)" filter="url(#tornS)">
        <rect x={-4} y={0} width={8} height={120} fill={CP.green} />
        <circle cx={0} cy={-6} r={26} fill={CP.red} /><circle cx={-10} cy={-14} r={12} fill="#a52a16" />
      </g>
    </g>
  );
  if (who === "phantom") return (
    <g>
      {/* a cape behind him and one candle */}
      <path d="M380 1040 L470 700 L610 700 L700 1040 Z" fill="#120e16" filter="url(#torn)" />
      <CPerson x={540} y={1040} s={1} outfit="trousers" top="#1f2a2a" hair={CP.hair} hairStyle="short" arms="down" seed={4} />
      <rect x={548} y={584} width={64} height={52} rx={22} fill={CP.white} filter="url(#tornS)" />
      <g transform="translate(330 820)">
        <rect x={-14} y={0} width={28} height={110} fill={CP.cream} filter="url(#tornS)" />
        <ellipse cx={0} cy={-18 + Math.sin(f / 4) * 2} rx={12} ry={22} fill={SWP.gold} />
      </g>
    </g>
  );
  // match: no face, a stack of script pages with a FUNNY stamp and the length
  return (
    <g>
      <rect x={380} y={520} width={300} height={360} fill={CP.white} filter="url(#torn)" transform="rotate(-6 530 700)" />
      <rect x={400} y={500} width={300} height={360} fill={CP.cream} filter="url(#torn)" transform="rotate(4 550 680)" />
      {[0, 1, 2, 3, 4, 5].map((k) => <rect key={k} x={430} y={560 + k * 40} width={k % 2 ? 200 : 240} height={10} rx={4} fill="#cdbf9f" transform="rotate(4 550 680)" />)}
      <g transform="rotate(-12 560 700)"><rect x={430} y={650} width={250} height={84} fill="none" stroke={CP.red} strokeWidth={8} />
        <text x={555} y={714} textAnchor="middle" fontFamily="ArchivoBlack" fontSize={56} fill={CP.red}>FUNNY</text></g>
    </g>
  );
};
/** The paper phone with one profile. k = 0..1 swipe progress, dir = which way, stamp = 0..1 */
const SwPhone: React.FC<{ s: Swipe; k: number; stamp: number; bioIn: (i: number) => number }> = ({ s, k, stamp, bioIn }) => {
  const dir = s.dir === "right" ? 1 : -1;
  const who = s.who ?? "hamlet";
  const bio = s.bio ?? [];
  return (
    <g>
      {/* the phone */}
      <rect x={170} y={300} width={740} height={1190} rx={80} fill={SWP.phone} filter="url(#torn)" />
      <rect x={196} y={326} width={688} height={1138} rx={60} fill={SWP.screen} />
      {/* app header: an invented app */}
      <g transform="translate(470 392)"><CHeart r={18} /></g>
      <text x={500} y={404} fontFamily="ArchivoBlack" fontSize={34} fill={SWP.phone}>callback</text>
      {/* the next card waiting under this one */}
      <rect x={236} y={448} width={608} height={850} rx={30} fill="#e7dcc4" transform="rotate(2 540 870)" />
      {/* this card */}
      <g transform={`translate(${dir * 900 * k} ${-60 * Math.sin(Math.PI * k)}) rotate(${dir * 22 * k} 540 1300)`}>
        <rect x={226} y={440} width={628} height={860} rx={30} fill={CP.white} filter="url(#torn)" />
        <clipPath id={`swc-${who}`}><rect x={246} y={460} width={588} height={420} rx={20} /></clipPath>
        <g clipPath={`url(#swc-${who})`}>
          <rect x={246} y={460} width={588} height={420} fill={SW_PHOTO[who]} filter="url(#fibre)" />
          <SwPortrait who={who} />
        </g>
        <text x={262} y={950} fontFamily="ArchivoBlack" fontSize={Math.min(58, Math.floor(570 / (Math.max(1, (s.name ?? "").length) * 0.78)))} fill={SWP.phone}>{(s.name ?? "").toUpperCase()}</text>
        {s.place && <text x={264} y={994} fontFamily="Caveat" fontSize={36} fill="#7a6f5c">{s.place}</text>}
        {bio.map((b, i) => { const p = bioIn(i); return p <= 0 ? null : (
          <text key={i} x={264 + (1 - p) * 30} y={1062 + i * 64} fontFamily="Caveat" fontSize={b.length > 24 ? 48 : 54} fill={SWP.phone} opacity={Math.min(1, p * 1.5)}>{b}</text>); })}
        {/* the stamp */}
        {stamp > 0 && (
          <g transform={`translate(${dir < 0 ? 680 : 400} 560) rotate(${dir < 0 ? 16 : -16}) scale(${1.8 - 0.8 * stamp})`} opacity={Math.min(1, stamp * 2)}>
            <rect x={-150} y={-56} width={300} height={112} rx={12} fill="rgba(251,247,238,0.85)" stroke={dir < 0 ? SWP.nope : SWP.like} strokeWidth={12} />
            <text x={0} y={30} textAnchor="middle" fontFamily="ArchivoBlack" fontSize={76} fill={dir < 0 ? SWP.nope : SWP.like}>{dir < 0 ? "NOPE" : "LIKE"}</text>
          </g>
        )}
      </g>
      {/* the two buttons */}
      <g transform={`translate(420 1384) scale(${dir < 0 ? 1 + 0.25 * Math.sin(Math.PI * Math.min(1, stamp)) : 1})`}>
        <circle r={54} fill={CP.white} stroke={SWP.nope} strokeWidth={8} />
        <path d="M-20 -20 L20 20 M20 -20 L-20 20" stroke={SWP.nope} strokeWidth={10} strokeLinecap="round" />
      </g>
      <g transform={`translate(660 1384) scale(${dir > 0 ? 1 + 0.25 * Math.sin(Math.PI * Math.min(1, stamp)) : 1})`}>
        <circle r={54} fill={CP.white} stroke={SWP.like} strokeWidth={8} />
        <CHeart r={22} fill={SWP.like} />
      </g>
    </g>
  );
};
const SwipeScene: React.FC<{ s: Swipe }> = ({ s }) => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  const dur = Math.round(s.seconds * FPS);
  if (s.beat === "hook") {
    return (
      <AbsoluteFill>
        <Sfx name="pop" at={PREROLL + 10} vol={0.4} />
        <Sfx name="cine/plink" at={PREROLL + 26} vol={0.4} />
        <svg viewBox="0 0 1080 1920" style={{ position: "absolute", inset: 0 }}>
          <rect width={1080} height={1920} fill={SWP.wall} filter="url(#fibre)" />
          <rect x={-30} y={1420} width={1140} height={540} fill={SWP.floor} filter="url(#torn)" />
          {/* the sofa back, Milo sitting, the seat over his legs, the arms */}
          <rect x={110} y={1000} width={860} height={300} rx={40} fill={SWP.sofaDark} filter="url(#torn)" />
          <CMilo x={540} y={1400} s={0.82} tote={false} />
          <rect x={140} y={1250} width={800} height={170} fill={SWP.sofa} filter="url(#torn)" />
          <rect x={70} y={1130} width={120} height={330} rx={36} fill={SWP.sofa} filter="url(#torn)" />
          <rect x={890} y={1130} width={120} height={330} rx={36} fill={SWP.sofa} filter="url(#torn)" />
          {/* the tote spilled on the floor beside him */}
          <rect x={150} y={1500} width={140} height={120} fill={CP.kraft} filter="url(#torn)" transform="rotate(-10 220 1560)" />
          <rect x={260} y={1530} width={96} height={70} fill={CP.white} filter="url(#tornS)" transform="rotate(12 308 1565)" />
          {/* the phone in his hands, glowing */}
          <ellipse cx={540} cy={1180} rx={150} ry={110} fill="#f6d9a0" opacity={0.18 + 0.06 * Math.sin(f / 6)} />
          <g transform="translate(540 1190) rotate(-4)">
            <rect x={-56} y={-96} width={112} height={180} rx={16} fill={SWP.phone} filter="url(#tornS)" />
            <rect x={-46} y={-84} width={92} height={150} rx={10} fill="#f6d9a0" />
            <g transform="translate(0 -6)"><CHeart r={20} /></g>
          </g>
          {/* little paper hearts drifting up from the phone */}
          {[0, 1, 2, 3].map((k) => { const t = ((f + k * 19) % 76) / 76; return (
            <g key={k} transform={`translate(${520 + (k - 1.5) * 70 + Math.sin(f / 9 + k) * 18} ${1080 - t * 380}) scale(${0.6 + 0.3 * (k % 2)})`} opacity={0.9 * (1 - t)}><CHeart r={24} fill={k % 2 ? CP.pink : CP.red} /></g>); })}
        </svg>
        <CHook lines={s.hook ?? [s.line]} red={s.red} y={300} size={84} />
      </AbsoluteFill>
    );
  }
  if (s.beat === "match") {
    // the match card flies in again small, IT'S A MATCH stamps down, paper hearts burst out of the middle
    const hit = 4;
    const p = spring({ frame: f - hit, fps, config: { damping: 9, mass: 0.6 } });
    return (
      <AbsoluteFill>
        <Sfx name="punch" at={hit} vol={0.55} />
        <Sfx name="chime" at={hit + 6} vol={0.55} />
        <Sfx name="cine/reveal" at={hit + 2} vol={0.4} />
        <svg viewBox="0 0 1080 1920" style={{ position: "absolute", inset: 0 }}>
          <rect width={1080} height={1920} fill={CP.red} filter="url(#fibre)" />
          {/* rays of torn paper */}
          {Array.from({ length: 12 }).map((_, k) => (
            <path key={k} d="M540 900 L 520 -400 L 560 -400 Z" fill={CP.pink} opacity={0.45} transform={`rotate(${k * 30 + f * 0.6} 540 900)`} />
          ))}
          {/* the burst */}
          {Array.from({ length: 22 }).map((_, k) => {
            const ang = (k / 22) * Math.PI * 2 + (k % 3) * 0.2;
            const q = spring({ frame: f - hit - (k % 4), fps, config: { damping: 14, mass: 0.8 } });
            const r = q * (300 + (k % 5) * 70) + Math.max(0, f - hit - 20) * 2;
            return <g key={k} transform={`translate(${540 + Math.cos(ang) * r} ${900 + Math.sin(ang) * r * 1.2}) rotate(${(k % 7) * 20 - 60}) scale(${0.7 + (k % 3) * 0.35})`} opacity={q > 0.02 ? 1 : 0}>
              <CHeart r={30} fill={[CP.white, CP.pink, SWP.gold, CP.cream][k % 4]} /></g>;
          })}
          <g transform={`translate(540 900) rotate(-6) scale(${f < hit ? 0 : 2.2 - 1.2 * p})`} opacity={Math.min(1, p * 3)}>
            <rect x={-420} y={-190} width={840} height={380} fill={CP.cream} filter="url(#torn)" />
            <text x={0} y={-30} textAnchor="middle" fontFamily="ArchivoBlack" fontSize={150} fill={CP.red}>IT'S A</text>
            <text x={0} y={130} textAnchor="middle" fontFamily="ArchivoBlack" fontSize={150} fill={CP.red}>MATCH</text>
          </g>
        </svg>
        <svg viewBox="0 0 1080 1920" style={{ position: "absolute", inset: 0 }}>
          {/* Milo pops up from the bottom, delighted */}
          <g transform={`translate(0 ${(1 - spring({ frame: f - hit - 8, fps, config: { damping: 11, mass: 0.6 } })) * 500})`}><CMilo x={540} y={1760} s={0.62} tote={false} panic={0.5} talk={0.6} /></g>
        </svg>
      </AbsoluteFill>
    );
  }
  // card
  const bio = s.bio ?? [];
  const swipeAt = s.swipeAt ?? Math.max(20, dur - 16);
  const bioAt = s.bioAt ?? bio.map((_, i) => Math.round(10 + (i * (swipeAt - 34)) / Math.max(1, bio.length)));
  const bioIn = (i: number) => spring({ frame: f - bioAt[i], fps, config: { damping: 12, mass: 0.5 } }) * (f >= bioAt[i] ? 1 : 0);
  const stampAt = s.stampAt ?? swipeAt - 8;
  const stamp = f >= stampAt ? spring({ frame: f - stampAt, fps, config: { damping: 10, mass: 0.5 } }) : 0;
  const k = cease(f, swipeAt, swipeAt + 10);
  const dir = s.dir === "right" ? 1 : -1;
  // Milo's thumb: a navy sleeve and a hand coming up from the bottom, dragging the card
  const thumbX = 720 + dir * 0 - (dir < 0 ? 380 : -60) * k + (dir > 0 ? -300 : 0) * (1 - k);
  return (
    <AbsoluteFill>
      {bio.map((_, i) => <Sfx key={i} name="pencil_short" at={bioAt[i]} vol={0.3} />)}
      <Sfx name="thud" at={stampAt} vol={0.5} />
      <Sfx name="whoosh" at={swipeAt} vol={0.5} />
      <Sfx name={dir < 0 ? "boop_lo" : "chime"} at={swipeAt + 2} vol={0.4} />
      <svg viewBox="0 0 1080 1920" style={{ position: "absolute", inset: 0 }}>
        <rect width={1080} height={1920} fill={SWP.wall} filter="url(#fibre)" />
        <SwPhone s={s} k={k} stamp={stamp} bioIn={bioIn} />
        <g transform={`translate(${thumbX} ${1600 - 60 * Math.sin(Math.PI * k)}) rotate(${-20 + dir * 10 * k})`} filter="url(#torn)">
          <rect x={-46} y={0} width={92} height={420} rx={30} fill={CP.navy} />
          <rect x={-50} y={40} width={100} height={46} fill={CP.mustard} />
          <circle cx={0} cy={-4} r={48} fill={CP.skin} />
          <rect x={-16} y={-88} width={32} height={80} rx={16} fill={CP.skin} />
        </g>
      </svg>
    </AbsoluteFill>
  );
};

// ---------- things casting is tired of seeing, 5 to 1 (2026-12-12, wildcard countdown list, noir look) ----------
/** Milo in the casting chair for once: a desk lamp's cone on the black sheet, a stack of headshots, a CASTING
 *  plate. Each item is a numbered card that punches in with a small ink drawing and the joke under it, then a
 *  big OVERDONE stamp thuds down across it (the frame shakes). The turn: a blank card, "something short nobody
 *  brings", and the stamp hangs in the air over it and never lands. Affectionate: every item is something the
 *  viewer has done. Original drawings, no real people, no play named except Juliet. */
type Casting = { type: "casting"; beat: "hook" | "item" | "turn"; seconds: number; line: string; accent?: string; in?: StoryTransition;
  /** the countdown number (item) */ n?: number; /** the card's title and the joke under it */ title?: string; sub?: string;
  /** the ink drawing on the card */ icon?: "slate" | "fridge" | "again" | "juliets" | "clock" | "blank";
  /** scene frame the stamp lands; default 16 frames before the scene ends */ stampAt?: number };
const CastingDesk: React.FC<{ hope?: number; panic?: number; lamp?: number; stand?: number }> = ({ hope = 0, panic = 0, lamp = 1, stand = 0 }) => {
  const f = useCurrentFrame();
  const flick = 0.92 + 0.08 * Math.sin(f / 5) * Math.sin(f / 13);
  return (
    <svg viewBox="0 0 1080 1920" style={{ position: "absolute", inset: 0 }}>
      <defs>
        <radialGradient id="castCone" cx="0.5" cy="0" r="1">
          <stop offset="0" stopColor="#f6d9a6" stopOpacity={0.34 * lamp * flick} />
          <stop offset="0.7" stopColor="#f6d9a6" stopOpacity={0.06 * lamp} />
          <stop offset="1" stopColor="#f6d9a6" stopOpacity={0} />
        </radialGradient>
      </defs>
      {/* the cone of the desk lamp over the desk */}
      <path d="M800 1080 L 380 1460 L 1080 1460 L 1080 1240 Z" fill="url(#castCone)" />
      {/* Milo behind the desk, in the casting chair */}
      <Milo x={330} y={1235 - stand * 40} r={82} hope={hope} panic={panic} tilt={Math.sin(f / 14) * 3 + panic * 4} start={0} />
      {/* the desk */}
      <rect x={60} y={1330} width={960} height={300} rx={8} fill={PAPER_FILL} stroke={C.ink} strokeWidth={6} />
      <path d="M60 1352 L 1020 1352" stroke={C.inkSoft} strokeWidth={4} />
      <g transform="translate(330 1420)">
        <rect x={-120} y={-34} width={240} height={68} rx={6} fill={PAGE} stroke={C.ink} strokeWidth={5} />
        <text y={14} textAnchor="middle" fontFamily={F.type} fontSize={38} letterSpacing={8} fill={C.orange}>CASTING</text>
      </g>
      {/* the stack of headshots */}
      {[0, 1, 2, 3, 4, 5].map((i) => (
        <g key={i} transform={`translate(${640 + (i % 2) * 6} ${1318 - i * 14}) rotate(${[-4, 3, -2, 5, -3, 1][i]})`}>
          <rect x={-90} y={-20} width={180} height={26} fill={PAGE} stroke={C.ink} strokeWidth={4} />
        </g>
      ))}
      <g transform="translate(646 1170) rotate(-3)">
        <rect x={-74} y={-92} width={148} height={140} fill={PAGE} stroke={C.ink} strokeWidth={5} />
        <circle cx={0} cy={-36} r={30} fill="none" stroke={C.inkSoft} strokeWidth={5} />
        <path d="M-50 40 C -40 0, 40 0, 50 40" fill="none" stroke={C.inkSoft} strokeWidth={5} />
      </g>
      {/* the lamp */}
      <g transform="translate(880 1330)">
        <path d="M-50 0 L 50 0" stroke={C.ink} strokeWidth={10} strokeLinecap="round" />
        <path d="M0 0 L 30 -150 L -60 -230" fill="none" stroke={C.ink} strokeWidth={8} strokeLinecap="round" strokeLinejoin="round" />
        <path d="M-60 -230 L -140 -250 L -110 -170 Z" fill={C.orange} stroke={C.ink} strokeWidth={6} strokeLinejoin="round" />
        <circle cx={-118} cy={-196} r={12} fill="#fff3d6" opacity={flick * lamp} />
      </g>
    </svg>
  );
};
const CastingIcon: React.FC<{ icon: Casting["icon"]; at: number }> = ({ icon, at }) => {
  const f = useCurrentFrame();
  const t = f - at;
  if (t < 0) return null;
  const k = C.ink, o = C.orange, s = C.inkSoft;
  return (
    <svg viewBox="-200 -110 400 220" style={{ width: 400, height: 220 }}>
      {icon === "slate" && <g>
        {/* a speech bubble whose lines keep coming */}
        <path d="M-170 -90 L 170 -90 Q 186 -90, 186 -74 L 186 46 Q 186 62, 170 62 L -60 62 L -110 100 L -100 62 L -170 62 Q -186 62, -186 46 L -186 -74 Q -186 -90, -170 -90 Z" fill="none" stroke={k} strokeWidth={6} strokeLinejoin="round" />
        {[0, 1, 2, 3].map((i) => <path key={i} d={`M-150 ${-56 + i * 32} L ${-150 + Math.min(300, Math.max(0, (t - 4 - i * 7) * 26))} ${-56 + i * 32}`} stroke={i === 3 ? o : s} strokeWidth={9} strokeLinecap="round" />)}
      </g>}
      {icon === "fridge" && <g>
        {/* the open fridge glowing, the phone on a stack of yoghurts */}
        <rect x={-150} y={-100} width={150} height={200} rx={10} fill="none" stroke={k} strokeWidth={6} />
        <path d="M-150 -30 L 0 -30" stroke={k} strokeWidth={5} />
        <path d={`M0 -100 L ${60 + 10 * Math.sin(t / 6)} -84 L ${60 + 10 * Math.sin(t / 6)} 86 L 0 100`} fill="none" stroke={k} strokeWidth={6} strokeLinejoin="round" />
        <path d="M-140 -90 L -10 -90 L -10 90 L -140 90 Z" fill="#f6e7b0" opacity={0.25 + 0.1 * Math.sin(t / 3)} />
        <path d="M-10 -40 L 190 -100 L 190 100 L -10 40 Z" fill="#f6e7b0" opacity={0.12} />
        <rect x={110} y={-20} width={46} height={80} rx={8} fill="none" stroke={o} strokeWidth={6} />
        <circle cx={133} cy={-6} r={5} fill={o} />
      </g>}
      {icon === "again" && <g>
        {/* the restart arrow, three times */}
        <path d="M-40 -60 A 70 70 0 1 0 30 -62" fill="none" stroke={k} strokeWidth={8} strokeLinecap="round" transform={`rotate(${-t * 9} -5 8)`} />
        <path d="M14 -90 L 40 -60 L 6 -40" fill="none" stroke={k} strokeWidth={8} strokeLinecap="round" strokeLinejoin="round" transform={`rotate(${-t * 9} -5 8)`} />
        <text x={110} y={40} textAnchor="middle" fontFamily={F.serif} fontWeight={600} fontSize={96} fill={o}>{`x${Math.min(3, 1 + Math.floor(t / 14))}`}</text>
      </g>}
      {icon === "juliets" && <g>
        {/* five Juliets in a row, each with the same rose */}
        {[0, 1, 2, 3, 4].map((i) => {
          const p = Math.min(1, Math.max(0, (t - i * 4) / 6));
          const x = -160 + i * 80;
          return <g key={i} opacity={p} transform={`translate(${x} ${(1 - p) * 30})`}>
            <circle cx={0} cy={-40} r={24} fill="none" stroke={k} strokeWidth={5} />
            <path d="M-26 -48 C -30 0, -30 30, -34 60 M26 -48 C 30 0, 30 30, 34 60" fill="none" stroke={k} strokeWidth={5} strokeLinecap="round" />
            <path d="M-30 80 L 0 10 L 30 80 Z" fill="none" stroke={k} strokeWidth={5} strokeLinejoin="round" />
            <circle cx={20} cy={20} r={10} fill={o} />
            <path d="M20 30 L 20 56" stroke={k} strokeWidth={4} />
          </g>;
        })}
      </g>}
      {icon === "clock" && <g>
        {/* the stopwatch: 1:00 promised, running past 4:00 */}
        <circle cx={-70} cy={10} r={86} fill="none" stroke={k} strokeWidth={7} />
        <rect x={-86} y={-104} width={32} height={20} rx={4} fill={k} />
        <path d={`M-70 10 L ${-70 + 66 * Math.sin(t / 3)} ${10 - 66 * Math.cos(t / 3)}`} stroke={o} strokeWidth={8} strokeLinecap="round" />
        <circle cx={-70} cy={10} r={9} fill={k} />
        <text x={110} y={-14} textAnchor="middle" fontFamily={F.serif} fontWeight={600} fontSize={54} fill={s}>1:00</text>
        <path d="M58 -30 L 162 -30" stroke={o} strokeWidth={6} />
        <text x={110} y={64} textAnchor="middle" fontFamily={F.serif} fontWeight={600} fontSize={72} fill={o}>{`${Math.min(4, 1 + Math.floor(t / 9))}:${String(Math.floor((t * 7) % 60)).padStart(2, "0")}`}</text>
      </g>}
      {icon === "blank" && <g>
        <text x={0} y={50} textAnchor="middle" fontFamily={F.serif} fontWeight={600} fontSize={170} fill={o} opacity={0.6 + 0.4 * Math.sin(t / 5)}>?</text>
      </g>}
    </svg>
  );
};
const CastingCard: React.FC<{ s: Casting; at: number }> = ({ s, at }) => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  if (f < at) return null;
  const p = spring({ frame: f - at, fps, config: { damping: 11, mass: 0.5 } });
  return (
    <div style={{ position: "absolute", left: 110, width: 860, top: 470, height: 560, background: PAGE, border: `6px solid ${C.ink}`, borderRadius: 14,
      boxShadow: "10px 12px 0 rgba(0,0,0,0.45)", transform: `rotate(${s.n ? [0, -1.5, 1.2, -1, 1.6, -1.2][s.n] : 1}deg) scale(${1.4 - 0.4 * p})`, opacity: Math.min(1, p * 2),
      display: "flex", flexDirection: "column", alignItems: "center", paddingTop: 34 }}>
      <div style={{ fontFamily: F.serif, fontWeight: 600, fontSize: (s.title ?? "").length > 22 ? 60 : 72, lineHeight: 1.05, color: C.ink, textAlign: "center", padding: "0 40px" }}>{s.title}</div>
      <div style={{ marginTop: 14 }}><CastingIcon icon={s.icon} at={at + 6} /></div>
      {s.sub && <div style={{ fontFamily: F.serifI, fontStyle: "italic", fontSize: 44, color: C.inkSoft, textAlign: "center", padding: "6px 40px 0", lineHeight: 1.15 }}>{s.sub}</div>}
    </div>
  );
};
const CastingStamp: React.FC<{ at: number; hover?: boolean }> = ({ at, hover }) => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  if (f < at) return null;
  const p = hover ? spring({ frame: f - at, fps, config: { damping: 14, mass: 0.8 } }) : spring({ frame: f - at, fps, config: { damping: 10, mass: 0.55 } });
  const lift = hover ? -305 * p + Math.sin((f - at) / 6) * 16 : 0;
  const sc = hover ? 1 : 1.9 - 0.9 * p;
  return (
    <div style={{ position: "absolute", left: 0, right: 0, top: hover ? 600 : 620, display: "flex", justifyContent: "center",
      transform: `translateY(${lift}px) rotate(${hover ? -8 + Math.sin((f - at) / 9) * 3 : -11}deg) scale(${sc})`, opacity: hover ? Math.min(1, p * 2) : Math.min(1, p * 3) }}>
      <div style={{ border: `14px solid ${C.orange}`, borderRadius: 16, padding: "14px 40px", fontFamily: F.serif, fontWeight: 600, fontSize: 112, letterSpacing: 4,
        color: C.orange, background: hover ? "transparent" : "rgba(13,11,9,0.55)", boxShadow: hover ? "0 40px 30px rgba(0,0,0,0.45)" : "none" }}>OVERDONE</div>
    </div>
  );
};
const CastingScene: React.FC<{ s: Casting }> = ({ s }) => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  const total = Math.round(s.seconds * fps);
  if (s.beat === "hook") {
    return (
      <AbsoluteFill>
        <AbsoluteFill style={{ alignItems: "center", padding: "290px 70px 0" }}><Headline text={s.line} accent={s.accent ?? ""} color={C.ink} size={108} /></AbsoluteFill>
        <CastingDesk />
        <Sfx name="cine/switch" at={2} vol={0.5} />
      </AbsoluteFill>
    );
  }
  if (s.beat === "turn") {
    return (
      <AbsoluteFill>
        <CastingCard s={{ ...s, title: s.title ?? "Something short nobody brings", icon: "blank" }} at={2} />
        <CastingStamp at={8} hover />
        <CastingDesk hope={1} stand={prog(f, 10, 26)} />
        <Sfx name="riser" at={4} vol={0.4} />
      </AbsoluteFill>
    );
  }
  const hit = s.stampAt ?? Math.max(18, total - 16);
  const shake = f >= hit && f < hit + 8 ? (8 - (f - hit)) * 2.2 : 0;
  const np = spring({ frame: f, fps, config: { damping: 10, mass: 0.4 } });
  return (
    <AbsoluteFill style={{ transform: `translate(${Math.sin(f * 2.1) * shake}px, ${Math.cos(f * 2.7) * shake}px)` }}>
      <div style={{ position: "absolute", top: 262, left: 110, fontFamily: F.serif, fontWeight: 600, fontSize: 190, lineHeight: 1, color: C.orange, transform: `scale(${1.5 - 0.5 * np})`, transformOrigin: "left top" }}>{s.n}</div>
      <div style={{ position: "absolute", top: 330, left: 260, right: 110, fontFamily: F.type, fontSize: 40, letterSpacing: 6, color: C.inkSoft, textAlign: "right" }}>TIRED OF SEEING</div>
      <CastingCard s={s} at={0} />
      <CastingStamp at={hit} />
      <CastingDesk panic={f >= hit ? 0.4 : 0} />
      <Sfx name="pop" at={1} vol={0.45} />
      <Sfx name="thud" at={hit} vol={0.85} />
      <Sfx name="cine/impact" at={hit} vol={0.35} />
    </AbsoluteFill>
  );
};

// ---------- an actor's camera roll this week, a photo dump (2026-12-14, wildcard, bold look) ----------
/** The camera roll week dump: grid = the phone's camera roll from frame 0 (the hook big on top, the callboard
 *  four times in the first row); photo = one photo flies in full screen with a shutter flash and a click, a
 *  hard cut each time, a dry label under it and an "n / 6" counter. photos: callboard (four times, a x4 stamp),
 *  script (blurry, one line highlighted in three colours, Milo's thumb on the lens), emails (47 screenshots of
 *  casting emails scrolling forever), mirror (a costume mirror selfie held together by one safety pin), pizza
 *  (cast pizza at 11pm on the stage floor, under the ghost light), notes (the director's notes from across the
 *  room, zoomed, still unreadable). Milo (mustard scarf) is in every photo. Original drawings, no play named. */
type Roll = { type: "roll"; beat: "grid" | "photo"; seconds: number; line: string; accent?: string; in?: StoryTransition;
  photo?: "callboard" | "script" | "emails" | "mirror" | "pizza" | "notes";
  /** photo n of `of` */ n?: number; of?: number; /** the dry label under the photo */ label?: string;
  /** scene frame of the gag (the x4 stamp, the zoom) */ hitAt?: number };
const RL = { ink: "#15100c", white: "#f8f4ec", cork: "#b07a4a", corkDeep: "#6b4527", wall: "#d9cbb4", yellow: "#ffe15a", pink: "#ff7eb6", green: "#7be08a",
  red: "#b8321f", gold: "#ffd27a", purple: "#5b3f8c", night: "#1b1714", soft: "rgba(21,16,12,0.35)", skin: "#f1c9a5" };
const RX = 70, RW = 840, RCX = RX + RW / 2, RY = 360, RH = 1010;
/** A pinned paper on the callboard. */
const RlPaper: React.FC<{ x: number; y: number; w: number; h: number; rot?: number; fill?: string; title?: string; lines?: number }> = ({ x, y, w, h, rot = 0, fill = "#ffffff", title, lines = 4 }) => (
  <g transform={`translate(${x} ${y}) rotate(${rot})`}>
    <rect x={-w / 2} y={-h / 2} width={w} height={h} fill={fill} stroke={RL.ink} strokeWidth={4} />
    {title && <text y={-h / 2 + 44} textAnchor="middle" fontFamily={F.serif} fontWeight={600} fontSize={34} fill={RL.ink}>{title}</text>}
    {Array.from({ length: lines }).map((_, i) => <path key={i} d={`M${-w / 2 + 24} ${-h / 2 + (title ? 84 : 34) + i * 30} L ${w / 2 - 24 - (i % 3) * 30} ${-h / 2 + (title ? 84 : 34) + i * 30}`} stroke={RL.soft} strokeWidth={7} strokeLinecap="round" />)}
    <circle cy={-h / 2 + 8} r={11} fill={RL.red} stroke={RL.ink} strokeWidth={3} />
  </g>
);
/** One photo's picture, drawn in an 800 x 960 box. */
const RlPicture: React.FC<{ photo: NonNullable<Roll["photo"]>; f: number; hit: number; thumb?: boolean }> = ({ photo, f, hit, thumb }) => {
  const sp = (a: number) => (thumb ? 1 : spring({ frame: f - a, fps: 30, config: { damping: 9, mass: 0.5 } }));
  if (photo === "callboard") {
    const stamp = !thumb && f >= hit ? sp(hit) : 0;
    return <g>
      <rect width={800} height={960} fill={RL.wall} />
      <rect x={60} y={90} width={680} height={600} fill={RL.cork} stroke={RL.corkDeep} strokeWidth={18} />
      {Array.from({ length: 40 }).map((_, i) => <circle key={i} cx={90 + ((i * 137) % 620)} cy={120 + ((i * 89) % 540)} r={3} fill={RL.corkDeep} opacity={0.5} />)}
      <RlPaper x={400} y={300} w={300} h={330} title="CAST LIST" lines={7} />
      <RlPaper x={170} y={230} w={170} h={170} rot={-6} fill={RL.yellow} title="7PM" lines={2} />
      <RlPaper x={640} y={250} w={160} h={200} rot={5} fill={RL.pink} title="TECH" lines={3} />
      <RlPaper x={190} y={540} w={190} h={180} rot={4} title="SIGN IN" lines={3} />
      <RlPaper x={610} y={560} w={170} h={160} rot={-4} fill={RL.green} lines={3} />
      {/* Milo's own name, circled in red pen */}
      <ellipse cx={400} cy={345} rx={120} ry={26} fill="none" stroke={RL.red} strokeWidth={5} transform="rotate(-3 400 345)" />
      <g transform="translate(620 830)"><Milo x={0} y={0} r={92} hope={0.8} tilt={-8} start={0} /></g>
      {stamp > 0 && <g transform={`translate(190 820) rotate(-12) scale(${stamp})`}>
        <circle r={110} fill={RL.white} stroke={RL.ink} strokeWidth={8} />
        <text y={40} textAnchor="middle" fontFamily={F.serif} fontWeight={600} fontSize={120} fill={RL.red}>x4</text>
      </g>}
    </g>;
  }
  if (photo === "script") {
    return <g>
      <rect width={800} height={960} fill="#8a6a4a" />
      <g filter={thumb ? undefined : "url(#rlBlur)"} transform="rotate(-4 400 480)">
        <rect x={110} y={70} width={580} height={820} fill="#ffffff" stroke={RL.ink} strokeWidth={4} />
        {Array.from({ length: 16 }).map((_, i) => <path key={i} d={`M150 ${130 + i * 46} L ${640 - (i % 4) * 50} ${130 + i * 46}`} stroke={RL.soft} strokeWidth={10} strokeLinecap="round" />)}
        <rect x={140} y={412} width={470} height={36} fill={RL.yellow} opacity={0.85} />
        <rect x={150} y={420} width={450} height={36} fill={RL.pink} opacity={0.75} />
        <rect x={160} y={428} width={430} height={36} fill={RL.green} opacity={0.7} />
        <path d="M150 440 L 600 440" stroke={RL.ink} strokeWidth={10} strokeLinecap="round" />
      </g>
      {/* Milo's thumb over the lens */}
      <path d="M-40 1000 C -40 760, 60 640, 170 660 C 260 680, 270 820, 240 1000 Z" fill={RL.skin} stroke={RL.ink} strokeWidth={6} opacity={0.96} />
      <path d="M120 700 C 160 690, 200 700, 215 730" stroke="rgba(21,16,12,0.4)" strokeWidth={6} fill="none" strokeLinecap="round" />
      {/* the end of his mustard scarf, in the corner */}
      <path d="M800 760 C 720 790, 690 880, 720 960 L 800 960 Z" fill="#e3a72f" stroke={RL.ink} strokeWidth={5} />
    </g>;
  }
  if (photo === "emails") {
    const subj = ["Avail check, Thursday?", "Re: Re: Fwd: SIDES", "Callback!! 10:40am", "Change of time", "Wardrobe: black shoes", "Self tape due tonight", "Re: the accent", "Room 4, not Room 2", "Can you sing 16 bars?", "Confirming: 9:15am"];
    const off = thumb ? 0 : (f * 16) % (subj.length * 120);
    const count = thumb ? 47 : Math.min(47, 1 + Math.floor(f * 1.3));
    return <g>
      <rect width={800} height={960} fill="#ffffff" />
      <defs><clipPath id="rlMail"><rect x={0} y={150} width={800} height={810} /></clipPath></defs>
      <g clipPath="url(#rlMail)">
        {[0, 1].map((rep) => subj.map((t, i) => {
          const y = 170 + (rep * subj.length + i) * 120 - off;
          return <g key={`${rep}-${i}`} transform={`translate(0 ${y})`}>
            <circle cx={70} cy={50} r={30} fill={i % 2 ? RL.purple : "#e3a72f"} />
            <text x={70} y={62} textAnchor="middle" fontFamily={F.serif} fontWeight={600} fontSize={32} fill="#ffffff">C</text>
            <text x={124} y={40} fontFamily={F.serif} fontWeight={600} fontSize={32} fill={RL.ink}>Casting</text>
            <text x={124} y={82} fontFamily={F.serif} fontSize={30} fill={RL.ink}>{t}</text>
            <circle cx={740} cy={36} r={9} fill={i % 3 === 0 ? "#2f7cf6" : "transparent"} />
            <path d="M40 116 L 760 116" stroke="rgba(21,16,12,0.12)" strokeWidth={3} />
          </g>;
        }))}
      </g>
      <rect width={800} height={150} fill="#f2f2f2" />
      <text x={40} y={56} fontFamily={F.serif} fontWeight={600} fontSize={30} fill={RL.ink}>9:41</text>
      <text x={40} y={128} fontFamily={F.serif} fontWeight={600} fontSize={58} fill={RL.ink}>Inbox</text>
      {/* Milo's little avatar, top right, every screenshot */}
      <g transform="translate(700 92) scale(0.42)"><Milo x={0} y={0} r={84} panic={0.4} start={0} /></g>
      {!thumb && <g transform="translate(400 900)">
        <rect x={-190} y={-44} width={380} height={88} rx={44} fill={RL.ink} />
        <text y={16} textAnchor="middle" fontFamily={F.type} fontWeight={700} fontSize={44} fill="#ffffff">{`${count} of 47`}</text>
      </g>}
    </g>;
  }
  if (photo === "mirror") {
    const glint = thumb ? 0 : Math.max(0, Math.sin((f - hit) / 3)) * (f >= hit ? 1 : 0);
    return <g>
      <rect width={800} height={960} fill="#3a2a22" />
      <rect x={70} y={40} width={660} height={900} rx={12} fill="#7a5a3a" stroke={RL.ink} strokeWidth={6} />
      <rect x={120} y={90} width={560} height={800} fill="#cfdde0" stroke={RL.ink} strokeWidth={5} />
      {Array.from({ length: 7 }).map((_, i) => <g key={i}>
        <circle cx={95} cy={110 + i * 125} r={20} fill={RL.gold} stroke={RL.ink} strokeWidth={4} />
        <circle cx={705} cy={110 + i * 125} r={20} fill={i === 4 ? "#6b5a40" : RL.gold} stroke={RL.ink} strokeWidth={4} />
      </g>)}
      <g transform="translate(400 280) scale(0.95)">
        <MiloStanding x={0} y={0} start={0} legs={0} />
        {/* the costume doublet, a size too small */}
        <path d="M0 112 C -62 122, -84 160, -88 216 L -92 330 L 92 330 L 88 216 C 84 160, 62 122, 0 112 Z" fill={RL.purple} stroke={RL.ink} strokeWidth={6} />
        {[150, 200, 250, 300].map((y) => <circle key={y} cx={0} cy={y} r={8} fill={RL.gold} stroke={RL.ink} strokeWidth={3} />)}
        <path d="M-90 330 L 90 330" stroke={RL.gold} strokeWidth={10} />
        {/* the one safety pin, holding the whole side seam */}
        <g transform="translate(78 250) rotate(-70)">
          <path d="M-60 0 L 50 0 C 70 0, 70 -18, 50 -18 L -40 -18" fill="none" stroke="#c9ccd1" strokeWidth={7} strokeLinecap="round" />
          <circle cx={-60} cy={-9} r={11} fill="none" stroke="#c9ccd1" strokeWidth={6} />
          <rect x={30} y={-26} width={36} height={34} rx={6} fill="#c9ccd1" stroke={RL.ink} strokeWidth={3} />
        </g>
        {glint > 0 && <path transform={`translate(110 200) scale(${0.6 + glint * 0.8})`} d="M0 -30 Q 3 -3 30 0 Q 3 3 0 30 Q -3 3 -30 0 Q -3 -3 0 -30 Z" fill="#ffffff" />}
        <Milo x={0} y={0} r={84} panic={0.25} hope={0.4} tilt={4} start={0} />
        {/* the phone, held up for the selfie */}
        <g transform="translate(-112 150) rotate(-8)"><rect x={-34} y={-62} width={68} height={124} rx={12} fill={RL.ink} /><circle cx={-12} cy={-44} r={7} fill="#555" /></g>
      </g>
    </g>;
  }
  if (photo === "pizza") {
    return <g>
      <rect width={800} height={960} fill={RL.night} />
      {Array.from({ length: 9 }).map((_, i) => <path key={i} d={`M0 ${360 + i * 70} L 800 ${330 + i * 74}`} stroke="rgba(255,255,255,0.06)" strokeWidth={4} />)}
      {/* the ghost light: a bare bulb in a cage on a stand */}
      <g transform="translate(640 0)">
        <circle cx={0} cy={210} r={170} fill="rgba(255,226,150,0.16)" />
        <path d="M0 250 L 0 760 M-60 760 L 60 760" stroke="#9a9a9a" strokeWidth={10} strokeLinecap="round" />
        <circle cx={0} cy={210} r={40} fill="#fff3c4" />
        <path d="M-44 210 C -44 150, 44 150, 44 210 C 44 270, -44 270, -44 210 M0 166 L 0 254 M-40 190 L 40 190 M-40 230 L 40 230" stroke="#6b6b6b" strokeWidth={4} fill="none" />
      </g>
      <path d="M90 840 l 60 0 M120 810 l 0 60" stroke="#e8e2d0" strokeWidth={8} transform="rotate(45 120 840)" />
      {/* the box, the pizza, two slices gone */}
      <g transform="translate(300 690)">
        <path d="M-210 -40 L 210 -40 L 230 -230 L -190 -230 Z" fill="#c79a62" stroke={RL.ink} strokeWidth={5} />
        <rect x={-210} y={-40} width={420} height={200} fill="#d9b07a" stroke={RL.ink} strokeWidth={5} />
        <circle cx={0} cy={60} r={150} fill="#f2c25c" stroke="#b5762c" strokeWidth={14} />
        <path d="M0 60 L 150 60 A 150 150 0 0 0 75 -70 Z" fill="#d9b07a" />
        <path d="M0 60 L 75 -70 A 150 150 0 0 0 -75 -70 Z" fill="#d9b07a" />
        {[[-60, 100], [-90, 20], [30, 140], [-20, 40], [90, 120]].map(([x, y], i) => <circle key={i} cx={x} cy={y} r={16} fill={RL.red} />)}
      </g>
      <g transform="translate(420 380)"><Milo x={0} y={0} r={88} hope={1} tilt={-10} start={0} /></g>
      <path d="M470 470 L 560 430 L 540 520 Z" fill="#f2c25c" stroke="#b5762c" strokeWidth={6} />
      <text x={40} y={70} fontFamily={F.type} fontWeight={700} fontSize={44} fill="#ff9a3c">11:04 PM</text>
    </g>;
  }
  // notes: the far wall of the rehearsal room, the notes a smudge; the zoom finds only scribble
  const zoom = thumb ? 0 : (f >= hit ? sp(hit) : 0);
  return <g>
    <rect width={800} height={960} fill="#b9b2a4" />
    <rect y={560} width={800} height={400} fill="#8e7b62" />
    <rect x={540} y={250} width={70} height={90} fill="#ffffff" stroke={RL.ink} strokeWidth={3} filter={thumb ? undefined : "url(#rlBlur)"} />
    <path d="M552 275 l 44 0 M552 295 l 36 0 M552 315 l 40 0" stroke={RL.ink} strokeWidth={3} filter={thumb ? undefined : "url(#rlBlur)"} />
    {[[150, 640], [330, 620], [600, 650]].map(([x, y], i) => <g key={i}><rect x={x - 70} y={y} width={140} height={110} rx={8} fill="#5a4636" /><rect x={x - 70} y={y + 110} width={16} height={90} fill="#5a4636" /><rect x={x + 54} y={y + 110} width={16} height={90} fill="#5a4636" /></g>)}
    <g transform="translate(170 820)"><Milo x={0} y={0} r={100} panic={0.6} tilt={6} start={0} /></g>
    {zoom > 0 && <g transform={`translate(470 420) scale(${zoom})`}>
      <path d="M150 150 L 230 230" stroke={RL.ink} strokeWidth={26} strokeLinecap="round" />
      <circle r={210} fill="#ffffff" stroke={RL.ink} strokeWidth={14} />
      {[-110, -55, 0, 55, 110].map((y, i) => <path key={i} d={`M-150 ${y} q 25 -30 50 0 t 50 0 t 50 0 t 50 0 t 50 0 t ${i % 2 ? 0 : 40} 0`} stroke={RL.ink} strokeWidth={9} fill="none" strokeLinecap="round" filter="url(#rlBlur)" />)}
      <text y={-150} textAnchor="middle" fontFamily={F.serif} fontWeight={600} fontSize={60} fill={RL.red}>???</text>
    </g>}
  </g>;
};
const RollScene: React.FC<{ s: Roll }> = ({ s }) => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  const defs = <defs><filter id="rlBlur" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation={5} /></filter></defs>;
  if (s.beat === "grid") {
    // the camera roll: the callboard four times, then the week. Present from frame 0 (the cover).
    const thumbs: NonNullable<Roll["photo"]>[] = ["callboard", "callboard", "callboard", "callboard", "script", "emails", "emails", "emails", "mirror", "pizza", "notes", "emails"];
    const COLS = 3, G = 12, TW = (RW - G * (COLS - 1)) / COLS, TH = TW;
    const top = 720;
    const lift = Math.min(60, f * 1.2);
    return (
      <AbsoluteFill>
        <Sfx name="pop" at={4} vol={0.35} />
        <div style={{ position: "absolute", left: RX, top: top - 74 - lift, width: RW, display: "flex", justifyContent: "space-between", alignItems: "baseline", fontFamily: F.serif, fontWeight: 600, color: RL.ink }}>
          <span style={{ fontSize: 50 }}>Recents</span><span style={{ fontSize: 34, opacity: 0.7 }}>this week</span>
        </div>
        <div style={{ position: "absolute", left: RX, top: top - lift, width: RW, height: 790, overflow: "hidden" }}>
          {thumbs.map((p, i) => {
            const c = i % COLS, r = Math.floor(i / COLS);
            const pop = spring({ frame: f - i * 1.5, fps, config: { damping: 12, mass: 0.4 } });
            return <div key={i} style={{ position: "absolute", left: c * (TW + G), top: r * (TH + G), width: TW, height: TH, overflow: "hidden", background: RL.white, transform: `scale(${0.85 + 0.15 * Math.min(1, pop + (i < 6 ? 1 : 0))})` }}>
              <svg viewBox="0 120 800 800" style={{ width: "100%", height: "100%" }} preserveAspectRatio="xMidYMid slice">{defs}<RlPicture photo={p} f={0} hit={0} thumb /></svg>
              {i === 0 && <div style={{ position: "absolute", left: 10, top: 10, background: RL.ink, color: "#fff", fontFamily: F.type, fontSize: 24, padding: "2px 10px" }}>1</div>}
              {i === 3 && <div style={{ position: "absolute", left: 10, top: 10, background: RL.ink, color: "#fff", fontFamily: F.type, fontSize: 24, padding: "2px 10px" }}>4</div>}
            </div>;
          })}
        </div>
        <AbsoluteFill style={{ alignItems: "center", padding: "280px 70px 0" }}>
          <Headline text={s.line} accent={s.accent ?? ""} color={C.ink} size={100} />
        </AbsoluteFill>
      </AbsoluteFill>
    );
  }
  const photo = s.photo ?? "callboard";
  const hit = s.hitAt ?? 30;
  const fly = spring({ frame: f, fps, config: { damping: 14, mass: 0.55 } });
  const flash = Math.max(0, 1 - f / 6);
  const rot = ((s.n ?? 1) % 2 ? -1.6 : 1.6) * (0.4 + 0.6 * fly);
  const thud = f >= hit && f - hit < 8 ? Math.sin((f - hit) * 2.4) * (8 - (f - hit)) * 1.6 : 0;
  return (
    <AbsoluteFill>
      <Sfx name="cine/click" at={0} vol={0.9} />
      <Sfx name="whoosh" at={0} vol={0.3} />
      {(photo === "callboard" || photo === "notes") && f >= hit && <Sfx name={photo === "callboard" ? "thud" : "pop"} at={hit} vol={0.6} />}
      {photo === "mirror" && <Sfx name="cine/ping" at={hit} vol={0.4} />}
      {photo === "emails" && <Sfx name="typing" at={2} vol={0.25} />}
      {/* the counter, just under the platform header */}
      <div style={{ position: "absolute", left: RX, top: 268, display: "flex", gap: 10, alignItems: "center" }}>
        {Array.from({ length: s.of ?? 6 }).map((_, i) => <div key={i} style={{ width: i + 1 === s.n ? 46 : 16, height: 16, borderRadius: 8, background: i + 1 === s.n ? RL.ink : "rgba(21,16,12,0.3)" }} />)}
      </div>
      <div style={{ position: "absolute", left: RX + RW - 200, top: 254, width: 200, textAlign: "right", fontFamily: F.type, fontWeight: 700, fontSize: 40, color: RL.ink }}>{`${s.n ?? 1} / ${s.of ?? 6}`}</div>
      {/* the photo: flies in from below, a white border, a hard shadow */}
      <div style={{ position: "absolute", left: RX, top: RY, width: RW, height: RH,
        transform: `translate(${thud}px, ${(1 - fly) * 520}px) rotate(${rot}deg) scale(${0.7 + 0.3 * fly})`, background: "#ffffff", border: `6px solid ${RL.ink}`, boxShadow: `14px 14px 0 ${RL.ink}`, padding: 18 }}>
        <svg viewBox="0 0 800 960" preserveAspectRatio="xMidYMid slice" style={{ width: "100%", height: "100%", display: "block" }}>
          {defs}<RlPicture photo={photo} f={f} hit={hit} />
        </svg>
      </div>
      {s.label && <Rise at={6} style={{ position: "absolute", top: RY + RH + 26, left: RX + 40, width: RW - 80 }}>
        <div style={{ background: RL.white, border: `5px solid ${RL.ink}`, fontFamily: F.serif, fontWeight: 600, fontSize: 44, color: RL.ink, textAlign: "center", padding: "4px 12px", transform: "rotate(-1.2deg)" }}>{s.label}</div>
      </Rise>}
      {flash > 0 && <AbsoluteFill style={{ background: `rgba(255,255,255,${flash})` }} />}
    </AbsoluteFill>
  );
};
// ---------- THE AUDITION, a horror trailer parody (2026-12-13, wildcard, midnight look) ----------
/** A trailer for a horror film that is just an audition. A dark hallway in one point perspective (doors down
 *  both walls, a fluorescent tube that flickers, the audition room's door at the end with light under it), the
 *  camera pushing slowly in. hook = "COMING THIS WINTER" over the hall and THE AUDITION big from frame 0;
 *  milo = Milo in the hallway gripping his tote, his scarf caught in the door behind him; card = the hall goes
 *  near black and a line every actor has heard crashes in on a heartbeat, Milo's face sweats a little more each
 *  time (n = 1..4); door = the door at the end creaks open, light spills down the floor, "Next."; title = THE
 *  AUDITION and a rating box, RATED F for fear. Original drawings, no play named, Milo is the only actor. */
type Trailer = { type: "trailer"; beat: "hook" | "milo" | "card" | "door" | "title"; seconds: number; line: string; accent?: string; in?: StoryTransition;
  /** card: the line on the card, and which card it is (1..4, Milo sweats more) */ quote?: string; n?: number;
  /** the slow push on the hall over this scene, from and to (1 = the whole corridor) */ z?: [number, number];
  /** small type over the scene (milo: "ONE ACTOR." etc. as they are said) */ chyron?: string[]; chyronAt?: number[] };
const VPX = 540, VPY = 820;
const TrailerHall: React.FC<{ z: number; open?: number; dim?: number }> = ({ z, open = 0, dim = 0 }) => {
  const f = useCurrentFrame();
  // the fluorescent tube: mostly on, a stutter now and then
  const flick = (Math.sin(f * 1.7) > 0.93 || (f % 53 > 47 && f % 53 < 50)) ? 0.25 : 1;
  const wall = "#141a30", wall2 = "#10152a", floor = "#0b0f1f", line = "rgba(243,239,230,0.28)";
  const sideDoor = (x0: number, x1: number, left: boolean) => {
    // a door on a side wall between x0 and x1 (screen x), drawn in perspective toward the vanishing point
    const yTop = (x: number) => VPY - 180 + (left ? (400 - x) : (x - 680)) * ((180 + 570) / 400) * 0.62;
    const yBot = (x: number) => VPY + 180 + (left ? (400 - x) : (x - 680)) * (500 / 400);
    return <path d={`M${x0} ${yTop(x0) + 40} L ${x1} ${yTop(x1) + 40 * (x1 / x0 > 1 ? 1 : 1)} L ${x1} ${yBot(x1)} L ${x0} ${yBot(x0)} Z`} fill="#1c2440" stroke={line} strokeWidth={4} />;
  };
  return (
    <svg viewBox="0 0 1080 1920" style={{ position: "absolute", inset: 0 }}>
      <defs>
        <linearGradient id="trSpill" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#f2b75b" stopOpacity={0.55} />
          <stop offset="1" stopColor="#f2b75b" stopOpacity={0} />
        </linearGradient>
        <radialGradient id="trTube" cx="0.5" cy="0" r="1">
          <stop offset="0" stopColor="#dfe8ff" stopOpacity={0.28} />
          <stop offset="1" stopColor="#dfe8ff" stopOpacity={0} />
        </radialGradient>
      </defs>
      <g transform={`translate(${VPX} ${VPY}) scale(${z}) translate(${-VPX} ${-VPY})`}>
        {/* ceiling, walls, floor */}
        <path d="M-400 -200 L 1480 -200 L 680 640 L 400 640 Z" fill={wall2} />
        <path d="M-400 -200 L 400 640 L 400 1000 L -400 2200 Z" fill={wall} />
        <path d="M1480 -200 L 680 640 L 680 1000 L 1480 2200 Z" fill={wall} />
        <path d="M-400 2200 L 400 1000 L 680 1000 L 1480 2200 Z" fill={floor} />
        {[400, 680].map((x) => <path key={x} d={`M${x} 640 L ${x} 1000`} stroke={line} strokeWidth={4} />)}
        <path d="M-400 -200 L 400 640 M1480 -200 L 680 640 M-400 2200 L 400 1000 M1480 2200 L 680 1000" stroke={line} strokeWidth={4} />
        {/* doors down both walls */}
        {sideDoor(120, 250, true)}{sideDoor(300, 360, true)}
        {sideDoor(960, 830, false)}{sideDoor(780, 720, false)}
        {/* a row of empty plastic chairs along the left wall */}
        {[0, 1, 2].map((i) => { const x = 60 + i * 95, y = 1330 - i * 105, k = 1 - i * 0.22; return (
          <g key={i} transform={`translate(${x} ${y}) scale(${k})`}>
            <path d="M0 0 L 90 0 L 90 -120 L 0 -110 Z M0 0 L 0 90 M90 0 L 90 90" fill="none" stroke={line} strokeWidth={6} strokeLinejoin="round" />
          </g>); })}
        {/* the fluorescent tubes */}
        {[0, 1].map((i) => { const y = 150 + i * 260, w = 300 - i * 150; return (
          <g key={i} opacity={i === 0 ? flick : 1}>
            <rect x={VPX - w / 2} y={y} width={w} height={14 - i * 5} rx={6} fill="#eef3ff" opacity={0.85} />
            <path d={`M${VPX - w / 2} ${y + 14} L ${VPX - w * 1.3} ${y + 600} L ${VPX + w * 1.3} ${y + 600} L ${VPX + w / 2} ${y + 14} Z`} fill="url(#trTube)" />
          </g>); })}
        {/* the audition room's door at the end: light behind it, light under it */}
        <rect x={470} y={760} width={140} height={240} fill="#f6d9a6" opacity={0.2 + 0.8 * open} />
        <path d={`M470 1000 L 610 1000 L ${610 + 260 * open} 1500 L ${470 - 260 * open} 1500 Z`} fill="url(#trSpill)" opacity={open} />
        <g transform={`translate(470 0) scale(${1 - 0.82 * open} 1) translate(-470 0)`}>
          <rect x={470} y={760} width={140} height={240} fill="#222b4d" stroke={line} strokeWidth={4} />
          <circle cx={592} cy={884} r={6} fill={C.orange} />
          <rect x={505} y={800} width={70} height={46} fill="#f6d9a6" opacity={0.18} />
        </g>
        <rect x={470} y={993} width={140} height={7} fill="#f2b75b" opacity={0.8 + 0.2 * Math.sin(f / 4)} />
      </g>
      {/* vignette and the dark */}
      <rect x={0} y={0} width={1080} height={1920} fill="#05060d" opacity={dim} />
    </svg>
  );
};
/** Letterbox bars, a film's grain and a vignette over every trailer scene. */
const TrailerFrame: React.FC = () => {
  const f = useCurrentFrame();
  return (
    <AbsoluteFill style={{ pointerEvents: "none" }}>
      <AbsoluteFill style={{ background: "radial-gradient(ellipse at 50% 45%, transparent 45%, rgba(0,0,0,0.65) 100%)" }} />
      <AbsoluteFill style={{ opacity: 0.08, backgroundImage: "radial-gradient(circle, #ffffff 1px, transparent 1.4px)", backgroundSize: "7px 9px", backgroundPosition: `${(f * 37) % 7}px ${(f * 53) % 9}px` }} />
    </AbsoluteFill>
  );
};
const TrailerScene: React.FC<{ s: Trailer }> = ({ s }) => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  const total = Math.max(1, Math.round(s.seconds * fps));
  const [z0, z1] = s.z ?? [1, 1.08];
  const z = z0 + (z1 - z0) * Math.min(1, f / total);
  if (s.beat === "hook") {
    return (
      <AbsoluteFill>
        <TrailerHall z={z} dim={0.25} />
        <TrailerFrame />
        <div style={{ position: "absolute", top: 330, left: 70, right: 70, textAlign: "center", fontFamily: F.type, fontSize: 46, letterSpacing: 12, color: C.ink, opacity: 0.85 }}>COMING THIS WINTER</div>
        <div style={{ position: "absolute", top: 400, left: 50, right: 50, textAlign: "center", fontFamily: F.serif, fontWeight: 600, fontSize: 150, lineHeight: 1, letterSpacing: 4, color: C.orange,
          textShadow: "0 0 40px rgba(242,183,91,0.35)", transform: `scale(${1 + 0.03 * Math.min(1, f / total)})` }}>THE<br />AUDITION</div>
        <Sfx name="cine/room" at={0} vol={0.5} frames={total} />
        <Sfx name="cine/heartbeat" at={Math.round(total * 0.55)} vol={0.8} />
      </AbsoluteFill>
    );
  }
  if (s.beat === "milo") {
    const grip = 0.5 + 0.5 * Math.sin(f / 3);
    return (
      <AbsoluteFill>
        <TrailerHall z={z} dim={0.15} />
        <svg viewBox="0 0 1080 1920" style={{ position: "absolute", inset: 0 }}>
          {/* the door behind him, shut on the end of his scarf */}
          <rect x={690} y={760} width={250} height={700} fill="#1c2440" stroke="rgba(243,239,230,0.4)" strokeWidth={6} />
          <circle cx={712} cy={1120} r={9} fill={C.orange} />
          <path d={`M480 1080 C 560 ${1110 + 8 * Math.sin(f / 5)}, 640 ${1140 - 6 * Math.sin(f / 7)}, 694 1150`} fill="none" stroke={MUSTARD} strokeWidth={30} strokeLinecap="round" />
          <path d="M694 1150 L 700 1150" stroke={C.ink} strokeWidth={6} />
          <MiloStanding x={430} y={980} start={0} />
          <Milo x={430} y={980} r={84} panic={0.5} tilt={Math.sin(f / 9) * 2} tote={[300 + grip * 2, 1330]} />
        </svg>
        <TrailerFrame />
        {(s.chyron ?? []).map((c, i) => {
          const at = (s.chyronAt ?? [])[i] ?? i * 20;
          const nextAt = (s.chyronAt ?? [])[i + 1] ?? total + 1;
          if (f < at || f >= nextAt) return null;
          const p = spring({ frame: f - at, fps, config: { damping: 12, mass: 0.4 } });
          return <div key={i} style={{ position: "absolute", top: 330, left: 70, right: 70, textAlign: "center", fontFamily: F.serif, fontWeight: 600, fontSize: 92, color: C.ink,
            letterSpacing: 6, opacity: p, transform: `scale(${1.25 - 0.25 * p})` }}>{c}</div>;
        })}
        {(s.chyronAt ?? []).map((a, i) => <Sfx key={i} name="cine/impact" at={a} vol={0.25} />)}
      </AbsoluteFill>
    );
  }
  if (s.beat === "card") {
    const n = s.n ?? 1;
    const p = spring({ frame: f, fps, config: { damping: 10, mass: 0.45 } });
    const shake = f < 7 ? (7 - f) * 3 : 0;
    const q = s.quote ?? "";
    return (
      <AbsoluteFill style={{ transform: `translate(${Math.sin(f * 2.3) * shake}px, ${Math.cos(f * 2.9) * shake}px)` }}>
        <TrailerHall z={z} dim={0.82} />
        <TrailerFrame />
        <div style={{ position: "absolute", top: 470, left: 80, right: 80, textAlign: "center", fontFamily: F.serifI, fontStyle: "italic", fontSize: q.length > 30 ? 96 : 116, lineHeight: 1.08, color: C.ink,
          opacity: Math.min(1, p * 1.6) * (f % 41 === 40 ? 0.4 : 1), transform: `scale(${1.35 - 0.35 * p})`, textShadow: "0 0 30px rgba(243,239,230,0.25)" }}>{"“"}{q}{"”"}</div>
        <svg viewBox="0 0 1080 1920" style={{ position: "absolute", inset: 0 }}>
          <Milo x={540} y={1250} r={92} panic={Math.min(1, 0.25 * n)} tilt={Math.sin(f / 2) * n} />
          {/* the sweat, one more drop every card */}
          {Array.from({ length: n }).map((_, i) => {
            const t = ((f + i * 9) % 26) / 26;
            return <path key={i} d={`M${470 + i * 44} ${1170 + t * 70} q -10 18 0 26 q 10 -8 0 -26 Z`} fill="#9fd0ff" opacity={1 - t} />;
          })}
        </svg>
        <Sfx name="cine/heartbeat" at={0} vol={0.95} />
        <Sfx name="thud" at={0} vol={0.5} />
      </AbsoluteFill>
    );
  }
  if (s.beat === "door") {
    const open = prog(f, 4, 26);
    const p = spring({ frame: f - 22, fps, config: { damping: 12, mass: 0.5 } });
    return (
      <AbsoluteFill>
        <TrailerHall z={z} open={open} dim={0.1} />
        <TrailerFrame />
        {f >= 22 && <div style={{ position: "absolute", top: 380, left: 70, right: 70, textAlign: "center", fontFamily: F.serif, fontWeight: 600, fontSize: 170, color: "#f6d9a6",
          opacity: p, transform: `scale(${1.4 - 0.4 * p})`, textShadow: "0 0 60px rgba(242,183,91,0.6)" }}>{"“"}Next.{"”"}</div>}
        <Sfx name="slide" at={3} vol={0.6} />
        <Sfx name="cine/reveal" at={6} vol={0.45} />
        <Sfx name="cine/impact" at={22} vol={0.5} />
      </AbsoluteFill>
    );
  }
  // title
  const p = spring({ frame: f, fps, config: { damping: 14, mass: 0.6 } });
  const r = spring({ frame: f - 16, fps, config: { damping: 12, mass: 0.5 } });
  return (
    <AbsoluteFill style={{ background: "#05060d" }}>
      <TrailerFrame />
      <div style={{ position: "absolute", top: 420, left: 40, right: 40, textAlign: "center", fontFamily: F.serif, fontWeight: 600, fontSize: 158, lineHeight: 1, letterSpacing: 6, color: C.orange,
        opacity: p, transform: `scale(${1.12 - 0.12 * p + 0.03 * Math.min(1, f / total)})`, textShadow: "0 0 50px rgba(242,183,91,0.4)" }}>THE<br />AUDITION</div>
      {f >= 16 && <div style={{ position: "absolute", top: 860, left: 0, right: 0, display: "flex", justifyContent: "center", opacity: r, transform: `scale(${1.3 - 0.3 * r})` }}>
        <div style={{ border: `5px solid ${C.ink}`, display: "flex", alignItems: "stretch", fontFamily: F.type, color: C.ink }}>
          <div style={{ fontSize: 130, lineHeight: 1, padding: "10px 28px", borderRight: `5px solid ${C.ink}`, fontFamily: F.serif, fontWeight: 600 }}>F</div>
          <div style={{ fontSize: 40, lineHeight: 1.25, padding: "18px 26px", letterSpacing: 3, display: "flex", flexDirection: "column", justifyContent: "center" }}>
            <span>RATED F</span><span>FOR FEAR</span><span style={{ fontSize: 30, opacity: 0.7 }}>and one cold read</span></div>
        </div>
      </div>}
      <Sfx name="cine/impact" at={0} vol={0.8} />
      <Sfx name="thud" at={16} vol={0.6} />
    </AbsoluteFill>
  );
};

// ---------- cue: the dressing room dash, collage (2026-12-15, "You're in the dressing room and you can hear your cue coming") ----------
type Cue = { type: "cue"; beat: "hook" | "shoe" | "door" | "pin" | "sm" | "wings"; seconds: number; line: string; accent?: string; in?: StoryTransition;
  hook?: string[]; red?: number[];
  /** a handwritten scrap under the clock (one or two words) */ label?: string;
  /** the countdown on the clock card over this scene, seconds left [at the start, at the end]; 0 reads ON CUE */ clock?: [number, number];
  /** heart rate: the paper heart beats and the heartbeat plays at this pace */ bpm?: number };
const CUE = { room: "#17474a", roomFloor: "#8a4a2e", hall: "#d9b77a", hallFloor: "#5a4636", wings: "#15121c", stage: "#6b4a33",
  bulb: "#ffe7a6", mirror: "#b9d2cf", door: "#7a3f24", pin: "#c9ced6", headset: "#1f2a2a", light: "#fff1c4" };
/** The clock card at the top and the beating heart: there from frame 0 of every cue scene. */
const CueHud: React.FC<{ s: Cue; lf: number; dur: number }> = ({ s, lf, dur }) => {
  const [a, b] = s.clock ?? [10, 10];
  const t = Math.min(1, Math.max(0, lf / dur));
  const left = Math.max(0, Math.ceil(a + (b - a) * t - 0.001));
  const on = left <= 0;
  const per = (60 / (s.bpm ?? 100)) * FPS;
  const ph = ((lf % per) + per) % per;
  const beat = 1 + 0.22 * Math.exp(-ph / 3) + 0.1 * Math.exp(-Math.max(0, ph - 7) / 3) * (ph > 7 ? 1 : 0);
  const txt = on ? "ON CUE" : `CUE IN 0:${String(left).padStart(2, "0")}`;
  return (
    <svg viewBox="0 0 1080 1920" style={{ position: "absolute", inset: 0 }}>
      <rect x={150} y={268} width={780} height={124} fill={on ? CP.green : CP.ink} filter="url(#torn)" />
      <g transform={`translate(240 330) scale(${on ? 1 : beat})`}><CHeart r={34} fill={CP.red} /></g>
      <text x={570} y={358} textAnchor="middle" fontFamily="ArchivoBlack" fontSize={74} fill={on ? CP.white : (left <= 3 ? CP.mustard : CP.cream)}>{txt}</text>
    </svg>
  );
};
/** The heartbeat under a cue scene, at the scene's pace. */
const CueBeats: React.FC<{ s: Cue; o: number; dur: number }> = ({ s, o, dur }) => {
  const per = Math.round((60 / (s.bpm ?? 100)) * FPS);
  const n = Math.floor(dur / per) + 1;
  return <>{Array.from({ length: n }).map((_, k) => <Sfx key={k} name="cine/heartbeat" at={o + k * per} vol={0.55} />)}</>;
};
/** A paper wig: a mound of curls. */
const CueWig: React.FC<{ x: number; y: number; r?: number; rot?: number }> = ({ x, y, r = 1, rot = 0 }) => (
  <g transform={`translate(${x} ${y}) rotate(${rot}) scale(${r})`} filter="url(#tornS)">
    {[[-60, 10], [-30, -24], [6, -36], [42, -22], [66, 8], [-44, 40], [-6, 30], [36, 40], [70, 46]].map(([cx, cy], k) => <circle key={k} cx={cx} cy={cy} r={34} fill={k % 2 ? "#e8d9b0" : "#f4ead0"} />)}
  </g>
);
/** A giant paper safety pin. */
const CuePin: React.FC<{ x: number; y: number; rot?: number; s?: number }> = ({ x, y, rot = 0, s = 1 }) => (
  <g transform={`translate(${x} ${y}) rotate(${rot}) scale(${s})`} filter="url(#tornS)">
    <path d="M-120 0 L 120 -14 Q 150 0 120 14 L -120 0" fill="none" stroke={CUE.pin} strokeWidth={12} strokeLinecap="round" />
    <circle cx={-128} cy={0} r={22} fill="none" stroke={CUE.pin} strokeWidth={12} />
    <rect x={86} y={-24} width={58} height={48} rx={10} fill="#9aa1ab" />
  </g>
);
const CueScene: React.FC<{ s: Cue }> = ({ s }) => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  const o = s.beat === "hook" ? PREROLL : 0;
  const lf = f - o;
  const dur = Math.max(1, Math.round(s.seconds * FPS));
  const t = Math.min(1, Math.max(0, lf / dur));
  const label = s.label ? (
    <svg viewBox="0 0 1080 1920" style={{ position: "absolute", inset: 0 }}>
      <CNote text={s.label} x={540} y={490} rot={-3} size={64} at={o + 3} />
    </svg>) : null;
  if (s.beat === "hook") {
    const panic = 0.2 + 0.6 * t;
    const wave = (lf % 24) / 24;
    return (
      <AbsoluteFill>
        <CueBeats s={s} o={o} dur={dur} />
        <Sfx name="cine/room" at={o} vol={0.35} frames={dur} />
        <svg viewBox="0 0 1080 1920" style={{ position: "absolute", inset: 0 }}>
          <rect width={1080} height={1920} fill={CUE.room} filter="url(#fibre)" />
          <rect x={-30} y={1360} width={1140} height={600} fill={CUE.roomFloor} filter="url(#torn)" />
          {/* the mirror with its ring of bulbs */}
          <rect x={250} y={800} width={580} height={420} fill="#e9dcc0" filter="url(#torn)" />
          <rect x={280} y={830} width={520} height={360} fill={CUE.mirror} filter="url(#fibre)" />
          {Array.from({ length: 6 }).map((_, k) => <circle key={`t${k}`} cx={290 + k * 100} cy={800} r={20} fill={CUE.bulb} filter="url(#tornS)" />)}
          {Array.from({ length: 4 }).map((_, k) => <circle key={`l${k}`} cx={250} cy={850 + k * 110} r={20} fill={CUE.bulb} filter="url(#tornS)" />)}
          {Array.from({ length: 4 }).map((_, k) => <circle key={`r${k}`} cx={830} cy={850 + k * 110} r={20} fill={CUE.bulb} filter="url(#tornS)" />)}
          {/* the tannoy on the wall, playing the line before his entrance */}
          <rect x={850} y={800} width={110} height={110} rx={14} fill={CP.ink} filter="url(#torn)" />
          <circle cx={905} cy={855} r={32} fill="#3a4a4a" />
          {[0, 1, 2].map((k) => { const w = (wave + k / 3) % 1; return <path key={k} d={`M${842 - 30 * w} ${818 - 16 * w} q -${24 + 24 * w} 37 0 ${74 + 32 * w}`} fill="none" stroke={CP.cream} strokeWidth={6} opacity={1 - w} strokeLinecap="round" />; })}
          {/* the table under the mirror */}
          <rect x={200} y={1220} width={680} height={60} fill="#6d4a2e" filter="url(#torn)" />
          <CMilo x={540} y={1500} s={0.78} panic={panic} tote={false} />
          {/* the wig in his hand */}
          <CueWig x={660} y={1300} r={0.7} rot={Math.sin(lf / 5) * 6} />
        </svg>
        {/* the line coming through the tannoy */}
        <svg viewBox="0 0 1080 1920" style={{ position: "absolute", inset: 0 }}>
          <Place at={o + 8} x={540} y={900}>
            <rect x={-260} y={-50} width={470} height={92} fill={CP.white} filter="url(#torn)" />
            <text x={-25} y={10} textAnchor="middle" fontFamily="Caveat" fontSize={46} fill={CP.ink}>{"“...and who should walk in but”"}</text>
          </Place>
        </svg>
        <CueHud s={s} lf={lf} dur={dur} />
        <CHook lines={s.hook ?? [s.line]} red={s.red} y={420} size={68} />
      </AbsoluteFill>
    );
  }
  if (s.beat === "shoe") {
    const hop = Math.abs(Math.sin(lf / 5)) * 46;
    return (
      <AbsoluteFill>
        <CueBeats s={s} o={o} dur={dur} />
        {[0, 1, 2, 3, 4, 5].map((k) => <Sfx key={k} name="cine/tap" at={Math.round(k * 15.7) + 5} vol={0.4} />)}
        <svg viewBox="0 0 1080 1920" style={{ position: "absolute", inset: 0 }}>
          <rect width={1080} height={1920} fill={CUE.room} filter="url(#fibre)" />
          <rect x={-30} y={1360} width={1140} height={600} fill={CUE.roomFloor} filter="url(#torn)" />
          {/* the other shoe, still on the floor */}
          <g transform="translate(250 1420) rotate(-14)" filter="url(#tornS)"><rect x={-70} y={-30} width={140} height={50} rx={22} fill={CP.ink} /><rect x={-70} y={-6} width={140} height={14} fill="#3a2a22" /></g>
          <g transform={`translate(0 ${-hop})`}>
            <CMilo x={600} y={1440} s={0.9} panic={0.75} tote={false} />
            {/* one sock, one shoe */}
            <rect x={600 - 62 * 0.9} y={1440 - 30 * 0.9} width={44 * 0.9} height={34} fill={CP.pink} filter="url(#tornS)" />
            <rect x={600 + 10 * 0.9} y={1440 - 10} width={66} height={30} rx={12} fill={CP.ink} filter="url(#tornS)" />
            <CueWig x={720} y={1180} r={0.85} rot={Math.sin(lf / 4) * 10} />
          </g>
        </svg>
        <CueHud s={s} lf={lf} dur={dur} />
        {label}
      </AbsoluteFill>
    );
  }
  if (s.beat === "door") {
    const pull = 0.5 + 0.5 * Math.sin(lf / 3.2);
    const snap = lf > dur * 0.62;
    const mx = 700 + (snap ? 60 : 30 * pull);
    return (
      <AbsoluteFill>
        <CueBeats s={s} o={o} dur={dur} />
        <Sfx name="cine/toing" at={Math.round(dur * 0.62)} vol={0.55} />
        <svg viewBox="0 0 1080 1920" style={{ position: "absolute", inset: 0 }}>
          <rect width={1080} height={1920} fill={CUE.room} filter="url(#fibre)" />
          <rect x={-30} y={1360} width={1140} height={600} fill={CUE.roomFloor} filter="url(#torn)" />
          {/* the dressing room door, a star on it */}
          <rect x={90} y={660} width={300} height={720} fill={CUE.door} filter="url(#torn)" />
          <path d="M240 760 l18 40 l44 4 l-34 28 l10 44 l-38 -24 l-38 24 l10 -44 l-34 -28 l44 -4 z" fill={CP.mustard} filter="url(#tornS)" />
          <circle cx={350} cy={1060} r={20} fill={CP.mustard} filter="url(#tornS)" />
          {/* the scarf, caught on the handle, stretched to his neck */}
          <path d={`M352 1062 C ${460} ${1080 + 30 * pull}, ${560} ${1050 - 20 * pull}, ${mx - 60} ${1100}`} fill="none" stroke={CP.mustard} strokeWidth={34} strokeLinecap="round" filter="url(#tornS)" />
          <g transform={`rotate(${snap ? -4 : 8 + 6 * pull} ${mx} 1450)`}>
            <CMilo x={mx} y={1450} s={0.82} panic={snap ? 1 : 0.7} tote={false} flip />
          </g>
          {snap && [0, 1, 2].map((k) => <path key={k} d={`M${mx + 160} ${1000 + k * 60} l 90 ${-10 + k * 10}`} stroke={CP.cream} strokeWidth={8} strokeLinecap="round" />)}
        </svg>
        <CueHud s={s} lf={lf} dur={dur} />
        {label}
      </AbsoluteFill>
    );
  }
  if (s.beat === "pin") {
    const run = (lf / 30) * 220;
    const shift = -(run % 360);
    return (
      <AbsoluteFill>
        <CueBeats s={s} o={o} dur={dur} />
        {[0, 1, 2, 3, 4, 5, 6].map((k) => <Sfx key={k} name="cine/tap" at={k * 10 + 2} vol={0.35} />)}
        <svg viewBox="0 0 1080 1920" style={{ position: "absolute", inset: 0 }}>
          <rect width={1080} height={1920} fill={CUE.hall} filter="url(#fibre)" />
          <rect x={-30} y={1380} width={1140} height={600} fill={CUE.hallFloor} filter="url(#torn)" />
          {/* the corridor sliding past: doors and a QUIET sign */}
          <g transform={`translate(${shift} 0)`}>
            {[0, 1, 2, 3, 4].map((k) => (
              <g key={k}>
                <rect x={k * 360 + 40} y={760} width={170} height={620} fill={k % 2 ? CUE.door : "#5f6f86"} filter="url(#torn)" />
                <rect x={k * 360 + 240} y={820} width={90} height={60} fill={CP.white} filter="url(#tornS)" />
              </g>))}
          </g>
          {/* speed lines */}
          {[0, 1, 2, 3].map((k) => <rect key={k} x={(-lf * 40 + k * 300) % 1200 + 1080 - 1200} y={900 + k * 120} width={160} height={8} fill={CP.white} opacity={0.6} />)}
          <g transform={`translate(0 ${-Math.abs(Math.sin(lf / 3)) * 20})`}>
            <CMilo x={700} y={1470} s={0.78} panic={0.9} tote={false} />
          </g>
          <g transform={`translate(0 ${-Math.abs(Math.sin(lf / 3 + 1)) * 20})`}>
            <CPerson x={260} y={1470} s={0.88} dress={CP.pink} top={CP.green} hair={CP.hair2} hairStyle="bun" arms="down" seed={5} talk={0.5 + 0.5 * Math.sin(lf / 2)} />
            <CuePin x={430} y={1250} rot={-6 + Math.sin(lf / 3) * 6} s={1.1} />
          </g>
        </svg>
        <CueHud s={s} lf={lf} dur={dur} />
        {label}
      </AbsoluteFill>
    );
  }
  if (s.beat === "sm") {
    const mx = -200 + 1500 * Math.min(1, Math.max(0, (lf - dur * 0.15) / (dur * 0.55)));
    return (
      <AbsoluteFill>
        <CueBeats s={s} o={o} dur={dur} />
        <Sfx name="whoosh" at={Math.round(dur * 0.3)} vol={0.4} />
        <svg viewBox="0 0 1080 1920" style={{ position: "absolute", inset: 0 }}>
          <rect width={1080} height={1920} fill={CUE.hall} filter="url(#fibre)" />
          <rect x={-30} y={1380} width={1140} height={600} fill={CUE.hallFloor} filter="url(#torn)" />
          {/* the stage manager: headset, clipboard, the glare */}
          <CPerson x={600} y={1460} s={1.12} outfit="trousers" top={CP.ink} hair={CP.hair} hairStyle="short" arms="hip" seed={6} />
          <g transform="translate(600 1460) scale(1.12)">
            <path d="M-70 -440 q70 -80 140 0" fill="none" stroke={CUE.headset} strokeWidth={10} />
            <rect x={-82} y={-450} width={22} height={44} rx={8} fill={CUE.headset} />
            <path d="M-74 -410 q20 30 50 26" fill="none" stroke={CUE.headset} strokeWidth={6} />
            {/* the glare: brows down hard */}
            <rect x={-40} y={-446} width={36} height={9} fill={CP.hair} transform="rotate(18 -22 -442)" />
            <rect x={4} y={-446} width={36} height={9} fill={CP.hair} transform="rotate(-18 22 -442)" />
            <rect x={70} y={-300} width={110} height={150} fill={CP.white} filter="url(#tornS)" transform="rotate(8 125 -225)" />
            <rect x={70} y={-312} width={110} height={18} fill="#9aa1ab" transform="rotate(8 125 -225)" />
          </g>
          {/* Milo zipping past in front, a blur */}
          <g opacity={0.95} transform={`translate(${mx - 540} 0)`}>
            {[1, 2, 3].map((k) => <rect key={k} x={540 - 120 - k * 70} y={1040 + k * 50} width={90} height={10} fill={CP.white} opacity={0.6} />)}
            <CMilo x={540} y={1490} s={0.7} panic={0.6} tote={false} />
          </g>
        </svg>
        <CueHud s={s} lf={lf} dur={dur} />
        {label}
      </AbsoluteFill>
    );
  }
  // wings: he skids in from the dark, stops, and walks on into the light exactly on the word
  const skid = Easing.out(Easing.cubic)(Math.min(1, Math.max(0, lf / (dur * 0.3))));
  const walk = ease(Math.min(1, Math.max(0, (lf - dur * 0.5) / (dur * 0.35))));
  const mx = -260 + 560 * skid + 260 * walk;
  const lit = walk;
  const onAt = Math.round(dur * 0.7);
  const stamp = spring({ frame: lf - onAt, fps, config: { damping: 10, mass: 0.5 } });
  return (
    <AbsoluteFill>
      <CueBeats s={{ ...s, bpm: lf < onAt ? s.bpm : 60 }} o={o} dur={Math.min(dur, onAt)} />
      <Sfx name="slide" at={2} vol={0.6} />
      <Sfx name="cine/reveal" at={onAt - 4} vol={0.45} />
      <Sfx name="chime" at={onAt} vol={0.5} />
      <svg viewBox="0 0 1080 1920" style={{ position: "absolute", inset: 0 }}>
        <rect width={1080} height={1920} fill={CUE.wings} />
        <rect x={-30} y={1380} width={1140} height={600} fill={CUE.stage} filter="url(#torn)" />
        {/* the light on stage, warming as he steps in */}
        <path d="M640 160 L 940 1420 L 300 1420 Z" fill={CUE.light} opacity={0.18 + 0.45 * lit} />
        <ellipse cx={620} cy={1420} rx={330} ry={40} fill={CUE.light} opacity={0.25 + 0.5 * lit} />
        {/* the black flats of the wings */}
        <rect x={-20} y={420} width={220} height={1000} fill="#08070c" filter="url(#torn)" />
        <rect x={900} y={420} width={200} height={1000} fill="#08070c" filter="url(#torn)" />
        {/* dust from the skid */}
        {skid < 1 && [0, 1, 2].map((k) => <circle key={k} cx={mx - 140 - k * 50} cy={1420 - k * 10} r={30 + k * 10} fill={CP.cream} opacity={0.4 * (1 - skid)} />)}
        <g transform={`rotate(${skid < 1 ? -10 * (1 - skid) : 0} ${mx} 1440)`}>
          <CMilo x={mx} y={1440} s={0.8} panic={Math.max(0, 0.9 - walk)} tote={false} />
        </g>
      </svg>
      <CueHud s={{ ...s, clock: [s.clock?.[0] ?? 1, 0] }} lf={Math.min(lf, onAt)} dur={onAt} />
      {lf >= onAt && (
        <svg viewBox="0 0 1080 1920" style={{ position: "absolute", inset: 0 }}>
          <g transform={`translate(540 560) rotate(-6) scale(${1.6 - 0.6 * stamp})`} opacity={Math.min(1, stamp * 2)}>
            <rect x={-250} y={-70} width={500} height={140} fill={CP.cream} filter="url(#torn)" />
            <text x={0} y={34} textAnchor="middle" fontFamily="ArchivoBlack" fontSize={96} fill={CP.red}>{s.label ?? "CALM."}</text>
          </g>
        </svg>
      )}
    </AbsoluteFill>
  );
};

// ---------- whisper: two chorus members in the wings whisper about the lead, collage (2026-12-16, "Two chorus members when the lead walks past") ----------
type Whisper = { type: "whisper"; beat: "hook" | "friday" | "bows" | "reveal"; seconds: number; line: string; accent?: string; in?: StoryTransition;
  hook?: string[]; red?: number[];
  /** one short handwritten line under the top safe zone (4 words at most), or none */ label?: string };
const WH = { wings: "#15121c", flat: "#08070c", stage: "#6b4a33", light: "#fff1c4", gown: "#7a2e5a", gownDeep: "#5e2145", lace: "#f3ead8",
  wig: "#f4ead0", wig2: "#e8d9b0" };
/** The lead in a gown and a tall powdered wig. turn: -1 = back to us, 1 = facing us (a paper turn squashes through 0).
 *  Facing us it is Milo: his face, and the mustard scarf poking out of the collar. wigOff 0..1 slides the wig away. */
const WhLead: React.FC<{ x: number; y: number; s?: number; turn?: number; bow?: number; script?: boolean; wigOff?: number; panic?: number }> =
  ({ x, y, s = 1, turn = -1, bow = 0, script = false, wigOff = 0, panic = 0 }) => {
  const f = useCurrentFrame();
  const front = turn > 0;
  const sx = Math.max(0.04, Math.abs(turn));
  const blink = f % 90 < 4 ? 0.15 : 1;
  const sway = Math.sin(f / 11) * 1.5;
  const wigX = wigOff * 260, wigY = wigOff * wigOff * 420, wigR = wigOff * 70;
  const Wig = (
    <g transform={`translate(${wigX} ${wigY}) rotate(${wigR} 0 -470)`} filter="url(#tornS)">
      {[[-58, -430], [58, -430], [-50, -480], [50, -480], [-34, -530], [34, -530], [0, -565], [0, -500], [-66, -380], [66, -380]].map(([cx, cy], k) =>
        <circle key={k} cx={cx} cy={cy} r={k > 7 ? 30 : 42} fill={k % 2 ? WH.wig2 : WH.wig} />)}
      {!front && <circle cx={0} cy={-430} r={52} fill={WH.wig} />}
      <circle cx={30} cy={-560} r={16} fill={CP.pink} />
    </g>
  );
  return (
    <g transform={`translate(${x} ${y}) scale(${s * sx} ${s}) rotate(${sway + bow} 0 -150)`}>
      <g filter="url(#torn)">
        {/* the gown: a wide skirt, a bodice, puff sleeves */}
        <path d="M-170 0 L170 0 L78 -262 L-78 -262 Z" fill={WH.gown} />
        <path d="M-120 0 L-40 -250 L-20 -250 L-80 0 Z" fill={WH.gownDeep} />
        <rect x={-64} y={-366} width={128} height={120} rx={26} fill={WH.gown} />
        <circle cx={-70} cy={-346} r={36} fill={WH.gownDeep} /><circle cx={70} cy={-346} r={36} fill={WH.gownDeep} />
        <g transform={`rotate(${script ? -50 : 8} -70 -340)`}><rect x={-86} y={-344} width={32} height={150} rx={15} fill={WH.gown} /><circle cx={-70} cy={-188} r={18} fill={CP.skin} /></g>
        <g transform="rotate(-8 70 -340)"><rect x={54} y={-344} width={32} height={150} rx={15} fill={WH.gown} /><circle cx={70} cy={-188} r={18} fill={CP.skin} /></g>
        {script && <rect x={-200} y={-330} width={110} height={140} fill={CP.white} transform="rotate(-12 -145 -260)" />}
        <rect x={-14} y={-392} width={28} height={36} fill={CP.skin} />
        {/* lace collar, and on the front the mustard scarf poking out of it: the tell */}
        <path d="M-60 -370 q60 34 120 0 l0 22 q-60 30 -120 0 z" fill={WH.lace} />
        {front && <rect x={22} y={-366} width={30} height={92} fill={CP.mustard} />}
        <circle cx={0} cy={-430} r={62} fill={CP.skin} />
        {/* Milo's own messy hair, under the wig */}
        {front && <path transform="translate(0 -430) scale(0.69) translate(0 500)" d="M-96 -520 l22 -74 l30 32 l22 -56 l32 44 l30 -46 l22 54 l28 -12 l-6 66 q-84 -42 -180 -8 z" fill={CP.hair} />}
      </g>
      {front && (
        <g filter="url(#tornS)" transform="translate(0 -430) scale(0.69) translate(0 500)">
          <ellipse cx={-30} cy={-498} rx={11} ry={(11 + panic * 5) * blink} fill={CP.hair} />
          <ellipse cx={30} cy={-498} rx={11} ry={(11 + panic * 5) * blink} fill={CP.hair} />
          <rect x={-48} y={-540 - panic * 12} width={34} height={8} rx={4} fill={CP.hair} transform={`rotate(${-8 - panic * 10} -31 -536)`} />
          <rect x={14} y={-540 - panic * 12} width={34} height={8} rx={4} fill={CP.hair} transform={`rotate(${8 + panic * 10} 31 -536)`} />
          <path d="M-22 -452 q22 -12 44 0" fill="none" stroke={CP.hair} strokeWidth={8} strokeLinecap="round" />
          <circle cx={-52} cy={-470} r={12} fill={CP.red} opacity={0.6} /><circle cx={52} cy={-470} r={12} fill={CP.red} opacity={0.6} />
        </g>
      )}
      {Wig}
    </g>
  );
};
/** One chorus member: lean = degrees toward the other; laugh 0..1 shakes them; hand = a hand over the mouth. */
const WhChorus: React.FC<{ x: number; y: number; s: number; lean: number; laugh?: number; hand?: boolean; talk?: number; seed: number;
  dress: string; top?: string; hair: string; hairStyle: "long" | "bun" | "short" | "curly"; outfit?: "dress" | "trousers"; skin?: string }> =
  ({ x, y, s, lean, laugh = 0, hand = false, talk = 0, seed, dress, top, hair, hairStyle, outfit = "dress", skin = CP.skin }) => {
  const f = useCurrentFrame();
  const jit = laugh * Math.sin((f + seed * 5) * 1.7) * 9;
  return (
    <g transform={`translate(0 ${-Math.abs(jit)}) rotate(${lean + jit * 0.3} ${x} ${y})`}>
      <CPerson x={x} y={y} s={s} dress={dress} top={top} hair={hair} hairStyle={hairStyle} outfit={outfit} skin={skin} arms="down" seed={seed} talk={talk} />
      {hand && <circle cx={x} cy={y - 386 * s} r={22 * s} fill={skin} filter="url(#tornS)" />}
      {laugh > 0.3 && [0, 1].map((k) => <circle key={k} cx={x + (k ? 26 : -26) * s} cy={y - (404 - ((f + k * 7) % 14) * 2) * s} r={6 * s} fill="#9fd3e6" />)}
    </g>
  );
};
const WhisperScene: React.FC<{ s: Whisper }> = ({ s }) => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  const o = s.beat === "hook" ? PREROLL : 0;
  const lf = f - o;
  const dur = Math.max(1, Math.round(s.seconds * FPS));
  const t = Math.min(1, Math.max(0, lf / dur));
  // per beat: where the lead is and what the two in the wings do
  let lead: React.ReactNode = null;
  let leanA = 4, leanB = -4, laugh = 0, hand = false, talkA = 0, talkB = 0;
  const lit = s.beat === "reveal" ? 0.85 : 0.6;
  if (s.beat === "hook") {
    const k = ease(Math.min(1, Math.max(0, (lf + 40) / (dur + 30))));
    lead = <WhLead x={1300 - 900 * k} y={1430} s={1.3} turn={-1} />;
    leanA = 6 + 4 * t; leanB = -6 - 4 * t; talkA = 0.5 + 0.5 * Math.sin(lf / 2.4);
  } else if (s.beat === "friday") {
    lead = <WhLead x={730} y={1430} s={1.3} turn={-1} script />;
    leanA = 12; leanB = -12; talkB = 0.5 + 0.5 * Math.sin(lf / 2.2); hand = true;
  } else if (s.beat === "bows") {
    const bow = 18 * Math.max(0, Math.sin(Math.PI * Math.min(1, lf / (dur * 0.7))));
    lead = <WhLead x={730} y={1430} s={1.3} turn={-1} bow={bow} />;
    leanA = 16; leanB = -16; laugh = Math.min(1, lf / 12); talkA = 0.9; talkB = 0.9;
  } else {
    // the lead turns round slowly, it is Milo, and the wig slides off
    const turnK = ease(Math.min(1, Math.max(0, lf / (dur * 0.42))));
    const wig = ease(Math.min(1, Math.max(0, (lf - dur * 0.55) / (dur * 0.3))));
    lead = <WhLead x={700} y={1430} s={1.36} turn={-1 + 2 * turnK} wigOff={wig} panic={0.3 + 0.5 * wig} />;
    leanA = 16 * (1 - turnK); leanB = -16 * (1 - turnK); laugh = Math.max(0, 1 - lf / 10); hand = turnK > 0.5;
  }
  return (
    <AbsoluteFill>
      {s.beat === "hook" && <Sfx name="whoosh" at={o + Math.round(dur * 0.35)} vol={0.35} />}
      {s.beat === "bows" && <Sfx name="pop" at={Math.round(dur * 0.35)} vol={0.4} />}
      {s.beat === "reveal" && <Sfx name="pop" at={Math.round(dur * 0.44)} vol={0.5} />}
      {s.beat === "reveal" && <Sfx name="punch" at={Math.round(dur * 0.8)} vol={0.5} />}
      <svg viewBox="0 0 1080 1920" style={{ position: "absolute", inset: 0 }}>
        <rect width={1080} height={1920} fill={WH.wings} />
        <rect x={-30} y={1380} width={1140} height={600} fill={WH.stage} filter="url(#torn)" />
        {/* the light on stage, where the lead stands */}
        <path d="M700 120 L 1060 1420 L 380 1420 Z" fill={WH.light} opacity={0.12 + 0.25 * lit} />
        <ellipse cx={740} cy={1420} rx={340} ry={42} fill={WH.light} opacity={0.2 + 0.35 * lit} />
        {lead}
        {/* the black flat of the wings the two hide behind, and a rope with a sandbag */}
        <rect x={-20} y={560} width={560} height={880} fill={WH.flat} filter="url(#torn)" />
        <rect x={500} y={300} width={8} height={760} fill="#c9b48a" />
        <rect x={478} y={1040} width={52} height={70} rx={10} fill="#8a7a5a" filter="url(#tornS)" />
        <WhChorus x={150} y={1490} s={1.15} lean={leanA} laugh={laugh} hand={hand} talk={talkA} seed={3}
          dress={CP.green} top={CP.cream} hair={CP.hair2} hairStyle="bun" />
        <WhChorus x={385} y={1490} s={1.15} lean={leanB} laugh={laugh} hand={hand} talk={talkB} seed={8}
          dress={CP.green} top={CP.cream} hair={CP.hair} hairStyle="curly" outfit="trousers" skin={CP.skin3} />
      </svg>
      {s.label && (
        <svg viewBox="0 0 1080 1920" style={{ position: "absolute", inset: 0 }}>
          <CNote text={s.label} x={540} y={400} rot={-3} size={70} at={o + 3} />
        </svg>
      )}
      {s.beat === "hook" && <CHook lines={s.hook ?? [s.line]} red={s.red} y={300} size={78} />}
    </AbsoluteFill>
  );
};

// ---------- dinner: the family dinner asks about the acting thing, collage (2026-12-17, "Family dinner: still doing the acting thing?") ----------
type Dinner = { type: "dinner"; beat: "hook" | "questions" | "line" | "netflix"; seconds: number; line: string; accent?: string; in?: StoryTransition;
  hook?: string[]; red?: number[];
  /** one short handwritten line (4 words at most), or none */ label?: string };
const DN = { wall: "#7a2a2a", wall2: "#6a2222", cloth: "#f3ead8", clothShade: "#e3d6bd", wood: "#5a3a22", roast: "#a5602c", roastHi: "#c47a3c",
  plate: "#fbf7ee", candle: "#f4ead0", flame: "#ffb43a", garland: ["#5f8f5a", "#c8361b", "#e2a72a"] };
/** Milo's scarf pulling tight on its own (tight 0..1) and his face going red, drawn over CMilo at the same place and scale. */
const DnTight: React.FC<{ x: number; y: number; s: number; tight: number }> = ({ x, y, s, tight }) => {
  const f = useCurrentFrame();
  const bob = Math.sin(f / 9) * 3;
  const w = 100 - 30 * tight;
  return (
    <g transform={`translate(${x} ${y + bob}) scale(${s})`}>
      <circle cx={0} cy={-500} r={90} fill={CP.red} opacity={0.32 * tight} />
      <path d={`M${-w} -428 q${w} ${40 - 10 * tight} ${2 * w} 0 l0 ${40 + 14 * tight} q${-w} ${40} ${-2 * w} 0 z`} fill={CP.mustard} filter="url(#tornS)" />
      {tight > 0.55 && [0, 1].map((k) => <ellipse key={k} cx={k ? 98 : -98} cy={-560 + ((f + k * 9) % 18) * 3} rx={8} ry={12} fill="#9fd3e6" filter="url(#tornS)" />)}
    </g>
  );
};
/** One relative at the table. lean = degrees toward Milo, talk 0..1, gasp = mouth wide open and still. */
const DnRel: React.FC<{ x: number; y: number; s?: number; lean: number; talk?: number; seed: number; dress: string; top?: string; hair: string;
  hairStyle: "long" | "bun" | "short" | "curly"; outfit?: "dress" | "trousers"; skin?: string; glasses?: boolean; arms?: "down" | "hip" | "wave" }> =
  ({ x, y, s = 1.05, lean, talk = 0, seed, dress, top, hair, hairStyle, outfit = "dress", skin = CP.skin, glasses = false, arms = "down" }) => (
  <g transform={`rotate(${lean} ${x} ${y})`}>
    <CPerson x={x} y={y} s={s} dress={dress} top={top} hair={hair} hairStyle={hairStyle} outfit={outfit} skin={skin} arms={arms} seed={seed} talk={talk} />
    {glasses && (
      <g transform={`translate(${x} ${y}) scale(${s})`} fill="none" stroke={CP.ink} strokeWidth={5}>
        <circle cx={-22} cy={-420} r={17} /><circle cx={22} cy={-420} r={17} /><path d="M-5 -420 h10" />
      </g>
    )}
  </g>
);
const DnTable: React.FC<{ jolt?: number; quiet?: number }> = ({ jolt = 0, quiet = 0 }) => {
  const f = useCurrentFrame();
  const fl = (k: number) => (quiet > 0.5 ? 1 : 1 + 0.12 * Math.sin((f + k * 13) / 3));
  return (
    <g transform={`translate(0 ${-jolt * 18})`}>
      {/* the long table, front on, a cloth that hangs to the floor */}
      <rect x={-30} y={1225} width={1140} height={40} fill={DN.clothShade} filter="url(#torn)" />
      <path d="M-30 1250 H1110 V1560 q-40 18 -80 0 q-40 18 -80 0 q-40 18 -80 0 q-40 18 -80 0 q-40 18 -80 0 q-40 18 -80 0 q-40 18 -80 0 q-40 18 -80 0 q-40 18 -80 0 q-40 18 -80 0 q-40 18 -80 0 q-40 18 -80 0 q-40 18 -80 0 q-40 18 -80 0 q-40 18 -80 0 Z"
        fill={DN.cloth} filter="url(#torn)" />
      {/* plates */}
      {[170, 345, 735, 910].map((px, k) => <ellipse key={k} cx={px} cy={1238} rx={78} ry={16} fill={DN.plate} filter="url(#tornS)" />)}
      {/* the paper roast in the middle, in front of Milo */}
      <g filter="url(#torn)" transform={`translate(540 1226) scale(0.78) rotate(${jolt * 8})`}>
        <ellipse cx={0} cy={14} rx={150} ry={22} fill={DN.plate} />
        <ellipse cx={0} cy={-30} rx={116} ry={62} fill={DN.roast} />
        <ellipse cx={-24} cy={-52} rx={56} ry={22} fill={DN.roastHi} />
        <rect x={86} y={-58} width={70} height={22} rx={10} fill={DN.roast} transform="rotate(-24 86 -48)" />
        <circle cx={154} cy={-84} r={14} fill={DN.plate} />
        <rect x={-156} y={-58} width={70} height={22} rx={10} fill={DN.roast} transform={`rotate(${24 + jolt * 60} -86 -48)`} />
        <circle cx={-154} cy={-84} r={14} fill={DN.plate} transform={`rotate(${jolt * 60} -86 -48)`} />
      </g>
      {/* two candles and two paper crackers */}
      {[262, 818].map((cx, k) => (
        <g key={k}>
          <rect x={cx - 14} y={1080} width={28} height={150} fill={DN.candle} filter="url(#tornS)" />
          <ellipse cx={cx} cy={1062} rx={14 * fl(k)} ry={28 * fl(k)} fill={DN.flame} filter="url(#tornS)" />
        </g>
      ))}
      {[[430, CP.red], [650, CP.green]].map(([cx, col], k) => (
        <g key={k} filter="url(#tornS)" transform={`rotate(${k ? 8 : -8} ${cx} 1222)`}>
          <rect x={(cx as number) - 50} y={1208} width={100} height={28} fill={col as string} />
          <path d={`M${(cx as number) - 50} 1208 l-22 -8 v44 l22 -8 z M${(cx as number) + 50} 1208 l22 -8 v44 l-22 -8 z`} fill={col as string} />
        </g>
      ))}
    </g>
  );
};
const DinnerScene: React.FC<{ s: Dinner }> = ({ s }) => {
  const f = useCurrentFrame();
  const o = s.beat === "hook" ? PREROLL : 0;
  const lf = f - o;
  const dur = Math.max(1, Math.round(s.seconds * FPS));
  const t = Math.min(1, Math.max(0, lf / dur));
  const talking = (on: boolean, k = 2.3) => (on ? 0.5 + 0.5 * Math.sin(lf / k) : 0);
  // who leans in and talks; Milo's smile, scarf and height
  let lean = { gran: 0, aunt: 0, uncle: 0, cousin: 0 };
  let talk = { gran: 0, aunt: 0, uncle: 0, cousin: 0 };
  let tight = 0.12, panic = 0, miloTalk = 0, rise = 0, sink = 0, quiet = 0, jolt = 0, spot = 0;
  let who: "gran" | "aunt" | "uncle" | "cousin" | null = null;
  if (s.beat === "hook") {
    const k = Math.min(1, Math.max(0, (lf + 30) / 30));
    lean.aunt = 9 * k; talk.aunt = talking(lf > -20);
  } else if (s.beat === "questions") {
    // three relatives in turn, each leaning in harder, the scarf pulling tighter every time
    const third = Math.min(2, Math.floor(t * 3));
    who = (["aunt", "uncle", "gran"] as const)[third];
    const kk = Math.min(1, (lf - third * dur / 3) / 6);
    lean.aunt = third === 0 ? 14 * kk : 6; lean.uncle = third === 1 ? -16 * kk : third > 1 ? -6 : 0; lean.gran = third === 2 ? 16 * kk : 0;
    talk[who] = talking(true, 2.1);
    tight = 0.3 + 0.7 * t; panic = 0.15 + 0.35 * t;
  } else if (s.beat === "line") {
    // he stands up on his chair and does his monologue; everyone freezes, the candles stop flickering
    rise = cease(lf, 0, 12); spot = cease(lf, 4, 16); quiet = 1;
    miloTalk = lf > 10 ? 0.55 + 0.45 * Math.sin(lf / 2.6) : 0; tight = 0.2; panic = 0;
    lean = { gran: -4, aunt: -6, uncle: 6, cousin: 4 };
  } else {
    // silence, then the uncle: "so, Netflix?" and Milo slides down under the table, the roast's leg drops off
    quiet = 1; rise = 1 - cease(lf, 0, 8); spot = 1 - cease(lf, 0, 10);
    const ask = dur * 0.42;
    lean.uncle = lf > ask ? -14 * Math.min(1, (lf - ask) / 6) : 0; talk.uncle = lf > ask && lf < ask + 30 ? talking(true, 2) : 0;
    sink = cease(lf, ask + 22, ask + 42); jolt = lf > ask + 34 ? Math.max(0, 1 - (lf - ask - 34) / 10) : 0; panic = 0.3 + 0.5 * sink; tight = 0.6;
  }
  const miloY = 1385 - 210 * rise + 270 * sink;
  return (
    <AbsoluteFill>
      {s.beat === "hook" && <Sfx name="whoosh" at={o + Math.round(dur * 0.4)} vol={0.3} />}
      {s.beat === "questions" && [0, 1, 2].map((k) => <Sfx key={k} name="pop" at={Math.round((k * dur) / 3) + 1} vol={0.4} />)}
      {s.beat === "netflix" && <Sfx name="punch" at={Math.round(dur * 0.42 + 36)} vol={0.5} />}
      <svg viewBox="0 0 1080 1920" style={{ position: "absolute", inset: 0 }}>
        <rect width={1080} height={1920} fill={DN.wall} filter="url(#fibre)" />
        <rect x={-30} y={1560} width={1140} height={400} fill={DN.wood} filter="url(#torn)" />
        {[0, 1, 2, 3, 4, 5].map((k) => <rect key={k} x={k * 200 + 60} y={0} width={70} height={1300} fill={DN.wall2} />)}
        {/* a window with snow, and a paper garland */}
        <g filter="url(#torn)"><rect x={380} y={700} width={320} height={260} fill="#1d2b4a" /><rect x={530} y={700} width={20} height={260} fill={DN.cloth} /><rect x={380} y={820} width={320} height={20} fill={DN.cloth} /></g>
        {[0, 1, 2, 3, 4, 5, 6, 7].map((k) => <circle key={k} cx={400 + ((k * 97 + Math.floor(f / 2) * 3) % 290)} cy={720 + ((k * 61 + f * 2) % 230)} r={5} fill={DN.cloth} />)}
        {Array.from({ length: 11 }, (_, k) => (
          <path key={k} d={`M${k * 100 + 10} ${686 + 22 * Math.sin((k / 10) * Math.PI)} l60 0 l-30 52 z`} fill={DN.garland[k % 3]} filter="url(#tornS)" />
        ))}
        <g transform="translate(540 1250) scale(1.22) translate(-540 -1250)">
        {/* the spotlight he imagines when he stands up */}
        {spot > 0.02 && <path d="M540 640 L 860 1240 L 220 1240 Z" fill="#fff1c4" opacity={0.28 * spot} />}
        {/* back chairs */}
        {[170, 345, 540, 735, 910].map((cx, k) => <rect key={k} x={cx - 80} y={980} width={160} height={260} rx={20} fill={DN.wood} filter="url(#torn)" />)}
        <DnRel x={170} y={1470} lean={lean.gran} talk={talk.gran} seed={2} dress={CP.navy} top="#8a6a9a" hair="#d9d4cc" hairStyle="bun" glasses />
        <DnRel x={345} y={1470} lean={lean.aunt} talk={talk.aunt} seed={5} dress={CP.green} top={CP.pink} hair={CP.hair2} hairStyle="long" />
        <DnRel x={735} y={1470} lean={lean.uncle} talk={talk.uncle} seed={9} dress={CP.ink} top={CP.rust} hair={CP.hair} hairStyle="short" outfit="trousers" skin={CP.skin2} />
        <DnRel x={910} y={1470} lean={lean.cousin} talk={talk.cousin} seed={13} dress={CP.ink} top={CP.mustard} hair={CP.hair} hairStyle="curly" outfit="trousers" skin={CP.skin3} />
        <clipPath id="dnclip"><rect x={-200} y={-200} width={1480} height={1740} /></clipPath>
        <g clipPath="url(#dnclip)">
          <CMilo x={540} y={miloY} s={1} panic={panic} talk={miloTalk} tote={false} />
          <DnTight x={540} y={miloY} s={1} tight={tight} />
        </g>
        <DnTable jolt={jolt} quiet={quiet} />
        </g>
      </svg>
      {s.label && (
        <svg viewBox="0 0 1080 1920" style={{ position: "absolute", inset: 0 }}>
          <CNote text={s.label} x={540} y={420} rot={-3} size={74} at={s.beat === "netflix" ? Math.round(dur * 0.42) : 3} />
        </svg>
      )}
      {s.beat === "hook" && <CHook lines={s.hook ?? [s.line]} red={s.red} y={290} size={80} />}
    </AbsoluteFill>
  );
};

// ---------- spotlight: the copypasta under one hard light, collage (2026-12-18, "Could he sing? No.") ----------
type Spotlight = { type: "spotlight"; beat: "sing" | "dance" | "accent" | "turn"; seconds: number; line: string; accent?: string; in?: StoryTransition;
  hook?: string[]; red?: number[];
  /** one short handwritten line (4 words at most), or none */ label?: string };
const SP = { black: "#0b0a0f", stage: "#4a3324", stageHi: "#5c4130", cool: "#eef3ff", gold: "#ffd98a", note: "#f3ead8", tache: "#3a2416", snack: "#d98a3a" };
/** A paper music note. crack 0..1 splits it, fall 0..1 drops and spins it. */
const SpNote: React.FC<{ x: number; y: number; s?: number; crack?: number; fall?: number; seed?: number }> = ({ x, y, s = 1, crack = 0, fall = 0, seed = 0 }) => {
  const dy = 900 * fall * fall; const rot = (seed % 2 ? 1 : -1) * 220 * fall;
  return (
    <g transform={`translate(${x} ${y + dy}) rotate(${rot}) scale(${s})`} filter="url(#tornS)">
      <g transform={`translate(${-10 * crack} 0) rotate(${-14 * crack})`}><ellipse cx={-6} cy={20} rx={22} ry={16} fill={SP.note} transform="rotate(-20 -6 20)" /></g>
      <g transform={`translate(${10 * crack} ${-6 * crack}) rotate(${12 * crack})`}><rect x={12} y={-58} width={9} height={78} fill={SP.note} /><path d="M21 -58 q26 10 22 40 q-6 -18 -22 -20 z" fill={SP.note} /></g>
    </g>
  );
};
const SpotlightScene: React.FC<{ s: Spotlight }> = ({ s }) => {
  const f = useCurrentFrame();
  const o = s.beat === "sing" ? PREROLL : 0;
  const lf = f - o;
  const dur = Math.max(1, Math.round(s.seconds * FPS));
  const t = Math.min(1, Math.max(0, lf / dur));
  const mid = `spm-${s.beat}`;
  // the light: where its pool is, how wide, how warm, how dark the rest is
  let spotX = 540, spotW = 250, warm = 0, dark = 0.93;
  let miloX = 540, miloRot = 0, miloLift = 0, miloDrop = 0, panic = 0.1, talk = 0, tache = 0, tacheFall = 0, wrap = 0, cast = 0, snack = 0;
  let notes: React.ReactNode = null;
  if (s.beat === "sing") {
    // he opens up to sing; the notes come out, crack, and drop
    talk = lf > 8 ? 0.7 + 0.3 * Math.sin(lf / 2.2) : 0; panic = 0.1 + 0.5 * cease(lf, dur * 0.5, dur * 0.7);
    const crack = cease(lf, dur * 0.42, dur * 0.5); const fall = Math.max(0, Math.min(1, (lf - dur * 0.52) / (dur * 0.5)));
    notes = [0, 1, 2].map((k) => {
      const up = cease(lf, 6 + k * 6, 24 + k * 6);
      return lf > 4 + k * 6 ? <SpNote key={k} x={560 + (k - 1) * 120 + 20 * Math.sin((lf + k * 9) / 8)} y={760 - 220 * up - k * 40} s={1.4} crack={crack} fall={fall} seed={k} /> : null;
    });
  } else if (s.beat === "dance") {
    // a big kick, the scarf tail wraps his legs, and over he goes
    const hop = lf < dur * 0.4 ? Math.sin(Math.PI * Math.min(1, lf / (dur * 0.4))) : 0;
    miloLift = 90 * hop; wrap = cease(lf, dur * 0.25, dur * 0.5);
    const wob = lf > dur * 0.4 && lf < dur * 0.6 ? 10 * Math.sin((lf - dur * 0.4) / 1.6) : 0;
    const fallK = cease(lf, dur * 0.58, dur * 0.72); miloRot = wob - 88 * fallK; miloDrop = 300 * fallK; panic = 0.2 + 0.7 * wrap;
  } else if (s.beat === "accent") {
    // a paper moustache for the accent; the light walks off without him, the moustache drops
    tache = 1; talk = lf < dur * 0.6 ? 0.5 + 0.5 * Math.sin(lf / 2.4) : 0;
    const walk = cease(lf, dur * 0.2, dur * 0.75);
    spotX = 540 + 380 * walk; spotW = 250 - 90 * walk;
    miloX = 540 + 120 * cease(lf, dur * 0.45, dur * 0.8);
    tacheFall = cease(lf, dur * 0.7, dur * 0.88); panic = 0.2 + 0.6 * walk;
  } else {
    // the turn: the light comes back, warm and wide, the cast leans in, someone hands him a snack
    const k = cease(lf, 0, 14);
    spotW = 250 + 260 * k; warm = k; dark = 0.93 - 0.5 * k; cast = cease(lf, 6, 26); snack = cease(lf, dur * 0.45, dur * 0.65);
    talk = 0; panic = 0;
  }
  const light = warm > 0 ? SP.gold : SP.cool;
  const s0 = 1.15; const footY = 1470;
  return (
    <AbsoluteFill>
      {s.beat === "sing" && <Sfx name="pop" at={o + Math.round(dur * 0.45)} vol={0.4} />}
      {s.beat === "dance" && <Sfx name="punch" at={Math.round(dur * 0.7)} vol={0.55} />}
      {s.beat === "accent" && <Sfx name="pop" at={Math.round(dur * 0.86)} vol={0.4} />}
      {s.beat === "turn" && <Sfx name="pop" at={2} vol={0.45} />}
      <svg viewBox="0 0 1080 1920" style={{ position: "absolute", inset: 0 }}>
        <defs>
          <filter id={`${mid}-soft`} x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="22" /></filter>
          <mask id={mid} maskUnits="userSpaceOnUse" x={0} y={0} width={1080} height={1920}>
            <rect width={1080} height={1920} fill="white" />
            <g filter={`url(#${mid}-soft)`}>
              <path d={`M${spotX - 40} 0 L ${spotX + spotW} ${footY} L ${spotX - spotW} ${footY} Z`} fill="black" />
              <ellipse cx={spotX} cy={footY} rx={spotW + 30} ry={70} fill="black" />
            </g>
          </mask>
        </defs>
        <rect width={1080} height={1920} fill="#2a2433" />
        <rect x={-30} y={1400} width={1140} height={560} fill={SP.stage} filter="url(#torn)" />
        {[0, 1, 2, 3, 4, 5, 6].map((k) => <rect key={k} x={-20} y={1440 + k * 70} width={1120} height={6} fill={SP.stageHi} />)}
        {/* back curtain folds */}
        {[0, 1, 2, 3, 4, 5].map((k) => <rect key={k} x={k * 190 + 20} y={0} width={90} height={1400} fill="#3a2f40" />)}
        {/* the light itself, a soft cone and a pool */}
        <path d={`M${spotX - 40} 0 L ${spotX + spotW} ${footY} L ${spotX - spotW} ${footY} Z`} fill={light} opacity={0.16 + 0.08 * warm} />
        <ellipse cx={spotX} cy={footY} rx={spotW + 10} ry={56} fill={light} opacity={0.38 + 0.1 * warm} />
        {/* the cast, leaning into the light from both sides (turn only) */}
        {cast > 0.01 && (
          <g>
            {[[110, -1, CP.green, CP.hair2, "long", 3], [250, -1, CP.rust, CP.hair, "short", 7], [830, 1, CP.pink, CP.hair, "curly", 11], [970, 1, CP.teal, CP.hair2, "bun", 5]].map(([cx, side, col, hair, hs, seed], k) => (
              <g key={k} transform={`translate(${(side as number) * 160 * (1 - cast)} 0) rotate(${-(side as number) * 12 * cast} ${cx} 1500)`}>
                <CPerson x={cx as number} y={1500} s={1.0} dress={CP.ink} top={col as string} hair={hair as string} hairStyle={hs as "long"} outfit={k % 2 ? "trousers" : "dress"}
                  skin={[CP.skin, CP.skin2, CP.skin3, CP.skin][k]} arms={k === 1 ? "wave" : "down"} seed={seed as number} />
              </g>
            ))}
          </g>
        )}
        {/* Milo */}
        <g transform={`translate(0 ${miloDrop - miloLift}) rotate(${miloRot} ${miloX} ${footY - 330})`}>
          <CMilo x={miloX} y={footY} s={s0} panic={panic} talk={talk} tote={false} />
          {wrap > 0.02 && (
            <g transform={`translate(${miloX} ${footY}) scale(${s0})`} filter="url(#tornS)">
              <path d={`M-80 -150 q80 ${-30 * wrap} 160 0 l0 34 q-80 -30 -160 0 z`} fill={CP.mustard} opacity={wrap} />
              <path d={`M-80 -80 q80 ${-30 * wrap} 160 0 l0 30 q-80 -30 -160 0 z`} fill={CP.mustard} opacity={Math.max(0, wrap * 2 - 1)} />
            </g>
          )}
          {tache > 0 && (
            <g transform={`translate(${miloX} ${footY + 700 * tacheFall * tacheFall}) scale(${s0}) rotate(${200 * tacheFall} 0 -472)`} filter="url(#tornS)">
              <path d="M-52 -466 q26 -26 52 -6 q26 -20 52 6 q-26 14 -52 -2 q-26 16 -52 2 z" fill={SP.tache} />
            </g>
          )}
          {snack > 0.02 && (
            <g transform={`translate(${miloX + 150 - 40 * snack} ${footY - 430 - 40 * snack}) rotate(${20 - 20 * snack})`} filter="url(#tornS)" opacity={Math.min(1, snack * 2)}>
              <circle r={34} fill={SP.snack} /><circle r={12} fill={SP.stage} />
              {[0, 1, 2, 3, 4].map((k) => <rect key={k} x={-22 + k * 10} y={-24 + (k % 2) * 8} width={7} height={3} fill={k % 2 ? CP.pink : CP.cream} />)}
            </g>
          )}
        </g>
        {notes}
        {/* everything outside the light goes dark */}
        <rect width={1080} height={1920} fill={SP.black} opacity={dark} mask={`url(#${mid})`} />
      </svg>
      {s.label && (
        <svg viewBox="0 0 1080 1920" style={{ position: "absolute", inset: 0 }}>
          <CNote text={s.label} x={540} y={420} rot={-3} size={74} at={3} />
        </svg>
      )}
      {s.beat === "sing" && <CHook lines={s.hook ?? [s.line]} red={s.red} y={300} size={96} />}
    </AbsoluteFill>
  );
};

// ---------- carol: types of actors in every Christmas Carol cast, collage (2026-12-19, "Types of actors in every Christmas Carol cast.") ----------
type Carol = { type: "carol"; beat: "hook" | "scrooge" | "tim" | "hats" | "snow"; seconds: number; line: string; accent?: string; in?: StoryTransition;
  hook?: string[]; red?: number[] };
const CA = { wall: "#24223b", house1: "#3b3658", house2: "#4a3a52", house3: "#33405a", roof: "#1c1a2c", win: "#ffd98a", floor: "#4a3324", floorHi: "#5c4130",
  snow: "#fbf7ee", gown: "#efe6d2", cap: "#a8321e", grey: "#ece6da", hat: "#16141c", beard: "#6b4a2c", flame: "#ffb43a", shawl: "#9d4f7a", apron: "#f6f1e4" };
/** The painted street, the lamp post, the floor and the footlights: the Christmas Carol set. */
const CarolSet: React.FC<{ f: number; snowRate?: number }> = ({ f, snowRate = 1 }) => (
  <g>
    <rect width={1080} height={1920} fill={CA.wall} />
    <circle cx={880} cy={690} r={70} fill={CP.cream} opacity={0.9} filter="url(#torn)" />
    {[[0, 230, 560, CA.house1], [210, 250, 640, CA.house2], [440, 220, 590, CA.house3], [640, 230, 660, CA.house1], [850, 260, 600, CA.house2]].map(([x, w, h, col], k) => (
      <g key={k} filter="url(#torn)">
        <rect x={x as number} y={1400 - (h as number)} width={w as number} height={h as number} fill={col as string} />
        <path d={`M${(x as number) - 10} ${1400 - (h as number)} L ${(x as number) + (w as number) / 2} ${1400 - (h as number) - 110} L ${(x as number) + (w as number) + 10} ${1400 - (h as number)} Z`} fill={CA.roof} />
        {[0, 1].map((r) => [0, 1].map((c) => (
          <rect key={`${r}${c}`} x={(x as number) + 40 + c * ((w as number) - 130)} y={1400 - (h as number) + 90 + r * 170} width={50} height={70} fill={CA.win} opacity={(k + r + c) % 3 === 0 ? 0.35 : 0.85} />
        )))}
      </g>
    ))}
    {/* lamp post */}
    <g filter="url(#torn)">
      <rect x={96} y={790} width={22} height={620} fill={CP.ink} />
      <rect x={70} y={730} width={74} height={70} fill={CP.ink} />
      <rect x={80} y={740} width={54} height={50} fill={CA.win} />
    </g>
    <circle cx={107} cy={765} r={90} fill={CA.win} opacity={0.12} />
    {/* the stage floor and the footlights */}
    <rect x={-30} y={1400} width={1140} height={560} fill={CA.floor} filter="url(#torn)" />
    {[0, 1, 2, 3, 4, 5, 6].map((k) => <rect key={k} x={-20} y={1440 + k * 70} width={1120} height={6} fill={CA.floorHi} />)}
    {/* paper snow */}
    {Array.from({ length: 46 }).map((_, k) => {
      const x = (k * 197 + 40) % 1080 + 18 * Math.sin((f + k * 11) / 16);
      const y = ((k * 331 + f * (2.4 + (k % 3)) * snowRate) % 1560) - 60;
      return <circle key={k} cx={x} cy={y} r={5 + (k % 4) * 2.5} fill={CA.snow} opacity={0.85} />;
    })}
  </g>
);
/** Scrooge in his nightgown and nightcap, with his candle. flame 1..0 (0 = out). */
const CScrooge: React.FC<{ x: number; y: number; s: number; talk?: number; lean?: number; flame?: number }> = ({ x, y, s, talk = 0, lean = 0, flame = 1 }) => {
  const f = useCurrentFrame();
  return (
    <g transform={`rotate(${lean} ${x} ${y})`}>
      <CPerson x={x} y={y} s={s} dress={CA.gown} top={CA.gown} hair={CA.grey} hairStyle="short" outfit="dress" skin={CP.skin} arms="down" talk={talk} seed={4} />
      <g transform={`translate(${x} ${y}) scale(${s})`} filter="url(#tornS)">
        {/* the nightcap, drooping, with a bobble */}
        <path d="M-66 -456 q60 -90 132 -6 q40 40 70 120 l-20 8 q-40 -70 -80 -86 q-50 -14 -102 -36 z" fill={CA.cap} />
        <circle cx={130} cy={-334} r={18} fill={CA.snow} />
        {/* the candle in a holder, held out front */}
        <rect x={-150} y={-262} width={70} height={14} rx={6} fill={CP.mustard} />
        <rect x={-126} y={-330} width={22} height={70} fill={CA.snow} />
        {flame > 0.02 && <path d={`M-115 -332 q${-14 * flame} ${-26 * flame} 0 ${-52 * flame} q${14 * flame} ${26 * flame} 0 ${52 * flame} z`} fill={CA.flame} transform={`rotate(${6 * Math.sin(f / 3)} -115 -332)`} />}
        {flame < 0.3 && <path d="M-115 -340 q-16 -30 6 -56 q20 -26 -2 -60" stroke="#8b8794" strokeWidth={6} fill="none" opacity={0.7 * (1 - flame / 0.3)} />}
      </g>
      {flame > 0.02 && <circle cx={x - 115 * s} cy={y - 360 * s} r={70 * flame} fill={CA.flame} opacity={0.18} />}
    </g>
  );
};
/** A top hat sat on a head whose crown is at (x, y). */
const CTopHat: React.FC<{ x: number; y: number; s?: number; rot?: number }> = ({ x, y, s = 1, rot = 0 }) => (
  <g transform={`translate(${x} ${y}) rotate(${rot}) scale(${s})`} filter="url(#tornS)">
    <rect x={-92} y={-18} width={184} height={22} rx={8} fill={CA.hat} />
    <rect x={-60} y={-150} width={120} height={136} fill={CA.hat} />
    <rect x={-60} y={-46} width={120} height={18} fill={CP.rust} />
  </g>
);
const CarolScene: React.FC<{ s: Carol }> = ({ s }) => {
  const f = useCurrentFrame();
  const o = s.beat === "hook" ? PREROLL : 0;
  const lf = f - o;
  const dur = Math.max(1, Math.round(s.seconds * FPS));
  const footY = 1470;
  let body: React.ReactNode = null;
  let snowRate = 1;
  if (s.beat === "hook") {
    // the whole cast takes the stage for the bow, under the snow
    const bow = Math.max(0, Math.sin(Math.PI * Math.min(1, Math.max(0, lf - 10) / 30)));
    body = (
      <g>
        <CScrooge x={250} y={footY} s={1.05} lean={-10 * bow} />
        <g transform={`rotate(${14 * bow} 840 ${footY})`}>
          <CPerson x={850} y={footY - 330} s={1.0} dress={CP.ink} top={CP.green} hair={CP.hair2} hairStyle="short" outfit="trousers" skin={CP.skin2} arms="wave" seed={9} />
          <CPerson x={840} y={footY} s={0.95} dress={CP.ink} top={CP.rust} hair={CP.hair} hairStyle="short" outfit="trousers" skin={CP.skin} arms="down" seed={2} />
        </g>
        <g transform={`rotate(${12 * bow} 540 ${footY})`}>
          <CMilo x={540} y={footY} s={1.0} tote={false} talk={0} />
          <CTopHat x={540} y={footY - 572} s={0.85} rot={-6} />
        </g>
      </g>
    );
  } else if (s.beat === "scrooge") {
    // nine years in the part: he starts, sails along, freezes, looks to the wings; the candle gutters out
    const frz = cease(lf, dur * 0.42, dur * 0.52);
    const talk = frz < 0.5 ? 0.6 + 0.4 * Math.sin(lf / 2.2) : 0;
    const flame = 1 - cease(lf, dur * 0.6, dur * 0.85);
    const prompt = cease(lf, dur * 0.55, dur * 0.72);
    body = (
      <g>
        <CScrooge x={500} y={footY} s={1.45} talk={talk} lean={8 * frz} flame={flame} />
        {/* the prompt script slides in from the wings, on a stage manager's arm */}
        <g transform={`translate(${380 * (1 - prompt)} 0)`} filter="url(#torn)">
          <rect x={860} y={930} width={260} height={46} rx={20} fill={CP.ink} />
          <circle cx={862} cy={953} r={28} fill={CP.skin3} />
          <rect x={760} y={880} width={110} height={140} fill={CP.white} transform="rotate(-8 815 950)" />
          {[0, 1, 2, 3].map((k) => <rect key={k} x={778} y={906 + k * 26} width={70 - (k % 2) * 20} height={6} fill="#b9b2a4" transform="rotate(-8 815 950)" />)}
        </g>
      </g>
    );
  } else if (s.beat === "tim") {
    // Tiny Tim is twenty three, with a beard; Bob Cratchit's knees give way under him
    const sink = cease(lf, dur * 0.15, dur * 0.8);
    const wob = 4 * Math.sin(lf / 2.0) * sink;
    const sq = 1 - 0.16 * sink;
    const shoulder = footY - 330 * 1.05 * sq;
    body = (
      <g transform={`rotate(${wob} 540 ${footY})`}>
        {/* Tim on Bob's shoulders, behind Bob's head */}
        <g transform={`translate(0 ${shoulder - (footY - 330 * 1.05)})`}>
          <CPerson x={540} y={footY - 330 * 1.05 + 40} s={1.2} dress={CP.ink} top={CP.green} hair={CP.hair2} hairStyle="short" outfit="trousers" skin={CP.skin2} arms="wave" seed={9} />
          <g transform={`translate(540 ${footY - 330 * 1.05 + 40}) scale(1.2)`} filter="url(#tornS)">
            {/* the beard of a grown man */}
            <path d="M-62 -414 q0 70 62 92 q62 -22 62 -92 q-20 34 -62 34 q-42 0 -62 -34 z" fill={CA.beard} />
            {/* a tiny flat cap and a tiny crutch */}
            <path d="M-60 -470 q60 -44 120 0 l14 10 l-130 0 z" fill={CA.roof} />
            <g transform={`rotate(${-20 + 18 * Math.sin(lf / 5)} 90 -300)`}>
              <rect x={86} y={-300} width={8} height={130} fill={CP.kraft} />
              <rect x={70} y={-300} width={40} height={8} fill={CP.kraft} />
            </g>
          </g>
        </g>
        <g transform={`translate(0 ${footY * (1 - sq)}) scale(1 ${sq})`}>
          <CPerson x={540} y={footY} s={1.05} dress={CP.ink} top={CP.rust} hair={CP.hair} hairStyle="short" outfit="trousers" skin={CP.skin} arms="hip" talk={0} seed={2} />
        </g>
      </g>
    );
  } else if (s.beat === "hats") {
    // one hat, six Victorians: on, off, swap, faster every time
    const swaps = [0.08, 0.3, 0.47, 0.6, 0.7, 0.78, 0.84, 0.89, 0.93, 0.96];
    let n = 0; for (const t of swaps) if (lf > t * dur) n++;
    const last = n > 0 ? swaps[n - 1] * dur : 0;
    const lift = n > 0 ? Math.max(0, 1 - (lf - last) / 5) : 0;
    const side = n % 2 ? 1 : -1;
    const x = 540 + side * 150;
    const prop = n % 6;
    body = (
      <g>
        <g transform={`translate(${x} 0)`}>
          <CMilo x={0} y={footY} s={1.2} tote={false} flip={side > 0} panic={Math.min(0.9, n * 0.1)} talk={0} />
          <g transform={`translate(0 ${footY}) scale(1.2)`} filter="url(#tornS)">
            {prop === 1 && <path d="M-52 -466 q26 -26 52 -6 q26 -20 52 6 q-26 14 -52 -2 q-26 16 -52 2 z" fill={CP.hair} />}
            {prop === 2 && <path d="M-110 -420 l220 0 l-110 190 z" fill={CA.shawl} />}
            {prop === 3 && <rect x={-80} y={-330} width={160} height={150} fill={CA.apron} />}
            {prop === 4 && <g fill="none" stroke={CP.hair} strokeWidth={6}><circle cx={-30} cy={-498} r={24} /><circle cx={30} cy={-498} r={24} /><path d="M-6 -498 h12" /></g>}
            {prop === 5 && <path d="M-60 -440 q0 40 -30 70 l30 -10 q40 20 80 0 l30 10 q-30 -30 -30 -70 z" fill={CA.snow} />}
          </g>
          <CTopHat x={0} y={footY - 600 * 1.2 / 1.0 + 30 - 130 * lift} s={1.0} rot={side * 8 + 40 * lift * side} />
        </g>
      </g>
    );
  } else {
    // the snow bag: he looks up, the sack tips, and the whole winter lands on him; the hat lands on top
    const look = cease(lf, 0, dur * 0.2);
    const tip = cease(lf, dur * 0.18, dur * 0.32);
    const pour = Math.max(0, Math.min(1, (lf - dur * 0.28) / (dur * 0.45)));
    const hatK = cease(lf, dur * 0.7, dur * 0.88);
    snowRate = 1 + 2 * pour;
    const moundH = 760 * pour;
    body = (
      <g>
        <CMilo x={540} y={footY} s={1.2} tote={false} panic={0.3 + 0.7 * look} talk={look > 0.5 && pour < 0.5 ? 0.9 : 0} />
        {/* the sack on its rope */}
        <g transform={`rotate(${120 * tip} 540 250)`} filter="url(#torn)">
          <rect x={536} y={0} width={8} height={250} fill={CP.kraft} />
          <path d="M440 250 q100 -40 200 0 l20 190 q-120 40 -240 0 z" fill={CP.kraft} />
        </g>
        {/* the pour: a column of paper snow */}
        {pour > 0 && pour < 1 && <rect x={470} y={300} width={140} height={1150} fill={CA.snow} opacity={0.75 * (1 - pour * 0.6)} filter="url(#torn)" />}
        {/* the drift that buries him */}
        <path d={`M140 ${footY + 10} q120 ${-moundH * 0.7} 400 ${-moundH} q280 ${moundH * 0.3} 400 ${moundH} z`} fill={CA.snow} filter="url(#torn)" />
        {/* the scarf tail still poking out, and the hat landing on top */}
        {pour > 0.85 && <rect x={600} y={footY - 140} width={40} height={130} fill={CP.mustard} transform={`rotate(24 620 ${footY - 80})`} filter="url(#tornS)" />}
        {hatK > 0.01 && <CTopHat x={540} y={footY - moundH - 900 * (1 - hatK) + 10} s={1.0} rot={-12 + 380 * (1 - hatK)} />}
      </g>
    );
  }
  return (
    <AbsoluteFill>
      {s.beat === "scrooge" && <Sfx name="pop" at={Math.round(dur * 0.84)} vol={0.35} />}
      {s.beat === "tim" && <Sfx name="punch" at={Math.round(dur * 0.78)} vol={0.5} />}
      {s.beat === "hats" && <Sfx name="pop" at={Math.round(dur * 0.47)} vol={0.3} />}
      {s.beat === "snow" && <Sfx name="punch" at={Math.round(dur * 0.72)} vol={0.55} />}
      <svg viewBox="0 0 1080 1920" style={{ position: "absolute", inset: 0 }}>
        <CarolSet f={f} snowRate={snowRate} />
        <g transform={s.beat === "hook" ? undefined : `translate(540 ${footY}) scale(1.18) translate(-540 ${-footY})`}>{body}</g>
      </svg>
      {s.beat === "hook" && <CHook lines={s.hook ?? [s.line]} red={s.red} y={300} size={96} />}
    </AbsoluteFill>
  );
};

// ---------- places: every place actors run lines, ranked, collage (2026-12-20, "Every place actors run lines, ranked.") ----------
/** A tier list told as three drawn beats that get worse (sixteen bars design). "hook": the empty S to F board, Milo slaps a
 *  picture card (a rubber duck) into S. "shower": he performs to a rubber duck in the steam, S lands. "bus": he mouths the
 *  whole speech, the bus fills up and everyone squeezes away from the empty seat next to him, B lands. "date": the big
 *  speech slips out at dinner, his date leaves, his arm yanks the tablecloth and everything flies, F lands. The tier
 *  letters are the only text after the hook; the cards are pictures, never words. */
type Places = { type: "places"; beat: "hook" | "shower" | "bus" | "date"; seconds: number; line: string; accent?: string; in?: StoryTransition;
  hook?: string[]; red?: number[] };
const PL = { tile: "#bcd6d6", tileLine: "#a2c2c3", curtain: "#e98aa0", curtainDk: "#c96d85", rail: "#8b8f94", steam: "#fbf7ee", duck: "#f2c230", beak: "#e0782a",
  busWall: "#2b3550", busWin: "#9fc3d6", seat: "#b5532e", seatDk: "#8e3f22", pole: "#c9c3b4",
  rest: "#5a1f26", restDk: "#3f151b", cloth: "#fbf7ee", plate: "#e9e3d6", wood: "#6a4128", bulb: "#ffd98a", flame: "#ffb43a" };
/** A picture card (no words): a duck, a bus, a plate, centred on (0, 0). */
const PCard: React.FC<{ kind: "duck" | "bus" | "plate"; w?: number; h?: number }> = ({ kind, w = 200, h = 82 }) => (
  <g>
    <rect x={-w / 2} y={-h / 2} width={w} height={h} fill={CP.cream} filter="url(#torn)" />
    {kind === "duck" && <g transform="scale(0.55)"><ellipse cx={0} cy={18} rx={58} ry={34} fill={PL.duck} /><circle cx={26} cy={-24} r={28} fill={PL.duck} /><path d="M50 -26 l30 6 l-30 8 z" fill={PL.beak} /><circle cx={32} cy={-32} r={5} fill={CP.ink} /></g>}
    {kind === "bus" && <g transform="scale(0.55)"><rect x={-70} y={-48} width={140} height={90} rx={14} fill={CP.red} /><rect x={-56} y={-36} width={112} height={34} fill={PL.busWin} /><circle cx={-40} cy={48} r={14} fill={CP.ink} /><circle cx={40} cy={48} r={14} fill={CP.ink} /></g>}
    {kind === "plate" && <g transform="scale(0.55)"><circle cx={0} cy={0} r={52} fill={PL.plate} stroke={CP.ink} strokeWidth={4} /><circle cx={0} cy={0} r={30} fill={CP.white} /><rect x={-84} y={-44} width={8} height={88} fill={CP.ink} /><rect x={76} y={-44} width={8} height={88} fill={CP.ink} /></g>}
  </g>
);
/** One tier letter slapped onto the scene at frame `at`: lands big, shakes, settles. */
const PStamp: React.FC<{ tier: string; at: number; x?: number; y?: number; size?: number }> = ({ tier, at, x = 790, y = 560, size = 210 }) => {
  const f = useCurrentFrame();
  if (f < at - 4) return null;
  const t = Math.min(1, Math.max(0, (f - (at - 4)) / 4)), e = t * t;
  const sc = 2.4 - 1.4 * e, wob = f >= at ? Math.sin((f - at) / 1.5) * Math.max(0, 6 - (f - at)) * 1.4 : 0;
  return (
    <g transform={`translate(${x} ${y}) rotate(${-8 + wob}) scale(${sc})`} opacity={Math.min(1, t * 2.5)}>
      <rect x={-size / 2 - 8} y={-size / 2 + 10} width={size + 16} height={size} fill="rgba(0,0,0,0.25)" filter="url(#torn)" />
      <rect x={-size / 2} y={-size / 2} width={size} height={size} fill={TCOL[tier]} filter="url(#torn)" />
      <text x={0} y={size * 0.22} textAnchor="middle" fontFamily="ArchivoBlack" fontSize={size * 0.66} fill={CP.cream}>{tier}</text>
    </g>
  );
};
const PlacesScene: React.FC<{ s: Places }> = ({ s }) => {
  const f = useCurrentFrame();
  const o = s.beat === "hook" ? PREROLL : 0;
  const lf = f - o;
  const dur = Math.max(1, Math.round(s.seconds * FPS));
  const footY = 1500;
  const stampAt = Math.round(dur * 0.72);
  let back: React.ReactNode = null, body: React.ReactNode = null, front: React.ReactNode = null;
  if (s.beat === "hook") {
    // the empty board; Milo slaps the rubber duck card into S
    const BX = 300, BY = 760, RH = 110, LW = 112, cw = 236;
    const slap = cease(lf, 18, 30);
    const cx = BX + LW + 30 + cw / 2, cy = BY + RH / 2;
    back = <CollageBg wall={CP.tealDeep} floor={CP.rust} floorY={1400} />;
    body = (
      <g>
        <TBoard x={BX} y={BY} w={620} rowH={RH} placed={[]} glow={PREROLL + 30} />
        <g transform={`translate(${cx + (1 - slap) * -330} ${cy + (1 - slap) * 640}) rotate(${-4 + (1 - slap) * -18}) scale(${1 + (1 - slap) * 0.4})`}><PCard kind="duck" w={cw - 20} h={RH - 30} /></g>
        <CMilo x={170} y={footY + 40} s={0.8} tote={false} talk={0} panic={0.1} />
      </g>
    );
  } else if (s.beat === "shower") {
    // steam rises, he performs to the rubber duck, the duck finally turns to look at him
    const steam = Math.min(1, lf / (dur * 0.8));
    const duckTurn = lf > dur * 0.55;
    back = (
      <g>
        <rect width={1080} height={1920} fill={PL.tile} />
        {Array.from({ length: 12 }).map((_, k) => <rect key={`h${k}`} x={0} y={k * 160} width={1080} height={5} fill={PL.tileLine} />)}
        {Array.from({ length: 8 }).map((_, k) => <rect key={`v${k}`} x={k * 160} y={0} width={5} height={1920} fill={PL.tileLine} />)}
        {/* the shower head and the water */}
        <g filter="url(#tornS)"><rect x={250} y={560} width={16} height={140} fill={PL.rail} /><path d="M200 700 h120 l-20 40 h-80 z" fill={PL.rail} /></g>
        {Array.from({ length: 14 }).map((_, k) => { const y = 760 + ((k * 97 + f * 22) % 520); return <rect key={k} x={215 + (k % 5) * 20} y={y} width={5} height={34} rx={2} fill={CP.white} opacity={0.7} />; })}
      </g>
    );
    body = <CMilo x={430} y={footY - 70} s={1.12} tote={false} talk={lf < dur * 0.68 ? 0.55 + 0.45 * Math.abs(Math.sin(lf / 2.2)) : 0} panic={0.05} />;
    front = (
      <g>
        {/* the curtain on its rail, the ledge, the duck */}
        <rect x={60} y={1020} width={960} height={12} fill={PL.rail} />
        <path d={`M80 1030 ${Array.from({ length: 9 }).map((_, k) => `q50 ${30 + 10 * Math.sin((f + k * 7) / 8)} 100 0`).join(" ")} L 980 1560 L 80 1560 z`} fill={PL.curtain} filter="url(#torn)" />
        {[0, 1, 2, 3, 4, 5, 6, 7].map((k) => <rect key={k} x={140 + k * 110} y={1060} width={14} height={480} fill={PL.curtainDk} opacity={0.55} />)}
        <rect x={700} y={968} width={300} height={22} fill={CP.white} filter="url(#tornS)" />
        <g transform={`translate(850 930) scale(${duckTurn ? -1 : 1} 1)`} filter="url(#tornS)">
          <ellipse cx={0} cy={18} rx={58} ry={34} fill={PL.duck} /><circle cx={26} cy={-24} r={28} fill={PL.duck} /><path d="M50 -26 l30 6 l-30 8 z" fill={PL.beak} /><circle cx={32} cy={-32} r={5} fill={CP.ink} />
        </g>
        {/* the steam, thicker every second */}
        {Array.from({ length: 16 }).map((_, k) => { const y = 1200 - ((k * 131 + f * 3) % 900); return <circle key={k} cx={120 + (k * 173) % 860 + 30 * Math.sin((f + k * 9) / 18)} cy={y} r={70 + (k % 4) * 22} fill={PL.steam} opacity={(Math.abs(120 + (k * 173) % 860 - 430) < 170 && y < 1100 ? 0.04 : 0.1) + 0.22 * steam} />; })}
        <PStamp tier="S" at={stampAt} />
      </g>
    );
  } else if (s.beat === "bus") {
    // he mouths the whole speech; the bus fills; everyone squeezes away from the empty seat next to him
    const wave1 = cease(lf, dur * 0.1, dur * 0.22), wave2 = cease(lf, dur * 0.32, dur * 0.44), wave3 = cease(lf, dur * 0.5, dur * 0.62);
    const scroll = (f * 18) % 400;
    back = (
      <g>
        <rect width={1080} height={1920} fill={PL.busWall} />
        {[0, 1, 2].map((k) => <rect key={k} x={40 + k * 350} y={560} width={300} height={360} fill={PL.busWin} filter="url(#tornS)" />)}
        {[0, 1, 2, 3, 4].map((k) => <rect key={k} x={((k * 400 - scroll + 2000) % 2000) - 400} y={720} width={180} height={10} fill={CP.white} opacity={0.6} />)}
        <rect x={-20} y={1440} width={1120} height={500} fill="#3b3a44" filter="url(#torn)" />
        <rect x={0} y={460} width={1080} height={14} fill={PL.pole} />
      </g>
    );
    const ppl = [
      { x: 110, w: wave1, top: CP.green, hair: CP.hair2, st: "bun" as const, skin: CP.skin2, sd: 3, from: -1 },
      { x: 960, w: wave1, top: CP.mustard, hair: CP.hair, st: "short" as const, skin: CP.skin3, sd: 5, from: 1 },
      { x: 220, w: wave2, top: CP.pink, hair: CP.hair, st: "curly" as const, skin: CP.skin, sd: 7, from: -1 },
      { x: 860, w: wave2, top: CP.navy, hair: CP.hair2, st: "long" as const, skin: CP.skin, sd: 9, from: 1 },
      { x: 60, w: wave3, top: CP.red, hair: CP.hair2, st: "short" as const, skin: CP.skin3, sd: 11, from: -1 },
      { x: 1010, w: wave3, top: CP.white, hair: CP.hair, st: "bun" as const, skin: CP.skin2, sd: 13, from: 1 },
    ];
    body = (
      <g>
        {ppl.map((p, k) => p.w > 0.01 && (
          <g key={k} transform={`translate(${p.from * 420 * (1 - p.w)} 0) rotate(${p.from * 6 * p.w} ${p.x} ${footY})`}>
            <CPerson x={p.x} y={footY + 40} s={0.95} top={p.top} dress={CP.ink} outfit="trousers" hair={p.hair} hairStyle={p.st} skin={p.skin} arms="down" seed={p.sd} />
          </g>
        ))}
        {/* the seats: Milo on the left one, the empty one beside him */}
        <CMilo x={430} y={footY - 60} s={0.95} tote={false} talk={0.6 + 0.4 * Math.abs(Math.sin(lf / 2.0))} panic={0.1} />
        <g filter="url(#torn)">
          <rect x={300} y={1180} width={240} height={330} fill={PL.seat} />
          <rect x={560} y={1180} width={240} height={330} fill={PL.seat} />
          <rect x={290} y={1460} width={520} height={60} fill={PL.seatDk} />
        </g>
        <rect x={580} y={1200} width={200} height={240} fill={CP.white} opacity={0.08 + 0.1 * Math.abs(Math.sin(f / 6)) * wave3} />
      </g>
    );
    front = <PStamp tier="B" at={stampAt} />;
  } else {
    // dinner: the big speech slips out, she leaves, his arm yanks the tablecloth, everything flies
    const stand = cease(lf, dur * 0.05, dur * 0.18);
    const leave = cease(lf, dur * 0.22, dur * 0.45);
    const yank = cease(lf, dur * 0.5, dur * 0.6);
    const fly = Math.max(0, Math.min(1, (lf - dur * 0.55) / (dur * 0.3)));
    back = (
      <g>
        <rect width={1080} height={1920} fill={PL.rest} />
        <rect x={0} y={0} width={1080} height={180} fill={PL.restDk} />
        {Array.from({ length: 11 }).map((_, k) => <circle key={k} cx={40 + k * 100} cy={470 + 40 * Math.sin(k * 0.9)} r={14} fill={PL.bulb} opacity={0.75 + 0.25 * Math.sin((f + k * 5) / 6)} />)}
        <path d="M0 470 q100 60 200 0 q100 -60 200 0 q100 60 200 0 q100 -60 200 0 q100 60 200 0" stroke={CP.ink} strokeWidth={4} fill="none" />
        <rect x={-20} y={1440} width={1120} height={500} fill={PL.wood} filter="url(#torn)" />
      </g>
    );
    const plateY = (k: number) => 1180 - 760 * Math.sin(Math.PI * Math.min(1, fly) * 0.9) * (1 - 0.2 * k) + 1200 * fly * fly * 0.3;
    body = (
      <g>
        {/* her chair and her, sliding away to the right */}
        <g transform={`translate(${520 * leave} 0)`}>
          <rect x={760} y={1060} width={30} height={420} fill={PL.wood} filter="url(#tornS)" />
          <CPerson x={820} y={footY - 20} s={0.95} dress={CP.navy} top={CP.navy} hair={CP.hair2} hairStyle="long" skin={CP.skin} arms={leave > 0.1 ? "down" : "hip"} seed={6} />
        </g>
        <g transform={`translate(0 ${-60 * stand})`}>
          <CMilo x={260} y={footY + 20} s={1.0} tote={false} panic={0.15 + 0.7 * yank} talk={yank < 0.5 ? 0.6 + 0.4 * Math.abs(Math.sin(lf / 2.0)) : 0} flip />
        </g>
        {/* the table, the cloth that gets yanked, the plates and the candle */}
        <rect x={360} y={1220} width={360} height={30} fill={PL.wood} filter="url(#tornS)" />
        <rect x={420} y={1240} width={24} height={250} fill={PL.wood} /><rect x={636} y={1240} width={24} height={250} fill={PL.wood} />
        <g transform={`translate(${-560 * yank} ${-40 * Math.sin(Math.PI * yank)}) rotate(${-30 * yank} 540 1220)`}>
          <path d="M340 1200 h400 l20 130 q-220 30 -440 0 z" fill={PL.cloth} filter="url(#torn)" />
        </g>
        {[0, 1].map((k) => (
          <g key={k} transform={`translate(${(k ? 610 : 470) + (k ? 240 : -200) * fly} ${fly > 0 ? plateY(k) : 1180}) rotate(${fly * (k ? 540 : -480)})`}>
            <ellipse cx={0} cy={0} rx={58} ry={18} fill={PL.plate} stroke={CP.ink} strokeWidth={3} />
          </g>
        ))}
        <g transform={`translate(${540 + 60 * fly} ${fly > 0 ? 1150 - 900 * Math.sin(Math.PI * Math.min(1, fly) * 0.85) + 600 * fly * fly : 1150}) rotate(${fly * 300})`}>
          <rect x={-10} y={-70} width={20} height={80} fill={CP.white} />
          {fly < 0.15 && <path d="M0 -72 q-12 -22 0 -44 q12 22 0 44 z" fill={PL.flame} />}
        </g>
      </g>
    );
    front = <PStamp tier="F" at={stampAt} />;
  }
  return (
    <AbsoluteFill>
      {s.beat === "hook" && <Sfx name="pop" at={PREROLL + 30} vol={0.4} />}
      {s.beat !== "hook" && <Sfx name={s.beat === "date" ? "punch" : "pop"} at={stampAt} vol={s.beat === "date" ? 0.55 : 0.4} />}
      {s.beat === "date" && <Sfx name="whoosh" at={Math.round(dur * 0.5)} vol={0.3} />}
      <svg viewBox="0 0 1080 1920" style={{ position: "absolute", inset: 0 }}>
        {back}
        {body}
        {front}
      </svg>
      {s.beat === "hook" && <CHook lines={s.hook ?? [s.line]} red={s.red} y={300} size={96} />}
    </AbsoluteFill>
  );
};

// ---------- wrapped: an actor's year end recap, collage (2026-12-21, "Milo's Actor Wrapped 2026.") ----------
/** A year end recap told as three drawn slides that get worse (sixteen bars design). Each slide is a flat bold
 *  colour with big torn paper shapes drifting, the way a recap swipes. "hook": a purple slide, Milo pops up proud
 *  under a few confetti scraps. "top": a green slide, he holds up one page proudly and the same page multiplies
 *  behind him until the slide is wallpapered and the pile reaches his knees. "car": a pink slide, Milo in a paper car
 *  after a callback, the wipers going, tears that fill the car to his chin while his scarf floats. "trophy": an
 *  orange slide with turning rays, a giant gold trophy lowers into his arms, it is too heavy, he folds flat, and two
 *  confetti cannons bury him until only the scarf tail sticks out. No numbers and no words on screen after the
 *  hook: the captions carry the joke. */
type Wrapped = { type: "wrapped"; beat: "hook" | "top" | "car" | "trophy"; seconds: number; line: string; accent?: string; in?: StoryTransition;
  hook?: string[]; red?: number[] };
const WR = { purple: "#5b2a86", purpleLt: "#8a4fc0", green: "#2f8a4e", lime: "#c4e05a", pink: "#e2557f", pinkLt: "#f6a6bd",
  orange: "#e8692a", sun: "#f7c23a", gold: "#e9b52d", goldDk: "#b9861a", car: "#2d3e66", glass: "#bfe0ef", water: "#5fa8d8" };
/** Big torn paper shapes that drift slowly on a flat slide: the recap look. */
const WSlide: React.FC<{ bg: string; a: string; b: string }> = ({ bg, a, b }) => {
  const f = useCurrentFrame();
  return (
    <g>
      <rect width={1080} height={1920} fill={bg} />
      <circle cx={880 + 30 * Math.sin(f / 40)} cy={300 + 20 * Math.cos(f / 35)} r={330} fill={a} filter="url(#torn)" />
      <rect x={-160 + 25 * Math.cos(f / 45)} y={1180} width={620} height={620} fill={b} transform={`rotate(${18 + f * 0.15} 150 1490)`} filter="url(#torn)" />
      <circle cx={140} cy={760 + 30 * Math.sin(f / 30)} r={90} fill={b} filter="url(#tornS)" />
    </g>
  );
};
const WPage: React.FC<{ x: number; y: number; r?: number; s?: number }> = ({ x, y, r = 0, s = 1 }) => (
  <g transform={`translate(${x} ${y}) rotate(${r}) scale(${s})`}>
    <rect x={-80} y={-104} width={160} height={208} fill={CP.white} filter="url(#tornS)" />
    {[0, 1, 2, 3, 4, 5].map((k) => <rect key={k} x={-56} y={-74 + k * 26} width={k === 5 ? 60 : 112} height={7} rx={3} fill={CP.ink} opacity={0.35} />)}
  </g>
);
const WrappedScene: React.FC<{ s: Wrapped }> = ({ s }) => {
  const f = useCurrentFrame();
  const o = s.beat === "hook" ? PREROLL : 0;
  const lf = f - o;
  const dur = Math.max(1, Math.round(s.seconds * FPS));
  const footY = 1560;
  let back: React.ReactNode = null, body: React.ReactNode = null, front: React.ReactNode = null;
  let sfx: React.ReactNode = null;
  if (s.beat === "hook") {
    const up = cease(f, 6, 22);
    back = <WSlide bg={WR.purple} a={WR.purpleLt} b={CP.mustard} />;
    body = (
      <g>
        {Array.from({ length: 18 }).map((_, k) => { const t = ((f + k * 23) % 140) / 140; return <rect key={k} x={60 + (k * 137) % 960} y={700 + t * 900} width={22} height={34} fill={[CP.mustard, CP.pink, CP.white, WR.lime][k % 4]} transform={`rotate(${f * 4 + k * 40} ${71 + (k * 137) % 960} ${717 + t * 900})`} opacity={0.9} />; })}
        <CMilo x={540} y={footY + 60 + (1 - up) * 700} s={1.05} tote={false} talk={0} panic={0} />
      </g>
    );
    sfx = <Sfx name="pop" at={14} vol={0.4} />;
  } else if (s.beat === "top") {
    // the same page, again and again, until it wallpapers the slide and piles to his knees
    const n = Math.min(44, Math.floor(Math.pow(lf / (dur * 0.85), 1.6) * 44));
    const pile = cease(lf, dur * 0.45, dur * 0.95);
    back = <WSlide bg={WR.green} a={WR.lime} b={CP.teal} />;
    body = (
      <g>
        {Array.from({ length: n }).map((_, k) => {
          const x = 90 + ((k * 211) % 900), y = 560 + ((k * 337) % 900);
          const pop = Math.min(1, (lf - Math.pow(k / 44, 1 / 1.6) * dur * 0.85) / 4);
          return <WPage key={k} x={x} y={y} r={((k * 47) % 50) - 25} s={0.8 * Math.max(0, pop)} />;
        })}
        <CMilo x={540} y={footY} s={1.05} tote={false} talk={0} panic={0.25 * pile} />
        <WPage x={430} y={footY - 290} r={-8} s={1.05} />
        {/* the pile at his feet */}
        {Array.from({ length: 16 }).map((_, k) => <WPage key={`p${k}`} x={200 + ((k * 173) % 680)} y={footY + 70 - pile * (20 + (k % 4) * 45)} r={((k * 61) % 70) - 35} s={0.9} />)}
      </g>
    );
    sfx = <Sfx name="whoosh" at={Math.round(dur * 0.4)} vol={0.25} />;
  } else if (s.beat === "car") {
    // after the callback: the car, the wipers, the tears, and the car filling up to his chin
    const fill = cease(lf, dur * 0.25, dur * 0.9);
    const wipe = Math.sin(lf / 5) * 38;
    const waterY = 1500 - fill * 390;
    back = <WSlide bg={WR.pink} a={WR.pinkLt} b={CP.navy} />;
    body = (
      <g>
        {/* the car body and the windscreen */}
        <g filter="url(#torn)">
          <path d="M110 900 q40 -170 200 -190 h460 q160 20 200 190 v640 h-860 z" fill={WR.car} />
          <rect x={170} y={760} width={740} height={420} rx={30} fill={WR.glass} />
        </g>
        <clipPath id="wrWin"><rect x={170} y={760} width={740} height={420} rx={30} /></clipPath>
        <g clipPath="url(#wrWin)">
          <CMilo x={540} y={1590} s={1.0} tote={false} talk={0} panic={0.3} />
          {/* tears */}
          {Array.from({ length: 8 }).map((_, k) => { const t = ((lf + k * 9) % 36) / 36; const side = k % 2 ? 1 : -1; return <ellipse key={k} cx={540 + side * (34 + t * 26)} cy={1070 + t * 160} rx={8} ry={13} fill={WR.water} opacity={1 - t * 0.4} />; })}
          {/* the water rising inside, the scarf tail floating on it */}
          <rect x={150} y={waterY} width={780} height={500} fill={WR.water} opacity={0.75} />
          <path d={`M150 ${waterY} ${Array.from({ length: 8 }).map((_, k) => `q50 ${12 * Math.sin((f + k * 6) / 5)} 100 0`).join(" ")}`} stroke={CP.white} strokeWidth={6} fill="none" opacity={0.8} />
          {fill > 0.5 && <rect x={600} y={waterY - 14} width={150} height={30} fill={CP.mustard} transform={`rotate(${4 * Math.sin(f / 6)} 670 ${waterY})`} filter="url(#tornS)" />}
          {/* rain on the glass */}
          {Array.from({ length: 22 }).map((_, k) => { const y = 760 + ((k * 89 + f * 20) % 440); return <rect key={k} x={190 + (k * 131) % 700} y={y} width={4} height={26} rx={2} fill={CP.white} opacity={0.55} />; })}
        </g>
        {/* the wipers */}
        <g filter="url(#tornS)">
          <rect x={300} y={1150} width={14} height={300} fill={CP.ink} transform={`rotate(${-60 + wipe} 307 1170)`} />
          <rect x={700} y={1150} width={14} height={300} fill={CP.ink} transform={`rotate(${-60 + wipe} 707 1170)`} />
        </g>
        <rect x={110} y={1180} width={860} height={60} fill={CP.ink} filter="url(#tornS)" />
        {[290, 790].map((cx, k) => <g key={k} filter="url(#torn)"><circle cx={cx} cy={1560} r={92} fill={CP.ink} /><circle cx={cx} cy={1560} r={38} fill={CP.kraft} /></g>)}
      </g>
    );
    sfx = <Sfx name="whoosh" at={Math.round(dur * 0.3)} vol={0.2} />;
  } else {
    // the top one percent: the trophy lowers into his arms, flattens him, and the confetti buries him
    const lower = cease(lf, 2, dur * 0.3);
    const squash = cease(lf, dur * 0.38, dur * 0.48);
    const boom = Math.max(0, (lf - dur * 0.5) / (dur * 0.3));
    const cy = footY - 800 + squash * 560;
    back = (
      <g>
        <rect width={1080} height={1920} fill={WR.orange} />
        {Array.from({ length: 12 }).map((_, k) => <path key={k} d="M540 1000 L 440 -400 L 640 -400 z" fill={WR.sun} opacity={0.35} transform={`rotate(${k * 30 + f * 0.6} 540 1000)`} />)}
        <rect x={-20} y={footY - 10} width={1120} height={420} fill={CP.rust} filter="url(#torn)" />
      </g>
    );
    body = (
      <g>
        <g transform={`translate(540 ${footY}) scale(${1 + squash * 0.35} ${1 - squash * 0.62}) translate(-540 ${-footY})`}>
          <CMilo x={540} y={footY} s={1.05} tote={false} talk={0} panic={0.2 + 0.8 * squash} />
        </g>
        {/* the trophy */}
        <g transform={`translate(540 ${cy - (1 - lower) * 1400}) rotate(${squash * -6}) scale(0.8)`} filter="url(#torn)">
          <path d="M-190 -330 h380 q0 260 -190 300 q-190 -40 -190 -300 z" fill={WR.gold} />
          <path d="M-190 -290 q-110 0 -100 90 q10 80 110 90" stroke={WR.goldDk} strokeWidth={30} fill="none" />
          <path d="M190 -290 q110 0 100 90 q-10 80 -110 90" stroke={WR.goldDk} strokeWidth={30} fill="none" />
          <rect x={-40} y={-30} width={80} height={110} fill={WR.goldDk} />
          <rect x={-150} y={80} width={300} height={80} fill={WR.goldDk} />
          <rect x={-120} y={-300} width={40} height={180} fill={CP.white} opacity={0.35} />
        </g>
        {/* the confetti cannons, then the pile */}
        {boom > 0 && Array.from({ length: 140 }).map((_, k) => {
          const side = k % 2 ? 1 : -1, sp = 0.9 + ((k * 37) % 40) / 80, t = Math.min(1, boom * sp);
          const sx = 540 + side * 620, tx = 300 + ((k * 53) % 480);
          const restY = footY - 30 - ((k * 29) % 300);
          const x = sx + (tx - sx) * Math.min(1, t);
          const y = t >= 1 ? restY : 1050 + (restY - 1050) * t - 820 * Math.sin(Math.PI * t);
          return <rect key={k} x={x} y={y} width={34} height={48} fill={[CP.mustard, CP.pink, CP.white, WR.lime, CP.red, WR.purpleLt][k % 6]} transform={`rotate(${k * 37 + (t < 1 ? f * 6 : 0)} ${x + 17} ${y + 24})`} />;
        })}
        {boom > 0.75 && <rect x={590} y={footY - 430} width={40} height={130} fill={CP.mustard} transform={`rotate(${8 * Math.sin(f / 5)} 610 ${footY - 250})`} filter="url(#tornS)" />}
      </g>
    );
    sfx = <>
      <Sfx name="punch" at={Math.round(dur * 0.42)} vol={0.55} />
      <Sfx name="pop" at={Math.round(dur * 0.5)} vol={0.4} />
    </>;
  }
  return (
    <AbsoluteFill>
      {sfx}
      <svg viewBox="0 0 1080 1920" style={{ position: "absolute", inset: 0 }}>
        {back}
        {body}
        {front}
      </svg>
      {s.beat === "hook" && <CHook lines={s.hook ?? [s.line]} red={s.red} y={300} size={110} />}
    </AbsoluteFill>
  );
};

// ---------- tech: the stages of tech week, collage (2026-12-22, "The stages of tech week.") ----------
/** Tech week in three drawn stages that get worse (sixteen bars design). "hook": the bare stage at night, the ghost
 *  light lamp glowing centre stage, Milo walks on proud with a coffee. "smooth": stage one, warm work light, Milo
 *  beaming with his coffee steaming, two castmates waving, the wall clock ticking calmly. "cue": stage two, hour
 *  nine of cue to cue: Milo frozen on his mark while the light pool flips colour, the clock hands spin, empty cups
 *  pile at his feet, one pretzel in his hand, his eyelids sinking. "opening": stage three, opening night in the
 *  wings: Milo asleep standing up, the main curtain flies out, the spotlight hits him, he snaps awake, and his scarf
 *  is caught in the curtain hem, so it lifts him off the floor, legs kicking. No words on screen after the hook. */
type Tech = { type: "tech"; beat: "hook" | "smooth" | "cue" | "opening"; seconds: number; line: string; accent?: string; in?: StoryTransition;
  hook?: string[]; red?: number[] };
const TK = { night: "#14181f", stage: "#5a3a26", stageDk: "#3e281a", warm: "#f6d49a", blackFlat: "#1c1c22", curtain: "#9e1f22",
  curtainDk: "#741518", pretzel: "#a8642a", cup: "#f3ead8", lid: "#7a4a2a" };
const TCup: React.FC<{ x: number; y: number; s?: number; r?: number; steam?: boolean }> = ({ x, y, s = 1, r = 0, steam }) => {
  const f = useCurrentFrame();
  return (
    <g transform={`translate(${x} ${y}) rotate(${r}) scale(${s})`}>
      {steam && [0, 1].map((k) => <path key={k} d={`M${-10 + k * 20} -60 q${10 * Math.sin((f + k * 10) / 6)} -30 0 -60`} stroke={CP.white} strokeWidth={6} fill="none" opacity={0.6} />)}
      <g filter="url(#tornS)"><path d="M-30 -50 h60 l-8 70 h-44 z" fill={TK.cup} /><rect x={-34} y={-62} width={68} height={14} fill={TK.lid} /><rect x={-27} y={-22} width={54} height={18} fill={CP.mustard} /></g>
    </g>
  );
};
const TClock: React.FC<{ x: number; y: number; spin: number }> = ({ x, y, spin }) => (
  <g transform={`translate(${x} ${y})`}>
    <g filter="url(#torn)"><circle r={110} fill={CP.white} /><circle r={16} fill={CP.ink} /></g>
    {Array.from({ length: 12 }).map((_, k) => <rect key={k} x={-4} y={-98} width={8} height={18} fill={CP.ink} transform={`rotate(${k * 30})`} />)}
    <rect x={-6} y={-62} width={12} height={62} rx={6} fill={CP.ink} transform={`rotate(${spin / 12})`} />
    <rect x={-4} y={-90} width={8} height={90} rx={4} fill={CP.red} transform={`rotate(${spin})`} />
  </g>
);
const TPretzel: React.FC<{ x: number; y: number }> = ({ x, y }) => (
  <g transform={`translate(${x} ${y})`} filter="url(#tornS)">
    <path d="M0 20 C -60 -40 -50 -70 -15 -55 C 10 -45 15 0 -30 20 M0 20 C 60 -40 50 -70 15 -55 C -10 -45 -15 0 30 20" stroke={TK.pretzel} strokeWidth={14} fill="none" strokeLinecap="round" />
  </g>
);
/** A ghost light: the one bulb on a stand left burning on an empty stage. */
const TGhostLamp: React.FC<{ x: number; y: number }> = ({ x, y }) => {
  const f = useCurrentFrame();
  const g = 0.85 + 0.15 * Math.sin(f / 7);
  return (
    <g transform={`translate(${x} ${y})`}>
      <circle cx={0} cy={-420} r={260} fill={TK.warm} opacity={0.18 * g} />
      <circle cx={0} cy={-420} r={140} fill={TK.warm} opacity={0.25 * g} />
      <g filter="url(#torn)">
        <rect x={-8} y={-400} width={16} height={400} fill={CP.ink} />
        <path d="M-80 0 l80 -40 l80 40 z" fill={CP.ink} />
        <path d="M-40 -460 h80 v30 h-80 z" fill={CP.ink} opacity={0.5} />
      </g>
      <circle cx={0} cy={-420} r={34} fill={CP.white} />
    </g>
  );
};
const TechScene: React.FC<{ s: Tech }> = ({ s }) => {
  const f = useCurrentFrame();
  const o = s.beat === "hook" ? PREROLL : 0;
  const lf = f - o;
  const dur = Math.max(1, Math.round(s.seconds * FPS));
  const footY = 1560, MS = 1.0;
  // where Milo's left hand is (CMilo: hand at (-92, -206) after a 12 degree arm swing), for the cup and pretzel
  const handX = (x: number) => x - 92 * MS - 12, handY = (y: number) => y - 206 * MS + 10;
  let back: React.ReactNode = null, body: React.ReactNode = null, front: React.ReactNode = null, sfx: React.ReactNode = null;
  if (s.beat === "hook") {
    const walk = cease(f, 4, 26);
    const mx = 300 + walk * 120;
    back = (
      <g>
        <rect width={1080} height={1920} fill={TK.night} />
        <rect x={-30} y={1380} width={1140} height={600} fill={TK.stage} filter="url(#torn)" />
        <rect x={-30} y={1380} width={1140} height={26} fill={TK.stageDk} />
      </g>
    );
    body = (
      <g>
        <TGhostLamp x={760} y={1500} />
        <CMilo x={mx} y={footY} s={MS} tote talk={0} panic={0} />
        <TCup x={handX(mx)} y={handY(footY)} steam />
      </g>
    );
    sfx = <Sfx name="pop" at={14} vol={0.35} />;
  } else if (s.beat === "smooth") {
    back = (
      <g>
        <rect width={1080} height={1920} fill={CP.teal} filter="url(#fibre)" />
        <path d="M540 -40 L 120 1460 L 960 1460 z" fill={TK.warm} opacity={0.22} />
        <rect x={-30} y={1380} width={1140} height={600} fill={TK.stage} filter="url(#torn)" />
        <TClock x={810} y={560} spin={lf * 2} />
      </g>
    );
    body = (
      <g>
        <Place at={4} from="left"><CPerson x={190} y={1470} s={0.72} dress={CP.pink} hairStyle="curly" arms="wave" seed={2} /></Place>
        <Place at={8} from="right"><CPerson x={890} y={1470} s={0.72} outfit="trousers" top={CP.green} hairStyle="short" arms="wave" seed={5} skin={CP.skin3} /></Place>
        <CMilo x={540} y={footY} s={MS} tote talk={0.4 + 0.4 * Math.abs(Math.sin(lf / 5))} panic={0} />
        <TCup x={handX(540)} y={handY(footY)} steam />
      </g>
    );
    sfx = <Sfx name="pop" at={6} vol={0.3} />;
  } else if (s.beat === "cue") {
    // hour nine of cue to cue: the light flips colour, the clock spins, the cups pile, the eyelids sink
    const cols = [TK.warm, "#7fb2e8", "#e98aa0", "#9ed27a", "#c79ae8"];
    const col = cols[Math.floor(lf / 9) % cols.length];
    const sink = cease(lf, dur * 0.2, dur * 0.95);
    const cups = Math.min(9, Math.floor(lf / (dur / 10)));
    back = (
      <g>
        <rect width={1080} height={1920} fill={TK.night} />
        <rect x={-30} y={1380} width={1140} height={600} fill={TK.stageDk} filter="url(#torn)" />
        <TClock x={810} y={520} spin={lf * 38} />
        <path d="M540 -40 L 250 1500 L 830 1500 z" fill={col} opacity={0.35} />
        <ellipse cx={540} cy={1530} rx={320} ry={70} fill={col} opacity={0.55} />
      </g>
    );
    body = (
      <g>
        {Array.from({ length: cups }).map((_, k) => <TCup key={k} x={170 + ((k * 197) % 760)} y={1640 - (k % 3) * 36} r={k % 2 ? 90 : -10 + k * 3} s={0.8} />)}
        <g transform={`translate(540 ${footY}) scale(${1 + sink * 0.04} ${1 - sink * 0.08}) translate(-540 ${-footY})`}>
          <CMilo x={540} y={footY} s={MS} tote={false} talk={0} panic={0.15} />
          {/* eyelids sinking */}
          <g filter="url(#tornS)">
            {[-30, 30].map((dx) => <rect key={dx} x={540 + dx - 16} y={footY - 498 * MS - 18} width={32} height={2 + sink * 18} fill={CP.skin} />)}
          </g>
          <TPretzel x={handX(540) + 10} y={handY(footY) - 10} />
        </g>
      </g>
    );
    sfx = <Sfx name="whoosh" at={Math.round(dur * 0.35)} vol={0.2} />;
  } else {
    // opening night: asleep standing in the wings, the curtain flies out, the light hits, the scarf is caught
    const fly = cease(lf, dur * 0.3, dur * 0.55);
    const hit = lf > dur * 0.42;
    const lift = cease(lf, dur * 0.55, dur * 0.85);
    const MX = 330;
    const hemY = 1600 - fly * 700 - lift * 420;
    const my = footY - lift * 420;
    const kick = hit ? Math.sin(lf / 2.2) * 16 * lift : 0;
    const zz = !hit;
    back = (
      <g>
        <rect width={1080} height={1920} fill={TK.night} />
        <rect x={-30} y={1380} width={1140} height={600} fill={TK.stage} filter="url(#torn)" />
        <rect x={-40} y={0} width={150} height={1420} fill={TK.blackFlat} filter="url(#torn)" />
        {/* the audience glow behind the curtain */}
        <rect x={520} y={0} width={600} height={1400} fill={TK.warm} opacity={0.12 + 0.2 * fly} />
        {hit && <path d={`M1100 -40 L ${MX - 230} ${my + 20} L ${MX + 230} ${my + 40} z`} fill={CP.white} opacity={0.3} />}
        {hit && <ellipse cx={MX} cy={footY + 10} rx={220} ry={55} fill={CP.white} opacity={0.3} />}
      </g>
    );
    front = (
      <g>
        <g filter="url(#torn)">
          <rect x={540} y={hemY - 1900} width={600} height={1900} fill={TK.curtain} />
          {Array.from({ length: 4 }).map((_, k) => <rect key={k} x={580 + k * 140} y={hemY - 1900} width={30} height={1900} fill={TK.curtainDk} />)}
        </g>
        {/* the scarf tail, tucked into the curtain hem: it rises with it */}
        {(() => { const sx = MX + 64, sy = my - 300, ex = 580 + kick * 0.3, ey = hemY - 30;
          const ang = Math.atan2(ey - sy, ex - sx) * 180 / Math.PI, len = Math.hypot(ex - sx, ey - sy);
          return <rect x={0} y={-22} width={len} height={44} fill={CP.mustard} transform={`translate(${sx} ${sy}) rotate(${ang})`} filter="url(#tornS)" />; })()}
      </g>
    );
    body = (
      <g>
        <g transform={`rotate(${hit ? kick * 0.4 : -6} ${MX} ${my - 400})`}>
          <CMilo x={MX} y={my} s={MS} tote={false} talk={hit ? 0.8 : 0} panic={hit ? 1 : 0} />
        </g>
        {zz && [0, 1, 2].map((k) => { const t = ((lf + k * 14) % 42) / 42; return <circle key={k} cx={MX - 60 - t * 120} cy={footY - 620 - t * 200} r={12 + t * 18} fill={CP.white} opacity={0.8 * (1 - t)} filter="url(#tornS)" />; })}
        {zz && [-30, 30].map((dx) => <rect key={dx} x={MX + dx - 16} y={footY - 498 * MS - 16} width={32} height={22} fill={CP.skin} filter="url(#tornS)" />)}
      </g>
    );
    sfx = <>
      <Sfx name="whoosh" at={Math.round(dur * 0.3)} vol={0.25} />
      <Sfx name="punch" at={Math.round(dur * 0.42)} vol={0.55} />
      <Sfx name="whoosh" at={Math.round(dur * 0.56)} vol={0.2} />
    </>;
  }
  return (
    <AbsoluteFill>
      {sfx}
      <svg viewBox="0 0 1080 1920" style={{ position: "absolute", inset: 0 }}>
        {back}
        {body}
        {front}
      </svg>
      {s.beat === "hook" && <CHook lines={s.hook ?? [s.line]} red={s.red} y={300} size={110} />}
    </AbsoluteFill>
  );
};

// ---------- rate: rate this audition from 1 to 10, from the panel's side, collage (2026-12-23, "Rate this audition from 1 to 10.") ----------
/** A one word quiz from behind the casting table, in three drawn auditions that get worse (sixteen bars design). Milo sits
 *  on the panel side of a long table on the right with the reader beside him and a tall stack of headshots; the actor
 *  stands on a taped X on the left. "hook": the actor walks onto the X, Milo sits up with his pen. "slate": the slate
 *  goes on and on, the actor talking and waving, the wall clock's hand racing, Milo sinking onto his hand until the pen
 *  drops. "sneeze": the big moment, the actor's arms up, and the reader sneezes on it: a burst of paper specks and her
 *  pages flying; the actor keeps going, Milo nods. "sorry": a perfect read under a warm light, Milo rises in awe, the
 *  actor shrinks into a tiny bow ("sorry"), Milo keels over onto the table and the headshot stack slides down and buries
 *  him, only his scarf tail sticking out. No words on screen after the hook; no number cards (George says the numbers). */
type Rate = { type: "rate"; beat: "hook" | "slate" | "sneeze" | "sorry"; seconds: number; line: string; accent?: string; in?: StoryTransition;
  hook?: string[]; red?: number[] };
const RT = { wall: "#2f5f6b", wall2: "#28525d", floor: "#8a6a4a", floorDk: "#6e5338", table: "#6b4a30", tableTop: "#7d5838", tape: "#f0d23a",
  light: "#fff1c4", head: ["#fbf7ee", "#f3ead8", "#e9dcc2"] };
const RClock: React.FC<{ x: number; y: number; spin: number }> = ({ x, y, spin }) => (
  <g transform={`translate(${x} ${y})`}>
    <g filter="url(#torn)"><circle r={78} fill={CP.white} /><circle r={11} fill={CP.ink} /></g>
    {Array.from({ length: 12 }).map((_, k) => <rect key={k} x={-3} y={-70} width={6} height={13} fill={CP.ink} transform={`rotate(${k * 30})`} />)}
    <rect x={-5} y={-44} width={10} height={44} rx={5} fill={CP.ink} transform={`rotate(${spin / 12})`} />
    <rect x={-3} y={-64} width={6} height={64} rx={3} fill={CP.red} transform={`rotate(${spin})`} />
  </g>
);
/** One headshot: a cream sheet with a little drawn face, centred on (0, 0). */
const RShot: React.FC<{ x: number; y: number; r: number; k: number }> = ({ x, y, r, k }) => (
  <g transform={`translate(${x} ${y}) rotate(${r})`} filter="url(#tornS)">
    <rect x={-62} y={-80} width={124} height={160} fill={RT.head[k % 3]} />
    <rect x={-46} y={-62} width={92} height={96} fill={[CP.teal, CP.rust, CP.navy, CP.green][k % 4]} opacity={0.85} />
    <circle cx={0} cy={-22} r={22} fill={[CP.skin, CP.skin2, CP.skin3][k % 3]} />
    <rect x={-30} y={4} width={60} height={30} rx={14} fill={[CP.skin, CP.skin2, CP.skin3][k % 3]} />
  </g>
);
const RateScene: React.FC<{ s: Rate }> = ({ s }) => {
  const f = useCurrentFrame();
  const o = s.beat === "hook" ? PREROLL : 0;
  const lf = f - o;
  const dur = Math.max(1, Math.round(s.seconds * FPS));
  const AX = 300, AY = 1500;          // the actor on the X
  const MX = 750, MY = 1640;          // Milo behind the table (legs hidden by it)
  const RX = 935, RY = 1620;         // the reader at the end of the table
  const TOP = 1330;                    // table top
  const talkA = (on: boolean, k = 2.2) => (on ? 0.5 + 0.5 * Math.sin(lf / k) : 0);
  let aS = 0.95, aArms: "down" | "hip" | "wave" | "script" = "down", aTalk = 0, aBow = 0, aIn = 1;
  let mPanic = 0, mTalk = 0, mSink = 0, mRise = 0, mKeel = 0, clock = lf * 2, warm = 0;
  let rJolt = 0, sneeze = -1, slide = 0, penDrop = 0, bury = 0;
  if (s.beat === "hook") {
    aIn = cease(f, 4, 30); aArms = "wave";
  } else if (s.beat === "slate") {
    aArms = "wave"; aTalk = talkA(true, 1.8);
    clock = lf * 30;
    mSink = cease(lf, dur * 0.1, dur * 0.85);
    penDrop = cease(lf, dur * 0.78, dur * 0.92);
  } else if (s.beat === "sneeze") {
    aArms = lf > dur * 0.25 ? "wave" : "hip"; aTalk = talkA(true, 2.6);
    sneeze = Math.round(dur * 0.42);
    rJolt = lf > sneeze ? Math.max(0, 1 - (lf - sneeze) / 14) : lf > sneeze - 10 ? (lf - sneeze + 10) / 10 * -0.4 : 0;
    mPanic = lf > sneeze && lf < sneeze + 20 ? 0.8 : 0.1;
  } else {
    warm = cease(lf, 0, 12);
    aTalk = lf < dur * 0.45 ? talkA(true, 2.8) : 0; aArms = lf < dur * 0.45 ? "wave" : "down";
    mRise = cease(lf, dur * 0.12, dur * 0.4);
    aBow = cease(lf, dur * 0.45, dur * 0.55);
    if (lf > dur * 0.47 && lf < dur * 0.56) aTalk = 0.35;
    mKeel = cease(lf, dur * 0.58, dur * 0.68);
    slide = cease(lf, dur * 0.66, dur * 0.86);
    bury = slide;
    mPanic = mKeel > 0 ? 0.6 : 0;
  }
  const miloY = MY - mRise * 90 + mSink * 40;
  const actorX = AX - (1 - aIn) * 520;
  // the headshot stack: 14 sheets on the right end of the table; in "sorry" they slide over Milo
  const stack = Array.from({ length: 11 }, (_, k) => {
    const sx = 600 + ((k * 13) % 9) - 4, sy = TOP - 70 - k * 9, sr = ((k * 37) % 9) - 4;
    const tx = 440 + ((k * 71) % 300), ty = 1170 + ((k * 53) % 190), tr = ((k * 47) % 70) - 35;
    const kk = Math.min(1, Math.max(0, slide * 1.4 - k * 0.03));
    return { x: sx + (tx - sx) * kk, y: sy + (ty - sy) * kk - Math.sin(kk * Math.PI) * 120, r: sr + (tr - sr) * kk, k };
  });
  return (
    <AbsoluteFill>
      {s.beat === "hook" && <Sfx name="pop" at={o + 30} vol={0.3} />}
      {s.beat === "slate" && <Sfx name="pop" at={Math.round(dur * 0.85)} vol={0.35} />}
      {s.beat === "sneeze" && <Sfx name="punch" at={sneeze} vol={0.55} />}
      {s.beat === "sorry" && <><Sfx name="punch" at={Math.round(dur * 0.62)} vol={0.55} /><Sfx name="whoosh" at={Math.round(dur * 0.66)} vol={0.25} /></>}
      <svg viewBox="0 0 1080 1920" style={{ position: "absolute", inset: 0 }}>
        <rect width={1080} height={1920} fill={RT.wall} filter="url(#fibre)" />
        {[0, 1, 2, 3, 4].map((k) => <rect key={k} x={k * 240 + 40} y={0} width={90} height={1300} fill={RT.wall2} />)}
        <g transform="translate(540 1450) scale(1.18) translate(-540 -1450)">
        <rect x={-130} y={1290} width={1340} height={700} fill={RT.floor} filter="url(#torn)" />
        <rect x={-30} y={1290} width={1140} height={20} fill={RT.floorDk} />
        <RClock x={560} y={880} spin={clock} />
        {/* a warm light on the actor for the perfect read */}
        {warm > 0.02 && <path d={`M${AX} 200 L ${AX - 260} ${AY + 30} L ${AX + 260} ${AY + 30} z`} fill={RT.light} opacity={0.32 * warm} />}
        {/* the taped X */}
        <g transform={`translate(${AX} ${AY + 10})`} filter="url(#tornS)">
          <rect x={-70} y={-9} width={140} height={18} fill={RT.tape} transform="rotate(14)" />
          <rect x={-70} y={-9} width={140} height={18} fill={RT.tape} transform="rotate(-14)" />
        </g>
        {/* the actor: shrinks into a tiny bow on "sorry" */}
        <g transform={`translate(${actorX} ${AY}) scale(${1 - aBow * 0.32}) rotate(${aBow * 22}) translate(${-actorX} ${-AY})`}>
          <CPerson x={actorX} y={AY} s={aS} dress={CP.red} top={CP.mustard} hair={CP.hair2} hairStyle="curly" outfit="trousers" skin={CP.skin2} arms={aArms} talk={aTalk} seed={4} />
        </g>
        {/* the sneeze: paper specks burst from the reader toward the actor */}
        {sneeze >= 0 && lf > sneeze && lf < sneeze + 26 && Array.from({ length: 16 }, (_, k) => {
          const t = (lf - sneeze) / 26, a = (190 + ((k * 23) % 70)) * Math.PI / 180, d = 80 + t * (260 + (k % 5) * 40);
          return <circle key={k} cx={RX - 20 + Math.cos(a) * d} cy={RY - 500 + Math.sin(a) * d * 0.6 + t * t * 120} r={7 + (k % 3) * 4} fill={CP.white} opacity={1 - t} filter="url(#tornS)" />;
        })}
        {/* the reader, at the far end of the table */}
        <g transform={`rotate(${rJolt * -14} ${RX} ${RY - 300})`}>
          <CPerson x={RX} y={RY} s={0.95} dress={CP.navy} top={CP.green} hair={CP.hair} hairStyle="bun" arms="script" skin={CP.skin} talk={sneeze >= 0 && lf > sneeze - 8 && lf < sneeze + 6 ? 1 : 0} seed={9} />
        </g>
        {/* her pages fly up on the sneeze */}
        {sneeze >= 0 && lf > sneeze && [0, 1, 2].map((k) => {
          const t = Math.min(1, (lf - sneeze) / 30);
          return <rect key={k} x={RX - 60 + k * 30 - t * (120 + k * 90)} y={RY - 330 - t * (360 - k * 60) + t * t * 260} width={90} height={116} fill={CP.white}
            transform={`rotate(${t * (200 + k * 120)} ${RX - 15 + k * 30 - t * (120 + k * 90)} ${RY - 272 - t * (360 - k * 60) + t * t * 260})`} filter="url(#tornS)" />;
        })}
        {/* Milo: sinks onto his hand in the slate, rises in awe, then keels over onto the table */}
        <g transform={`rotate(${-68 * mKeel} ${MX} ${1420})`}>
          <CMilo x={MX} y={miloY} s={0.95} tote={false} panic={mPanic} talk={mTalk} flip />
          {s.beat === "slate" && mSink > 0.05 && [-28, 28].map((dx) => <rect key={dx} x={MX + dx - 15} y={miloY - 473 - 18} width={30} height={2 + mSink * 16} fill={CP.skin} filter="url(#tornS)" />)}
        </g>
        {/* the pen: in his hand, then it drops at the end of the slate */}
        {s.beat !== "sorry" && <rect x={MX + 70} y={TOP - 70 + penDrop * 80} width={10} height={70} rx={4} fill={CP.red} transform={`rotate(${20 + penDrop * 70} ${MX + 75} ${TOP - 35 + penDrop * 80})`} filter="url(#tornS)" />}
        {/* the table: a long top and a front panel that hides the legs */}
        <g filter="url(#torn)">
          <rect x={560} y={TOP} width={560} height={30} fill={RT.tableTop} />
          <rect x={580} y={TOP + 30} width={520} height={330} fill={RT.table} />
        </g>
        <rect x={604} y={TOP + 52} width={470} height={10} fill={RT.tableTop} opacity={0.6} />
        {/* the headshot stack, sliding over him on "sorry" */}
        {stack.map((h) => <RShot key={h.k} x={h.x} y={h.y} r={h.r} k={h.k} />)}
        {/* only his scarf tail sticks out of the pile */}
        {bury > 0.85 && <rect x={730} y={1250} width={40} height={140} fill={CP.mustard} transform="rotate(-50 750 1250)" filter="url(#tornS)" />}
        </g>
      </svg>
      {s.beat === "hook" && <CHook lines={s.hook ?? [s.line]} red={s.red} y={290} size={100} />}
    </AbsoluteFill>
  );
};

// ---------- holiday: my holiday break plans vs my holiday break, collage (2026-12-24, "My holiday break plans vs my holiday break.") ----------
/** Expectation vs reality in the sixteen bars design: one living room on a snowy night, a fire, a little tree and a tall
 *  stack of plays. "hook": the plan, Milo calm by the fire with a steaming mug beside the neat stack. "asleep": day one,
 *  he is face down asleep with his head on the plays, a snore bubble growing and popping. "coaster": day four, wrapped in
 *  a blanket on the sofa in the blue flicker of the telly, a mug lands on the stack of plays and snack bowls pile up.
 *  "notice": day nine, his phone buzzes on the sofa arm, he bolts up, the blanket flies, the stack topples and the tree
 *  tips over onto him; only his scarf tail sticks out of the pile. No words on screen after the hook. */
type Holiday = { type: "holiday"; beat: "hook" | "asleep" | "coaster" | "notice"; seconds: number; line: string; accent?: string; in?: StoryTransition;
  hook?: string[]; red?: number[] };
const HD = { wall: "#24405a", wall2: "#1f3850", floor: "#8a4b2c", floorDk: "#6f3a22", night: "#16263f", snow: "#fbf7ee",
  brick: "#9a4a32", brickDk: "#7b3a27", mantel: "#5a3a22", fire1: "#f2a93b", fire2: "#e2602a", fire3: "#fff1c4",
  tree: "#2f6b45", tree2: "#265a3a", sofa: "#a8553a", sofaDk: "#8a4430", blanket: "#e98aa0", blanket2: "#d7718a", tv: "#7fb4ff",
  books: ["#c8361b", "#2d3e66", "#e2a72a", "#1f5c5a", "#5f8f5a", "#b5532e", "#f3ead8", "#2d3e66", "#c8361b", "#e2a72a"] };
const HFLOOR = 1300;
/** A play: a paper book lying flat, centred on (x, y). */
const HBook: React.FC<{ x: number; y: number; r?: number; k: number; w?: number }> = ({ x, y, r = 0, k, w = 190 }) => (
  <g transform={`translate(${x} ${y}) rotate(${r})`} filter="url(#tornS)">
    <rect x={-w / 2} y={-15} width={w} height={30} fill={HD.books[k % HD.books.length]} />
    <rect x={-w / 2 + 10} y={-6} width={w - 26} height={5} fill={CP.white} opacity={0.55} />
  </g>
);
const HTree: React.FC<{ x: number; y: number; tip?: number }> = ({ x, y, tip = 0 }) => (
  <g transform={`rotate(${tip} ${x} ${y})`}>
    <g filter="url(#torn)">
      <rect x={x - 18} y={y - 70} width={36} height={70} fill={CP.hair2} />
      <path d={`M${x - 150} ${y - 60} L${x} ${y - 260} L${x + 150} ${y - 60} z`} fill={HD.tree} />
      <path d={`M${x - 120} ${y - 190} L${x} ${y - 360} L${x + 120} ${y - 190} z`} fill={HD.tree2} />
      <path d={`M${x - 86} ${y - 300} L${x} ${y - 440} L${x + 86} ${y - 300} z`} fill={HD.tree} />
    </g>
    {[[-80, -100, CP.red], [60, -130, CP.mustard], [-30, -220, CP.pink], [70, -230, CP.red], [-50, -330, CP.mustard], [20, -360, CP.white]].map(([dx, dy, c], k) =>
      <circle key={k} cx={x + (dx as number)} cy={y + (dy as number)} r={17} fill={c as string} filter="url(#tornS)" />)}
    <path d={`M${x} ${y - 490} l14 34 l36 2 l-28 22 l10 36 l-32 -20 l-32 20 l10 -36 l-28 -22 l36 -2 z`} fill={CP.mustard} filter="url(#tornS)" />
  </g>
);
const HoliRoom: React.FC<{ f: number; fire: number; snowy?: boolean }> = ({ f, fire }) => (
  <g>
    <rect width={1080} height={1920} fill={HD.wall} filter="url(#fibre)" />
    {[0, 1, 2, 3, 4].map((k) => <rect key={k} x={k * 240 + 60} y={0} width={70} height={HFLOOR} fill={HD.wall2} />)}
    {/* the window with snow falling */}
    <g filter="url(#torn)"><rect x={430} y={760} width={250} height={300} fill={CP.cream} /><rect x={446} y={776} width={218} height={268} fill={HD.night} /></g>
    {Array.from({ length: 14 }, (_, k) => {
      const sx = 456 + ((k * 61) % 200), sy = 780 + ((k * 97 + f * (2 + (k % 3))) % 260);
      return <circle key={k} cx={sx + Math.sin((f + k * 9) / 12) * 6} cy={sy} r={5 + (k % 3) * 2} fill={HD.snow} />;
    })}
    <rect x={552} y={776} width={6} height={268} fill={CP.cream} /><rect x={446} y={906} width={218} height={6} fill={CP.cream} />
    {/* the floor */}
    <rect x={-30} y={HFLOOR} width={1140} height={700} fill={HD.floor} filter="url(#torn)" />
    <rect x={-30} y={HFLOOR} width={1140} height={16} fill={HD.floorDk} />
    {/* the fireplace on the right */}
    <g filter="url(#torn)">
      <rect x={720} y={1000} width={220} height={300} fill={HD.brick} />
      <rect x={700} y={980} width={260} height={34} fill={HD.mantel} />
      <rect x={760} y={1110} width={140} height={190} rx={60} fill={CP.ink} />
    </g>
    {fire > 0.02 && <g transform={`translate(830 1296) scale(${0.4 + 0.6 * fire} ${(0.4 + 0.6 * fire) * (1 + Math.sin(f / 3) * 0.06)})`} filter="url(#tornS)">
      <path d="M-56 0 Q-70 -70 -20 -120 Q-24 -60 0 -40 Q10 -110 30 -150 Q40 -80 60 -60 Q74 -30 56 0 z" fill={HD.fire2} />
      <path d="M-34 0 Q-40 -50 -8 -84 Q0 -40 14 -34 Q22 -80 36 -96 Q50 -40 34 0 z" fill={HD.fire1} />
      <path d="M-14 0 Q-16 -30 4 -50 Q16 -24 14 0 z" fill={HD.fire3} />
    </g>}
  </g>
);
/** Closed, sleeping eyes drawn over CMilo (same place and scale, not flipped). */
const HSleepEyes: React.FC<{ x: number; y: number; s: number; f: number }> = ({ x, y, s, f }) => (
  <g transform={`translate(${x} ${y + Math.sin(f / 9) * 3}) scale(${s})`} filter="url(#tornS)">
    {[-30, 30].map((dx) => <g key={dx}><ellipse cx={dx} cy={-498} rx={18} ry={18} fill={CP.skin} /><path d={`M${dx - 14} -500 q14 12 28 0`} stroke={CP.hair} strokeWidth={6} fill="none" /></g>)}
  </g>
);
const HolidayScene: React.FC<{ s: Holiday }> = ({ s }) => {
  const f = useCurrentFrame();
  const dur = Math.max(1, Math.round(s.seconds * FPS));
  const glow = 0.5 + 0.5 * Math.sin(f / 5);
  const sfx: React.ReactNode[] = [];
  let body: React.ReactNode = null;
  if (s.beat === "hook" || s.beat === "asleep") {
    const asleep = s.beat === "asleep";
    // the tall neat stack of plays to the left of the fire
    const stack = Array.from({ length: asleep ? 4 : 10 }, (_, k) => <HBook key={k} x={asleep ? 600 + ((k * 7) % 5) - 2 : 560 + ((k * 7) % 5) - 2} y={HFLOOR + 40 - k * 30} k={k} />);
    if (!asleep) {
      const MX = 330, MY = 1440, MS = 0.86;
      // his left hand (CMilo: (-92,-206) swung 12 degrees about the shoulder) holds the mug
      const hx = MX - 132 * MS, hy = MY - 210 * MS;
      sfx.push(<Sfx key="p" name="pop" at={14} vol={0.3} />);
      body = (<g>
        <HTree x={150} y={HFLOOR + 10} />
        <Place at={6}>{stack}</Place>
        <CMilo x={MX} y={MY} s={MS} tote={false} />
        <g filter="url(#tornS)"><rect x={hx - 26} y={hy - 48} width={52} height={60} rx={8} fill={CP.white} /><rect x={hx + 22} y={hy - 34} width={18} height={30} rx={8} fill="none" stroke={CP.white} strokeWidth={8} /></g>
        {[0, 1, 2].map((k) => { const t = ((f + k * 16) % 48) / 48; return <circle key={k} cx={hx + Math.sin(t * 6 + k) * 10} cy={hy - 70 - t * 120} r={9 + t * 8} fill={CP.white} opacity={0.75 * (1 - t)} />; })}
        <circle cx={830} cy={1200} r={420} fill={HD.fire1} opacity={0.10 + 0.03 * glow} />
      </g>);
    } else {
      // face down asleep, his head on the plays; a snore bubble grows and pops twice
      const FX = 200, FY = 1400, MS = 0.86;
      const pops = [Math.round(dur * 0.42), Math.round(dur * 0.86)];
      pops.forEach((p, k) => sfx.push(<Sfx key={k} name="pop" at={p} vol={0.32} />));
      const prev = f < pops[0] ? 0 : pops[0];
      const next = f < pops[0] ? pops[0] : pops[1];
      const grow = f >= pops[1] ? 0 : Math.max(0, (f - prev) / Math.max(1, next - prev));
      body = (<g>
        <HTree x={150} y={HFLOOR + 10} />
        {stack}
        <g transform={`rotate(60 ${FX} ${FY})`}>
          <CMilo x={FX} y={FY} s={MS} tote={false} />
          <HSleepEyes x={FX} y={FY} s={MS} f={f} />
        </g>
        {grow > 0.05 && <circle cx={660 - grow * 30} cy={1060 - grow * 90} r={14 + grow * 70} fill={CP.white} opacity={0.85} filter="url(#tornS)" />}
        {f >= pops[0] && f < pops[0] + 8 && [0, 1, 2, 3, 4, 5].map((k) => <circle key={k} cx={630 + Math.cos(k) * (30 + (f - pops[0]) * 9)} cy={970 + Math.sin(k) * (30 + (f - pops[0]) * 9)} r={8} fill={CP.white} />)}
      </g>);
    }
  } else {
    // the sofa scenes: Milo in a blanket in the blue flicker of the telly
    const coaster = s.beat === "coaster";
    const MX = 470, MS = 0.82;
    const buzz = coaster ? -1 : Math.round(dur * 0.12);
    const jump = coaster ? 0 : cease(f, dur * 0.3, dur * 0.4);
    const topple = coaster ? 0 : cease(f, dur * 0.42, dur * 0.62);
    const tip = coaster ? 0 : cease(f, dur * 0.55, dur * 0.72);
    const sink = coaster ? 0 : cease(f, dur * 0.62, dur * 0.8);
    const mugAt = Math.round(dur * 0.3);
    if (coaster) sfx.push(<Sfx key="m" name="pop" at={mugAt} vol={0.32} />);
    else sfx.push(<Sfx key="b" name="pop" at={buzz} vol={0.3} />, <Sfx key="t" name="punch" at={Math.round(dur * 0.46)} vol={0.55} />, <Sfx key="w" name="whoosh" at={Math.round(dur * 0.56)} vol={0.25} />);
    const MY = 1420 - jump * 130 * (1 - sink);
    const flick = 0.12 + 0.08 * Math.abs(Math.sin(f / 2.3)) + 0.05 * Math.sin(f / 7);
    // the stack of plays beside the sofa: a side table now (coaster), then it topples onto him
    const books = Array.from({ length: 6 }, (_, k) => {
      const sx = 190, sy = HFLOOR + 40 - k * 30;
      const kk = Math.min(1, Math.max(0, topple * 1.3 - k * 0.05));
      const tx = 360 + ((k * 83) % 260), ty = 1150 + ((k * 41) % 150), tr = ((k * 53) % 80) - 40;
      return <HBook key={k} x={sx + (tx - sx) * kk} y={sy + (ty - sy) * kk - Math.sin(kk * Math.PI) * 220} r={tr * kk} k={k + 2} />;
    });
    const stackTop = HFLOOR + 40 - 5 * 30 - 15;
    body = (<g>
      <HTree x={coaster ? 120 : 130} y={HFLOOR + 10} tip={tip * 62} />
      {/* sofa back */}
      <g filter="url(#torn)"><rect x={300} y={1000} width={480} height={260} rx={40} fill={HD.sofaDk} /></g>
      {/* Milo, then the blanket round him */}
      <CMilo x={MX} y={MY} s={MS} tote={false} panic={coaster ? 0 : f > buzz ? 0.9 : 0} talk={coaster ? 0 : 0} />
      <g transform={`translate(${jump * 160} ${-jump * 380}) rotate(${jump * 40} ${MX} 1180)`} opacity={1 - jump}>
        <g filter="url(#torn)"><rect x={MX - 125} y={1092} width={250} height={230} rx={60} fill={HD.blanket} /></g>
        {[0, 1, 2].map((k) => <rect key={k} x={MX - 112} y={1140 + k * 60} width={224} height={14} fill={HD.blanket2} />)}
      </g>
      {/* sofa seat, front and arms hide his legs */}
      <g filter="url(#torn)">
        <rect x={280} y={1230} width={520} height={180} rx={30} fill={HD.sofa} />
        <rect x={260} y={1120} width={90} height={290} rx={36} fill={HD.sofaDk} />
        <rect x={730} y={1120} width={90} height={290} rx={36} fill={HD.sofaDk} />
      </g>
      {/* the phone on the sofa arm: it buzzes and glows */}
      {!coaster && (() => { const on = f > buzz && f < dur * 0.45; const sh = on ? Math.sin(f * 2.2) * 6 : 0;
        return <g transform={`translate(${775 + sh} 1100) rotate(${-8 + sh})`}>
          {on && [0, 1].map((k) => <circle key={k} cx={0} cy={0} r={50 + ((f * 3 + k * 25) % 50)} fill="none" stroke={CP.mustard} strokeWidth={6} opacity={0.7 - ((f * 3 + k * 25) % 50) / 80} />)}
          <g filter="url(#tornS)"><rect x={-26} y={-46} width={52} height={92} rx={8} fill={CP.ink} /><rect x={-19} y={-38} width={38} height={70} fill={on ? "#f6d9a0" : "#3a4750"} /></g>
        </g>; })()}
      {books}
      {/* the mug lands on the plays: a coaster now */}
      {coaster && f >= mugAt - 1 && <Place at={mugAt}><g filter="url(#tornS)" transform={`translate(190 ${stackTop})`}><rect x={-28} y={-62} width={56} height={62} rx={8} fill={CP.white} /><rect x={24} y={-48} width={18} height={30} rx={8} fill="none" stroke={CP.white} strokeWidth={8} /></g></Place>}
      {/* snack bowls pile up on the floor */}
      {coaster && [0.15, 0.45, 0.6, 0.75].map((t, k) => <Place key={k} at={Math.round(dur * t)}><g filter="url(#tornS)" transform={`translate(${360 + k * 120} ${1470 + (k % 2) * 24})`}><path d="M-54 0 Q0 52 54 0 z" fill={[CP.mustard, CP.white, CP.green, CP.red][k]} /><circle cx={-14} cy={-6} r={12} fill={CP.mustard} /><circle cx={12} cy={-8} r={12} fill={CP.rust} /></g></Place>)}
      {/* the pile lands on him; only the scarf tail sticks out */}
      {!coaster && sink > 0.02 && Array.from({ length: 9 }, (_, k) => {
        const kk = Math.min(1, Math.max(0, sink * 1.5 - k * 0.06));
        const tx = MX - 150 + ((k * 67) % 300), ty = 930 + ((k * 37) % 220), tr = ((k * 59) % 90) - 45;
        return <HBook key={"p" + k} x={tx} y={ty - (1 - kk) * 700} r={tr} k={k + 4} />;
      })}
      {!coaster && sink > 0.02 && <HTree x={130} y={HFLOOR + 10} tip={62} />}
      {sink > 0.7 && <rect x={MX + 70} y={1150} width={42} height={160} fill={CP.mustard} transform={`rotate(-30 ${MX + 90} 1230)`} filter="url(#tornS)" />}
      {/* the telly's blue flicker from off screen */}
      <rect x={0} y={0} width={1080} height={1920} fill={HD.tv} opacity={(coaster ? flick : flick * (1 - jump)) * 0.7} style={{ mixBlendMode: "screen" }} />
    </g>);
  }
  return (
    <AbsoluteFill>
      {sfx}
      <svg viewBox="0 0 1080 1920" style={{ position: "absolute", inset: 0 }}>
        <g transform="translate(540 1180) scale(1.28) translate(-540 -1180)">
          <HoliRoom f={f} fire={s.beat === "hook" ? 1 : s.beat === "asleep" ? 0.55 : 0.3} />
          {body}
        </g>
      </svg>
      {s.beat === "hook" && <CHook lines={s.hook ?? [s.line]} red={s.red} y={250} size={100} />}
    </AbsoluteFill>
  );
};

// ---------- juggle: show opens Friday, new audition Wednesday, collage (2026-12-25, "Show opens Friday. New audition Wednesday.") ----------
/** Three beats in the sixteen bars design, on one tech week stage with a painted castle flat. "hook": Milo in full
 *  costume (a powdered wig, a ruff, a red doublet) on the set, his script in one hand; the phone in the other lights
 *  up and buzzes, his brows go up. "swirl": he tries to learn both: cream pages (the show) and pink pages (the
 *  audition piece) orbit his head faster and faster like snow. "dress": the dress rehearsal under the red curtains,
 *  a paper scene partner beside him; he opens his mouth and a pink page (the wrong speech) comes out in a bubble, the
 *  partner leans away and side-eyes him, and his wig slides off and drops to the stage. No words after the hook. */
type Juggle = { type: "juggle"; beat: "hook" | "swirl" | "dress"; seconds: number; line: string; accent?: string; in?: StoryTransition;
  hook?: string[]; red?: number[] };
const JG = { night: "#14181f", stage: "#5a3a26", stageDk: "#3e281a", warm: "#f6d49a", flat: "#3f6f6a", flatDk: "#2f5753",
  stone: "#8fa9a2", doublet: "#a8262a", doubletDk: "#7e1a1e", gold: "#e2b23a", wig: "#f1e7d2", wig2: "#dccfb4", curtain: "#9e1f22", curtainDk: "#741518",
  show: "#fbf7ee", aud: "#f2a3b6" };
const JFOOT = 1560;
/** The costume worn over CMilo, in Milo's own coordinates (same place, scale and idle bob). wig: 0 on, 1 fallen. */
const JCostume: React.FC<{ x: number; y: number; s: number; wig?: number; wigDX?: number; wigDY?: number; wigR?: number }> = ({ x, y, s, wig = 0, wigDX = 0, wigDY = 0, wigR = 0 }) => {
  const f = useCurrentFrame();
  const bob = Math.sin(f / 9) * 3;
  return (
    <g transform={`translate(${x} ${y + bob}) scale(${s})`}>
      <g filter="url(#torn)">
        {/* the red doublet over the coat, gold buttons, then the scarf tail back on top */}
        <rect x={-90} y={-404} width={180} height={226} rx={30} fill={JG.doublet} />
        <rect x={-90} y={-230} width={180} height={52} rx={18} fill={JG.doubletDk} />
        <rect x={42} y={-394} width={44} height={200} fill={CP.mustard} />
      </g>
      {[-370, -330, -290, -250].map((yy) => <circle key={yy} cx={0} cy={yy} r={9} fill={JG.gold} filter="url(#tornS)" />)}
      {/* the ruff: a ring of white paper scallops round the neck */}
      <g filter="url(#tornS)">
        {Array.from({ length: 9 }, (_, k) => <ellipse key={k} cx={-96 + k * 24} cy={-418} rx={20} ry={26} fill={JG.show} />)}
      </g>
      {/* the powdered wig: cream curls over his hair; it can slide off */}
      <g transform={`translate(${wigDX} ${wigDY}) rotate(${wigR} 0 -540)`} filter="url(#torn)">
        <path d="M-100 -548 q100 -112 200 0 l0 14 q-100 -30 -200 0 z" fill={JG.wig} />
        {[-90, -54, -18, 18, 54, 90].map((cx, k) => <circle key={k} cx={cx} cy={-606 + Math.abs(cx) * 0.3} r={32} fill={k % 2 ? JG.wig2 : JG.wig} />)}
        {[-112, 112].map((cx) => [0, 1, 2].map((r) => <circle key={cx + "" + r} cx={cx} cy={-548 + r * 42} r={24} fill={r % 2 ? JG.wig2 : JG.wig} />))}
      </g>
    </g>
  );
};
/** A paper page: a small torn sheet with a few grey lines (no words). */
const JPage: React.FC<{ x: number; y: number; r?: number; s?: number; c: string }> = ({ x, y, r = 0, s = 1, c }) => (
  <g transform={`translate(${x} ${y}) rotate(${r}) scale(${s})`} filter="url(#tornS)">
    <rect x={-46} y={-60} width={92} height={120} fill={c} />
    {[-36, -18, 0, 18, 36].map((yy) => <rect key={yy} x={-32} y={yy} width={yy === 36 ? 36 : 64} height={6} fill={CP.ink} opacity={0.28} />)}
  </g>
);
/** The tech week set: night, the stage, a painted castle flat with an arched window, the work light. */
const JSet: React.FC<{ glow?: number }> = ({ glow = 1 }) => (
  <g>
    <rect width={1080} height={1920} fill={JG.night} />
    <g filter="url(#torn)">
      <rect x={90} y={620} width={900} height={800} fill={JG.flat} />
      {[0, 1, 2, 3, 4, 5].map((k) => <rect key={k} x={90 + k * 160} y={560} width={100} height={80} fill={JG.flat} />)}
      <path d="M440 1000 v-180 q100 -120 200 0 v180 z" fill={JG.night} />
    </g>
    {[0, 1, 2, 3].map((r) => [0, 1, 2, 3].map((c) => <rect key={r + "-" + c} x={130 + c * 230 + (r % 2) * 110} y={700 + r * 160} width={120} height={14} fill={JG.flatDk} />))}
    <rect x={-30} y={1380} width={1140} height={600} fill={JG.stage} filter="url(#torn)" />
    <rect x={-30} y={1380} width={1140} height={26} fill={JG.stageDk} />
    <path d="M540 -40 L 160 1520 L 920 1520 z" fill={JG.warm} opacity={0.16 * glow} />
  </g>
);
const JuggleScene: React.FC<{ s: Juggle }> = ({ s }) => {
  const f = useCurrentFrame();
  const dur = Math.max(1, Math.round(s.seconds * FPS));
  const sfx: React.ReactNode[] = [];
  let body: React.ReactNode = null;
  let zoom = 1;
  // CMilo hands at scale 1: left (-132, -210) holds the script, right (130, -220) the phone
  if (s.beat === "hook") {
    const MX = 540, MS = 1.0;
    const buzz = 16;
    const on = f >= buzz;
    const sh = on && f < buzz + 30 ? Math.sin(f * 2.4) * 7 : 0;
    sfx.push(<Sfx key="b" name="pop" at={buzz} vol={0.34} />);
    const px = MX + 130 * MS, py = JFOOT - 220 * MS;
    body = (<g>
      <JSet />
      <CMilo x={MX} y={JFOOT} s={MS} tote={false} panic={on ? cease(f, buzz, buzz + 8) * 0.9 : 0} />
      <JCostume x={MX} y={JFOOT} s={MS} />
      <JPage x={MX - 132 * MS} y={JFOOT - 230 * MS} r={-8} c={JG.show} />
      <g transform={`translate(${px + sh} ${py - 30}) rotate(${-6 + sh})`}>
        {on && [0, 1].map((k) => { const t = ((f - buzz) * 3 + k * 25) % 50; return <circle key={k} cx={0} cy={0} r={56 + t} fill="none" stroke={CP.mustard} strokeWidth={7} opacity={0.75 - t / 70} />; })}
        <g filter="url(#tornS)"><rect x={-30} y={-54} width={60} height={108} rx={9} fill={CP.ink} /><rect x={-22} y={-45} width={44} height={84} fill={on ? "#f6d9a0" : "#3a4750"} /></g>
        {on && <rect x={-16} y={-30} width={32} height={20} fill={JG.aud} filter="url(#tornS)" />}
      </g>
    </g>);
  } else if (s.beat === "swirl") {
    const MX = 540, MS = 1.0;
    const spin = cease(f, 0, dur) ;
    const headY = JFOOT - 500 * MS;
    sfx.push(<Sfx key="w" name="whoosh" at={4} vol={0.22} />, <Sfx key="p" name="pop" at={Math.round(dur * 0.7)} vol={0.28} />);
    const pages = Array.from({ length: 14 }, (_, k) => {
      const a = k / 14 * Math.PI * 2 + f * (0.06 + spin * 0.16);
      const rad = 210 + 60 * spin + (k % 3) * 26;
      const appear = Math.min(1, Math.max(0, (f - k * 2) / 8));
      const x = MX + Math.cos(a) * rad * appear, y = headY - 20 + Math.sin(a) * rad * 0.62 * appear + Math.sin(f / 5 + k) * 14;
      return { k, x, y, r: (a * 57) % 360, c: k % 2 ? JG.aud : JG.show, back: Math.sin(a) < 0, op: appear };
    });
    const turn = Math.sin(f / 4) > 0;
    body = (<g>
      <JSet glow={0.8} />
      {pages.filter((p) => p.back).map((p) => <g key={p.k} opacity={p.op}><JPage x={p.x} y={p.y} r={p.r} s={0.9} c={p.c} /></g>)}
      <CMilo x={MX} y={JFOOT} s={MS} tote={false} flip={turn} panic={0.5 + 0.4 * spin} talk={0.3 + 0.5 * Math.abs(Math.sin(f / 3))} />
      <JCostume x={MX} y={JFOOT} s={MS} />
      {pages.filter((p) => !p.back).map((p) => <g key={p.k} opacity={p.op}><JPage x={p.x} y={p.y} r={p.r} s={1.05} c={p.c} /></g>)}
    </g>);
  } else {
    // the dress rehearsal: the wrong speech comes out, the partner side-eyes him, the wig slides off
    const MX = 400, MS = 0.95, PX = 780, PS = 0.95;
    const speak = Math.round(dur * 0.05);
    const lean = cease(f, dur * 0.16, dur * 0.3);
    const slide = cease(f, dur * 0.33, dur * 0.52);
    const punchAt = Math.round(dur * 0.5);
    zoom = 1 + 0.06 * cease(f, punchAt - 2, punchAt + 4);
    sfx.push(<Sfx key="s" name="pop" at={speak} vol={0.3} />, <Sfx key="w" name="whoosh" at={Math.round(dur * 0.34)} vol={0.2} />, <Sfx key="p" name="punch" at={punchAt} vol={0.55} />);
    const bub = cease(f, speak, speak + 8);
    // the wig slides off his head to the right and drops to the stage floor
    const wigDX = -slide * 230, wigDY = slide * slide * 560, wigR = -slide * 80;
    body = (<g>
      <rect width={1080} height={1920} fill={JG.night} />
      <rect x={-30} y={1380} width={1140} height={600} fill={JG.stage} filter="url(#torn)" />
      <rect x={-30} y={1380} width={1140} height={26} fill={JG.stageDk} />
      {/* the spotlight on the two of them */}
      <path d="M560 -40 L 150 1540 L 1010 1540 z" fill={CP.white} opacity={0.13} />
      <ellipse cx={580} cy={1560} rx={430} ry={80} fill={JG.warm} opacity={0.35} />
      {/* the partner leans away and side-eyes him */}
      <g transform={`rotate(${lean * 9} ${PX} ${JFOOT})`}>
        <CPerson x={PX} y={JFOOT} s={PS} dress={CP.green} hairStyle="bun" arms={lean > 0.5 ? "hip" : "down"} seed={3} skin={CP.skin2} />
        {lean > 0.3 && <g transform={`translate(${PX} ${JFOOT}) scale(${PS})`} filter="url(#tornS)">
          {[-22, 22].map((dx) => <g key={dx}><ellipse cx={dx} cy={-420} rx={13} ry={11} fill={CP.white} /><circle cx={dx - 6} cy={-420} r={6} fill={CP.hair} />
            <rect x={dx - 14} y={-446} width={28} height={7} rx={3} fill={CP.hair} transform={`rotate(${dx < 0 ? 14 : -14} ${dx} -442)`} /></g>)}
        </g>}
      </g>
      <CMilo x={MX} y={JFOOT} s={MS} tote={false} panic={slide > 0.2 ? 1 : 0.2 + lean * 0.5} talk={f > speak && f < dur * 0.92 ? 0.5 + 0.5 * Math.abs(Math.sin(f / 2.6)) : 0} />
      <JCostume x={MX} y={JFOOT} s={MS} wig={slide} wigDX={wigDX} wigDY={wigDY} wigR={wigR} />
      {/* the speech bubble with the wrong (pink) page in it */}
      {bub > 0.02 && <g transform={`translate(${MX + 150} ${JFOOT - 640 * MS}) scale(${bub})`}>
        <g filter="url(#torn)"><ellipse cx={0} cy={0} rx={130} ry={100} fill={CP.white} /><path d="M-70 60 L-120 130 L-20 80 z" fill={CP.white} /></g>
        <JPage x={0} y={0} r={-6} s={0.9} c={JG.aud} />
      </g>}
      {/* the red curtains framing the stage */}
      <g filter="url(#torn)">
        <rect x={-40} y={-40} width={170} height={1480} fill={JG.curtain} />
        <rect x={950} y={-40} width={170} height={1480} fill={JG.curtain} />
        <rect x={-40} y={-40} width={1160} height={170} fill={JG.curtainDk} />
      </g>
      {[30, 90].map((x) => <rect key={x} x={x} y={130} width={14} height={1300} fill={JG.curtainDk} />)}
      {[990, 1050].map((x) => <rect key={x} x={x} y={130} width={14} height={1300} fill={JG.curtainDk} />)}
    </g>);
  }
  return (
    <AbsoluteFill>
      {sfx}
      <svg viewBox="0 0 1080 1920" style={{ position: "absolute", inset: 0 }}>
        <g transform={`translate(540 1180) scale(${zoom}) translate(-540 -1180)`}>{body}</g>
      </svg>
      {s.beat === "hook" && <CHook lines={s.hook ?? [s.line]} red={s.red} y={250} size={100} />}
    </AbsoluteFill>
  );
};

// ---------- duel: my scene partner learned the wrong scene, collage (2026-12-26, "My scene partner learned the wrong scene.") ----------
/** Three beats in the sixteen bars design, in one rehearsal room (warm wall, a tall window, a wooden floor with
 *  spike tape, a paper kitchen table between two chairs). "hook": Milo with his script at the table, his scene
 *  partner across from him, calm. "run": the partner answers full voice and very sure, one arm flung up; the
 *  bubble over him holds a paper crown and a skull (a completely different play), Milo side-eyes him over his page.
 *  "director": the director walks in with a coffee and sits down in the foreground to watch; Milo sweats.
 *  "sword": the partner pulls a paper sword, Milo grabs a frying pan, CLANG, and the kitchen table splits in two.
 *  No words after the hook. */
type Duel = { type: "duel"; beat: "hook" | "run" | "director" | "sword"; seconds: number; line: string; accent?: string; in?: StoryTransition;
  hook?: string[]; red?: number[] };
const DU = { wall: "#e9d6b4", wallDk: "#d8c09a", floor: "#9a6a43", floorDk: "#7d5434", sky: "#9fc4d6", frame: "#f6efe0",
  tape: "#e2a72a", table: "#c7864f", tableDk: "#a56a3a", cloth: "#f3ead8", chair: "#5f8f5a", steel: "#cfd8dc", steelDk: "#9aa7ad",
  gold: "#e2b23a", bone: "#f4efe2", pan: "#22262a", coffee: "#f6efe0", lid: "#b5532e" };
const DFOOT = 1500;
/** The rehearsal room: wall, a tall window, the floor, spike tape marks. */
const DRoom: React.FC = () => (
  <g>
    <rect width={1080} height={1920} fill={DU.wall} />
    <g filter="url(#torn)">
      <rect x={640} y={600} width={280} height={420} fill={DU.frame} />
      <rect x={664} y={624} width={232} height={372} fill={DU.sky} />
    </g>
    <rect x={775} y={624} width={10} height={372} fill={DU.frame} />
    <rect x={664} y={800} width={232} height={10} fill={DU.frame} />
    <rect x={0} y={1060} width={1080} height={30} fill={DU.wallDk} />
    <rect x={-30} y={1080} width={1140} height={900} fill={DU.floor} filter="url(#torn)" />
    {[1180, 1300, 1440, 1600, 1780].map((y) => <rect key={y} x={-30} y={y} width={1140} height={6} fill={DU.floorDk} opacity={0.5} />)}
    {[[180, 1560], [880, 1580], [520, 1680]].map(([x, y]) => <g key={x} filter="url(#tornS)"><rect x={x - 40} y={y} width={80} height={14} fill={DU.tape} /><rect x={x - 7} y={y - 33} width={14} height={80} fill={DU.tape} /></g>)}
  </g>
);
/** The kitchen table; split 0..1 breaks it down the middle, each half falling away. */
const DTable: React.FC<{ x: number; y: number; split?: number }> = ({ x, y, split = 0 }) => {
  const half = (side: -1 | 1) => (
    <g transform={`translate(${side * split * 150} ${split * split * 120}) rotate(${side * split * 24} ${x + side * 10} ${y + 160})`}>
      <g filter="url(#torn)">
        <rect x={side < 0 ? x - 230 : x} y={y} width={230} height={34} fill={DU.table} />
        <path d={side < 0 ? `M${x - 236} ${y - 6} h236 v50 l-20 8 l-30 -10 l-40 12 l-146 -6 z` : `M${x} ${y - 6} h236 v50 l-146 6 l-40 -12 l-30 10 l-20 -8 z`} fill={DU.cloth} opacity={0.9} />
        <rect x={side < 0 ? x - 210 : x + 182} y={y + 34} width={28} height={190} fill={DU.tableDk} />
      </g>
    </g>
  );
  return <g>{half(-1)}{half(1)}</g>;
};
const DChair: React.FC<{ x: number; y: number; flip?: boolean }> = ({ x, y, flip }) => (
  <g transform={`translate(${x} ${y}) scale(${flip ? -1 : 1} 1)`} filter="url(#torn)">
    <rect x={-60} y={-300} width={22} height={300} fill={DU.chair} />
    <rect x={-60} y={-130} width={130} height={22} fill={DU.chair} />
    <rect x={48} y={-130} width={22} height={130} fill={DU.chair} />
  </g>
);
/** A paper script page held up (no words). */
const DPage: React.FC<{ x: number; y: number; r?: number; s?: number }> = ({ x, y, r = 0, s = 1 }) => (
  <g transform={`translate(${x} ${y}) rotate(${r}) scale(${s})`} filter="url(#tornS)">
    <rect x={-50} y={-66} width={100} height={132} fill={CP.white} />
    {[-44, -24, -4, 16, 36].map((yy) => <rect key={yy} x={-36} y={yy} width={yy === 36 ? 40 : 72} height={6} fill={CP.ink} opacity={0.28} />)}
  </g>
);
/** A raised arm drawn over a figure, from a shoulder (sx, sy) at an angle; the hand holds whatever is passed. */
const DArm: React.FC<{ sx: number; sy: number; ang: number; c: string; skin?: string; len?: number; children?: React.ReactNode }> = ({ sx, sy, ang, c, skin = CP.skin, len = 170, children }) => (
  <g transform={`translate(${sx} ${sy}) rotate(${ang})`}>
    <g filter="url(#torn)"><rect x={-19} y={-len} width={38} height={len} rx={17} fill={c} /><circle cx={0} cy={-len - 4} r={21} fill={skin} /></g>
    <g transform={`translate(0 ${-len - 4})`}>{children}</g>
  </g>
);
const DuelScene: React.FC<{ s: Duel }> = ({ s }) => {
  const f = useCurrentFrame();
  const dur = Math.max(1, Math.round(s.seconds * FPS));
  const sfx: React.ReactNode[] = [];
  let zoom = 1;
  const MX = 300, PX = 790, S = 0.92, TX = 545, TY = 1250;
  const partner = (arms: "down" | "script" | "hip" | "wave", talk = 0) =>
    <CPerson x={PX} y={DFOOT} s={S} outfit="trousers" top={CP.rust} dress={CP.ink} hairStyle="curly" hair={CP.hair} skin={CP.skin2} arms={arms} talk={talk} seed={5} />;
  let body: React.ReactNode = null;
  let front: React.ReactNode = null;
  if (s.beat === "hook") {
    body = (<g>
      <DRoom />
      <DChair x={MX - 120} y={DFOOT - 10} /><DChair x={PX + 130} y={DFOOT - 10} flip />
      {partner("script")}
      <CMilo x={MX} y={DFOOT} s={S} tote={false} panic={0.15} />
      <DPage x={MX - 85} y={DFOOT - 215 * S} r={-8} />
      <DTable x={TX} y={TY} />
    </g>);
  } else if (s.beat === "run") {
    // he answers full voice: arm flung up, a bubble with a crown and a skull (the wrong play); Milo side-eyes him
    const big = cease(f, 4, 14);
    sfx.push(<Sfx key="p" name="pop" at={6} vol={0.3} />);
    const talk = 0.5 + 0.5 * Math.abs(Math.sin(f / 2.4));
    body = (<g>
      <DRoom />
      <DChair x={MX - 120} y={DFOOT - 10} /><DChair x={PX + 130} y={DFOOT - 10} flip />
      {partner("hip", talk)}
      <DArm sx={PX - 58 * S} sy={DFOOT - 300 * S} ang={-28 - 10 * Math.sin(f / 5)} c={CP.rust} skin={CP.skin2} len={160} />
      <CMilo x={MX} y={DFOOT} s={S} tote={false} panic={0.35 + 0.4 * big} />
      <DPage x={MX - 85} y={DFOOT - 215 * S} r={-8 + 4 * big} />
      {/* the side-eye: his pupils slide toward the partner */}
      {big > 0.3 && <g transform={`translate(${MX} ${DFOOT}) scale(${S})`} filter="url(#tornS)">
        {[-30, 30].map((dx) => <g key={dx}><ellipse cx={dx} cy={-498} rx={17} ry={14} fill={CP.white} /><circle cx={dx + 8} cy={-498} r={8} fill={CP.hair} /></g>)}
      </g>}
      <DTable x={TX} y={TY} />
      {big > 0.02 && <g transform={`translate(${PX - 40} ${DFOOT - 700 * S}) scale(${big})`}>
        <g filter="url(#torn)"><ellipse cx={0} cy={0} rx={175} ry={128} fill={CP.white} /><path d="M10 100 L40 190 L80 96 z" fill={CP.white} /></g>
        {/* a crown and a skull: lines from a completely different play */}
        <g filter="url(#tornS)" transform={`rotate(${Math.sin(f / 4) * 5})`}>
          <path d="M-128 20 l0 -78 l34 34 l26 -50 l26 50 l34 -34 l0 78 z" fill={DU.gold} />
          <circle cx={-94} cy={-48} r={8} fill={CP.red} /><circle cx={-42} cy={-74} r={8} fill={CP.red} />
          <ellipse cx={70} cy={-14} rx={52} ry={50} fill={DU.bone} />
          <rect x={44} y={26} width={52} height={30} rx={8} fill={DU.bone} />
          <circle cx={50} cy={-14} r={14} fill={CP.ink} /><circle cx={90} cy={-14} r={14} fill={CP.ink} />
          <path d="M70 6 l-8 14 h16 z" fill={CP.ink} />
        </g>
      </g>}
    </g>);
  } else if (s.beat === "director") {
    // the director walks in with a coffee and sits in the foreground, back to us, to watch
    const walk = cease(f, 2, Math.round(dur * 0.5));
    const sit = cease(f, Math.round(dur * 0.5), Math.round(dur * 0.62));
    sfx.push(<Sfx key="w" name="whoosh" at={3} vol={0.18} />, <Sfx key="p" name="pop" at={Math.round(dur * 0.6)} vol={0.26} />);
    const DX = -260 + walk * 560, DY = 1940 + sit * 130;
    const talk = 0.4 + 0.5 * Math.abs(Math.sin(f / 2.5));
    body = (<g>
      <DRoom />
      <DChair x={MX - 120} y={DFOOT - 10} /><DChair x={PX + 130} y={DFOOT - 10} flip />
      {partner("hip", talk)}
      <DArm sx={PX - 58 * S} sy={DFOOT - 300 * S} ang={-34 + 8 * Math.sin(f / 4)} c={CP.rust} skin={CP.skin2} len={160} />
      <CMilo x={MX} y={DFOOT} s={S} tote={false} panic={0.6 + 0.4 * sit} />
      <DPage x={MX - 85} y={DFOOT - 215 * S} r={-4 + Math.sin(f / 1.5) * 3 * sit} />
      {/* sweat drops once she sits */}
      {sit > 0.5 && [0, 1].map((k) => { const t = ((f + k * 12) % 24) / 24; return <ellipse key={k} cx={MX + 70 + k * 18} cy={DFOOT - 560 * S + t * 60} rx={8} ry={12} fill={DU.sky} opacity={1 - t} filter="url(#tornS)" />; })}
      <DTable x={TX} y={TY} />
    </g>);
    front = (<g>
      {/* the director from behind, big in the foreground: grey bob, mustard-free cardigan, a coffee in hand */}
      <g transform={`translate(${DX} ${DY})`} filter="url(#torn)">
        <rect x={-140} y={-400} width={280} height={420} rx={70} fill="#6b5b7a" />
        <circle cx={0} cy={-470} r={100} fill={CP.skin} />
        <path d="M-108 -470 q0 -130 108 -130 q108 0 108 130 l0 70 l-216 0 z" fill="#8e8a86" />
        <g transform={`rotate(${-10 + 6 * Math.sin(f / 6)} 120 -360)`}>
          <rect x={110} y={-380} width={40} height={180} rx={18} fill="#6b5b7a" />
          <rect x={104} y={-246} width={60} height={78} fill={DU.coffee} />
          <rect x={98} y={-262} width={72} height={20} fill={DU.lid} />
        </g>
      </g>
    </g>);
  } else {
    // the duel: a paper sword, a frying pan, CLANG, and the kitchen table splits in two
    const draw = cease(f, 2, 10);
    const clangAt = Math.round(dur * 0.3);
    const split = cease(f, clangAt + 2, clangAt + 16);
    const swing = f < clangAt ? cease(f, 10, clangAt) : 1;
    zoom = 1 + 0.07 * cease(f, clangAt - 2, clangAt + 3) - 0.07 * cease(f, clangAt + 6, clangAt + 20);
    sfx.push(<Sfx key="w" name="whoosh" at={10} vol={0.2} />, <Sfx key="p" name="punch" at={clangAt} vol={0.55} />, <Sfx key="q" name="pop" at={clangAt + 14} vol={0.26} />);
    const shake = f > clangAt && f < clangAt + 10 ? Math.sin(f * 3) * 8 : 0;
    const meet = { x: TX, y: DFOOT - 640 * S };
    body = (<g transform={`translate(${shake} 0)`}>
      <DRoom />
      {partner("down")}
      {/* his sword arm, raised then brought down to the middle */}
      <DArm sx={PX - 58 * S} sy={DFOOT - 300 * S} ang={-20 - 30 * swing} c={CP.rust} skin={CP.skin2} len={160}>
        <g transform={`rotate(${10 - 30 * swing}) scale(${draw * 1.25})`} filter="url(#tornS)">
          <rect x={-14} y={-430} width={28} height={400} fill={DU.steel} /><rect x={-3} y={-420} width={6} height={380} fill={DU.steelDk} /><path d="M-14 -430 l14 -44 l14 44 z" fill={DU.steel} />
          <rect x={-60} y={-34} width={120} height={20} fill={DU.gold} /><rect x={-12} y={-14} width={24} height={56} fill={CP.ink} />
        </g>
      </DArm>
      <CMilo x={MX} y={DFOOT} s={S} tote={false} panic={1} talk={f > clangAt ? 0.6 : 0.2} />
      {/* his frying pan arm */}
      <DArm sx={MX + 70 * S} sy={DFOOT - 380 * S} ang={30 + 22 * swing} c={CP.navy} len={160}>
        <g transform={`rotate(${-40 + 30 * swing}) scale(${draw})`} filter="url(#tornS)">
          <rect x={-8} y={-120} width={16} height={120} fill={CP.ink} />
          <ellipse cx={0} cy={-200} rx={92} ry={86} fill={DU.pan} /><ellipse cx={-10} cy={-210} rx={62} ry={56} fill="#3a4046" />
        </g>
      </DArm>
      {f >= clangAt && f < clangAt + 12 && <g transform={`translate(${meet.x} ${meet.y}) scale(${cease(f, clangAt, clangAt + 5)})`} filter="url(#tornS)">
        {Array.from({ length: 8 }, (_, k) => <rect key={k} x={-8} y={-150} width={16} height={70} fill={DU.gold} transform={`rotate(${k * 45})`} />)}
      </g>}
      <DTable x={TX} y={TY} split={split} />
      {split > 0.3 && [0, 1, 2, 3].map((k) => <g key={k} transform={`translate(${TX - 60 + k * 40} ${TY + 40 + split * (80 + k * 20)}) rotate(${k * 37 + f * 3})`} filter="url(#tornS)"><rect x={-14} y={-6} width={28} height={12} fill={DU.tableDk} /></g>)}
    </g>);
  }
  return (
    <AbsoluteFill>
      {sfx}
      <svg viewBox="0 0 1080 1920" style={{ position: "absolute", inset: 0 }}>
        <g transform={`translate(540 1180) scale(${zoom}) translate(-540 -1180)`}>{body}{front}</g>
      </svg>
      {s.beat === "hook" && <CHook lines={s.hook ?? [s.line]} red={s.red} y={250} size={100} />}
    </AbsoluteFill>
  );
};

// ---------- strike: strike night, I said I'd stay one hour, collage (2026-12-27, "Strike night. I said I'd stay one hour.") ----------
/** Three beats in the sixteen bars design, backstage after closing night (a dark stage, black drapes, the ghost
 *  light on its stand, a tall loading door). "hook": Milo in his coat with his tote at the stage door, ready to go.
 *  "drill": a hand from the wings pushes a drill into his hand, then a ladder leans on him, then a coil of cable
 *  drops over his shoulder. "party": the loading door is open on the moon, the cast walks out in party hats,
 *  waving; Milo stays with the drill. "wall": alone, both arms up, holding a whole flat that slowly leans onto
 *  him, his scarf tail screwed to it. No words after the hook. */
type Strike = { type: "strike"; beat: "hook" | "drill" | "party" | "wall"; seconds: number; line: string; accent?: string; in?: StoryTransition;
  hook?: string[]; red?: number[] };
const SK = { back: "#2b2530", drape: "#3a2f3d", drapeDk: "#2a222d", floor: "#5b4636", floorDk: "#47362a", lamp: "#f6d98a",
  stand: "#1d1a1f", door: "#6d5a48", doorDk: "#54453a", night: "#1f3550", moon: "#f3ead0", flat: "#d9c7a3", flatDk: "#b9a27a",
  drill: "#e0a526", drillDk: "#9b6d12", ladder: "#c9b38c", cable: "#2b2b2b", hat1: "#d9534f", hat2: "#4f9bd9", hat3: "#7cc36b" };
const SFOOT = 1520;
/** The stage after the show: drapes, a scuffed floor, the ghost light; open 0..1 slides the loading door up on the moon. */
const SStage: React.FC<{ open?: number; lampX?: number }> = ({ open = 0, lampX = 190 }) => {
  const f = useCurrentFrame();
  const glow = 0.5 + 0.08 * Math.sin(f / 7);
  return (
    <g>
      <rect width={1080} height={1920} fill={SK.back} />
      {/* the loading door, right: a night sky and the moon behind it, the door slides up */}
      <g filter="url(#torn)">
        <rect x={640} y={560} width={380} height={560} fill={SK.doorDk} />
        <rect x={664} y={584} width={332} height={536} fill={SK.night} />
      </g>
      <circle cx={860} cy={720} r={62} fill={SK.moon} filter="url(#tornS)" />
      {[0, 1, 2, 3, 4].map((k) => <circle key={k} cx={700 + k * 70} cy={640 + (k % 2) * 160} r={4} fill={SK.moon} opacity={0.8} />)}
      <g transform={`translate(0 ${-open * 520})`} filter="url(#torn)">
        <rect x={664} y={584} width={332} height={536} fill={SK.door} />
        {[660, 740, 820, 900, 980, 1060].map((y) => <rect key={y} x={664} y={y} width={332} height={8} fill={SK.doorDk} />)}
      </g>
      {/* drapes, left */}
      <g filter="url(#torn)">
        <path d="M-20 300 h240 q-30 400 0 820 h-260 z" fill={SK.drape} />
        {[40, 110, 170].map((x) => <rect key={x} x={x} y={300} width={14} height={820} fill={SK.drapeDk} opacity={0.6} />)}
      </g>
      <rect x={-20} y={1100} width={1120} height={40} fill={SK.floorDk} />
      <rect x={-30} y={1120} width={1140} height={860} fill={SK.floor} filter="url(#torn)" />
      {[1250, 1390, 1560, 1760].map((y) => <rect key={y} x={-30} y={y} width={1140} height={6} fill={SK.floorDk} opacity={0.6} />)}
      {/* the ghost light: a bare bulb in a cage on a stand, its warm pool on the floor */}
      <ellipse cx={lampX} cy={1300} rx={260} ry={60} fill={SK.lamp} opacity={0.16 * glow + 0.06} />
      <circle cx={lampX} cy={720} r={150} fill={SK.lamp} opacity={0.1 * glow} />
      <g filter="url(#tornS)">
        <rect x={lampX - 7} y={760} width={14} height={540} fill={SK.stand} />
        <path d={`M${lampX - 70} 1300 l70 -40 l70 40 z`} fill={SK.stand} />
        <circle cx={lampX} cy={720} r={34} fill={SK.lamp} />
        <path d={`M${lampX - 40} 700 q40 -70 80 0 M${lampX - 40} 740 q40 50 80 0`} stroke={SK.stand} strokeWidth={6} fill="none" />
      </g>
    </g>
  );
};
/** A cordless drill in paper; (x, y) is the grip. */
const SDrill: React.FC<{ x: number; y: number; r?: number; s?: number; spin?: number }> = ({ x, y, r = 0, s = 1, spin = 0 }) => (
  <g transform={`translate(${x} ${y}) rotate(${r}) scale(${s})`} filter="url(#tornS)">
    <rect x={-22} y={-10} width={44} height={90} rx={10} fill={SK.drillDk} />
    <rect x={-30} y={-70} width={130} height={64} rx={20} fill={SK.drill} />
    <rect x={-34} y={72} width={68} height={30} rx={8} fill={SK.stand} />
    <g transform={`translate(122 -38) rotate(${spin})`}><rect x={-22} y={-6} width={44} height={12} fill="#cfd8dc" /></g>
  </g>
);
const StrikeScene: React.FC<{ s: Strike }> = ({ s }) => {
  const f = useCurrentFrame();
  const dur = Math.max(1, Math.round(s.seconds * FPS));
  const sfx: React.ReactNode[] = [];
  let zoom = 1;
  const MX = 470, S = 0.92;
  let body: React.ReactNode = null;
  if (s.beat === "hook") {
    // ready to go: coat on, tote on his shoulder, half turned to the door
    body = (<g>
      <SStage />
      <CMilo x={MX} y={SFOOT} s={S} tote panic={0.05} />
    </g>);
  } else if (s.beat === "drill") {
    // a hand from the wings: the drill, then a ladder leaning on him, then a coil of cable over his shoulder
    const t1 = 3, t2 = Math.round(dur * 0.36), t3 = Math.round(dur * 0.66);
    const a1 = cease(f, t1, t1 + 8), a2 = cease(f, t2, t2 + 9), a3 = cease(f, t3, t3 + 8);
    sfx.push(<Sfx key="a" name="pop" at={t1 + 6} vol={0.26} />, <Sfx key="b" name="pop" at={t2 + 7} vol={0.26} />, <Sfx key="c" name="punch" at={t3 + 7} vol={0.4} />);
    const hand = f < t1 + 14 ? cease(f, t1 - 2, t1 + 6) - cease(f, t1 + 8, t1 + 14) : 0;
    const sag = 0.2 * a2 + 0.4 * a3;
    body = (<g>
      <SStage />
      {/* the ladder slides in from the right and leans on him */}
      {a2 > 0 && <g transform={`translate(${(1 - a2) * 600} 0) rotate(${-14} ${MX + 260} ${SFOOT})`} filter="url(#torn)">
        <rect x={MX + 120} y={SFOOT - 880} width={22} height={880} fill={SK.ladder} />
        <rect x={MX + 250} y={SFOOT - 880} width={22} height={880} fill={SK.ladder} />
        {[0, 1, 2, 3, 4, 5, 6].map((k) => <rect key={k} x={MX + 130} y={SFOOT - 820 + k * 120} width={132} height={16} fill={SK.ladder} />)}
      </g>}
      <g transform={`translate(0 ${sag * 30})`}>
        <CMilo x={MX} y={SFOOT} s={S} tote panic={0.25 + 0.5 * a2 + 0.25 * a3} />
      </g>
      {/* the drill lands in his left hand */}
      {a1 > 0 && <SDrill x={MX - 92 * S + (1 - a1) * -300} y={SFOOT - 210 * S + sag * 30} r={-8} s={0.8} spin={f * 20 * (f > t1 + 10 && f < t1 + 22 ? 1 : 0)} />}
      {/* the hand from the wings */}
      {hand > 0.01 && <g transform={`translate(${-200 + hand * 240} ${SFOOT - 260})`} filter="url(#torn)">
        <rect x={-260} y={-22} width={260} height={44} rx={20} fill={CP.rust} /><circle cx={6} cy={0} r={24} fill={CP.skin2} />
      </g>}
      {/* the cable coil drops over his shoulder */}
      {a3 > 0 && <g transform={`translate(${MX + 40 * S} ${SFOOT - 430 * S - (1 - a3) * 700 + sag * 30})`} filter="url(#tornS)">
        {[0, 1, 2].map((k) => <ellipse key={k} cx={k * 8} cy={60 + k * 10} rx={90 - k * 8} ry={120 - k * 6} fill="none" stroke={SK.cable} strokeWidth={14} />)}
      </g>}
    </g>);
  } else if (s.beat === "party") {
    // the loading door opens on the moon; the cast walks out through it in party hats, waving; Milo stays
    const open = cease(f, 2, 16);
    const walk = cease(f, 8, dur - 6);
    sfx.push(<Sfx key="w" name="whoosh" at={10} vol={0.2} />);
    const cast = [{ x: 500, c: CP.red, h: SK.hat1, st: "long" as const, o: "dress" as const, sk: CP.skin },
      { x: 640, c: "#4f7a5a", h: SK.hat2, st: "short" as const, o: "trousers" as const, sk: CP.skin2 },
      { x: 780, c: "#7a5a8e", h: SK.hat3, st: "bun" as const, o: "dress" as const, sk: CP.skin }];
    body = (<g>
      <SStage open={open} />
      {cast.map((c, k) => {
        const w = Math.min(1, Math.max(0, walk * 1.25 - k * 0.12));
        const x = c.x + w * (790 + k * 50 - c.x);
        const y = 1480 - w * 340;
        const sc = 0.78 - w * 0.36;
        return (<g key={k} opacity={1 - cease(f, dur - 16 + k * 3, dur - 6 + k * 2)}>
          <CPerson x={x} y={y} s={sc} outfit={c.o} top={c.c} dress={c.c} hairStyle={c.st} skin={c.sk} arms="wave" seed={k + 2} />
          <path d={`M${x - 30 * sc} ${y - 545 * sc} l${30 * sc} ${-100 * sc} l${30 * sc} ${100 * sc} z`} fill={c.h} filter="url(#tornS)" />
        </g>);
      }).reverse()}
      <CMilo x={260} y={SFOOT + 40} s={S} tote={false} panic={0.6} talk={0.3 + 0.3 * Math.abs(Math.sin(f / 3))} />
      <SDrill x={260 - 92 * S} y={SFOOT + 40 - 210 * S} r={-8} s={0.8} />
    </g>);
  } else {
    // alone, both arms up, holding a whole flat that leans onto him; his scarf tail is screwed to it
    const hit = Math.round(dur * 0.55);
    const lean = cease(f, 4, hit);
    const slip = cease(f, hit, hit + 6);
    sfx.push(<Sfx key="p" name="punch" at={hit} vol={0.55} />);
    zoom = 1 + 0.05 * cease(f, hit - 2, hit + 3) - 0.05 * cease(f, hit + 6, hit + 20);
    const ang = -6 - 4 * lean - 4 * slip; // tips left, onto him
    const MXW = 320, PVX = 800, PVY = SFOOT + 20;
    const squash = 1 - 0.07 * slip;
    const rot = (x: number, y: number) => { const r = ang * Math.PI / 180, dx = x - PVX, dy = y - PVY;
      return [PVX + dx * Math.cos(r) - dy * Math.sin(r), PVY + dx * Math.sin(r) + dy * Math.cos(r)]; };
    const [scx, scy] = rot(470, SFOOT - 300);
    const neckX = MXW + 64 * S, neckY = SFOOT - (380 * S) * squash;
    body = (<g>
      <SStage open={1} lampX={150} />
      {/* the flat: a tall canvas frame, pivoting on its bottom right corner */}
      <g transform={`rotate(${ang} ${PVX} ${PVY})`} filter="url(#torn)">
        <rect x={PVX - 420} y={PVY - 1200} width={420} height={1200} fill={SK.flat} />
        <rect x={PVX - 420} y={PVY - 1200} width={420} height={26} fill={SK.flatDk} />
        <rect x={PVX - 420} y={PVY - 620} width={420} height={22} fill={SK.flatDk} />
        <rect x={PVX - 26} y={PVY - 1200} width={26} height={1200} fill={SK.flatDk} />
      </g>
      <g transform={`translate(0 ${SFOOT}) scale(1 ${squash}) translate(0 ${-SFOOT})`}>
        <CMilo x={MXW} y={SFOOT} s={S} tote={false} panic={0.7 + 0.3 * slip} talk={0.25} />
      </g>
      {/* the scarf tail runs from his neck to a screw in the flat */}
      <path d={`M${neckX} ${neckY + 20} Q${(neckX + scx) / 2} ${Math.max(neckY, scy) + 60} ${scx} ${scy}`} stroke={CP.mustard} strokeWidth={38} fill="none" strokeLinecap="round" filter="url(#tornS)" />
      <circle cx={scx} cy={scy} r={11} fill={CP.ink} />
      <circle cx={scx} cy={scy} r={4} fill="#cfd8dc" />
      {/* both arms up, palms on the flat */}
      <DArm sx={MXW - 70 * S} sy={SFOOT - 395 * S * squash} ang={6 - 6 * slip} c={CP.navy} len={215} />
      <DArm sx={MXW + 70 * S} sy={SFOOT - 395 * S * squash} ang={34 - 6 * slip} c={CP.navy} len={200} />
      {slip > 0.5 && [0, 1].map((k) => { const t = ((f + k * 12) % 24) / 24; return <ellipse key={k} cx={MXW - 80 - k * 22} cy={SFOOT - 560 * S + t * 60} rx={8} ry={12} fill="#9fc4d6" opacity={1 - t} filter="url(#tornS)" />; })}
    </g>);
  }
  return (
    <AbsoluteFill>
      {sfx}
      <svg viewBox="0 0 1080 1920" style={{ position: "absolute", inset: 0 }}>
        <g transform={`translate(540 1180) scale(${zoom}) translate(-540 -1180)`}>{body}</g>
      </svg>
      {s.beat === "hook" && <CHook lines={s.hook ?? [s.line]} red={s.red} y={250} size={100} />}
    </AbsoluteFill>
  );
};

// ---------- resolve: my resolution, learn one new monologue, collage (2026-12-29, "My resolution: learn one new monologue.") ----------
/** Stages of a resolution in the sixteen bars design, Milo's room in winter (a snowy window, a paper wall calendar
 *  with a blank grid, no words, a desk, a door on the right). "hook": Milo behind the desk, a fresh play on it, a
 *  pencil held high, very sure of himself. "jan1": closer, the play opens and the pencil scribbles. "jan15": the
 *  play is folded under the wobbly desk leg holding it up, half the calendar crossed out, Milo squints at one page.
 *  "feb": an audition notice slides under the door, the calendar sheds its pages one by one onto him until he is
 *  buried to the scarf, then the whole calendar drops on his head. No words after the hook. */
type Resolve = { type: "resolve"; beat: "hook" | "jan1" | "jan15" | "feb"; seconds: number; line: string; accent?: string; in?: StoryTransition;
  hook?: string[]; red?: number[] };
const RZ = { wall: "#2f5d63", wallDk: "#264e54", floor: "#8a5a3a", floorDk: "#6d4529", desk: "#b07444", deskDk: "#7f4c2a",
  win: "#1f3550", snow: "#f4f1e8", frame: "#f3ead8", cal: "#fbf7ee", grid: "#cbbfa9", door: "#c9b08a", doorDk: "#a48a62",
  play: "#f3ead8", playDk: "#d9cbb0", pencil: "#e2a72a", lead: "#2b2b2b", mug: "#c8361b" };
const RFOOT = 1500;
/** A paper wall calendar: a red binding strip and a cream page with a blank grid; crossed = how many days have a red X. */
const RCal: React.FC<{ x: number; y: number; w?: number; h?: number; crossed?: number; ring?: boolean; r?: number }> = ({ x, y, w = 280, h = 320, crossed = 0, ring = false, r = 0 }) => {
  const cw = (w - 40) / 7, ch = (h - 90) / 5;
  return (
    <g transform={`translate(${x} ${y}) rotate(${r} ${w / 2} 0)`} filter="url(#tornS)">
      <rect x={0} y={0} width={w} height={h} fill={RZ.cal} />
      <rect x={0} y={0} width={w} height={60} fill={CP.red} />
      {[0.25, 0.5, 0.75].map((t) => <circle key={t} cx={w * t} cy={6} r={9} fill={CP.ink} />)}
      {Array.from({ length: 35 }).map((_, k) => {
        const cx = 20 + (k % 7) * cw, cy = 75 + Math.floor(k / 7) * ch;
        return (<g key={k}>
          <rect x={cx + 3} y={cy + 3} width={cw - 6} height={ch - 6} fill={RZ.grid} opacity={0.55} />
          {k < crossed && <path d={`M${cx + 6} ${cy + 6} L${cx + cw - 6} ${cy + ch - 6} M${cx + cw - 6} ${cy + 6} L${cx + 6} ${cy + ch - 6}`} stroke={CP.red} strokeWidth={5} strokeLinecap="round" />}
        </g>);
      })}
      {ring && <ellipse cx={20 + cw / 2} cy={75 + ch / 2} rx={cw * 0.62} ry={ch * 0.62} fill="none" stroke={CP.red} strokeWidth={6} />}
    </g>
  );
};
/** The room: a teal wall, a snowy window, a door (right), a wooden floor; cal = draw the wall calendar too. */
const RRoom: React.FC<{ crossed?: number; ring?: boolean; cal?: boolean }> = ({ crossed = 0, ring = false, cal = true }) => {
  const f = useCurrentFrame();
  return (
    <g>
      <rect width={1080} height={1920} fill={RZ.wall} />
      {[160, 420, 680, 940].map((x) => <rect key={x} x={x} y={0} width={10} height={1340} fill={RZ.wallDk} opacity={0.6} />)}
      {/* the window, snow falling */}
      <g filter="url(#torn)">
        <rect x={590} y={700} width={280} height={290} fill={RZ.frame} />
        <rect x={610} y={720} width={240} height={250} fill={RZ.win} />
      </g>
      {Array.from({ length: 12 }).map((_, k) => {
        const yy = 720 + ((f * (2 + (k % 3)) + k * 47) % 250);
        return <circle key={k} cx={620 + ((k * 61) % 220)} cy={yy} r={4 + (k % 2) * 2} fill={RZ.snow} opacity={0.9} />;
      })}
      <rect x={720} y={720} width={10} height={250} fill={RZ.frame} />
      <rect x={610} y={840} width={240} height={10} fill={RZ.frame} />
      {/* the door, right, with a gap at the bottom */}
      <g filter="url(#torn)">
        <rect x={900} y={760} width={200} height={575} fill={RZ.door} />
        <rect x={925} y={790} width={150} height={220} fill={RZ.doorDk} opacity={0.5} />
        <rect x={925} y={1050} width={150} height={240} fill={RZ.doorDk} opacity={0.5} />
        <circle cx={925} cy={1060} r={12} fill={CP.mustard} />
      </g>
      <rect x={-20} y={1330} width={1120} height={20} fill={RZ.floorDk} />
      <rect x={-30} y={1340} width={1140} height={640} fill={RZ.floor} filter="url(#torn)" />
      {[1450, 1590, 1760].map((y) => <rect key={y} x={-30} y={y} width={1140} height={6} fill={RZ.floorDk} opacity={0.6} />)}
      {cal && <RCal x={80} y={700} crossed={crossed} ring={ring} />}
    </g>
  );
};
/** The desk; wedge = the play folded under the front right leg, tilt in degrees. */
const RDesk: React.FC<{ tilt?: number; wedge?: boolean; children?: React.ReactNode }> = ({ tilt = 0, wedge = false, children }) => (
  <g transform={`rotate(${tilt} 200 1640)`}>
    <g filter="url(#torn)">
      <rect x={180} y={1290} width={34} height={350} fill={RZ.deskDk} />
      <rect x={740} y={1290} width={34} height={wedge ? 255 : 350} fill={RZ.deskDk} />
      <rect x={140} y={1250} width={680} height={50} fill={RZ.desk} />
      <rect x={140} y={1292} width={680} height={14} fill={RZ.deskDk} />
    </g>
    {wedge && <g filter="url(#tornS)">
      <path d="M690 1545 L830 1548 L836 1642 L684 1640 z" fill={RZ.play} />
      <rect x={684} y={1545} width={150} height={12} fill={CP.red} />
      {[1570, 1590, 1610, 1628].map((y) => <path key={y} d={`M690 ${y} L830 ${y + 2}`} stroke={RZ.playDk} strokeWidth={5} />)}
    </g>}
    {children}
  </g>
);
/** A pencil, (0, 0) is where the hand holds it, pointing up at r = 0. */
const RPencil: React.FC<{ r?: number }> = ({ r = 0 }) => (
  <g transform={`rotate(${r})`} filter="url(#tornS)">
    <rect x={-9} y={-110} width={18} height={130} fill={RZ.pencil} />
    <path d="M-9 -110 L0 -140 L9 -110 z" fill={RZ.playDk} />
    <path d="M-3 -130 L0 -140 L3 -130 z" fill={RZ.lead} />
    <rect x={-9} y={20} width={18} height={16} fill={CP.pink} />
  </g>
);
/** The play, a cream booklet lying on the desk; open 0..1 folds the cover back. */
const RPlay: React.FC<{ x: number; y: number; open?: number; scrib?: number }> = ({ x, y, open = 0, scrib = 0 }) => (
  <g transform={`translate(${x} ${y})`} filter="url(#tornS)">
    {open > 0 && <rect x={-150 * open} y={-36} width={150 * open} height={40} fill={RZ.play} />}
    <rect x={0} y={-36} width={150} height={40} fill={RZ.play} />
    <rect x={0} y={-36} width={150} height={6} fill={open > 0.5 ? RZ.play : CP.red} />
    {open > 0.5 && [0, 1, 2].map((k) => <rect key={k} x={16} y={-28 + k * 10} width={100 - k * 20} height={4} fill={RZ.playDk} />)}
    {scrib > 0 && <path d={`M${20} ${-6} ${Array.from({ length: Math.round(scrib * 10) }).map((_, k) => `l12 ${k % 2 ? -8 : 8}`).join(" ")}`} stroke={RZ.lead} strokeWidth={3} fill="none" />}
  </g>
);
const ResolveScene: React.FC<{ s: Resolve }> = ({ s }) => {
  const f = useCurrentFrame();
  const dur = Math.max(1, Math.round(s.seconds * FPS));
  const sfx: React.ReactNode[] = [];
  let zoom = 1, zx = 540, zy = 1180;
  const MX = 470, S = 0.95;
  let body: React.ReactNode = null;
  if (s.beat === "hook" || s.beat === "jan1") {
    const jan1 = s.beat === "jan1";
    if (jan1) { zoom = 1.18; zy = 1250; }
    const open = jan1 ? cease(f, 4, 14) : 0;
    const scrib = jan1 ? cease(f, 16, dur - 4) : 0;
    const raise = jan1 ? 0 : cease(f, 2, 12);
    const spark = cease(f, 8, 14) - cease(f, 18, 26);
    if (!jan1) sfx.push(<Sfx key="p" name="pop" at={10} vol={0.24} />);
    else sfx.push(<Sfx key="p" name="pop" at={6} vol={0.22} />);
    const wig = jan1 ? 22 * Math.sin(f / 1.6) * (scrib > 0 && scrib < 1 ? 1 : 0) : 0;
    body = (<g>
      <RRoom ring />
      <CMilo x={MX} y={RFOOT} s={S} tote={false} panic={0} talk={jan1 ? 0.2 + 0.2 * Math.abs(Math.sin(f / 3)) : 0} />
      {/* the pencil arm: held high in the hook, writing on the play on January 1st */}
      {jan1
        ? <DArm sx={MX + 70 * S} sy={RFOOT - 395 * S} ang={150 + wig * 0.15} c={CP.navy} len={150}><RPencil r={160} /></DArm>
        : <DArm sx={MX + 70 * S} sy={RFOOT - 395 * S} ang={-10 + 30 * (1 - raise)} c={CP.navy} len={200}><RPencil r={-12} /></DArm>}
      <RDesk>
        <RPlay x={jan1 ? 520 : 470} y={1252} open={open} scrib={scrib} />
        <g filter="url(#tornS)"><rect x={250} y={1180} width={70} height={74} rx={8} fill={RZ.mug} /><path d="M320 1196 q34 0 34 22 q0 22 -34 22" stroke={RZ.mug} strokeWidth={12} fill="none" /></g>
      </RDesk>
      {spark > 0.01 && <g transform={`translate(${jan1 ? 600 : 545} ${1180}) scale(${spark})`} filter="url(#tornS)">
        <path d="M0 -40 L10 -10 L40 0 L10 10 L0 40 L-10 10 L-40 0 L-10 -10 z" fill={CP.mustard} />
      </g>}
    </g>);
  } else if (s.beat === "jan15") {
    // the desk rocks, then settles on the play folded under its leg; Milo squints at one page
    const settle = cease(f, 10, 18);
    const tilt = (1 - settle) * 2.2 * Math.sin(f / 2.2);
    sfx.push(<Sfx key="p" name="pop" at={16} vol={0.26} />);
    zoom = 1 + 0.04 * cease(f, 14, 18) - 0.04 * cease(f, 20, 32);
    body = (<g>
      <RRoom crossed={15} />
      <CMilo x={MX} y={RFOOT} s={S} tote={false} panic={0.35} talk={0.15 + 0.2 * Math.abs(Math.sin(f / 3))} />
      <DArm sx={MX + 70 * S} sy={RFOOT - 395 * S} ang={38} c={CP.navy} len={150}>
        <g filter="url(#tornS)" transform="rotate(-6)"><rect x={-70} y={-150} width={140} height={180} fill={RZ.play} />
          <rect x={-50} y={-126} width={100} height={8} fill={RZ.lead} />
          {[0, 1, 2, 3, 4].map((k) => <rect key={k} x={-50} y={-100 + k * 22} width={100 - (k % 2) * 30} height={5} fill={RZ.playDk} />)}</g>
      </DArm>
      <RDesk tilt={tilt} wedge>
        <g filter="url(#tornS)"><rect x={250} y={1180} width={70} height={74} rx={8} fill={RZ.mug} /><path d="M320 1196 q34 0 34 22 q0 22 -34 22" stroke={RZ.mug} strokeWidth={12} fill="none" /></g>
        <RPencil r={84} />
      </RDesk>
    </g>);
  } else {
    // February: the notice slides under the door; the calendar sheds its pages onto him; then it drops on his head
    const MXF = 560;
    const slide = cease(f, 2, 14);
    const t0 = Math.round(dur * 0.28), hit = Math.round(dur * 0.78);
    const N = 13;
    sfx.push(<Sfx key="n" name="pop" at={12} vol={0.24} />, <Sfx key="w" name="whoosh" at={t0} vol={0.2} />, <Sfx key="h" name="punch" at={hit + 6} vol={0.55} />);
    const calDrop = cease(f, hit, hit + 7);
    zoom = 1 + 0.06 * cease(f, hit + 4, hit + 8) - 0.06 * cease(f, hit + 10, hit + 24);
    const slot = (k: number) => ({ x: MXF - 180 + ((k * 53) % 90) - 45, y: RFOOT - 70 - k * 22, r: ((k * 7) % 15) - 7 });
    const pages: React.ReactNode[] = [];
    let landed = 0;
    for (let k = 0; k < N; k++) {
      const tk = t0 + Math.round((k * (hit - t0)) / N);
      const p = cease(f, tk, tk + 9);
      if (p <= 0) continue;
      if (p >= 1) landed++;
      const sl = slot(k);
      const x = 120 + (sl.x - 120) * p, y = 780 + (sl.y - 780) * p - Math.sin(p * Math.PI) * 120;
      const rr = sl.r + (1 - p) * (k % 2 ? 160 : -160);
      pages.push(<g key={k} transform={`translate(${x} ${y}) rotate(${rr} 180 50)`} filter="url(#tornS)">
        <rect x={0} y={0} width={360} height={100} fill={RZ.cal} />
        {[0, 1, 2, 3, 4, 5].map((c) => <rect key={c} x={18 + c * 56} y={20} width={44} height={60} fill={RZ.grid} opacity={0.55} />)}
      </g>);
    }
    const panic = 0.3 + 0.4 * slide + 0.3 * (landed / N);
    body = (<g>
      <RRoom cal={false} />
      <CMilo x={MXF} y={RFOOT} s={S} tote={false} panic={panic} talk={0.2 + 0.25 * Math.abs(Math.sin(f / 3))} />
      {/* the notice: white paper, a red star, grey lines, slides from under the door to his feet */}
      <g transform={`translate(${940 - slide * 360} ${1330 + slide * 150}) rotate(${-8 + slide * 14})`} filter="url(#tornS)" opacity={f < 2 ? 0 : 1}>
        <rect x={-90} y={-60} width={180} height={120} fill={CP.white} />
        <path d="M-60 -38 l8 18 l20 2 l-15 13 l5 20 l-18 -11 l-18 11 l5 -20 l-15 -13 l20 -2 z" fill={CP.red} />
        {[0, 1, 2].map((k) => <rect key={k} x={-10} y={-34 + k * 22} width={80 - k * 16} height={8} fill={RZ.grid} />)}
      </g>
      {pages}
      {/* the calendar itself, which comes off the wall last and lands on his head */}
      <g transform={`translate(${(MXF - 220) * calDrop} ${(RFOOT - 575 * S - 290 - 700) * calDrop})`}>
        <RCal x={80} y={700} crossed={31} r={calDrop * 12} />
      </g>
    </g>);
  }
  return (
    <AbsoluteFill>
      {sfx}
      <svg viewBox="0 0 1080 1920" style={{ position: "absolute", inset: 0 }}>
        <g transform={`translate(${zx} ${zy}) scale(${zoom}) translate(${-zx} ${-zy})`}>{body}</g>
      </svg>
      {s.beat === "hook" && <CHook lines={s.hook ?? [s.line]} red={s.red} y={250} size={100} />}
    </AbsoluteFill>
  );
};

// ---------- blank: the only line I know is the first one, collage (2026-12-30, "The only line I know is the first one.") ----------
/** Three beats in the sixteen bars design, a paper audition room (a plum wall, a hanging lamp, a red tape X on the
 *  wood floor, the casting director behind a long table with a paper cup and a stack of headshots, pen in hand).
 *  "hook": Milo on his X, chin up, ready. "first": he nails the first line with a big flourish, the casting director
 *  nods and writes, a mustard spark. "second": the second line is gone: his mouth stays open, the room dims, her pen
 *  stops in mid air and she looks up, a slow push in, a drop of sweat. "walls": he says the first line again, louder,
 *  and the walls (two giant script pages) fold in on him like a closing book until only his scarf sticks out of the
 *  seam, waggling. No words after the hook. */
type Blank = { type: "blank"; beat: "hook" | "first" | "second" | "walls"; seconds: number; line: string; accent?: string; in?: StoryTransition;
  hook?: string[]; red?: number[] };
const BZ = { wall: "#5e4558", wallDk: "#4d3848", floor: "#9a6a44", floorDk: "#7a5032", table: "#3b2f2a", tableDk: "#2a211d",
  cup: "#fbf7ee", shot: "#e9e2d2", lamp: "#f6d49a", cord: "#2a211d", page: "#f6f0e2", pageDk: "#d8ccb4", rule: "#c9bca2",
  cd: "#2f6f6a", sweat: "#9fc4d6" };
const BFOOT = 1500;
/** The room: wall panels, a hanging lamp (dim 0..1 darkens its glow), the floor, the red tape X under Milo at tx. */
const BRoom: React.FC<{ dim?: number; tx?: number }> = ({ dim = 0, tx = 380 }) => {
  const f = useCurrentFrame();
  const sway = Math.sin(f / 22) * 1.2;
  return (
    <g>
      <rect width={1080} height={1920} fill={BZ.wall} />
      {[120, 380, 640, 900].map((x) => <rect key={x} x={x} y={640} width={200} height={600} fill={BZ.wallDk} opacity={0.55} filter="url(#torn)" />)}
      <rect x={-20} y={1220} width={1120} height={22} fill={BZ.wallDk} />
      <rect x={-30} y={1236} width={1140} height={760} fill={BZ.floor} filter="url(#torn)" />
      {[1330, 1450, 1610, 1800].map((y) => <rect key={y} x={-30} y={y} width={1140} height={6} fill={BZ.floorDk} opacity={0.6} />)}
      {/* the lamp, hanging into frame below the hook card */}
      <g transform={`rotate(${sway} 540 600)`}>
        <rect x={536} y={600} width={8} height={130} fill={BZ.cord} />
        <path d="M470 760 L540 718 L610 760 z" fill={BZ.cord} filter="url(#tornS)" />
        <ellipse cx={540} cy={764} rx={30} ry={14} fill={BZ.lamp} opacity={1 - 0.6 * dim} />
      </g>
      <path d="M540 770 L180 1500 L900 1500 z" fill={BZ.lamp} opacity={0.1 * (1 - dim)} />
      {/* the red tape X */}
      <g filter="url(#tornS)" opacity={0.95}>
        <rect x={tx - 70} y={BFOOT + 4} width={140} height={18} fill={CP.red} transform={`rotate(14 ${tx} ${BFOOT + 13})`} />
        <rect x={tx - 70} y={BFOOT + 4} width={140} height={18} fill={CP.red} transform={`rotate(-14 ${tx} ${BFOOT + 13})`} />
      </g>
    </g>
  );
};
/** The casting director behind her table; pen: "write" (wiggling on the pad) or "stop" (frozen in mid air, she looks up). */
const BCasting: React.FC<{ pen: "write" | "stop"; nod?: number; stop?: number }> = ({ pen, nod = 0, stop = 0 }) => {
  const f = useCurrentFrame();
  const CX = 850, CY = 1440, CS = 0.76;
  const wig = pen === "write" ? 10 * Math.sin(f / 1.7) : 0;
  const ang = pen === "write" ? -152 + wig : -152 + 60 * stop;
  const len = pen === "write" ? 92 : 92 + 30 * stop;
  const bow = pen === "write" ? 3 + 3 * Math.abs(Math.sin(f / 6)) * nod : -4 * stop;
  return (
    <g transform="translate(-90 0)">
      <g transform={`rotate(${bow} ${CX} ${CY - 200})`}>
        <CPerson x={CX} y={CY} s={CS} outfit="trousers" top={BZ.cd} hairStyle="bun" hair={CP.hair} skin={CP.skin2} arms="down" seed={4} />
        {/* glasses */}
        <g transform={`translate(${CX} ${CY - 498 * CS})`}>
          <circle cx={-22} cy={0} r={17} fill="none" stroke={CP.ink} strokeWidth={5} />
          <circle cx={22} cy={0} r={17} fill="none" stroke={CP.ink} strokeWidth={5} />
          <rect x={-6} y={-3} width={12} height={5} fill={CP.ink} />
        </g>
      </g>
      {/* the table: top, front panel, legs; a pad, the cup, a stack of headshots */}
      <g filter="url(#torn)">
        <rect x={620} y={1196} width={470} height={30} fill={BZ.table} />
        <rect x={640} y={1226} width={430} height={150} fill={BZ.tableDk} />
        <rect x={660} y={1376} width={26} height={150} fill={BZ.tableDk} />
        <rect x={1030} y={1376} width={26} height={150} fill={BZ.tableDk} />
      </g>
      <g filter="url(#tornS)">
        <rect x={700} y={1176} width={130} height={22} fill={CP.white} transform="rotate(-4 765 1187)" />
        <path d="M940 1196 l8 -64 l52 0 l8 64 z" fill={BZ.cup} />
        <rect x={944} y={1150} width={60} height={10} fill={CP.red} />
        {[0, 1, 2].map((k) => <rect key={k} x={1010 + k * 3} y={1184 - k * 7} width={74} height={10} fill={BZ.shot} />)}
      </g>
      {/* her pen arm */}
      <DArm sx={CX - 52} sy={CY - 395 * CS} ang={ang} c={BZ.cd} skin={CP.skin2} len={len}>
        <g filter="url(#tornS)"><rect x={-5} y={-46} width={10} height={52} fill={CP.ink} /><rect x={-5} y={-50} width={10} height={8} fill={CP.red} /></g>
      </DArm>
    </g>
  );
};
/** One giant script page, the wall folding in: side -1 hinged on the left edge, 1 on the right; close 0..1. */
const BPage: React.FC<{ side: -1 | 1; close: number }> = ({ side, close }) => {
  const w = 548 * close;
  if (w < 2) return null;
  const lift = (1 - close) * 160;
  const x0 = side < 0 ? -10 : 1090, x1 = side < 0 ? -10 + w : 1090 - w;
  const top0 = 120, bot0 = 1820;
  const shade = 0.35 * (1 - close);
  const lines = Array.from({ length: 22 }).map((_, k) => {
    const y = 220 + k * 70;
    const t = 0.12 + ((k * 37) % 40) / 100;
    const a = side < 0 ? x0 + 40 : x0 - 40, b = side < 0 ? x1 - w * t : x1 + w * t;
    const ya = y, yb = y + (y < 970 ? 1 : -1) * lift * Math.abs(y - 970) / 850;
    return <path key={k} d={`M${a} ${ya} L${b} ${yb}`} stroke={BZ.rule} strokeWidth={10} strokeLinecap="round" />;
  });
  return (
    <g filter="url(#torn)">
      <path d={`M${x0} ${top0} L${x1} ${top0 + lift} L${x1} ${bot0 - lift} L${x0} ${bot0} z`} fill={BZ.page} />
      <path d={`M${x0} ${top0} L${x1} ${top0 + lift} L${x1} ${bot0 - lift} L${x0} ${bot0} z`} fill={CP.ink} opacity={shade} />
      {lines}
      <path d={`M${x1} ${top0 + lift} L${x1} ${bot0 - lift}`} stroke={BZ.pageDk} strokeWidth={14} />
    </g>
  );
};
const BlankScene: React.FC<{ s: Blank }> = ({ s }) => {
  const f = useCurrentFrame();
  const dur = Math.max(1, Math.round(s.seconds * FPS));
  const sfx: React.ReactNode[] = [];
  let zoom = 1, zx = 540, zy = 1180;
  const MX = 380, S = 0.95;
  let body: React.ReactNode = null;
  let dimOverlay = 0;
  if (s.beat === "hook") {
    body = (<g>
      <BRoom />
      <BCasting pen="write" nod={0} />
      <CMilo x={MX} y={BFOOT} s={S} tote={false} panic={0} />
    </g>);
  } else if (s.beat === "first") {
    // the first line: a big flourish, she nods and writes, a mustard spark
    const up = cease(f, 2, 10);
    const spark = cease(f, 8, 14) - cease(f, dur - 10, dur - 2);
    sfx.push(<Sfx key="p" name="pop" at={9} vol={0.24} />);
    zoom = 1.06; zx = 560; zy = 1200;
    body = (<g>
      <BRoom />
      <BCasting pen="write" nod={1} />
      <g transform={`rotate(${-3 * up} ${MX} ${BFOOT})`}><CMilo x={MX} y={BFOOT} s={S} tote={false} panic={0} talk={0.35 + 0.35 * Math.abs(Math.sin(f / 2.6))} /></g>
      {spark > 0.01 && <g transform={`translate(${MX - 220} ${BFOOT - 720}) scale(${spark}) rotate(${f * 3})`} filter="url(#tornS)">
        <path d="M0 -50 L12 -12 L50 0 L12 12 L0 50 L-12 12 L-50 0 L-12 -12 z" fill={CP.mustard} />
      </g>}
    </g>);
  } else if (s.beat === "second") {
    // the second line is gone: mouth open, the pen stops, she looks up, the room dims, a slow push in
    const stop = cease(f, 3, 9);
    sfx.push(<Sfx key="p" name="pop" at={6} vol={0.2} />);
    zoom = 1 + 0.22 * cease(f, 0, dur); zx = MX; zy = BFOOT - 420;
    dimOverlay = 0.3 * cease(f, 2, 14);
    const drop = ((f - 14) % 28) / 28;
    body = (<g>
      <BRoom dim={cease(f, 2, 14)} />
      <BCasting pen="stop" stop={stop} />
      {/* mouth held open on the line that never comes */}
      <CMilo x={MX} y={BFOOT} s={S} tote={false} panic={0.75 * cease(f, 4, 16)} talk={0.7} />
      {f > 14 && <ellipse cx={MX - 62 * S} cy={BFOOT - 560 * S + drop * 70} rx={9} ry={14} fill={BZ.sweat} opacity={1 - drop} filter="url(#tornS)" />}
    </g>);
  } else {
    // louder, the first line again; the walls fold in like a closing book; only his scarf sticks out
    const MXW = 540;
    const hit = Math.round(dur * 0.8);
    const close = cease(f, Math.round(dur * 0.18), hit);
    sfx.push(<Sfx key="w" name="whoosh" at={Math.round(dur * 0.2)} vol={0.2} />, <Sfx key="h" name="punch" at={hit} vol={0.55} />);
    zoom = 1 + 0.05 * cease(f, hit - 2, hit + 3) - 0.05 * cease(f, hit + 6, hit + 20);
    const shake = f > hit && f < hit + 8 ? Math.sin(f * 3) * 8 : 0;
    const neckY = BFOOT - 380 * S;
    const flap = Math.sin(f / 3) * 10;
    body = (<g transform={`translate(${shake} 0)`}>
      <BRoom tx={MXW} />
      <CMilo x={MXW} y={BFOOT} s={S} tote={false} panic={0.9} talk={0.55 + 0.45 * Math.abs(Math.sin(f / 2))} />
      <BPage side={-1} close={close} />
      <BPage side={1} close={close} />
      {/* the scarf tail, out of the seam once the book is shut */}
      {close > 0.97 && <g filter="url(#tornS)">
        <path d={`M${MXW} ${neckY} q 90 ${flap} 180 ${-flap * 0.5} q 50 ${flap} 90 ${14 + flap}`} stroke={CP.mustard} strokeWidth={58} fill="none" strokeLinecap="round" />
        {[0, 1, 2].map((k) => <rect key={k} x={MXW + 282 + k * 14} y={neckY + 10 + flap} width={8} height={40} fill={CP.mustard} />)}
      </g>}
    </g>);
  }
  return (
    <AbsoluteFill>
      {sfx}
      <svg viewBox="0 0 1080 1920" style={{ position: "absolute", inset: 0 }}>
        <g transform={`translate(${zx} ${zy}) scale(${zoom}) translate(${-zx} ${-zy})`}>{body}</g>
        {dimOverlay > 0 && <rect width={1080} height={1920} fill={CP.ink} opacity={dimOverlay} />}
      </svg>
      {s.beat === "hook" && <CHook lines={s.hook ?? [s.line]} red={s.red} y={250} size={100} />}
    </AbsoluteFill>
  );
};

// ---------- latetext: the director texts at 11pm, collage (2027-01-03, "Director texts at 11pm: quick thing about tomorrow.") ----------
/** Fake text chat in the sixteen bars design. Milo in bed at night (a dark blue bedroom, a window with the moon, a
 *  headboard and pillow, a plum blanket), holding up a big paper phone on the right. The chat is the picture: torn
 *  paper bubbles, the director's in white, his in red.
 *  "hook": the director's bubble "hey, quick thing about tomorrow" and the paper typing dots, the hook card on top.
 *  "dots": the dots type, stop, type again; a slow push in on the phone, his eyes go wide.
 *  "pile": his replies stack up faster than he can stop his thumbs, the chat climbs out of the top of the phone
 *  into a leaning tower (a pop on each, at `at` frames).
 *  "topple": the reply lands at the bottom ("can you bring the blue scarf from home?", at `hitAt`), then the tower of
 *  his own bubbles topples onto him in bed (punch, at `fallAt`), only the mustard scarf sticks out of the heap.
 *  No words after the hook except the bubbles. */
type LateText = { type: "latetext"; beat: "hook" | "dots" | "pile" | "topple"; seconds: number; line: string; accent?: string; in?: StoryTransition;
  hook?: string[]; red?: number[]; /** pile: scene frame each reply lands */ at?: number[]; /** topple: the reply lands */ hitAt?: number;
  /** topple: the tower falls */ fallAt?: number };
const LT = { wall: "#1c2540", wallDk: "#151c33", moon: "#f3e6b8", win: "#2c3a63", head: "#6a4a33", headDk: "#4e3524", pillow: "#efe6d4",
  blanket: "#6b3a5a", blanketDk: "#552c47", phone: "#17181c", screen: "#f6efe1", me: "#c8361b", them: "#ffffff", glow: "#fff1c4" };
const LT_SIZE = 38, LT_GAP = 16, LT_TOP = 768, LT_BOTTOM = 1262;
type LTMsg = { lines: string[]; me?: boolean };
const LT_DIR: LTMsg = { lines: ["hey, quick thing", "about tomorrow"] };
const LT_MINE: LTMsg[] = [
  { lines: ["of course!"], me: true }, { lines: ["is everything ok?"], me: true }, { lines: ["am I recast?"], me: true },
  { lines: ["I can do", "an accent"], me: true }, { lines: ["by thursday!"], me: true },
];
const LT_REPLY: LTMsg = { lines: ["can you bring", "the blue scarf", "from home?"] };
const ltH = (m: LTMsg) => 34 + m.lines.length * LT_SIZE * 1.16;
const ltW = (m: LTMsg) => Math.min(480, Math.max(...m.lines.map((l) => l.length)) * LT_SIZE * 0.62 + 56);
/** One torn paper bubble; (x, y) is its top left corner. */
const LTBubble: React.FC<{ m: LTMsg; x: number; y: number; pop?: number }> = ({ m, x, y, pop = 1 }) => {
  const w = ltW(m), h = ltH(m);
  const ox = m.me ? x + w : x, oy = y + h;
  return (
    <g transform={`translate(${ox} ${oy}) scale(${0.55 + 0.45 * pop}) translate(${-ox} ${-oy})`} opacity={Math.min(1, pop * 1.6)}>
      <g filter="url(#tornS)">
        <rect x={x} y={y} width={w} height={h} rx={26} fill={m.me ? LT.me : LT.them} />
        <path d={m.me ? `M${x + w - 34} ${y + h - 4} l 30 18 l -6 -30 z` : `M${x + 34} ${y + h - 4} l -30 18 l 6 -30 z`} fill={m.me ? LT.me : LT.them} />
      </g>
      {m.lines.map((l, k) => (
        <text key={k} x={x + 28} y={y + 17 + LT_SIZE * (k + 0.86) * 1.16} fontFamily="ArchivoBlack" fontSize={LT_SIZE} fill={m.me ? CP.white : CP.ink}>{l}</text>
      ))}
    </g>
  );
};
/** The typing dots, in a small white bubble. */
const LTDots: React.FC<{ x: number; y: number; show: number }> = ({ x, y, show }) => {
  const f = useCurrentFrame();
  if (show <= 0.02) return null;
  return (
    <g opacity={show} filter="url(#tornS)">
      <rect x={x} y={y} width={150} height={74} rx={30} fill={LT.them} />
      {[0, 1, 2].map((k) => <circle key={k} cx={x + 42 + k * 33} cy={y + 37 - 7 * Math.max(0, Math.sin((f - k * 4) / 3))} r={11} fill={CP.ink} opacity={0.45 + 0.55 * Math.max(0, Math.sin((f - k * 4) / 3))} />)}
    </g>
  );
};
/** The bedroom: wall, the window with the moon, the headboard and pillow. Drawn wider than the frame for zooms. */
const LTRoom: React.FC = () => (
  <g>
    <rect x={-300} y={-200} width={1680} height={2400} fill={LT.wall} />
    <g filter="url(#torn)">
      <rect x={110} y={560} width={280} height={250} fill={LT.wallDk} />
      <rect x={126} y={576} width={248} height={218} fill={LT.win} />
      <circle cx={300} cy={640} r={38} fill={LT.moon} />
      <circle cx={286} cy={630} r={34} fill={LT.win} />
      <rect x={246} y={576} width={8} height={218} fill={LT.wallDk} /><rect x={126} y={682} width={248} height={8} fill={LT.wallDk} />
    </g>
    {[[170, 610], [210, 740], [340, 760]].map(([x, y]) => <circle key={x} cx={x} cy={y} r={4} fill={LT.moon} opacity={0.8} />)}
    <g filter="url(#torn)">
      <path d="M110 1240 L 110 930 Q 110 870 170 870 L 400 870 Q 460 870 460 930 L 460 1240 z" fill={LT.head} />
      <rect x={140} y={900} width={290} height={14} fill={LT.headDk} opacity={0.7} />
      <rect x={160} y={952} width={230} height={130} rx={30} fill={LT.pillow} />
    </g>
  </g>
);
/** The blanket over his lap and the foot of the bed (drawn over Milo). */
const LTBlanket: React.FC = () => (
  <g filter="url(#torn)">
    <rect x={-200} y={1480} width={1480} height={500} fill={LT.headDk} />
    <path d="M90 1200 Q 300 1160 560 1190 Q 820 1220 1100 1180 L 1100 1500 L 90 1500 z" fill={LT.blanket} />
    <path d="M120 1260 Q 420 1230 700 1262 Q 900 1284 1100 1250" stroke={LT.blanketDk} strokeWidth={14} fill="none" />
  </g>
);
/** The paper phone: body and screen, a round avatar in the header. Bubbles are drawn by the scene, unclipped. */
const LTPhone: React.FC = () => (
  <g>
    <g filter="url(#torn)">
      <rect x={430} y={660} width={470} height={632} rx={52} fill={LT.phone} />
      <rect x={450} y={684} width={430} height={588} rx={34} fill={LT.screen} />
    </g>
    <g filter="url(#tornS)">
      <rect x={450} y={684} width={430} height={66} fill="#e6dcc8" />
      <circle cx={494} cy={717} r={22} fill={CP.navy} />
      <rect x={530} y={708} width={120} height={18} rx={9} fill="#b9ad96" />
    </g>
  </g>
);
/** Where each bubble sits: the chat flows down from the top of the screen; when it is taller than the screen it
 *  is pushed up, out of the top of the phone. p[i] is how far message i has arrived (0..1). */
const ltLayout = (msgs: LTMsg[], p: number[]) => {
  const ys: number[] = [];
  let y = LT_TOP;
  msgs.forEach((m, i) => { ys.push(y); y += (ltH(m) + LT_GAP) * (p[i] ?? 0); });
  const shift = Math.max(0, y - LT_GAP - LT_BOTTOM);
  return ys.map((v) => v - shift);
};
const ltX = (m: LTMsg) => (m.me ? 864 - ltW(m) : 466);
const LateTextScene: React.FC<{ s: LateText }> = ({ s }) => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  const dur = Math.max(1, Math.round(s.seconds * FPS));
  const sfx: React.ReactNode[] = [];
  let zoom = 1, zx = 540, zy = 1000, shake = 0, panic = 0.35;
  let chat: React.ReactNode = null, heap: React.ReactNode = null, buried = false;
  const arr = (at: number) => (f < at ? 0 : spring({ frame: f - at, fps, config: { damping: 12, mass: 0.5 } }));
  if (s.beat === "hook" || s.beat === "dots") {
    let dots = 1;
    if (s.beat === "dots") {
      const a = Math.round(dur * 0.38), b = Math.round(dur * 0.62);
      dots = f < a ? 1 : f < b ? 1 - cease(f, a, a + 3) : cease(f, b, b + 3);
      zoom = 1 + 0.12 * cease(f, 0, dur); zx = 660; zy = 900; panic = 0.35 + 0.6 * cease(f, a, b);
    }
    const y0 = LT_TOP;
    chat = (<g><LTBubble m={LT_DIR} x={ltX(LT_DIR)} y={y0} /><LTDots x={466} y={y0 + ltH(LT_DIR) + LT_GAP} show={dots} /></g>);
  } else if (s.beat === "pile") {
    const at = s.at ?? LT_MINE.map((_, i) => Math.round(dur * (0.06 + i * 0.18)));
    const p = [1, ...at.map(arr)];
    const msgs = [LT_DIR, ...LT_MINE];
    const ys = ltLayout(msgs, p);
    at.forEach((a, i) => sfx.push(<Sfx key={`p${i}`} name="pop" at={a} vol={0.16} />));
    const n = p.reduce((t, v) => t + v, 0);
    const lean = -Math.max(0, n - 3) * 1.4 + Math.sin(f / 5) * Math.max(0, n - 4) * 0.8;
    panic = Math.min(1, 0.5 + n * 0.1);
    zoom = 1 - 0.06 * cease(f, at[2] ?? 0, dur); zx = 600; zy = 1100;
    chat = (<g transform={`rotate(${lean} 864 ${LT_BOTTOM})`}>{msgs.map((m, i) => p[i] > 0 && <LTBubble key={i} m={m} x={ltX(m)} y={ys[i]} pop={p[i]} />)}</g>);
  } else {
    const hitAt = s.hitAt ?? Math.round(dur * 0.12), fallAt = s.fallAt ?? Math.round(dur * 0.62);
    const msgs = [LT_DIR, ...LT_MINE, LT_REPLY];
    const pr = arr(hitAt);
    const ys = ltLayout(msgs, [1, 1, 1, 1, 1, 1, pr]);
    sfx.push(<Sfx key="r" name="pop" at={hitAt} vol={0.22} />);
    sfx.push(<Sfx key="f" name="punch" at={fallAt + 8} vol={0.45} />);
    const lean = -7 + Math.sin(f / 5) * 0.8 - (f >= hitAt ? 2 * pr : 0);
    // where each falling bubble lands, over Milo in bed (centre x, y, rotation)
    const H: [number, number, number][] = [[250, 1000, -24], [330, 1090, 16], [190, 1130, -38], [400, 1170, 28], [280, 1190, -8], [170, 1040, 34]];
    const tower = msgs.slice(0, 6);
    panic = f < fallAt ? 0.9 : 1;
    zoom = 0.94; zx = 560; zy = 1100;
    if (f >= fallAt + 8) shake = Math.max(0, 1 - (f - fallAt - 8) / 10) * Math.sin(f * 2.3) * 12;
    buried = f >= fallAt + 8;
    chat = (<g>
      {tower.map((m, i) => {
        const k = cease(f, fallAt + (5 - i) * 1.2, fallAt + (5 - i) * 1.2 + 9);
        const sx = ltX(m) + ltW(m) / 2, sy = ys[i] + ltH(m) / 2;
        const [ex, ey, er] = H[i];
        const cx = sx + (ex - sx) * k, cy = sy + (ey - sy) * k - Math.sin(k * Math.PI) * 60;
        const rot = (1 - k) * lean + k * er;
        return (<g key={i} transform={`translate(${cx - sx} ${cy - sy}) rotate(${rot} ${sx} ${sy})`}><LTBubble m={m} x={ltX(m)} y={ys[i]} /></g>);
      })}
      {pr > 0 && <LTBubble m={LT_REPLY} x={ltX(LT_REPLY)} y={ys[6]} pop={pr} />}
    </g>);
    // the scarf end sticking out of the heap
    if (buried) heap = (<g filter="url(#tornS)" transform={`rotate(${32 + Math.sin(f / 4) * 4} 380 1110)`}><rect x={366} y={980} width={30} height={140} fill={CP.mustard} /></g>);
  }
  // in the topple the heap is in `chat` (drawn after Milo); before the fall Milo is in front of nothing
  return (
    <AbsoluteFill>
      {sfx}
      <svg viewBox="0 0 1080 1920" style={{ position: "absolute", inset: 0 }}>
        <g transform="translate(620 1060) scale(1.08) translate(-620 -1060)"><g transform={`translate(${shake} 0) translate(${zx} ${zy}) scale(${zoom}) translate(${-zx} ${-zy})`}>
          <LTRoom />
          {!buried && <path d="M440 820 L 300 1000 L 300 1060 L 440 1160 z" fill={LT.glow} opacity={0.12} />}
          <CMilo x={275} y={1335} s={0.6} tote={false} panic={panic} />
          <LTBlanket />
          <LTPhone />
          {chat}
          {heap}
        </g></g>
      </svg>
      {s.beat === "hook" && <CHook lines={s.hook ?? [s.line]} red={s.red} y={240} size={84} />}
    </AbsoluteFill>
  );
};

// ---------- flood: January, every audition notice drops at once, collage (2027-01-06, "January. Every audition notice drops at once.") ----------
/** Three beats in the sixteen bars design. Milo's kitchen on a January morning: a butter yellow wall, a window
 *  with low sun and a bare branch, a wooden table with a mug of coffee and his phone lying flat.
 *  "hook": Milo's face close up, calm, the mug raised under his chin, morning light; the hook card.
 *  "one": Milo at the table; the phone lights up and ONE paper notice pops out of it (pop at `at`), he sips, pleased.
 *  "ten": the phone buzzes itself across the table (shakes, slides), ten notices pop out in a fan (pops at `at`
 *  and `at2`), the mug wobbles, Milo's eyebrows go up.
 *  "avalanche": notices pour out of the phone in a fountain (punch at `at`), the mug tips and spills, the pile
 *  climbs over the table and buries him until only the end of his scarf sticks out, waving. No words after the hook;
 *  the notices are blank paper with ink bars and a red corner, never readable text. */
type Flood = { type: "flood"; beat: "hook" | "one" | "ten" | "avalanche"; seconds: number; line: string; accent?: string; in?: StoryTransition;
  hook?: string[]; red?: number[]; at?: number; at2?: number };
const FL = { wall: "#f1cf7a", wallDk: "#e3b95c", sun: "#fff3c4", win: "#bfe0ef", frame: "#fbf7ee", branch: "#5a3a22",
  table: "#a86a3c", tableDk: "#7f4d29", tableLt: "#c08250", mug: "#2f6f68", coffee: "#4a2c1a", phone: "#1f2a2a", lit: "#f6d9a0",
  paper: "#fbf7ee", paper2: "#f3ead8", tile: "#e9dcc0" };
/** The kitchen: yellow wall, a window with low sun and a bare branch, a strip of tiles. */
const FLKitchen: React.FC = () => (
  <g>
    <rect x={-300} y={-200} width={1680} height={2400} fill={FL.wall} />
    <g filter="url(#torn)">
      <rect x={560} y={330} width={380} height={470} fill={FL.frame} />
      <rect x={584} y={354} width={332} height={422} fill={FL.win} />
      <circle cx={820} cy={470} r={70} fill={FL.sun} />
      <path d="M584 640 Q 700 600 760 520 L 770 530 Q 716 618 584 662 z" fill={FL.branch} />
      <path d="M690 590 L 650 520 L 662 514 L 702 584 z" fill={FL.branch} />
      <rect x={744} y={354} width={12} height={422} fill={FL.frame} />
      <rect x={584} y={560} width={332} height={12} fill={FL.frame} />
    </g>
    {/* the low sun falling across the wall */}
    <path d="M584 776 L 916 776 L 700 1300 L 250 1300 z" fill={FL.sun} opacity={0.35} />
    <g filter="url(#tornS)">
      {Array.from({ length: 12 }).map((_, k) => <rect key={k} x={-40 + k * 96} y={1120} width={88} height={60} fill={FL.tile} opacity={0.9} />)}
    </g>
  </g>
);
/** The table, front edge at y = top; covers everything below it. */
const FLTable: React.FC<{ top?: number }> = ({ top = 1290 }) => (
  <g filter="url(#torn)">
    <rect x={-300} y={top} width={1680} height={44} fill={FL.tableLt} />
    <rect x={-300} y={top + 44} width={1680} height={1200} fill={FL.table} />
    <rect x={-300} y={top + 44} width={1680} height={18} fill={FL.tableDk} />
  </g>
);
/** A mug of coffee; (x, y) = middle of its base; r tips it (degrees, around the base corner). */
const FLMug: React.FC<{ x: number; y: number; s?: number; r?: number; steam?: boolean }> = ({ x, y, s = 1, r = 0, steam = true }) => {
  const f = useCurrentFrame();
  return (
    <g transform={`translate(${x} ${y}) scale(${s}) rotate(${r} 50 0)`}>
      {steam && r < 10 && [-18, 14].map((dx, k) => (
        <path key={k} d={`M${dx} -140 q 14 -24 0 -48 t 0 -48`} stroke="#ffffff" strokeWidth={8} fill="none" strokeLinecap="round"
          opacity={0.55 + 0.25 * Math.sin((f + k * 20) / 8)} transform={`translate(${Math.sin((f + k * 13) / 10) * 6} 0)`} />
      ))}
      <g filter="url(#torn)">
        <rect x={44} y={-100} width={40} height={64} rx={20} fill="none" stroke={FL.mug} strokeWidth={14} />
        <rect x={-50} y={-120} width={100} height={120} rx={12} fill={FL.mug} />
        <ellipse cx={0} cy={-118} rx={44} ry={10} fill={FL.coffee} />
      </g>
    </g>
  );
};
/** A blank audition notice: paper, ink bars, a red corner. No readable words. */
const FLNotice: React.FC<{ x: number; y: number; r?: number; s?: number; k?: number }> = ({ x, y, r = 0, s = 1, k = 0 }) => (
  <g transform={`translate(${x} ${y}) rotate(${r}) scale(${s})`} filter="url(#tornS)">
    <rect x={-60} y={-78} width={120} height={156} fill={k % 3 === 1 ? FL.paper2 : FL.paper} />
    <rect x={-42} y={-58} width={60} height={12} fill={CP.ink} opacity={0.75} />
    <rect x={-42} y={-32} width={84} height={7} fill={CP.ink} opacity={0.3} />
    <rect x={-42} y={-16} width={74} height={7} fill={CP.ink} opacity={0.3} />
    <rect x={-42} y={0} width={80} height={7} fill={CP.ink} opacity={0.3} />
    <path d="M38 -78 L 60 -78 L 60 -56 z" fill={CP.red} />
  </g>
);
/** The phone lying flat on the table; lit > 0 lights the screen. */
const FLPhone: React.FC<{ x: number; y: number; lit?: number; r?: number }> = ({ x, y, lit = 0, r = 0 }) => (
  <g transform={`translate(${x} ${y}) rotate(${r})`} filter="url(#tornS)">
    <path d="M-86 -12 L 86 -12 L 100 18 L -100 18 z" fill={FL.phone} />
    <path d="M-76 -8 L 76 -8 L 86 12 L -86 12 z" fill={FL.lit} opacity={0.15 + 0.85 * lit} />
    {lit > 0 && <ellipse cx={0} cy={-6} rx={120 * lit} ry={28 * lit} fill={FL.lit} opacity={0.25 * lit} />}
  </g>
);
const FloodScene: React.FC<{ s: Flood }> = ({ s }) => {
  const f = useCurrentFrame();
  const dur = Math.max(1, Math.round(s.seconds * FPS));
  const sfx: React.ReactNode[] = [];
  let body: React.ReactNode = null;
  let zoom = 1, zx = 540, zy = 1000, shake = 0;
  const TOP = 1290; // the table's front edge
  const MX = 560;   // Milo sits behind the table
  const milo = (panic: number, talk = 0) => <CMilo x={MX} y={TOP + 250} s={1} tote={false} panic={panic} talk={talk} />;
  /** his hand bringing the mug up to sip (sip 0..1) */
  const sipMug = (sip: number) => {
    const hx = MX - 150 + 70 * sip, hy = TOP - 30 - 200 * sip;
    return (
      <g>
        <FLMug x={hx + 10} y={hy + 40} s={0.9} />
        <g filter="url(#torn)">
          <path d={`M${MX - 92} ${TOP - 150 + 250 - 250} L ${hx - 20} ${hy + 10}`} stroke={CP.navy} strokeWidth={40} strokeLinecap="round" />
          <circle cx={hx - 18} cy={hy + 8} r={22} fill={CP.skin} />
        </g>
      </g>
    );
  };
  if (s.beat === "hook") {
    zoom = 1 + 0.04 * cease(f, 0, dur); zx = 540; zy = 1080;
    body = (<g>
      <FLKitchen />
      <g transform="translate(540 2250) scale(2.3)">
        <g transform="translate(-540 -2250)"><CMilo x={540} y={2250} s={1} tote={false} panic={0} /></g>
      </g>
      {/* the mug raised under his chin, steam curling, a hand round it */}
      <FLMug x={770} y={1430} s={2.1} />
      <g filter="url(#torn)"><circle cx={660} cy={1310} r={46} fill={CP.skin} /></g>
    </g>);
  } else if (s.beat === "one") {
    const at = s.at ?? Math.round(dur * 0.22);
    const lit = f >= at ? Math.max(0.35, 1 - (f - at) / 40) : 0;
    const out = cease(f, at, at + 10);
    const sip = cease(f, at + 18, at + 34) * (1 - cease(f, dur - 14, dur - 2));
    sfx.push(<Sfx key="p" name="pop" at={at} vol={0.26} />);
    zoom = 1.12 + 0.04 * cease(f, 0, dur); zx = 520; zy = 1150;
    body = (<g>
      <FLKitchen />
      {milo(0, 0)}
      {sipMug(sip)}
      <FLTable top={TOP} />
      <FLPhone x={300} y={TOP + 20} lit={lit} />
      {out > 0 && <FLNotice x={300} y={TOP - 20 - 150 * out} r={-6 * out} s={0.4 + 0.6 * out} />}
    </g>);
  } else if (s.beat === "ten") {
    const at = s.at ?? 6, at2 = s.at2 ?? Math.round(dur * 0.45);
    const buzz = f >= at ? Math.sin(f * 2.4) * 7 : 0;
    const slide = 260 * cease(f, at, dur - 4);
    const px = 300 + slide;
    const wob = f >= at ? Math.sin(f / 2.2) * 9 * cease(f, at, at + 8) : 0;
    sfx.push(<Sfx key="p1" name="pop" at={at} vol={0.24} />);
    sfx.push(<Sfx key="p2" name="pop" at={at2} vol={0.24} />);
    zoom = 1.12 + 0.06 * cease(f, 0, dur); zx = 540; zy = 1150;
    // ten notices fan out of the phone, the first five at `at`, the rest at `at2`, and settle on the table around it
    const notes = Array.from({ length: 10 }).map((_, k) => {
      const t0 = k < 5 ? at + k * 2 : at2 + (k - 5) * 2;
      const p = cease(f, t0, t0 + 9);
      if (p <= 0) return null;
      const ang = -70 + k * 15;
      // they land on the table around the phone, below his face, in a spreading heap
      const side = k % 2 === 0 ? -1 : 1;
      const tx = px + side * (110 + ((k * 37) % 5) * 55);
      const ty = TOP - 30 - ((k * 13) % 4) * 38;
      return <FLNotice key={k} k={k} x={px + (tx - px) * p} y={TOP + (ty - TOP) * p} r={ang * 0.5 * p} s={0.35 + 0.5 * p} />;
    });
    body = (<g>
      <FLKitchen />
      {milo(0.55, 0)}
      <FLTable top={TOP} />
      <FLMug x={760} y={TOP + 14} s={0.9} r={wob} />
      <g transform={`translate(${buzz} 0)`}><FLPhone x={px} y={TOP + 20} lit={f >= at ? 1 : 0.2} r={buzz * 0.6} /></g>
      {notes}
    </g>);
  } else {
    const at = s.at ?? 4;
    const pour = cease(f, at, at + 6);
    const rise = cease(f, at + 4, Math.min(dur - 10, at + 40));
    const tip = cease(f, at + 6, at + 14);
    sfx.push(<Sfx key="u" name="punch" at={at} vol={0.38} />);
    if (f >= at && f < at + 8) shake = (1 - (f - at) / 8) * Math.sin(f * 2.6) * 9;
    zoom = 1.12 + 0.4 * cease(f, Math.min(dur - 16, at + 34), dur - 2); zx = 600; zy = 1000;
    const PX = 420;
    // the fountain: notices flying out of the phone on arcs and landing on the pile
    const fly = f >= at ? Array.from({ length: 34 }).map((_, k) => {
      const t0 = at + (k * 37) % 30, life = 14;
      const p = (f - t0) / life;
      if (p < 0 || p > 1) return null;
      const dx = ((k * 53) % 11 - 5) * 60;
      const x = PX + dx * p, y = TOP - 40 - 520 * p * (1 - p) * 2 + 140 * p * p - 160 * rise;
      return <FLNotice key={k} k={k} x={x} y={y} r={(k * 47) % 60 - 30 + 180 * p} s={0.7} />;
    }) : null;
    // the pile: a mound of paper that climbs from the table to over his head
    const pileTop = TOP + 40 - 470 * rise;
    const pile = (
      <g>
        <path d={`M-300 ${TOP + 200} L -300 ${pileTop + 240} Q 200 ${pileTop + 40} ${MX} ${pileTop} Q 920 ${pileTop + 40} 1380 ${pileTop + 260} L 1380 ${TOP + 200} z`} fill={FL.paper2} filter="url(#torn)" />
        {Array.from({ length: 40 }).map((_, k) => {
          const x = -120 + (k * 97) % 1320, band = (k * 31) % 5;
          const edge = pileTop + 30 + Math.pow((x - MX) / 900, 2) * 260;
          const y = edge + band * 60;
          return y < TOP + 240 ? <FLNotice key={k} k={k} x={x} y={y} r={(k * 41) % 70 - 35} s={0.8} /> : null;
        })}
      </g>
    );
    const buried = rise > 0.92;
    body = (<g>
      <FLKitchen />
      {milo(0.9, 0)}
      <FLTable top={TOP} />
      <FLMug x={780} y={TOP + 14} s={0.9} r={100 * tip} steam={false} />
      {tip > 0.5 && <ellipse cx={900} cy={TOP + 22} rx={90 * tip} ry={12} fill={FL.coffee} filter="url(#tornS)" />}
      <FLPhone x={PX} y={TOP + 20} lit={1} />
      {pour > 0 && pile}
      {fly}
      {/* only the end of his scarf sticks out of the top, waving */}
      {buried && (
        <g transform={`translate(${MX + 60} ${pileTop + 20}) rotate(${Math.sin(f / 4) * 12})`} filter="url(#torn)">
          <rect x={-22} y={-150} width={44} height={170} fill={CP.mustard} />
          <rect x={-22} y={-150} width={44} height={14} fill="#c98f1f" />
        </g>
      )}
    </g>);
  }
  return (
    <AbsoluteFill>
      {sfx}
      <svg viewBox="0 0 1080 1920" style={{ position: "absolute", inset: 0 }}>
        <g transform={`translate(${shake} 0) translate(${zx} ${zy}) scale(${zoom}) translate(${-zx} ${-zy})`}>{body}</g>
      </svg>
      {s.beat === "hook" && <CHook lines={s.hook ?? [s.line]} red={s.red} y={260} size={86} />}
    </AbsoluteFill>
  );
};

// ---------- firstback: types of actors at the first rehearsal back, collage (2027-01-05, "Types of actors at the first rehearsal back.") ----------
/** Types of, in the sixteen bars design. The rehearsal room after the holidays: a January blue wall, a tall window with
 *  snow falling, warm boards with spike tape marks, a ring of orange folding chairs.
 *  "hook": Milo's face close up, a guilty smile, a closed script under his arm, the snowy window behind; the hook card.
 *  "types": the ring of chairs; one actor holds her script upside down (pop as she turns it the wrong way), then a second
 *  one pops in eating leftovers out of a plastic tub, the fork going up and down (pop at `at`).
 *  "accent": a third one arrives with a suitcase covered in stickers and a beret, a wavy speech bubble with no words
 *  (pop), the other two lean away from him.
 *  "blank": the director with a clipboard; Milo's hand shoots up alone (punch at `at`), then his script drops open and
 *  the pages are blank, still in their shiny shop wrap with a price sticker (pop at `openAt`); the push in lands on
 *  the blank pages. No words after the hook. */
type FirstBack = { type: "firstback"; beat: "hook" | "types" | "accent" | "blank"; seconds: number; line: string; accent?: string; in?: StoryTransition;
  hook?: string[]; red?: number[]; at?: number; openAt?: number };
const FB = { wall: "#3f5a72", wallDk: "#334a5f", win: "#cfe0ee", frame: "#f3ead8", floor: "#b07a4a", floorDk: "#936239", tape: "#e2a72a",
  chair: "#d4622b", chairDk: "#a94a1c", tub: "#e9f1f3", lid: "#4d9bb8", food: "#d98b3a", case: "#2f6f68", beret: "#2a2a35", wrap: "#ffffff" };
/** The room: wall, the snowy window, the boards, a few spike tape marks. */
const FBRoom: React.FC = () => {
  const f = useCurrentFrame();
  return (
    <g>
      <rect x={-300} y={-200} width={1680} height={2400} fill={FB.wall} />
      <rect x={-300} y={1000} width={1680} height={60} fill={FB.wallDk} />
      <g filter="url(#torn)">
        <rect x={600} y={360} width={360} height={520} fill={FB.frame} />
        <rect x={624} y={384} width={312} height={472} fill={FB.win} />
        <rect x={774} y={384} width={12} height={472} fill={FB.frame} />
        <rect x={624} y={614} width={312} height={12} fill={FB.frame} />
        <rect x={624} y={800} width={312} height={56} fill="#ffffff" />
      </g>
      {Array.from({ length: 14 }).map((_, k) => {
        const x = 634 + ((k * 73) % 296), y = 390 + ((f * (1.4 + (k % 3) * 0.5) + k * 61) % 420);
        return <circle key={k} cx={x + Math.sin((f + k * 9) / 12) * 6} cy={y} r={5 + (k % 3)} fill="#ffffff" opacity={0.9} />;
      })}
      <rect x={-300} y={1060} width={1680} height={1200} fill={FB.floor} filter="url(#torn)" />
      {[1180, 1320, 1480].map((y) => <rect key={y} x={-300} y={y} width={1680} height={6} fill={FB.floorDk} opacity={0.6} />)}
      <g filter="url(#tornS)">
        <rect x={120} y={1540} width={90} height={16} fill={FB.tape} transform="rotate(8 165 1548)" />
        <rect x={860} y={1500} width={90} height={16} fill={FB.tape} transform="rotate(-10 905 1508)" />
        <rect x={470} y={1620} width={16} height={80} fill={FB.tape} />
      </g>
    </g>
  );
};
/** An orange folding chair, seen from the front; (x, y) = middle of its feet. */
const FBChair: React.FC<{ x: number; y: number; s?: number }> = ({ x, y, s = 1 }) => (
  <g transform={`translate(${x} ${y}) scale(${s})`} filter="url(#torn)">
    <rect x={-70} y={-330} width={140} height={120} rx={14} fill={FB.chair} />
    <rect x={-66} y={-210} width={14} height={210} fill={FB.chairDk} />
    <rect x={52} y={-210} width={14} height={210} fill={FB.chairDk} />
    <rect x={-84} y={-190} width={168} height={34} rx={10} fill={FB.chair} />
  </g>
);
/** A closed script; with `open` it lies open and blank under a shiny shop wrap with a price sticker. */
const FBScript: React.FC<{ x: number; y: number; r?: number; s?: number; open?: number }> = ({ x, y, r = 0, s = 1, open = 0 }) => (
  <g transform={`translate(${x} ${y}) rotate(${r}) scale(${s})`}>
    {open < 0.5 ? (
      <g filter="url(#tornS)"><rect x={-60} y={-80} width={120} height={160} fill={CP.white} /><rect x={-60} y={-80} width={14} height={160} fill={CP.ink} opacity={0.75} />
        <rect x={-30} y={-46} width={70} height={10} fill={CP.ink} opacity={0.3} /></g>
    ) : (
      <g>
        <g filter="url(#tornS)">
          <rect x={-130} y={-90} width={128} height={180} fill={CP.white} />
          <rect x={2} y={-90} width={128} height={180} fill={CP.white} />
          <rect x={-3} y={-90} width={6} height={180} fill={CP.ink} opacity={0.35} />
        </g>
        {/* the shop wrap: a translucent sheet with two glints, and the price sticker */}
        <rect x={-140} y={-100} width={280} height={200} rx={10} fill={FB.wrap} opacity={0.28 * open} />
        <path d="M-110 -80 L -60 -80 L -120 40 L -140 40 z" fill={FB.wrap} opacity={0.55 * open} />
        <path d="M60 -90 L 90 -90 L 40 10 L 20 10 z" fill={FB.wrap} opacity={0.45 * open} />
        <circle cx={92} cy={58} r={26} fill={CP.red} opacity={open} filter="url(#tornS)" />
      </g>
    )}
  </g>
);
/** A plastic tub of leftovers with a fork. */
const FBTub: React.FC<{ x: number; y: number; fork: number }> = ({ x, y, fork }) => (
  <g transform={`translate(${x} ${y})`} filter="url(#tornS)">
    <path d="M-46 -20 L 46 -20 L 38 34 L -38 34 z" fill={FB.tub} />
    <path d="M-40 -20 Q 0 -44 40 -20 z" fill={FB.food} />
    <rect x={-50} y={30} width={100} height={10} fill={FB.lid} transform="rotate(-10 0 35)" />
    <g transform={`translate(10 ${-30 - fork * 70})`}><rect x={-3} y={-60} width={6} height={80} fill="#9aa7ad" /><rect x={-10} y={-70} width={20} height={14} fill="#9aa7ad" /></g>
  </g>
);
/** The suitcase covered in stickers. */
const FBCase: React.FC<{ x: number; y: number }> = ({ x, y }) => (
  <g transform={`translate(${x} ${y})`} filter="url(#torn)">
    <rect x={-80} y={-150} width={160} height={150} rx={14} fill={FB.case} />
    <rect x={-26} y={-176} width={52} height={30} rx={10} fill="none" stroke={CP.ink} strokeWidth={10} />
    <circle cx={-40} cy={-100} r={22} fill={CP.mustard} /><rect x={6} y={-120} width={50} height={34} fill={CP.red} transform="rotate(12 31 -103)" />
    <rect x={-50} y={-56} width={60} height={28} fill={CP.cream} transform="rotate(-8 -20 -42)" /><circle cx={44} cy={-44} r={18} fill={CP.pink} />
  </g>
);
/** A wavy speech bubble with no words: the new accent. */
const FBBubble: React.FC<{ x: number; y: number; k: number }> = ({ x, y, k }) => (
  <g transform={`translate(${x} ${y}) scale(${k})`} filter="url(#tornS)">
    <ellipse cx={0} cy={0} rx={150} ry={92} fill={CP.cream} />
    <path d="M-60 70 L -90 130 L -20 84 z" fill={CP.cream} />
    <path d="M-100 0 q 25 -40 50 0 t 50 0 t 50 0 t 50 0" stroke={CP.red} strokeWidth={12} fill="none" strokeLinecap="round" />
  </g>
);
const FirstBackScene: React.FC<{ s: FirstBack }> = ({ s }) => {
  const f = useCurrentFrame();
  const dur = Math.max(1, Math.round(s.seconds * FPS));
  const sfx: React.ReactNode[] = [];
  let body: React.ReactNode = null;
  let zoom = 1, zx = 540, zy = 1000, shake = 0;
  const FOOT = 1300;
  // the cast, used in three beats
  const upside = (turn: number) => (
    <g>
      <CPerson x={170} y={FOOT} s={0.82} dress={CP.green} hairStyle="bun" hair={CP.hair} skin={CP.skin2} arms="script" seed={2} />
      {/* her script, turned upside down: the spine on the wrong side, the title strip at the bottom */}
      <g transform={`translate(170 ${FOOT - 222}) rotate(${180 * turn})`} filter="url(#tornS)">
        <rect x={-56} y={-46} width={112} height={92} fill={CP.white} /><rect x={-56} y={-46} width={12} height={92} fill={CP.ink} opacity={0.7} />
        <rect x={-30} y={-30} width={70} height={9} fill={CP.ink} opacity={0.3} />
      </g>
    </g>
  );
  const leftovers = (fork: number) => (
    <g>
      <CPerson x={760} y={FOOT} s={0.82} outfit="trousers" top={CP.rust} hairStyle="curly" hair={CP.hair2} skin={CP.skin3} arms="down" talk={fork} seed={6} />
      <FBTub x={760} y={FOOT - 200} fork={fork} />
    </g>
  );
  if (s.beat === "hook") {
    zoom = 1 + 0.04 * cease(f, 0, dur); zx = 540; zy = 1080;
    body = (<g>
      <FBRoom />
      <g transform="translate(540 2250) scale(2.3)">
        <g transform="translate(-540 -2250)"><CMilo x={540} y={2250} s={1} tote={false} panic={0.15} /></g>
      </g>
      {/* the closed script tucked under his arm, held a little too proudly */}
      <FBScript x={700} y={1460} r={-14} s={1.5} />
    </g>);
  } else if (s.beat === "types") {
    const at = s.at ?? Math.round(dur * 0.5);
    const turn = cease(f, 4, 16);
    const inn = cease(f, at, at + 8);
    const fork = f > at ? Math.abs(Math.sin((f - at) / 5)) : 0;
    sfx.push(<Sfx key="p1" name="pop" at={6} vol={0.24} />);
    sfx.push(<Sfx key="p2" name="pop" at={at} vol={0.24} />);
    zoom = 1.28 + 0.05 * cease(f, 0, dur); zx = 520; zy = 1130;
    body = (<g>
      <FBRoom />
      {[170, 370, 570, 760].map((x) => <FBChair key={x} x={x} y={FOOT - 40} s={0.9} />)}
      {upside(turn)}
      <g transform={`translate(0 ${(1 - inn) * 900})`}>{leftovers(fork)}</g>
    </g>);
  } else if (s.beat === "accent") {
    const at = s.at ?? 4;
    const walk = cease(f, 0, at);
    const bub = cease(f, at, at + 7);
    const lean = 8 * cease(f, at + 2, at + 12);
    sfx.push(<Sfx key="p" name="pop" at={at} vol={0.26} />);
    zoom = 1.28 + 0.06 * cease(f, at, dur); zx = 540; zy = 1130;
    const ax = 1200 - 700 * walk;
    body = (<g>
      <FBRoom />
      {[170, 370, 570, 760].map((x) => <FBChair key={x} x={x} y={FOOT - 40} s={0.9} />)}
      <g transform={`rotate(${-lean} 170 ${FOOT})`}>{upside(1)}</g>
      <g transform={`rotate(${lean} 760 ${FOOT})`}>{leftovers(Math.abs(Math.sin(f / 5)) * 0.6)}</g>
      <g transform={`translate(0 ${walk < 1 ? -Math.abs(Math.sin(f / 3)) * 14 : 0})`}>
        <FBCase x={ax + 130} y={FOOT} />
        <CPerson x={ax} y={FOOT} s={0.86} outfit="trousers" top={CP.navy} hairStyle="short" hair={CP.hair} skin={CP.skin} arms={bub > 0.5 ? "wave" : "down"} talk={bub > 0 ? Math.abs(Math.sin(f / 3)) : 0} seed={9} />
        {/* the beret, at a very deliberate angle */}
        <g transform={`translate(${ax} ${FOOT - 0.86 * 470}) rotate(-18)`} filter="url(#torn)">
          <ellipse cx={0} cy={0} rx={66} ry={24} fill={FB.beret} /><rect x={-4} y={-34} width={8} height={16} fill={FB.beret} />
        </g>
      </g>
      {bub > 0 && <FBBubble x={ax + 60} y={FOOT - 700} k={0.4 + 0.6 * bub} />}
    </g>);
  } else {
    const at = s.at ?? Math.round(dur * 0.22), openAt = s.openAt ?? Math.round(dur * 0.55);
    const arm = cease(f, at, at + 4);
    const open = cease(f, openAt, openAt + 6);
    const drop = cease(f, openAt - 6, openAt);
    sfx.push(<Sfx key="u" name="punch" at={at} vol={0.38} />);
    sfx.push(<Sfx key="o" name="pop" at={openAt} vol={0.28} />);
    if (f >= at && f < at + 7) shake = (1 - (f - at) / 7) * Math.sin(f * 2.6) * 7;
    zoom = 1.15 + 0.45 * cease(f, openAt + 2, openAt + 18); zx = 540; zy = 1040;
    const MX = 560, MS = 0.86;
    body = (<g>
      <FBRoom />
      {[170, 880].map((x) => <FBChair key={x} x={x} y={FOOT - 40} s={0.9} />)}
      {/* the director at the left with a clipboard, one eyebrow up */}
      <CPerson x={190} y={FOOT} s={0.86} outfit="trousers" top={CP.ink} hairStyle="long" hair={CP.hair2} skin={CP.skin3} arms="script" talk={f < at ? Math.abs(Math.sin(f / 3)) : 0} seed={4} />
      {/* the others with their hands firmly down */}
      {upside(1)}
      <g transform="translate(60 0)">{leftovers(0)}</g>
      <CMilo x={MX} y={FOOT} s={MS} tote={false} panic={0.2 + 0.6 * open} />
      {/* his hand shoots up, alone */}
      <g transform={`translate(${MX + 92 * MS} ${FOOT - 400 * MS}) rotate(${-170 * arm + 10})`} filter="url(#torn)">
        <rect x={-17} y={0} width={34} height={170} rx={16} fill={CP.navy} /><circle cx={0} cy={176} r={20} fill={CP.skin} />
      </g>
      {/* the script: under the other arm, then it drops open on the floor in front of him */}
      {open <= 0 && drop <= 0 && <FBScript x={MX - 110} y={FOOT - 250} r={-10} s={0.9} />}
      {(drop > 0 || open > 0) && <FBScript x={MX - 40 + 40 * drop} y={FOOT - 250 + 20 * drop} r={-10 + 10 * drop} s={0.9 + 0.5 * drop} open={open} />}
    </g>);
  }
  return (
    <AbsoluteFill>
      {sfx}
      <svg viewBox="0 0 1080 1920" style={{ position: "absolute", inset: 0 }}>
        <g transform={`translate(${shake} 0) translate(${zx} ${zy}) scale(${zoom}) translate(${-zx} ${-zy})`}>{body}</g>
      </svg>
      {s.beat === "hook" && <CHook lines={s.hook ?? [s.line]} red={s.red} y={260} size={86} />}
    </AbsoluteFill>
  );
};

// ---------- quickchange: quick change in forty seconds, any percent, collage (2027-01-04, "Quick change in forty seconds. Any percent.") ----------
/** Speedrun in the sixteen bars design. The dark offstage wing (black legs, a blue work light, the lit stage opening
 *  on the right); Milo comes off as a soldier and has forty seconds to become a party guest.
 *  "hook": his face close up, wide eyed, the soldier's helmet sliding down over one eye, the hook card on top.
 *  "exit": the wing, wide; Milo runs off the stage into the dark (whoosh at `at`), the dresser waits with the party
 *  jacket held open.
 *  "boot": Milo hops on one foot tugging at the boot that will not come off; the dresser hops after him holding the
 *  jacket upside down.
 *  "wig": the party on stage (warm wall, bunting, two guests with glasses, a row of audience heads); Milo walks on,
 *  bows (punch at `bowAt`), comes up into the spotlight with the wig on backwards, the curls over his face (pop at
 *  `wigAt`), the audience heads pop up. No words after the hook. */
type QuickChange = { type: "quickchange"; beat: "hook" | "exit" | "boot" | "wig"; seconds: number; line: string; accent?: string; in?: StoryTransition;
  hook?: string[]; red?: number[]; at?: number; bowAt?: number; wigAt?: number };
const QC = { wing: "#1b1f2b", wingDk: "#12151e", leg: "#0b0c11", glow: "#f6d48a", work: "#8fb3d9", floor: "#2b2521", floorLt: "#3a322c",
  olive: "#5d6b3a", oliveDk: "#45512b", boot: "#2a1d14", jacket: "#c8361b", jacketDk: "#9a2814", lapel: "#f3ead8",
  stage: "#6d2a3a", stageDk: "#55202e", board: "#9b6a3f", boardDk: "#7c5230", wig: "#b0703a", wigDk: "#8a5426", glass: "#e6f0f2", head: "#14161d" };
/** The soldier's helmet, in Milo's own coordinates (his head is centred on 0, -500). */
const QCHelmet: React.FC<{ tilt?: number; slide?: number }> = ({ tilt = 0, slide = 0 }) => (
  <g transform={`translate(0 ${slide}) rotate(${tilt} 0 -520)`} filter="url(#torn)">
    <path d="M-116 -505 Q -116 -648 0 -648 Q 116 -648 116 -505 z" fill={QC.olive} />
    <rect x={-134} y={-517} width={268} height={28} rx={13} fill={QC.oliveDk} />
    <path d="M-74 -604 Q 0 -630 74 -604" stroke={QC.oliveDk} strokeWidth={9} fill="none" />
  </g>
);
/** The party wig on backwards, in Milo's coordinates: the curls hang over his whole face, a little bow on the front. */
const QCWig: React.FC = () => (
  <g filter="url(#torn)">
    {[[-84, -566], [-30, -600], [30, -600], [84, -566], [-100, -506], [100, -506], [-52, -532], [0, -552], [52, -532],
      [-80, -452], [0, -476], [80, -452], [-40, -424], [40, -424], [-104, -400], [104, -400]].map(([cx, cy], i) =>
      <circle key={i} cx={cx} cy={cy} r={46} fill={i % 3 === 0 ? QC.wigDk : QC.wig} />)}
    <path d="M-34 -560 L 0 -544 L 34 -560 L 34 -528 L 0 -544 L -34 -528 z" fill={CP.ink} />
  </g>
);
/** The party jacket with tails; (x, y) is its middle, r turns it (180 = upside down). */
const QCJacket: React.FC<{ x: number; y: number; r?: number; s?: number }> = ({ x, y, r = 0, s = 1 }) => (
  <g transform={`translate(${x} ${y}) rotate(${r}) scale(${s})`} filter="url(#torn)">
    <rect x={-152} y={-112} width={52} height={176} rx={22} fill={QC.jacketDk} transform="rotate(16 -126 -112)" />
    <rect x={100} y={-112} width={52} height={176} rx={22} fill={QC.jacketDk} transform="rotate(-16 126 -112)" />
    <path d="M-96 -112 L 96 -112 L 122 112 L 22 150 L 0 64 L -22 150 L -122 112 z" fill={QC.jacket} />
    <path d="M-44 -112 L 0 -18 L 44 -112 z" fill={QC.lapel} />
    {[-2, 30].map((dy) => <circle key={dy} cx={0} cy={dy} r={8} fill={CP.mustard} />)}
  </g>
);
/** The offstage wing: dark walls, black legs, the lit stage opening on the right, a blue work light top left. */
const QCWing: React.FC = () => (
  <g>
    <rect x={-300} y={-200} width={1680} height={2400} fill={QC.wing} />
    <rect x={-300} y={1400} width={1680} height={800} fill={QC.floor} filter="url(#torn)" />
    <path d="M800 380 L 1300 380 L 1300 1400 L 800 1400 z" fill={QC.glow} opacity={0.85} filter="url(#torn)" />
    <path d="M800 1400 L 1300 1400 L 1400 1560 L 640 1560 z" fill={QC.glow} opacity={0.25} />
    <g filter="url(#torn)">
      <rect x={720} y={300} width={110} height={1120} fill={QC.leg} />
      <rect x={1010} y={300} width={140} height={1120} fill={QC.leg} />
      <rect x={-300} y={260} width={1680} height={90} fill={QC.leg} />
    </g>
    <g filter="url(#tornS)">
      <rect x={150} y={350} width={10} height={110} fill={CP.ink} />
      <path d="M110 460 L 200 460 L 186 520 L 124 520 z" fill="#3b4256" />
    </g>
    <path d="M128 520 L 182 520 L 360 1400 L -60 1400 z" fill={QC.work} opacity={0.13} />
  </g>
);
/** The party on stage: a warm wall, a strip of bunting, the boards. */
const QCParty: React.FC<{ lit: number }> = ({ lit }) => (
  <g>
    <rect x={-300} y={-200} width={1680} height={2400} fill={QC.stage} />
    <g filter="url(#torn)">
      <rect x={140} y={560} width={260} height={330} fill={QC.stageDk} />
      <rect x={160} y={580} width={220} height={290} fill="#2d3b5e" />
      <rect x={680} y={600} width={220} height={260} fill={QC.stageDk} />
      <circle cx={790} cy={730} r={70} fill={CP.mustard} opacity={0.6} />
    </g>
    <path d="M-60 520 Q 540 640 1140 520" stroke={CP.ink} strokeWidth={4} fill="none" />
    {Array.from({ length: 11 }).map((_, k) => {
      const x = -20 + k * 106, y = 520 + Math.sin((k + 0.5) / 11 * Math.PI) * 96;
      return <path key={k} d={`M${x} ${y} L ${x + 72} ${y + 6} L ${x + 38} ${y + 80} z`} fill={[CP.red, CP.mustard, CP.cream, CP.green][k % 4]} filter="url(#tornS)" />;
    })}
    <rect x={-300} y={1380} width={1680} height={800} fill={QC.board} filter="url(#torn)" />
    {[1440, 1500].map((y) => <rect key={y} x={-300} y={y} width={1680} height={6} fill={QC.boardDk} opacity={0.6} />)}
    <rect x={-300} y={-200} width={1680} height={2400} fill="#000" opacity={0.32 * (1 - lit)} />
  </g>
);
/** A paper guest holding a glass up. */
const QCGlass: React.FC<{ x: number; y: number }> = ({ x, y }) => (
  <g filter="url(#tornS)"><path d={`M${x - 16} ${y - 40} L ${x + 16} ${y - 40} L ${x + 6} ${y} L ${x - 6} ${y} z`} fill={QC.glass} opacity={0.9} />
    <rect x={x - 3} y={y} width={6} height={26} fill={QC.glass} /></g>
);
const QuickChangeScene: React.FC<{ s: QuickChange }> = ({ s }) => {
  const f = useCurrentFrame();
  const dur = Math.max(1, Math.round(s.seconds * FPS));
  const sfx: React.ReactNode[] = [];
  let body: React.ReactNode = null;
  let zoom = 1, zx = 540, zy = 1000, shake = 0;
  if (s.beat === "hook") {
    // close up: his face fills the lower half, the helmet slides down over one eye
    const slide = -26 + 10 * cease(f, 0, dur);
    zoom = 1 + 0.04 * cease(f, 0, dur); zx = 540; zy = 1060;
    body = (<g>
      <QCWing />
      <rect x={-300} y={-200} width={1680} height={2400} fill={QC.wingDk} opacity={0.35} />
      <g transform="translate(540 2250) scale(2.3)">
        <g transform="translate(-540 -2250)"><CMilo x={540} y={2250} s={1} tote={false} panic={1} /></g>
        <g transform="translate(0 0)"><QCHelmet tilt={15 + 3 * cease(f, 0, dur)} slide={slide} /></g>
      </g>
    </g>);
  } else if (s.beat === "exit") {
    const at = s.at ?? 2;
    const run = cease(f, at, at + Math.round(dur * 0.32));
    const mx = 960 - 330 * run, bob = run < 1 ? -Math.abs(Math.sin(f / 2.6)) * 22 : 0;
    sfx.push(<Sfx key="w" name="whoosh" at={at} vol={0.3} />);
    zoom = 1 + 0.05 * cease(f, 0, dur); zx = 540; zy = 1050;
    body = (<g>
      <QCWing />
      <CPerson x={290} y={1420} s={0.95} outfit="trousers" top="#2b2b33" hairStyle="bun" hair={CP.hair2} skin={CP.skin2} arms="script" seed={3} />
      <QCJacket x={290} y={1130} s={0.62} />
      <g transform={`translate(0 ${bob})`}>
        <CMilo x={mx} y={1420} s={0.8} tote={false} panic={0.5 + 0.5 * run} />
        <g transform={`translate(${mx} ${1420}) scale(0.8)`}><QCHelmet tilt={-8 + 14 * run} /></g>
      </g>
    </g>);
  } else if (s.beat === "boot") {
    // he hops on one foot tugging at the boot; she hops after him with the jacket upside down
    const hopM = -Math.abs(Math.sin(f / 4)) * 54, hopD = -Math.abs(Math.sin((f + 3) / 4)) * 40;
    const mx = 560 + 140 * cease(f, 0, dur), dx = 210 + 150 * cease(f, 6, dur);
    zoom = 1.06; zx = 520; zy = 1080;
    body = (<g>
      <QCWing />
      <g transform={`translate(0 ${hopD})`}>
        <CPerson x={dx} y={1420} s={0.95} outfit="trousers" top="#2b2b33" hairStyle="bun" hair={CP.hair2} skin={CP.skin2} arms="script" seed={3} />
        <QCJacket x={dx + 70} y={1250} s={0.58} r={180 + Math.sin(f / 5) * 6} />
      </g>
      <g transform={`translate(0 ${hopM}) rotate(${Math.sin(f / 4) * 5} ${mx} 1420)`}>
        <CMilo x={mx} y={1420} s={0.8} tote={false} panic={0.75} />
        {/* the soldier's boot, pulled up in both hands; it will not come off */}
        <g transform={`translate(${mx - 150} ${1210}) rotate(${-30 + Math.sin(f / 3) * 10})`} filter="url(#torn)">
          <rect x={-34} y={-90} width={68} height={150} rx={10} fill={QC.boot} />
          <path d="M-34 40 L 76 40 Q 96 60 76 80 L -34 80 z" fill={QC.boot} />
          <rect x={-34} y={-90} width={68} height={16} fill="#4a3426" />
        </g>
      </g>
    </g>);
  } else {
    const bowAt = s.bowAt ?? Math.round(dur * 0.3), wigAt = s.wigAt ?? Math.round(dur * 0.5);
    const walk = cease(f, 0, bowAt - 2);
    const mx = -120 + 520 * walk;
    const bow = f < bowAt ? 0 : 28 * Math.sin(Math.min(1, (f - bowAt) / Math.max(4, wigAt - bowAt)) * Math.PI);
    const lit = cease(f, wigAt, wigAt + 4);
    sfx.push(<Sfx key="b" name="punch" at={bowAt} vol={0.4} />);
    sfx.push(<Sfx key="p" name="pop" at={wigAt} vol={0.26} />);
    if (f >= bowAt && f < bowAt + 8) shake = (1 - (f - bowAt) / 8) * Math.sin(f * 2.4) * 8;
    zoom = 1 + 0.22 * cease(f, wigAt, wigAt + 14); zx = 420; zy = 1000;
    const heads = [80, 210, 340, 470, 600, 730, 860, 990];
    body = (<g>
      <QCParty lit={lit} />
      <CPerson x={690} y={1400} s={0.8} dress={CP.green} hairStyle="long" hair={CP.hair} skin={CP.skin3} seed={5} />
      <QCGlass x={742} y={1262} />
      <CPerson x={840} y={1400} s={0.8} outfit="trousers" top={CP.navy} hairStyle="short" hair={CP.hair2} skin={CP.skin} seed={8} />
      <QCGlass x={788} y={1262} />
      {lit > 0 && <path d={`M${400 - 60} 300 L ${400 + 60} 300 L ${400 + 250} 1420 L ${400 - 250} 1420 z`} fill={QC.glow} opacity={0.32 * lit} />}
      <g transform={`rotate(${bow} ${mx} 1400)`}>
        <CMilo x={mx} y={1400} s={0.85} tote={false} panic={0.3} />
        <QCJacket x={mx} y={1400 - 300 * 0.85} s={0.58} />
        <g transform={`translate(${mx} 1400) scale(0.85)`}><QCWig /></g>
      </g>
      {heads.map((hx, k) => {
        const up = f >= wigAt ? Math.max(0, Math.sin(Math.min(1, (f - wigAt - k) / 6) * Math.PI / 2)) * 40 : 0;
        return <g key={k} filter="url(#torn)"><circle cx={hx} cy={1640 - up} r={78} fill={QC.head} /><rect x={hx - 100} y={1690 - up} width={200} height={260} rx={60} fill={QC.head} /></g>;
      })}
    </g>);
  }
  return (
    <AbsoluteFill>
      {sfx}
      <svg viewBox="0 0 1080 1920" style={{ position: "absolute", inset: 0 }}>
        <g transform={`translate(${shake} 0) translate(${zx} ${zy}) scale(${zoom}) translate(${-zx} ${-zy})`}>{body}</g>
      </svg>
      {s.beat === "hook" && <CHook lines={s.hook ?? [s.line]} red={s.red} y={230} size={84} />}
    </AbsoluteFill>
  );
};

// ---------- habitat: the stage manager in her natural habitat, collage (2027-01-02, "The stage manager in her natural habitat.") ----------
/** Nature documentary in the sixteen bars design, in the wings during tech week (a dark blue backstage, black legs at
 *  both sides, the lit stage to the right, a pipe of lights overhead, the prompt desk at the left with a blue desk
 *  lamp). The stage manager is a paper person at the desk in a headset, a pencil behind each ear, a cold coffee.
 *  "hook": the slow documentary push in on her at the desk. "prop": she sips the cold coffee, then her head snaps to
 *  the far doorway where the props table shows a taped outline with nothing in it (punch), she lifts one hand: holding.
 *  "pin": Milo wanders into the light from the right; she does not move, she only raises one finger, the lamp on the
 *  pipe swings round, its beam lands on him and shoves him up the back wall, pinned by his scarf (punch). No words
 *  after the hook. */
type Habitat = { type: "habitat"; beat: "hook" | "prop" | "pin"; seconds: number; line: string; accent?: string; in?: StoryTransition;
  hook?: string[]; red?: number[] };
const HB = { back: "#1b2232", backDk: "#141a27", leg: "#0d0f15", floor: "#3b302b", floorDk: "#2c2420", stage: "#f3d9a2", desk: "#5b4636",
  deskDk: "#433326", lamp: "#7fb4ff", pipe: "#2b2b2f", beam: "#fff1c4", sm: "#3c3c46", cup: "#efe6d4", tape: "#e9e3d2", wall: "#2a3247" };
const HBFOOT = 1430;
/** The wings: back wall, floor, a black leg at each side, the lit stage opening on the right, the pipe overhead. */
const HBWings: React.FC<{ lit?: number }> = ({ lit = 0.55 }) => (
  <g>
    <rect width={1080} height={1920} fill={HB.back} />
    <rect x={560} y={560} width={420} height={HBFOOT - 560} fill={HB.wall} filter="url(#torn)" />
    <path d={`M600 600 L 520 ${HBFOOT} L 1040 ${HBFOOT} L 960 600 z`} fill={HB.stage} opacity={0.1 * lit + 0.06} />
    <rect x={-30} y={HBFOOT - 40} width={1140} height={600} fill={HB.floor} filter="url(#torn)" />
    {[HBFOOT + 40, HBFOOT + 140, HBFOOT + 260].map((y) => <rect key={y} x={-30} y={y} width={1140} height={6} fill={HB.floorDk} opacity={0.6} />)}
    <rect x={-40} y={0} width={110} height={HBFOOT + 20} fill={HB.leg} filter="url(#torn)" />
    <rect x={990} y={0} width={130} height={HBFOOT + 20} fill={HB.leg} filter="url(#torn)" />
    <rect x={-30} y={520} width={1140} height={18} fill={HB.pipe} filter="url(#tornS)" />
    {[180, 340].map((x) => <g key={x} filter="url(#tornS)"><rect x={x - 6} y={530} width={12} height={30} fill={HB.pipe} /><path d={`M${x - 30} 556 h60 l-8 62 h-44 z`} fill={HB.pipe} /></g>)}
  </g>
);
/** The doorway far off, the props table with a taped outline of a sword and nothing in it. */
const HBDoor: React.FC<{ show: number }> = ({ show }) => show <= 0 ? null : (
  <g opacity={show} filter="url(#tornS)">
    <rect x={640} y={700} width={240} height={380} fill="#e8d7b0" />
    <rect x={660} y={720} width={200} height={340} fill="#c9b48a" />
    <rect x={672} y={940} width={176} height={22} fill={HB.desk} />
    <rect x={684} y={962} width={14} height={98} fill={HB.deskDk} /><rect x={822} y={962} width={14} height={98} fill={HB.deskDk} />
    <path d="M700 930 l110 -96 M790 820 l34 34" stroke={HB.tape} strokeWidth={6} strokeDasharray="10 8" fill="none" strokeLinecap="round" />
  </g>
);
/** The prompt desk with the stage manager behind it: headset, a pencil behind each ear, the desk lamp, the coffee.
 *  turn 0..1 snaps her head toward the doorway; sip 0..1 lifts the cup to her mouth; hand 0..1 raises one hand
 *  (holding); finger 0..1 raises one finger. */
const HBDesk: React.FC<{ turn?: number; sip?: number; hand?: number; finger?: number }> = ({ turn = 0, sip = 0, hand = 0, finger = 0 }) => {
  const SX = 330, HX = SX + turn * 14, HY = HBFOOT - 70 - 420 * 0.95;
  const cupX = 470 - sip * 110, cupY = 1180 - sip * 170;
  return (
    <g>
      <path d={`M250 940 L 80 1280 L 560 1280 z`} fill={HB.lamp} opacity={0.12} />
      <g transform={`translate(${turn * 14} 0)`}>
        <CPerson x={SX} y={HBFOOT - 70} s={0.95} outfit="trousers" dress={HB.sm} top={HB.sm} hairStyle="bun" hair={CP.hair} skin={CP.skin2} arms="down" seed={7} />
      </g>
      {/* headset band, ear cups, the mic boom */}
      <g filter="url(#tornS)">
        <path d={`M${HX - 66} ${HY + 4} Q ${HX} ${HY - 110} ${HX + 66} ${HY + 4}`} stroke="#222" strokeWidth={12} fill="none" />
        <rect x={HX - 84} y={HY - 14} width={26} height={52} rx={10} fill="#222" />
        <rect x={HX + 58} y={HY - 14} width={26} height={52} rx={10} fill="#222" />
        <path d={`M${HX - 72} ${HY + 30} q 10 52 56 58`} stroke="#222" strokeWidth={7} fill="none" />
        <circle cx={HX - 12} cy={HY + 88} r={9} fill="#222" />
        {/* a pencil behind each ear */}
        <rect x={HX - 112} y={HY - 40} width={12} height={84} fill="#f2c230" transform={`rotate(-28 ${HX - 106} ${HY})`} />
        <rect x={HX + 100} y={HY - 40} width={12} height={84} fill="#f2c230" transform={`rotate(28 ${HX + 106} ${HY})`} />
      </g>
      {/* the snap: three short lines at her head */}
      {turn > 0.5 && [0, 1, 2].map((k) => <rect key={k} x={HX + 100} y={HY - 70 + k * 40} width={40 * turn} height={8} rx={4} fill={CP.mustard} transform={`rotate(${-20 + k * 20} ${HX + 100} ${HY - 66 + k * 40})`} />)}
      {/* raised hand (holding) or one finger */}
      {(hand > 0.02 || finger > 0.02) && <g transform={`rotate(${-160 * Math.max(hand, finger)} ${SX + 70} ${HY + 130})`} filter="url(#torn)">
        <rect x={SX + 54} y={HY + 126} width={36} height={150} rx={16} fill={HB.sm} />
        <circle cx={SX + 72} cy={HY + 286} r={20} fill={CP.skin2} />
        {finger > 0.5 && <rect x={SX + 66} y={HY + 296} width={11} height={34} rx={5} fill={CP.skin2} />}
      </g>}
      {/* the desk */}
      <g filter="url(#torn)">
        <rect x={110} y={1200} width={460} height={34} fill={HB.desk} />
        <rect x={130} y={1234} width={420} height={HBFOOT - 1234 + 40} fill={HB.deskDk} />
        <rect x={160} y={1150} width={150} height={52} fill="#e9e3d2" />
        <rect x={172} y={1162} width={126} height={6} fill="#b9b2a0" /><rect x={172} y={1178} width={100} height={6} fill="#b9b2a0" />
        <rect x={140} y={1080} width={10} height={122} fill="#2a2a2a" /><path d="M120 1060 h70 l-12 34 h-46 z" fill="#2a2a2a" /><circle cx={155} cy={1092} r={10} fill={HB.lamp} />
      </g>
      {/* the cold coffee: no steam */}
      <g transform={`translate(${cupX} ${cupY})`} filter="url(#tornS)">
        <path d="M-24 -40 h48 l-6 58 h-36 z" fill={HB.cup} /><rect x={-26} y={-46} width={52} height={10} fill="#8a5a3c" />
      </g>
    </g>
  );
};
const HabitatScene: React.FC<{ s: Habitat }> = ({ s }) => {
  const f = useCurrentFrame();
  const dur = Math.max(1, Math.round(s.seconds * FPS));
  const sfx: React.ReactNode[] = [];
  let zoom = 1, zx = 360, zy = 1100;
  let body: React.ReactNode = null;
  if (s.beat === "hook") {
    // the documentary push in: slow, steady, onto her at the desk
    zoom = 1.12 + 0.1 * Math.min(1, f / dur); zx = 340; zy = 1060;
    body = (<g><HBWings /><HBDesk /></g>);
  } else if (s.beat === "prop") {
    // a sip of cold coffee, then the head snaps to the far doorway: the taped outline, nothing in it; one hand up
    const snapAt = Math.round(dur * 0.42);
    const sip = f < snapAt ? Math.sin(Math.min(1, f / Math.max(1, snapAt - 4)) * Math.PI) : 0;
    const turn = cease(f, snapAt, snapAt + 3);
    const door = cease(f, snapAt + 2, snapAt + 8);
    const hand = cease(f, Math.round(dur * 0.72), Math.round(dur * 0.72) + 6);
    sfx.push(<Sfx key="p" name="punch" at={snapAt} vol={0.32} />);
    sfx.push(<Sfx key="o" name="pop" at={Math.round(dur * 0.72)} vol={0.18} />);
    zoom = 1.18 + (f >= snapAt ? 0.05 : 0); zx = 470; zy = 1040;
    body = (<g><HBWings /><HBDoor show={door} /><HBDesk sip={sip} turn={turn} hand={hand} /></g>);
  } else {
    // Milo wanders into the light; one finger; the lamp swings, the beam shoves him up the back wall, pinned by the scarf
    const swingAt = Math.round(dur * 0.42), pinAt = Math.round(dur * 0.6);
    const walk = cease(f, 0, swingAt);
    const finger = cease(f, Math.round(dur * 0.3), Math.round(dur * 0.3) + 5);
    const swing = cease(f, swingAt, pinAt);
    const pinned = f >= pinAt;
    const lift = cease(f, pinAt, pinAt + 6);
    sfx.push(<Sfx key="w" name="whoosh" at={swingAt} vol={0.22} />);
    sfx.push(<Sfx key="p" name="punch" at={pinAt} vol={0.45} />);
    const shake = pinned ? Math.max(0, 1 - (f - pinAt) / 10) * Math.sin(f * 2.3) * 10 : 0;
    const MX = 940 - walk * 170, MY = HBFOOT - lift * 260;
    const LX = 820, LY = 540; // the lamp on the pipe
    const ang = 60 - swing * 60; // aims away, then straight down onto him
    zoom = 1.12; zx = 560; zy = 1040;
    body = (<g transform={`translate(${shake} 0)`}>
      <HBWings lit={swing} />
      {/* the beam */}
      {swing > 0.05 && <path d={`M${LX} ${LY + 40} L ${MX - 150} ${HBFOOT - 40} L ${MX + 150} ${HBFOOT - 40} z`} fill={HB.beam} opacity={0.35 * swing} transform={`rotate(${ang} ${LX} ${LY})`} />}
      <g transform={`rotate(${ang} ${LX} ${LY})`} filter="url(#tornS)">
        <rect x={LX - 6} y={LY} width={12} height={20} fill={HB.pipe} />
        <path d={`M${LX - 40} ${LY + 14} h80 l-10 74 h-60 z`} fill="#3a3a40" />
        <ellipse cx={LX} cy={LY + 88} rx={30} ry={8} fill={HB.beam} />
      </g>
      <g transform={`rotate(${pinned ? -4 : 0} ${MX} ${MY})`}>
        <CMilo x={MX} y={MY} s={0.62} tote={false} panic={swing > 0.3 ? 0.9 : 0} flip />
      </g>
      {/* pinned: the scarf end stretched up to the wall with a push pin through it */}
      {pinned && <g filter="url(#tornS)">
        <path d={`M${MX - 30} ${MY - 250} Q ${MX - 90} ${MY - 300} ${MX - 120} ${MY - 360}`} stroke={CP.mustard} strokeWidth={26} fill="none" />
        <circle cx={MX - 122} cy={MY - 364} r={18} fill={CP.red} /><rect x={MX - 126} y={MY - 364} width={8} height={22} fill="#bbb" />
      </g>}
      <HBDesk finger={finger} />
    </g>);
  }
  return (
    <AbsoluteFill>
      {sfx}
      <svg viewBox="0 0 1080 1920" style={{ position: "absolute", inset: 0 }}>
        <g transform={`translate(${zx} ${zy}) scale(${zoom}) translate(${-zx} ${-zy})`}>{body}</g>
      </svg>
      {s.beat === "hook" && <CHook lines={s.hook ?? [s.line]} red={s.red} y={250} size={92} />}
    </AbsoluteFill>
  );
};

// ---------- havefun: the director said just have fun with it, collage (2027-01-01, "The director said: just have fun with it.") ----------
/** Says vs means in the sixteen bars design, at a rehearsal (a bare stage with a warm work light, a wooden floor, one
 *  tall painted set wall with a window flat behind the actors, a dark house of empty seats along the bottom, the
 *  director as a paper person in the front row with a coffee). "hook": the note, the director lifts one finger, Milo
 *  centre stage nods hard. "cartwheel": he has fun, a full paper cartwheel across the stage, then a wild accent (a
 *  speech bubble of squiggles and a tiny top hat pops onto his head) while his scene partner backs away. "collapse":
 *  he spins, his scarf tail catches the flat, the whole set wall tips over onto the cast with a punch and a puff of
 *  dust, only the mustard scarf sticks out from under it, and the director's coffee goes up. No words after the hook. */
type HaveFun = { type: "havefun"; beat: "hook" | "cartwheel" | "collapse"; seconds: number; line: string; accent?: string; in?: StoryTransition;
  hook?: string[]; red?: number[] };
const HF = { back: "#3a2a2e", wall: "#d9c6a0", wallDk: "#b9a27a", frame: "#7a4f32", sky: "#8fb6d8", floor: "#8a5e3c", floorDk: "#6e4a2e",
  warm: "#f6d49a", house: "#160e10", seat: "#5a1f24", seatDk: "#3f1519", dir: "#2f3e4f", cup: "#f3ead8", dust: "#e8dcc4",
  partner: "#5f8f5a", hat: "#1c1a1a", bubble: "#fbf7ee" };
const HFFOOT = 1330;
/** The rehearsal stage: back wall, floor, work light, and the dark house with the front row of seats. */
const HFStage: React.FC = () => (
  <g>
    <rect width={1080} height={1920} fill={HF.back} />
    <rect x={-30} y={1180} width={1140} height={430} fill={HF.floor} filter="url(#torn)" />
    {[1240, 1320, 1430, 1540].map((y) => <rect key={y} x={-30} y={y} width={1140} height={6} fill={HF.floorDk} opacity={0.6} />)}
    {/* the work light: a bare lamp on a stand, upstage left, and its warm wash */}
    <path d="M200 360 L -60 1500 L 760 1500 z" fill={HF.warm} opacity={0.13} />
    <g filter="url(#tornS)"><rect x={192} y={360} width={10} height={830} fill="#2a2a2a" /><path d="M160 330 h76 l-14 46 h-48 z" fill="#2a2a2a" /><circle cx={198} cy={384} r={16} fill={HF.warm} /></g>
  </g>
);
/** The dark house along the bottom, the front row of seats, the director in the middle seat (finger 0..1 lifts one
 *  finger, up 0..1 stands up with both arms high and the coffee flying). */
const HFHouse: React.FC<{ finger?: number; up?: number }> = ({ finger = 0, up = 0 }) => {
  const f = useCurrentFrame();
  const DX = 300, DY = 1590 - up * 50;
  return (
    <g>
      <rect x={-30} y={1480} width={1140} height={520} fill={HF.house} />
      {/* director: back of a paper person in a seat, head, shoulders, one arm */}
      <g filter="url(#torn)">
        <circle cx={DX} cy={DY - 130} r={50} fill="#c99a76" />
        <path d={`M${DX - 58} ${DY - 186} q58 -36 116 0 l-6 24 q-52 -20 -104 0 z`} fill="#3a2a22" />
        <rect x={DX - 80} y={DY - 92} width={160} height={150} rx={40} fill={HF.dir} />
        {/* right arm: the finger goes up for the note, both arms up when the set falls */}
        <g transform={`rotate(${-20 - finger * 140 - up * 150} ${DX + 64} ${DY - 70})`}>
          <rect x={DX + 48} y={DY - 76} width={34} height={120} rx={16} fill={HF.dir} />
          <circle cx={DX + 65} cy={DY + 50} r={18} fill="#c99a76" />
          {finger > 0.3 && up < 0.2 && <rect x={DX + 60} y={DY + 58} width={10} height={30} rx={5} fill="#c99a76" />}
        </g>
        {up > 0.05 && <g transform={`rotate(${20 + up * 150} ${DX - 64} ${DY - 70})`}>
          <rect x={DX - 82} y={DY - 76} width={34} height={120} rx={16} fill={HF.dir} />
          <circle cx={DX - 65} cy={DY + 50} r={18} fill="#c99a76" />
        </g>}
      </g>
      {/* the coffee: on the armrest, then up in the air */}
      <g transform={`translate(${DX + 130 + up * 40} ${1530 - up * 200 - Math.sin(up * Math.PI) * 60}) rotate(${up * 200})`} filter="url(#tornS)">
        <path d="M-22 -30 h44 l-6 56 h-32 z" fill={HF.cup} /><rect x={-24} y={-38} width={48} height={10} fill="#8a5a3c" />
        {up > 0.3 && [0, 1, 2].map((k) => <circle key={k} cx={-10 + k * 12} cy={-60 - k * 14 - (f % 6)} r={7} fill="#6b3f22" />)}
      </g>
      {/* the front row: seat backs in front of everyone */}
      {Array.from({ length: 6 }).map((_, k) => (
        <g key={k} filter="url(#tornS)">
          <rect x={-20 + k * 190} y={1620} width={170} height={320} rx={30} fill={k % 2 ? HF.seat : HF.seatDk} />
        </g>
      ))}
    </g>
  );
};
/** The painted set wall: a tall flat with a window, standing on the floor with its base at (x0..x0+W, HFFOOT). */
const HFFlat: React.FC<{ x0: number; W: number; H: number }> = ({ x0, W, H }) => (
  <g filter="url(#torn)">
    <rect x={x0} y={HFFOOT - H} width={W} height={H} fill={HF.wall} />
    <rect x={x0} y={HFFOOT - 70} width={W} height={70} fill={HF.wallDk} />
    <rect x={x0 + W * 0.22} y={HFFOOT - H + 130} width={W * 0.56} height={H * 0.36} fill={HF.frame} />
    <rect x={x0 + W * 0.22 + 16} y={HFFOOT - H + 146} width={W * 0.56 - 32} height={H * 0.36 - 32} fill={HF.sky} />
    <rect x={x0 + W * 0.5 - 6} y={HFFOOT - H + 146} width={12} height={H * 0.36 - 32} fill={HF.frame} />
    <rect x={x0 + W * 0.22 + 16} y={HFFOOT - H + 130 + H * 0.18 - 6} width={W * 0.56 - 32} height={12} fill={HF.frame} />
  </g>
);
const HaveFunScene: React.FC<{ s: HaveFun }> = ({ s }) => {
  const f = useCurrentFrame();
  const dur = Math.max(1, Math.round(s.seconds * FPS));
  const sfx: React.ReactNode[] = [];
  let zoom = 1, zx = 540, zy = 1100;
  const MX = 600, S = 0.86, PX = 260;
  const FX = 430, FW = 420, FH = 860; // the set wall behind them, pivot at its bottom right corner
  let body: React.ReactNode = null;
  if (s.beat === "hook") {
    // the note: the director lifts one finger, Milo nods hard, twice
    const finger = cease(f, 10, 22);
    const nod = Math.max(0, Math.sin(Math.max(0, f - 26) / 3.2)) * (f > 26 && f < 26 + 3.2 * Math.PI * 4 ? 1 : 0);
    sfx.push(<Sfx key="p" name="pop" at={14} vol={0.18} />);
    body = (<g>
      <HFStage />
      <HFFlat x0={FX} W={FW} H={FH} />
      <CPerson x={PX} y={HFFOOT + 10} s={0.8} outfit="dress" dress={HF.partner} hairStyle="bun" hair={CP.hair2} skin={CP.skin3} arms="script" seed={4} />
      <g transform={`translate(0 ${nod * 14})`}><CMilo x={MX} y={HFFOOT} s={S} tote={false} talk={0} /></g>
      <HFHouse finger={finger} />
    </g>);
  } else if (s.beat === "cartwheel") {
    // having fun: a full cartwheel across the stage, then the accent (a squiggle bubble, a tiny top hat), the partner backs away
    const half = Math.round(dur * 0.5);
    const wheel = cease(f, 2, half);
    const hat = cease(f, half, half + 6);
    const back = cease(f, half - 6, dur - 4);
    sfx.push(<Sfx key="w" name="whoosh" at={3} vol={0.22} />);
    sfx.push(<Sfx key="p" name="pop" at={half + 1} vol={0.22} />);
    const x = MX - 160 + wheel * 160;
    const lift = Math.sin(wheel * Math.PI) * 120;
    const talk = f > half ? 0.4 + 0.5 * Math.abs(Math.sin(f / 2.6)) : 0;
    zoom = 1.06; zx = 520; zy = HFFOOT - 420;
    body = (<g>
      <HFStage />
      <HFFlat x0={FX} W={FW} H={FH} />
      <CPerson x={PX - back * 150} y={HFFOOT + 10} s={0.8} outfit="dress" dress={HF.partner} hairStyle="bun" hair={CP.hair2} skin={CP.skin3} arms={back > 0.3 ? "hip" : "script"} seed={4} />
      <g transform={`rotate(${wheel * 360} ${x} ${HFFOOT - 300 * S - lift})`}>
        <CMilo x={x} y={HFFOOT - lift} s={S} tote={false} panic={f < half ? 0.5 : 0} talk={talk} />
        {hat > 0.01 && <g transform={`translate(${x} ${HFFOOT - lift - 590 * S - (1 - hat) * 120}) scale(${hat})`} filter="url(#tornS)">
          <rect x={-46} y={-8} width={92} height={14} fill={HF.hat} /><rect x={-30} y={-80} width={60} height={76} fill={HF.hat} /><rect x={-30} y={-26} width={60} height={10} fill={CP.red} />
        </g>}
      </g>
      {f > half && <g transform={`translate(${x + 150} ${HFFOOT - 720}) scale(${cease(f, half, half + 5)})`} filter="url(#tornS)">
        <path d="M-110 -70 h240 q20 0 20 20 v90 q0 20 -20 20 h-150 l-40 40 l6 -40 h-56 q-20 0 -20 -20 v-90 q0 -20 20 -20 z" fill={HF.bubble} />
        {[0, 1].map((k) => <path key={k} d={`M-80 ${-30 + k * 44} q20 -22 40 0 t40 0 t40 0 t40 0`} stroke={CP.ink} strokeWidth={9} fill="none" strokeLinecap="round" />)}
      </g>}
      <HFHouse />
    </g>);
  } else {
    // the disaster: a spin, the scarf catches the flat, the set wall tips over onto the cast, only the scarf sticks out
    const spinEnd = Math.round(dur * 0.34), fallEnd = Math.round(dur * 0.56);
    const spin = cease(f, 0, spinEnd);
    const tipRaw = Math.min(1, Math.max(0, (f - spinEnd) / Math.max(1, fallEnd - spinEnd)));
    const tip = tipRaw * tipRaw; // gravity: slow, then fast
    const down = f >= fallEnd;
    const shake = down ? Math.max(0, 1 - (f - fallEnd) / 10) * Math.sin(f * 2.2) * 12 : 0;
    const up = cease(f, fallEnd, fallEnd + 8);
    sfx.push(<Sfx key="w" name="whoosh" at={spinEnd - 2} vol={0.2} />);
    sfx.push(<Sfx key="p" name="punch" at={fallEnd} vol={0.45} />);
    zoom = 1.02 + (down ? 0.04 : 0); zx = 520; zy = HFFOOT - 300;
    const ang = -90 * tip;
    const CX = 300; // under where the wall will land
    const neckX = CX, neckY = HFFOOT - 410 * S;
    const catchX = FX + 14, catchY = HFFOOT - 520;
    body = (<g transform={`translate(${shake} 0)`}>
      <HFStage />
      {!down && <CPerson x={PX - 150} y={HFFOOT + 10} s={0.8} outfit="dress" dress={HF.partner} hairStyle="bun" hair={CP.hair2} skin={CP.skin3} arms="hip" seed={4} />}
      {!down && <g transform={`rotate(${spin * 540} ${CX} ${HFFOOT - 300 * S})`}><CMilo x={CX} y={HFFOOT} s={S} tote={false} panic={0.3 + 0.6 * tipRaw} /></g>}
      {/* the scarf tail stretched to the flat: caught */}
      {!down && spin > 0.55 && <path d={`M${neckX} ${neckY} Q ${(neckX + catchX) / 2} ${neckY - 40} ${catchX} ${catchY}`} stroke={CP.mustard} strokeWidth={34} fill="none" filter="url(#tornS)" />}
      <g transform={`rotate(${ang} ${FX} ${HFFOOT})`}><HFFlat x0={FX} W={FW} H={FH} /></g>
      {down && <g>
        {/* the scarf end, the only thing left sticking out from under the wall, and the partner's shoe */}
        <g transform={`translate(${CX - 20} ${HFFOOT - FW + 14}) rotate(${-24 + Math.sin(f / 5) * 6})`} filter="url(#torn)">
          <rect x={-22} y={-150} width={44} height={150} fill={CP.mustard} />
          {[0, 1, 2].map((k) => <rect key={k} x={-22 + k * 16} y={-168} width={10} height={22} fill={CP.mustard} />)}
        </g>
        <path d={`M${FX + 6} ${HFFOOT - 4} q20 -34 64 -22 l16 26 z`} fill={CP.ink} filter="url(#tornS)" />
        {/* dust puffs */}
        {Array.from({ length: 7 }).map((_, k) => {
          const t = Math.min(1, (f - fallEnd) / 16);
          return <circle key={k} cx={60 + k * 140 + (k - 3) * 30 * t} cy={HFFOOT - 30 - 90 * t * ((k % 3) + 1) / 2} r={30 + 50 * t} fill={HF.dust} opacity={0.7 * (1 - t)} filter="url(#tornS)" />;
        })}
      </g>}
      <HFHouse up={up} />
    </g>);
  }
  return (
    <AbsoluteFill>
      {sfx}
      <svg viewBox="0 0 1080 1920" style={{ position: "absolute", inset: 0 }}>
        <g transform={`translate(${zx} ${zy}) scale(${zoom}) translate(${-zx} ${-zy})`}>{body}</g>
      </svg>
      {s.beat === "hook" && <CHook lines={s.hook ?? [s.line]} red={s.red} y={250} size={92} />}
    </AbsoluteFill>
  );
};

// ---------- closing: closing night, what I pictured vs what happened, collage (2026-12-31, "Closing night: what I pictured vs what happened.") ----------
/** Expectation vs reality in the sixteen bars design, on stage on closing night (deep red curtains at both sides, a
 *  warm wash from above, the dark house with rows of paper heads along the bottom). "hook": Milo centre stage in the
 *  light, chin up. "picture": the pictured version, softer and golden: a slow paper bow, roses float down, one
 *  perfect tear. "crying": reality, scene two, he is sobbing mid line beside his scene partner, the tears fly, the
 *  paper audience leans back. "chat": after the bow, the stage goes dark, the cast group chat on his phone shrinks
 *  bubble by bubble to one, then the phone folds into a paper airplane and drifts off, the lights go out and only
 *  his mustard scarf glows. No words after the hook. */
type Closing = { type: "closing"; beat: "hook" | "picture" | "crying" | "chat"; seconds: number; line: string; accent?: string; in?: StoryTransition;
  hook?: string[]; red?: number[] };
const CN = { back: "#2a1418", curtain: "#8e1f26", curtainDk: "#6a161c", floor: "#6b4a34", floorDk: "#523826", warm: "#f6d49a",
  house: "#140c0e", head: "#2b1d1f", rose: "#c8361b", stem: "#3f7a52", tear: "#9fc4d6", gold: "#f3d08a", phone: "#1f2a2a",
  bubble: "#fbf7ee", bubble2: "#7fb4ff", partner: "#5f8f5a" };
const CNFOOT = 1400;
/** The stage: back wall, two red curtains, a floor, a warm wash (light 0..1), the house of paper heads (lean in px). */
const CNStage: React.FC<{ light?: number; lean?: number; gold?: number }> = ({ light = 1, lean = 0, gold = 0 }) => {
  const f = useCurrentFrame();
  return (
    <g>
      <rect width={1080} height={1920} fill={CN.back} />
      <rect x={-30} y={1180} width={1140} height={420} fill={CN.floor} filter="url(#torn)" />
      {[1260, 1360, 1480].map((y) => <rect key={y} x={-30} y={y} width={1140} height={6} fill={CN.floorDk} opacity={0.6} />)}
      <path d="M540 560 L 160 1480 L 920 1480 z" fill={CN.warm} opacity={(0.16 + 0.1 * gold) * light} />
      <ellipse cx={540} cy={1420} rx={330} ry={46} fill={CN.warm} opacity={0.2 * light} />
      {/* curtains, gently swaying, folds as darker strips */}
      {[-1, 1].map((side) => {
        const x0 = side < 0 ? -20 : 860;
        const sw = Math.sin((f + side * 30) / 26) * 4;
        return (<g key={side} transform={`translate(${sw} 0)`} filter="url(#torn)">
          <path d={side < 0 ? "M-20 0 L240 0 Q200 700 150 1600 L-20 1600 z" : "M840 0 L1100 0 L1100 1600 L930 1600 Q880 700 840 0 z"} fill={CN.curtain} />
          {[0, 1, 2].map((k) => <rect key={k} x={x0 + 40 + k * 60} y={0} width={14} height={1600} fill={CN.curtainDk} opacity={0.7} />)}
        </g>);
      })}
      <rect x={-20} y={0} width={1120} height={120} fill={CN.curtainDk} filter="url(#torn)" />
      {/* the dark house: rows of paper heads */}
      <rect x={-30} y={1580} width={1140} height={400} fill={CN.house} />
      {[0, 1].map((row) => Array.from({ length: 9 }).map((_, k) => {
        const x = 60 + k * 120 + row * 60;
        const y = 1660 + row * 110;
        return <g key={`${row}-${k}`} transform={`translate(${-lean * (1 - row * 0.3)} ${-lean * 0.3})`} filter="url(#tornS)">
          <circle cx={x} cy={y} r={44} fill={CN.head} /><rect x={x - 60} y={y + 34} width={120} height={80} rx={30} fill={CN.head} />
        </g>;
      }))}
    </g>
  );
};
/** A paper rose falling from the flies. */
const CNRose: React.FC<{ x: number; y: number; r: number }> = ({ x, y, r }) => (
  <g transform={`translate(${x} ${y}) rotate(${r})`} filter="url(#tornS)">
    <rect x={-4} y={0} width={8} height={90} fill={CN.stem} />
    <path d="M4 40 q30 -16 40 6 q-26 10 -40 -6 z" fill={CN.stem} />
    <circle cx={0} cy={-6} r={24} fill={CN.rose} /><circle cx={-8} cy={-12} r={12} fill="#a52a16" />
  </g>
);
const ClosingScene: React.FC<{ s: Closing }> = ({ s }) => {
  const f = useCurrentFrame();
  const dur = Math.max(1, Math.round(s.seconds * FPS));
  const sfx: React.ReactNode[] = [];
  let zoom = 1, zx = 540, zy = 1100;
  const MX = 520, S = 0.95;
  let body: React.ReactNode = null;
  let dark = 0;
  if (s.beat === "hook") {
    body = (<g>
      <CNStage />
      <CMilo x={MX} y={CNFOOT} s={S} tote={false} />
    </g>);
  } else if (s.beat === "picture") {
    // the pictured version: a slow bow, roses float down, one perfect tear
    const bow = cease(f, 4, 30) - cease(f, dur - 18, dur - 4);
    const tear = cease(f, 20, dur - 6);
    sfx.push(<Sfx key="p" name="pop" at={22} vol={0.2} />);
    zoom = 1 + 0.08 * cease(f, 0, dur); zx = MX; zy = CNFOOT - 500;
    const roses = [0, 1, 2, 3, 4, 5].map((k) => {
      const y = -120 + ((f * (5 + k % 3) + k * 260) % 1500);
      const x = 270 + k * 100 + Math.sin((f + k * 40) / 18) * 30;
      return <CNRose key={k} x={x} y={y} r={Math.sin((f + k * 20) / 12) * 40} />;
    });
    const tx = MX - 30 * S, ty = CNFOOT - 490 * S + tear * 90;
    body = (<g>
      <CNStage gold={1} />
      <g transform={`rotate(${bow * 16} ${MX} ${CNFOOT})`}><CMilo x={MX} y={CNFOOT} s={S} tote={false} /></g>
      {roses}
      {tear > 0.02 && tear < 0.98 && <ellipse cx={tx} cy={ty} rx={9} ry={14} fill={CN.tear} filter="url(#tornS)" />}
      {/* the golden haze of the picture */}
      <rect width={1080} height={1920} fill={CN.gold} opacity={0.1} />
    </g>);
  } else if (s.beat === "crying") {
    // reality: scene two, sobbing mid line, tears flying, the audience leans back
    const sob = Math.abs(Math.sin(f / 2.4));
    const lean = 40 * cease(f, 6, 22);
    sfx.push(<Sfx key="p" name="punch" at={2} vol={0.4} />);
    zoom = 1.08; zx = 560; zy = CNFOOT - 420;
    const drops = Array.from({ length: 8 }).map((_, k) => {
      const t = ((f + k * 5) % 22) / 22;
      const side = k % 2 ? 1 : -1;
      const x = MX + side * (40 + t * 170);
      const y = CNFOOT - 500 * S - 60 * t + 220 * t * t;
      return <ellipse key={k} cx={x} cy={y} rx={10} ry={15} fill={CN.tear} opacity={1 - t} filter="url(#tornS)" />;
    });
    body = (<g>
      <CNStage lean={lean} />
      <CPerson x={300} y={CNFOOT - 10} s={0.82} outfit="dress" dress={CN.partner} hairStyle="curly" hair={CP.hair2} skin={CP.skin3} arms="hip" seed={3} />
      <g transform={`translate(0 ${sob * 6})`}><CMilo x={MX + 80} y={CNFOOT} s={S} tote={false} panic={0.9} talk={0.4 + 0.5 * sob} /></g>
      <g transform="translate(80 0)">{drops}</g>
    </g>);
  } else {
    // after: dark, the group chat shrinks to one bubble, the phone folds into an airplane and drifts off, scarf glows
    const shrink = cease(f, 4, Math.round(dur * 0.45));
    const fold = cease(f, Math.round(dur * 0.45), Math.round(dur * 0.58));
    const fly = cease(f, Math.round(dur * 0.58), dur - 2);
    dark = 0.35 + 0.55 * cease(f, Math.round(dur * 0.6), dur - 4);
    sfx.push(<Sfx key="w" name="whoosh" at={Math.round(dur * 0.56)} vol={0.22} />);
    const PX = 620, PY = 900;
    const bubbles = [0, 1, 2, 3, 4];
    const left = Math.max(1, Math.round(5 - 4 * shrink));
    body = (<g>
      <CNStage light={0.4} />
      <CMilo x={MX - 120} y={CNFOOT} s={S} tote={false} panic={0.4} />
      {fold < 0.99 && <g transform={`translate(${PX} ${PY}) scale(${1 - 0.6 * fold} ${1 - 0.85 * fold})`} filter="url(#torn)">
        <rect x={-150} y={-260} width={300} height={520} rx={34} fill={CN.phone} />
        <rect x={-128} y={-226} width={256} height={452} rx={14} fill="#f3ead8" />
        {bubbles.slice(0, left).map((k) => (
          <rect key={k} x={k % 2 ? -110 : -20} y={-200 + k * 84} width={130} height={56} rx={22} fill={k % 2 ? CN.bubble2 : "#d8ccb4"} />
        ))}
      </g>}
      {fold >= 0.99 && <g transform={`translate(${PX + fly * 700} ${PY - fly * 520}) rotate(${-18 + Math.sin(f / 6) * 6})`} filter="url(#tornS)">
        <path d="M-90 0 L90 -20 L-40 40 z" fill={CN.bubble} /><path d="M-90 0 L90 -20 L-20 10 z" fill="#d8ccb4" />
      </g>}
    </g>);
  }
  // the scarf glow, drawn over the dark in the last beat
  const glow = s.beat === "chat" ? cease(f, Math.round(dur * 0.7), dur - 2) : 0;
  const neckY = CNFOOT - 420 * S + Math.sin(f / 9) * 3;
  return (
    <AbsoluteFill>
      {sfx}
      <svg viewBox="0 0 1080 1920" style={{ position: "absolute", inset: 0 }}>
        <g transform={`translate(${zx} ${zy}) scale(${zoom}) translate(${-zx} ${-zy})`}>{body}</g>
        {dark > 0 && <rect width={1080} height={1920} fill={CP.ink} opacity={dark} />}
        {glow > 0.01 && <g opacity={glow}>
          <ellipse cx={MX - 120} cy={neckY + 60} rx={160} ry={130} fill={CP.mustard} opacity={0.18} />
          <g transform={`translate(${MX - 120} ${CNFOOT}) scale(${S})`} filter="url(#torn)">
            <path d="M-100 -420 q100 44 200 0 l0 46 q-100 44 -200 0 z" fill={CP.mustard} />
            <rect x={42} y={-394} width={44} height={210} fill={CP.mustard} />
          </g>
        </g>}
      </svg>
      {s.beat === "hook" && <CHook lines={s.hook ?? [s.line]} red={s.red} y={250} size={92} />}
    </AbsoluteFill>
  );
};

// ---------- freeze: one second before disaster, theatre edition, collage (2026-12-28, "One second before disaster, theatre edition.") ----------
/** Freeze frame in the sixteen bars design, in the wings during a show (blue backstage light, a costume rack, the
 *  pin rail with its fly ropes, a cue light on the wall, tall flats seen from the back). Each beat stops dead on a
 *  punch: the picture freezes (Remotion Freeze), a white flash, the colour drains a little, a cream border.
 *  "hook": Milo mid quick change in a green tunic, tugging the zip. "zip": close, the zip climbs, the teeth start
 *  to split at his belly, freeze. "lean": he leans on a flat to breathe, the flat is not fixed and starts to tip,
 *  freeze. "cue": mid sip of water, the cue light turns green, he spits and runs for the stage, his scarf tail is
 *  caught in a fly rope, the flats go down behind him like dominoes, freeze. No words after the hook. */
type FreezeS = { type: "freeze"; beat: "hook" | "zip" | "lean" | "cue"; seconds: number; line: string; accent?: string; in?: StoryTransition;
  hook?: string[]; red?: number[]; at?: number };
const FZ = { back: "#1b2232", backDk: "#141a27", blue: "#6f9bd8", floor: "#4a3d33", floorDk: "#382e26", rail: "#7a5a3a", railDk: "#5a4129",
  rope: "#d8c9a6", flat: "#d8c8a4", flatDk: "#a88f64", tunic: "#3f7a52", tunicDk: "#2d5a3c", zip: "#c9ccd1", under: "#f3ead8",
  cueBox: "#2a2a2e", red: "#e0412b", green: "#58d26b", warm: "#f6d49a", cup: "#f1eee6", water: "#9fc4d6",
  rack: "#8e8e94", g1: "#b5532e", g2: "#7a5a8e", g3: "#e2a72a", g4: "#2d3e66" };
const FFOOT = 1560;
/** The wings: blue light, the costume rack (left), the pin rail with ropes (right), the cue light, the stage glow at the left edge. */
const FWings: React.FC<{ cue?: number; stage?: number }> = ({ cue = 0, stage = 0.5 }) => {
  const f = useCurrentFrame();
  return (
    <g>
      <rect width={1080} height={1920} fill={FZ.back} />
      <rect x={0} y={0} width={1080} height={260} fill={FZ.backDk} />
      {/* blue running light from above */}
      <path d="M540 120 L 200 1600 L 880 1600 z" fill={FZ.blue} opacity={0.08} />
      {/* the stage, through the left edge: warm light spilling in */}
      <path d="M-40 520 L 260 640 L 260 1600 L -40 1700 z" fill={FZ.warm} opacity={0.12 + 0.12 * stage} />
      {/* costume rack, left */}
      <g filter="url(#torn)">
        <rect x={40} y={700} width={400} height={14} fill={FZ.rack} />
        <rect x={50} y={700} width={12} height={620} fill={FZ.rack} />
        <rect x={420} y={700} width={12} height={620} fill={FZ.rack} />
        {[FZ.g1, FZ.g2, FZ.g3, FZ.g4, FZ.g1].map((c, k) => (
          <path key={k} d={`M${90 + k * 70} 716 l-34 60 l10 300 l52 0 l10 -300 z`} fill={c} transform={`rotate(${Math.sin((f + k * 20) / 30) * 1.5} ${90 + k * 70} 716)`} />
        ))}
      </g>
      {/* pin rail, right: a timber rail with pins, ropes running up out of frame */}
      {[930, 965, 1000, 1035].map((x, k) => <rect key={k} x={x} y={-20} width={8} height={1060} fill={FZ.rope} opacity={0.9} filter="url(#tornS)" />)}
      <g filter="url(#torn)">
        <rect x={900} y={1020} width={170} height={36} fill={FZ.rail} />
        <rect x={1040} y={500} width={34} height={820} fill={FZ.railDk} />
      </g>
      {[934, 969, 1004, 1039].map((x) => <rect key={x} x={x - 4} y={1000} width={14} height={80} rx={6} fill={FZ.railDk} filter="url(#tornS)" />)}
      {/* the cue light on the wall: red, then green */}
      <g filter="url(#tornS)">
        <rect x={780} y={560} width={110} height={150} rx={12} fill={FZ.cueBox} />
        <circle cx={835} cy={612} r={30} fill={cue > 0.5 ? "#3a1a16" : FZ.red} />
        <circle cx={835} cy={668} r={22} fill={cue > 0.5 ? FZ.green : "#1c3320"} />
      </g>
      {cue > 0.5 && <circle cx={835} cy={668} r={70} fill={FZ.green} opacity={0.18} />}
      {cue <= 0.5 && <circle cx={835} cy={612} r={70} fill={FZ.red} opacity={0.14} />}
      <rect x={-30} y={1300} width={1140} height={700} fill={FZ.floor} filter="url(#torn)" />
      <rect x={-30} y={1300} width={1140} height={22} fill={FZ.floorDk} />
      {[1420, 1560, 1740].map((y) => <rect key={y} x={-30} y={y} width={1140} height={6} fill={FZ.floorDk} opacity={0.6} />)}
    </g>
  );
};
/** The green costume tunic over CMilo (Milo's own coordinates, with his idle bob). zip 0..1 = the pull from belly to
 *  collar; split 0..1 = the teeth opening in a V at his belly. */
const FTunic: React.FC<{ x: number; y: number; s: number; zip?: number; split?: number }> = ({ x, y, s, zip = 1, split = 0 }) => {
  const f = useCurrentFrame();
  const bob = Math.sin(f / 9) * 3;
  const top = -404, bot = -190;
  const py = bot - 20 - zip * (bot - 20 - (top + 24));
  const gap = split * 34;
  return (
    <g transform={`translate(${x} ${y + bob}) scale(${s})`}>
      <g filter="url(#torn)">
        <rect x={-92} y={top} width={184} height={bot - top + 10} rx={30} fill={FZ.tunic} />
        <rect x={-92} y={bot - 40} width={184} height={50} rx={16} fill={FZ.tunicDk} />
        {/* the V where the teeth part: his cream undershirt shows */}
        {gap > 1 && <path d={`M${-gap} ${bot + 6} L0 ${bot - 30 - split * 110} L${gap} ${bot + 6} z`} fill={FZ.under} />}
        <rect x={42} y={-394} width={44} height={200} fill={CP.mustard} />
      </g>
      {/* the zip teeth down the middle, the pull on them */}
      <rect x={-5} y={top + 20} width={10} height={bot - top - 40 - split * 100} fill={FZ.zip} />
      <g filter="url(#tornS)">
        <rect x={-14} y={py - 12} width={28} height={30} rx={5} fill={FZ.zip} />
        <rect x={-6} y={py + 14} width={12} height={26} rx={4} fill="#9aa0a8" />
      </g>
    </g>
  );
};
/** A flat seen from backstage: a raw canvas panel with a timber frame and a diagonal brace, standing on (x, y) = its bottom-left. */
const FFlat: React.FC<{ x: number; y: number; w?: number; h?: number; ang?: number; px?: "left" | "right" }> = ({ x, y, w = 360, h = 1080, ang = 0, px = "left" }) => (
  <g transform={`rotate(${ang} ${px === "left" ? x : x + w} ${y})`} filter="url(#torn)">
    <rect x={x} y={y - h} width={w} height={h} fill={FZ.flat} />
    <rect x={x} y={y - h} width={w} height={24} fill={FZ.flatDk} />
    <rect x={x} y={y - 24} width={w} height={24} fill={FZ.flatDk} />
    <rect x={x} y={y - h} width={24} height={h} fill={FZ.flatDk} />
    <rect x={x + w - 24} y={y - h} width={24} height={h} fill={FZ.flatDk} />
    <rect x={x} y={y - h / 2 - 10} width={w} height={20} fill={FZ.flatDk} />
    <path d={`M${x + 24} ${y - 24} L${x + w - 24} ${y - h / 2 + 10} l0 22 L${x + 24} ${y - 2} z`} fill={FZ.flatDk} opacity={0.8} />
  </g>
);
const FreezeScene: React.FC<{ s: FreezeS }> = ({ s }) => {
  const f = useCurrentFrame();
  const dur = Math.max(1, Math.round(s.seconds * FPS));
  const fz = s.beat === "hook" ? dur + 100 : Math.round(dur * (s.at ?? (s.beat === "cue" ? 0.7 : 0.6)));
  const frozen = f >= fz;
  const sfx: React.ReactNode[] = [];
  if (s.beat !== "hook") sfx.push(<Sfx key="fz" name="punch" at={fz} vol={0.5} />);
  const MS = 0.95;
  let body: React.ReactNode = null;
  let cam = { x: 540, y: 1100, k: 1 };
  if (s.beat === "hook") {
    // mid quick change: the tunic half zipped, he tugs the pull up and down
    const MX = 560, HS = 1.3, HY = FFOOT + 160;
    const tug = 0.45 + 0.12 * Math.sin(f / 3);
    body = (<g>
      <FWings />
      <CMilo x={MX} y={HY} s={HS} tote={false} panic={0.35} />
      <FTunic x={MX} y={HY} s={HS} zip={tug} />
    </g>);
  } else if (s.beat === "zip") {
    // close on him: the pull climbs to the collar, the teeth below start to part
    const MX = 540;
    const zip = cease(f, 2, Math.round(fz * 0.75));
    const split = cease(f, Math.round(fz * 0.55), fz);
    cam = { x: 540, y: FFOOT - 330 * MS, k: 1.55 };
    sfx.push(<Sfx key="z" name="whoosh" at={4} vol={0.14} />);
    body = (<g>
      <FWings />
      <CMilo x={MX} y={FFOOT} s={MS} tote={false} panic={0.2 + 0.6 * split} talk={0} />
      <FTunic x={MX} y={FFOOT} s={MS} zip={zip} split={split * 0.5} />
      {/* both hands on the pull */}
      <DArm sx={MX - 74 * MS} sy={FFOOT - 392 * MS} ang={146 - 10 * zip} c={FZ.tunic} len={112} />
      <DArm sx={MX + 74 * MS} sy={FFOOT - 392 * MS} ang={-146 + 10 * zip} c={FZ.tunic} len={112} />
    </g>);
  } else if (s.beat === "lean") {
    // a breath: he leans his shoulder on the flat's edge; it is not braced, it starts to tip away
    const lean = cease(f, 3, Math.round(fz * 0.5));
    const tip = cease(f, Math.round(fz * 0.45), fz + 4);
    const FX = 560, ang = 7 * tip;
    const MX = 430 + 40 * lean;
    body = (<g>
      <FWings />
      <FFlat x={FX} y={1330} ang={ang} px="right" />
      <g transform={`rotate(${10 * lean + 6 * tip} ${MX} ${FFOOT})`}>
        <CMilo x={MX} y={FFOOT} s={MS} tote={false} panic={0.1 + 0.8 * tip} talk={0.3 * (1 - tip) * lean} />
        <FTunic x={MX} y={FFOOT} s={MS} zip={1} />
      </g>
    </g>);
  } else {
    // mid sip; the cue light turns green; he spits, runs left for the stage; his scarf tail is caught in a fly
    // rope on the right, it yanks, and the two flats behind him go down like dominoes
    const go = Math.round(fz * 0.22);
    const run = cease(f, go + 3, fz);
    const yank = cease(f, Math.round(fz * 0.55), fz);
    sfx.push(<Sfx key="c" name="pop" at={go} vol={0.32} />, <Sfx key="w" name="whoosh" at={go + 4} vol={0.22} />);
    const MX = 580 - 250 * run, lift = 60 * run;
    const cup = f < go + 2;
    const sprayT = f - go;
    const neckX = MX + 64 * MS, neckY = FFOOT - lift - 380 * MS;
    body = (<g>
      <FWings cue={f >= go ? 1 : 0} stage={0.5 + 0.5 * run} />
      {/* two flats behind him, the second tipping into the first, both going down to the left */}
      <FFlat x={420} y={1330} w={300} h={980} ang={-62 * yank} px="left" />
      <FFlat x={700} y={1330} w={300} h={980} ang={-34 * cease(f, Math.round(fz * 0.45), fz)} px="left" />
      {/* the scarf tail stretched back to a rope on the pin rail */}
      {run > 0.05 && <path d={`M${neckX} ${neckY + 20} Q${(neckX + 969) / 2} ${Math.min(neckY, 900) - 40 * (1 - yank)} 969 ${900 - 60 * yank}`} stroke={CP.mustard} strokeWidth={36} fill="none" strokeLinecap="round" filter="url(#tornS)" />}
      <g transform={`rotate(${-18 * run} ${MX} ${FFOOT - lift})`}>
        <CMilo x={MX} y={FFOOT - lift} s={MS} tote={false} panic={cup ? 0.05 : 1} talk={cup ? 0 : 0.8} />
        <FTunic x={MX} y={FFOOT - lift} s={MS} zip={1} />
      </g>
      {/* the paper cup at his mouth, then flying off behind him */}
      {cup ? <g transform={`translate(${MX - 70} ${FFOOT - 470 * MS}) rotate(-20)`} filter="url(#tornS)"><path d="M-26 -40 h52 l-8 80 h-36 z" fill={FZ.cup} /></g>
           : <g transform={`translate(${MX + 60 + sprayT * 14} ${FFOOT - 470 * MS - sprayT * 10 + sprayT * sprayT * 0.8}) rotate(${sprayT * 25})`} filter="url(#tornS)"><path d="M-26 -40 h52 l-8 80 h-36 z" fill={FZ.cup} /></g>}
      {/* the spray of water from his mouth */}
      {!cup && sprayT < 16 && [0, 1, 2, 3, 4].map((k) => <ellipse key={k} cx={MX - 30 - sprayT * (8 + k * 3)} cy={FFOOT - lift - 455 * MS + (k - 2) * 14 + sprayT * 1.5} rx={9} ry={7} fill={FZ.water} opacity={1 - sprayT / 16} filter="url(#tornS)" />)}
    </g>);
  }
  // the stop: a white flash, the colour drains a little, a slight push in, a cream border
  const flash = frozen ? Math.max(0, 1 - (f - fz) / 6) : 0;
  const push = frozen ? 1 + 0.035 * cease(f, fz, fz + 3) : 1;
  const k = cam.k * push;
  return (
    <AbsoluteFill>
      {sfx}
      <AbsoluteFill style={{ filter: frozen ? "saturate(0.55) contrast(1.08)" : undefined }}>
        <Freeze frame={Math.min(fz, dur)} active={(fr: number) => fr >= fz}>
          <svg viewBox="0 0 1080 1920" style={{ position: "absolute", inset: 0 }}>
            <g transform={`translate(540 ${cam.k > 1 ? 1050 : cam.y}) scale(${k}) translate(${-cam.x} ${-cam.y})`}>{body}</g>
          </svg>
        </Freeze>
      </AbsoluteFill>
      {frozen && <AbsoluteFill style={{ border: "22px solid #f3ead8", boxSizing: "border-box" }} />}
      {flash > 0 && <AbsoluteFill style={{ background: "#ffffff", opacity: 0.7 * flash }} />}
      {s.beat === "hook" && <CHook lines={s.hook ?? [s.line]} red={s.red} y={250} size={96} />}
    </AbsoluteFill>
  );
};

export const StoryVideo: React.FC<{ spec: StorySpec }> = ({ spec }) => {
  applyLook(spec.look ?? "paper");
  const frame = useCurrentFrame();
  const starts: number[] = [];
  let acc = 0;
  for (const sc of spec.scenes) {
    starts.push(acc);
    acc += Math.round(sc.seconds * FPS);
  }
  // Phone shots that follow another phone shot stay in place (screen swap), no camera move.
  const ph = (t?: string) => t === "phone" || t === "screens";
  const trans: (StoryTransition | "swap" | "none")[] = spec.scenes.map((sc, i) =>
    i === 0 ? "none" : ph(sc.type) && ph(spec.scenes[i - 1].type) ? "swap"
      : (((t: StoryTransition) => (t === "tear" ? "cut" : t))((sc as { in?: StoryTransition }).in ?? spec.transition ?? "slide")));
  // tear is retired (Canberk, 2026-11-24: "paper tear not good"); a tear in a spec plays as a hard cut
  const moves = trans.map((t) => t === "slide" || t === "whip");
  const TT = trans.map((t) => (t === "whip" ? 9 : T)); // frames the camera takes to arrive
  const slot: number[] = [];
  spec.scenes.forEach((_, i) => slot.push(i === 0 ? 0 : slot[i - 1] + (moves[i] ? 1 : 0)));
  let cam = 0;
  let blur = 0;
  spec.scenes.forEach((_, i) => {
    if (i > 0 && moves[i]) {
      const p = prog(frame, starts[i] - TT[i], starts[i]);
      cam += p;
      if (trans[i] === "whip") blur = Math.max(blur, 26 * Math.sin(Math.PI * p));
    }
  });
  // gentle sway so the camera is never fully parked
  const sway = 26 * Math.sin(frame / 38);
  const camEase = cam * 1080 + sway;
  const slots = slot[slot.length - 1] + 1;

  const renderScene = (sc: StoryScene, i: number) => {
    const phoneish = (t?: string) => t === "phone" || t === "screens";
    const firstPhone = phoneish(sc.type) && !(i > 0 && phoneish(spec.scenes[i - 1].type));
    return sc.type === "screens" ? <ScreensScene s={sc} first={firstPhone} /> :
      sc.type === "night" ? <NightScene s={sc} /> :
      sc.type === "books" ? <BooksScene s={sc} /> :
      sc.type === "thinking" ? <ThinkingScene s={sc} /> :
      sc.type === "email" ? <EmailScene s={sc} /> :
      sc.type === "phone" ? <PhoneScene s={sc} first={firstPhone} /> :
      sc.type === "notify" ? <NotifyScene s={sc} /> :
      sc.type === "stage" ? <StageScene s={sc} /> :
      sc.type === "lobby" ? <LobbyScene s={sc} /> :
      sc.type === "panel" ? <PanelScene s={sc} /> :
      sc.type === "inbox" ? <InboxScene s={sc} /> :
      sc.type === "bring" ? <BringScene s={sc} /> :
      sc.type === "runs" ? <RunsScene s={sc} /> :
      sc.type === "kitchen" ? <KitchenScene s={sc} /> :
      sc.type === "book" ? <BookScene s={sc} /> :
      sc.type === "ten" ? <TenScene s={sc} /> :
      sc.type === "callback" ? <CallbackScene s={sc} /> :
      sc.type === "folder" ? <FolderScene s={sc} /> :
      sc.type === "floor" ? <FloorScene s={sc} /> :
      sc.type === "ready" ? <ReadyScene s={sc} /> :
      sc.type === "spiral" ? <SpiralScene s={sc} /> :
      sc.type === "rewind" ? <RewindScene s={sc} /> :
      sc.type === "cafe" ? <CafeScene s={sc} /> :
      sc.type === "train" ? <TrainScene s={sc} /> :
      sc.type === "chair" ? <ChairScene s={sc} /> :
      sc.type === "hall" ? <HallScene s={sc} /> :
      sc.type === "fumble" ? <FumbleScene s={sc} /> :
      sc.type === "gone" ? <GoneScene s={sc} /> :
      sc.type === "thud" ? <ThudScene s={sc} /> :
      sc.type === "dry" ? <DryScene s={sc} /> :
      sc.type === "scatter" ? <ScatterScene s={sc} /> :
      sc.type === "tally" ? <TallyScene s={sc} /> :
      sc.type === "snap" ? <SnapScene s={sc} /> :
      sc.type === "fresh" ? <FreshScene s={sc} /> :
      sc.type === "notice" ? <NoticeScene s={sc} /> :
      sc.type === "tower" ? <TowerScene s={sc} /> :
      sc.type === "buried" ? <BuriedScene s={sc} /> :
      sc.type === "cards" ? <CardsScene s={sc} /> :
      sc.type === "oneam" ? <OneAmScene s={sc} /> :
      sc.type === "peeks" ? <PeeksScene s={sc} /> :
      sc.type === "pillow" ? <PillowScene s={sc} /> :
      sc.type === "selftape" ? <SelfTapeScene s={sc} /> :
      sc.type === "ophelias" ? <OpheliasScene s={sc} /> :
      sc.type === "cutout" ? <CutoutScene s={sc} /> :
      sc.type === "busstop" ? <BusStopScene s={sc} /> :
      sc.type === "libdesk" ? <LibDeskScene s={sc} /> :
      sc.type === "sofa" ? <SofaScene s={sc} /> :
      sc.type === "scroll" ? <ScrollScene s={sc} /> :
      sc.type === "piano" ? <PianoScene s={sc} /> :
      sc.type === "tier" ? <TierScene s={sc} /> :
      sc.type === "types" ? <TypesScene s={sc} /> :
      sc.type === "wild" ? <WildScene s={sc} /> :
      sc.type === "says" ? <SaysScene s={sc} /> :
      sc.type === "stages" ? <StagesScene s={sc} /> :
      sc.type === "chat" ? <ChatScene s={sc} /> :
      sc.type === "under" ? <UnderScene s={sc} /> :
      sc.type === "opening" ? <OpeningScene s={sc} /> :
      sc.type === "speedrun" ? <SpeedrunScene s={sc} /> :
      sc.type === "quiz" ? <QuizScene s={sc} /> :
      sc.type === "swipe" ? <SwipeScene s={sc} /> :
      sc.type === "casting" ? <CastingScene s={sc} /> :
      sc.type === "trailer" ? <TrailerScene s={sc} /> :
      sc.type === "roll" ? <RollScene s={sc} /> :
      sc.type === "cue" ? <CueScene s={sc} /> :
      sc.type === "whisper" ? <WhisperScene s={sc} /> :
      sc.type === "dinner" ? <DinnerScene s={sc} /> :
      sc.type === "spotlight" ? <SpotlightScene s={sc} /> :
      sc.type === "carol" ? <CarolScene s={sc} /> :
      sc.type === "places" ? <PlacesScene s={sc} /> :
      sc.type === "wrapped" ? <WrappedScene s={sc} /> :
      sc.type === "tech" ? <TechScene s={sc} /> :
      sc.type === "rate" ? <RateScene s={sc} /> :
      sc.type === "holiday" ? <HolidayScene s={sc} /> :
      sc.type === "juggle" ? <JuggleScene s={sc} /> :
      sc.type === "duel" ? <DuelScene s={sc} /> :
      sc.type === "strike" ? <StrikeScene s={sc} /> :
      sc.type === "freeze" ? <FreezeScene s={sc} /> :
      sc.type === "resolve" ? <ResolveScene s={sc} /> :
      sc.type === "blank" ? <BlankScene s={sc} /> :
      sc.type === "closing" ? <ClosingScene s={sc} /> :
      sc.type === "havefun" ? <HaveFunScene s={sc} /> :
      sc.type === "habitat" ? <HabitatScene s={sc} /> :
      sc.type === "latetext" ? <LateTextScene s={sc} /> :
      sc.type === "quickchange" ? <QuickChangeScene s={sc} /> :
      sc.type === "firstback" ? <FirstBackScene s={sc} /> :
      sc.type === "flood" ? <FloodScene s={sc} /> :
      <EndScene s={sc} />;
  };

  const spans: [number, number][] = (spec.voice?.lines ?? []).map((l) => [Math.round(l.at * FPS), Math.round((l.at + (l.dur ?? 2)) * FPS)]);

  return (
    <SpeechCtx.Provider value={spans}>
    <AbsoluteFill style={{ background: C.paper, overflow: "hidden" }}>
      <Paper />
      {LOOK === "sketch" && <SketchDefs />}
      {LOOK === "collage" && <CollageDefs />}
      {spec.music && (
        <Audio src={staticFile(`music/${spec.id}.wav`)}
          volume={(f) => {
            const base = spec.music!.volume ?? 0.42;
            // smooth duck: look a few frames around f so the bed eases down and back up
            // and stays down before the first line: the bed's opening hit sat on a quiet first word (2026-11-09)
            let k = spans.length && f < spans[0][0] ? 1 : 0; for (let d = -6; d <= 6; d += 3) k = Math.max(k, speaking(spans, f + d, 0) ? 1 : 0);
            return base * (k ? DUCK : 1);
          }} />
      )}
      {(spec.voice?.takes ?? []).map((tk, i) => (
        <Sequence key={`take${i}`} from={Math.round(tk.at * FPS)} layout="none">
          <Audio src={staticFile(tk.audio)} volume={spec.voice?.volume ?? 1} />
        </Sequence>
      ))}
      {spec.voice?.take && (
        <Sequence from={Math.round((spec.voice.take_at ?? 0.3) * FPS)} layout="none">
          <Audio src={staticFile(spec.voice.take)} volume={spec.voice?.volume ?? 1} />
        </Sequence>
      )}
      {(spec.voice?.lines ?? []).filter((l) => l.audio).map((l, i) => (
        <Sequence key={`vo${i}`} from={Math.round(l.at * FPS)} layout="none">
          <Audio src={staticFile(l.audio!)} volume={spec.voice?.volume ?? 1} />
        </Sequence>
      ))}
      {LOOK !== "collage" && <Thread slots={slots} cam={camEase} />}
      {blur > 0.5 && (
        <svg width={0} height={0} style={{ position: "absolute" }}>
          <filter id="mblur" x="-10%" y="0" width="120%" height="100%"><feGaussianBlur stdDeviation={`${blur.toFixed(1)} 0`} /></filter>
        </svg>
      )}
      {spec.scenes.map((sc, i) => {
        const frames = Math.round(sc.seconds * FPS);
        const x = slot[i] * 1080 - camEase;
        const tr = trans[i];
        const from = i === 0 ? -PREROLL : moves[i] ? starts[i] - TT[i] : starts[i];
        const under = trans[i + 1] === "tear" ? 12 : 0; // stay underneath while the next scene tears in
        const look = LOOK === "riso" ? "drop-shadow(7px 5px 0 rgba(255,61,127,0.55))"
          : LOOK === "sketch" && sc.type !== "screens" ? "url(#pencil)" : "";
        const filt = [look, blur > 0.5 ? "url(#mblur)" : ""].filter(Boolean).join(" ") || undefined;
        // punch: scale in from 1.22 over 8 frames; tear: a torn edge sweeps up from the bottom over 12 frames
        const lf = frame - starts[i];
        const punch = tr === "punch" && lf >= 0 && lf < 10 ? 1 + 0.22 * (1 - Easing.out(Easing.cubic)(lf / 10)) : 1;
        let clip: string | undefined;
        if (tr === "tear" && lf < 12) {
          const top = 1920 * (1 - Easing.out(Easing.cubic)(Math.max(0, lf) / 12));
          const pts = Array.from({ length: 19 }, (_, k) => `${(k * 60).toFixed(0)}px ${(top + ((k * 37 + i * 11) % 5) * 9 - 18).toFixed(0)}px`);
          clip = `polygon(${pts.join(", ")}, 1080px 1920px, 0px 1920px)`;
        }
        return (
          <React.Fragment key={i}>
            {tr === "slide" && <Sfx name="slide" at={starts[i] - T} vol={0.28} />}
            {tr === "whip" && <Sfx name="whoosh" at={starts[i] - TT[i] - 2} vol={0.3} />}
            {tr === "punch" && <Sfx name="punch" at={starts[i]} vol={0.5} />}
            {tr === "tear" && <Sfx name="rip" at={starts[i] - 1} vol={0.45} />}
            {tr === "slide" && LOOK !== "collage" && (
              <Sequence from={starts[i] - T - 2} durationInFrames={T + 14}>
                <Streaks seed={i} />
              </Sequence>
            )}
            <Sequence from={from} durationInFrames={frames + (moves[i] ? TT[i] : 0) + (i === 0 ? PREROLL : 0) + under}>
              <SceneStartCtx.Provider value={from}>
                <AbsoluteFill style={{ transform: `translateX(${x}px) scale(${punch})`, filter: filt, clipPath: clip }}>{renderScene(sc, i)}</AbsoluteFill>
              </SceneStartCtx.Provider>
            </Sequence>
          </React.Fragment>
        );
      })}
      {spec.hud && <SpeedrunHud h={spec.hud} />}
      {spec.hud && <SpeedrunSplitSfx h={spec.hud} />}
      {LOOK === "riso" && <RisoGrain />}
      {spec.voice?.lines?.length && spec.voice.subtitles !== false ? (
        <StoryCaptions lines={spec.voice.lines} hook={(spec.scenes[0] as { line?: string } | undefined)?.line}
          high={spec.scenes.reduce<{ t: number; r: [number, number][] }>((acc, sc) => {
            if (sc.type === "screens") acc.r.push([acc.t, acc.t + sc.seconds]);
            acc.t += sc.seconds; return acc;
          }, { t: 0, r: [] }).r}
          until={spec.scenes[spec.scenes.length - 1]?.type === "end" ? spec.scenes.slice(0, -1).reduce((n, sc) => n + sc.seconds, 0) : 1e9} />
      ) : null}
    </AbsoluteFill>
    </SpeechCtx.Provider>
  );
};
