import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it } from 'vitest';
import { Dataset } from '../core/data';
import { Store } from '../core/store';
import { Measurements } from './measurements';

const remoteData: Dataset = {
  version: 1,
  profiles: [
    { id: 'sebas', display_name: 'Sebas' },
    { id: 'paola', display_name: 'Paola' },
  ],
  workouts: [],
  measurements: [
    {
      id: 'm-new',
      profile_id: 'sebas',
      measured_at: '2026-11-17',
      waist_cm: 84,
    },
    {
      id: 'm-old',
      profile_id: 'sebas',
      measured_at: '2026-10-12',
      weight_kg: 72,
      chest_cm: 100,
      thigh_cm: 47,
    },
  ],
};

describe('Flujos críticos con Supabase', () => {
  beforeEach(() => {
    localStorage.clear();
    TestBed.resetTestingModule();
  });

  it('usa Supabase como única fuente y separa los perfiles', () => {
    const store = TestBed.inject(Store);
    store.setSupabaseData(remoteData);
    store.profileId.set('sebas');
    expect(store.mode()).toBe('supabase');
    expect(store.measurements().map((row) => row.measured_at)).toEqual([
      '2026-11-17',
      '2026-10-12',
    ]);
    store.profileId.set('paola');
    expect(store.measurements()).toEqual([]);
  });

  it('restaura el último perfil seleccionado desde localStorage', () => {
    const store = TestBed.inject(Store);
    store.selectProfile('paola');
    expect(localStorage.getItem('reptrx-selected-profile')).toBe('paola');
    TestBed.resetTestingModule();
    expect(TestBed.inject(Store).profileId()).toBe('paola');
  });

  it('muestra la toma completa y representa los nulos como Sin registro', async () => {
    const store = TestBed.inject(Store);
    store.setSupabaseData(remoteData);
    store.profileId.set('sebas');
    const fixture = TestBed.createComponent(Measurements);
    fixture.detectChanges();
    await fixture.whenStable();
    expect(fixture.nativeElement.textContent).toContain('84');
    expect(fixture.nativeElement.textContent).toContain('Sin registro');
    expect(fixture.componentInstance.values()).toEqual([84]);
  });

  it('permite seleccionar fecha y zona con teclado', async () => {
    const store = TestBed.inject(Store);
    store.setSupabaseData(remoteData);
    store.profileId.set('sebas');
    const fixture = TestBed.createComponent(Measurements);
    fixture.detectChanges();
    fixture.componentInstance.selectedTakeId.set('m-old');
    fixture.detectChanges();
    const zone = fixture.nativeElement.querySelector('[aria-label="Pecho"]');
    zone.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    fixture.detectChanges();
    expect(fixture.componentInstance.selected()).toBe('chest_cm');
    expect(fixture.componentInstance.selectedValue()).toBe(100);
  });
});
