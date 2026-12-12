import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { beforeEach, describe, expect, it } from 'vitest';
import { Dataset } from '../core/data';
import { Store } from '../core/store';
import { Dashboard } from './dashboard';
import { Measurements } from './measurements';
import { loadBaseLabel, Workouts } from './workouts';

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

  it('elige a Sebas como perfil inicial cuando no hay una selección guardada', () => {
    const store = TestBed.inject(Store);
    store.setSupabaseData({ ...remoteData, profiles: [...remoteData.profiles].reverse() });
    expect(store.profile()?.display_name).toBe('Sebas');
  });

  it('presenta las bases de carga de Supabase con nombres claros', () => {
    expect(loadBaseLabel('per_dumbbell')).toBe('Por mancuerna');
    expect(loadBaseLabel('per_side')).toBe('Por lado');
    expect(loadBaseLabel('total')).toBe('Total');
    expect(loadBaseLabel()).toBe('Total');
  });

  it('abre la nota de una serie en un popup y permite cerrarla', () => {
    const fixture = TestBed.createComponent(Workouts);
    fixture.componentInstance.openNote('Mantener el control durante todo el recorrido.', 'Press inclinado', 2);
    fixture.detectChanges();

    const dialog = fixture.nativeElement.querySelector('[role="dialog"]');
    expect(dialog.textContent).toContain('Press inclinado');
    expect(dialog.textContent).toContain('Mantener el control durante todo el recorrido.');
    dialog.querySelector('.note-modal-action').click();
    expect(fixture.componentInstance.activeNote()).toBeNull();
  });

  it('grafica las tres semanas que terminan en la semana seleccionada', () => {
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    const store = TestBed.inject(Store);
    store.setSupabaseData({
      ...remoteData,
      workouts: [
        { id: 'w1', profile_id: 'sebas', performed_at: '2026-11-29', title: 'A', sets: [{ id: 's1', exercise_name: 'A', set_order: 1, load_value: 10, load_unit: 'kg', reps: 8 }] },
        { id: 'w2', profile_id: 'sebas', performed_at: '2026-12-06', title: 'B', sets: [{ id: 's2', exercise_name: 'B', set_order: 1, load_value: 20, load_unit: 'kg', reps: 8 }] },
        { id: 'w3', profile_id: 'sebas', performed_at: '2026-12-13', title: 'C', sets: [{ id: 's3', exercise_name: 'C', set_order: 1, load_value: 30, load_unit: 'kg', reps: 8 }] },
      ],
    });
    store.selectProfile('sebas');
    const fixture = TestBed.createComponent(Dashboard);
    fixture.componentInstance.displayedWeekStart.set(new Date('2026-12-07T00:00:00Z'));

    expect(fixture.componentInstance.weeklyTrendLabels()).toEqual([
      '23–29 nov',
      '30 nov – 6 dic',
      '7–13 dic',
    ]);
    expect(fixture.componentInstance.weeklyTrendValues()).toEqual([10, 20, 30]);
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

  it('calcula carga y repeticiones del músculo seleccionado', () => {
    const store = TestBed.inject(Store);
    store.setSupabaseData({
      ...remoteData,
      workouts: [
        {
          id: 'workout-1',
          profile_id: 'sebas',
          performed_at: '2026-11-01',
          title: 'Pecho A',
          sets: [
            { exercise_name: 'Press banca', set_order: 1, weight_kg: 50, reps: 10 },
            { exercise_name: 'Press banca', set_order: 2, weight_kg: 55, reps: 8 },
          ],
        },
        {
          id: 'workout-2',
          profile_id: 'sebas',
          performed_at: '2026-11-15',
          title: 'Pecho B',
          sets: [
            { exercise_name: 'Press banca', set_order: 1, weight_kg: 60, reps: 12 },
            { exercise_name: 'Press de pecho', set_order: 2, weight_kg: 40, reps: 15 },
          ],
        },
      ],
    });
    store.profileId.set('sebas');
    const fixture = TestBed.createComponent(Measurements);
    fixture.componentInstance.selectBodyZone({
      muscle: 'pecho',
      measure: 'pecho',
      label: 'Pecho',
      color: '#c8fb35',
    });

    expect(fixture.componentInstance.muscleLoads()).toEqual([55, 60]);
    expect(fixture.componentInstance.activeExercise()?.label).toBe('Press banca');
    expect(fixture.componentInstance.muscleLoads()).toEqual([55, 60]);
    expect(fixture.componentInstance.muscleReps()).toEqual([10, 12]);
    expect(fixture.componentInstance.totalMuscleSets()).toBe(3);
    fixture.componentInstance.selectedExercise.set('press de pecho');
    expect(fixture.componentInstance.muscleLoads()).toEqual([40]);
    expect(fixture.componentInstance.muscleReps()).toEqual([15]);
  });
});
