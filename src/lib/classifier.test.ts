import { describe, expect, it } from 'vitest';
import { classifyEventImpact } from './classifier';

describe('classifyEventImpact', () => {
  it('classifies food trucks as non-blocking info', () => {
    expect(classifyEventImpact('Double Wide Burgers', '', ['Food Trucks'])).toBe('info');
    expect(classifyEventImpact('La Piadina Food Truck')).toBe('info');
  });

  it('classifies casual Commander & FNM as mtg_event and big Prerelease/RCQ as busy', () => {
    expect(classifyEventImpact('Friday Night Magic')).toBe('mtg_event');
    expect(classifyEventImpact('Casual Commander Night')).toBe('mtg_event');
    expect(classifyEventImpact('Lorwyn Eclipsed Prerelease')).toBe('busy');
    expect(classifyEventImpact('Regional Championship Qualifier (RCQ)')).toBe('busy');
  });

  it('classifies live music, trivia, bingo, and non-MTG tournaments as conflict', () => {
    expect(classifyEventImpact('A Very Waido Christmas (Indoors)', '', ['Live Music'])).toBe('conflict');
    expect(classifyEventImpact('Geeks Who Drink Trivia')).toBe('conflict');
    expect(classifyEventImpact('Wednesday Night Bingo')).toBe('conflict');
    expect(classifyEventImpact('Pokemon League Tournament')).toBe('conflict');
    expect(classifyEventImpact('Private Event - Taproom Closed')).toBe('conflict');
  });
});
