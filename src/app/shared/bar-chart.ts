import { Component, computed, input, signal } from '@angular/core';

interface BarPoint {
  x: number;
  width: number;
  y: number;
  height: number;
  labelY: number;
  value: number;
  label: string;
}

@Component({
  selector: 'app-bar-chart',
  template: `
    <div class="bar-chart-wrap" (pointerleave)="activeIndex.set(null)">
      <svg viewBox="0 0 700 280" role="img" [attr.aria-label]="label()">
        @for (tick of ticks(); track tick.value) {
          <line class="grid-line" x1="20" x2="680" [attr.y1]="tick.y" [attr.y2]="tick.y" />
        }
        <line class="axis-line" x1="20" x2="680" y1="220" y2="220" />
        @for (bar of bars(); track $index; let index = $index) {
          <g
            class="bar-group"
            role="button"
            tabindex="0"
            [class.active]="activeIndex() === index"
            [attr.aria-label]="bar.label + ': ' + formatOneDecimal(bar.value) + ' kg'"
            (pointerenter)="activeIndex.set(index)"
            (focus)="activeIndex.set(index)"
            (blur)="activeIndex.set(null)"
            (click)="toggle(index)"
            (keydown.enter)="toggle(index)"
            (keydown.space)="$event.preventDefault(); toggle(index)"
          >
            <rect class="bar-hit" [attr.x]="bar.x - 10" y="24" [attr.width]="bar.width + 20" height="230" rx="12" />
            <rect class="bar" [attr.x]="bar.x" [attr.y]="bar.y" [attr.width]="bar.width" [attr.height]="bar.height" rx="9" />
            <text class="bar-value" [attr.x]="bar.x + bar.width / 2" [attr.y]="bar.labelY" text-anchor="middle">{{ formatOneDecimal(bar.value) }}</text>
            <text class="bar-label" [attr.x]="bar.x + bar.width / 2" y="248" text-anchor="middle">{{ bar.label }}</text>
            <title>{{ bar.label }}: {{ formatOneDecimal(bar.value) }} kg</title>
          </g>
        }
        @if (activeBar(); as bar) {
          <g class="bar-tooltip" [attr.transform]="tooltipTransform(bar)">
            <rect x="-74" y="-48" width="148" height="40" rx="10" />
            <text x="0" y="-22" text-anchor="middle">{{ formatOneDecimal(bar.value) }} kg</text>
          </g>
        }
      </svg>
      <p>Toca una barra para ver la carga exacta.</p>
    </div>
  `,
  styles: `
    :host { display: block; margin-top: 12px; }
    .bar-chart-wrap { position: relative; }
    svg { display: block; width: 100%; min-height: 250px; overflow: visible; }
    .grid-line { stroke: #332f3b; stroke-width: 1; stroke-dasharray: 4 6; }
    .axis-line { stroke: #51475c; stroke-width: 1.2; }
    .bar-label { fill: #aaa1b8; font-family: inherit; font-size: 14px; }
    .bar-label { fill: #c2b7ce; font-size: 15px; font-weight: 600; }
    .bar-value { fill: #e5d9f7; font-family: inherit; font-size: 15px; font-weight: 750; pointer-events: none; }
    .axis-title { fill: #cbb7e4; font-size: 15px; font-weight: 700; }
    .bar-group { cursor: pointer; outline: none; }
    .bar-hit { fill: transparent; }
    .bar { fill: #8d69bd; transition: fill .16s ease, filter .16s ease; }
    .bar-group:hover .bar, .bar-group.active .bar, .bar-group:focus-visible .bar { fill: #b392eb; filter: drop-shadow(0 0 9px #9d72d870); }
    .bar-tooltip { pointer-events: none; filter: drop-shadow(0 7px 12px #0009); }
    .bar-tooltip rect { fill: #261e31; stroke: #8d6aba; }
    .bar-tooltip text { fill: #f3ecff; font-family: inherit; font-size: 16px; font-weight: 750; }
    p { margin: -4px 0 0; color: #a79eaf; font-size: 14px; text-align: center; }
    @media (max-width: 500px) {
      svg { min-height: 220px; }
      .bar-label { font-size: 27px; font-weight: 700; }
      .bar-value { font-size: 25px; }
      .bar-tooltip text { font-size: 28px; }
    }
    @media (prefers-reduced-motion: reduce) { .bar { transition: none; } }
  `,
})
export class BarChart {
  readonly values = input<number[]>([]);
  readonly labels = input<string[]>([]);
  readonly label = input('Carga acumulada semanal en kg');
  readonly activeIndex = signal<number | null>(null);
  readonly axisMax = computed(() => this.niceMaximum(Math.max(0, ...this.values())));
  readonly ticks = computed(() =>
    [1, 0.75, 0.5, 0.25, 0].map((ratio) => ({
      value: this.axisMax() * ratio,
      y: 220 - ratio * 180,
    })),
  );
  readonly bars = computed<BarPoint[]>(() => {
    const values = this.values();
    const slot = 660 / Math.max(values.length, 1);
    const width = Math.min(120, slot * 0.52);
    return values.map((value, index) => {
      const height = (value / this.axisMax()) * 180;
      return {
        x: 20 + slot * index + (slot - width) / 2,
        width,
        y: 220 - height,
        height,
        labelY: Math.max(32, 210 - height),
        value,
        label: this.labels()[index] ?? `Semana ${index + 1}`,
      };
    });
  });
  readonly activeBar = computed(() => {
    const index = this.activeIndex();
    return index === null ? undefined : this.bars()[index];
  });

  toggle(index: number) {
    this.activeIndex.update((current) => (current === index ? null : index));
  }

  tooltipTransform(bar: BarPoint) {
    const x = Math.min(615, Math.max(135, bar.x + bar.width / 2));
    return `translate(${x} ${Math.max(80, bar.y)})`;
  }

  format(value: number) {
    return new Intl.NumberFormat('es-CO', { maximumFractionDigits: 0 }).format(value);
  }

  formatOneDecimal(value: number) {
    return new Intl.NumberFormat('es-CO', {
      minimumFractionDigits: 1,
      maximumFractionDigits: 1,
    }).format(value);
  }

  private niceMaximum(value: number) {
    if (value <= 0) return 100;
    const rawStep = value / 4;
    const power = 10 ** Math.floor(Math.log10(rawStep));
    const fraction = rawStep / power;
    const multiplier = fraction <= 1 ? 1 : fraction <= 2 ? 2 : fraction <= 5 ? 5 : 10;
    const step = multiplier * power;
    return Math.ceil(value / step) * step;
  }
}
