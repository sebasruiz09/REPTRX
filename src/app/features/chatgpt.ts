import { Component, DestroyRef, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ChatgptBridge, IncomingRecord } from '../core/chatgpt';
import { Store } from '../core/store';
import { metrics } from '../core/data';

@Component({
  imports: [DatePipe, FormsModule, RouterLink],
  template: `
    <section class="page-heading">
      <div>
        <p class="eyebrow">DE TU CONVERSACIÓN A TU HISTORIAL</p>
        <h1>Entrena. Cuéntalo.<br /><em>Guarda tu progreso.</em></h1>
        <p>Envía sesiones desde ChatGPT y revísalas aquí antes de guardarlas.</p>
      </div>
      <span class="pill">{{
        bridge.status()?.lastToolAt ? 'Puente usado por un cliente MCP' : 'Vinculación pendiente'
      }}</span>
    </section>
    <div class="import-grid">
      <section class="card">
        <p class="eyebrow">01 · PREPARA TU PERFIL</p>
        <h2>Recibe tus próximos registros</h2>
        <p>
          Al activar, compartes con el puente los nombres e IDs de tus perfiles personales. Los
          datos DEMO no se envían.
        </p>
        @if (!store.personal().profiles.length) {
          <label for="profile-name">Nombre de tu perfil</label
          ><input
            id="profile-name"
            class="profile-name"
            maxlength="80"
            autocomplete="given-name"
            [ngModel]="name()"
            (ngModelChange)="name.set($event)"
            placeholder="Cómo quieres aparecer en REPTRX"
          />
        } @else {
          @for (p of store.personal().profiles; track p.id) {
            <p>
              <span class="pill">{{ p.display_name }}</span>
            </p>
          }
        }
        <div class="actions">
          <button
            class="primary"
            [disabled]="busy() || (!store.personal().profiles.length && !name().trim())"
            (click)="enable()"
          >
            {{
              bridge.status()?.enabled
                ? 'Actualizar perfiles vinculados'
                : 'Activar recepción local'
            }}
          </button>
          @if (bridge.status()?.enabled) {
            <button [disabled]="busy()" (click)="disable()">Pausar recepción</button>
          }
          <button [disabled]="busy()" (click)="refresh()">↻ Actualizar</button>
        </div>
        <p class="muted">
          {{
            bridge.status()?.enabled
              ? 'Recepción local activada. La conexión en ChatGPT se configura por separado.'
              : 'La recepción está pausada o el puente no está disponible.'
          }}
        </p>
        @if (bridge.status()?.lastToolAt) {
          <p class="muted">
            Último uso de una herramienta MCP:
            {{ bridge.status()!.lastToolAt | date: 'dd MMM, HH:mm:ss' }}. Este dato no identifica
            qué cliente la usó.
          </p>
        }
        @if (error()) {
          <p role="alert" class="notice">{{ error() }}</p>
        }
        @if (message()) {
          <p role="status" class="success">{{ message() }}</p>
        }
      </section>
      <aside class="card">
        <p class="eyebrow">02 · VINCULA CHATGPT</p>
        <h2>Usa tu conversación habitual</h2>
        <ol class="connect-steps">
          <li>Vincula el puente REPTRX como plugin privado en ChatGPT.</li>
          <li>Selecciona <strong>REPTRX</strong> con <strong>&#64;</strong> en tu conversación.</li>
          <li>Pídele: «Envía la sesión que acabo de realizar a REPTRX para mi perfil».</li>
        </ol>
        <p class="muted">
          Solo se reciben los registros que envíes. No se lee el historial del chat automáticamente.
          Una rutina propuesta no se registra como una sesión realizada.
        </p>
        <details>
          <summary>Configuración del puente local</summary>
          <p>
            Inicia el servicio con <code>corepack pnpm bridge</code>. El proceso MCP se inicia con
            <code>node server/mcp.mjs</code> mediante el túnel privado. Sigue la configuración
            completa en el README del proyecto.
          </p>
          <p>
            El computador y el túnel deben permanecer encendidos. Esta primera conexión funciona con
            la app local; todavía no es sincronización entre dispositivos.
          </p>
        </details>
        <a
          class="text-link"
          href="https://developers.openai.com/api/docs/guides/secure-mcp-tunnels"
          target="_blank"
          rel="noopener noreferrer"
          >Guía oficial del túnel ↗</a
        >
      </aside>
    </div>
    <section class="card history">
      <div class="card-heading">
        <h2>03 · Recibidos para revisar</h2>
        <span class="pill">{{ bridge.items().length }} pendientes</span>
      </div>
      <p class="muted">
        La bandeja se actualiza cada 15 segundos mientras esta pantalla está abierta.
      </p>
      @for (item of bridge.items(); track item.key) {
        <div class="history-row">
          <div>
            <strong>{{ item.payload.workouts[0]?.title ?? 'Medidas corporales' }}</strong>
            <p class="muted">
              {{ item.payload.profiles[0].display_name }} ·
              {{
                item.payload.workouts[0]?.performed_at ?? item.payload.measurements[0]?.measured_at
              }}
              · versión {{ item.version }}
            </p>
          </div>
          <button [disabled]="busy()" (click)="review(item)">Revisar</button>
        </div>
      } @empty {
        <p class="empty">
          Todavía no hay registros pendientes. Cuando envíes una sesión desde el plugin, aparecerá
          aquí.
        </p>
      }
    </section>
    @if (selected(); as item) {
      <section class="card history">
        <h2>Vista previa · {{ item.payload.profiles[0].display_name }}</h2>
        <p>
          {{ preview()!.added }} nuevos · {{ preview()!.updated }} correcciones ·
          {{ preview()!.skipped }} sin cambios
        </p>
        @for (w of item.payload.workouts; track w.id) {
          <h3>{{ w.title }} · {{ w.performed_at }}</h3>
          <p>{{ w.notes }}</p>
          @for (s of w.sets; track s.set_order) {
            <p>
              {{ s.set_order }}. {{ s.exercise_name }} · {{ s.weight_kg }} kg × {{ s.reps }} · RIR
              {{ s.rir ?? '—' }} · Descanso
              {{ s.rest_seconds !== undefined ? s.rest_seconds + ' s' : '—' }} {{ s.notes }}
            </p>
          }
        }
        @for (m of item.payload.measurements; track m.id) {
          <h3>Medidas · {{ m.measured_at }}</h3>
          @for (metric of metrics; track metric.key) {
            @if (m[metric.key] !== undefined) {
              <p>{{ metric.label }}: {{ m[metric.key] }} {{ metric.unit }}</p>
            }
          }
          <p>{{ m.notes }}</p>
        }
        <p class="muted">
          Las correcciones conservan la versión anterior. Solo se guardará en el perfil indicado.
        </p>
        <div class="actions">
          <button class="primary" [disabled]="busy()" (click)="confirm()">
            Confirmar y guardar en mi historial</button
          ><button [disabled]="busy()" (click)="selected.set(null)">Volver a la bandeja</button>
        </div>
      </section>
    }
    <p class="muted history">
      También puedes seguir usando la
      <a class="text-link" routerLink="/importar">importación de archivos JSON</a>.
    </p>
  `,
  styles: [
    `
      .profile-name {
        display: block;
        width: 100%;
        margin: 12px 0 20px;
        background: #0e0c14;
        border: 1px solid #51405f;
        border-radius: 12px;
        padding: 14px;
        color: #eee5fa;
      }
      .connect-steps {
        padding-left: 20px;
        color: #b9afc5;
        font-size: 13px;
        line-height: 1.8;
      }
      .connect-steps li {
        margin-bottom: 12px;
      }
      summary {
        cursor: pointer;
        min-height: 44px;
        padding: 12px 0;
        font-size: 12px;
        color: #cdb0ee;
      }
      details p {
        font-size: 12px;
      }
      label {
        font-size: 12px;
      }
    `,
  ],
})
export class Chatgpt {
  store = inject(Store);
  bridge = inject(ChatgptBridge);
  metrics = metrics;
  name = signal('');
  busy = signal(false);
  error = signal('');
  message = signal('');
  selected = signal<IncomingRecord | null>(null);
  preview = signal<ReturnType<Store['preview']> | null>(null);
  constructor() {
    void this.refresh();
    const timer = setInterval(() => {
      if (!document.hidden && !this.busy() && this.bridge.status()) void this.refresh(true);
    }, 15000);
    inject(DestroyRef).onDestroy(() => clearInterval(timer));
  }
  async refresh(quiet = false) {
    if (this.busy()) return;
    this.busy.set(true);
    if (!quiet) this.error.set('');
    try {
      await this.bridge.refresh();
    } catch (e) {
      this.bridge.status.set(null);
      this.error.set((e as Error).message);
    } finally {
      this.busy.set(false);
    }
  }
  async enable() {
    if (this.busy()) return;
    this.busy.set(true);
    this.error.set('');
    this.message.set('');
    try {
      if (!this.store.personal().profiles.length) {
        const name = this.name().trim();
        if (!name) throw new Error('Escribe un nombre para tu perfil.');
        this.store.save({
          version: 1,
          profiles: [{ id: crypto.randomUUID(), display_name: name }],
          measurements: [],
          workouts: [],
        });
      }
      await this.bridge.enable(this.store.personal().profiles);
      await this.bridge.refresh();
      this.message.set(
        'Recepción local activada. Vincula el plugin en ChatGPT para empezar a enviar registros.',
      );
    } catch (e) {
      this.error.set((e as Error).message);
    } finally {
      this.busy.set(false);
    }
  }
  async disable() {
    if (this.busy()) return;
    this.busy.set(true);
    this.error.set('');
    try {
      await this.bridge.disable();
      this.message.set('Recepción pausada. Los registros pendientes se conservan.');
    } catch (e) {
      this.error.set((e as Error).message);
    } finally {
      this.busy.set(false);
    }
  }
  review(item: IncomingRecord) {
    this.error.set('');
    this.message.set('');
    this.selected.set(null);
    try {
      this.preview.set(this.store.preview(item.payload));
      this.selected.set(item);
    } catch (e) {
      this.error.set((e as Error).message);
    }
  }
  async confirm() {
    const item = this.selected();
    if (!item || this.busy()) return;
    this.busy.set(true);
    this.error.set('');
    let saved = false;
    try {
      this.store.save(item.payload);
      saved = true;
      await this.bridge.acknowledge(item);
      this.selected.set(null);
      this.message.set('Registro guardado en tu historial.');
      await this.bridge.refresh();
    } catch (e) {
      this.error.set(
        (saved
          ? 'El registro se guardó localmente, pero no se pudo actualizar la bandeja. Puedes reintentar sin duplicarlo. '
          : '') + (e as Error).message,
      );
    } finally {
      this.busy.set(false);
    }
  }
}
