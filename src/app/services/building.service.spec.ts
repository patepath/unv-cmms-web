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
