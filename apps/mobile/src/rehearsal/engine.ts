// Carried from actorrise lib/rehearsal (commit 9e3414b9). Pure; keep in step with the web,
// the server's line contract and journal are shared.

/**
 * The rehearsal engine. Pure: every clock, speaker, microphone and network it
 * touches is a port handed in, so this file runs under vitest with none of
 * them. The React layer renders `snapshot()` and forwards inputs. It never
 * decides anything.
 *
 * Time is the audio clock, in seconds. A partner beat is scheduled on it to
 * the sample; the actor's turn opens at the beat's exact end, but the
 * recogniser has been listening all along (see overhear), so words that
 * arrive a breath early, or over the partner, are not lost; the handover
 * fires on the delta that completes the actor's line, not after a wait.
 * Pause stops everything at the clock; resume goes on from the line it was on
 * (mid-beat, the line sounding or the next one due), never from the top.
 */
import { lineWords, liveRead, shouldHandOver, type LiveRead, EMPTY_READ } from './live-read';
import type { EventType } from './contract';
import type { ActorTurn, PartnerTurn, Script } from './script';
import type { SpeechLang } from './speech-language';
import { Timeline } from './timeline';
import { alignMatches, tokenize, wordsMatch } from './word-match';

/** The pause between two partner lines in one beat. */
export const BREATH_S = 0.3;

/**
 * How long after the actor's turn opens the partner's last words can still be
 * arriving from the recogniser. Words first heard later than this are the
 * actor's, whatever they are.
 */
export const ECHO_WINDOW_S = 1.2;

/** A line this short cannot be told from a mishearing of it: see quiet(). */
export const SHORT_LINE_WORDS = 2;

/** Words overheard from a beat that are the beat's own, before the speaker counts as heard by the microphone. */
const LEAK_WORDS = 3;

/**
 * How many of the turn's first words are the partner's last ones, come back
 * through the speaker. The phone plays the partner out loud with no echo
 * cancelling (native/mic.ts says why), so the recogniser hears the partner,
 * and the end of the partner's line lands at the front of the actor's turn:
 * inside the lead, or late, after the turn has opened. Prod, run 1141: "Can I
 * have the dragon roll?" then "Why do you always get the last dragon roll?",
 * and the actor's line was taken on the, dragon, roll before he spoke.
 *
 * The echo is a run of the turn's first words that is also the run the
 * partner's line ends on (its last word, or the one before: the recogniser
 * drops last words). A word or two of something else may sit in front of it,
 * the recogniser's guess at the word the lead cut in half. Returns the count
 * of words to take off the front, 0 when there is no such run.
 */
export function echoEnd(heard: string[], tail: string[], lang: SpeechLang = 'en'): number {
  const P = tail.length;
  if (!P) return 0;
  for (let start = 0; start <= 2 && start < heard.length; start++) {
    for (let k = Math.min(heard.length - start, P); k >= 1; k--) {
      if (k === 1 && start > 0 && P > 1) continue; // one word, not at the front: could be anything
      for (const end of [P, P - 1]) {
        const from = end - k;
        if (from < 0) continue;
        let same = true;
        for (let i = 0; i < k && same; i++) same = wordsMatch(tail[from + i], heard[start + i], lang);
        if (same) return start + k;
      }
    }
  }
  return 0;
}

export interface EnginePorts {
  clock: { now: () => number; outputLatency: () => number };
  player: {
    /** Decoded length in seconds, or null if the line is not ready yet. */
    duration: (lineIndex: number) => number | null;
    /** Schedule the line at `at` on the audio clock. False = not playable yet: held like a cold line. */
    play: (lineIndex: number, at: number) => boolean;
    stopAll: () => void;
  };
  mic: {
    /** Tell the transcriber what is coming. Sent when the partner starts. */
    prime: (keywords: string[]) => void;
    /** The recogniser runs from here until stop(): through the partner's lines too, so a cut-in is heard. */
    listen: () => void;
    stop: () => void;
    /** How many times the recogniser has been started this run, for the journal. Optional. */
    starts?: () => number;
    /** The actor's turn: words from here on (and a breath before) are the line being read. */
    open: () => void;
    close: () => void;
  };
  /** On the handover path, before the partner plays. MUST be O(1) and must not
   *  perform I/O: buffer it; the hook flushes on a microtask. */
  journal: { emit: (type: EventType, lineIndex: number | null, atMs: number, payload?: Record<string, unknown>) => void };
  /** Run `fn` when the audio clock reaches `at`. Returns a cancel. */
  schedule: (at: number, fn: () => void) => () => void;
}

export type EngineState = 'ready' | 'partner' | 'actor' | 'paused' | 'ended';

export interface Snapshot {
  state: EngineState;
  actor: string; // the character the actor is reading
  turnIndex: number;
  /** The line the actor is on, or the partner line currently sounding. */
  lineIndex: number;
  read: LiveRead;
  /** Which partner line in the current beat is sounding, by line index. */
  sounding: number | null;
  /** Lines the actor has already read, index → matched word indices. */
  heard: Map<number, Set<number>>;
}

export class Engine {
  private state: EngineState = 'ready';
  private turnIndex = 0;
  private read: LiveRead = EMPTY_READ;
  private sounding: number | null = null;
  private heard = new Map<number, Set<number>>();
  private cancels: Array<() => void> = [];
  private startedAt = 0;
  private timeline = new Timeline();
  private waiting: { line: number; position: number; due: number } | null = null; // a held cold line
  private beat: { position: number; end: number }[] = []; // the lines scheduled, and their ends
  private resumeFrom = 0; // position in the beat that resume goes on from; -1 = the next turn
  private primed = -1; // the actor turn last primed for; cleared with the mic
  private listeners = new Set<() => void>();
  private lang: SpeechLang;
  private textOf = new Map<number, string>();
  /** The words of the beat sounding now, from the line it started on. */
  private beatWords: string[] = [];
  /** The microphone has heard the partner this run: the phone is on its speaker. Cleared by a pause (headphones may go in). */
  private leak = false;
  /** The last partner line's words, when the turn opened on the beat's own end. Null after a jump, a cut-in, a resume. */
  private echoTail: string[] | null = null;
  /** Of the turn's words: how many were the partner's (echoN), and the actor's own (heard). */
  private echoN = 0;
  private echoSuspects = 0;
  private said: string[] = [];

  constructor(private script: Script, private ports: EnginePorts) {
    this.lang = script.lang ?? 'en';
    for (const l of script.lines) this.textOf.set(l.index, l.text);
  }

  private wordsOf(lines: number[]): string[] {
    return lines.flatMap(l => lineWords(this.textOf.get(l) ?? '', this.lang));
  }

  // ── reading ──

  snapshot(): Snapshot {
    const turn = this.script.turns[this.turnIndex];
    const lineIndex = turn ? (turn.kind === 'actor' ? turn.lineIndex : (this.sounding ?? turn.lineIndices[0])) : -1;
    return {
      state: this.state, actor: this.script.actor, turnIndex: this.turnIndex, lineIndex,
      read: this.read, sounding: this.sounding, heard: this.heard,
    };
  }

  subscribe(fn: () => void) { this.listeners.add(fn); return () => { this.listeners.delete(fn); }; }
  private changed() { this.listeners.forEach(fn => fn()); }

  private atMs() { return (this.ports.clock.now() - this.startedAt) * 1000; }

  // ── inputs from the actor ──

  /** Start at `fromLine`'s turn (a resume), or at the top. A beat starts from its first line. */
  begin(fromLine?: number) {
    if (this.state !== 'ready') return;
    this.startedAt = this.ports.clock.now();
    this.ports.journal.emit('started', fromLine ?? null, 0);
    // One recogniser for the whole run, primed with the whole part: it is
    // listening while the partner speaks, so the actor can come in over the
    // partner's last words, or cut the partner off, and lose nothing.
    this.ports.mic.prime(this.partKeywords());
    this.ports.mic.listen();
    this.enter(fromLine === undefined ? 0 : this.script.turnOfLine[fromLine] ?? 0);
  }

  /** Every actor turn's keywords, once each, up to the recogniser's hundred. */
  private partKeywords(): string[] {
    const all = new Set<string>();
    for (const t of this.script.turns) if (t.kind === 'actor') for (const k of t.keywords) all.add(k);
    return [...all].slice(0, 100);
  }

  /** Audio stopped at the clock, mic off; remembers the line resume goes on from. */
  pause() {
    if (this.state !== 'partner' && this.state !== 'actor') return;
    const now = this.ports.clock.now();
    // The line sounding now, or the next one due (in a breath, or held cold).
    // None, in a beat, means it had finished: resume goes on to the next turn.
    this.resumeFrom = this.beat.find(b => b.end > now)?.position ?? this.waiting?.position ?? (this.state === 'partner' ? -1 : 0);
    this.silence();
    this.ports.mic.stop();
    this.leak = false;
    this.state = 'paused';
    this.ports.journal.emit('paused', this.snapshot().lineIndex, this.atMs());
    this.changed();
  }

  /** The same line again, at now: an actor line from its first word, a beat from the line it was on. */
  resume() {
    if (this.state !== 'paused') return;
    this.ports.journal.emit('resumed', this.snapshot().lineIndex, this.atMs());
    this.ports.mic.listen();
    if (this.resumeFrom < 0) { this.enter(this.turnIndex + 1); return; } // the beat had finished
    const turn = this.script.turns[this.turnIndex];
    this.read = EMPTY_READ;
    this.clearHeard();
    this.waiting = null;
    this.timeline.reset();
    if (turn.kind === 'partner') this.startBeat(turn, this.resumeFrom); else this.openMic(turn);
    this.changed();
  }

  /** The actor's line: read as skipped. A partner line: on to the line after it, or the end. */
  skip() {
    if (this.state === 'actor') { this.finishActorTurn('skipped'); return; }
    if (this.state !== 'partner') return;
    const next = this.snapshot().lineIndex + 1;
    if (this.script.turnOfLine[next] === undefined) { this.silence(); this.enter(this.script.turns.length); return; }
    this.jumpTo(next);
  }

  back() {
    if (this.state === 'ended' || this.state === 'ready') return;
    let i = this.turnIndex - 1;
    while (i >= 0 && this.script.turns[i].kind !== 'actor') i--;
    this.jumpToTurn(Math.max(i, 0));
  }

  /** Start at `lineIndex`: an actor line from its first word, a partner line inside its beat from that line on. */
  jumpTo(lineIndex: number) {
    if (this.state === 'ready' || this.state === 'ended') return;
    const t = this.script.turnOfLine[lineIndex];
    if (t === undefined) return;
    const turn = this.script.turns[t];
    this.jumpToTurn(t, turn.kind === 'partner' ? Math.max(0, turn.lineIndices.indexOf(lineIndex)) : 0);
  }

  /** `reason` lands in the event's payload: stt_failed, left, unmounted... */
  abandon(reason?: string) {
    if (this.state === 'ended' || this.state === 'ready') return;
    this.silence();
    this.ports.mic.stop();
    this.ports.journal.emit('abandoned', this.snapshot().lineIndex, this.atMs(), reason ? { reason } : {});
    this.state = 'ended';
    this.changed();
  }

  private jumpToTurn(t: number, position = 0) {
    const from = this.snapshot().lineIndex;
    const turn = this.script.turns[t];
    this.silence();
    this.ports.journal.emit('jumped', turn.kind === 'partner' ? turn.lineIndices[position] : turn.lineIndex, this.atMs(), { from });
    this.enter(t, undefined, position);
  }

  // ── inputs from the transcriber ──

  delta(transcript: string) {
    if (this.state !== 'actor') return; // partner bleed, or a paused mic
    const turn = this.script.turns[this.turnIndex] as ActorTurn;
    const now = this.ports.clock.now();
    this.timeline.mark('delta', now);
    if (this.timeline.get('first_delta') === undefined) this.timeline.mark('first_delta', now);
    // The partner's last words, back through the speaker, come off the front
    // (echoEnd). Only while they can still be arriving: after that the count
    // stands, and a revision of the transcript cannot move it.
    const tokens = tokenize(transcript, this.lang);
    const open = this.timeline.get('mic_open') ?? now;
    if (this.echoTail && now - open <= ECHO_WINDOW_S) {
      this.echoSuspects = echoEnd(tokens, this.echoTail, this.lang);
      // Taken off the read only once the speaker is known to reach the
      // microphone: on headphones the same words are the actor's.
      this.echoN = this.leak ? this.echoSuspects : 0;
    }
    const mine = tokens.slice(Math.min(this.echoN, tokens.length));
    this.said = tokens.slice(Math.min(Math.max(this.echoN, this.echoSuspects), tokens.length));
    // The read carries on from the last delta of this turn, so the reading
    // position only moves forward; enter() and resume() reset it to EMPTY_READ.
    this.read = liveRead(turn.words, mine.join(' '), this.read, this.lang);
    if (shouldHandOver({ ...this.read, turnEnded: false })) {
      this.finishActorTurn('last_word');
      return;
    }
    this.changed();
  }

  /**
   * Words heard while the partner is speaking. The actor coming in on their
   * next line, the first words of it in order, cuts the partner off: the beat
   * stops where it is and the actor's turn opens with those words already
   * read. Three words, or the whole line when it is shorter, and one of them
   * the line's first or second: enough that the partner's own voice through
   * the speaker, or a word of agreement, never takes the line away.
   */
  overhear(transcript: string) {
    if (this.state !== 'partner') return;
    let tokens = tokenize(transcript, this.lang);
    // The beat's own words, heard back: the phone is on its speaker. From
    // then on they are taken out of what is overheard, so the partner saying
    // "why do you" cannot cut itself off for an actor whose line starts the same.
    const own = this.beatWords.length ? alignMatches(this.beatWords, tokens, { lang: this.lang }) : [];
    if (!this.leak && own.length >= LEAK_WORDS) this.leak = true;
    if (this.leak && own.length) {
      const echo = new Set<number>();
      for (const m of own) for (let j = m.transcriptStart; j < m.transcriptEnd; j++) echo.add(j);
      tokens = tokens.filter((_, j) => !echo.has(j));
    }
    const next = this.script.turns[this.turnIndex + 1];
    if (!next || next.kind !== 'actor') return;
    const read = liveRead(next.words, tokens.join(' '), EMPTY_READ, this.lang);
    const need = Math.min(3, next.words.length);
    if (read.matched.size < need || !(read.matched.has(0) || read.matched.has(1))) return;
    const from = this.snapshot().lineIndex;
    this.ports.journal.emit('jumped', next.lineIndex, this.atMs(), { from, reason: 'cut_in' });
    this.silence(); // the partner stops mid-word; the beat's end will not fire
    this.enter(this.turnIndex + 1);
    this.read = read;
    this.timeline.mark('first_delta', this.ports.clock.now());
    if (shouldHandOver({ ...this.read, turnEnded: false })) { this.finishActorTurn('last_word'); return; }
    this.changed();
  }

  /** The transcript has stopped growing (QUIET_AFTER_WORDS_MS). */
  quiet() {
    if (this.state !== 'actor') return;
    if (shouldHandOver({ ...this.read, turnEnded: true })) { this.finishActorTurn('quiet'); return; }
    // "What?" The recogniser is at its worst on a lone word: prod, a one-word
    // line took a median 6.3s to be heard against 2.3s for two words, and one
    // in five was skipped by hand. There is nothing to match a mishearing
    // against, so on a line this short the actor having said anything of
    // their own (never the partner's echo) and stopped is the line said.
    const turn = this.script.turns[this.turnIndex] as ActorTurn;
    if (turn.words.length <= SHORT_LINE_WORDS && this.said.length > 0) this.finishActorTurn('quiet');
  }

  /** A partner line the engine was holding on has decoded: the beat goes on from it. */
  audioReady(lineIndex: number) {
    if (this.state !== 'partner' || this.waiting?.line !== lineIndex) return;
    const { position, due } = this.waiting;
    this.waiting = null;
    this.playBeat(this.script.turns[this.turnIndex] as PartnerTurn, position, Math.max(due, this.ports.clock.now()));
    this.changed();
  }

  // ── transitions ──

  private lineOfTurn(t: number) { const u = this.script.turns[t]; return u.kind === 'actor' ? u.lineIndex : u.lineIndices[0]; }

  private silence() { this.clearTimers(); this.ports.player.stopAll(); this.ports.mic.close(); this.primed = -1; }

  private clearHeard() { this.echoTail = null; this.echoN = 0; this.echoSuspects = 0; this.said = []; }

  /** Start turn `t` at now. `finished` journals the actor line just read, once its partner is scheduled. */
  private enter(t: number, finished?: (scheduled: boolean) => void, position = 0) {
    this.clearTimers();
    const turn = this.script.turns[t];
    if (!turn) { finished?.(false); this.end(); return; } // past the last turn; the snapshot stays on it
    this.turnIndex = t;
    this.read = EMPTY_READ;
    this.clearHeard();
    // The line the beat starts on is the live one from now, not only once its
    // audio is due: a jump into a beat must not show its first line meanwhile.
    this.sounding = turn.kind === 'partner' ? turn.lineIndices[position] : null;
    this.waiting = null;
    this.beat = [];
    this.timeline = new Timeline(); // `finished` still reads the old one
    let scheduled = false;
    if (turn.kind === 'partner') scheduled = this.startBeat(turn, position); else this.openMic(turn);
    finished?.(scheduled);
    this.ports.journal.emit('line_reached', this.sounding ?? this.lineOfTurn(t), this.atMs());
    this.changed();
  }

  /** True if the line at `position` was scheduled; false if it is held cold. */
  private startBeat(turn: PartnerTurn, position: number): boolean {
    this.state = 'partner';
    this.beatWords = this.wordsOf(turn.lineIndices.slice(position));
    const scheduled = this.playBeat(turn, position, this.ports.clock.now());
    // Primed as the beat starts (after play, so it never delays the sound),
    // so the transcriber is ready when the mic opens.
    this.prime(turn.index + 1);
    return scheduled;
  }

  private openMic(turn: ActorTurn) {
    this.state = 'actor';
    this.prime(turn.index);
    this.ports.mic.open();
    this.timeline.mark('mic_open', this.ports.clock.now());
  }

  /** Send turn `t`'s keywords, once: the beat before it usually already has. */
  private prime(t: number) {
    const turn = this.script.turns[t];
    if (turn?.kind !== 'actor' || this.primed === t) return;
    this.ports.mic.prime(turn.keywords);
    this.primed = t;
  }

  /**
   * Schedule the beat from `position` on, starting at `at`: each line follows
   * the last by its decoded length plus a breath, and the mic opens at the
   * last line's end, on the clock. A cold line (no duration, or play()
   * refused) holds the beat there until audioReady. True if the line at
   * `position` was scheduled.
   */
  private playBeat(turn: PartnerTurn, position: number, at: number): boolean {
    this.beat = [];
    let start = at;
    let end = at;
    for (let p = position; p < turn.lineIndices.length; p++) {
      const line = turn.lineIndices[p];
      const d = this.ports.player.duration(line);
      if (d === null || !this.ports.player.play(line, start)) {
        this.waiting = { line, position: p, due: start };
        return p > position;
      }
      const s = start;
      this.beat.push({ position: p, end: s + d });
      this.cancels.push(this.ports.schedule(s, () => { this.sounding = line; this.changed(); }));
      this.ports.journal.emit('partner_line_played', line, (s - this.startedAt) * 1000);
      end = s + d;
      start = end + BREATH_S;
    }
    this.timeline.mark('partner_end', end);
    this.cancels.push(this.ports.schedule(end, () => {
      // The turn opens on the beat's own end: its last line is what may still be arriving.
      const tail = this.wordsOf(turn.lineIndices.slice(-1));
      this.enter(this.turnIndex + 1);
      if (this.state === 'actor') this.echoTail = tail;
    }));
    return true;
  }

  private finishActorTurn(endedBy: 'last_word' | 'quiet' | 'skipped') {
    const turn = this.script.turns[this.turnIndex] as ActorTurn;
    this.ports.mic.close();
    this.timeline.mark('handover', this.ports.clock.now());
    this.heard.set(turn.lineIndex, new Set(this.read.matched));
    const marks = this.timeline, read = this.read;
    const heard = this.said, echoN = this.echoN;
    const openedAt = marks.get('mic_open');
    const now = this.ports.clock.now();
    // The next beat is scheduled at now by enter(), in this same call. The mark
    // is set only once play() has taken its first line: refused, it stays unset.
    this.enter(this.turnIndex + 1, (scheduled) => {
      if (scheduled) marks.mark('partner_scheduled', this.ports.clock.now());
      this.ports.journal.emit('actor_line_read', turn.lineIndex, this.atMs(), {
        ended_by: endedBy,
        matched: [...read.matched].sort((a, b) => a - b),
        score: read.score,
        // null when nothing was measured (a skip with no delta, a cold or refused partner line).
        handover_ms: marks.handoverMs(),
        output_latency_ms: Math.round(this.ports.clock.outputLatency() * 1000),
        // What the turn was made of, so a line that would not take can be read
        // back: the actor's own words, the partner's taken off the front, how
        // long the turn stood open, and the recogniser's starts so far.
        heard_n: heard.length,
        echo_n: echoN,
        open_ms: openedAt === undefined ? null : Math.round((now - openedAt) * 1000),
        ...(read.score < 1 && heard.length ? { heard: heard.slice(-8).join(' ') } : {}),
        ...(this.ports.mic.starts ? { mic_starts: this.ports.mic.starts() } : {}),
      });
    });
  }

  private end() {
    this.clearTimers();
    this.ports.mic.close();
    this.ports.mic.stop();
    this.state = 'ended';
    this.ports.journal.emit('completed', this.script.lines.length - 1, this.atMs(), {});
    this.changed();
  }

  private clearTimers() { this.cancels.forEach(c => c()); this.cancels = []; }
}
