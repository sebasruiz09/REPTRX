import { Component, ElementRef, afterRenderEffect, input, output, viewChild } from '@angular/core';

export type BodyMapView = 'front' | 'back';
export type BodyMapMode = 'measurements' | 'workout';

export interface BodyMapSelection {
  muscle: string;
  measure: string;
  label: string;
  color: string;
}

const mapStyles = `
  :host { display: block; width: 100%; }
  svg { display: block; width: 100%; height: auto; max-height: 610px; margin: auto; overflow: visible; }
  [data-muscle] { transition: filter .18s ease, opacity .18s ease; }
  [data-muscle].selectable { cursor: pointer; }
  [data-muscle].selectable:hover,
  [data-muscle].selectable:focus-visible,
  [data-muscle].active { filter: brightness(1.25) drop-shadow(0 0 7px currentColor); outline: none; }
  @media (prefers-reduced-motion: reduce) { [data-muscle] { transition: none; } }
`;

const measureLabels: Record<string, string> = {
  hombro: 'Hombros',
  pecho: 'Pecho',
  brazo: 'Brazo',
  antebrazo: 'Antebrazo',
  abdomen: 'Abdomen',
  gluteo: 'Glúteo',
  pierna: 'Pierna',
  pantorrilla: 'Pantorrilla',
};

@Component({
  selector: 'app-body-map-front',
  templateUrl: './body-map-front.svg',
  styles: mapStyles,
})
export class BodyMapFront {}

@Component({
  selector: 'app-body-map-back',
  templateUrl: './body-map-back.svg',
  styles: mapStyles,
})
export class BodyMapBack {}

@Component({
  selector: 'app-body-map',
  imports: [BodyMapFront, BodyMapBack],
  template: `
    <div
      #surface
      class="body-map-surface"
      [class.compact]="compact()"
      (click)="activate($event)"
      (keydown)="keyActivate($event)"
    >
      @if (view() === 'front') {
        <app-body-map-front />
      } @else {
        <app-body-map-back />
      }
    </div>
  `,
  styles: `
    :host { display: block; min-width: 0; }
    .body-map-surface { width: min(100%, 390px); margin: auto; }
    .body-map-surface.compact { width: min(100%, 285px); }
  `,
})
export class BodyMap {
  readonly view = input<BodyMapView>('front');
  readonly mode = input<BodyMapMode>('measurements');
  readonly selectedMuscle = input<string | null>(null);
  readonly highlightedMuscles = input<string[]>([]);
  readonly compact = input(false);
  readonly muscleSelect = output<BodyMapSelection>();
  readonly availableMusclesChange = output<string[]>();
  private readonly surface = viewChild<ElementRef<HTMLDivElement>>('surface');
  private previousAvailable = '';
  private appliedVariables = new Set<string>();

  constructor() {
    afterRenderEffect(() => {
      this.view();
      this.mode();
      this.selectedMuscle();
      this.highlightedMuscles();
      this.decorate();
    });
  }

  activate(event: Event) {
    this.selectFrom(event.target);
  }

  keyActivate(event: KeyboardEvent) {
    if (event.key !== 'Enter' && event.key !== ' ') return;
    if (this.selectFrom(event.target)) event.preventDefault();
  }

  private selectFrom(target: EventTarget | null) {
    if (this.mode() !== 'measurements' || !(target instanceof Element)) return false;
    const group = target.closest<SVGGElement>('[data-muscle][data-measure]');
    if (!group || !this.surface()?.nativeElement.contains(group)) return false;
    this.muscleSelect.emit({
      muscle: group.dataset['muscle']!,
      measure: group.dataset['measure']!,
      color: group.dataset['color'] ?? '#b79aff',
      label: group.querySelector('title')?.textContent?.trim() || group.dataset['muscle']!,
    });
    return true;
  }

  private decorate() {
    const host = this.surface()?.nativeElement;
    const svg = host?.querySelector<SVGSVGElement>('svg');
    if (!svg) return;
    for (const variable of this.appliedVariables) svg.style.removeProperty(variable);
    this.appliedVariables.clear();

    const groups = [...svg.querySelectorAll<SVGGElement>('[data-muscle]')];
    const active = new Set(this.highlightedMuscles());
    if (this.selectedMuscle()) active.add(this.selectedMuscle()!);
    for (const group of groups) {
      const muscle = group.dataset['muscle']!;
      const selectable = this.mode() === 'measurements' && Boolean(group.dataset['measure']);
      const label = group.querySelector('title')?.textContent?.trim() || muscle;
      const accessibleLabel = group.dataset['measure']
        ? measureLabels[group.dataset['measure']] ?? label
        : label;
      group.classList.toggle('selectable', selectable);
      group.classList.toggle('active', active.has(muscle));
      if (selectable) {
        group.setAttribute('role', 'button');
        group.setAttribute('tabindex', '0');
        group.setAttribute('aria-label', accessibleLabel);
        group.setAttribute('aria-pressed', String(this.selectedMuscle() === muscle));
      } else {
        group.removeAttribute('role');
        group.removeAttribute('tabindex');
        group.removeAttribute('aria-label');
        group.removeAttribute('aria-pressed');
      }
      if (active.has(muscle)) {
        group.style.color = group.dataset['color'] ?? '#b79aff';
        const variable = `--reptrx-${muscle}`;
        svg.style.setProperty(variable, group.dataset['color'] ?? '#b79aff');
        this.appliedVariables.add(variable);
      } else {
        group.style.removeProperty('color');
      }
    }

    const available = [...new Set(groups.map((group) => group.dataset['muscle']!))];
    const signature = available.join('|');
    if (signature !== this.previousAvailable) {
      this.previousAvailable = signature;
      queueMicrotask(() => this.availableMusclesChange.emit(available));
    }
  }
}
