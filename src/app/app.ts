import { Component, HostListener, computed, effect, inject, signal } from '@angular/core';
import { Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { Store } from './core/store';
import { Selector, SelectorOption } from './shared/selector';
import { SupabaseAuth } from './core/supabase';
import { SupabaseData } from './core/supabase-data';
import { Account } from './features/account';
import { RestTimer } from './shared/rest-timer';
import { RouteMotion } from './shared/route-motion';
@Component({
  selector: 'app-root',
  imports: [RouterLink, RouterLinkActive, RouterOutlet, Selector, Account, RestTimer, RouteMotion],
  templateUrl: './app.html',
})
export class App {
  readonly store = inject(Store);
  readonly auth = inject(SupabaseAuth);
  readonly remote = inject(SupabaseData);
  readonly utilitiesOpen = signal(false);
  readonly utilitiesMenuOpen = signal(false);
  readonly notesNavigating = signal(false);
  private readonly router = inject(Router);
  readonly hasAccess = computed(
    () => Boolean(this.auth.user()) && this.store.data().profiles.length > 0,
  );
  readonly profiles = computed<SelectorOption[]>(() =>
    this.store.data().profiles.map((p) => ({
      value: p.id,
      label: p.display_name,
      detail: 'Perfil de Supabase',
      badge: p.display_name
        .trim()
        .split(/\s+/)
        .slice(0, 2)
        .map((word) => word[0])
        .join('')
        .toLocaleUpperCase('es'),
    })),
  );
  constructor() {
    effect(() => {
      if (this.auth.user()) void this.remote.loadProfiles();
      else this.remote.clear();
    });
    effect(() => {
      const authLoading = this.auth.loading();
      const user = this.auth.user();
      const dataLoading = this.remote.loading();
      const hasProfiles = this.store.data().profiles.length > 0;
      if (!authLoading && (!user || (!dataLoading && !hasProfiles))) {
        void this.router.navigateByUrl('/account');
      }
    });
  }
  setProfile(value: string) {
    void this.remote.selectProfile(value);
  }

  goToAccount() {
    void this.router.navigateByUrl('/account');
  }

  toggleUtilities() {
    this.utilitiesOpen.update((open) => !open);
  }

  toggleUtilitiesMenu() {
    this.utilitiesMenuOpen.update((open) => !open);
  }

  openTimer() {
    this.utilitiesMenuOpen.set(false);
    this.utilitiesOpen.set(true);
  }

  async goToNotes() {
    if (this.notesNavigating()) return;
    this.notesNavigating.set(true);
    try {
      const navigated = await this.router.navigateByUrl('/notes');
      // Keep the current tools visible while the lazy route loads.
      if (navigated || this.router.url === '/notes') {
        this.utilitiesMenuOpen.set(false);
        this.utilitiesOpen.set(false);
      }
    } finally {
      this.notesNavigating.set(false);
    }
  }

  closeUtilities() {
    this.utilitiesOpen.set(false);
  }

  @HostListener('document:keydown.escape')
  closeUtilitiesWithEscape() {
    this.closeUtilities();
  }
}
