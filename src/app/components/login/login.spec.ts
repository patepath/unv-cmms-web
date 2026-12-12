import { TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { ActivatedRoute, Router, convertToParamMap, provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { vi } from 'vitest';
import { AuthService } from '../../services/auth.service';
import { Login } from './login';

describe('Login', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    history.replaceState(null, '');
  });

  it('authenticates a username and returns to a requested internal page', async () => {
    const login = vi.fn().mockReturnValue(of({ role: 'Administrator' }));
    await TestBed.configureTestingModule({
      imports: [Login],
      providers: [
        provideRouter([]),
        { provide: AuthService, useValue: { login, error: signal('') } },
        { provide: ActivatedRoute, useValue: { snapshot: { queryParamMap: convertToParamMap({ returnUrl: '/workorder-phone-frm?equipmentCode=A1' }) } } },
      ],
    }).compileComponents();
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
    const fixture = TestBed.createComponent(Login);
    fixture.componentInstance['loginForm'].setValue({ username: ' admin ', password: 'secret' });
    fixture.componentInstance['submit']();
    expect(login).toHaveBeenCalledWith('admin', 'secret');
    expect(navigate).toHaveBeenCalledWith('/workorder-phone-frm?equipmentCode=A1');
  });

  it('shows an authentication error without navigating', async () => {
    const login = vi.fn().mockReturnValue(throwError(() => ({ error: { error: 'เข้าสู่ระบบไม่สำเร็จ' } })));
    await TestBed.configureTestingModule({
      imports: [Login],
      providers: [
        provideRouter([]),
        { provide: AuthService, useValue: { login, error: signal('') } },
        { provide: ActivatedRoute, useValue: { snapshot: { queryParamMap: convertToParamMap({}) } } },
      ],
    }).compileComponents();
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
    const fixture = TestBed.createComponent(Login);
    fixture.componentInstance['loginForm'].setValue({ username: 'tech', password: 'wrong' });
    fixture.componentInstance['submit']();
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('เข้าสู่ระบบไม่สำเร็จ');
    expect(navigate).not.toHaveBeenCalled();
  });

  it.each([
    ['iPhone', '/equipment'],
    ['Mozilla/5.0 (Linux; Android 14; Pixel) AppleWebKit/537.36 Mobile Safari/537.36', '/equipment'],
    ['Mozilla/5.0 (Linux; Android 14; Tablet) AppleWebKit/537.36 Safari/537.36', '/admin/work-orders'],
    ['Mozilla/5.0 (Windows NT 10.0; Win64; x64)', '/admin/work-orders'],
  ])('uses the correct default page for %s', async (userAgent, expected) => {
    vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue(userAgent);
    await TestBed.configureTestingModule({
      imports: [Login],
      providers: [
        provideRouter([]),
        { provide: AuthService, useValue: { login: vi.fn().mockReturnValue(of({})), error: signal('') } },
        { provide: ActivatedRoute, useValue: { snapshot: { queryParamMap: convertToParamMap({}) } } },
      ],
    }).compileComponents();
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
    const fixture = TestBed.createComponent(Login);
    fixture.componentInstance['loginForm'].setValue({ username: 'admin', password: 'secret' });
    fixture.componentInstance['submit']();
    expect(navigate).toHaveBeenCalledWith(expected);
  });

  it('returns to a requested job on a smartphone instead of the default equipment page', async () => {
    vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue('iPhone');
    await TestBed.configureTestingModule({
      imports: [Login],
      providers: [
        provideRouter([]),
        { provide: AuthService, useValue: { login: vi.fn().mockReturnValue(of({})), error: signal('') } },
        { provide: ActivatedRoute, useValue: { snapshot: { queryParamMap: convertToParamMap({ returnUrl: '/om-phone-frm?equipmentCode=A1&date=2026-03-02' }) } } },
      ],
    }).compileComponents();
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
    const fixture = TestBed.createComponent(Login);
    fixture.componentInstance['loginForm'].setValue({ username: 'admin', password: 'secret' });
    fixture.componentInstance['submit']();
    expect(navigate).toHaveBeenCalledWith('/om-phone-frm?equipmentCode=A1&date=2026-03-02');
  });

  it.each([
    ['/pm-phone-frm?equipmentCode=A1', '/pm-phone-frm?equipmentCode=A1'],
    ['/om-phone-frm?equipmentCode=A1&date=2026-03-02', '/om-phone-frm?equipmentCode=A1&date=2026-03-02'],
    ['//example.com', '/admin/work-orders'],
    ['/admin/om-history/12?mode=full', '/admin/om-history/12?mode=full'],
    ['/equipment/A1', '/equipment/A1'],
    ['/login?returnUrl=%2Fadmin', '/admin/work-orders'],
    ['/\\evil.example', '/admin/work-orders'],
  ])('returns safely after login from %s', async (returnUrl, expected) => {
    await TestBed.configureTestingModule({
      imports: [Login],
      providers: [
        provideRouter([]),
        { provide: AuthService, useValue: { login: vi.fn().mockReturnValue(of({})), error: signal('') } },
        { provide: ActivatedRoute, useValue: { snapshot: { queryParamMap: convertToParamMap({ returnUrl }) } } },
      ],
    }).compileComponents();
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
    const fixture = TestBed.createComponent(Login);
    fixture.componentInstance['loginForm'].setValue({ username: 'admin', password: 'secret' });
    fixture.componentInstance['submit']();
    expect(navigate).toHaveBeenCalledWith(expected);
  });

  it('preserves equipment GPS when returning to a mobile maintenance job', async () => {
    const gps = { latitude: 13.5, longitude: 100.5 };
    history.replaceState({ equipmentCode: 'A1', equipmentGps: gps }, '');
    await TestBed.configureTestingModule({
      imports: [Login],
      providers: [
        provideRouter([]),
        { provide: AuthService, useValue: { login: vi.fn().mockReturnValue(of({})), error: signal('') } },
        { provide: ActivatedRoute, useValue: { snapshot: { queryParamMap: convertToParamMap({ returnUrl: '/pm-phone-frm?equipmentCode=A1' }) } } },
      ],
    }).compileComponents();
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
    const fixture = TestBed.createComponent(Login);
    fixture.componentInstance['loginForm'].setValue({ username: 'admin', password: 'secret' });
    fixture.componentInstance['submit']();
    expect(navigate).toHaveBeenCalledWith('/pm-phone-frm?equipmentCode=A1', {
      state: { equipmentCode: 'A1', equipmentGps: gps },
    });
  });

  it('displays a session validation failure on the login page', async () => {
      await TestBed.configureTestingModule({
        imports: [Login],
        providers: [
          provideRouter([]),
          { provide: AuthService, useValue: { login: vi.fn(), error: signal('ไม่สามารถตรวจสอบผู้ใช้งานได้') } },
          { provide: ActivatedRoute, useValue: { snapshot: { queryParamMap: convertToParamMap({}) } } },
        ],
      }).compileComponents();
      const fixture = TestBed.createComponent(Login);
      fixture.detectChanges();
      expect(fixture.nativeElement.textContent).toContain('ไม่สามารถตรวจสอบผู้ใช้งานได้');
  });
});
