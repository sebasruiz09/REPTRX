export const metrics = [
  { key: 'weight_kg', label: 'Peso', unit: 'kg' },
  { key: 'shoulders_cm', label: 'Hombros', unit: 'cm' },
  { key: 'chest_cm', label: 'Pecho', unit: 'cm' },
  { key: 'flexed_arm_cm', label: 'Brazo flexionado', unit: 'cm' },
  { key: 'forearm_cm', label: 'Antebrazo', unit: 'cm' },
  { key: 'waist_cm', label: 'Abdomen', unit: 'cm' },
  { key: 'glutes_cm', label: 'Glúteo', unit: 'cm' },
  { key: 'thigh_cm', label: 'Pierna', unit: 'cm' },
  { key: 'calf_cm', label: 'Pantorrilla', unit: 'cm' },
] as const;
export type Metric = (typeof metrics)[number]['key'];
export interface Profile {
  id: string;
  display_name: string;
}
export type Measurement = {
  id: string;
  profile_id: string;
  measured_at: string;
  notes?: string;
} & Partial<Record<Metric, number>>;
export interface ExerciseSet {
  /** ID único de la fila en exercise_sets; permite evitar duplicados de resincronización. */
  id?: string;
  exercise_name: string;
  set_order: number;
  weight_kg?: number;
  /** Valor y unidad tal como fueron registrados en Supabase. */
  load_value?: number;
  load_unit?: 'kg' | 'lb';
  /** Base de carga usada (por lado, total, placa, etc.). */
  load_base?: string;
  reps: number;
  rir?: number;
  /** Descanso después de esta serie, en segundos. */
  rest_seconds?: number;
  notes?: string;
}
export interface CardioEntry {
  id: string;
  activity: string;
  duration_seconds?: number;
  distance?: number;
  distance_unit?: string;
  speed?: number;
  speed_unit?: string;
  incline?: number;
  notes?: string;
}
export interface Workout {
  id: string;
  profile_id: string;
  performed_at: string;
  title: string;
  notes?: string;
  sets: ExerciseSet[];
  cardio_entries?: CardioEntry[];
}
export interface Dataset {
  version: 1;
  profiles: Profile[];
  measurements: Measurement[];
  workouts: Workout[];
  revisions?: Revision[];
}
export interface Revision {
  kind: 'measurements' | 'workouts';
  previous: Measurement | Workout;
  replaced_at: string;
}
const object = (v: unknown): v is Record<string, unknown> =>
  !!v && typeof v === 'object' && !Array.isArray(v);
const string = (v: unknown): v is string =>
  typeof v === 'string' && v.trim().length > 0 && v.length <= 500;
const date = (v: unknown) =>
  typeof v === 'string' &&
  /^\d{4}-\d{2}-\d{2}$/.test(v) &&
  !Number.isNaN(Date.parse(v)) &&
  new Date(v).toISOString().slice(0, 10) === v;
const number = (v: unknown) => typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= 10000;
export function parseImport(raw: string): Dataset {
  if (raw.length > 2_000_000) throw new Error('El archivo supera el límite de 2 MB.');
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    throw new Error('JSON inválido. Revisa comas, comillas y llaves.');
  }
  if (!object(data) || data['version'] !== 1) throw new Error('Se requiere version: 1.');
  const profiles = data['profiles'];
  if (
    !Array.isArray(profiles) ||
    !profiles.length ||
    profiles.length > 2 ||
    !profiles.every((p) => object(p) && string(p['id']) && string(p['display_name']))
  )
    throw new Error('Incluye uno o dos perfiles con id y display_name.');
  const ids = new Set(profiles.map((p) => p.id));
  if (ids.size !== profiles.length) throw new Error('Los IDs de perfil deben ser únicos.');
  for (const kind of ['measurements', 'workouts'] as const) {
    const rows = data[kind];
    if (!Array.isArray(rows) || rows.length > 10000)
      throw new Error(`${kind}: se requiere una lista de hasta 10.000 registros.`);
    const seen = new Set<string>();
    for (const [i, row] of rows.entries()) {
      const fail = (reason: string): never => {
        throw new Error(`${kind}, fila ${i + 1}: ${reason}`);
      };
      if (
        !object(row) ||
        !string(row['id']) ||
        !ids.has(row['profile_id']) ||
        !date(row[kind === 'measurements' ? 'measured_at' : 'performed_at'])
      )
        fail('id, perfil o fecha (AAAA-MM-DD) inválidos.');
      const r = row as Record<string, unknown>;
      if (seen.has(r['id'] as string)) fail('ID repetido dentro del archivo.');
      seen.add(r['id'] as string);
      if (r['notes'] !== undefined && typeof r['notes'] !== 'string')
        fail('Las notas deben ser texto.');
      if (kind === 'measurements') {
        if (!metrics.some((m) => r[m.key] !== undefined)) fail('Incluye al menos una medida.');
        for (const m of metrics)
          if (r[m.key] !== undefined && (!number(r[m.key]) || Number(r[m.key]) === 0))
            fail(`${m.label}: usa un número positivo.`);
      } else {
        if (!string(r['title']) || !Array.isArray(r['sets']))
          fail('Se requieren título y lista de series.');
        const orders = new Set<number>();
        for (const s of r['sets'] as unknown[]) {
          if (
            !object(s) ||
            !string(s['exercise_name']) ||
            !number(s['weight_kg']) ||
            !Number.isInteger(s['reps']) ||
            Number(s['reps']) < 1 ||
            !Number.isInteger(s['set_order']) ||
            Number(s['set_order']) < 1 ||
            (s['rir'] !== undefined && (!number(s['rir']) || Number(s['rir']) > 10)) ||
            (s['rest_seconds'] !== undefined &&
              (!Number.isInteger(s['rest_seconds']) ||
                Number(s['rest_seconds']) < 0 ||
                Number(s['rest_seconds']) > 3600)) ||
            (s['notes'] !== undefined && typeof s['notes'] !== 'string')
          )
            fail('Serie inválida: ejercicio, orden, peso, repeticiones, RIR o descanso.');
          const order = (s as Record<string, number>)['set_order'];
          if (orders.has(order)) fail('El orden de cada serie debe ser único en la sesión.');
          orders.add(order);
        }
      }
    }
  }
  if (data['revisions'] !== undefined) {
    if (!Array.isArray(data['revisions']) || data['revisions'].length > 10000)
      throw new Error('Historial de correcciones inválido.');
    for (const revision of data['revisions']) {
      if (
        !object(revision) ||
        !['measurements', 'workouts'].includes(String(revision['kind'])) ||
        typeof revision['replaced_at'] !== 'string' ||
        Number.isNaN(Date.parse(revision['replaced_at']))
      )
        throw new Error('Corrección inválida.');
      parseImport(
        JSON.stringify({
          version: 1,
          profiles,
          measurements: revision['kind'] === 'measurements' ? [revision['previous']] : [],
          workouts: revision['kind'] === 'workouts' ? [revision['previous']] : [],
        }),
      );
    }
  }
  return data as unknown as Dataset;
}
export function mergeData(current: Dataset, incoming: Dataset) {
  const profiles = [...current.profiles];
  for (const p of incoming.profiles) {
    const existing = profiles.find((x) => x.id === p.id);
    if (existing && existing.display_name !== p.display_name)
      throw new Error(`El perfil ${p.id} ya tiene otro nombre. Conserva su identidad.`);
    if (!existing) profiles.push(p);
  }
  if (profiles.length > 2)
    throw new Error('Solo se permiten dos perfiles. Usa los IDs existentes.');
  const data: Dataset = {
    version: 1,
    profiles,
    measurements: [...current.measurements],
    workouts: [...current.workouts],
  };
  const revisions: Revision[] = [];
  let added = 0,
    updated = 0,
    skipped = 0;
  const stable = (v: unknown): string =>
    JSON.stringify(v, (_key, value) =>
      object(value)
        ? Object.fromEntries(Object.entries(value).sort(([a], [b]) => a.localeCompare(b)))
        : value,
    );
  for (const kind of ['measurements', 'workouts'] as const) {
    const rows = data[kind] as (Measurement | Workout)[];
    for (const row of incoming[kind]) {
      const index = rows.findIndex((r) => r.id === row.id);
      if (index < 0) {
        rows.push(row);
        added++;
      } else {
        if (rows[index].profile_id !== row.profile_id)
          throw new Error(`El ID ${row.id} pertenece a otro perfil.`);
        if (stable(rows[index]) === stable(row)) {
          skipped++;
          continue;
        }
        revisions.push({ kind, previous: rows[index], replaced_at: new Date().toISOString() });
        rows[index] = row;
        updated++;
      }
    }
  }
  return { data, revisions, added, updated, skipped };
}
export const emptyData = (): Dataset => ({
  version: 1,
  profiles: [],
  measurements: [],
  workouts: [],
});
export const demo: Dataset = {
  version: 1,
  profiles: [
    { id: 'demo-a', display_name: 'Perfil A' },
    { id: 'demo-b', display_name: 'Perfil B' },
  ],
  measurements: Array.from({ length: 12 }, (_, i) => ({
    id: `demo-m-${i}`,
    profile_id: i < 6 ? 'demo-a' : 'demo-b',
    measured_at: `2026-${String(6 + (i % 6)).padStart(2, '0')}-15`,
    weight_kg: +(78 - (i % 6) * 0.6 + (i < 6 ? 0 : 9)).toFixed(1),
    shoulders_cm: 116,
    chest_cm: 102 + (i % 6),
    flexed_arm_cm: 34 + (i % 6) * 0.3,
    forearm_cm: 28,
    waist_cm: 87 - (i % 6),
    glutes_cm: 99,
    thigh_cm: 57,
    calf_cm: 37,
  })),
  workouts: ['demo-a', 'demo-b'].flatMap((profile_id, p) =>
    [0, 1, 2].map((i) => ({
      id: `demo-w-${p}-${i}`,
      profile_id,
      performed_at: `2026-11-${18 - i * 2}`,
      title: ['Torso · Fuerza', 'Pierna · Base', 'Torso · Volumen'][i],
      sets: [1, 2, 3].map((set_order) => ({
        exercise_name: i === 1 ? 'Sentadilla' : 'Press de banca',
        set_order,
        weight_kg: (i === 1 ? 80 : 60) + p * 5,
        reps: 8,
        rir: 2,
        rest_seconds: 120,
      })),
    })),
  ),
};
