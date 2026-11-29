import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../environments/environment';

export type UserRole = 'Administrator' | 'Technician';

export type User = {
  id: number;
  username: string;
  fullName: string;
  role: UserRole;
  isActive: boolean;
};

export type UserDraft = Omit<User, 'id'>;
export type NewUser = UserDraft & { password: string };

@Injectable({ providedIn: 'root' })
export class UserService {
  private readonly http = inject(HttpClient);
  private readonly url = `${environment.apiUrl}/user/`;

  get(): Observable<User[]> {
    return this.http.get<User[]>(this.url);
  }

  getById(id: number): Observable<User> {
    return this.http.get<User>(`${this.url}${id}`);
  }

  create(user: NewUser): Observable<User> {
    return this.http.post<User>(this.url, user);
  }

  update(id: number, user: UserDraft): Observable<User> {
    return this.http.put<User>(`${this.url}${id}`, user);
  }

  changePassword(id: number, password: string): Observable<{ message: string }> {
    return this.http.put<{ message: string }>(`${this.url}${id}/password`, { password });
  }
}
