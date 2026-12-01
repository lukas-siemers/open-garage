import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { DiagnosisRequest, DiagnosisResult } from './diagnosis.model';

@Injectable({ providedIn: 'root' })
export class DiagnosisService {
  private readonly http = inject(HttpClient);

  static readonly url = '/api/vehicles/diagnose';

  /** GET /api/vehicles/diagnose?year=…&make=…&model=…&area=…&answer=…&answer=…&text=…&take=… */
  diagnose(request: DiagnosisRequest): Observable<DiagnosisResult> {
    return this.http.get<DiagnosisResult>(DiagnosisService.url, { params: DiagnosisService.params(request) });
  }

  static params(r: DiagnosisRequest): HttpParams {
    let params = new HttpParams().set('year', r.year).set('make', r.make).set('model', r.model).set('take', r.take);
    if (r.area) params = params.set('area', r.area);
    for (const answer of r.answers) params = params.append('answer', answer); // repeated key = list
    if (r.text.trim()) params = params.set('text', r.text.trim());
    return params;
  }
}
