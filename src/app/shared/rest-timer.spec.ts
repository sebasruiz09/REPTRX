import { TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { RestTimer } from './rest-timer';

describe('Temporizador de descanso', () => {
  afterEach(() => vi.useRealTimers());

  it('permite elegir una duración y reiniciarla', () => {
    const fixture = TestBed.createComponent(RestTimer);
    fixture.componentInstance.selectDuration(120);
    fixture.componentInstance.remainingMilliseconds.set(35_000);
    fixture.componentInstance.reset();

    expect(fixture.componentInstance.timeParts()).toEqual({
      minutes: '02',
      seconds: '00',
      milliseconds: '00',
    });
    expect(fixture.componentInstance.running()).toBe(false);
  });

  it('cuenta el descanso, permite pausarlo y marca cuando termina', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-07T12:00:00Z'));
    const fixture = TestBed.createComponent(RestTimer);
    const timer = fixture.componentInstance;
    timer.selectDuration(60);

    timer.toggle();
    vi.advanceTimersByTime(15_000);
    expect(timer.remainingMilliseconds()).toBe(45_000);
    timer.toggle();
    vi.advanceTimersByTime(10_000);
    expect(timer.remainingMilliseconds()).toBe(45_000);

    timer.toggle();
    vi.advanceTimersByTime(45_000);
    expect(timer.remainingMilliseconds()).toBe(0);
    expect(timer.statusText()).toBe('Listo');
    expect(timer.running()).toBe(false);
  });
});
