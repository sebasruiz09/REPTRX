import { describe, expect, it } from 'vitest';
import { Workout } from './data';
import { calculateSetLoadKg, calculateWeeklyLoad, mondayOfWeek, shiftWeek } from './weekly-load';

const workouts: Workout[] = [
  {
    id: 'monday', profile_id: 'sebas', performed_at: '2026-12-07', title: 'Empuje',
    sets: [
      { id: 'set-1', exercise_name: 'Press', set_order: 1, weight_kg: 10, reps: 10 },
      { id: 'set-2', exercise_name: 'Extensión', set_order: 2, load_value: 100, load_unit: 'lb', load_base: 'por lado', reps: 10 },
      { id: 'set-empty', exercise_name: 'Dominada', set_order: 3, reps: 8 },
    ],
  },
  {
    id: 'sunday', profile_id: 'sebas', performed_at: '2026-12-13', title: 'Pierna',
    sets: [
      { id: 'set-3', exercise_name: 'Sentadilla', set_order: 1, load_value: 20, load_unit: 'kg', load_base: 'Total', reps: 5 },
      { id: 'set-3', exercise_name: 'Duplicada', set_order: 2, load_value: 999, load_unit: 'kg', reps: 1 },
      { exercise_name: 'Accesorio', set_order: 3, load_value: 5, load_unit: 'kg', load_base: 'placa', reps: 12 },
    ],
  },
];

describe('carga acumulada semanal', () => {
  it('suma cada serie una vez, incluye el domingo y no multiplica repeticiones', () => {
    const result = calculateWeeklyLoad(workouts, new Date('2026-12-07T00:00:00Z'));
    expect(result.sessions).toBe(2);
    expect(result.sets).toBe(5);
    expect(result.validSets).toBe(4);
    expect(result.excludedSets).toBe(1);
    expect(result.duplicateSets).toBe(1);
    expect(result.ambiguousSets).toBe(1);
    expect(result.volumeKg).toBeCloseTo(125.718474, 5);
    expect(result.volumeLb).toBeCloseTo(277.1622, 3);
    expect(result.daily.map((day) => day.date)).toEqual(['2026-12-07', '2026-12-13']);
  });

  it('normaliza decimales con coma, lb y bases por lado o por mancuerna', () => {
    expect(calculateSetLoadKg('12,5', 'KG', 'por mancuerna')).toBe(25);
    expect(calculateSetLoadKg(100, 'lb', 'por lado')).toBeCloseTo(90.718474, 6);
    expect(calculateSetLoadKg(40, 'kg', 'per_side')).toBe(80);
    expect(calculateSetLoadKg(25, 'kg', 'per_dumbbell')).toBe(50);
    expect(calculateSetLoadKg(85, 'kg', 'Total')).toBe(85);
  });

  it('excluye cargas vacías, no numéricas y unidades no admitidas', () => {
    expect(calculateSetLoadKg(null, 'kg', 'Total')).toBeNull();
    expect(calculateSetLoadKg('texto', 'kg', 'Total')).toBeNull();
    expect(calculateSetLoadKg(10, 'stone', 'Total')).toBeNull();
    expect(calculateSetLoadKg(0, 'kg', 'Total')).toBe(0);
  });

  it('calcula el lunes con la fecha civil de America/Bogota', () => {
    expect(mondayOfWeek(new Date('2026-12-14T04:30:00Z')).toISOString()).toBe(
      '2026-12-07T00:00:00.000Z',
    );
    expect(mondayOfWeek(new Date('2026-12-14T05:30:00Z')).toISOString()).toBe(
      '2026-12-14T00:00:00.000Z',
    );
    expect(shiftWeek(new Date('2026-12-07T00:00:00Z'), -1).toISOString()).toBe(
      '2026-11-30T00:00:00.000Z',
    );
  });

  it('reproduce las cifras de referencia cuando recibe las filas normalizadas', () => {
    const fixture = (date: string, load: number): Workout => ({
      id: date,
      profile_id: 'fixture',
      performed_at: date,
      title: 'Referencia',
      sets: [{ id: `set-${date}`, exercise_name: 'Carga', set_order: 1, load_value: load, load_unit: 'kg', load_base: 'Total', reps: 99 }],
    });
    const reference = [
      { start: '2026-11-23', workout: fixture('2026-11-29', 2755.8), expected: 2755.8 },
      { start: '2026-11-30', workout: fixture('2026-12-06', 2227.7), expected: 2227.7 },
      { start: '2026-12-07', workout: fixture('2026-12-13', 3729.9), expected: 3729.9 },
    ];
    for (const row of reference) {
      const result = calculateWeeklyLoad([row.workout], new Date(`${row.start}T00:00:00Z`));
      expect(result.volumeKg).toBeCloseTo(row.expected, 6);
    }
    const paolaReference = [
      { start: '2026-11-23', workout: fixture('2026-11-29', 477.4), expected: 477.4 },
      { start: '2026-11-30', workout: fixture('2026-12-06', 537), expected: 537 },
      { start: '2026-12-07', workout: fixture('2026-12-13', 760.2), expected: 760.2 },
    ];
    for (const row of paolaReference) {
      const result = calculateWeeklyLoad([row.workout], new Date(`${row.start}T00:00:00Z`));
      expect(result.volumeKg).toBeCloseTo(row.expected, 6);
    }
    const latest = calculateWeeklyLoad(
      [fixture('2026-12-13', 3729.9)],
      new Date('2026-12-07T00:00:00Z'),
    );
    expect(latest.volumeLb).toBeCloseTo(8223.1, 0);
  });
});
