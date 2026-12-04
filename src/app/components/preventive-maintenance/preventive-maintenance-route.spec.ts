import { TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { Router, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { of, throwError } from 'rxjs';
import { vi } from 'vitest';
import { routes } from '../../app.routes';
import { AssetService } from '../../services/asset.service';
import { AuthService } from '../../services/auth.service';
import { ServiceRecordService } from '../../services/service-record.service';
import { WorkOrderService } from '../../services/work-order.service';

describe('PM page navigation', () => {
  const date = '2030-01-15';
  const record = {
    id: 7, assetId: 1, recordType: 'PM' as const,
    serviceDate: new Date(2030, 0, 15, 9).toISOString(),
    details: 'ตรวจเครื่อง', workLog: '', isCompleted: false,
    createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(),
  };
  let service: {
    get: ReturnType<typeof vi.fn>;
    getById: ReturnType<typeof vi.fn>;
    getAttachments: ReturnType<typeof vi.fn>;
    create: ReturnType<typeof vi.fn>;
    update: ReturnType<typeof vi.fn>;
  };
  let harness: RouterTestingHarness;
  let router: Router;

  beforeEach(async () => {
    service = {
      get: vi.fn().mockReturnValue(of([record])),
      getById: vi.fn().mockReturnValue(of(record)),
      getAttachments: vi.fn().mockReturnValue(of([])),
      create: vi.fn().mockReturnValue(of(record)),
      update: vi.fn().mockImplementation((_id, draft) => of({ ...record, ...draft })),
    };
    await TestBed.configureTestingModule({
      providers: [
        provideRouter(routes),
        { provide: AssetService, useValue: { retrieveAssets: () => of([
          { id: 1, equipment_code: 'A1', location: 'ห้องเครื่อง', category: { name: 'เครื่องกำเนิดไฟฟ้า' } },
        ]) } },
        { provide: ServiceRecordService, useValue: service },
        { provide: WorkOrderService, useValue: {} },
        { provide: AuthService, useValue: {
          currentUser: signal({ id: 1, username: 'admin', fullName: 'Admin', role: 'Administrator', isActive: true }),
          isLoading: signal(false), error: signal(''), canRetry: signal(false), refresh: vi.fn(),
        } },
      ],
    }).compileComponents();
    router = TestBed.inject(Router);
    harness = await RouterTestingHarness.create();
  });

  afterEach(() => vi.restoreAllMocks());

  it('navigates from the calendar to a full page and opens a created job by URL', async () => {
    await harness.navigateByUrl(`/admin/preventive-maintenance?date=${date}&view=week`);
    const add = Array.from(harness.routeNativeElement!.querySelectorAll('button'))
      .find((button) => button.textContent?.includes('+ เพิ่ม PM'))!;
    add.click();
    await vi.waitFor(() => expect(router.url).toContain('/admin/pm-form?'));
    harness.detectChanges();
    expect(router.url).toContain(`date=${date}`);
    expect(harness.routeNativeElement!.querySelector('.calendar')).toBeNull();
    expect(harness.routeNativeElement!.querySelector('[role="dialog"]')).toBeNull();
    expect(harness.routeNativeElement!.textContent).toContain('เพิ่มงาน PM');
    const select = harness.routeNativeElement!.querySelector('select[formControlName="assetId"]') as HTMLSelectElement;
    select.value = Array.from(select.options).find((option) => option.textContent?.includes('A1'))!.value;
    select.dispatchEvent(new Event('change'));
    const details = harness.routeNativeElement!.querySelector('textarea[formControlName="details"]') as HTMLTextAreaElement;
    details.value = 'ตรวจเครื่อง';
    details.dispatchEvent(new Event('input'));
    harness.detectChanges();
    (harness.routeNativeElement!.querySelector('button[form="pm-plan-form"]') as HTMLButtonElement).click();
    await vi.waitFor(() => expect(router.url).toContain('id=7'));
    harness.detectChanges();
    expect(harness.routeNativeElement!.textContent).toContain('การปฏิบัติงานและไฟล์แนบ');
    expect(service.create).toHaveBeenCalledOnce();
    await harness.navigateByUrl(`/admin/pm-form?id=7&date=${date}&view=week`);
    expect(harness.routeNativeElement!.textContent).toContain('การปฏิบัติงานและไฟล์แนบ');
  });

  it('opens an existing job from the calendar and protects unsaved work on navigation', async () => {
    await harness.navigateByUrl(`/admin/preventive-maintenance?date=${date}&view=week`);
    (harness.routeNativeElement!.querySelector('.calendar-event') as HTMLElement).click();
    await vi.waitFor(() => expect(router.url).toContain('id=7'));
    harness.detectChanges();
    expect(service.getById).toHaveBeenCalledWith(7);
    expect(harness.routeNativeElement!.querySelector('.calendar')).toBeNull();
    const time = harness.routeNativeElement!.querySelector('input[formControlName="time"]') as HTMLInputElement;
    time.value = '10:00';
    time.dispatchEvent(new Event('input'));
    harness.detectChanges();
    vi.spyOn(window, 'confirm').mockReturnValue(false);
    expect(await router.navigateByUrl('/admin/preventive-maintenance')).toBe(false);
    expect(router.url).toContain('/admin/pm-form');
    vi.mocked(window.confirm).mockReturnValue(true);
    const exit = Array.from(harness.routeNativeElement!.querySelectorAll('button'))
      .find((button) => button.textContent?.trim() === 'ออก')!;
    exit.click();
    await vi.waitFor(() => expect(router.url).toContain('/admin/preventive-maintenance'));
    expect(router.url).toContain(`date=${date}`);
    expect(router.url).toContain('view=week');
  });

  it('reports an invalid or unavailable job on direct page entry', async () => {
    await harness.navigateByUrl('/admin/pm-form?id=invalid');
    expect(harness.routeNativeElement!.textContent).toContain('รหัสงาน PM ไม่ถูกต้อง');
    expect(service.getById).not.toHaveBeenCalled();
    await harness.navigateByUrl('/admin/preventive-maintenance');
    service.getById.mockReturnValueOnce(throwError(() => ({ status: 404 })));
    await harness.navigateByUrl('/admin/pm-form?id=999');
    expect(harness.routeNativeElement!.textContent).toContain('ไม่พบงาน PM');
    expect(harness.routeNativeElement!.querySelector('form')).toBeNull();
  });

  it('reloads the form when navigating between job IDs and guards query changes', async () => {
    service.getById.mockImplementation((id) =>
      of(id === 8 ? { ...record, id: 8, details: 'งานที่สอง' } : record),
    );
    await harness.navigateByUrl('/admin/pm-form?id=7');
    const time = harness.routeNativeElement!.querySelector('input[formControlName="time"]') as HTMLInputElement;
    time.value = '10:00';
    time.dispatchEvent(new Event('input'));
    harness.detectChanges();
    vi.spyOn(window, 'confirm').mockReturnValue(false);
    expect(await router.navigateByUrl('/admin/pm-form?id=8')).toBe(false);
    expect(router.url).toContain('id=7');
    vi.mocked(window.confirm).mockReturnValue(true);
    expect(await router.navigateByUrl('/admin/pm-form?id=8')).toBe(true);
    harness.detectChanges();
    expect(service.getById).toHaveBeenLastCalledWith(8);
    expect((harness.routeNativeElement!.querySelector('textarea[formControlName="details"]') as HTMLTextAreaElement).value)
      .toBe('งานที่สอง');
  });

  it('opens the separate page with equipment preselected for an existing calendar link', async () => {
    await router.navigateByUrl('/admin/preventive-maintenance?equipmentCode=A1');
    await vi.waitFor(() => expect(router.url).toContain('/admin/pm-form'));
    harness.detectChanges();
    const select = harness.routeNativeElement!.querySelector('select[formControlName="assetId"]') as HTMLSelectElement;
    expect(select.selectedOptions[0].textContent).toContain('A1');
  });

  it('guards and saves checklist edits, then reloads the stored results', async () => {
    service.update.mockImplementation((_id, draft) => {
      const saved = { ...record, ...draft };
      service.getById.mockReturnValue(of(saved));
      return of(saved);
    });
    await harness.navigateByUrl('/admin/pm-form?id=7');
    const status = harness.routeNativeElement!.querySelector('app-pm-checklist select') as HTMLSelectElement;
    status.value = 'abnormal';
    status.dispatchEvent(new Event('change'));
    harness.detectChanges();
    vi.spyOn(window, 'confirm').mockReturnValue(false);
    expect(await router.navigateByUrl('/admin/preventive-maintenance')).toBe(false);
    (harness.routeNativeElement!.querySelector('button[form="pm-plan-form"]') as HTMLButtonElement).click();
    await vi.waitFor(() => expect(router.url).toContain('/admin/preventive-maintenance'));
    expect(service.update).toHaveBeenCalledWith(7, expect.objectContaining({
      pmChecklist: expect.objectContaining({ formCode: 'FO-BGM-MAN-07' }),
    }));
    await harness.navigateByUrl('/admin/pm-form?id=7');
    expect((harness.routeNativeElement!.querySelector('app-pm-checklist select') as HTMLSelectElement).value).toBe('abnormal');
  });

  it('closes a job and returns to the calendar after one confirmation', async () => {
    service.update.mockImplementation((_id, draft) => {
      const completed = { ...record, ...draft };
      service.get.mockReturnValue(of([completed]));
      return of(completed);
    });
    await harness.navigateByUrl(`/admin/pm-form?id=7&date=${date}`);
    const time = harness.routeNativeElement!.querySelector('input[formControlName="time"]') as HTMLInputElement;
    time.value = '10:00';
    time.dispatchEvent(new Event('input'));
    harness.detectChanges();
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    const close = Array.from(harness.routeNativeElement!.querySelectorAll('button'))
      .find((button) => button.textContent?.trim() === 'ปิดงาน')!;
    close.click();
    await vi.waitFor(() => expect(router.url).toContain('/admin/preventive-maintenance'));
    harness.detectChanges();
    expect(window.confirm).toHaveBeenCalledTimes(1);
    expect(service.update).toHaveBeenCalledWith(7, { isCompleted: true });
    expect(harness.routeNativeElement!.querySelector('.calendar-event.completed')).not.toBeNull();
  });
});
