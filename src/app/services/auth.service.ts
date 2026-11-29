import { HttpClient, HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { Injectable, inject, signal } from '@angular/core';
import { Observable, Subscription, catchError, map, of, tap, throwError } from 'rxjs';
import { environment } from '../../environments/environment';
import { User } from './user.service';

const TOKEN_KEY = 'cmms-session-token';
const apiUrl = environment.apiUrl.replace(/\/+$/, '');

export const authInterceptor: HttpInterceptorFn = (request, next) => {
  const token = sessionStorage.getItem(TOKEN_KEY);
  if (token && (request.url === apiUrl || request.url.startsWith(`${apiUrl}/`))) {
    return next(request.clone({ setHeaders: { Authorization: `Bearer ${token}` } }));
  }
  return next(request);
};

@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly http = inject(HttpClient);
  private readonly user = signal<User | null>(null);
  private refreshRequest?: Subscription;
  readonly currentUser = this.user.asReadonly();
  readonly isLoading = signal(false);
  readonly error = signal('');
  readonly canRetry = signal(false);

  constructor() {
    if (sessionStorage.getItem(TOKEN_KEY)) this.refresh();
  }

  login(username: string, password: string): Observable<User> {
    this.refreshRequest?.unsubscribe();
    this.isLoading.set(false);
    return this.http.post<{ token: string; user: User }>(`${apiUrl}/auth/login`, { username, password }).pipe(
      tap(({ token, user }) => {
        sessionStorage.setItem(TOKEN_KEY, token);
        this.error.set('');
        this.canRetry.set(false);
        this.user.set(user);
      }),
      map(({ user }) => user),
    );
  }

  refresh(): void {
    this.refreshRequest?.unsubscribe();
    if (!sessionStorage.getItem(TOKEN_KEY)) {
      this.user.set(null);
      this.isLoading.set(false);
      return;
    }
    this.isLoading.set(true);
    this.error.set('');
    this.canRetry.set(false);
    this.refreshRequest = this.http.get<User>(`${apiUrl}/auth/me`).subscribe({
      next: (user) => {
        this.user.set(user);
        this.isLoading.set(false);
      },
      error: (error: HttpErrorResponse) => {
        this.user.set(null);
        if (error.status === 401) {
          sessionStorage.removeItem(TOKEN_KEY);
          this.error.set('เซสชันหมดอายุ กรุณาเข้าสู่ระบบอีกครั้ง');
        } else {
          this.error.set('ไม่สามารถตรวจสอบผู้ใช้งานได้ กรุณาลองอีกครั้ง');
          this.canRetry.set(true);
        }
        this.isLoading.set(false);
      },
    });
  }

  logout(): Observable<void> {
    this.refreshRequest?.unsubscribe();
    this.isLoading.set(false);
    return this.http.delete<void>(`${apiUrl}/auth/session`).pipe(
      catchError((error: HttpErrorResponse) =>
        error.status === 401 ? of(undefined) : throwError(() => error),
      ),
      tap(() => {
        sessionStorage.removeItem(TOKEN_KEY);
        this.user.set(null);
        this.error.set('');
        this.canRetry.set(false);
      }),
    );
  }
}
