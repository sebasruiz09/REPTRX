import { Directive, ElementRef, OnDestroy, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import {
  NavigationCancel,
  NavigationError,
  NavigationEnd,
  NavigationSkipped,
  NavigationStart,
  Router,
} from '@angular/router';

export function routeDirection(from: string, to: string): number {
  const pages = ['/', '/measurements', '/workouts', '/notes'];
  const path = (url: string) => url.split(/[?#;]/)[0].replace(/\/$/, '') || '/';
  const previous = pages.indexOf(path(from));
  const next = pages.indexOf(path(to));
  return previous < 0 || next < 0 ? 0 : Math.sign(next - previous);
}

/** Animate only page content, keeping the navigation outside the animated layers. */
@Directive({ selector: '[appRouteMotion]', exportAs: 'routeMotion' })
export class RouteMotion implements OnDestroy {
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly router = inject(Router);
  private currentUrl = this.router.url ?? '/';
  private snapshot?: HTMLElement;
  private cleanupTimer?: ReturnType<typeof setTimeout>;

  constructor() {
    this.router.events.pipe(takeUntilDestroyed()).subscribe((event) => {
      if (event instanceof NavigationStart) {
        this.clear();
        this.host.style.setProperty(
          '--route-direction',
          String(routeDirection(this.currentUrl, event.url)),
        );
        if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
        if (!this.host.querySelector('router-outlet')?.nextElementSibling) return;

        const snapshot = this.host.cloneNode(true) as HTMLElement;
        snapshot.className = 'route-content route-outgoing';
        snapshot.setAttribute('aria-hidden', 'true');
        snapshot.inert = true;
        snapshot.querySelectorAll('router-outlet, script').forEach((node) => node.remove());
        snapshot.removeAttribute('id');
        snapshot.querySelectorAll('[id]').forEach((node) => node.removeAttribute('id'));
        this.snapshot = snapshot;
      } else if (event instanceof NavigationEnd) {
        this.currentUrl = event.urlAfterRedirects;
      } else if (
        event instanceof NavigationCancel ||
        event instanceof NavigationError ||
        event instanceof NavigationSkipped
      ) {
        this.clear();
      }
    });
  }

  activate() {
    if (!this.snapshot) return;
    // The router has committed the new page; keep its predecessor above it as it fades away.
    this.host.append(this.snapshot);
    this.cleanupTimer = setTimeout(() => this.clear(), 460);
  }

  private clear() {
    clearTimeout(this.cleanupTimer);
    this.snapshot?.remove();
    this.snapshot = undefined;
  }

  ngOnDestroy() {
    this.clear();
  }
}
