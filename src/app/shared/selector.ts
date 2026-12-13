import {
  Component,
  afterRenderEffect,
  computed,
  ElementRef,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';

export interface SelectorOption {
  value: string;
  label: string;
  detail?: string;
  badge?: string;
}

@Component({
  selector: 'app-selector',
  template: `
    <button
      #trigger
      type="button"
      class="selector-trigger"
      [class.expanded]="open()"
      aria-haspopup="listbox"
      [attr.aria-expanded]="open()"
      [attr.aria-controls]="id() + '-list'"
      [attr.aria-label]="label() + ': ' + (current()?.label ?? placeholder())"
      [disabled]="!options().length"
      (click)="toggle()"
      (keydown)="triggerKey($event)"
    >
      <span class="selector-avatar" [class.mode-avatar]="kind() === 'mode'" aria-hidden="true">{{
        current()?.badge ?? '·'
      }}</span>
      <span class="selector-copy"
        ><small>{{ label() }}</small
        ><strong>{{ current()?.label ?? placeholder() }}</strong></span
      >
      <svg class="selector-chevron" viewBox="0 0 16 16" fill="none" aria-hidden="true">
        <path
          d="m4 6 4 4 4-4"
          stroke="currentColor"
          stroke-width="1.5"
          stroke-linecap="round"
          stroke-linejoin="round"
        />
      </svg>
    </button>
    @if (open()) {
      <div
        class="selector-panel"
        animate.enter="panel-enter"
        animate.leave="panel-leave"
        [class.mode-panel]="kind() === 'mode'"
        [class.align-left]="alignLeft()"
      >
        <p class="selector-heading">{{ label() }}</p>
        <div
          #list
          class="selector-list"
          role="listbox"
          tabindex="0"
          [id]="id() + '-list'"
          [attr.aria-label]="label()"
          [attr.aria-activedescendant]="id() + '-option-' + active()"
          (keydown)="listKey($event)"
        >
          @for (option of options(); track option.value; let i = $index) {
            <div
              class="selector-option"
              role="option"
              [id]="id() + '-option-' + i"
              [attr.aria-selected]="option.value === value()"
              [class.highlighted]="active() === i"
              (pointermove)="active.set(i)"
              (click)="choose(i)"
            >
              <span class="selector-avatar" aria-hidden="true">{{ option.badge ?? '·' }}</span>
              <span class="selector-copy"
                ><strong>{{ option.label }}</strong>
                @if (option.detail) {
                  <small>{{ option.detail }}</small>
                }
              </span>
              @if (option.value === value()) {
                <span class="selector-check" aria-hidden="true">✓</span>
              }
            </div>
          }
        </div>
        @if (kind() === 'profile' && current()) {
          <button type="button" class="selector-account" (click)="openAccount()">
            <span class="selector-avatar" aria-hidden="true">{{ current()?.badge ?? '·' }}</span>
            <span class="selector-copy">
              <small>Perfil seleccionado</small>
              <strong>Ir a cuenta</strong>
            </span>
            <span class="selector-account-arrow" aria-hidden="true">→</span>
          </button>
        }
      </div>
    }
  `,
  styleUrl: './selector.css',
  host: {
    '(document:pointerdown)': 'outside($event)',
    '(document:focusin)': 'focusOutside($event)',
  },
})
export class Selector {
  id = input.required<string>();
  label = input.required<string>();
  options = input<SelectorOption[]>([]);
  value = input('');
  placeholder = input('Sin perfiles');
  kind = input<'profile' | 'mode'>('profile');
  valueChange = output<string>();
  accountRequested = output<void>();
  open = signal(false);
  active = signal(0);
  alignLeft = signal(false);
  current = computed(() => this.options().find((o) => o.value === this.value()));
  private host = inject(ElementRef<HTMLElement>);
  private trigger = viewChild<ElementRef<HTMLButtonElement>>('trigger');
  private list = viewChild<ElementRef<HTMLDivElement>>('list');
  private search = '';
  private lastKey = 0;
  constructor() {
    afterRenderEffect(() => {
      if (this.open()) this.list()?.nativeElement.focus();
    });
  }
  toggle() {
    if (this.open()) this.close();
    else this.show();
  }
  show(edge?: 'first' | 'last') {
    if (!this.options().length) return;
    const bounds = this.trigger()?.nativeElement.getBoundingClientRect();
    this.alignLeft.set(Boolean(bounds && bounds.left + 270 <= window.innerWidth - 18));
    this.active.set(
      edge === 'first'
        ? 0
        : edge === 'last'
          ? this.options().length - 1
          : Math.max(
              0,
              this.options().findIndex((o) => o.value === this.value()),
            ),
    );
    this.open.set(true);
    this.search = '';
  }
  close(restore = false) {
    this.open.set(false);
    if (restore) this.trigger()?.nativeElement.focus();
  }
  choose(index: number) {
    const option = this.options()[index];
    if (option) this.valueChange.emit(option.value);
    this.close(true);
  }
  openAccount() {
    this.accountRequested.emit();
    this.close();
  }
  triggerKey(event: KeyboardEvent) {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      this.show(event.key === 'ArrowUp' ? 'last' : undefined);
    }
    if (event.key === 'Escape') this.close();
  }
  listKey(event: KeyboardEvent) {
    const count = this.options().length;
    switch (event.key) {
      case 'Escape':
        event.preventDefault();
        event.stopPropagation();
        this.close(true);
        return;
      case 'Tab':
        this.close(true);
        return;
      case 'Enter':
      case ' ':
        event.preventDefault();
        this.choose(this.active());
        return;
      case 'ArrowDown':
        event.preventDefault();
        this.active.set((this.active() + 1) % count);
        return;
      case 'ArrowUp':
        event.preventDefault();
        this.active.set((this.active() + count - 1) % count);
        return;
      case 'Home':
        event.preventDefault();
        this.active.set(0);
        return;
      case 'End':
        event.preventDefault();
        this.active.set(count - 1);
        return;
    }
    if (event.key.length === 1 && !event.ctrlKey && !event.metaKey && !event.altKey) {
      event.preventDefault();
      const now = Date.now();
      this.search =
        (now - this.lastKey > 600 ? '' : this.search) + event.key.toLocaleLowerCase('es');
      this.lastKey = now;
      const index = this.options().findIndex((o) =>
        o.label.toLocaleLowerCase('es').startsWith(this.search),
      );
      if (index >= 0) this.active.set(index);
    }
  }
  outside(event: PointerEvent) {
    if (!this.host.nativeElement.contains(event.target as Node)) this.close();
  }
  focusOutside(event: FocusEvent) {
    if (!this.host.nativeElement.contains(event.target as Node)) this.close();
  }
}
