import { ComponentFixture, TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { vi } from 'vitest';
import { AssetService } from '../../services/asset.service';
import { AuthService } from '../../services/auth.service';
import { User } from '../../services/user.service';
import { ServiceRecordService } from '../../services/service-record.service';
import { PreventiveMaintenance } from './preventive-maintenance';

describe('PreventiveMaintenance', () => {
  let fixture: ComponentFixture<PreventiveMaintenance>;
  let component: PreventiveMaintenance;
  const currentUser = signal<User | null>(null);
  const refresh = vi.fn();
  let service: {
    get: ReturnType<typeof vi.fn>;
    getAttachments: ReturnType<typeof vi.fn>;
    getAttachmentDownloadUrl: ReturnType<typeof vi.fn>;
    update: ReturnType<typeof vi.fn>;
  };
  const serviceDate = new Date(2030, 0, 15, 9, 0).toISOString();
  const record = (isCompleted: boolean) => ({
    id: 7,
    assetId: 1,
    recordType: 'PM' as const,
    serviceDate,
    details: 'ตรวจเครื่อง',
    workLog: 'สถานะเครื่องจักร: ปกติ\nรายละเอียดการปฏิบัติงาน: ตรวจแล้ว',
    isCompleted,
    createdAt: serviceDate,
    updatedAt: serviceDate,
  });

  async function setup(records: ReturnType<typeof record>[]): Promise<void> {
    currentUser.set({ id: 1, username: 'admin', fullName: 'Admin', role: 'Administrator', isActive: true });
    refresh.mockReset();
    service = {
      get: vi.fn().mockReturnValue(of(records)),
      getAttachments: vi.fn().mockReturnValue(
        of([{ id: 1, fileName: 'photo.jpg', fileType: 'image/jpeg' }]),
      ),
      getAttachmentDownloadUrl: vi.fn().mockReturnValue('/attachment'),
      update: vi.fn().mockImplementation((_id, draft) => of({ ...records[0], ...draft })),
    };
    await TestBed.configureTestingModule({
      imports: [PreventiveMaintenance],
      providers: [
        provideRouter([]),
        { provide: ActivatedRoute, useValue: { snapshot: { queryParamMap: convertToParamMap({}) } } },
        { provide: AssetService, useValue: { retrieveAssets: () => of([]) } },
        { provide: ServiceRecordService, useValue: service },
        { provide: AuthService, useValue: { currentUser, refresh } },
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(PreventiveMaintenance);
    component = fixture.componentInstance;
    fixture.detectChanges();
  }

  afterEach(() => vi.restoreAllMocks());

  it('locks the form and hides save for a completed record', async () => {
    await setup([record(true)]);

    component['editRecord'](component['records']()[0]);
    fixture.detectChanges();

    expect(component['planForm'].disabled).toBe(true);
    expect(component['savedAttachments']()).toHaveLength(1);
    expect(fixture.nativeElement.textContent).toContain('ปิดงานแล้ว');
    expect(fixture.nativeElement.textContent).toContain('ตรวจแล้ว');
    expect(fixture.nativeElement.querySelector('.primary-button[type="submit"]')).toBeNull();

    component['savePlan']();
    expect(service.update).not.toHaveBeenCalled();
  });

  it('keeps details read-only while editing an open record', async () => {
    await setup([record(false)]);

    component['editRecord'](component['records']()[0]);

    expect(component['planForm'].controls.details.disabled).toBe(true);
    expect(component['planForm'].controls.repeatInterval.disabled).toBe(true);
    expect(component['planForm'].enabled).toBe(true);
  });

  it('shows completed PM calendar entries in green without changing open entries', async () => {
    await setup([record(true), { ...record(false), id: 8 }]);
    for (const view of ['month', 'week'] as const) {
      component['setView'](view);
      fixture.detectChanges();
      const events = fixture.nativeElement.querySelectorAll('.calendar-event') as NodeListOf<HTMLElement>;
      expect(events).toHaveLength(2);
      expect(events[0].classList.contains('completed')).toBe(true);
      expect(events[0].title).toBe('ปิดงานแล้ว');
      expect(events[1].classList.contains('completed')).toBe(false);
      expect(getComputedStyle(events[0]).backgroundColor).toBe('rgb(228, 246, 236)');
      expect(getComputedStyle(events[1]).backgroundColor).not.toBe('rgb(228, 246, 236)');
    }
  });

  it('closes a PM job from the edit dialog and retains it in the calendar', async () => {
    await setup([record(false)]);
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    (fixture.nativeElement.querySelector('.calendar-event') as HTMLElement).click();
    fixture.detectChanges();
    const dialogClose = () => Array.from(
      fixture.nativeElement.querySelectorAll('.event-dialog button') as NodeListOf<HTMLButtonElement>,
    ).find((button) => button.textContent?.trim() === 'ปิดงาน');
    expect(dialogClose()).toBeDefined();
    currentUser.set({ id: 2, username: 'tech', fullName: 'Tech', role: 'Technician', isActive: true });
    fixture.detectChanges();
    expect(dialogClose()).toBeUndefined();
    component['closeRecord'](record(false), undefined, true);
    expect(service.update).not.toHaveBeenCalled();
    currentUser.set({ id: 1, username: 'admin', fullName: 'Admin', role: 'Administrator', isActive: true });
    fixture.detectChanges();
    dialogClose()!.click();
    fixture.detectChanges();
    expect(service.update).toHaveBeenCalledWith(7, { isCompleted: true });
    expect(fixture.nativeElement.querySelector('.event-dialog')).toBeNull();
    for (const view of ['month', 'week'] as const) {
      component['setView'](view);
      fixture.detectChanges();
      expect(fixture.nativeElement.querySelector('.calendar-event.completed')).not.toBeNull();
      expect(fixture.nativeElement.textContent).toContain('ปิดงานแล้ว');
    }
  });

  it('does not close a PM job when confirmation is cancelled or the API rejects it', async () => {
    await setup([record(false)]);
    vi.spyOn(window, 'confirm').mockReturnValue(false);
    component['editRecord'](component['records']()[0]);
    component['planForm'].markAsDirty();
    fixture.detectChanges();
    const close = Array.from(fixture.nativeElement.querySelectorAll('.event-dialog button') as NodeListOf<HTMLButtonElement>)
      .find((button) => button.textContent?.trim() === 'ปิดงาน');
    close!.click();
    expect(service.update).not.toHaveBeenCalled();
    expect(window.confirm).toHaveBeenCalledWith('ยืนยันการปิดงาน PM? การแก้ไขที่ยังไม่บันทึกจะสูญหาย');
    vi.mocked(window.confirm).mockReturnValue(true);
    service.update.mockReturnValue(throwError(() => ({ status: 403, error: { error: 'ไม่มีสิทธิ์ปิดงาน' } })));
    close!.click();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.event-dialog')).not.toBeNull();
    expect(fixture.nativeElement.textContent).toContain('ไม่มีสิทธิ์ปิดงาน');
    expect(refresh).toHaveBeenCalled();
  });

  it('closes a PM job from the selected-day list without opening the editor', async () => {
    await setup([record(false)]);
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    const close = fixture.nativeElement.querySelector('.close-job-button') as HTMLButtonElement;
    close.click();
    fixture.detectChanges();
    expect(service.update).toHaveBeenCalledWith(7, { isCompleted: true });
    expect(fixture.nativeElement.querySelector('.event-dialog')).toBeNull();
    expect(fixture.nativeElement.querySelector('.calendar-event.completed')).not.toBeNull();
    expect(fixture.nativeElement.querySelector('.close-job-button')).toBeNull();
  });
});
