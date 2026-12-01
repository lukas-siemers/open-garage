import { Component, ElementRef, computed, forwardRef, input, signal, viewChild } from '@angular/core';
import { ControlValueAccessor, NG_VALUE_ACCESSOR } from '@angular/forms';

export type SelectValue = string | number;

export interface SelectOption {
  value: SelectValue;
  label: string;
  /** Shown on the right, e.g. a complaint count. */
  hint?: string;
}

/** Most options rendered at once; typing narrows the rest. Keeps long lists fast. */
const MAX_VISIBLE = 100;
let nextId = 0;

/**
 * A searchable dropdown (ARIA combobox): click to see all options, type to filter,
 * arrow keys + Enter to pick, Escape to close.
 *
 * Works with Angular forms like a native input: <app-search-select formControlName="make" />.
 * That's what the ControlValueAccessor methods at the bottom are for.
 */
@Component({
  selector: 'app-search-select',
  templateUrl: './search-select.html',
  styleUrl: './search-select.scss',
  providers: [{ provide: NG_VALUE_ACCESSOR, useExisting: forwardRef(() => SearchSelect), multi: true }],
  host: { '(focusout)': 'onFocusOut($event)' },
})
export class SearchSelect implements ControlValueAccessor {
  readonly options = input<SelectOption[]>([]);
  readonly placeholder = input('Search…');
  readonly loading = input(false);
  /** Blocks the field until an earlier choice is made (separate from the form's own disabled state). */
  readonly locked = input(false);
  /** id for the <input>, so a <label for="…"> can point at it. */
  readonly inputId = input(`search-select-${nextId}`);

  protected readonly listId = `search-select-list-${nextId++}`;
  protected readonly value = signal<SelectValue | null>(null);
  protected readonly query = signal('');
  protected readonly open = signal(false);
  protected readonly active = signal(0);
  private readonly formDisabled = signal(false);
  private readonly list = viewChild<ElementRef<HTMLElement>>('list');
  private readonly field = viewChild.required<ElementRef<HTMLInputElement>>('field');

  protected readonly disabled = computed(() => this.formDisabled() || this.locked());
  protected readonly selected = computed(() => this.options().find((o) => o.value === this.value()) ?? null);

  /** Options matching what was typed: "starts with" matches first, then "contains". */
  protected readonly filtered = computed(() => {
    const q = this.query().trim().toLowerCase();
    if (!q) return this.options().slice(0, MAX_VISIBLE);
    const starts: SelectOption[] = [];
    const contains: SelectOption[] = [];
    for (const o of this.options()) {
      const label = o.label.toLowerCase();
      if (label.startsWith(q)) starts.push(o);
      else if (label.includes(q)) contains.push(o);
    }
    return [...starts, ...contains].slice(0, MAX_VISIBLE);
  });

  /** While open the box holds what's typed; when closed it shows the chosen option. */
  protected readonly text = computed(() => {
    if (this.open()) return this.query();
    const v = this.value();
    return this.selected()?.label ?? (v === null || v === '' ? '' : String(v));
  });

  private onChange: (value: SelectValue | null) => void = () => {};
  private onTouched: () => void = () => {};

  protected openList(): void {
    if (this.disabled()) return;
    this.query.set('');
    this.open.set(true);
    const index = this.filtered().findIndex((o) => o.value === this.value());
    this.active.set(Math.max(index, 0));
    this.scrollActiveIntoView();
  }

  protected toggle(): void {
    if (this.open()) {
      this.open.set(false);
    } else {
      this.field().nativeElement.focus(); // focusing opens the list
    }
  }

  protected onInput(event: Event): void {
    this.query.set((event.target as HTMLInputElement).value);
    this.open.set(true);
    this.active.set(0);
  }

  protected onKeydown(event: KeyboardEvent): void {
    const count = this.filtered().length;
    switch (event.key) {
      case 'ArrowDown':
        event.preventDefault();
        if (!this.open()) return this.openList();
        this.active.set(Math.min(this.active() + 1, count - 1));
        this.scrollActiveIntoView();
        break;
      case 'ArrowUp':
        event.preventDefault();
        this.active.set(Math.max(this.active() - 1, 0));
        this.scrollActiveIntoView();
        break;
      case 'Enter':
        if (this.open()) {
          event.preventDefault(); // don't submit the surrounding form
          const option = this.filtered()[this.active()];
          if (option) this.choose(option);
        }
        break;
      case 'Escape':
        if (this.open()) {
          event.preventDefault();
          this.open.set(false);
        }
        break;
    }
  }

  protected choose(option: SelectOption): void {
    this.open.set(false);
    this.query.set('');
    if (option.value !== this.value()) {
      this.value.set(option.value);
      this.onChange(option.value);
    }
  }

  protected onFocusOut(event: FocusEvent): void {
    const host = (event.currentTarget as HTMLElement | null) ?? null;
    if (host?.contains(event.relatedTarget as Node | null)) return; // focus stayed inside
    // Typed an exact name and tabbed away? Treat it as picked.
    const typed = this.query().trim().toLowerCase();
    const exact = typed ? this.options().find((o) => o.label.toLowerCase() === typed) : undefined;
    if (exact) this.choose(exact);
    this.open.set(false);
    this.onTouched();
  }

  private scrollActiveIntoView(): void {
    queueMicrotask(() =>
      this.list()?.nativeElement.querySelector(`#${this.listId}-${this.active()}`)?.scrollIntoView({ block: 'nearest' }),
    );
  }

  // --- ControlValueAccessor: how Angular forms read and write this field ---

  writeValue(value: SelectValue | null): void {
    this.value.set(value);
  }

  registerOnChange(fn: (value: SelectValue | null) => void): void {
    this.onChange = fn;
  }

  registerOnTouched(fn: () => void): void {
    this.onTouched = fn;
  }

  setDisabledState(disabled: boolean): void {
    this.formDisabled.set(disabled);
  }
}
