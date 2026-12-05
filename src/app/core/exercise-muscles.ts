/** Único punto de traducción entre nombres históricos de ejercicios y los IDs de los SVG. */
export const workoutMuscleColors: Record<string, string> = {
  pecho: '#c8fb35',
  hombros: '#60a5fa',
  triceps: '#a78bfa',
  biceps: '#a78bfa',
  antebrazos: '#2dd4bf',
  espalda: '#38bdf8',
  trapecios: '#818cf8',
  lumbares: '#a3a3fa',
  abdomen: '#fbbf24',
  oblicuos: '#fbbf24',
  gluteos: '#f472b6',
  cuadriceps: '#fb923c',
  isquiotibiales: '#fb923c',
  pantorrillas: '#6ee7b7',
};

const normalizeExercise = (value: string) =>
  value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLocaleLowerCase('es')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

const rules: Array<[RegExp, string[]]> = [
  [/pantorr|gemel|calf/, ['pantorrillas']],
  [/curl (femoral|de pierna)|femoral|isquio/, ['isquiotibiales']],
  [/extension.*cuadr|cuadriceps/, ['cuadriceps']],
  [/hip thrust|empuje de cadera|puente de glute/, ['gluteos']],
  [/peso muerto/, ['espalda', 'lumbares', 'gluteos', 'isquiotibiales']],
  [/sentadilla|prensa|hack|zancada|desplante/, ['cuadriceps', 'gluteos', 'isquiotibiales']],
  [/press (militar|de hombro)|arnold/, ['hombros', 'triceps']],
  [/elevacion (lateral|frontal)|pajaro|deltoid/, ['hombros']],
  [/press.*(banca|pecho)|banca|apertura|pec deck|fondos/, ['pecho', 'hombros', 'triceps']],
  [/jalon.*triceps|extension.*triceps|press frances|copa/, ['triceps']],
  [/curl|biceps/, ['biceps']],
  [/antebrazo|muneca/, ['antebrazos']],
  [/remo|jalon|dominada|pullover|dorsal/, ['espalda', 'biceps']],
  [/encogimiento|trapec/, ['trapecios']],
  [/hiperextension|lumbar/, ['lumbares']],
  [/abdominal|crunch|plancha|rueda abdominal/, ['abdomen', 'oblicuos']],
];

export function musclesForExercise(exerciseName: string): string[] {
  const normalized = normalizeExercise(exerciseName);
  const muscles = rules.flatMap(([pattern, ids]) => (pattern.test(normalized) ? ids : []));
  return [...new Set(muscles)];
}

export function musclesForExercises(exerciseNames: string[]): string[] {
  return [...new Set(exerciseNames.flatMap(musclesForExercise))];
}
