import { Injectable, inject, signal } from '@angular/core';
import { CardioEntry, Dataset, ExerciseSet, Measurement, Profile, Workout, metrics } from './data';
import { Store } from './store';
import { SupabaseAuth } from './supabase';

type Row = Record<string, unknown>;

const textValue = (row: Row, ...keys: string[]) => {
  for (const key of keys) {
    const value = row[key];
    if (typeof value === 'string' && value.trim()) return value;
  }
  return undefined;
};
const numberValue = (row: Row, ...keys: string[]) => {
  for (const key of keys) {
    const value = row[key];
    if (typeof value === 'number' && Number.isFinite(value)) return value;
    if (typeof value === 'string' && value.trim()) {
      const normalized = Number(value.trim().replace(',', '.'));
      if (Number.isFinite(normalized)) return normalized;
    }
  }
  return undefined;
};
const dateValue = (row: Row, ...keys: string[]) =>
  (textValue(row, ...keys) ?? '').slice(0, 10);

export function mapProfile(row: Row, index = 0): Profile {
  return {
    id: textValue(row, 'profile_id', 'id') ?? '',
    display_name:
      textValue(row, 'display_name', 'profile_name', 'name') ?? `Perfil ${index + 1}`,
  };
}

export function mapExerciseSet(row: Row): ExerciseSet {
  const originalLoad = numberValue(row, 'weight_value', 'load_value', 'weight', 'weight_kg');
  const rawUnit = textValue(row, 'weight_unit', 'load_unit', 'unit')?.trim().toLowerCase();
  const unit = rawUnit === 'kg' || rawUnit === 'lb' ? rawUnit : undefined;
  return {
    id: textValue(row, 'id', 'record_id'),
    exercise_name: textValue(row, 'exercise_name', 'exercise') ?? 'Ejercicio',
    set_order: numberValue(row, 'set_order', 'order') ?? 0,
    weight_kg: originalLoad,
    load_value: originalLoad,
    load_unit: unit,
    load_base:
      textValue(row, 'weight_basis', 'load_base', 'load_basis', 'weight_base', 'base_load') ??
      numberValue(row, 'weight_basis', 'load_base', 'load_basis', 'weight_base', 'base_load')?.toString(),
    reps: numberValue(row, 'reps', 'repetitions') ?? 0,
    rir: numberValue(row, 'rir'),
    rest_seconds: numberValue(row, 'rest_seconds', 'rest'),
    notes: textValue(row, 'notes'),
  };
}

export function mapCardio(row: Row): CardioEntry {
  return {
    id: textValue(row, 'id') ?? crypto.randomUUID(),
    activity: textValue(row, 'activity', 'activity_name', 'cardio_type', 'exercise_name') ?? 'Cardio',
    duration_seconds: numberValue(row, 'duration_seconds', 'duration'),
    distance: numberValue(row, 'distance'),
    distance_unit: textValue(row, 'distance_unit'),
    speed: numberValue(row, 'speed'),
    speed_unit: textValue(row, 'speed_unit'),
    incline: numberValue(row, 'incline', 'incline_percent'),
    notes: textValue(row, 'notes'),
  };
}

export function mapMeasurement(row: Row): Measurement {
  const result: Measurement = {
    id: textValue(row, 'id') ?? crypto.randomUUID(),
    profile_id: textValue(row, 'profile_id') ?? '',
    measured_at: dateValue(row, 'measured_at', 'measurement_date', 'date'),
    notes: textValue(row, 'notes'),
  };
  for (const metric of metrics) {
    const value = numberValue(row, metric.key);
    if (value !== undefined) result[metric.key] = value;
  }
  return result;
}

@Injectable({ providedIn: 'root' })
export class SupabaseData {
  private readonly auth = inject(SupabaseAuth);
  private readonly store = inject(Store);
  readonly loading = signal(false);
  readonly error = signal('');
  readonly lastUpdated = signal<Date | null>(null);

  async loadProfiles() {
    const client = this.auth.client;
    if (!client || !this.auth.user()) return;
    this.loading.set(true);
    this.error.set('');
    const { data, error } = await client.from('user_profiles').select('*');
    if (error) return this.fail(error.message);
    const profiles = (data as Row[]).map(mapProfile).filter((profile) => profile.id);
    const preferred = profiles.find((profile) =>
      profile.display_name.toLocaleLowerCase('es').includes('sebas'),
    );
    const selected = profiles.some((profile) => profile.id === this.store.profileId())
      ? this.store.profileId()
      : (preferred?.id ?? profiles[0]?.id ?? '');
    this.store.setSupabaseData({ version: 1, profiles, workouts: [], measurements: [] });
    this.store.selectProfile(selected);
    if (selected) await this.loadProfile(selected);
    else {
      this.loading.set(false);
      this.lastUpdated.set(new Date());
    }
  }

  async selectProfile(profileId: string) {
    this.store.selectProfile(profileId);
    if (this.store.mode() === 'supabase') await this.loadProfile(profileId);
  }

  async refresh() {
    if (!this.auth.user()) return;
    if (!this.store.supabase().profiles.length) await this.loadProfiles();
    else if (this.store.profileId()) await this.loadProfile(this.store.profileId());
  }

  clear() {
    this.store.supabase.set({ version: 1, profiles: [], workouts: [], measurements: [] });
    this.store.mode.set('supabase');
  }

  private async loadProfile(profileId: string) {
    const client = this.auth.client;
    if (!client) return;
    this.loading.set(true);
    this.error.set('');
    const [sessionsResult, measurementsResult] = await Promise.all([
      client
        .from('workout_sessions')
        .select('*')
        .eq('profile_id', profileId)
        .order('performed_at', { ascending: false }),
      client
        .from('body_measurements')
        .select('*')
        .eq('profile_id', profileId)
        .order('measured_at', { ascending: false }),
    ]);
    if (sessionsResult.error) return this.fail(sessionsResult.error.message);
    if (measurementsResult.error) return this.fail(measurementsResult.error.message);
    const sessionRows = sessionsResult.data as Row[];
    const sessionIds = sessionRows.map((row) => textValue(row, 'id') ?? '').filter(Boolean);
    let setRows: Row[] = [];
    let cardioRows: Row[] = [];
    if (sessionIds.length) {
      const [setsResult, cardioResult] = await Promise.all([
        client.from('exercise_sets').select('*').in('session_id', sessionIds).order('set_order'),
        client.from('cardio_entries').select('*').in('session_id', sessionIds),
      ]);
      if (setsResult.error) return this.fail(setsResult.error.message);
      if (cardioResult.error) return this.fail(cardioResult.error.message);
      setRows = setsResult.data as Row[];
      cardioRows = cardioResult.data as Row[];
    }
    const workouts: Workout[] = sessionRows.map((row) => {
      const id = textValue(row, 'id') ?? '';
      return {
        id,
        profile_id: profileId,
        performed_at: dateValue(row, 'performed_at', 'session_date', 'workout_date', 'date'),
        title: textValue(row, 'title', 'name', 'routine_name') ?? 'Entrenamiento',
        notes: textValue(row, 'notes'),
        sets: setRows
          .filter((set) => textValue(set, 'session_id') === id)
          .map(mapExerciseSet)
          .sort((a, b) => a.set_order - b.set_order),
        cardio_entries: cardioRows
          .filter((entry) => textValue(entry, 'session_id') === id)
          .map(mapCardio),
      };
    });
    const measurements = (measurementsResult.data as Row[]).map(mapMeasurement);
    const current = this.store.supabase();
    const data: Dataset = {
      version: 1,
      profiles: current.profiles,
      workouts: [...current.workouts.filter((row) => row.profile_id !== profileId), ...workouts],
      measurements: [
        ...current.measurements.filter((row) => row.profile_id !== profileId),
        ...measurements,
      ],
    };
    this.store.setSupabaseData(data);
    this.store.selectProfile(profileId);
    this.loading.set(false);
    this.lastUpdated.set(new Date());
  }

  private fail(message: string) {
    this.error.set(`No se pudieron cargar los datos de Supabase: ${message}`);
    this.loading.set(false);
  }
}
