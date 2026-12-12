import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Location } from '@angular/common';
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Route, Router, RouterOutlet, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { vi } from 'vitest';
import { routes } from '../app.routes';
import { environment } from '../../environments/environment';
import { AuthService, authInterceptor } from './auth.service';
import { User } from './user.service';

@Component({ template: '<router-outlet />', imports: [RouterOutlet] })
class TestPage {}

function stubComponents(items: Route[]): Route[] {
  return items.map(({ loadComponent, children, ...route }) => ({
    ...route,
    ...(loadComponent ? { component: TestPage } : {}),
    ...(children ? { children: stubComponents(children) } : {}),
  }));
}

function protectedPaths(items: Route[], prefix = ''): string[] {
  return items.flatMap((route) => {
    if (route.redirectTo || route.path === 'login' || route.path === '**') return [];
    const path = [prefix, route.path?.replace(/:[^/]+/g, '123')].filter(Boolean).join('/');
    return route.children ? protectedPaths(route.children, path) : [`/${path}`];
  });
}

describe('authenticated routes', () => {
  const currentUser = signal<User | null>(null);
  const isLoading = signal(false);
  const refresh = vi.fn();
  const admin: User = {
    id: 1,
    username: 'admin',
    fullName: 'Admin',
    role: 'Administrator',
    isActive: true,
  };

  beforeEach(() => {
    currentUser.set(null);
    isLoading.set(false);
    refresh.mockReset();
    TestBed.configureTestingModule({
      providers: [
        provideRouter(stubComponents(routes)),
        { provide: AuthService, useValue: { currentUser, isLoading, refresh } },
      ],
    });
  });

  it('redirects every protected route to login with its original URL', async () => {
    const harness = await RouterTestingHarness.create();
    const router = TestBed.inject(Router);
    const paths = protectedPaths(routes);
    expect(paths.length).toBeGreaterThan(10);
    for (const path of paths) {
      const requested = `${path}?example=1`;
      await harness.navigateByUrl(requested);
      const result = router.parseUrl(router.url);
      expect(result.root.children['primary'].segments[0].path).toBe('login');
      expect(result.queryParams['returnUrl']).toBe(requested);
    }
    expect(refresh).toHaveBeenCalled();
  });

  it('allows the login route without checking a session', async () => {
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/login');
    expect(TestBed.inject(Router).url).toBe('/login');
    expect(refresh).not.toHaveBeenCalled();
  });

  it('opens login when the site root is requested without a session', async () => {
    const harness = await RouterTestingHarness.create('/');
    expect(TestBed.inject(Router).url).toBe('/login');
    expect(harness.routeNativeElement).not.toBeNull();
    expect(refresh).not.toHaveBeenCalled();
  });

  it('waits for session validation before allowing a protected page', async () => {
    const harness = await RouterTestingHarness.create();
    const router = TestBed.inject(Router);
    refresh.mockImplementation(() => isLoading.set(true));
    const navigation = router.navigateByUrl('/admin/work-orders');
    await vi.waitFor(() => expect(refresh).toHaveBeenCalled());
    expect(router.url).not.toBe('/admin/work-orders');
    currentUser.set(admin);
    isLoading.set(false);
    await navigation;
    expect(router.url).toBe('/admin/work-orders');
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it('redirects when a previously active session expires on a later navigation', async () => {
    const harness = await RouterTestingHarness.create();
    const router = TestBed.inject(Router);
    currentUser.set(admin);
    await harness.navigateByUrl('/equipment');
    expect(router.url).toBe('/equipment');
    refresh.mockImplementation(() => {
      currentUser.set(null);
      isLoading.set(false);
    });
    await harness.navigateByUrl('/admin/pm-history/123?example=1');
    expect(router.parseUrl(router.url).queryParams['returnUrl']).toBe(
      '/admin/pm-history/123?example=1',
    );
  });

  it('rejects inactive users', async () => {
    const harness = await RouterTestingHarness.create();
    currentUser.set({ ...admin, isActive: false });
    await harness.navigateByUrl('/om-phone-frm?equipmentCode=A1');
    expect(TestBed.inject(Router).url).toContain('/login?returnUrl=');
  });

  it('preserves equipment navigation state through the login redirect', async () => {
    await RouterTestingHarness.create();
    const router = TestBed.inject(Router);
    const gps = { latitude: 13.5, longitude: 100.5 };
    await router.navigateByUrl('/pm-phone-frm?equipmentCode=A1', {
      state: { equipmentCode: 'A1', equipmentGps: gps },
    });
    expect(TestBed.inject(Location).getState()).toEqual(
      expect.objectContaining({
        equipmentCode: 'A1',
        equipmentGps: gps,
      }),
    );
    expect(router.parseUrl(router.url).queryParams['returnUrl']).toBe(
      '/pm-phone-frm?equipmentCode=A1',
    );
  });
});

describe('route session validation', () => {
  const api = environment.apiUrl.replace(/\/+$/, '');
  const token = 'x'.repeat(43);
  const admin: User = {
    id: 1,
    username: 'admin',
    fullName: 'Admin',
    role: 'Administrator',
    isActive: true,
  };

  beforeEach(() => {
    sessionStorage.setItem('cmms-session-token', token);
    TestBed.configureTestingModule({
      providers: [
        provideRouter(stubComponents(routes)),
        provideHttpClient(withInterceptors([authInterceptor])),
        provideHttpClientTesting(),
      ],
    });
  });

  afterEach(() => {
    TestBed.inject(HttpTestingController).verify();
    sessionStorage.removeItem('cmms-session-token');
  });

  it('revalidates the token and redirects when the server reports an expired session', async () => {
    const auth = TestBed.inject(AuthService);
    const http = TestBed.inject(HttpTestingController);
    http.expectOne(`${api}/auth/me`).flush(admin);
    const harness = await RouterTestingHarness.create();
    const router = TestBed.inject(Router);
    const first = router.navigateByUrl('/admin/work-orders');
    const validRequest = await vi.waitFor(() => http.expectOne(`${api}/auth/me`));
    expect(validRequest.request.headers.get('Authorization')).toBe(`Bearer ${token}`);
    validRequest.flush(admin);
    await first;
    expect(router.url).toBe('/admin/work-orders');
    const second = router.navigateByUrl('/equipment/A1');
    const expiredRequest = await vi.waitFor(() => http.expectOne(`${api}/auth/me`));
    expiredRequest.flush({ error: 'expired' }, { status: 401, statusText: 'Unauthorized' });
    await second;
    expect(router.parseUrl(router.url).queryParams['returnUrl']).toBe('/equipment/A1');
    expect(auth.error()).toContain('เซสชันหมดอายุ');
    expect(sessionStorage.getItem('cmms-session-token')).toBeNull();
    expect(harness.routeNativeElement).not.toBeNull();
  });
});
