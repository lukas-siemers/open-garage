import { HttpErrorResponse } from '@angular/common/http';

export interface ErrorMessage {
  title: string;
  detail: string;
}

/** The API returns RFC 9457 "problem details" JSON for errors; show its title and detail. */
export function toErrorMessage(err: HttpErrorResponse): ErrorMessage {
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
