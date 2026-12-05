import { describe, expect, it } from 'vitest';
import { musclesForExercise, musclesForExercises } from './exercise-muscles';

describe('exercise muscle catalog', () => {
  it('maps common compound exercises to SVG identifiers', () => {
    expect(musclesForExercise('Press de banca')).toEqual(['pecho', 'hombros', 'triceps']);
    expect(musclesForExercise('Extensión de cuádriceps')).toEqual(['cuadriceps']);
    expect(musclesForExercise('Jalón al pecho')).toEqual(['espalda', 'biceps']);
  });

  it('deduplicates a whole workout and leaves unknown exercises unmapped', () => {
    expect(musclesForExercises(['Press de banca', 'Press militar'])).toEqual([
      'pecho',
      'hombros',
      'triceps',
    ]);
    expect(musclesForExercise('Ejercicio histórico sin catálogo')).toEqual([]);
  });
});
