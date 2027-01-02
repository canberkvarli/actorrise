import { DEFAULT_HOUR, type KnockGoal } from './knockRules';

/**
 * The first visit: what a stranger answered on the way in, and what the plan
 * says back. The answers are the welcome's own (an audition, a role, a class,
 * keeping sharp; stage, screen, both), asked before there is an account, so
 * they live on the phone until one is made (app/welcome.tsx hands them over).
 *
 * The words are here and not on the screen so they are pinned by
 * src/rehearsal/begin.test.ts: every answer, and no answer, gets a plan that
 * reads as written for it, and nothing invents a date the actor never gave.
 * Pure: what the phone remembers is src/lib/beginStore.ts.
 */

export type BeginGoal = 'audition' | 'role' | 'class' | 'practice';
export type BeginWhen = 'week' | 'month' | 'none';
export type BeginHouse = 'stage' | 'screen' | 'both';
/** Where the flow stands. `keep` is past the offer: only the account is left. */
export type BeginStep = 'welcome' | 'goal' | 'when' | 'house' | 'library' | 'partner' | 'win' | 'rhythm' | 'call' | 'plan' | 'keep';

export interface BeginState {
  goal: BeginGoal | null;
  when: BeginWhen | null;
  house: BeginHouse | null;
  hour: number | null;
  /** The first scene was run to its end. */
  ran: boolean;
  step: BeginStep;
  /** The flow was walked to its end, or left for the app. Never shown again. */
  done: boolean;
}

export const BEGIN_KEY = 'ghostlight:begin.v1';
export const FRESH: BeginState = { goal: null, when: null, house: null, hour: null, ran: false, step: 'welcome', done: false };

export const STEPS: BeginStep[] = ['welcome', 'goal', 'when', 'house', 'library', 'partner', 'win', 'rhythm', 'call', 'plan', 'keep'];

/** An audition or a role has a day it is for; a class and keeping sharp do not. */
export function asksWhen(goal: BeginGoal | null): boolean {
  return goal === 'audition' || goal === 'role';
}

/** The step after this one, for these answers. */
export function nextStep(step: BeginStep, s: Pick<BeginState, 'goal'>, opts: { canAskCall: boolean }): BeginStep {
  switch (step) {
    case 'welcome': return 'goal';
    case 'goal': return asksWhen(s.goal) ? 'when' : 'house';
    case 'when': return 'house';
    case 'house': return 'library';
    case 'library': return 'partner';
    case 'partner': return 'win';
    case 'win': return 'rhythm';
    case 'rhythm': return opts.canAskCall ? 'call' : 'plan';
    case 'call': return 'plan';
    default: return 'keep';
  }
}

/** The step before, or null where there is no going back (the scene is run; the offer is made). */
export function prevStep(step: BeginStep, s: Pick<BeginState, 'goal'>): BeginStep | null {
  switch (step) {
    case 'goal': return 'welcome';
    case 'when': return 'goal';
    case 'house': return asksWhen(s.goal) ? 'when' : 'goal';
    case 'library': return 'house';
    case 'partner': return 'library';
    case 'rhythm': return 'win';
    case 'call': return 'rhythm';
    case 'plan': return 'rhythm';
    default: return null;
  }
}

/** How far along, 0 to 1, for the rule at the top. */
export function progressOf(step: BeginStep): number {
  const at: Record<BeginStep, number> = { welcome: 0, goal: 0.1, when: 0.2, house: 0.3, library: 0.4, partner: 0.5, win: 0.72, rhythm: 0.82, call: 0.9, plan: 1, keep: 1 };
  return at[step];
}

/** What the knock is for, in the words the knock already knows. */
export function knockGoalOf(goal: BeginGoal | null): KnockGoal {
  return goal === 'audition' ? 'audition' : 'daily';
}

/** The hour as it is said in a sentence: "at nine", "at seven". */
export function hourWord(hour: number | null): string {
  const h = hour ?? DEFAULT_HOUR;
  const words = ['twelve', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven'];
  return `at ${words[h % 12]}.`;
}

/** What is typed into the search line, as this actor would ask it. */
export function askFor(goal: BeginGoal | null): string {
  switch (goal) {
    case 'audition': return 'Two minutes, funny, for an audition';
    case 'role': return 'Something close to my part, to warm up';
    case 'class': return 'A dramatic piece for class, under two minutes';
    default: return 'Something I have never tried';
  }
}

/** The line that meets the scene partner: their answer, said back. */
export function partnerLine(goal: BeginGoal | null): [string, string] {
  switch (goal) {
    case 'audition': return ['Then let us get you', 'ready.'];
    case 'role': return ['Then let us get those lines', 'down.'];
    case 'class': return ['Then let us work', 'a scene.'];
    case 'practice': return ['Then let us keep you', 'sharp.'];
    default: return ['Now, let us run', 'a scene.'];
  }
}

export interface BeginPlan {
  lead: string;
  /** The first row: done if the scene was run, still to do if it was not. */
  first: { label: string; title: string; done: boolean };
  every: { label: string; title: string; line: string };
  end: { label: string; title: string; line: string };
}

/** The plan, from whatever was answered. No answer reads as keeping sharp. */
export function planFor(s: Pick<BeginState, 'goal' | 'when' | 'house' | 'hour' | 'ran'>): BeginPlan {
  const goal: BeginGoal = s.goal ?? 'practice';
  const span = asksWhen(goal) && s.when === 'week' ? 'this week' : asksWhen(goal) && s.when === 'month' ? 'this month' : null;
  const hour = s.hour ?? DEFAULT_HOUR;
  const house = s.house === 'stage' ? 'the stage' : s.house === 'screen' ? 'the screen' : 'stage and screen';

  const lead = {
    audition: span ? `Ready for your audition ${span}.` : 'Ready when the audition comes.',
    role: span ? `Off book ${span}.` : 'Off book, at your pace.',
    class: 'Ready for every class.',
    practice: 'Sharp between jobs.',
  }[goal];

  const work = {
    audition: 'Your sides, with me reading.',
    role: 'Your script, with me reading.',
    class: 'Your class scene, any hour.',
    practice: 'A new scene, with me reading.',
  }[goal];

  const end = {
    audition: { label: span ? span.toUpperCase() : 'WHEN IT COMES', title: 'Your audition.', line: 'On your board, with a reminder.' },
    role: { label: span ? span.toUpperCase() : 'NO DATE YET', title: 'Lines down.', line: 'No script in your hand.' },
    class: { label: 'NEXT CLASS', title: 'You walk in ready.', line: 'I am never late.' },
    practice: { label: 'WHEN ONE COMES', title: 'Your audition.', line: 'The board is ready for it.' },
  }[goal];

  return {
    lead,
    first: s.ran
      ? { label: 'TONIGHT, DONE', title: 'You ran your first scene.', done: true }
      : { label: 'TONIGHT', title: 'Your first scene, when you can talk.', done: false },
    every: { label: hour < 12 ? 'EVERY MORNING' : hour < 20 ? 'EVERY EVENING' : 'EVERY NIGHT', title: work, line: `Or a speech from the shelf, for ${house}.` },
    end,
  };
}
