import { describe, expect, it } from 'vitest';
import { mapCardio, mapExerciseSet, mapMeasurement, mapProfile } from './supabase-data';

describe('Supabase row mapping', () => {
  it('preserves the original load, unit, base, RIR and rest', () => {
    expect(
      mapExerciseSet({
        id: 'set-12',
        exercise_name: 'Extensión de cuádriceps',
        set_order: 12,
        weight_value: 120,
        weight_unit: 'lb',
        weight_basis: 'total',
        reps: 10,
        rir: 1,
        rest_seconds: 90,
      }),
    ).toMatchObject({
      id: 'set-12',
      exercise_name: 'Extensión de cuádriceps',
      set_order: 12,
      load_value: 120,
      load_unit: 'lb',
      load_base: 'total',
      reps: 10,
      rir: 1,
      rest_seconds: 90,
    });
  });

  it('normalizes decimal commas and keeps missing loads absent', () => {
    expect(mapExerciseSet({ id: 's1', weight_value: '12,5', weight_unit: 'KG' })).toMatchObject({
      id: 's1',
      load_value: 12.5,
      load_unit: 'kg',
    });
    const missing = mapExerciseSet({ id: 's2', exercise_name: 'Dominada', reps: 8 });
    expect(missing.load_value).toBeUndefined();
    expect(missing.weight_kg).toBeUndefined();
  });

  it('maps cardio duration and accessible profiles', () => {
    expect(mapCardio({ id: 'c1', activity: 'Caminadora', duration_seconds: 900 })).toMatchObject({
      activity: 'Caminadora',
      duration_seconds: 900,
    });
    expect(mapProfile({ profile_id: 'p1', display_name: 'Paola' })).toEqual({
      id: 'p1',
      display_name: 'Paola',
    });
  });

  it('keeps only present measurement values', () => {
    const measurement = mapMeasurement({
      id: 'm1',
      profile_id: 'p1',
      measured_at: '2026-11-19T12:00:00Z',
      waist_cm: 70,
      chest_cm: null,
    });
    expect(measurement).toMatchObject({ measured_at: '2026-11-19', waist_cm: 70 });
    expect(measurement.chest_cm).toBeUndefined();
  });
});
