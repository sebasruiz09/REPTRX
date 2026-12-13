import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from './app';
import { Store } from './core/store';
import { SupabaseAuth } from './core/supabase';
import { SupabaseData } from './core/supabase-data';

describe('Tools to Notes navigation', () => {
  let app: App;
  let completeNavigation: (success: boolean) => void;
  const router = { navigateByUrl: vi.fn(), url: '/' };

  beforeEach(() => {
    TestBed.resetTestingModule();
    router.url = '/';
    router.navigateByUrl.mockReset();
    router.navigateByUrl.mockImplementation(
      () =>
        new Promise<boolean>((resolve) => {
          completeNavigation = resolve;
        }),
    );
    TestBed.configureTestingModule({
      providers: [
        { provide: Router, useValue: router },
        {
          provide: Store,
          useValue: { data: signal({ profiles: [{ id: 'test', display_name: 'Test' }] }) },
        },
        {
          provide: SupabaseAuth,
          useValue: { user: signal({ id: 'test' }), loading: signal(false) },
        },
        {
          provide: SupabaseData,
          useValue: { loading: signal(false), loadProfiles: vi.fn(), clear: vi.fn() },
        },
      ],
    });
    app = TestBed.runInInjectionContext(() => new App());
    app.utilitiesOpen.set(true);
    app.utilitiesMenuOpen.set(true);
  });

  it('keeps tools visible until the destination is ready, then closes them', async () => {
    const navigation = app.goToNotes();
    expect(router.navigateByUrl).toHaveBeenCalledWith('/notes');
    expect(app.utilitiesOpen()).toBe(true);
    expect(app.utilitiesMenuOpen()).toBe(true);
    expect(app.notesNavigating()).toBe(true);

    completeNavigation(true);
    await navigation;
    expect(app.utilitiesOpen()).toBe(false);
    expect(app.utilitiesMenuOpen()).toBe(false);
    expect(app.notesNavigating()).toBe(false);
  });

  it('keeps tools open if navigation is canceled and allows retrying', async () => {
    const navigation = app.goToNotes();
    await app.goToNotes();
    expect(router.navigateByUrl).toHaveBeenCalledTimes(1);
    completeNavigation(false);
    await navigation;
    expect(app.utilitiesOpen()).toBe(true);
    expect(app.utilitiesMenuOpen()).toBe(true);
    expect(app.notesNavigating()).toBe(false);
  });

  it('closes tools when Notes is already the current page', async () => {
    router.url = '/notes';
    const navigation = app.goToNotes();
    completeNavigation(false);
    await navigation;
    expect(app.utilitiesOpen()).toBe(false);
    expect(app.utilitiesMenuOpen()).toBe(false);
  });
});
