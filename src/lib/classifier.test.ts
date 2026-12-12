import { describe, expect, it } from 'vitest';
import { classifyEventImpact } from './classifier';

describe('classifyEventImpact', () => {
  it('classifies food trucks as dedicated non-blocking food_truck perks', () => {
    expect(classifyEventImpact('Double Wide Burgers', '', ['Food Trucks'])).toBe('food_truck');
    expect(classifyEventImpact('La Piadina Food Truck')).toBe('food_truck');
    expect(classifyEventImpact('Wolverine Farm Happy Hour 4-6pm')).toBe('info');
    expect(classifyEventImpact('Upstairs Closed 1:30–4pm')).toBe('busy');
    expect(classifyEventImpact('Whole Space Closed 5-9pm')).toBe('conflict');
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
