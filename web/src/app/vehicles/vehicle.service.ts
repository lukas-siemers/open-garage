import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { VehicleProblems, VehicleQuery } from './vehicle-problems.model';

/**
 * Talks to the .NET API. The URL is relative ("/api/..."), so:
 *  - in development, `ng serve` forwards it to http://localhost:5064 (proxy.conf.json)
 *  - in production, Caddy forwards it to the API container (Caddyfile)
 */
@Injectable({ providedIn: 'root' })
export class VehicleService {
  private readonly http = inject(HttpClient);

  static readonly topProblemsUrl = '/api/vehicles/top-problems';

  getTopProblems(query: VehicleQuery): Observable<VehicleProblems> {
    const params = new HttpParams()
      .set('make', query.make)
      .set('model', query.model)
      .set('year', query.year);

    return this.http.get<VehicleProblems>(VehicleService.topProblemsUrl, { params });
  }
}
