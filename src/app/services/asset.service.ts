import { HttpClient } from '@angular/common/http';
import { Injectable, inject, signal } from '@angular/core';
import { Observable, tap } from 'rxjs';
import { environment } from '../../environments/environment';
import { Asset, AssetDraft, GpsCoordinates } from '../interface';

@Injectable({ providedIn: 'root' })
export class AssetService {
  private readonly http = inject(HttpClient);
  private readonly assetUrl = `${environment.apiUrl}/asset/`;
  private readonly assetState = signal<Asset[]>([]);

  readonly assets = this.assetState.asReadonly();

  retrieveAssets(): Observable<Asset[]> {
    return this.http.get<Asset[]>(this.assetUrl).pipe(tap((assets) => this.assetState.set(assets)));
  }

  retrieveAssetsByCategory(categoryId: number): Observable<Asset[]> {
    return this.http.get<Asset[]>(`${this.assetUrl}category/${categoryId}`);
  }

  getByEquipmentCode(equipmentCode: string): Observable<Asset> {
    return this.http.get<Asset>(`${this.assetUrl}code/${encodeURIComponent(equipmentCode)}`);
  }

  get(id: number): Observable<Asset> {
    return this.http.get<Asset>(`${this.assetUrl}${id}`);
  }

  create(draft: AssetDraft): Observable<Asset> {
    return this.http
      .post<Asset>(this.assetUrl, draft)
      .pipe(tap((asset) => this.assetState.update((assets) => [asset, ...assets])));
  }

  update(id: number, draft: AssetDraft): Observable<Asset> {
    return this.http
      .put<Asset>(`${this.assetUrl}${id}`, draft)
      .pipe(
        tap((asset) =>
          this.assetState.update((assets) =>
            assets.map((current) => (current.id === id ? asset : current)),
          ),
        ),
      );
  }

  updateGps(id: number, coordinates: GpsCoordinates): Observable<Asset> {
    return this.http.put<Asset>(`${this.assetUrl}${id}`, coordinates).pipe(
      tap((asset) =>
        this.assetState.update((assets) =>
          assets.map((current) =>
            current.id === id
              ? { ...current, latitude: asset.latitude, longitude: asset.longitude }
              : current,
          ),
        ),
      ),
    );
  }

  delete(id: number): void {
    this.assetState.update((assets) => assets.filter((asset) => asset.id !== id));
  }
}
