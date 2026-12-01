import { DecimalPipe, PercentPipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, WritableSignal, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { Observable, Subscription, catchError, of, switchMap, tap } from 'rxjs';
import { SearchSelect, SelectOption } from '../../shared/search-select/search-select';
import { componentLabel } from '../component-label';
import { vehicleName } from '../vehicle-name';
import { NamedCount, VehicleProblems, VehicleQuery } from '../vehicle-problems.model';
import { VehicleService } from '../vehicle.service';

/** What the "Request details" panel shows, so you can watch each round trip. */
interface RequestLog {
  url: string;
  status: number;
  ms: number;
}

interface ErrorMessage {
  title: string;
  detail: string;
}

@Component({
  selector: 'app-top-problems',
  imports: [ReactiveFormsModule, DecimalPipe, PercentPipe, SearchSelect],
  templateUrl: './top-problems.html',
  styleUrl: './top-problems.scss',
})
export class TopProblems {
  private readonly vehicles = inject(VehicleService);
  private inFlight?: Subscription;

  // The vehicle is picked in this order: year -> make -> model.
  // Values are NHTSA's own spelling (upper case), so they match the database exactly.
  protected readonly form = new FormGroup({
    year: new FormControl<number | null>(null, Validators.required),
    make: new FormControl('', { nonNullable: true, validators: Validators.required }),
    model: new FormControl('', { nonNullable: true, validators: Validators.required }),
  });

  protected readonly examples: VehicleQuery[] = [
    { year: 2018, make: 'HONDA', model: 'CIVIC' },
    { year: 2015, make: 'FORD', model: 'F-150' },
    { year: 2012, make: 'TOYOTA', model: 'CAMRY' },
  ];

  // Options for each picker, loaded from the API as earlier choices are made.
  protected readonly years = signal<SelectOption[]>([]);
  protected readonly makes = signal<SelectOption[]>([]);
  protected readonly models = signal<SelectOption[]>([]);
  protected readonly loadingYears = signal(true);
  protected readonly loadingMakes = signal(false);
  protected readonly loadingModels = signal(false);

  // Current choices as signals, so the template can lock the next picker until they're made.
  // Set by hand below, because clearing a field silently ({ emitEvent: false }) emits nothing.
  protected readonly year = signal<number | null>(null);
  protected readonly make = signal('');

  protected readonly name = vehicleName;

  protected readonly loading = signal(false);
  protected readonly result = signal<VehicleProblems | null>(null);
  protected readonly error = signal<ErrorMessage | null>(null);
  protected readonly lastRequest = signal<RequestLog | null>(null);

  /** The top problem's count; every bar is drawn relative to it. */
  protected readonly maxCount = computed(() => this.result()?.problems[0]?.complaints ?? 0);

  protected readonly label = componentLabel;

  constructor() {
    this.vehicles.getYears().subscribe({
      next: (years) => {
        this.years.set(years.map((y) => ({ value: y.year, label: String(y.year), hint: count(y.complaints) })));
        this.loadingYears.set(false);
      },
      error: (err: HttpErrorResponse) => {
        this.loadingYears.set(false);
        this.error.set(toErrorMessage(err));
      },
    });

    // Year chosen -> clear make and model, load the makes for that year.
    // switchMap cancels an older request if the year changes again before it answers.
    const { year, make, model } = this.form.controls;
    year.valueChanges
      .pipe(
        tap((y) => {
          this.year.set(y);
          this.make.set('');
          make.setValue('', { emitEvent: false });
          model.setValue('', { emitEvent: false });
          this.models.set([]);
        }),
        switchMap((y) => (y ? this.loadOptions(this.vehicles.getMakes(y), this.loadingMakes) : of([]))),
        takeUntilDestroyed(),
      )
      .subscribe((options) => this.makes.set(options));

    // Make chosen -> clear model, load the models of that make in that year.
    make.valueChanges
      .pipe(
        tap((m) => {
          this.make.set(m);
          model.setValue('', { emitEvent: false });
        }),
        switchMap((m) => {
          const y = year.value;
          return y && m ? this.loadOptions(this.vehicles.getModels(y, m), this.loadingModels) : of([]);
        }),
        takeUntilDestroyed(),
      )
      .subscribe((options) => this.models.set(options));

    // Model chosen -> the vehicle is complete, so search right away.
    model.valueChanges.pipe(takeUntilDestroyed()).subscribe((m) => {
      if (m) this.search();
    });
  }

  /** Picking an example fills year, make and model in that order, which triggers the search. */
  protected useExample(example: VehicleQuery): void {
    this.form.setValue({ year: example.year, make: example.make, model: example.model });
  }

  private loadOptions(request: Observable<NamedCount[]>, loading: WritableSignal<boolean>) {
    loading.set(true);
    return request.pipe(
      switchMap((items) => {
        loading.set(false);
        return of(items.map((i) => ({ value: i.name, label: vehicleName(i.name), hint: count(i.complaints) })));
      }),
      catchError((err: HttpErrorResponse) => {
        loading.set(false);
        this.error.set(toErrorMessage(err));
        return of([]);
      }),
    );
  }

  protected search(): void {
    // Check the values themselves, not form.invalid: when a field's valueChanges fires, the
    // parent form hasn't re-validated yet, so form.invalid can still describe the old values.
    const { year, make, model } = this.form.getRawValue();
    if (!year || !make || !model) return;
    const query: VehicleQuery = { year, make, model };
    const started = performance.now();
    const url = `${VehicleService.topProblemsUrl}?make=${encodeURIComponent(query.make)}&model=${encodeURIComponent(query.model)}&year=${query.year}`;

    this.inFlight?.unsubscribe(); // a new search cancels the previous one
    this.loading.set(true);
    this.error.set(null);

    this.inFlight = this.vehicles.getTopProblems(query).subscribe({
      next: (result) => {
        this.result.set(result);
        this.loading.set(false);
        this.lastRequest.set({ url, status: 200, ms: Math.round(performance.now() - started) });
      },
      error: (err: HttpErrorResponse) => {
        this.result.set(null);
        this.error.set(toErrorMessage(err));
        this.loading.set(false);
        this.lastRequest.set({ url, status: err.status, ms: Math.round(performance.now() - started) });
      },
    });
  }
}

const complaintFormat = new Intl.NumberFormat('en-US');
const count = (n: number) => `${complaintFormat.format(n)} complaint${n === 1 ? '' : 's'}`;

/** The API returns RFC 9457 "problem details" JSON for errors; show its title and detail. */
function toErrorMessage(err: HttpErrorResponse): ErrorMessage {
  if (err.status === 0) {
    return {
      title: 'Cannot reach the API',
      detail: 'Is it running? Start it with: dotnet run --project src/OpenGarage.Api',
    };
  }

  const problem = err.error as { title?: string; detail?: string; errors?: Record<string, string[]> } | null;
  const fieldErrors = problem?.errors ? Object.values(problem.errors).flat().join(' ') : '';

  return {
    title: problem?.title ?? `Request failed (${err.status})`,
    detail: problem?.detail ?? (fieldErrors || err.message),
  };
}
