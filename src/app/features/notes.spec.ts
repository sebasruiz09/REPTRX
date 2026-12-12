import { describe, expect, it } from 'vitest';
import { Workout } from '../core/data';
import { collectWorkoutNotes } from './notes';

const workouts: Workout[] = [
  {
    id: 'older',
    profile_id: 'sebas',
    performed_at: '2026-12-01',
    title: 'Empuje',
    sets: [
      {
        id: 'old-set',
        exercise_name: 'Press banca',
        set_order: 1,
        reps: 8,
        notes: 'Cerrar bien las escápulas',
      },
    ],
  },
  {
    id: 'newer',
    profile_id: 'sebas',
    performed_at: '2026-12-08',
    title: 'Empuje',
    sets: [
      {
        id: 'set-1',
        exercise_name: 'Press banca',
        set_order: 1,
        reps: 8,
        notes: '  Cerrar  bien las escápulas ',
      },
      {
        id: 'set-2',
        exercise_name: 'Press banca',
        set_order: 2,
        reps: 8,
        notes: 'Cerrar bien las escápulas',
      },
      {
        id: 'set-3',
        exercise_name: 'Press inclinado',
        set_order: 3,
        reps: 10,
        notes: 'Cerrar bien las escápulas',
      },
    ],
  },
];

describe('collectWorkoutNotes', () => {
  it('evita notas repetidas del mismo ejercicio y conserva la más reciente', () => {
    const notes = collectWorkoutNotes(workouts);

    expect(notes).toHaveLength(2);
    expect(notes[0]).toMatchObject({
      exercise: 'Press banca',
      date: '2026-12-08',
      content: 'Cerrar  bien las escápulas',
    });
  });

  it('conserva el mismo contenido cuando corresponde a otro ejercicio', () => {
    expect(collectWorkoutNotes(workouts).map((note) => note.exercise)).toEqual([
      'Press banca',
      'Press inclinado',
    ]);
  });
});
