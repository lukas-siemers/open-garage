import { DecimalPipe, PercentPipe, TitleCasePipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, computed, inject, signal } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Subscription } from 'rxjs';
import { componentLabel } from '../component-label';
import { VehicleProblems, VehicleQuery } from '../vehicle-problems.model';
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
  imports: [ReactiveFormsModule, DecimalPipe, PercentPipe, TitleCasePipe],
  templateUrl: './top-problems.html',
  styleUrl: './top-problems.scss',
})
export class TopProblems {
  private readonly vehicles = inject(VehicleService);
  private inFlight?: Subscription;

  protected readonly form = inject(NonNullableFormBuilder).group({
    make: ['', Validators.required],
    model: ['', Validators.required],
    year: [2018, [Validators.required, Validators.min(1900), Validators.max(2100)]],
  });

  protected readonly examples: VehicleQuery[] = [
    { make: 'Honda', model: 'Civic', year: 2018 },
    { make: 'Ford', model: 'F-150', year: 2015 },
    { make: 'Toyota', model: 'Camry', year: 2012 },
  ];

  protected readonly loading = signal(false);
  protected readonly result = signal<VehicleProblems | null>(null);
  protected readonly error = signal<ErrorMessage | null>(null);
  protected readonly lastRequest = signal<RequestLog | null>(null);

  /** The top problem's count; every bar is drawn relative to it. */
  protected readonly maxCount = computed(() => this.result()?.problems[0]?.complaints ?? 0);

  protected readonly label = componentLabel;

  protected useExample(example: VehicleQuery): void {
    this.form.setValue(example);
    this.search();
  }

  protected search(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    const query = this.form.getRawValue();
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
