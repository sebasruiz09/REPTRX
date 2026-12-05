import { Injectable, signal } from '@angular/core';
import { AuthChangeEvent, createClient, Session, SupabaseClient, User } from '@supabase/supabase-js';
import { environment } from '../../environments/environment';

@Injectable({ providedIn: 'root' })
export class SupabaseAuth {
  readonly configured = Boolean(environment.supabase.publishableKey);
  readonly loading = signal(this.configured);
  readonly session = signal<Session | null>(null);
  readonly user = signal<User | null>(null);
  readonly error = signal('');
  readonly client: SupabaseClient | null = this.configured
    ? createClient(environment.supabase.url, environment.supabase.publishableKey, {
        auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
      })
    : null;

  constructor() {
    if (!this.client) return;
    void this.restoreSession();
    this.client.auth.onAuthStateChange((_event: AuthChangeEvent, session: Session | null) => {
      this.session.set(session);
      this.user.set(session?.user ?? null);
      this.loading.set(false);
    });
  }

  private async restoreSession() {
    const { data, error } = await this.client!.auth.getSession();
    if (error) this.error.set(error.message);
    this.session.set(data.session);
    this.user.set(data.session?.user ?? null);
    this.loading.set(false);
  }

  async signIn(email: string, password: string) {
    if (!this.client) throw new Error('Falta configurar la Publishable key de Supabase.');
    this.loading.set(true);
    this.error.set('');
    const { error } = await this.client.auth.signInWithPassword({ email, password });
    this.loading.set(false);
    if (error) {
      this.error.set(error.message);
      throw error;
    }
  }

  async signOut() {
    if (!this.client) return;
    const { error } = await this.client.auth.signOut();
    if (error) throw error;
  }
}
