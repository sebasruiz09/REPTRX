import { Component, computed, input, signal } from '@angular/core';

interface ChartPoint {
  x: number;
  y: number;
  value: number;
  label: string;
}

@Component({
  selector: 'app-chart',
  template: `
    @if (points().length) {
      <div class="chart-wrap" (pointerleave)="activeIndex.set(null)">
        <svg viewBox="0 0 600 190" role="img" [attr.aria-label]="label()">
          <defs>
            <linearGradient id="chartArea" x1="0" y1="0" x2="0" y2="1">
              <stop stop-color="#a987ed" stop-opacity=".28" />
              <stop offset="1" stop-color="#a987ed" stop-opacity="0" />
            </linearGradient>
          </defs>
          @for (line of gridLines; track line) {
            <line class="grid-line" x1="12" x2="588" [attr.y1]="line" [attr.y2]="line" />
          }
          @if (points().length > 1) {
            <polygon class="chart-area" [attr.points]="areaPoints()" />
            <polyline class="chart-line" [attr.points]="polylinePoints()" />
          }
          @for (point of points(); track $index; let i = $index) {
            <g
              class="chart-point"
              role="button"
              tabindex="0"
              [class.active]="activeIndex() === i"
              [attr.aria-label]="point.label + ': ' + point.value + ' ' + unit()"
              (pointerenter)="activeIndex.set(i)"
              (focus)="activeIndex.set(i)"
              (blur)="activeIndex.set(null)"
              (click)="toggle(i)"
              (keydown.enter)="toggle(i)"
              (keydown.space)="$event.preventDefault(); toggle(i)"
            >
              <circle class="point-hit" [attr.cx]="point.x" [attr.cy]="point.y" r="18" />
              <circle class="point-dot" [attr.cx]="point.x" [attr.cy]="point.y" r="5" />
              <title>{{ point.label }}: {{ point.value }} {{ unit() }}</title>
            </g>
          }
          @if (activePoint(); as point) {
            <g class="chart-tooltip" [attr.transform]="tooltipTransform(point)">
              <rect x="-65" y="-48" width="130" height="40" rx="9" />
              <text class="tooltip-value" x="0" y="-31" text-anchor="middle">{{ point.value }} {{ unit() }}</text>
              <text class="tooltip-date" x="0" y="-18" text-anchor="middle">{{ displayDate(point.label) }}</text>
            </g>
          }
        </svg>
        <p class="chart-hint">Toca o pasa sobre un punto para ver el registro.</p>
      </div>
    } @else {
      <p class="chart-empty">Sin datos para graficar.</p>
    }
  `,
  styles: `
    :host { display: block; margin-top: 18px; }
    .chart-wrap { position: relative; }
    svg { display: block; width: 100%; min-height: 190px; overflow: visible; }
    .grid-line { stroke: #332f3b; stroke-width: 1; stroke-dasharray: 4 6; }
    .chart-area { fill: url(#chartArea); }
    .chart-line { fill: none; stroke: #b594f2; stroke-width: 3; stroke-linecap: round; stroke-linejoin: round; }
    .chart-point { cursor: pointer; outline: none; }
    .point-hit { fill: transparent; }
    .point-dot { fill: #d7c4ff; stroke: #7555a7; stroke-width: 3; transition: transform .16s ease, fill .16s ease; transform-box: fill-box; transform-origin: center; }
    .chart-point:hover .point-dot, .chart-point.active .point-dot, .chart-point:focus-visible .point-dot { fill: #fff; transform: scale(1.45); }
    .chart-tooltip { pointer-events: none; filter: drop-shadow(0 7px 12px #0009); }
    .chart-tooltip rect { fill: #261e31; stroke: #8d6aba; stroke-width: 1; }
    .chart-tooltip text { fill: #f3ecff; font-family: inherit; }
    .tooltip-value { font-size: 14px; font-weight: 700; }
    .tooltip-date { fill: #bcb0ca !important; font-size: 11px; }
    .chart-hint, .chart-empty { margin: -2px 0 12px; color: #9991a6; font-size: 14px; text-align: center; }
    .chart-empty { padding: 55px 0; }
    @media (prefers-reduced-motion: reduce) { .point-dot { transition: none; } }
  `,
})
export class Chart {
  readonly values = input<number[]>([]);
  readonly labels = input<string[]>([]);
  readonly unit = input('');
  readonly label = input('Evolución');
  readonly activeIndex = signal<number | null>(null);
  readonly gridLines = [24, 70, 116, 162];

  readonly points = computed<ChartPoint[]>(() => {
    const values = this.values();
    if (!values.length) return [];
    const min = Math.min(...values);
    const max = Math.max(...values);
    const range = max - min || 1;
    return values.map((value, index) => ({
      x: values.length === 1 ? 300 : 18 + (index / (values.length - 1)) * 564,
      y: 158 - ((value - min) / range) * 124,
      value,
      label: this.labels()[index] ?? `Registro ${index + 1}`,
    }));
  });
  readonly polylinePoints = computed(() => this.points().map((point) => `${point.x},${point.y}`).join(' '));
  readonly areaPoints = computed(() => `18,166 ${this.polylinePoints()} 582,166`);
  readonly activePoint = computed(() => {
    const index = this.activeIndex();
    return index === null ? undefined : this.points()[index];
  });

  toggle(index: number) {
    this.activeIndex.update((current) => (current === index ? null : index));
  }

  tooltipTransform(point: ChartPoint) {
    const x = Math.min(520, Math.max(80, point.x));
    const y = Math.max(58, point.y);
    return `translate(${x} ${y})`;
  }

  displayDate(label: string) {
    const parsed = new Date(`${label}T00:00:00Z`);
    return Number.isNaN(parsed.getTime())
      ? label
      : new Intl.DateTimeFormat('es-CO', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'UTC' }).format(parsed);
  }
}
