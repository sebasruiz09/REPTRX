import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Dataset, metrics, parseImport } from '../core/data';
import { Store } from '../core/store';
@Component({
  imports: [FormsModule],
  template: `
    <section class="page-heading">
      <div>
        <p class="eyebrow">DEL REGISTRO AL PROGRESO</p>
        <h1>Tu historia, <em>en un lugar.</em></h1>
        <p>Importa el JSON que preparaste con ChatGPT. Revisa antes de guardar.</p>
      </div>
    </section>
    <div class="import-grid">
      <section class="card">
        <h2>01 · Añade tus registros</h2>
        <p class="muted">
          JSON versión 1 · hasta 2 MB. No existe sincronización automática con ChatGPT.
        </p>
        <label class="file-upload"
          >Seleccionar archivo JSON<input
            type="file"
            accept=".json,application/json"
            (change)="readFile($event)" /></label
        ><label for="json">O pega el contenido</label
        ><textarea
          id="json"
          spellcheck="false"
          [ngModel]="raw()"
          (ngModelChange)="change($event)"
          placeholder='{"version": 1, "profiles": [], "measurements": [], "workouts": []}'
        ></textarea>
        <div class="actions">
          <button class="primary" (click)="validate()" [disabled]="!raw().trim()">
            Validar y previsualizar →</button
          ><button (click)="example()">Cargar ejemplo ficticio</button>
        </div>
        <p class="muted">
          Usa siempre el mismo ID para corregir un registro. Las correcciones reemplazan el registro
          completo y conservan su versión anterior.
        </p>
        @if (error()) {
          <p role="alert" class="notice">{{ error() }}</p>
        }
        @if (message()) {
          <p role="status" class="success">{{ message() }}</p>
        }
      </section>
      <aside class="card">
        <p class="eyebrow">TÚ CONTROLAS TUS DATOS</p>
        <h2>Un respaldo, siempre a mano</h2>
        <p>Exporta el conjunto activo con sus perfiles e historial de correcciones.</p>
        <button (click)="store.download()">
          ↓ Exportar {{ store.mode() === 'demo' ? 'DEMO' : 'mis datos' }}
        </button>
        <hr />
        <h3>Perfiles personales existentes</h3>
        @for (p of store.personal().profiles; track p.id) {
          <p>
            {{ p.display_name }} <code>{{ p.id }}</code>
          </p>
        } @empty {
          <p class="muted">Todavía no has importado perfiles.</p>
        }
        <p class="muted">
          Los datos DEMO se mantienen separados. El archivo se guarda solo en este navegador.
        </p>
        <a class="text-link" href="/example.json" download>Descargar JSON de ejemplo ↗</a>
      </aside>
    </div>
    @if (preview(); as p) {
      <section class="card history">
        <h2>02 · Revisa y confirma</h2>
        <p>
          {{ p.added }} nuevos · {{ p.updated }} correcciones · {{ p.skipped }} duplicados sin
          cambios
        </p>
        <p>
          Perfiles:
          @for (profile of pending()!.profiles; track profile.id) {
            <span class="pill">{{ profile.display_name }} · {{ profile.id }}</span>
          }
        </p>
        <p>
          {{ pending()!.revisions?.length ?? 0 }} versiones anteriores incluidas en el respaldo.
        </p>
        <div class="preview-list">
          @for (m of pending()!.measurements; track m.id) {
            <article class="preview-row">
              <strong>{{ m.measured_at }} · {{ m.profile_id }}</strong>
              <p>ID: {{ m.id }}</p>
              <p>
                @for (metric of metrics; track metric.key) {
                  @if (m[metric.key] !== undefined) {
                    <span>{{ metric.label }}: {{ m[metric.key] }} {{ metric.unit }} · </span>
                  }
                }
              </p>
              @if (m.notes) {
                <p>{{ m.notes }}</p>
              }
            </article>
          }
          @for (w of pending()!.workouts; track w.id) {
            <article class="preview-row">
              <strong>{{ w.performed_at }} · {{ w.profile_id }} · {{ w.title }}</strong>
              <p>ID: {{ w.id }} · {{ w.notes }}</p>
              @for (s of w.sets; track s.set_order) {
                <p>
                  {{ s.set_order }}. {{ s.exercise_name }} · {{ s.weight_kg }} kg × {{ s.reps }} ·
                  RIR {{ s.rir ?? '—' }} · Descanso
                  {{ s.rest_seconds !== undefined ? s.rest_seconds + ' s' : '—' }} · {{ s.notes }}
                </p>
              }
            </article>
          }
        </div>
        <div class="actions">
          <button class="primary" (click)="confirm()">Confirmar y guardar en este navegador</button
          ><button (click)="pending.set(null); preview.set(null)">Cancelar</button>
        </div>
      </section>
    }
  `,
})
export class Importer {
  store = inject(Store);
  metrics = metrics;
  raw = signal('');
  error = signal('');
  message = signal('');
  pending = signal<Dataset | null>(null);
  preview = signal<ReturnType<Store['preview']> | null>(null);
  change(raw: string) {
    this.raw.set(raw);
    this.pending.set(null);
    this.preview.set(null);
    this.error.set('');
    this.message.set('');
  }
  async readFile(event: Event) {
    const file = (event.target as HTMLInputElement).files?.[0];
    if (!file) return;
    this.change('');
    if (file.size > 2_000_000) {
      this.error.set('El archivo supera 2 MB.');
      return;
    }
    try {
      this.change(await file.text());
      this.validate();
    } catch {
      this.error.set('No se pudo leer el archivo.');
    }
  }
  validate() {
    this.error.set('');
    this.message.set('');
    this.pending.set(null);
    this.preview.set(null);
    try {
      const data = parseImport(this.raw());
      this.preview.set(this.store.preview(data));
      this.pending.set(data);
    } catch (e) {
      this.error.set((e as Error).message);
    }
  }
  confirm() {
    const data = this.pending();
    if (!data) return;
    try {
      const result = this.store.save(data);
      this.pending.set(null);
      this.preview.set(null);
      this.message.set(
        `Guardado: ${result.added} nuevos, ${result.updated} correcciones, ${result.skipped} sin cambios.`,
      );
    } catch (e) {
      this.error.set((e as Error).message);
    }
  }
  example() {
    this.change(
      JSON.stringify(
        {
          version: 1,
          profiles: [{ id: 'persona-1', display_name: 'Perfil de ejemplo' }],
          measurements: [
            {
              id: 'medida-ejemplo-1',
              profile_id: 'persona-1',
              measured_at: '2026-11-20',
              weight_kg: 75,
              waist_cm: 82,
              notes: 'Ejemplo ficticio. Sustituye por tus datos antes de importar.',
            },
          ],
          workouts: [],
        },
        null,
        2,
      ),
    );
  }
}
