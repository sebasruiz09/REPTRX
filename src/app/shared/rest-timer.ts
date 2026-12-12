import { Component, OnDestroy, computed, signal } from '@angular/core';

@Component({
  selector: 'app-rest-timer',
  template: `
    <section class="rest-timer card" aria-labelledby="rest-timer-title">
      <div class="rest-timer-copy">
        <p class="eyebrow">ENTRE SERIES</p>
        <h2 id="rest-timer-title">Temporizador de descanso</h2>
        <p>Recupera el aire y vuelve cuando estés listo.</p>
      </div>

      <div class="rest-presets" aria-label="Duración del descanso">
        @for (duration of durations; track duration) {
          <button
            type="button"
            [class.selected]="selectedSeconds() === duration"
            [attr.aria-pressed]="selectedSeconds() === duration"
            (click)="selectDuration(duration)"
          >
            {{ presetLabel(duration) }}
          </button>
        }
      </div>

      <div class="rest-timer-controls">
        <div
          class="timer-display"
          [class.running]="running()"
          [class.complete]="completed()"
          [style.--timer-progress]="progress()"
          role="timer"
          [attr.aria-label]="accessibleTime()"
        >
          <div class="timer-numbers" aria-hidden="true">
            <strong>{{ timeParts().minutes }}</strong>
            <i>:</i>
            <strong>{{ timeParts().seconds }}</strong>
            <i>:</i>
            <strong>{{ timeParts().milliseconds }}</strong>
          </div>
          <div class="timer-labels" aria-hidden="true">
            <span>MIN</span><span>SEG</span><span>MIL</span>
          </div>
          <span class="timer-status" aria-live="polite">{{ statusText() }}</span>
        </div>

        <div class="timer-actions">
          <button type="button" class="primary" (click)="toggle()">
            {{ running() ? 'Pausar' : remainingMilliseconds() === 0 ? 'Repetir' : 'Iniciar' }}
          </button>
          <button type="button" (click)="reset()">Reiniciar</button>
        </div>
      </div>
    </section>
  `,
  styles: `
    :host {
      display: block;
      margin-bottom: 22px;
    }
    .rest-timer {
      display: flex;
      align-items: center;
      flex-direction: column;
      gap: 22px;
      overflow: hidden;
      background:
        radial-gradient(circle at 50% 62%, #6f4b9828 0%, transparent 38%),
        linear-gradient(120deg, #17151e, #121218);
      border-color: #3d3249;
      text-align: center;
    }
    .rest-timer-copy {
      max-width: 560px;
    }
    h2 {
      margin-bottom: 7px;
      font-size: 24px;
    }
    .rest-timer-copy > p:not(.eyebrow) {
      margin-bottom: 0;
      font-size: 15px;
    }
    .rest-presets {
      display: flex;
      flex-wrap: wrap;
      justify-content: center;
      gap: 8px;
    }
    .rest-presets button {
      min-width: 76px;
      min-height: 40px;
      padding: 8px 14px;
      color: #b9b2c2;
      font-variant-numeric: tabular-nums;
    }
    .rest-presets button.selected {
      border-color: #8d6fba;
      background: #302541;
      color: #e6d8ff;
      box-shadow: 0 0 0 1px #8d6fba33 inset;
    }
    .rest-timer-controls {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 18px;
      width: min(100%, 520px);
    }
    .timer-display {
      --timer-progress: 0%;
      position: relative;
      width: 100%;
      padding: 25px 30px 20px;
      overflow: hidden;
      border: 1px solid #3b3345;
      border-radius: 18px;
      background: #0e0e14;
      box-shadow: 0 12px 35px #0005;
    }
    .timer-display::after {
      content: '';
      position: absolute;
      inset: auto auto 0 0;
      width: var(--timer-progress);
      height: 3px;
      background: #b79aff;
      transition: width 80ms linear;
    }
    .timer-numbers {
      display: grid;
      grid-template-columns: 1fr auto 1fr auto 1fr;
      align-items: baseline;
      gap: clamp(5px, 2vw, 14px);
    }
    .timer-numbers strong {
      color: #f1ecf7;
      font-size: clamp(46px, 8vw, 76px);
      font-weight: 550;
      letter-spacing: -3px;
      font-variant-numeric: tabular-nums;
      line-height: 1;
    }
    .timer-numbers i {
      color: #766985;
      font-size: clamp(32px, 5vw, 50px);
      font-style: normal;
      font-weight: 300;
    }
    .timer-labels {
      display: grid;
      grid-template-columns: repeat(3, 1fr);
      gap: 36px;
      margin-top: 9px;
      color: #777080;
      font-size: 10px;
      letter-spacing: 1.8px;
    }
    .timer-status {
      display: block;
      margin-top: 15px;
      color: #9a91a5;
      font-size: 11px;
      letter-spacing: 1.4px;
      text-transform: uppercase;
    }
    .timer-display.running {
      border-color: #604b7a;
      box-shadow: 0 0 30px #9268c933;
    }
    .timer-display.complete {
      border-color: #43886d;
    }
    .timer-display.complete::after {
      background: #65d2a2;
    }
    .timer-display.complete strong {
      color: #8df0c5;
    }
    .timer-actions {
      display: flex;
      justify-content: center;
      gap: 10px;
      width: 100%;
    }
    .timer-actions button {
      min-width: 130px;
      min-height: 44px;
      padding: 9px 16px;
    }
    @media (max-width: 480px) {
      .rest-timer {
        gap: 18px;
      }
      .rest-presets {
        display: grid;
        grid-template-columns: repeat(2, 1fr);
        width: 100%;
      }
      .timer-display {
        padding: 22px 16px 18px;
      }
      .timer-numbers {
        gap: 5px;
      }
      .timer-numbers strong {
        font-size: clamp(39px, 13vw, 54px);
      }
      .timer-labels {
        gap: 20px;
      }
      .timer-actions button {
        flex: 1;
        min-width: 0;
      }
    }
  `,
})
export class RestTimer implements OnDestroy {
  readonly durations = [60, 90, 120, 180];
  readonly selectedSeconds = signal(90);
  readonly remainingMilliseconds = signal(90_000);
  readonly running = signal(false);
  readonly completed = computed(() => this.remainingMilliseconds() === 0);
  readonly timeParts = computed(() => {
    const remaining = this.remainingMilliseconds();
    return {
      minutes: String(Math.floor(remaining / 60_000)).padStart(2, '0'),
      seconds: String(Math.floor((remaining % 60_000) / 1000)).padStart(2, '0'),
      milliseconds: String(Math.floor((remaining % 1000) / 10)).padStart(2, '0'),
    };
  });
  readonly progress = computed(() => {
    const elapsed = 1 - this.remainingMilliseconds() / (this.selectedSeconds() * 1000);
    return `${Math.max(0, Math.min(100, elapsed * 100))}%`;
  });
  readonly statusText = computed(() => {
    if (this.completed()) return 'Listo';
    return this.running() ? 'Descansando' : 'Preparado';
  });

  private intervalId: ReturnType<typeof setInterval> | undefined;
  private deadline = 0;

  selectDuration(seconds: number) {
    this.stopInterval();
    this.selectedSeconds.set(seconds);
    this.remainingMilliseconds.set(seconds * 1000);
  }

  presetLabel(seconds: number) {
    return `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`;
  }

  accessibleTime() {
    const time = this.timeParts();
    return `${time.minutes} minutos, ${time.seconds} segundos, ${time.milliseconds} centésimas`;
  }

  toggle() {
    if (this.running()) {
      this.pause();
      return;
    }
    if (this.completed()) this.remainingMilliseconds.set(this.selectedSeconds() * 1000);
    this.deadline = Date.now() + this.remainingMilliseconds();
    this.running.set(true);
    this.intervalId = setInterval(() => this.updateRemaining(), 10);
  }

  reset() {
    this.stopInterval();
    this.remainingMilliseconds.set(this.selectedSeconds() * 1000);
  }

  ngOnDestroy() {
    this.stopInterval();
  }

  private pause() {
    this.updateRemaining();
    this.stopInterval();
  }

  private updateRemaining() {
    const remaining = Math.max(0, this.deadline - Date.now());
    this.remainingMilliseconds.set(remaining);
    if (remaining === 0) {
      this.stopInterval();
      if (typeof navigator !== 'undefined' && 'vibrate' in navigator) navigator.vibrate(200);
    }
  }

  private stopInterval() {
    if (this.intervalId !== undefined) clearInterval(this.intervalId);
    this.intervalId = undefined;
    this.running.set(false);
  }
}
