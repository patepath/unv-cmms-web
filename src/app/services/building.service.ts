import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../environments/environment';
import { Building } from '../interface';

@Injectable({
  providedIn: 'root',
})
export class BuildingService {
  private readonly http = inject(HttpClient);

  get(): Observable<Building[]> {
    return this.http.get<Building[]>(`${environment.apiUrl}/building/`);
  }

  getByCode(code: string): Observable<Building> {
    return this.http.get<Building>(`${environment.apiUrl}/building/${encodeURIComponent(code)}`);
  }

  getById(id: number): Observable<Building> {
    return this.http.get<Building>(`${environment.apiUrl}/building/id/${id}`);
  }

  create(building: Pick<Building, 'code' | 'name'>): Observable<Building> {
    return this.http.post<Building>(`${environment.apiUrl}/building/`, building);
  }

  update(originalCode: string, building: Pick<Building, 'code' | 'name'>): Observable<Building> {
    return this.http.put<Building>(
      `${environment.apiUrl}/building/${encodeURIComponent(originalCode)}`,
      building,
    );
  }

  updateById(id: number, building: Pick<Building, 'code' | 'name'>): Observable<Building> {
    return this.http.put<Building>(`${environment.apiUrl}/building/id/${id}`, building);
  }

  delete(id: number): Observable<{ message: string }> {
    return this.http.delete<{ message: string }>(`${environment.apiUrl}/building/id/${id}`);
  }
}
