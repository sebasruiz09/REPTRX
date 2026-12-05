import { describe, expect, it } from 'vitest';
import { motivationCharacters, motivationForDate } from './motivation';

const dateAtDay = (day: number, hour = 12) => new Date(2026, 0, 1 + day, hour, 0, 0);

describe('daily motivation rotation', () => {
  it('keeps the same combination throughout the local day', () => {
    const morning = motivationForDate(dateAtDay(7, 1));
    const evening = motivationForDate(dateAtDay(7, 23));
    expect(evening).toEqual(morning);
  });

  it('rotates characters first and advances the phrase on the next round', () => {
    expect(motivationForDate(dateAtDay(0))).toMatchObject({ characterIndex: 0, phraseIndex: 0 });
    expect(motivationForDate(dateAtDay(9))).toMatchObject({ characterIndex: 9, phraseIndex: 0 });
    expect(motivationForDate(dateAtDay(10))).toMatchObject({ characterIndex: 0, phraseIndex: 1 });
  });

  it('uses all 50 character and phrase combinations before repeating', () => {
    const combinations = Array.from({ length: 50 }, (_, day) => {
      const result = motivationForDate(dateAtDay(day));
      expect(result.imageUrl.endsWith(result.character.imagen)).toBe(true);
      return `${result.character.id}:${result.phraseIndex}`;
    });
    expect(new Set(combinations).size).toBe(50);
    expect(motivationForDate(dateAtDay(50))).toEqual(motivationForDate(dateAtDay(0)));
    expect(motivationCharacters).toHaveLength(10);
  });
});
