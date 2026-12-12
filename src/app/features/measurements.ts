import { DatePipe, DecimalPipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { Metric, metrics } from '../core/data';
import { musclesForExercise } from '../core/exercise-muscles';
import { Store } from '../core/store';
import { SupabaseData } from '../core/supabase-data';
import { BodyMap, BodyMapSelection, BodyMapView } from '../shared/body-map';
import { Chart } from '../shared/chart';

const measureToMetric: Record<string, Metric> = {
  hombro: 'shoulders_cm',
  pecho: 'chest_cm',
  brazo: 'flexed_arm_cm',
  antebrazo: 'forearm_cm',
  abdomen: 'waist_cm',
  gluteo: 'glutes_cm',
  pierna: 'thigh_cm',
  pantorrilla: 'calf_cm',
};

interface MuscleProgressPoint {
  id: string;
  date: string;
  maxLoadKg: number;
  reps: number;
  sets: number;
}

interface MuscleExercise {
  key: string;
  label: string;
}

const exerciseKey = (value: string) => value.trim().toLocaleLowerCase('es');

@Component({
  imports: [BodyMap, Chart, DatePipe, DecimalPipe],
  template: `
    <section class="page-heading">
      <div>
        <p class="eyebrow">UN MAPA DE TU EVOLUCIÓN</p>
        <h1>Cada cambio <em>cuenta.</em></h1>
        <p>Explora una zona para consultar su última medida y evolución.</p>
      </div>
      <button class="button primary" [disabled]="remote.loading()" (click)="remote.refresh()">
        {{ remote.loading() ? 'Actualizando…' : 'Actualizar medidas' }}
      </button>
    </section>

    @if (remote.loading()) {
      <section class="card"><p class="empty" aria-live="polite">Cargando medidas…</p></section>
    } @else if (!store.measurements().length) {
      <section class="card body-card interactive-body-card empty-measurements-map">
        <h2>Sin tomas registradas</h2>
        <p class="empty">Este perfil todavía no tiene mediciones en Supabase.</p>
        <div class="segmented">
          <button [class.selected]="mapView() === 'front'" (click)="mapView.set('front')">
            Frente
          </button>
          <button [class.selected]="mapView() === 'back'" (click)="mapView.set('back')">
            Espalda
          </button>
        </div>
        <app-body-map
          [view]="mapView()"
          mode="measurements"
          [selectedMuscle]="bodySelection()?.muscle ?? null"
          (muscleSelect)="selectBodyZone($event)"
          (availableMusclesChange)="checkSelection($event)"
        />
        @if (bodyStats(); as stats) {
          <article class="body-measure-card" aria-live="polite">
            <div>
              <span class="eyebrow">{{ stats.label }}</span><strong>{{
                bodySelection()?.label
              }}</strong>
            </div>
            <strong class="unrecorded">Sin registros</strong>
          </article>
        } @else {
          <p class="muted body-note">Toca una zona para consultar su medida.</p>
        }
      </section>
    } @else {
      <section class="card take-toolbar">
        <div>
          <label for="measurement-date">Toma por fecha</label>
          <p class="muted">Selecciona la captura que quieres consultar.</p>
        </div>
        <select id="measurement-date" [value]="selectedTake().id" (change)="selectTake($event)">
          @for (take of store.measurements(); track take.id) {
            <option [value]="take.id">{{ take.measured_at | date: 'dd/MM/yyyy' : 'UTC' }}</option>
          }
        </select>
      </section>

      <div class="measure-grid">
        <section class="card body-card interactive-body-card">
          <p class="eyebrow muscle-title">MAPA CORPORAL · MEDIDAS ACTUALES</p>
          <div class="segmented">
            <button
              [class.selected]="mapView() === 'front'"
              [attr.aria-pressed]="mapView() === 'front'"
              (click)="mapView.set('front')"
            >
              Frente
            </button>
            <button
              [class.selected]="mapView() === 'back'"
              [attr.aria-pressed]="mapView() === 'back'"
              (click)="mapView.set('back')"
            >
              Espalda
            </button>
          </div>

          <app-body-map
            [view]="mapView()"
            mode="measurements"
            [selectedMuscle]="bodySelection()?.muscle ?? null"
            (muscleSelect)="selectBodyZone($event)"
            (availableMusclesChange)="checkSelection($event)"
          />

          @if (bodyStats(); as stats) {
            <article class="body-measure-card" aria-live="polite">
              <div>
                <span class="eyebrow">{{ stats.label }}</span>
                <strong>{{ bodySelection()?.label }}</strong>
              </div>
              @if (stats.value !== undefined) {
                <div class="body-measure-value">
                  <strong>{{ stats.value }} <small>cm</small></strong>
                  @if (stats.difference !== undefined) {
                    <span
                      [class.positive]="stats.difference > 0"
                      [class.negative]="stats.difference < 0"
                    >
                      Mejora desde la primera: {{ stats.difference > 0 ? '+' : ''
                      }}{{ stats.difference | number: '1.0-2' }} cm
                    </span>
                  }
                </div>
              } @else {
                <strong class="unrecorded">Sin registros</strong>
              }
            </article>
          } @else {
            <p class="muted body-note">Toca una zona del mapa para consultar su última medida.</p>
          }

          <section class="body-general-measures" aria-label="Últimas medidas generales">
            <div class="body-general-heading">
              <p class="eyebrow">ÚLTIMAS MEDIDAS</p>
              <span class="muted">Valores válidos más recientes</span>
            </div>
            <div class="body-general-grid">
              @for (item of latestMeasures(); track item.key) {
                <button type="button" (click)="selectedMetric.set(item.key)">
                  <span>{{ item.label }}</span>
                  @if (item.value !== undefined) {
                    <strong
                      >{{ item.value }} <small>{{ item.unit }}</small></strong
                    >
                  } @else {
                    <strong class="unrecorded">Sin registro</strong>
                  }
                </button>
              }
            </div>
          </section>
        </section>

        <div>
          <article class="card">
            <div class="card-heading">
              <p class="eyebrow">{{ metric().label }}</p>
              <span class="pill">{{
                selectedTake().measured_at | date: 'dd MMM yyyy' : 'UTC'
              }}</span>
            </div>
            <div class="measurement-value">
              @if (selectedValue() !== undefined) {
                {{ selectedValue() }} <small>{{ metric().unit }}</small>
              } @else {
                <span class="unrecorded">Sin registro</span>
              }
            </div>
            <p class="muted">
              @if (values().length > 1) {
                Variación desde el primer registro:
                <span class="accent"
                  >{{ delta() > 0 ? '+' : '' }}{{ delta() | number: '1.0-2' }}
                  {{ metric().unit }}</span
                >
              } @else {
                No hay suficientes valores registrados para comparar.
              }
            </p>
            <app-chart
              [values]="values()"
              [labels]="chartLabels()"
              [unit]="metric().unit"
              [label]="metric().label + ' en ' + metric().unit"
            />
          </article>

          <article class="card history snapshot-card">
            <h2>Toma completa</h2>
            <div class="snapshot-grid">
              @for (item of metrics; track item.key) {
                <button class="snapshot-value" (click)="selectedMetric.set(item.key)">
                  <span>{{ item.label }}</span>
                  @if (selectedTake()[item.key] !== undefined) {
                    <strong
                      >{{ selectedTake()[item.key] }} <small>{{ item.unit }}</small></strong
                    >
                  } @else {
                    <strong class="unrecorded">Sin registro</strong>
                  }
                </button>
              }
            </div>
            @if (selectedTake().notes) {
              <p class="muted take-notes">{{ selectedTake().notes }}</p>
            }
          </article>

          <article class="card history">
            <h2>Progreso de {{ metric().label.toLowerCase() }}</h2>
            @for (row of chartRows(); track row.id) {
              <div class="history-row">
                <span>{{ row.measured_at | date: 'dd MMM yyyy' : 'UTC' }}</span>
                <strong
                  >{{ row[selectedMetric()] }} <small>{{ metric().unit }}</small></strong
                >
              </div>
            } @empty {
              <p class="empty">No hay valores registrados para esta medida.</p>
            }
          </article>
        </div>
      </div>
    }

    @if (bodySelection(); as selection) {
      <section class="muscle-progress-dashboard" aria-labelledby="muscle-progress-title">
        <header class="muscle-progress-heading">
          <div>
            <p class="eyebrow">RENDIMIENTO DEL MÚSCULO</p>
            <h2 id="muscle-progress-title">Progreso de {{ selection.label }}</h2>
            <p>Resultados de los ejercicios asociados a esta zona en cada sesión.</p>
          </div>
          <span class="pill">
            {{ muscleProgress().length }}
            {{ muscleProgress().length === 1 ? 'sesión' : 'sesiones' }}
          </span>
        </header>

        @if (muscleExercises().length) {
          <div class="muscle-exercise-toolbar">
            <div>
              <label for="muscle-exercise">Ejercicio</label>
              <p class="muted">Compara un ejercicio específico, serie por serie.</p>
            </div>
            <select
              id="muscle-exercise"
              [value]="activeExercise().key"
              (change)="selectExercise($event)"
            >
              @for (exercise of muscleExercises(); track exercise.key) {
                <option [value]="exercise.key">{{ exercise.label }}</option>
              }
            </select>
          </div>
        }

        @if (muscleProgress().length) {
          <div class="muscle-progress-stats">
            <article class="card">
              <span class="eyebrow">ÚLTIMA CARGA MÁXIMA</span>
              <strong
                >{{ latestMuscleProgress()?.maxLoadKg | number: '1.0-1' }} <small>kg</small></strong
              >
              <span [class.positive]="loadDelta() > 0" [class.negative]="loadDelta() < 0">
                {{ loadDelta() > 0 ? '+' : '' }}{{ loadDelta() | number: '1.0-1' }} kg desde la
                primera sesión
              </span>
            </article>
            <article class="card">
              <span class="eyebrow">MÁXIMO DE REPS · ÚLTIMA SESIÓN</span>
              <strong>{{ latestMuscleProgress()?.reps }} <small>reps</small></strong>
              <span [class.positive]="repsDelta() > 0" [class.negative]="repsDelta() < 0">
                {{ repsDelta() > 0 ? '+' : '' }}{{ repsDelta() }} desde la primera sesión
              </span>
            </article>
            <article class="card">
              <span class="eyebrow">SERIES REGISTRADAS</span>
              <strong>{{ totalMuscleSets() }}</strong>
              <span>De {{ activeExercise().label }}</span>
            </article>
          </div>

          <div class="muscle-chart-grid">
            <article class="card">
              <div class="card-heading">
                <div>
                  <p class="eyebrow">FUERZA</p>
                  <h3>Carga máxima · {{ activeExercise().label }}</h3>
                </div>
                <span class="pill">kg</span>
              </div>
              <app-chart
                [values]="muscleLoads()"
                [labels]="muscleProgressLabels()"
                unit="kg"
                [label]="'Carga máxima de ' + activeExercise().label"
              />
            </article>

            <article class="card">
              <div class="card-heading">
                <div>
                  <p class="eyebrow">MEJOR SERIE</p>
                  <h3>Máximo de repeticiones en una serie</h3>
                </div>
                <span class="pill">reps</span>
              </div>
              <app-chart
                [values]="muscleReps()"
                [labels]="muscleProgressLabels()"
                unit="reps"
                [label]="'Máximo de repeticiones de ' + activeExercise().label"
              />
            </article>
          </div>
          <p class="muscle-progress-note">
            Cada punto corresponde a una sesión de {{ activeExercise().label }}. Se usa la carga más
            alta y el mayor número de repeticiones de una sola serie; las libras se convierten a
            kilogramos.
          </p>
        } @else {
          <article class="card muscle-progress-empty">
            <span aria-hidden="true">↗</span>
            <h3>Aún no hay entrenamiento para {{ selection.label.toLowerCase() }}</h3>
            <p>
              Cuando registres ejercicios asociados a esta zona, aquí aparecerán la carga y las
              repeticiones.
            </p>
          </article>
        }
      </section>
    }
  `,
})
export class Measurements {
  readonly store = inject(Store);
  readonly remote = inject(SupabaseData);
  readonly metrics = metrics;
  readonly selectedMetric = signal<Metric>('waist_cm');
  readonly selected = this.selectedMetric;
  readonly selectedTakeId = signal('');
  readonly mapView = signal<BodyMapView>('front');
  readonly bodySelection = signal<BodyMapSelection | null>(null);
  readonly selectedExercise = signal('');
  readonly metric = computed(() => metrics.find((item) => item.key === this.selectedMetric())!);
  readonly selectedTake = computed(
    () =>
      this.store.measurements().find((row) => row.id === this.selectedTakeId()) ??
      this.store.measurements()[0],
  );
  readonly selectedValue = computed(() => this.selectedTake()?.[this.selectedMetric()]);
  readonly chartRows = computed(() =>
    this.store
      .measurements()
      .filter((row) => row[this.selectedMetric()] !== undefined)
      .slice()
      .reverse(),
  );
  readonly values = computed(() => this.chartRows().map((row) => row[this.selectedMetric()]!));
  readonly chartLabels = computed(() => this.chartRows().map((row) => row.measured_at));
  readonly delta = computed(() => (this.values().at(-1) ?? 0) - (this.values()[0] ?? 0));
  readonly bodyStats = computed(() => {
    const selection = this.bodySelection();
    const metricKey = selection ? measureToMetric[selection.measure] : undefined;
    if (!selection || !metricKey) return null;
    const metricInfo = metrics.find((item) => item.key === metricKey)!;
    const valid = this.store.measurements().filter((row) => row[metricKey] !== undefined);
    const value = valid[0]?.[metricKey];
    const first = valid.at(-1)?.[metricKey];
    return {
      label: metricInfo.label,
      value,
      difference:
        valid.length > 1 && value !== undefined && first !== undefined ? value - first : undefined,
    };
  });
  readonly latestMeasures = computed(() =>
    metrics.map((item) => ({
      ...item,
      value: this.store.measurements().find((row) => row[item.key] !== undefined)?.[item.key],
    })),
  );
  readonly muscleExercises = computed<MuscleExercise[]>(() => {
    const muscle = this.bodySelection()?.muscle;
    if (!muscle) return [];
    const exercises = new Map<string, string>();
    for (const workout of this.store.workouts()) {
      for (const set of workout.sets) {
        if (!musclesForExercise(set.exercise_name).includes(muscle)) continue;
        const key = exerciseKey(set.exercise_name);
        if (!exercises.has(key)) exercises.set(key, set.exercise_name);
      }
    }
    return [...exercises]
      .map(([key, label]) => ({ key, label }))
      .sort((a, b) => a.label.localeCompare(b.label, 'es'));
  });
  readonly activeExercise = computed(() => {
    const exercises = this.muscleExercises();
    return exercises.find((exercise) => exercise.key === this.selectedExercise()) ?? exercises[0];
  });
  readonly muscleProgress = computed<MuscleProgressPoint[]>(() => {
    const muscle = this.bodySelection()?.muscle;
    const exercise = this.activeExercise();
    if (!muscle || !exercise) return [];
    return this.store
      .workouts()
      .flatMap((workout) => {
        const sets = workout.sets.filter(
          (set) =>
            musclesForExercise(set.exercise_name).includes(muscle) &&
            exerciseKey(set.exercise_name) === exercise.key,
        );
        if (!sets.length) return [];
        const loads = sets
          .map((set) => {
            const value = set.load_value ?? set.weight_kg;
            if (value === undefined) return undefined;
            return set.load_unit === 'lb' ? value * 0.45359237 : value;
          })
          .filter((value): value is number => value !== undefined);
        if (!loads.length) return [];
        return [
          {
            id: workout.id,
            date: workout.performed_at,
            maxLoadKg: Math.round(Math.max(...loads) * 10) / 10,
            reps: Math.max(...sets.map((set) => set.reps)),
            sets: sets.length,
          },
        ];
      })
      .sort((a, b) => a.date.localeCompare(b.date));
  });
  readonly latestMuscleProgress = computed(() => this.muscleProgress().at(-1));
  readonly muscleProgressLabels = computed(() => this.muscleProgress().map((point) => point.date));
  readonly muscleLoads = computed(() => this.muscleProgress().map((point) => point.maxLoadKg));
  readonly muscleReps = computed(() => this.muscleProgress().map((point) => point.reps));
  readonly loadDelta = computed(() => {
    const progress = this.muscleProgress();
    return progress.length > 1 ? progress.at(-1)!.maxLoadKg - progress[0].maxLoadKg : 0;
  });
  readonly repsDelta = computed(() => {
    const progress = this.muscleProgress();
    return progress.length > 1 ? progress.at(-1)!.reps - progress[0].reps : 0;
  });
  readonly totalMuscleSets = computed(() =>
    this.muscleProgress().reduce((total, point) => total + point.sets, 0),
  );

  selectBodyZone(selection: BodyMapSelection) {
    this.bodySelection.set(selection);
    this.selectedExercise.set('');
    const metric = measureToMetric[selection.measure];
    if (metric) this.selectedMetric.set(metric);
  }

  selectExercise(event: Event) {
    this.selectedExercise.set((event.target as HTMLSelectElement).value);
  }

  checkSelection(available: string[]) {
    if (this.bodySelection() && !available.includes(this.bodySelection()!.muscle))
      this.bodySelection.set(null);
  }

  selectTake(event: Event) {
    this.selectedTakeId.set((event.target as HTMLSelectElement).value);
  }
}
