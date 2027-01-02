/**
 * When the ghost light may ask to knock, and what can be picked. Pure, so it is
 * pinned by src/rehearsal/knock-rules.test.ts.
 *
 * Until 2026-12-10 the question was put once ever, after a first save or a
 * first finished run, and a tap beside the card counted as no for good: 11
 * people were asked in 30 days, all 11 were filed as no, and 4 of 94 readers
 * could be reached.
 */

export type KnockGoal = 'audition' | 'weekly' | 'daily';
export const KNOCK_HOURS = [9, 13, 19, 21] as const;
export const DEFAULT_HOUR = 19;

/** A no is heard the second time. */
export const MAX_NOES = 2;
/** Tapping beside the card is not a no, but nobody is shown it for ever. */
export const MAX_SHOWN = 3;

export interface AskState {
  /** Before 1.1.7: the question was put, whatever the answer. */
  knockAsked?: boolean;
  knocksOn?: boolean;
  /** Switched off in Settings: that is an answer, never ask again. */
  knockOff?: boolean;
  knockNoes?: number;
  knockShown?: number;
  /** Local day it was last shown. */
  knockShownOn?: string;
}

/** An old "asked, and off" may have been a tap beside the card, so it counts as one no, not two. */
export function noesOf(s: AskState): number {
  return s.knockNoes ?? (s.knockAsked && s.knocksOn === false ? 1 : 0);
}

export function mayAsk(s: AskState, today: string): boolean {
  if (s.knocksOn === true || s.knockOff) return false;
  if (s.knockShownOn === today) return false;
  return noesOf(s) < MAX_NOES && (s.knockShown ?? noesOf(s)) < MAX_SHOWN;
}

/** Rooms the card never lands in. After a read it also stays off the next piece and out of the work. */
const NEVER = ['/curtain', '/paywall', '/auth', '/note', '/begin'];
const NOT_AFTER_READ = ['/read', '/run', '/tape', '/rehearse', '/prep', '/audition'];

export function roomForAsk(pathname: string, reason: 'read' | 'save' | 'curtain'): boolean {
  if (pathname === '/') return false;
  const inAny = (rooms: string[]) => rooms.some((r) => pathname === r || pathname.startsWith(`${r}/`));
  return !inAny(NEVER) && !(reason === 'read' && inAny(NOT_AFTER_READ));
}

/** "9 am", "7 pm"; in Turkish "09.00", "19.00". */
export function hourLabel(hour: number, locale: string): string {
  if (locale === 'tr') return `${String(hour).padStart(2, '0')}.00`;
  return `${hour % 12 === 0 ? 12 : hour % 12} ${hour < 12 ? 'am' : 'pm'}`;
}
