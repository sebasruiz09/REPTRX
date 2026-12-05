import { DatePipe, DecimalPipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { Metric, metrics } from '../core/data';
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
          <button [class.selected]="mapView() === 'front'" (click)="mapView.set('front')">Frente</button>
          <button [class.selected]="mapView() === 'back'" (click)="mapView.set('back')">Espalda</button>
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
            <div><span class="eyebrow">{{ stats.label }}</span><strong>{{ bodySelection()?.label }}</strong></div>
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
            <button [class.selected]="mapView() === 'front'" [attr.aria-pressed]="mapView() === 'front'" (click)="mapView.set('front')">Frente</button>
            <button [class.selected]="mapView() === 'back'" [attr.aria-pressed]="mapView() === 'back'" (click)="mapView.set('back')">Espalda</button>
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
                    <span [class.positive]="stats.difference > 0" [class.negative]="stats.difference < 0">
                      Mejora desde la primera: {{ stats.difference > 0 ? '+' : '' }}{{ stats.difference | number: '1.0-2' }} cm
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
                    <strong>{{ item.value }} <small>{{ item.unit }}</small></strong>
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
              <span class="pill">{{ selectedTake().measured_at | date: 'dd MMM yyyy' : 'UTC' }}</span>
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
                <span class="accent">{{ delta() > 0 ? '+' : '' }}{{ delta() | number: '1.0-2' }} {{ metric().unit }}</span>
              } @else {
                No hay suficientes valores registrados para comparar.
              }
            </p>
            <app-chart [values]="values()" [labels]="chartLabels()" [unit]="metric().unit" [label]="metric().label + ' en ' + metric().unit" />
          </article>

          <article class="card history snapshot-card">
            <h2>Toma completa</h2>
            <div class="snapshot-grid">
              @for (item of metrics; track item.key) {
                <button class="snapshot-value" (click)="selectedMetric.set(item.key)">
                  <span>{{ item.label }}</span>
                  @if (selectedTake()[item.key] !== undefined) {
                    <strong>{{ selectedTake()[item.key] }} <small>{{ item.unit }}</small></strong>
                  } @else {
                    <strong class="unrecorded">Sin registro</strong>
                  }
                </button>
              }
            </div>
            @if (selectedTake().notes) { <p class="muted take-notes">{{ selectedTake().notes }}</p> }
          </article>

          <article class="card history">
            <h2>Progreso de {{ metric().label.toLowerCase() }}</h2>
            @for (row of chartRows(); track row.id) {
              <div class="history-row">
                <span>{{ row.measured_at | date: 'dd MMM yyyy' : 'UTC' }}</span>
                <strong>{{ row[selectedMetric()] }} <small>{{ metric().unit }}</small></strong>
              </div>
            } @empty {
              <p class="empty">No hay valores registrados para esta medida.</p>
            }
          </article>
        </div>
      </div>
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
  readonly metric = computed(() => metrics.find((item) => item.key === this.selectedMetric())!);
  readonly selectedTake = computed(
    () => this.store.measurements().find((row) => row.id === this.selectedTakeId()) ?? this.store.measurements()[0],
  );
  readonly selectedValue = computed(() => this.selectedTake()?.[this.selectedMetric()]);
  readonly chartRows = computed(() =>
    this.store.measurements().filter((row) => row[this.selectedMetric()] !== undefined).slice().reverse(),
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
      difference: valid.length > 1 && value !== undefined && first !== undefined ? value - first : undefined,
    };
  });
  readonly latestMeasures = computed(() =>
    metrics.map((item) => ({
      ...item,
      value: this.store.measurements().find((row) => row[item.key] !== undefined)?.[item.key],
    })),
  );

  selectBodyZone(selection: BodyMapSelection) {
    this.bodySelection.set(selection);
    const metric = measureToMetric[selection.measure];
    if (metric) this.selectedMetric.set(metric);
  }

  checkSelection(available: string[]) {
    if (this.bodySelection() && !available.includes(this.bodySelection()!.muscle)) this.bodySelection.set(null);
  }

  selectTake(event: Event) {
    this.selectedTakeId.set((event.target as HTMLSelectElement).value);
  }
}
