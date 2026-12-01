import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { NamedCount, VehicleProblems, VehicleQuery, YearCount } from './vehicle-problems.model';

/**
 * Talks to the .NET API. The URL is relative ("/api/..."), so:
 *  - in development, `ng serve` forwards it to http://localhost:5064 (proxy.conf.json)
 *  - in production, Caddy forwards it to the API container (Caddyfile)
 */
@Injectable({ providedIn: 'root' })
export class VehicleService {
  private readonly http = inject(HttpClient);

  static readonly topProblemsUrl = '/api/vehicles/top-problems';

  // The pickers: year -> make -> model. Each list only has entries with complaints.

  getYears(): Observable<YearCount[]> {
    return this.http.get<YearCount[]>('/api/vehicles/years');
  }

  getMakes(year: number): Observable<NamedCount[]> {
    return this.http.get<NamedCount[]>('/api/vehicles/makes', { params: { year } });
  }

  getModels(year: number, make: string): Observable<NamedCount[]> {
    return this.http.get<NamedCount[]>('/api/vehicles/models', { params: { year, make } });
  }

  getTopProblems(query: VehicleQuery): Observable<VehicleProblems> {
    const params = new HttpParams()
      .set('make', query.make)
      .set('model', query.model)
      .set('year', query.year);

    return this.http.get<VehicleProblems>(VehicleService.topProblemsUrl, { params });
  }
}
