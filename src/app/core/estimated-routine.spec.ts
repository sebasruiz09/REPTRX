import { describe, expect, it } from 'vitest';
import { Workout } from './data';
import { EstimatedRoutineService } from './estimated-routine';

const workout = (date: string, title: string, id = `${date}-${title}`): Workout => ({
  id,
  profile_id: 'test',
  performed_at: date,
  title,
  sets: [],
});
const history = [
  workout('2026-11-30', 'Pecho'),
  workout('2026-12-01', 'Pierna'),
  workout('2026-12-02', 'Espalda'),
  workout('2026-12-07', 'Pecho'),
  workout('2026-12-08', 'Pierna'),
  workout('2026-12-09', 'Espalda'),
];
const service = new EstimatedRoutineService();

describe('EstimatedRoutineService', () => {
  it('preserves routines that occur more than once within the same split', () => {
    const dates = [
      '2026-11-30',
      '2026-12-01',
      '2026-12-02',
      '2026-12-03',
      '2026-12-04',
      '2026-12-05',
      '2026-12-07',
      '2026-12-08',
    ];
    const split = dates.map((date, index) =>
      workout(date, ['Pecho', 'Pierna', 'Pecho', 'Espalda'][index % 4]),
    );
    expect(service.estimate(split, '2026-12-09', '2026-12-09')).toMatchObject({ title: 'Pecho' });
    expect(service.estimate(split, '2026-12-10', '2026-12-09')).toMatchObject({ title: 'Pierna' });
    expect(service.estimate(split, '2026-12-11', '2026-12-09')).toMatchObject({ title: 'Pecho' });
    expect(service.estimate(split, '2026-12-12', '2026-12-09')).toMatchObject({ title: 'Espalda' });
  });
  it('learns the routine order while suggesting training every Monday through Saturday', () => {
    expect(service.estimate(history, '2026-12-14', '2026-12-14')).toMatchObject({
      kind: 'routine',
      title: 'Pecho',
    });
    expect(service.estimate(history, '2026-12-15', '2026-12-14')).toMatchObject({
      kind: 'routine',
      title: 'Pierna',
    });
    expect(service.estimate(history, '2026-12-16', '2026-12-14')).toMatchObject({
      kind: 'routine',
      title: 'Espalda',
    });
    expect(service.estimate(history, '2026-12-17', '2026-12-14')).toMatchObject({
      kind: 'routine',
      title: 'Pecho',
    });
    expect(service.estimate(history, '2026-12-18', '2026-12-14')).toMatchObject({
      kind: 'routine',
      title: 'Pierna',
    });
    expect(service.estimate(history, '2026-12-19', '2026-12-14')).toMatchObject({
      kind: 'routine',
      title: 'Espalda',
    });
    expect(service.estimate(history, '2026-12-20', '2026-12-14')).toEqual({ kind: 'rest' });
    expect(service.estimate(history, '2026-12-21', '2026-12-14')).toMatchObject({
      kind: 'routine',
      title: 'Pecho',
    });
  });

  it('keeps a missed Monday pending on Tuesday and shifts the following routines', () => {
    expect(service.estimate(history, '2026-12-15', '2026-12-15')).toMatchObject({
      title: 'Pecho',
      shifted: true,
    });
    expect(service.estimate(history, '2026-12-16', '2026-12-15')).toMatchObject({
      title: 'Pierna',
      shifted: true,
    });
    expect(service.estimate(history, '2026-12-17', '2026-12-15')).toMatchObject({
      title: 'Espalda',
      shifted: true,
    });
    expect(service.estimate(history, '2026-12-22', '2026-12-15')).toMatchObject({
      title: 'Pecho',
      shifted: true,
    });
  });

  it('does not consume any routine after several missed days', () => {
    expect(service.estimate(history, '2026-12-18', '2026-12-18')).toMatchObject({ title: 'Pecho' });
    expect(service.estimate(history, '2026-12-19', '2026-12-18')).toMatchObject({
      title: 'Pierna',
    });
    expect(service.estimate(history, '2026-12-20', '2026-12-18')).toEqual({ kind: 'rest' });
    expect(service.estimate(history, '2026-12-21', '2026-12-18')).toMatchObject({
      title: 'Espalda',
    });
  });

  it('updates after a delayed session is recorded without waiting for a whole new cycle', () => {
    const updated = [...history, workout('2026-12-15', 'Pecho')];
    expect(service.estimate(updated, '2026-12-15', '2026-12-16')).toBeNull();
    expect(service.estimate(updated, '2026-12-16', '2026-12-16')).toMatchObject({
      title: 'Pierna',
    });
    expect(service.estimate(updated, '2026-12-17', '2026-12-16')).toMatchObject({
      title: 'Espalda',
    });
  });

  it('provides an initial estimate from the first three named training days', () => {
    expect(service.estimate(history.slice(0, 3), '2026-12-07', '2026-12-07')).toMatchObject({
      title: 'Pecho',
    });
  });

  it('handles a six-day split without suggesting a workout on Sunday', () => {
    const days = [
      '2026-11-30',
      '2026-12-01',
      '2026-12-02',
      '2026-12-03',
      '2026-12-04',
      '2026-12-05',
    ];
    const daily = days.map((date, index) =>
      workout(date, ['Pecho', 'Pierna', 'Espalda'][index % 3]),
    );
    expect(service.estimate(daily, '2026-12-06', '2026-12-06')).toEqual({ kind: 'rest' });
    expect(service.estimate(daily, '2026-12-07', '2026-12-06')).toMatchObject({ title: 'Pecho' });
    expect(service.estimate(daily, '2026-12-08', '2026-12-06')).toMatchObject({ title: 'Pierna' });
  });

  it('is independent of input order, duplicate sessions and title capitalization', () => {
    const duplicated = [...history, workout('2026-12-07', '  PECHO ', 'duplicate')].reverse();
    expect(service.estimate(duplicated, '2026-12-14', '2026-12-14')).toMatchObject({
      kind: 'routine',
      title: 'Pecho',
      sampleSize: 6,
    });
  });

  it('does not use later sessions to estimate a past date', () => {
    const future = [...history, workout('2026-12-16', 'Otra rutina')];
    expect(service.estimate(future, '2026-12-14', '2026-12-17')).toEqual(
      service.estimate(history, '2026-12-14', '2026-12-17'),
    );
  });

  it('only reports missing history when no routine can be identified', () => {
    expect(service.estimate([], '2026-12-14', '2026-12-14')).toEqual({
      kind: 'insufficient-history',
    });
    expect(service.estimate(history.slice(0, 2), '2026-12-14', '2026-12-14')).toMatchObject({
      kind: 'routine',
      title: 'Pecho',
    });
    const generic = history.map((entry) => ({ ...entry, title: 'Entrenamiento' }));
    expect(service.estimate(generic, '2026-12-14', '2026-12-14')).toEqual({
      kind: 'insufficient-history',
    });
  });

  it('uses a short existing history without requiring three or more workouts', () => {
    expect(service.estimate(history.slice(0, 1), '2026-12-14', '2026-12-14')).toMatchObject({
      kind: 'routine',
      title: 'Pecho',
      sampleSize: 1,
    });
  });

  it('recognizes the same split when titles include different dates and weekdays', () => {
    const dated = history.map((entry) => ({
      ...entry,
      title: `${entry.title} (${entry.performed_at}) - lunes`,
    }));
    expect(service.estimate(dated, '2026-12-14', '2026-12-14')).toMatchObject({
      title: 'Pecho',
      sampleSize: 6,
    });
  });

  it('uses exercise data when the query supplies generic workout titles', () => {
    const exercises = ['Press banca', 'Sentadilla', 'Remo con barra'];
    const generic = history.map((entry, index) => ({
      ...entry,
      title: `Entrenamiento ${index + 1}`,
      sets: [{ exercise_name: exercises[index % 3], set_order: 1, reps: 10 }],
    }));
    expect(service.estimate(generic, '2026-12-14', '2026-12-14')).toMatchObject({ title: 'Pecho' });
    expect(service.estimate(generic, '2026-12-15', '2026-12-14')).toMatchObject({
      title: 'Pierna',
    });
    expect(service.estimate(generic, '2026-12-16', '2026-12-14')).toMatchObject({
      title: 'Espalda',
    });
  });

  it('still suggests from an irregular history that does not repeat an exact sequence', () => {
    const titles = [
      'Pecho',
      'Pierna',
      'Espalda',
      'Hombros',
      'Pecho',
      'Espalda',
      'Pierna',
      'Pecho',
      'Hombros',
      'Espalda',
    ];
    const irregular = titles.map((title, index) =>
      workout(`2026-12-${String(index + 1).padStart(2, '0')}`, title),
    );
    expect(service.estimate(irregular, '2026-12-11', '2026-12-11')).toMatchObject({
      kind: 'routine',
      title: 'Pierna',
    });
  });

  it('keeps previously recorded routines available after a long break', () => {
    expect(service.estimate(history, '2027-06-01', '2027-06-01')).toMatchObject({
      title: 'Pecho',
      shifted: true,
    });
  });

  it('does not mutate recorded history when forecasting several months ahead', () => {
    const original = JSON.stringify(history);
    service.estimate(history, '2027-02-01', '2026-12-14');
    expect(JSON.stringify(history)).toBe(original);
  });
});
