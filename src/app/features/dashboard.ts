import { DatePipe, DecimalPipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Metric, metrics } from '../core/data';
import { motivationForDate } from '../core/motivation';
import { EstimatedRoutineService } from '../core/estimated-routine';
import { Store } from '../core/store';
import { calculateWeeklyLoad, mondayOfWeek, shiftWeek } from '../core/weekly-load';
import { BarChart } from '../shared/bar-chart';
import { Chart } from '../shared/chart';
import { Selector, SelectorOption } from '../shared/selector';

/** Día visible en el calendario interactivo del perfil seleccionado. */
interface CalendarDay {
  day: number;
  date: string;
  sunday: boolean;
  missed: boolean;
  workouts: ReturnType<Store['workouts']>;
}

const monthStart = (date: Date) => new Date(Date.UTC(date.getFullYear(), date.getMonth(), 1));
const isoDate = (date: Date) => date.toISOString().slice(0, 10);
const localIsoDate = (date: Date) => isoDate(new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate())));

@Component({
  imports: [BarChart, Chart, RouterLink, DatePipe, DecimalPipe, Selector],
  template: `
    <section class="page-heading">
      <div>
        <p class="eyebrow">CADA REPETICIÓN CUENTA</p>
        <h1>Tu progreso,<br /><em>en perspectiva.</em></h1>
        <p>Una mirada a lo que estás construyendo, {{ store.profile()?.display_name ?? 'paso a paso' }}.</p>
      </div>
    </section>

    <article class="card motivation-card" [class.image-missing]="imageFailed()">
      <div class="motivation-copy">
        <p class="eyebrow">MOTIVACIÓN</p>
        <blockquote>“{{ motivation.phrase }}”</blockquote>
        <strong>{{ motivation.character.nombre }}</strong>
      </div>
      @if (!imageFailed()) {
        <img
          class="motivation-character"
          [src]="motivation.imageUrl"
          [alt]="motivation.character.nombre"
          width="420"
          height="420"
          decoding="async"
          (error)="imageFailed.set(true)"
        />
      }
    </article>

    <div class="stats-grid">
      <article class="card stat">
        <span class="eyebrow">ÚLTIMO PESO</span>
        <strong>{{ weightRows()[0]?.weight_kg ?? '—' }} <small>kg</small></strong>
        <span class="muted">{{ weightRows()[0]?.measured_at | date: 'dd MMM yyyy' : 'UTC' }}</span>
      </article>
      <article class="card stat">
        <span class="eyebrow">SESIONES REGISTRADAS</span>
        <strong>{{ store.workouts().length }} <small>sesiones</small></strong>
        <span class="muted">Tu historial de entrenamiento</span>
      </article>
      <article class="card stat">
        <span class="eyebrow">MEDICIONES</span>
        <strong>{{ store.measurements().length }} <small>registros</small></strong>
        <span class="muted">Pequeños cambios, una gran historia</span>
      </article>
    </div>

    <section class="card weekly-volume-card" aria-labelledby="weekly-volume-title">
      <div class="weekly-volume-heading">
        <div>
          <p class="eyebrow">CARGA ACUMULADA</p>
          <h2 id="weekly-volume-title">{{ weekRangeLabel() }}</h2>
          <p class="muted">Lunes a domingo · cada serie suma su carga · por lado o mancuerna × 2</p>
        </div>
        <div class="weekly-volume-navigation">
          <button type="button" aria-label="Semana anterior" (click)="moveWeek(-1)">←</button>
          <button
            type="button"
            aria-label="Semana siguiente"
            [disabled]="!canGoNextWeek()"
            (click)="moveWeek(1)"
          >→</button>
        </div>
      </div>
      <div class="weekly-volume-content">
        <div class="weekly-volume-total">
          <strong>{{ weeklyLoad().volumeKg | number: '1.1-1' }} <small>kg</small></strong>
          <span>{{ weeklyLoad().volumeLb | number: '1.1-1' }} lb equivalentes</span>
        </div>
        <div class="weekly-volume-breakdown">
          <span><strong>{{ weeklyLoad().sessions }}</strong> sesiones</span>
          <span><strong>{{ weeklyLoad().validSets }}</strong> series sumadas</span>
        </div>
      </div>
      @if (!weeklyLoad().sets) {
        <p class="weekly-volume-empty">No hay series registradas en esta semana.</p>
      }
      @if (weeklyLoad().excludedSets || weeklyLoad().ambiguousSets || weeklyLoad().duplicateSets) {
        <p class="weekly-load-review">
          @if (weeklyLoad().excludedSets) { {{ weeklyLoad().excludedSets }} sin carga válida · }
          @if (weeklyLoad().ambiguousSets) { {{ weeklyLoad().ambiguousSets }} con base por revisar · }
          @if (weeklyLoad().duplicateSets) { {{ weeklyLoad().duplicateSets }} duplicadas omitidas }
        </p>
      }
    </section>

    <section class="card weekly-load-chart-card" aria-labelledby="weekly-load-chart-title">
      <div class="card-heading">
        <div>
          <p class="eyebrow">ÚLTIMAS TRES SEMANAS</p>
          <h2 id="weekly-load-chart-title">Carga por semana</h2>
        </div>
        <span class="pill">kg</span>
      </div>
      <app-bar-chart
        [values]="weeklyTrendValues()"
        [labels]="weeklyTrendLabels()"
        label="Carga acumulada de las últimas tres semanas en kilogramos"
      />
    </section>

    <section class="card">
      <div class="card-heading">
        <h2>Últimas sesiones</h2>
        <a class="text-link" routerLink="/workouts">Ver todas →</a>
      </div>
      @for (workout of store.workouts().slice(0, 3); track workout.id) {
        <div class="session-row">
          <a
            class="session-icon"
            routerLink="/workouts"
            [queryParams]="{ session: workout.id }"
            [attr.aria-label]="'Abrir la sesión ' + workout.title"
            title="Abrir sesión"
          >↗</a>
          <div>
            <h3>{{ workout.title }}</h3>
            <span class="muted">{{ workout.performed_at | date: 'dd MMM yyyy' : 'UTC' }} · {{ workout.sets.length }} series</span>
          </div>
        </div>
      } @empty {
        <p class="empty">Todavía no hay sesiones sincronizadas.</p>
      }
    </section>

    <div class="progress-grid dashboard-progress">
      <article class="card progress-card">
        <div class="card-heading">
          <div><p class="eyebrow">PROGRESO DE PESO</p><h2>Tu evolución en kg</h2></div>
          <span class="pill">{{ weightRows()[0]?.weight_kg ?? '—' }} kg</span>
        </div>
        <app-chart [values]="weights()" [labels]="weightLabels()" unit="kg" label="Progreso de peso en kg" />
        <div class="chart-labels">
          <span>{{ chronologicalWeights()[0]?.measured_at | date: 'dd MMM yyyy' : 'UTC' }}</span>
          <span>{{ chronologicalWeights().at(-1)?.measured_at | date: 'dd MMM yyyy' : 'UTC' }}</span>
        </div>
      </article>

      <article class="card progress-card">
        <div class="card-heading progress-heading">
          <div><p class="eyebrow">PROGRESO DE MEDIDAS</p><h2>{{ selectedMetricInfo().label }}</h2></div>
          <app-selector
            id="progress-metric-selector"
            label="Medida"
            [options]="metricOptions"
            [value]="selectedMetric()"
            (valueChange)="changeMetric($event)"
          />
        </div>
        <app-chart [values]="measurementValues()" [labels]="measurementLabels()" unit="cm" [label]="selectedMetricInfo().label + ' en cm'" />
        <div class="chart-labels">
          <span>{{ measurementRows()[0]?.measured_at | date: 'dd MMM yyyy' : 'UTC' }}</span>
          <span>{{ measurementRows().at(-1)?.measured_at | date: 'dd MMM yyyy' : 'UTC' }}</span>
        </div>
      </article>
    </div>

    <section class="card workout-calendar">
      <div class="calendar-heading">
        <div>
          <p class="eyebrow">CALENDARIO DE CONSTANCIA</p>
          <h2>{{ monthLabel() }}</h2>
        </div>
        <div class="calendar-navigation">
          <button type="button" aria-label="Mes anterior" [disabled]="!canGoPrevious()" (click)="previousMonth()">←</button>
          <button type="button" aria-label="Mes siguiente" (click)="nextMonth()">→</button>
        </div>
      </div>
      <div class="calendar-legend">
        <span><i>🏋</i> Entrenamiento</span><span><i>♥</i> Domingo de descanso</span>
        <span><i class="missed-icon" aria-hidden="true">✕</i> No asististe</span>
      </div>
      <div class="calendar-weekdays" aria-hidden="true">
        @for (day of weekDays; track day) { <span>{{ day }}</span> }
      </div>
      <div class="calendar-grid">
        @for (cell of calendarDays(); track $index) {
          @if (cell) {
            <button
              type="button"
              class="calendar-day"
              [class.training-day]="cell.workouts.length"
              [class.rest-day]="cell.sunday && !cell.workouts.length"
              [class.missed-day]="cell.missed"
              [class.chosen-day]="selectedDate() === cell.date"
              [attr.aria-label]="dayLabel(cell)"
              (click)="selectedDate.set(cell.date)"
            >
              <span>{{ cell.day }}</span>
              @if (cell.workouts.length) { <b aria-hidden="true">🏋</b> }
              @else if (cell.sunday) { <b class="heart" aria-hidden="true">♥</b> }
              @else if (cell.missed) { <b class="missed-icon" aria-hidden="true">✕</b> }
            </button>
          } @else {
            <span class="calendar-blank"></span>
          }
        }
      </div>
      @if (selectedDay(); as day) {
        <div class="calendar-detail">
          <strong>{{ day.date | date: 'EEEE, dd MMMM yyyy' : 'UTC' }}</strong>
          @if (day.workouts.length) {
            @for (workout of day.workouts; track workout.id) {
              <p>🏋 {{ workout.title }} · {{ workout.sets.length }} series</p>
            }
          } @else if (day.sunday) {
            <p>♥ Día de descanso y recuperación.</p>
          } @else if (day.missed) {
            <p class="missed-icon">✕ No asististe: sin entrenamiento registrado ese día.</p>
          } @else {
            <p>Sin entrenamiento registrado.</p>
          }
          @if (!day.workouts.length && !day.sunday) {
            @if (routineEstimate(); as estimate) {
              @if (estimate.kind === 'routine') {
                <div class="routine-suggestion">
                  <p>Rutina sugerida: <strong>{{ estimate.title }}</strong></p>
                  @if (estimate.sampleSize === 1) {
                    <small>Estimación inicial basada en tu sesión registrada.</small>
                  } @else {
                    <small>Estimación según tu historial de entrenamiento.</small>
                  }
                  @if (estimate.shifted) {
                    <small>La rutina pendiente se recorre al siguiente día y ajusta las siguientes.</small>
                  }
                </div>
              } @else if (estimate.kind === 'insufficient-history') {
                <p class="muted">No hay sesiones con nombre o ejercicios para identificar una rutina.</p>
              }
            }
          }
        </div>
      }
      <a class="text-link" routerLink="/measurements">Explorar todas mis medidas →</a>
    </section>
  `,
})
export class Dashboard {
  readonly store = inject(Store);
  private readonly estimatedRoutine = inject(EstimatedRoutineService);
  readonly motivation = motivationForDate(new Date());
  readonly imageFailed = signal(false);
  readonly bodyMetrics = metrics.filter((item) => item.key !== 'weight_kg');
  readonly metricOptions: SelectorOption[] = this.bodyMetrics.map((item) => ({
    value: item.key,
    label: item.label,
    detail: `Progreso en ${item.unit}`,
    badge: item.label.slice(0, 2).toLocaleUpperCase('es'),
  }));
  readonly selectedMetric = signal<Metric>('waist_cm');
  readonly currentWeekStart = mondayOfWeek(new Date());
  readonly displayedWeekStart = signal(this.currentWeekStart);
  readonly weeklyLoad = computed(() =>
    calculateWeeklyLoad(this.store.workouts(), this.displayedWeekStart()),
  );
  readonly weeklyTrend = computed(() =>
    [-2, -1, 0].map((offset) =>
      calculateWeeklyLoad(this.store.workouts(), shiftWeek(this.displayedWeekStart(), offset)),
    ),
  );
  readonly weeklyTrendValues = computed(() =>
    this.weeklyTrend().map((week) => week.volumeKg),
  );
  readonly weeklyTrendLabels = computed(() =>
    this.weeklyTrend().map((week) => this.compactWeekLabel(week.start, week.end)),
  );
  readonly canGoNextWeek = computed(
    () => this.displayedWeekStart().getTime() < this.currentWeekStart.getTime(),
  );
  readonly weekRangeLabel = computed(() => {
    const summary = this.weeklyLoad();
    const format = new Intl.DateTimeFormat('es-CO', {
      day: 'numeric',
      month: 'short',
      timeZone: 'UTC',
    });
    return `${format.format(new Date(`${summary.start}T00:00:00Z`))} — ${format.format(new Date(`${summary.end}T00:00:00Z`))}`;
  });
  readonly currentMonth = monthStart(new Date());
  readonly calendarMonth = signal(this.currentMonth);
  readonly today = localIsoDate(new Date());
  readonly selectedDate = signal(this.today);
  readonly weekDays = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];
  readonly weightRows = computed(() => this.store.measurements().filter((row) => row.weight_kg !== undefined));
  readonly chronologicalWeights = computed(() => this.weightRows().slice().reverse());
  readonly weights = computed(() => this.chronologicalWeights().map((row) => row.weight_kg!));
  readonly weightLabels = computed(() => this.chronologicalWeights().map((row) => row.measured_at));
  readonly selectedMetricInfo = computed(() => metrics.find((item) => item.key === this.selectedMetric())!);
  readonly measurementRows = computed(() =>
    this.store
      .measurements()
      .filter((row) => row[this.selectedMetric()] !== undefined)
      .slice()
      .reverse(),
  );
  readonly measurementValues = computed(() => this.measurementRows().map((row) => row[this.selectedMetric()]!));
  readonly measurementLabels = computed(() => this.measurementRows().map((row) => row.measured_at));
  readonly monthLabel = computed(() =>
    new Intl.DateTimeFormat('es-CO', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(this.calendarMonth()),
  );
  readonly canGoPrevious = computed(() => this.calendarMonth().getTime() > this.currentMonth.getTime());
  readonly calendarDays = computed<(CalendarDay | null)[]>(() => {
    const month = this.calendarMonth();
    const year = month.getUTCFullYear();
    const monthIndex = month.getUTCMonth();
    const firstWeekdayMonday = (month.getUTCDay() + 6) % 7;
    const daysInMonth = new Date(Date.UTC(year, monthIndex + 1, 0)).getUTCDate();
    const cells: (CalendarDay | null)[] = Array.from({ length: firstWeekdayMonday }, () => null);
    for (let day = 1; day <= daysInMonth; day++) {
      const dateObject = new Date(Date.UTC(year, monthIndex, day));
      const date = isoDate(dateObject);
      const sunday = dateObject.getUTCDay() === 0;
      const workouts = this.store.workouts().filter((workout) => workout.performed_at === date);
      cells.push({
        day,
        date,
        sunday,
        missed: date < this.today && !sunday && workouts.length === 0,
        workouts,
      });
    }
    return cells;
  });
  readonly selectedDay = computed(() => this.calendarDays().find((cell) => cell?.date === this.selectedDate()) ?? null);
  readonly routineEstimate = computed(() =>
    this.estimatedRoutine.estimate(this.store.workouts(), this.selectedDate(), this.today),
  );

  changeMetric(value: string) {
    this.selectedMetric.set(value as Metric);
  }
  moveWeek(offset: number) {
    if (offset > 0 && !this.canGoNextWeek()) return;
    this.displayedWeekStart.update((start) => shiftWeek(start, offset));
  }
  private compactWeekLabel(start: string, end: string) {
    const startDate = new Date(`${start}T00:00:00Z`);
    const endDate = new Date(`${end}T00:00:00Z`);
    const day = new Intl.DateTimeFormat('es-CO', { day: 'numeric', timeZone: 'UTC' });
    const month = new Intl.DateTimeFormat('es-CO', { month: 'short', timeZone: 'UTC' });
    const startMonth = month.format(startDate).replace('.', '');
    const endMonth = month.format(endDate).replace('.', '');
    return startMonth === endMonth
      ? `${day.format(startDate)}–${day.format(endDate)} ${endMonth}`
      : `${day.format(startDate)} ${startMonth} – ${day.format(endDate)} ${endMonth}`;
  }
  previousMonth() {
    if (!this.canGoPrevious()) return;
    this.moveMonth(-1);
  }
  nextMonth() {
    this.moveMonth(1);
  }
  dayLabel(day: CalendarDay) {
    if (day.workouts.length) return `${day.date}: ${day.workouts.length} entrenamiento`;
    if (day.sunday) return `${day.date}: descanso`;
    if (day.missed) return `${day.date}: no asististe, sin entrenamiento registrado`;
    return `${day.date}: sin entrenamiento`;
  }
  private moveMonth(offset: number) {
    const current = this.calendarMonth();
    const next = new Date(Date.UTC(current.getUTCFullYear(), current.getUTCMonth() + offset, 1));
    this.calendarMonth.set(next);
    this.selectedDate.set(isoDate(next));
  }
}
