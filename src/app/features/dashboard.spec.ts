import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Store } from '../core/store';
import { Dashboard } from './dashboard';

describe('Calendar attendance', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 11, 12, 21));
    localStorage.clear();
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    const store = TestBed.inject(Store);
    store.setSupabaseData({
      version: 1,
      profiles: [{ id: 'test', display_name: 'Test' }],
      measurements: [],
      workouts: [
        {
          id: 'session',
          profile_id: 'test',
          performed_at: '2026-12-10',
          title: 'Sesión',
          sets: [],
        },
      ],
    });
    store.profileId.set('test');
  });

  afterEach(() => vi.useRealTimers());

  it('shows the selected date suggestion and recalculates when switching profiles', () => {
    vi.setSystemTime(new Date(2026, 11, 14, 10));
    const store = TestBed.inject(Store);
    const dates = [
      '2026-11-30',
      '2026-12-01',
      '2026-12-02',
      '2026-12-07',
      '2026-12-08',
      '2026-12-09',
    ];
    store.setSupabaseData({
      version: 1,
      profiles: [
        { id: 'test', display_name: 'Test' },
        { id: 'other', display_name: 'Other' },
      ],
      measurements: [],
      workouts: ['test', 'other'].flatMap((profile_id) =>
        dates.map((date, index) => ({
          id: `${profile_id}-${date}`,
          profile_id,
          performed_at: date,
          title: (profile_id === 'test'
            ? ['Pecho', 'Pierna', 'Espalda']
            : ['Yoga', 'Movilidad', 'Cardio'])[index % 3],
          sets: [],
        })),
      ),
    });
    const fixture = TestBed.createComponent(Dashboard);
    fixture.componentInstance.selectedDate.set('2026-12-15');
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.routine-suggestion').textContent).toContain(
      'Pierna',
    );
    store.selectProfile('other');
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.routine-suggestion').textContent).toContain(
      'Movilidad',
    );
    expect(fixture.nativeElement.querySelector('.routine-suggestion').textContent).not.toContain(
      'Pierna',
    );
    fixture.componentInstance.selectedDate.set('2026-12-08');
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.routine-suggestion')).toBeNull();
  });

  it('marks a past missed training day red with an icon and accessible explanation', () => {
    const fixture = TestBed.createComponent(Dashboard);
    fixture.detectChanges();
    const missed = fixture.nativeElement.querySelector('[aria-label^="2026-12-11:"]');
    expect(missed.classList.contains('missed-day')).toBe(true);
    expect(missed.querySelector('.missed-icon').textContent).toBe('✕');
    missed.click();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.calendar-detail').textContent).toContain(
      'No asististe',
    );
  });

  it('excludes rest days, recorded sessions, today and future days from missed attendance', () => {
    const dashboard = TestBed.createComponent(Dashboard).componentInstance;
    for (const date of ['2026-12-06', '2026-12-10', '2026-12-12', '2026-12-14']) {
      expect(dashboard.calendarDays().find((day) => day?.date === date)?.missed).toBe(false);
    }
    expect(dashboard.today).toBe('2026-12-12');
  });
});
