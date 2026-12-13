import { DatePipe } from '@angular/common';
import { Component, HostListener, afterNextRender, computed, inject, signal } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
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

interface ActiveNote {
  text: string;
  exercise: string;
  series: number;
}

export function loadBaseLabel(value?: string) {
  if (!value?.trim()) return 'Total';
  const normalized = value.trim().toLocaleLowerCase('es').replace(/[_-]+/g, ' ');
  if (normalized === 'total') return 'Total';
  if (normalized === 'per side' || normalized === 'por lado') return 'Por lado';
  if (normalized === 'per dumbbell' || normalized === 'por mancuerna') return 'Por mancuerna';
  return normalized.charAt(0).toLocaleUpperCase('es') + normalized.slice(1);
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
        <article
          class="card history workout-group"
          [id]="sessionElementId(view.session.id)"
          [class.focused-session]="requestedSessionId === view.session.id"
          tabindex="-1"
        >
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
            <section class="workout-muscle-map" aria-label="Músculos trabajados en esta sesión" animate.enter="panel-enter" animate.leave="panel-leave">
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
                  <div class="exercise-detail" animate.enter="panel-enter" animate.leave="panel-leave">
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
                                {{ set.load_value ?? set.weight_kg ?? '—' }}
                                @if (set.load_value !== undefined || set.weight_kg !== undefined) {
                                  {{ set.load_unit ?? 'kg' }}
                                }
                              </td>
                              <td>{{ loadBase(set.load_base) }}</td>
                              <td>{{ set.reps }}</td>
                              <td>{{ set.rir ?? '—' }}</td>
                              <td>
                                {{ set.rest_seconds !== undefined ? set.rest_seconds + ' s' : '—' }}
                              </td>
                              <td class="set-note-cell">
                                @if (set.notes) {
                                  <button
                                    type="button"
                                    class="set-note-button"
                                    [attr.aria-label]="'Ver nota de ' + exercise.name + ', serie ' + ($index + 1)"
                                    (click)="openNote(set.notes, exercise.name, $index + 1)"
                                  >
                                    Ver nota
                                  </button>
                                } @else {
                                  —
                                }
                              </td>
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
                  <div class="exercise-detail cardio-detail" animate.enter="panel-enter" animate.leave="panel-leave">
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

    @if (activeNote(); as note) {
      <div class="note-modal-overlay" animate.enter="backdrop-enter" animate.leave="backdrop-leave" (click)="closeNote()">
        <section
          class="note-modal"
          role="dialog"
          aria-modal="true"
          aria-labelledby="note-modal-title"
          (click)="$event.stopPropagation()"
        >
          <header>
            <div>
              <p class="eyebrow">NOTA DE LA SERIE</p>
              <h2 id="note-modal-title">{{ note.exercise }}</h2>
              <span class="muted">Serie {{ note.series }}</span>
            </div>
            <button type="button" class="note-modal-close" aria-label="Cerrar nota" (click)="closeNote()">×</button>
          </header>
          <p class="note-modal-text">{{ note.text }}</p>
          <button type="button" class="primary note-modal-action" (click)="closeNote()">Cerrar</button>
        </section>
      </div>
    }
  `,
})
export class Workouts {
  readonly store = inject(Store);
  readonly remote = inject(SupabaseData);
  private readonly route = inject(ActivatedRoute, { optional: true });
  readonly requestedSessionId = this.route?.snapshot.queryParamMap.get('session') ?? null;
  readonly expanded = signal<string | null>(null);
  readonly activeNote = signal<ActiveNote | null>(null);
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
          const value = set.load_value ?? set.weight_kg;
          if (value === undefined) continue;
          const unit = set.load_unit ?? 'kg';
          maximums.set(unit, Math.max(maximums.get(unit) ?? 0, value));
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

  constructor() {
    afterNextRender(() => {
      if (!this.requestedSessionId) return;
      const session = document.getElementById(this.sessionElementId(this.requestedSessionId));
      session?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      session?.focus({ preventScroll: true });
    });
  }

  sessionElementId(sessionId: string) {
    return `workout-session-${sessionId}`;
  }

  detailKey(sessionId: string, exercise: string) {
    return `${sessionId}\u0000${exercise}`;
  }
  toggle(key: string) {
    this.expanded.update((current) => (current === key ? null : key));
  }
  loadBase(value?: string) {
    return loadBaseLabel(value);
  }
  openNote(text: string, exercise: string, series: number) {
    this.activeNote.set({ text, exercise, series });
  }
  closeNote() {
    this.activeNote.set(null);
  }
  @HostListener('document:keydown.escape')
  closeNoteWithEscape() {
    this.closeNote();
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
