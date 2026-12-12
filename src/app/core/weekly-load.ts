import { ExerciseSet, Workout } from './data';

const LB_TO_KG = 0.45359237;
const KG_TO_LB = 2.2046226218;
const BOGOTA_TIME_ZONE = 'America/Bogota';

export interface DailyLoad {
  date: string;
  loadKg: number;
  sets: number;
}

export interface WeeklyLoad {
  start: string;
  end: string;
  volumeKg: number;
  volumeLb: number;
  sessions: number;
  sets: number;
  validSets: number;
  excludedSets: number;
  ambiguousSets: number;
  duplicateSets: number;
  daily: DailyLoad[];
}

type NormalizedLoadBase = 'total' | 'per-side' | 'ambiguous';

function normalizeText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLocaleLowerCase('es')
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function parseWeight(value: unknown): number | null {
  if (value === null || value === undefined || value === '') return null;
  const parsed =
    typeof value === 'number' ? value : Number(String(value).trim().replace(',', '.'));
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : null;
}

function normalizeLoadBase(value: unknown): NormalizedLoadBase {
  if (value === null || value === undefined || String(value).trim() === '') return 'total';
  const normalized = normalizeText(String(value));
  if (normalized === 'total') return 'total';
  if (['per side', 'per dumbbell', 'por lado', 'por mancuerna'].includes(normalized)) {
    return 'per-side';
  }
  return 'ambiguous';
}

/** Convierte una fila de serie en su carga real; no incluye repeticiones en el cálculo. */
export function calculateSetLoadKg(
  weight: unknown,
  unit: unknown,
  loadBase: unknown,
): number | null {
  const parsedWeight = parseWeight(weight);
  if (parsedWeight === null) return null;
  const normalizedUnit = typeof unit === 'string' ? unit.trim().toLowerCase() : '';
  if (normalizedUnit !== 'kg' && normalizedUnit !== 'lb') return null;
  const weightKg = normalizedUnit === 'lb' ? parsedWeight * LB_TO_KG : parsedWeight;
  return weightKg * (normalizeLoadBase(loadBase) === 'per-side' ? 2 : 1);
}

export function mondayOfWeek(reference: Date): Date {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: BOGOTA_TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(reference);
  const value = (type: Intl.DateTimeFormatPartTypes) =>
    Number(parts.find((part) => part.type === type)?.value);
  const civilDate = new Date(Date.UTC(value('year'), value('month') - 1, value('day')));
  const daysSinceMonday = (civilDate.getUTCDay() + 6) % 7;
  civilDate.setUTCDate(civilDate.getUTCDate() - daysSinceMonday);
  return civilDate;
}

export function shiftWeek(start: Date, amount: number): Date {
  const shifted = new Date(start);
  shifted.setUTCDate(shifted.getUTCDate() + amount * 7);
  return shifted;
}

export function weekIsoDate(date: Date): string {
  return date.toISOString().slice(0, 10);
}

function setLoad(set: ExerciseSet): number | null {
  const weight = set.load_value ?? set.weight_kg;
  const unit =
    set.load_unit ??
    (set.load_value === undefined && set.weight_kg !== undefined ? 'kg' : undefined);
  return calculateSetLoadKg(weight, unit, set.load_base ?? 'Total');
}

export function calculateWeeklyLoad(workouts: Workout[], weekStart: Date): WeeklyLoad {
  const weekEnd = new Date(weekStart);
  weekEnd.setUTCDate(weekEnd.getUTCDate() + 6);
  const start = weekIsoDate(weekStart);
  const end = weekIsoDate(weekEnd);
  const sessions = workouts.filter(
    (workout) => workout.performed_at >= start && workout.performed_at <= end,
  );
  const seenIds = new Set<string>();
  const daily = new Map<string, DailyLoad>();
  let sets = 0;
  let validSets = 0;
  let excludedSets = 0;
  let ambiguousSets = 0;
  let duplicateSets = 0;

  for (const workout of sessions) {
    for (const set of workout.sets) {
      if (set.id && seenIds.has(set.id)) {
        duplicateSets++;
        continue;
      }
      if (set.id) seenIds.add(set.id);
      sets++;
      const load = setLoad(set);
      if (load === null) {
        excludedSets++;
        continue;
      }
      if (normalizeLoadBase(set.load_base) === 'ambiguous') ambiguousSets++;
      validSets++;
      const day = daily.get(workout.performed_at) ?? {
        date: workout.performed_at,
        loadKg: 0,
        sets: 0,
      };
      day.loadKg += load;
      day.sets++;
      daily.set(workout.performed_at, day);
    }
  }

  const dailyLoads = [...daily.values()].sort((a, b) => a.date.localeCompare(b.date));
  const volumeKg = dailyLoads.reduce((total, day) => total + day.loadKg, 0);
  return {
    start,
    end,
    volumeKg,
    volumeLb: volumeKg * KG_TO_LB,
    sessions: sessions.length,
    sets,
    validSets,
    excludedSets,
    ambiguousSets,
    duplicateSets,
    daily: dailyLoads,
  };
}
