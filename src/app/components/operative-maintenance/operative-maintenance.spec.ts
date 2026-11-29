import { ComponentFixture, TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { ActivatedRoute, convertToParamMap } from '@angular/router';
import { Subject, of, throwError } from 'rxjs';
import { vi } from 'vitest';
import { AssetService } from '../../services/asset.service';
import { AuthService } from '../../services/auth.service';
import { User } from '../../services/user.service';
import { ServiceRecordService } from '../../services/service-record.service';
import { OperativeMaintenance } from './operative-maintenance';

describe('OperativeMaintenance completed jobs', () => {
  let fixture: ComponentFixture<OperativeMaintenance>;
  const record = {
    id: 1,
    assetId: 1,
    recordType: 'OM' as const,
    serviceDate: '2026-01-01T01:00:00Z',
    endDate: '2026-01-01T02:00:00Z',
    details: 'ตรวจเครื่อง',
    workLog: 'เสร็จแล้ว',
    isCompleted: true,
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-01-01T00:00:00Z',
  };
  const update = vi.fn();
  const currentUser = signal<User | null>(null);
  const refresh = vi.fn();

  beforeEach(async () => {
    update.mockReset();
    refresh.mockReset();
    currentUser.set({ id: 1, username: 'admin', fullName: 'Admin', role: 'Administrator', isActive: true });
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    await TestBed.configureTestingModule({
      imports: [OperativeMaintenance],
      providers: [
        {
          provide: ActivatedRoute,
          useValue: { snapshot: { queryParamMap: convertToParamMap({}) } },
        },
        { provide: AssetService, useValue: { retrieveAssets: () => of([]) } },
        { provide: ServiceRecordService, useValue: { get: () => of([record]), update } },
        { provide: AuthService, useValue: { currentUser, refresh } },
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(OperativeMaintenance);
    fixture.detectChanges();
  });

  afterEach(() => vi.restoreAllMocks());

  it('shows completed OM records read-only but allows editing open ones', () => {
    fixture.componentInstance['editRecord'](record);
    fixture.detectChanges();
    expect(fixture.componentInstance['eventForm'].disabled).toBe(true);
    expect(fixture.nativeElement.textContent).toContain('ปิดงานแล้ว');
    expect(fixture.nativeElement.querySelector('.event-dialog button[type="submit"]')).toBeNull();
    fixture.componentInstance['saveEvent']();
    expect(update).not.toHaveBeenCalled();

    fixture.componentInstance['editRecord']({ ...record, isCompleted: false });
    fixture.detectChanges();
    expect(fixture.componentInstance['eventForm'].enabled).toBe(true);
    expect(
      fixture.nativeElement.querySelector('.event-dialog button[type="submit"]'),
    ).not.toBeNull();
  });

  it('shows completed OM calendar entries in green without changing open entries', () => {
    fixture.componentInstance['records'].set([record, { ...record, id: 2, isCompleted: false }]);
    for (const view of ['month', 'week'] as const) {
      fixture.componentInstance['setView'](view);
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

  it('only lets an administrator close an open OM job and keeps it visible', () => {
    const active = { ...record, isCompleted: false };
    fixture.componentInstance['records'].set([active]);
    update.mockReturnValue(of({ ...active, isCompleted: true }));
    fixture.detectChanges();
    const listClose = () => fixture.nativeElement.querySelector('.close-job-button') as HTMLButtonElement | null;
    expect(listClose()).not.toBeNull();
    currentUser.set({ id: 2, username: 'tech', fullName: 'Tech', role: 'Technician', isActive: true });
    fixture.detectChanges();
    expect(listClose()).toBeNull();
    fixture.componentInstance['closeRecord'](active);
    expect(update).not.toHaveBeenCalled();
    currentUser.set({ id: 1, username: 'admin', fullName: 'Admin', role: 'Administrator', isActive: true });
    fixture.detectChanges();
    listClose()!.click();
    fixture.detectChanges();
    expect(update).toHaveBeenCalledWith(active.id, { isCompleted: true });
    expect(fixture.nativeElement.querySelector('.event-dialog')).toBeNull();
    for (const view of ['month', 'week'] as const) {
      fixture.componentInstance['setView'](view);
      fixture.detectChanges();
      expect(fixture.nativeElement.querySelector('.calendar-event.completed')).not.toBeNull();
      expect(fixture.nativeElement.querySelector('.selected-events article')).not.toBeNull();
    }
    expect(listClose()).toBeNull();
  });

  it('warns about unsaved edits and shows errors inside the OM dialog', () => {
    const active = { ...record, isCompleted: false };
    fixture.componentInstance['records'].set([active]);
    fixture.componentInstance['editRecord'](active);
    fixture.componentInstance['eventForm'].markAsDirty();
    update.mockReturnValue(throwError(() => ({ status: 403, error: { error: 'ไม่มีสิทธิ์ปิดงาน' } })));
    fixture.detectChanges();
    const close = Array.from(fixture.nativeElement.querySelectorAll('.event-dialog button') as NodeListOf<HTMLButtonElement>)
      .find((button) => button.textContent?.trim() === 'ปิดงาน');
    expect(close).toBeDefined();
    close!.click();
    fixture.detectChanges();
    expect(window.confirm).toHaveBeenCalledWith('ยืนยันการปิดงาน OM? การแก้ไขที่ยังไม่บันทึกจะสูญหาย');
    expect(fixture.nativeElement.querySelector('.event-dialog')).not.toBeNull();
    expect(fixture.nativeElement.textContent).toContain('ไม่มีสิทธิ์ปิดงาน');
    expect(refresh).toHaveBeenCalled();
  });

  it('disables edits while OM closure is pending and leaves a new dialog open', () => {
    const active = { ...record, isCompleted: false };
    const response = new Subject<typeof record>();
    fixture.componentInstance['records'].set([active]);
    fixture.componentInstance['editRecord'](active);
    update.mockReturnValue(response);
    fixture.detectChanges();
    const close = Array.from(fixture.nativeElement.querySelectorAll('.event-dialog button') as NodeListOf<HTMLButtonElement>)
      .find((button) => button.textContent?.trim() === 'ปิดงาน');
    close!.click();
    fixture.detectChanges();
    expect((fixture.nativeElement.querySelector('fieldset') as HTMLFieldSetElement).disabled).toBe(true);
    expect((fixture.nativeElement.querySelector('.event-dialog button[type="submit"]') as HTMLButtonElement).disabled).toBe(true);
    fixture.componentInstance['closeForm']();
    fixture.componentInstance['editRecord'](active);
    expect(fixture.componentInstance['isFormOpen']()).toBe(false);
    fixture.componentInstance['openForm']();
    response.next({ ...active, isCompleted: true });
    fixture.detectChanges();
    expect(fixture.componentInstance['isFormOpen']()).toBe(true);
  });
});
