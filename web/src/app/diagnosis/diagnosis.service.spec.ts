import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { DiagnosisService } from './diagnosis.service';

describe('DiagnosisService', () => {
  it('sends the vehicle and every answer as query parameters', () => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    const service = TestBed.inject(DiagnosisService);
    const http = TestBed.inject(HttpTestingController);

    service
      .diagnose({ year: 2018, make: 'HONDA', model: 'CIVIC', area: 'STEERING', answers: ['when.turning', 'notice.light'], text: ' clicking ', take: 20 })
      .subscribe();

    const req = http.expectOne((r) => r.url === '/api/vehicles/diagnose');
    expect(req.request.params.get('area')).toBe('STEERING');
    expect(req.request.params.getAll('answer')).toEqual(['when.turning', 'notice.light']);
    expect(req.request.params.get('text')).toBe('clicking');
    req.flush({ totalComplaints: 0, matching: 0, questions: [], complaints: [] });
    http.verify();
  });
});
