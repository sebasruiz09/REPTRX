import { DatePipe } from '@angular/common';
import { Component, computed, inject } from '@angular/core';
import { Workout } from '../core/data';
import { Store } from '../core/store';

export interface WorkoutNote {
  id: string;
  exercise: string;
  date: string;
  content: string;
}

const normalizedText = (value: string) =>
  value.trim().replace(/\s+/g, ' ').toLocaleLowerCase('es');

export function collectWorkoutNotes(workouts: Workout[]): WorkoutNote[] {
  const seen = new Set<string>();
  const notes: WorkoutNote[] = [];
  const newestFirst = [...workouts].sort((a, b) => b.performed_at.localeCompare(a.performed_at));

  for (const workout of newestFirst) {
    for (const [index, set] of workout.sets.entries()) {
      const content = set.notes?.trim();
      if (!content) continue;

      const key = `${normalizedText(set.exercise_name)}\u0000${normalizedText(content)}`;
      if (seen.has(key)) continue;
      seen.add(key);

      notes.push({
        id: `${workout.id}:${set.id ?? set.set_order ?? index}`,
        exercise: set.exercise_name,
        date: workout.performed_at,
        content,
      });
    }
  }

  return notes;
}

@Component({
  imports: [DatePipe],
  template: `
    <section class="page-heading notes-heading">
      <div>
        <p class="eyebrow">NOTAS DE ENTRENAMIENTO</p>
        <h1>Lo aprendido, <em>en un solo lugar.</em></h1>
        <p>
          Indicaciones guardadas durante las sesiones de
          <strong>{{ store.profile()?.display_name }}</strong>.
        </p>
      </div>
      @if (notes().length) {
        <span class="pill">{{ notes().length }} {{ notes().length === 1 ? 'nota' : 'notas' }}</span>
      }
    </section>

    <section class="training-notes-grid" aria-label="Notas de entrenamiento">
      @for (note of notes(); track note.id) {
        <article class="card training-note-card">
          <header>
            <div>
              <p class="eyebrow">EJERCICIO</p>
              <h2>{{ note.exercise }}</h2>
            </div>
            <time class="pill" [attr.datetime]="note.date">
              {{ note.date | date: 'dd MMM yyyy' : 'UTC' }}
            </time>
          </header>
          <p class="training-note-content">{{ note.content }}</p>
        </article>
      } @empty {
        <article class="card training-notes-empty">
          <span aria-hidden="true">✎</span>
          <h2>Aún no hay notas</h2>
          <p>Cuando una serie tenga una indicación, aparecerá aquí con su ejercicio y fecha.</p>
        </article>
      }
    </section>
  `,
})
export class Notes {
  readonly store = inject(Store);
  readonly notes = computed(() => collectWorkoutNotes(this.store.workouts()));
}
