import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { environment } from '../../environments/environment';
import { BuildingService } from './building.service';

it('deletes a building by its stable ID', () => {
  TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
  const http = TestBed.inject(HttpTestingController);
  TestBed.inject(BuildingService).delete(42).subscribe();
  const request = http.expectOne(`${environment.apiUrl}/building/id/42`);
  expect(request.request.method).toBe('DELETE');
  request.flush({ message: 'deleted' });
  http.verify();
});

it('loads and updates a building by its stable ID', () => {
  TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
  const http = TestBed.inject(HttpTestingController);
  const service = TestBed.inject(BuildingService);

  service.getById(42).subscribe();
  const getRequest = http.expectOne(`${environment.apiUrl}/building/id/42`);
  expect(getRequest.request.method).toBe('GET');
  getRequest.flush({ id: 42, code: 'B1', name: 'Building', created_at: '' });

  service.updateById(42, { code: 'B2', name: 'Renamed' }).subscribe();
  const updateRequest = http.expectOne(`${environment.apiUrl}/building/id/42`);
  expect(updateRequest.request.method).toBe('PUT');
  expect(updateRequest.request.body).toEqual({ code: 'B2', name: 'Renamed' });
  updateRequest.flush({ id: 42, code: 'B2', name: 'Renamed', created_at: '' });
  http.verify();
});
