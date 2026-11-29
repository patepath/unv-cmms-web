import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { environment } from '../../environments/environment';
import { AuthService, authInterceptor } from './auth.service';
import { User } from './user.service';
import { HttpClient } from '@angular/common/http';

describe('AuthService', () => {
  const admin: User = { id: 1, username: 'admin', fullName: 'Admin', role: 'Administrator', isActive: true };
  const token = 'x'.repeat(43);
  const api = environment.apiUrl.replace(/\/+$/, '');

  beforeEach(() => {
    sessionStorage.removeItem('cmms-session-token');
    TestBed.configureTestingModule({
      providers: [provideHttpClient(withInterceptors([authInterceptor])), provideHttpClientTesting()],
    });
  });

  afterEach(() => {
    TestBed.inject(HttpTestingController).verify();
    sessionStorage.removeItem('cmms-session-token');
  });

  it('authenticates, sends the token only to the API, and revokes it on logout', () => {
    const auth = TestBed.inject(AuthService);
    const http = TestBed.inject(HttpTestingController);
    auth.login('admin', 'password').subscribe();
    const login = http.expectOne(`${api}/auth/login`);
    expect(login.request.body).toEqual({ username: 'admin', password: 'password' });
    login.flush({ token, user: admin });
    expect(auth.currentUser()).toEqual(admin);
    TestBed.inject(HttpClient).get(`${api}/user/`).subscribe();
    const users = http.expectOne(`${api}/user/`);
    expect(users.request.headers.get('Authorization')).toBe(`Bearer ${token}`);
    users.flush([]);
    TestBed.inject(HttpClient).get(`${api}.other.example/user/`).subscribe();
    const external = http.expectOne(`${api}.other.example/user/`);
    expect(external.request.headers.has('Authorization')).toBe(false);
    external.flush([]);
    auth.logout().subscribe();
    const logout = http.expectOne(`${api}/auth/session`);
    expect(logout.request.method).toBe('DELETE');
    expect(logout.request.headers.get('Authorization')).toBe(`Bearer ${token}`);
    logout.flush(null);
    expect(auth.currentUser()).toBeNull();
    expect(sessionStorage.getItem('cmms-session-token')).toBeNull();
  });

  it('revalidates stored sessions and removes expired ones', () => {
    sessionStorage.setItem('cmms-session-token', token);
    const auth = TestBed.inject(AuthService);
    const http = TestBed.inject(HttpTestingController);
    expect(auth.isLoading()).toBe(true);
    http.expectOne(`${api}/auth/me`).flush({ error: 'expired' }, { status: 401, statusText: 'Unauthorized' });
    expect(auth.currentUser()).toBeNull();
    expect(auth.error()).toContain('เซสชันหมดอายุ');
    expect(sessionStorage.getItem('cmms-session-token')).toBeNull();
  });

  it('keeps network failures visible and permits retrying session validation', () => {
    sessionStorage.setItem('cmms-session-token', token);
    const auth = TestBed.inject(AuthService);
    const http = TestBed.inject(HttpTestingController);
    http.expectOne(`${api}/auth/me`).flush('offline', { status: 500, statusText: 'Error' });
    expect(auth.currentUser()).toBeNull();
    expect(auth.canRetry()).toBe(true);
    auth.refresh();
    http.expectOne(`${api}/auth/me`).flush(admin);
    expect(auth.currentUser()).toEqual(admin);
    expect(auth.error()).toBe('');
  });

  it('cancels a stale session refresh before signing in as another user', () => {
    sessionStorage.setItem('cmms-session-token', token);
    const auth = TestBed.inject(AuthService);
    const http = TestBed.inject(HttpTestingController);
    const refresh = http.expectOne(`${api}/auth/me`);
    auth.login('admin', 'password').subscribe();
    expect(refresh.cancelled).toBe(true);
    http.expectOne(`${api}/auth/login`).flush({ token: 'y'.repeat(43), user: admin });
    expect(auth.currentUser()).toEqual(admin);
  });
});
