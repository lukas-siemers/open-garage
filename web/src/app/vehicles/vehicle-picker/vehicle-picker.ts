import { HttpErrorResponse } from '@angular/common/http';
import { Component, WritableSignal, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import { Observable, catchError, map, of, switchMap, tap } from 'rxjs';
import { ErrorMessage, toErrorMessage } from '../../shared/api-error';
import { SearchSelect, SelectOption } from '../../shared/search-select/search-select';
import { vehicleName } from '../vehicle-name';
import { NamedCount } from '../vehicle-problems.model';
import { VehicleService } from '../vehicle.service';

/**
 * Year -> make -> model pickers. Each list only offers what has complaints for the choices so
 * far. Picking the model opens the questionnaire at /diagnose/:year/:make/:model.
 */
@Component({
  selector: 'app-vehicle-picker',
  imports: [ReactiveFormsModule, SearchSelect],
  templateUrl: './vehicle-picker.html',
  styleUrl: './vehicle-picker.scss',
})
export class VehiclePicker {
  private readonly vehicles = inject(VehicleService);
  private readonly router = inject(Router);

  // Values are NHTSA's own spelling (upper case), so they match the database exactly.
  protected readonly form = new FormGroup({
    year: new FormControl<number | null>(null, Validators.required),
    make: new FormControl('', { nonNullable: true, validators: Validators.required }),
    model: new FormControl('', { nonNullable: true, validators: Validators.required }),
  });

  protected readonly years = signal<SelectOption[]>([]);
  protected readonly makes = signal<SelectOption[]>([]);
  protected readonly models = signal<SelectOption[]>([]);
  protected readonly loadingYears = signal(true);
  protected readonly loadingMakes = signal(false);
  protected readonly loadingModels = signal(false);
  protected readonly error = signal<ErrorMessage | null>(null);

  // Current choices as signals, so the template can lock the next picker until they're made.
  // Set by hand below, because clearing a field silently ({ emitEvent: false }) emits nothing.
  protected readonly year = signal<number | null>(null);
  protected readonly make = signal('');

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

    // Model chosen -> the vehicle is complete, go to the questionnaire.
    model.valueChanges.pipe(takeUntilDestroyed()).subscribe((m) => {
      if (m) this.go();
    });
  }

  protected go(): void {
    // Check the values themselves, not form.invalid: when a field's valueChanges fires, the
    // parent form hasn't re-validated yet, so form.invalid can still describe the old values.
    const { year, make, model } = this.form.getRawValue();
    if (year && make && model) {
      void this.router.navigate(['/diagnose', String(year), make, model]);
    }
  }

  private loadOptions(request: Observable<NamedCount[]>, loading: WritableSignal<boolean>): Observable<SelectOption[]> {
    loading.set(true);
    return request.pipe(
      map((items) => items.map((i) => ({ value: i.name, label: vehicleName(i.name), hint: count(i.complaints) }))),
      tap(() => loading.set(false)),
      catchError((err: HttpErrorResponse) => {
        loading.set(false);
        this.error.set(toErrorMessage(err));
        return of([]);
      }),
    );
  }
}

const complaintFormat = new Intl.NumberFormat('en-US');
const count = (n: number) => `${complaintFormat.format(n)} complaint${n === 1 ? '' : 's'}`;
