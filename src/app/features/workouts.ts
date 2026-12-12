import { DatePipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { ExerciseSet, Workout } from '../core/data';
import { musclesForExercises } from '../core/exercise-muscles';
import { Store } from '../core/store';
import { SupabaseData } from '../core/supabase-data';
import { BodyMap, BodyMapView } from '../shared/body-map';

interface ExerciseGroup {
  key: string;
  name: string;
  sets: ExerciseSet[];
  loads: string;
}

interface SessionView {
  session: Workout;
  exercises: ExerciseGroup[];
  muscles: string[];
}

@Component({
  imports: [BodyMap, DatePipe],
  template: `
    <section class="page-heading">
      <div>
        <p class="eyebrow">TU CONSTANCIA, REGISTRADA</p>
        <h1>Una sesión <em>a la vez.</em></h1>
        <p>Cada rutina muestra sus ejercicios; abre uno para consultar sus series.</p>
      </div>
    </section>

    @if (remote.loading()) {
      <section class="card">
        <p class="empty" aria-live="polite">Cargando entrenamientos…</p>
      </section>
    } @else {
      @for (view of sessions(); track view.session.id) {
        <article class="card history workout-group">
          <header class="routine-heading">
            <div>
              <p class="eyebrow">RUTINA</p>
              <h2>{{ view.session.title }}</h2>
              <p class="muted">
                {{ view.exercises.length }}
                {{ view.exercises.length === 1 ? 'ejercicio' : 'ejercicios' }} ·
                {{ view.session.sets.length }} series
              </p>
            </div>
            <div class="routine-actions">
              <span class="pill">{{
                view.session.performed_at | date: 'dd MMM yyyy' : 'UTC'
              }}</span>
              <button
                type="button"
                [attr.aria-expanded]="mapSession() === view.session.id"
                (click)="toggleSessionMap(view.session.id)"
              >
                {{ mapSession() === view.session.id ? 'Ocultar mapa' : 'Mapa muscular' }}
              </button>
            </div>
          </header>

          @if (view.session.notes) {
            <p class="routine-notes">{{ view.session.notes }}</p>
          }

          @if (mapSession() === view.session.id) {
            <section class="workout-muscle-map" aria-label="Músculos trabajados en esta sesión">
              <div class="workout-map-heading">
                <div>
                  <p class="eyebrow">MÚSCULOS TRABAJADOS</p>
                  <p class="muted">
                    @if (view.muscles.length) {
                      {{ view.muscles.length }} grupos identificados en los ejercicios de la sesión.
                    } @else {
                      Los ejercicios de esta sesión todavía no tienen un grupo asociado.
                    }
                  </p>
                </div>
                <div class="segmented workout-map-toggle">
                  <button
                    [class.selected]="sessionMapView(view.session.id) === 'front'"
                    (click)="setSessionMapView(view.session.id, 'front')"
                  >
                    Frente
                  </button>
                  <button
                    [class.selected]="sessionMapView(view.session.id) === 'back'"
                    (click)="setSessionMapView(view.session.id, 'back')"
                  >
                    Espalda
                  </button>
                </div>
              </div>
              <app-body-map
                mode="workout"
                [compact]="true"
                [view]="sessionMapView(view.session.id)"
                [highlightedMuscles]="view.muscles"
              />
            </section>
          }

          <div class="exercise-groups">
            @for (exercise of view.exercises; track exercise.key) {
              <section class="exercise-group">
                <div class="exercise-summary">
                  <div>
                    <h3>{{ exercise.name }}</h3>
                    <p class="muted">
                      {{ exercise.sets.length }}
                      {{ exercise.sets.length === 1 ? 'serie' : 'series' }}
                      @if (exercise.loads) {
                        · {{ exercise.loads }}
                      }
                    </p>
                  </div>
                  <button
                    type="button"
                    [attr.aria-expanded]="expanded() === detailKey(view.session.id, exercise.key)"
                    (click)="toggle(detailKey(view.session.id, exercise.key))"
                  >
                    {{
                      expanded() === detailKey(view.session.id, exercise.key)
                        ? 'Ocultar detalle'
                        : 'Ver detalle'
                    }}
                  </button>
                </div>

                @if (expanded() === detailKey(view.session.id, exercise.key)) {
                  <div class="exercise-detail">
                    <div class="table-scroll">
                      <table>
                        <caption class="sr-only">
                          Series de
                          {{
                            exercise.name
                          }}
                          en
                          {{
                            view.session.title
                          }}
                        </caption>
                        <thead>
                          <tr>
                            <th>Serie</th>
                            <th>Carga</th>
                            <th>Base</th>
                            <th>Reps</th>
                            <th>RIR</th>
                            <th>Descanso</th>
                            <th>Notas</th>
                          </tr>
                        </thead>
                        <tbody>
                          @for (set of exercise.sets; track set.set_order) {
                            <tr>
                              <td>{{ $index + 1 }}</td>
                              <td>
                                {{ set.load_value ?? set.weight_kg }} {{ set.load_unit ?? 'kg' }}
                              </td>
                              <td>{{ set.load_base ?? '—' }}</td>
                              <td>{{ set.reps }}</td>
                              <td>{{ set.rir ?? '—' }}</td>
                              <td>
                                {{ set.rest_seconds !== undefined ? set.rest_seconds + ' s' : '—' }}
                              </td>
                              <td>{{ set.notes ?? '—' }}</td>
                            </tr>
                          }
                        </tbody>
                      </table>
                    </div>
                  </div>
                }
              </section>
            }

            @if (view.session.cardio_entries?.length) {
              <section class="exercise-group">
                <div class="exercise-summary">
                  <div>
                    <h3>Cardio</h3>
                    <p class="muted">{{ view.session.cardio_entries?.length }} registros</p>
                  </div>
                  <button
                    type="button"
                    [attr.aria-expanded]="expanded() === detailKey(view.session.id, 'cardio')"
                    (click)="toggle(detailKey(view.session.id, 'cardio'))"
                  >
                    {{
                      expanded() === detailKey(view.session.id, 'cardio')
                        ? 'Ocultar detalle'
                        : 'Ver detalle'
                    }}
                  </button>
                </div>
                @if (expanded() === detailKey(view.session.id, 'cardio')) {
                  <div class="exercise-detail cardio-detail">
                    @for (entry of view.session.cardio_entries; track entry.id) {
                      <p>
                        <strong>{{ entry.activity }}</strong>
                        @if (entry.duration_seconds !== undefined) {
                          · {{ duration(entry.duration_seconds) }}
                        }
                        @if (entry.distance !== undefined) {
                          · {{ entry.distance }} {{ entry.distance_unit ?? '' }}
                        }
                        @if (entry.speed !== undefined) {
                          · {{ entry.speed }} {{ entry.speed_unit ?? '' }}
                        }
                        @if (entry.incline !== undefined) {
                          · inclinación {{ entry.incline }}%
                        }
                        @if (entry.notes) {
                          · {{ entry.notes }}
                        }
                      </p>
                    }
                  </div>
                }
              </section>
            }
          </div>
        </article>
      } @empty {
        <section class="card">
          <p class="empty">Este perfil todavía no tiene sesiones registradas.</p>
        </section>
      }
    }
  `,
})
export class Workouts {
  readonly store = inject(Store);
  readonly remote = inject(SupabaseData);
  readonly expanded = signal<string | null>(null);
  readonly mapSession = signal<string | null>(null);
  readonly mapViews = signal<Record<string, BodyMapView>>({});
  readonly sessions = computed<SessionView[]>(() =>
    this.store.workouts().map((session) => {
      const grouped = new Map<string, ExerciseSet[]>();
      for (const set of session.sets) {
        const key = this.normalize(set.exercise_name);
        const sets = grouped.get(key) ?? [];
        sets.push(set);
        grouped.set(key, sets);
      }
      const exercises = [...grouped].map(([key, sets]) => {
        const maximums = new Map<string, number>();
        for (const set of sets) {
          const unit = set.load_unit ?? 'kg';
          maximums.set(unit, Math.max(maximums.get(unit) ?? 0, set.load_value ?? set.weight_kg));
        }
        return {
          key,
          name: sets[0].exercise_name,
          sets: sets.sort((a, b) => a.set_order - b.set_order),
          loads: [...maximums].map(([unit, value]) => `máx. ${value} ${unit}`).join(' · '),
        };
      });
      return {
        session,
        exercises,
        muscles: musclesForExercises(exercises.map((exercise) => exercise.name)),
      };
    }),
  );

  detailKey(sessionId: string, exercise: string) {
    return `${sessionId}\u0000${exercise}`;
  }
  toggle(key: string) {
    this.expanded.update((current) => (current === key ? null : key));
  }
  toggleSessionMap(sessionId: string) {
    this.mapSession.update((current) => (current === sessionId ? null : sessionId));
  }
  sessionMapView(sessionId: string): BodyMapView {
    return this.mapViews()[sessionId] ?? 'front';
  }
  setSessionMapView(sessionId: string, view: BodyMapView) {
    this.mapViews.update((current) => ({ ...current, [sessionId]: view }));
  }
  duration(seconds: number) {
    if (seconds % 60 === 0) return `${seconds / 60} min`;
    const minutes = Math.floor(seconds / 60);
    return minutes ? `${minutes} min ${seconds % 60} s` : `${seconds} s`;
  }
  private normalize(value: string) {
    return value.trim().toLocaleLowerCase('es');
  }
}
