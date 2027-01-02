import { describe, expect, it } from 'vitest';

import { askFor, asksWhen, hourWord, knockGoalOf, nextStep, partnerLine, planFor, prevStep, STEPS } from '../lib/begin';

const base = { goal: null, when: null, house: null, hour: null, ran: true } as const;

describe('the first visit: which step follows', () => {
  it('asks when only for an audition or a role', () => {
    expect(nextStep('goal', { goal: 'audition' }, { canAskCall: true })).toBe('when');
    expect(nextStep('goal', { goal: 'role' }, { canAskCall: true })).toBe('when');
    expect(nextStep('goal', { goal: 'class' }, { canAskCall: true })).toBe('house');
    expect(nextStep('goal', { goal: 'practice' }, { canAskCall: true })).toBe('house');
    expect(nextStep('goal', { goal: null }, { canAskCall: true })).toBe('house');
    expect(asksWhen(null)).toBe(false);
  });
  it('skips the call on a phone that already said no', () => {
    expect(nextStep('rhythm', { goal: 'class' }, { canAskCall: false })).toBe('plan');
    expect(nextStep('rhythm', { goal: 'class' }, { canAskCall: true })).toBe('call');
  });
  it('goes back the way it came, and never back into the scene or the offer', () => {
    expect(prevStep('house', { goal: 'audition' })).toBe('when');
    expect(prevStep('house', { goal: 'practice' })).toBe('goal');
    expect(prevStep('win', { goal: 'audition' })).toBeNull();
    expect(prevStep('keep', { goal: 'audition' })).toBeNull();
  });
  it('walks every step to the end whatever was answered', () => {
    for (const goal of ['audition', 'role', 'class', 'practice', null] as const) {
      let step = STEPS[0];
      const seen = [step];
      while (step !== 'keep' && seen.length < 20) { step = nextStep(step, { goal }, { canAskCall: true }); seen.push(step); }
      expect(step).toBe('keep');
    }
  });
});

describe('the first visit: the plan says their answers back', () => {
  it('never invents a date', () => {
    expect(planFor({ ...base, goal: 'audition', when: 'none' }).lead).toBe('Ready when the audition comes.');
    expect(planFor({ ...base, goal: 'audition', when: null }).end.label).toBe('WHEN IT COMES');
    expect(planFor({ ...base, goal: 'audition', when: 'week' }).end.label).toBe('THIS WEEK');
    expect(planFor({ ...base, goal: 'role', when: 'month' }).lead).toBe('Off book this month.');
  });
  it('a class and keeping sharp ignore a stale date', () => {
    expect(planFor({ ...base, goal: 'class', when: 'week' }).end.label).toBe('NEXT CLASS');
    expect(planFor({ ...base, goal: 'practice', when: 'week' }).lead).toBe('Sharp between jobs.');
  });
  it('no answer reads as keeping sharp, with the board waiting', () => {
    const p = planFor(base);
    expect(p.lead).toBe('Sharp between jobs.');
    expect(p.end.line).toBe('The board is ready for it.');
    expect(p.every.line).toBe('Or a speech from the shelf, for stage and screen.');
  });
  it('does not claim a scene that was not run', () => {
    expect(planFor({ ...base, ran: false }).first.done).toBe(false);
    expect(planFor({ ...base, ran: true }).first.title).toBe('You ran your first scene.');
  });
  it('names the time of day they picked', () => {
    expect(planFor({ ...base, hour: 9 }).every.label).toBe('EVERY MORNING');
    expect(planFor({ ...base, hour: 19 }).every.label).toBe('EVERY EVENING');
    expect(planFor({ ...base, hour: 21 }).every.label).toBe('EVERY NIGHT');
    expect(hourWord(21)).toBe('at nine.');
    expect(hourWord(null)).toBe('at seven.');
  });
  it('has words for every goal and none', () => {
    for (const goal of ['audition', 'role', 'class', 'practice', null] as const) {
      expect(askFor(goal).length).toBeGreaterThan(10);
      expect(partnerLine(goal)[1].endsWith('.')).toBe(true);
    }
    expect(knockGoalOf('audition')).toBe('audition');
    expect(knockGoalOf(null)).toBe('daily');
  });
  it('carries no dashes', () => {
    for (const goal of ['audition', 'role', 'class', 'practice'] as const) {
      const p = planFor({ ...base, goal, when: 'week', house: 'stage', hour: 9 });
      expect(JSON.stringify(p)).not.toMatch(/[\u2013\u2014]/);
    }
  });
});
