import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { Subject, of, throwError } from 'rxjs';
import { vi } from 'vitest';
import { routes } from '../app.routes';
import { AssetService } from '../services/asset.service';
import { AuthService } from '../services/auth.service';
import { ServiceRecordService } from '../services/service-record.service';
import { WorkOrder, WorkOrderService } from '../services/work-order.service';

describe.each(['PM', 'Work Order'] as const)('%s page navigation', (type) => {
  const date = '2030-01-15';
  const record = {
    id: 7, assetId: 1, recordType: 'PM' as const,
    serviceDate: new Date(2030, 0, 15, 8).toISOString(),
    endDate: new Date(2030, 0, 15, 9).toISOString(),
    details: 'ตรวจเครื่อง', workLog: '', isCompleted: false,
    createdAt: '', updatedAt: '',
  };
  const order: WorkOrder = {
    id: 7, assetId: 1, title: 'ตรวจเครื่อง', details: 'รายละเอียด',
    priority: 'Medium', assignee: 'Unassigned', status: 'Open',
    scheduledDate: date, time: '09:00', workLog: '', createdAt: '', updatedAt: '',
  };
  const calendar = type === 'PM' ? '/admin/preventive-maintenance' : '/admin/work-orders';
  const form = type === 'PM' ? '/admin/pm-form' : '/admin/work-order-form';
  const item = type === 'PM' ? record : order;
  let service: {
    get: ReturnType<typeof vi.fn>;
    getById: ReturnType<typeof vi.fn>;
    getAttachments: ReturnType<typeof vi.fn>;
    getTechnicians: ReturnType<typeof vi.fn>;
    create: ReturnType<typeof vi.fn>;
    update: ReturnType<typeof vi.fn>;
  };
  let harness: RouterTestingHarness;
  let router: Router;

  beforeEach(async () => {
    service = {
      get: vi.fn().mockReturnValue(of([item])),
      getById: vi.fn().mockReturnValue(of(item)),
      getAttachments: vi.fn().mockReturnValue(of([])),
      getTechnicians: vi.fn().mockReturnValue(of([])),
      create: vi.fn().mockReturnValue(of(item)),
      update: vi.fn().mockImplementation((_id, draft) => of({ ...item, ...draft })),
    };
    await TestBed.configureTestingModule({
      providers: [
        provideRouter(routes),
        { provide: AssetService, useValue: { retrieveAssets: () => of([
          { id: 1, equipment_code: 'A1', location: 'ห้องเครื่อง' },
        ]) } },
        { provide: ServiceRecordService, useValue: type === 'PM' ? service : {} },
        { provide: WorkOrderService, useValue: type === 'Work Order' ? service : {} },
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

  it('creates on a separate page and keeps the new job addressable', async () => {
    await harness.navigateByUrl(`${calendar}?date=${date}&view=week`);
    const add = Array.from(harness.routeNativeElement!.querySelectorAll('button'))
      .find((button) => button.textContent?.includes('+ เพิ่ม'))!;
    add.click();
    await vi.waitFor(() => expect(router.url).toContain(form));
    harness.detectChanges();
    expect(harness.routeNativeElement!.querySelector('.calendar, [role="dialog"]')).toBeNull();
    const input = harness.routeNativeElement!.querySelector(
      type === 'PM' ? 'textarea[formControlName="details"]' : 'input[formControlName="title"]',
    ) as HTMLInputElement;
    input.value = 'ตรวจเครื่อง';
    input.dispatchEvent(new Event('input'));
    if (type === 'PM') {
      const select = harness.routeNativeElement!.querySelector('select[formControlName="assetId"]') as HTMLSelectElement;
      select.value = Array.from(select.options).find((option) => option.textContent?.includes('A1'))!.value;
      select.dispatchEvent(new Event('change'));
    }
    harness.detectChanges();
    (harness.routeNativeElement!.querySelector('.dialog-actions button[type="submit"]') as HTMLButtonElement).click();
    await vi.waitFor(() => expect(router.url).toContain('id=7'));
    harness.detectChanges();
    expect(service.create).toHaveBeenCalledOnce();
    expect(harness.routeNativeElement!.textContent).toContain('การปฏิบัติงานและไฟล์แนบ');
    await harness.navigateByUrl(`${calendar}?date=${date}&view=week`);
    await harness.navigateByUrl(`${form}?id=7&date=${date}&view=week`);
    expect(service.getById).toHaveBeenCalledWith(7);
    expect(harness.routeNativeElement!.textContent).toContain('การปฏิบัติงานและไฟล์แนบ');
  });

  it('opens a job from the calendar and guards unsaved edits including query changes', async () => {
    await harness.navigateByUrl(`${calendar}?date=${date}&view=week`);
    (harness.routeNativeElement!.querySelector('.calendar-event') as HTMLElement).click();
    await vi.waitFor(() => expect(router.url).toContain('id=7'));
    harness.detectChanges();
    const field = harness.routeNativeElement!.querySelector(
      type === 'PM' ? 'textarea[formControlName="details"]' : 'input[formControlName="title"]',
    ) as HTMLInputElement;
    field.value = 'แก้ไข';
    field.dispatchEvent(new Event('input'));
    harness.detectChanges();
    vi.spyOn(window, 'confirm').mockReturnValue(false);
    expect(await router.navigateByUrl(`${form}?id=8`)).toBe(false);
    expect(await router.navigateByUrl(calendar)).toBe(false);
    vi.mocked(window.confirm).mockReturnValue(true);
    service.getById.mockReturnValue(of({ ...item, id: 8 }));
    expect(await router.navigateByUrl(`${form}?id=8&date=${date}&view=week`)).toBe(true);
    expect(service.getById).toHaveBeenLastCalledWith(8);
    const exit = Array.from(harness.routeNativeElement!.querySelectorAll('button'))
      .find((button) => button.textContent?.trim() === 'ออก')!;
    exit.click();
    await vi.waitFor(() => expect(router.url).toContain(calendar));
    expect(router.url).toContain(`date=${date}`);
    expect(router.url).toContain('view=week');
  });

  it('uses the OM-style left-aligned form and open-job status', async () => {
    await harness.navigateByUrl(`${form}?id=7`);
    const page = harness.routeNativeElement!.querySelector('.form-page') as HTMLElement;
    const style = getComputedStyle(page);
    expect(style.marginLeft).not.toBe('auto');
    expect(style.marginRight).not.toBe('auto');
    expect(style.maxWidth).toBe('900px');
    expect(style.boxShadow).toBe('none');
    const badge = page.querySelector('.work-completion-section .status-badge') as HTMLElement;
    expect(badge.textContent).toContain('ยังไม่ปิดงาน');
    expect(badge.classList.contains('completed')).toBe(false);
    expect(page.querySelector('.lock-notice')).toBeNull();
  });

  it('reports invalid, unavailable and wrong-type records instead of showing an empty form', async () => {
    await harness.navigateByUrl(`${form}?id=invalid`);
    expect(harness.routeNativeElement!.textContent).toContain('ไม่ถูกต้อง');
    expect(service.getById).not.toHaveBeenCalled();
    service.getById.mockReturnValueOnce(throwError(() => ({ status: 404 })));
    await harness.navigateByUrl(`${form}?id=999`);
    expect(harness.routeNativeElement!.textContent).toContain('ไม่พบ');
    expect(harness.routeNativeElement!.querySelector('form')).toBeNull();
    if (type === 'PM') {
      service.getById.mockReturnValueOnce(of({ ...record, recordType: 'OM' }));
      await harness.navigateByUrl(`${form}?id=8`);
      expect(harness.routeNativeElement!.textContent).toContain('ไม่พบงาน PM');
    }
  });

  it('protects unsaved work details and blocks navigation during a save', async () => {
    await harness.navigateByUrl(`${form}?id=7`);
    const work = harness.routeNativeElement!.querySelector('app-work-completion textarea') as HTMLTextAreaElement;
    work.value = 'ตรวจเรียบร้อย';
    work.dispatchEvent(new Event('input'));
    harness.detectChanges();
    vi.spyOn(window, 'confirm').mockReturnValue(false);
    expect(await router.navigateByUrl(calendar)).toBe(false);
    const pending = new Subject<typeof item>();
    service.update.mockReturnValue(pending);
    (harness.routeNativeElement!.querySelector('.dialog-actions button[type="submit"]') as HTMLButtonElement).click();
    harness.detectChanges();
    expect(await router.navigateByUrl(calendar)).toBe(false);
    pending.next({ ...item, workLog: 'ตรวจเรียบร้อย' });
    pending.complete();
    await vi.waitFor(() => expect(router.url).toContain(calendar));
  });

  it('opens completed jobs read-only on direct entry', async () => {
    service.getById.mockReturnValue(of(type === 'PM'
      ? { ...record, isCompleted: true }
      : { ...order, status: 'Completed' }));
    await harness.navigateByUrl(`${form}?id=7`);
    const field = harness.routeNativeElement!.querySelector(
      type === 'PM' ? 'textarea[formControlName="details"]' : 'input[formControlName="title"]',
    ) as HTMLInputElement;
    expect(field.disabled).toBe(true);
    expect(harness.routeNativeElement!.querySelector('.dialog-actions button[type="submit"]')).toBeNull();
    expect(harness.routeNativeElement!.querySelector('.work-completion-section .status-badge.completed')?.textContent)
      .toContain('ปิดงานแล้ว');
    expect(harness.routeNativeElement!.querySelector('.lock-notice')?.textContent)
      .toContain('ไม่สามารถแก้ไขข้อมูลหรือไฟล์แนบได้');
  });

  it('returns to the calendar after closing a job with one confirmation', async () => {
    service.update.mockImplementation((_id, draft) => {
      const completed = { ...item, ...draft };
      service.get.mockReturnValue(of([completed]));
      return of(completed);
    });
    await harness.navigateByUrl(`${form}?id=7&date=${date}`);
    const field = harness.routeNativeElement!.querySelector(
      type === 'PM' ? 'textarea[formControlName="details"]' : 'input[formControlName="title"]',
    ) as HTMLInputElement;
    field.value = 'แก้ไข';
    field.dispatchEvent(new Event('input'));
    harness.detectChanges();
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    const close = Array.from(harness.routeNativeElement!.querySelectorAll('button'))
      .find((button) => button.textContent?.trim() === 'ปิดงาน')!;
    close.click();
    await vi.waitFor(() => expect(router.url).toContain(calendar));
    expect(window.confirm).toHaveBeenCalledTimes(1);
    expect(service.update).toHaveBeenCalledWith(7,
      type === 'PM' ? { isCompleted: true } : { status: 'Completed' });
  });

  if (type === 'PM') {
    it('preserves equipment preselection from the existing calendar link', async () => {
      await router.navigateByUrl(`${calendar}?equipmentCode=A1`);
      await vi.waitFor(() => expect(router.url).toContain(form));
      harness.detectChanges();
      const select = harness.routeNativeElement!.querySelector('select[formControlName="assetId"]') as HTMLSelectElement;
      expect(select.selectedOptions[0].textContent).toContain('A1');
    });
  }
});
