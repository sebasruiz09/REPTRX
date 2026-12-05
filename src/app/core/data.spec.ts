import { describe, it, expect } from 'vitest';
import { demo, emptyData, mergeData, parseImport } from './data';
describe('Importación JSON', () => {
  it('valida los datos demo y acepta medidas incompletas', () => {
    const d = structuredClone(demo);
    d.measurements = [
      { id: 'partial', profile_id: 'demo-a', measured_at: '2026-11-20', waist_cm: 80 },
    ];
    expect(parseImport(JSON.stringify(d))).toEqual(d);
  });
  it('rechaza JSON, versiones, fechas y valores inválidos', () => {
    expect(() => parseImport('{')).toThrow('JSON inválido');
    expect(() => parseImport('{"version":2}')).toThrow('version');
    for (const invalid of [
      { measured_at: '2026-02-30' },
      { weight_kg: -1 },
      { profile_id: 'unknown' },
      { waist_cm: '80' },
    ]) {
      const d = structuredClone(demo);
      Object.assign(d.measurements[0], invalid);
      expect(() => parseImport(JSON.stringify(d))).toThrow();
    }
  });
  it('rechaza IDs duplicados y series inválidas', () => {
    const d = structuredClone(demo);
    d.measurements.push(d.measurements[0]);
    expect(() => parseImport(JSON.stringify(d))).toThrow('ID repetido');
    d.measurements.pop();
    d.workouts[0].sets[0].reps = 1.5;
    expect(() => parseImport(JSON.stringify(d))).toThrow('Serie inválida');
  });
  it('acepta el descanso en segundos y rechaza valores fuera de rango', () => {
    const valid = structuredClone(demo);
    valid.workouts[0].sets[0].rest_seconds = 90;
    expect(parseImport(JSON.stringify(valid)).workouts[0].sets[0].rest_seconds).toBe(90);
    valid.workouts[0].sets[0].rest_seconds = 3601;
    expect(() => parseImport(JSON.stringify(valid))).toThrow('descanso');
  });
  it('es idempotente y no modifica el conjunto original', () => {
    const first = mergeData(emptyData(), demo);
    const again = mergeData(first.data, demo);
    expect(again.added).toBe(0);
    expect(again.updated).toBe(0);
    expect(again.skipped).toBe(18);
    expect(emptyData().measurements).toHaveLength(0);
  });
  it('conserva la versión anterior al corregir', () => {
    const changed = structuredClone(demo);
    changed.measurements[0].weight_kg = 79;
    const result = mergeData(demo, changed);
    expect(result.updated).toBe(1);
    expect(result.revisions[0].previous).toEqual(demo.measurements[0]);
    expect(demo.measurements[0].weight_kg).toBe(78);
  });
  it('impide mover IDs entre perfiles o agregar un tercero', () => {
    const d = structuredClone(demo);
    d.measurements[0].profile_id = 'demo-b';
    expect(() => mergeData(demo, d)).toThrow('otro perfil');
    expect(() =>
      mergeData(demo, { ...emptyData(), profiles: [{ id: 'third', display_name: 'Otro' }] }),
    ).toThrow('dos perfiles');
  });
});
