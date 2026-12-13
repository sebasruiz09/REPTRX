import { Injectable } from '@angular/core';
import { Workout } from './data';
import { musclesForExercise } from './exercise-muscles';

export type RoutineEstimate =
  | { kind: 'routine'; title: string; shifted: boolean; sampleSize: number }
  | { kind: 'rest' }
  | { kind: 'insufficient-history' };

interface RoutineDay {
  date: string;
  key: string;
  title: string;
}

const DAY_MS = 86_400_000;
const timestamp = (date: string) => Date.parse(`${date}T00:00:00Z`);
const weekday = (date: string) => new Date(timestamp(date)).getUTCDay();
const addDays = (date: string, days: number) =>
  new Date(timestamp(date) + days * DAY_MS).toISOString().slice(0, 10);
const skipSunday = (date: string) => (weekday(date) === 0 ? addDays(date, 1) : date);
const normalize = (title: string) =>
  title
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLocaleLowerCase('es')
    .replace(/\s+/g, ' ')
    .trim();
const genericTitles = new Set(['entrenamiento', 'sesion', 'workout', 'rutina']);
const muscleLabels: Record<string, string> = {
  pecho: 'Pecho',
  espalda: 'Espalda',
  hombros: 'Hombros',
  biceps: 'Bíceps',
  triceps: 'Tríceps',
  antebrazos: 'Antebrazos',
  trapecios: 'Trapecios',
  lumbares: 'Lumbares',
  abdomen: 'Abdomen',
  oblicuos: 'Abdomen',
  gluteos: 'Pierna',
  cuadriceps: 'Pierna',
  isquiotibiales: 'Pierna',
  pantorrillas: 'Pierna',
};

/** Estimates a single profile's routine order, with training Monday–Saturday and Sunday rest. */
@Injectable({ providedIn: 'root' })
export class EstimatedRoutineService {
  estimate(workouts: readonly Workout[], date: string, today: string): RoutineEstimate | null {
    if (workouts.some((workout) => workout.performed_at === date)) return null;
    if (weekday(date) === 0) return { kind: 'rest' };

    // A past selection can only use sessions that were already recorded by that date.
    const cutoff = date < today ? date : today;
    const history = this.history(workouts, cutoff);
    const cycle = this.cycle(history);
    if (!cycle) return { kind: 'insufficient-history' };

    const last = history[history.length - 1];
    const plannedStart = skipSunday(addDays(last.date, 1));
    // Empty past days do not consume a routine. Keep it pending until today (or the selected past day).
    let due = skipSunday(plannedStart < cutoff ? cutoff : plannedStart);
    let position = 0;
    while (due < date) {
      due = skipSunday(addDays(due, 1));
      position = (position + 1) % cycle.length;
    }
    return {
      kind: 'routine',
      title: cycle[position].title,
      shifted: plannedStart < cutoff,
      sampleSize: history.length,
    };
  }

  private history(workouts: readonly Workout[], cutoff: string): RoutineDay[] {
    const days = new Map<string, Map<string, string>>();
    const available = workouts.filter((workout) => workout.performed_at <= cutoff);
    if (!available.length) return [];
    // A break from training must not discard all the sessions already recorded.
    const latest = available.reduce(
      (date, workout) => (workout.performed_at > date ? workout.performed_at : date),
      available[0].performed_at,
    );
    const oldest = addDays(latest, -84);
    for (const workout of workouts) {
      if (workout.performed_at > cutoff || workout.performed_at < oldest) continue;
      const identity = this.identity(workout);
      if (!identity) continue;
      const { key, title } = identity;
      const titles = days.get(workout.performed_at) ?? new Map<string, string>();
      titles.set(key, title);
      days.set(workout.performed_at, titles);
    }
    // Multiple sessions on one day count as one training day; duplicate imports cannot skew the cadence.
    return [...days]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([date, titles]) => {
        const entries = [...titles].sort(([a], [b]) => a.localeCompare(b));
        return {
          date,
          key: entries.map(([key]) => key).join(' + '),
          title: entries.map(([, title]) => title).join(' + '),
        };
      });
  }

  private identity(workout: Workout): { key: string; title: string } | null {
    const title = workout.title
      .replace(/\b\d{4}-\d{2}-\d{2}\b/g, '')
      .replace(/\b\d{1,2}[/.\-]\d{1,2}[/.\-]\d{2,4}\b/g, '')
      .replace(/\b(lunes|martes|mi[eé]rcoles|jueves|viernes|s[aá]bado|domingo)\b/gi, '')
      .replace(/\(\s*\)|\[\s*\]/g, '')
      .replace(/^[\s:|–—-]+|[\s:|–—-]+$/g, '')
      .replace(/\s+/g, ' ')
      .trim();
    const key = normalize(title)
      .replace(/\b(entrenamiento|sesion|workout|rutina)\s*(?:del?\s+)?(?:dia\s*)?\d*\b/g, '')
      .replace(/[^a-z0-9]+/g, ' ')
      .trim();
    if (
      key &&
      !genericTitles.has(key) &&
      !['de hoy', 'hoy', 'general', 'del dia', 'dia'].includes(key)
    ) {
      return { key: `title:${key}`, title };
    }

    // Workouts may contain an automatic session title but still have meaningful exercise data.
    const exercises = [...new Set(workout.sets.map((set) => normalize(set.exercise_name)))].filter(
      Boolean,
    );
    const counts = new Map<string, number>();
    for (const exercise of exercises) {
      const primary = musclesForExercise(exercise)[0];
      const label = muscleLabels[primary];
      if (label) counts.set(label, (counts.get(label) ?? 0) + 1);
    }
    if (counts.size) {
      const highest = Math.max(...counts.values());
      const groups = [...counts]
        .filter(([, count]) => count >= highest / 2)
        .map(([label]) => label)
        .sort((a, b) => a.localeCompare(b));
      return { key: `muscles:${groups.join('+')}`, title: groups.join(' + ') };
    }
    if (exercises.length) {
      const names = [...new Set(workout.sets.map((set) => set.exercise_name.trim()))].sort();
      return {
        key: `exercises:${exercises.sort().join('+')}`,
        title: names.slice(0, 2).join(' + '),
      };
    }
    if (workout.cardio_entries?.length) return { key: 'cardio', title: 'Cardio' };
    return null;
  }

  private cycle(history: RoutineDay[]): RoutineDay[] | null {
    if (!history.length) return null;
    // Prefer the shortest repeated sequence, including splits such as A → B → A → C.
    for (let length = 1; length <= Math.min(14, history.length - 1); length++) {
      const tail = history.slice(-length);
      let matches = 0;
      const compared = history.length - length;
      for (let index = 0; index < compared; index++) {
        const position = (((index - compared) % length) + length) % length;
        if (history[index].key === tail[position].key) matches++;
      }
      if (matches / compared >= 0.8) return tail;
    }
    // Real histories include swapped days and occasional extra sessions. Reuse the latest
    // completed rotation instead of rejecting every session because an exact cycle is absent.
    const last = history[history.length - 1];
    let previous = -1;
    for (let index = history.length - 2; index >= 0; index--) {
      if (history[index].key === last.key) {
        previous = index;
        break;
      }
    }
    if (previous >= 0 && history.length - previous - 1 <= 14) {
      return history.slice(previous + 1);
    }
    // Start with the most recently observed routines when a full rotation is not available yet.
    const recent = new Map<string, RoutineDay>();
    for (const day of history.slice(-14)) {
      recent.delete(day.key);
      recent.set(day.key, day);
    }
    return [...recent.values()];
  }
}
