import { describe, expect, it } from 'vitest';

import { hourLabel, mayAsk, roomForAsk } from '../lib/knockRules';

const D = '2026-12-10';

describe('when the ghost light may ask', () => {
  it('asks someone never asked', () => expect(mayAsk({}, D)).toBe(true));
  it('asks once more after one no, and never after two', () => {
    expect(mayAsk({ knockNoes: 1, knockShown: 1, knocksOn: false, knockShownOn: '2026-12-09' }, D)).toBe(true);
    expect(mayAsk({ knockNoes: 2, knockShown: 2, knocksOn: false, knockShownOn: '2026-12-09' }, D)).toBe(false);
  });
  it('never twice in a day', () => expect(mayAsk({ knockShown: 1, knockShownOn: D }, D)).toBe(false));
  it('gives up after three taps beside the card', () => {
    expect(mayAsk({ knockShown: 2, knockShownOn: '2026-12-01' }, D)).toBe(true);
    expect(mayAsk({ knockShown: 3, knockShownOn: '2026-12-01' }, D)).toBe(false);
  });
  it('gives an old answer one more chance', () => expect(mayAsk({ knockAsked: true, knocksOn: false }, D)).toBe(true));
  it('leaves a yes, and a Settings off, alone', () => {
    expect(mayAsk({ knocksOn: true }, D)).toBe(false);
    expect(mayAsk({ knocksOn: false, knockOff: true }, D)).toBe(false);
  });
});

describe('where the card may land', () => {
  it('after a read: the rooms, not the next piece or the work', () => {
    expect(roomForAsk('/search', 'read')).toBe(true);
    expect(roomForAsk('/read/12', 'read')).toBe(false);
    expect(roomForAsk('/run/12', 'read')).toBe(false);
  });
  it('after a run or a save: right there', () => {
    expect(roomForAsk('/run/12', 'curtain')).toBe(true);
    expect(roomForAsk('/read/12', 'save')).toBe(true);
  });
  it('never over the paywall or the sign in', () => {
    expect(roomForAsk('/paywall', 'save')).toBe(false);
    expect(roomForAsk('/auth', 'curtain')).toBe(false);
  });
});

it('says the hour', () => {
  expect([hourLabel(9, 'en'), hourLabel(13, 'en'), hourLabel(9, 'tr')]).toEqual(['9 am', '1 pm', '09.00']);
});
