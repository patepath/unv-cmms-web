import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { environment } from '../../environments/environment';
import { AssetService } from './asset.service';

describe('AssetService GPS update', () => {
  it('sends only coordinates and retains cached asset relationships', () => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    const http = TestBed.inject(HttpTestingController);
    const service = TestBed.inject(AssetService);
    const asset = {
      id: 1,
      equipment_code: 'A1',
      buildings: [{ id: 4, name: 'Building' }],
      category: { name: 'Pump' },
      latitude: null,
      longitude: null,
    };
    service.retrieveAssets().subscribe();
    http.expectOne(`${environment.apiUrl}/asset/`).flush([asset]);

    service.updateGps(1, { latitude: 0, longitude: 100 }).subscribe();
    const request = http.expectOne(`${environment.apiUrl}/asset/1`);
    expect(request.request.method).toBe('PUT');
    expect(request.request.body).toEqual({ latitude: 0, longitude: 100 });
    request.flush({ id: 1, latitude: 0, longitude: 100 });
    expect(service.assets()).toEqual([{ ...asset, latitude: 0, longitude: 100 }]);
    http.verify();
  });
});
