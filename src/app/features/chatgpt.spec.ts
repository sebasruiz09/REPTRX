import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { signal } from '@angular/core';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Chatgpt } from './chatgpt';
import { ChatgptBridge, IncomingRecord } from '../core/chatgpt';
import { Store } from '../core/store';

const incoming: IncomingRecord = {
  key: 'workout:test-session',
  version: 1,
  received_at: '2026-11-20T10:00:00Z',
  payload: {
    version: 1,
    profiles: [{ id: 'test-person', display_name: 'Prueba' }],
    measurements: [],
    workouts: [
      {
        id: 'test-session',
        profile_id: 'test-person',
        performed_at: '2026-11-20',
        title: 'Sesión ficticia de test',
        sets: [{ exercise_name: 'Sentadilla', set_order: 1, weight_kg: 50, reps: 8 }],
      },
    ],
  },
};
describe('Bandeja de ChatGPT', () => {
  beforeEach(() => {
    localStorage.clear();
    TestBed.resetTestingModule();
  });
  async function setup() {
    const bridge = {
      status: signal({
        enabled: true,
        profiles: incoming.payload.profiles,
        lastToolAt: null,
        pending: 1,
      }),
      items: signal([incoming]),
      refresh: vi.fn().mockResolvedValue(undefined),
      acknowledge: vi.fn().mockResolvedValue(undefined),
    };
    TestBed.configureTestingModule({
      providers: [provideRouter([]), { provide: ChatgptBridge, useValue: bridge }],
    });
    const fixture = TestBed.createComponent(Chatgpt);
    await fixture.whenStable();
    return { fixture, bridge, store: TestBed.inject(Store) };
  }
  it('solo guarda y confirma en el puente tras la confirmación del usuario', async () => {
    const { fixture, bridge, store } = await setup();
    fixture.componentInstance.review(incoming);
    expect(store.personal().workouts).toHaveLength(0);
    expect(bridge.acknowledge).not.toHaveBeenCalled();
    bridge.acknowledge.mockImplementation(async () => {
      expect(store.personal().workouts).toHaveLength(1);
    });
    await fixture.componentInstance.confirm();
    expect(bridge.acknowledge).toHaveBeenCalledWith(incoming);
    expect(store.personal().workouts[0].profile_id).toBe('test-person');
    expect(fixture.componentInstance.selected()).toBeNull();
  });
  it('no confirma recepción si falla el guardado local', async () => {
    const { fixture, bridge, store } = await setup();
    fixture.componentInstance.review(incoming);
    vi.spyOn(store, 'save').mockImplementation(() => {
      throw new Error('Sin espacio');
    });
    await fixture.componentInstance.confirm();
    expect(bridge.acknowledge).not.toHaveBeenCalled();
    expect(fixture.componentInstance.error()).toContain('Sin espacio');
  });
  it('permite reintentar una confirmación fallida sin duplicar sesiones', async () => {
    const { fixture, bridge, store } = await setup();
    fixture.componentInstance.review(incoming);
    bridge.acknowledge.mockRejectedValueOnce(new Error('Sin conexión'));
    await fixture.componentInstance.confirm();
    expect(store.personal().workouts).toHaveLength(1);
    expect(fixture.componentInstance.selected()).not.toBeNull();
    expect(fixture.componentInstance.error()).toContain('se guardó localmente');
    await fixture.componentInstance.confirm();
    expect(store.personal().workouts).toHaveLength(1);
    expect(fixture.componentInstance.selected()).toBeNull();
  });
});
