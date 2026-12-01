import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { VehicleProblems } from './vehicle-problems.model';
import { VehicleService } from './vehicle.service';

describe('VehicleService', () => {
  let service: VehicleService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(VehicleService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('calls GET /api/vehicles/top-problems with the vehicle as query parameters', () => {
    const response: VehicleProblems = { make: 'FORD', model: 'F-150', year: 2015, totalComplaints: 0, problems: [] };
    let received: VehicleProblems | undefined;

    service.getTopProblems({ make: 'Ford', model: 'F-150', year: 2015 }).subscribe((r) => (received = r));

    const req = http.expectOne((r) => r.url === '/api/vehicles/top-problems');
    expect(req.request.method).toBe('GET');
    expect(req.request.params.get('make')).toBe('Ford');
    expect(req.request.params.get('model')).toBe('F-150');
    expect(req.request.params.get('year')).toBe('2015');

    req.flush(response);
    expect(received).toEqual(response);
  });

  it('loads models for a year and make', () => {
    service.getModels(2018, 'HONDA').subscribe();

    const req = http.expectOne((r) => r.url === '/api/vehicles/models');
    expect(req.request.params.get('year')).toBe('2018');
    expect(req.request.params.get('make')).toBe('HONDA');
    req.flush([]);
  });
});
