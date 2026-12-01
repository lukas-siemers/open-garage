import { DecimalPipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, computed, inject, input, linkedSignal, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { Params, Router, RouterLink } from '@angular/router';
import { EMPTY, Subject, catchError, debounceTime, distinctUntilChanged, finalize, switchMap, tap } from 'rxjs';
import { ErrorMessage, toErrorMessage } from '../../shared/api-error';
import { TextPart, highlight } from '../../shared/highlight';
import { componentLabel } from '../../vehicles/component-label';
import { vehicleName } from '../../vehicles/vehicle-name';
import { AnswerResult, DiagnosisRequest, DiagnosisResult, MatchedComplaint, QuestionResult } from '../diagnosis.model';
import { DiagnosisService } from '../diagnosis.service';

const PAGE_SIZE = 20;

interface RequestLog {
  url: string;
  status: number;
  ms: number;
}

/**
 * Step 2: the questionnaire, at /diagnose/:year/:make/:model.
 *
 * The answers live in the URL (?area=STEERING&answer=when.turning&q=clicking), so reloading,
 * Back and sharing a link all keep them. Flow: click an answer -> URL changes -> the inputs
 * below change -> `request` recomputes -> a new API call -> the page re-renders.
 */
@Component({
  selector: 'app-diagnose-page',
  imports: [DecimalPipe, RouterLink],
  templateUrl: './diagnose-page.html',
  styleUrl: './diagnose-page.scss',
})
export class DiagnosePage {
  private readonly diagnosis = inject(DiagnosisService);
  private readonly router = inject(Router);

  // Route parameters and query parameters, bound by withComponentInputBinding() in app.config.ts.
  readonly year = input.required<string>();
  readonly make = input.required<string>();
  readonly model = input.required<string>();
  readonly area = input<string>();
  readonly answer = input<string | string[]>(); // one ?answer= is a string, several are an array
  readonly q = input<string>();

  protected readonly take = signal(PAGE_SIZE);
  protected readonly answers = computed(() => {
    const a = this.answer();
    return a === undefined ? [] : Array.isArray(a) ? a : [a];
  });

  private readonly request = computed<DiagnosisRequest>(() => ({
    year: Number(this.year()),
    make: this.make(),
    model: this.model(),
    area: this.area() ?? null,
    answers: this.answers(),
    text: this.q() ?? '',
    take: this.take(),
  }));

  protected readonly result = signal<DiagnosisResult | null>(null);
  protected readonly loading = signal(true);
  protected readonly error = signal<ErrorMessage | null>(null);
  protected readonly lastRequest = signal<RequestLog | null>(null);

  /** The text box: follows the URL, but typing updates it right away (the URL catches up after a pause). */
  protected readonly textDraft = linkedSignal(() => this.q() ?? '');
  private readonly typed = new Subject<string>();

  /** Everything chosen so far, shown as removable chips above the results. */
  protected readonly chosen = computed(() =>
    (this.result()?.questions ?? []).flatMap((question) =>
      question.answers
        .filter((a) => a.selected)
        .map((a) => ({ question, answer: a, label: question.singleChoice ? componentLabel(a.label).area : a.label })),
    ),
  );

  protected readonly areaMax = computed(() =>
    Math.max(1, ...(this.result()?.questions.find((q) => q.singleChoice)?.answers.map((a) => a.count) ?? [])),
  );

  protected readonly name = vehicleName;
  protected readonly label = componentLabel;

  constructor() {
    // Every time the request changes, call the API. switchMap drops an older call that is
    // still running, so fast clicking never shows stale results.
    toObservable(this.request)
      .pipe(
        switchMap((request) => {
          this.loading.set(true);
          const started = performance.now();
          const url = `${DiagnosisService.url}?${DiagnosisService.params(request).toString()}`;
          const log = (status: number) => this.lastRequest.set({ url, status, ms: Math.round(performance.now() - started) });
          return this.diagnosis.diagnose(request).pipe(
            tap({
              next: (result) => {
                this.result.set(result);
                this.error.set(null);
                log(200);
              },
              error: (err: HttpErrorResponse) => {
                this.error.set(toErrorMessage(err));
                log(err.status);
              },
            }),
            catchError(() => EMPTY), // error already shown; keep listening for the next request
            finalize(() => this.loading.set(false)),
          );
        }),
        takeUntilDestroyed(),
      )
      .subscribe();

    // Free text: wait until typing pauses before searching.
    this.typed
      .pipe(debounceTime(350), distinctUntilChanged(), takeUntilDestroyed())
      .subscribe((text) => this.setQuery({ q: text.trim() || null }));
  }

  protected toggle(question: QuestionResult, answer: AnswerResult): void {
    if (question.singleChoice) {
      this.setQuery({ area: answer.selected ? null : answer.id });
      return;
    }
    const next = answer.selected ? this.answers().filter((id) => id !== answer.id) : [...this.answers(), answer.id];
    this.setQuery({ answer: next.length ? next : null });
  }

  protected onType(event: Event): void {
    const text = (event.target as HTMLInputElement).value;
    this.textDraft.set(text);
    this.typed.next(text);
  }

  protected clearText(): void {
    this.textDraft.set('');
    this.typed.next('');
  }

  protected startOver(): void {
    this.textDraft.set('');
    this.take.set(PAGE_SIZE);
    void this.router.navigate([], { queryParams: {}, replaceUrl: true });
  }

  protected showMore(): void {
    this.take.update((n) => n + PAGE_SIZE);
  }

  protected parts(complaint: MatchedComplaint): TextPart[] {
    return highlight(complaint.description, complaint.highlights);
  }

  /** Change the answers in the URL. replaceUrl: Back goes to the vehicle picker, not through every click. */
  private setQuery(params: Params): void {
    this.take.set(PAGE_SIZE);
    void this.router.navigate([], { queryParams: params, queryParamsHandling: 'merge', replaceUrl: true });
  }
}
