import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { SupabaseAuth } from '../core/supabase';
import { Store } from '../core/store';
import { SupabaseData } from '../core/supabase-data';

@Component({
  selector: 'app-account',
  imports: [FormsModule],
  template: `
    @if (auth.configured && !auth.user()) {
      <section class="login-layout">
        <aside class="login-showcase">
          <div class="login-brand"><span class="brand-icon">R↗</span> REPTRX<span class="accent">.</span></div>
          <div class="login-copy">
            <p class="eyebrow">TU PROGRESO, SIEMPRE CONTIGO</p>
            <h1>Vuelve a tu<br /><em>mejor versión.</em></h1>
            <p>Entrenos, medidas y evolución reunidos en un solo espacio personal.</p>
          </div>
          <div class="login-visual" aria-hidden="true">
            <div class="login-orbit orbit-one"></div>
            <div class="login-orbit orbit-two"></div>
            <div class="login-progress-card">
              <span>PROGRESO</span>
              <strong>+12.4%</strong>
              <div class="login-bars"><i></i><i></i><i></i><i></i><i></i><i></i></div>
            </div>
            <span class="login-pulse">R</span>
          </div>
          <ul class="login-benefits">
            <li><span>✓</span> Historial sincronizado</li>
            <li><span>✓</span> Perfiles separados</li>
            <li><span>✓</span> Progreso visual</li>
          </ul>
        </aside>

        <section class="card account-card login-card">
          <div class="login-card-heading">
            <span class="login-lock" aria-hidden="true">⌁</span>
            <p class="eyebrow">ACCESO PERSONAL</p>
            <h2>Bienvenido de nuevo</h2>
            <p>Ingresa con la cuenta que ya tienes registrada.</p>
          </div>
          <form (ngSubmit)="signIn()">
            <label for="email">Correo electrónico</label>
            <div class="login-field">
              <span aria-hidden="true">@</span>
              <input id="email" name="email" type="email" autocomplete="username" placeholder="tu@correo.com" required [(ngModel)]="email" />
            </div>
            <label for="password">Contraseña</label>
            <div class="login-field">
              <span aria-hidden="true">◆</span>
              <input id="password" name="password" [type]="showPassword() ? 'text' : 'password'" autocomplete="current-password" placeholder="Tu contraseña" required [(ngModel)]="password" />
              <button
                class="password-toggle"
                type="button"
                [attr.aria-label]="showPassword() ? 'Ocultar contraseña' : 'Mostrar contraseña'"
                [attr.aria-pressed]="showPassword()"
                (click)="showPassword.update((visible) => !visible)"
              >{{ showPassword() ? 'Ocultar' : 'Ver' }}</button>
            </div>
            @if (message()) {
              <p class="notice login-notice" role="alert">{{ message() }}</p>
            }
            <button class="primary login-submit" type="submit" [disabled]="auth.loading()">
              <span>{{ auth.loading() ? 'Entrando…' : 'Iniciar sesión' }}</span><span aria-hidden="true">→</span>
            </button>
          </form>
          <p class="login-security"><span aria-hidden="true">●</span> Tu sesión queda guardada de forma segura en este dispositivo.</p>
        </section>
      </section>
    } @else {
      <section class="page-heading">
        <div>
          <p class="eyebrow">TU CUENTA REPTRX</p>
          <h1>Conecta tu <em>historial.</em></h1>
          <p>Administra la sesión conectada con Supabase.</p>
        </div>
      </section>
      <section class="card account-card">
        @if (!auth.configured) {
          <h2>Falta la Publishable key</h2>
          <p>
            Añade la clave pública <code>sb_publishable_…</code> en los archivos de entorno. La app
            nunca necesita <code>service_role</code> ni <code>REPTRX_SYNC_SECRET</code>.
          </p>
        } @else if (auth.user(); as user) {
          @if (!store.data().profiles.length) {
            <h2>Sin perfiles accesibles</h2>
            <p>
              La sesión está activa para <strong>{{ user.email }}</strong>, pero las políticas de
              Supabase no devolvieron ningún perfil disponible.
            </p>
            <button (click)="signOut()">Usar otra cuenta</button>
          } @else {
            <h2>Sesión activa</h2>
            <p>{{ user.email }}</p>
            <button (click)="signOut()">Cerrar sesión</button>
          }
        }
      </section>
    }
  `,
})
export class Account {
  readonly auth = inject(SupabaseAuth);
  readonly store = inject(Store);
  readonly remote = inject(SupabaseData);
  private readonly router = inject(Router);
  email = '';
  password = '';
  readonly message = signal('');
  readonly showPassword = signal(false);

  async signIn() {
    this.message.set('');
    try {
      await this.auth.signIn(this.email.trim(), this.password);
      this.password = '';
      await this.router.navigateByUrl('/');
    } catch (error) {
      this.message.set(error instanceof Error ? error.message : 'No fue posible iniciar sesión.');
    }
  }

  async signOut() {
    await this.auth.signOut();
    await this.router.navigateByUrl('/account');
  }
}
