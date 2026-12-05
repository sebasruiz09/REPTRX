import motivationJson from './motivation-data.json';

export interface MotivationCharacter {
  id: string;
  nombre: string;
  imagen: string;
  frases: string[];
}

export interface DailyMotivation {
  character: MotivationCharacter;
  phrase: string;
  characterIndex: number;
  phraseIndex: number;
  imageUrl: string;
}

export const motivationCharacters = motivationJson as MotivationCharacter[];
export const MOTIVATION_START_DATE = '2026-01-01';
const millisecondsPerDay = 86_400_000;
const startDay = Date.UTC(2026, 0, 1) / millisecondsPerDay;

/** Convierte una fecha local en un índice civil; no cambia por horario de verano. */
export function localDayIndex(date: Date): number {
  const civilDay = Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / millisecondsPerDay;
  return Math.floor(civilDay - startDay);
}

export function motivationForDate(
  date: Date,
  characters: MotivationCharacter[] = motivationCharacters,
): DailyMotivation {
  if (!characters.length) throw new Error('La lista de motivación está vacía.');
  const phraseCount = Math.min(...characters.map((character) => character.frases.length));
  if (!phraseCount) throw new Error('Cada personaje necesita al menos una frase.');
  const cycleLength = characters.length * phraseCount;
  const cycleDay = ((localDayIndex(date) % cycleLength) + cycleLength) % cycleLength;
  const characterIndex = cycleDay % characters.length;
  const phraseIndex = Math.floor(cycleDay / characters.length);
  const character = characters[characterIndex];
  return {
    character,
    phrase: character.frases[phraseIndex],
    characterIndex,
    phraseIndex,
    imageUrl: `/assets/motivation/reptrx-personajes/${character.imagen}`,
  };
}
