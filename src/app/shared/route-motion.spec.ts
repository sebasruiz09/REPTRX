import { ElementRef } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import {
  NavigationCancel,
  NavigationCancellationCode,
  NavigationStart,
  NavigationEnd,
  Router,
} from '@angular/router';
import { Subject } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { RouteMotion, routeDirection } from './route-motion';

describe('Directional page transitions', () => {
  let host: HTMLElement;
  let events: Subject<unknown>;
  let motion: RouteMotion;

  beforeEach(() => {
    vi.useFakeTimers();
    TestBed.resetTestingModule();
    host = document.createElement('div');
    host.className = 'route-content route-pages';
    host.innerHTML = '<router-outlet></router-outlet><section id="page">Inicio</section>';
    events = new Subject();
    TestBed.configureTestingModule({
      providers: [
        { provide: ElementRef, useValue: new ElementRef(host) },
        { provide: Router, useValue: { events } },
      ],
    });
    motion = TestBed.runInInjectionContext(() => new RouteMotion());
  });

  afterEach(() => {
    motion.ngOnDestroy();
    vi.useRealTimers();
  });

  it('preserves the old page until the replacement activates and removes the overlay afterward', () => {
    events.next(new NavigationStart(1, '/measurements'));
    expect(host.querySelector('.route-outgoing')).toBeNull();
    host.querySelector('section')!.textContent = 'Medidas';
    motion.activate();
    const outgoing = host.querySelector<HTMLElement>('.route-outgoing')!;
    expect(outgoing.textContent).toBe('Inicio');
    expect(outgoing.getAttribute('aria-hidden')).toBe('true');
    expect(outgoing.inert).toBe(true);
    expect(outgoing.querySelector('[id]')).toBeNull();
    vi.advanceTimersByTime(460);
    expect(host.querySelector('.route-outgoing')).toBeNull();
    expect(host.textContent).toBe('Medidas');
  });

  it('discards a canceled navigation without overlaying the current page', () => {
    events.next(new NavigationStart(1, '/workouts'));
    events.next(
      new NavigationCancel(1, '/workouts', 'Canceled', NavigationCancellationCode.GuardRejected),
    );
    motion.activate();
    expect(host.querySelector('.route-outgoing')).toBeNull();
  });

  it('enters from the right going forward and from the left going back', () => {
    events.next(new NavigationStart(1, '/workouts'));
    expect(host.style.getPropertyValue('--route-direction')).toBe('1');
    motion.activate();
    events.next(new NavigationEnd(1, '/workouts', '/workouts'));
    events.next(new NavigationStart(2, '/measurements'));
    expect(host.style.getPropertyValue('--route-direction')).toBe('-1');
    motion.activate();
    expect(host.querySelectorAll('.route-outgoing')).toHaveLength(1);
  });

  it.each([
    ['/', '/measurements', 1],
    ['/measurements', '/workouts', 1],
    ['/workouts', '/measurements', -1],
    ['/measurements', '/', -1],
    ['/measurements?period=month', '/workouts#session', 1],
    ['/workouts', '/workouts', 0],
    ['/account', '/', 0],
  ])('uses the menu order for %s to %s', (from, to, expected) => {
    expect(routeDirection(from, to)).toBe(expected);
  });
});
