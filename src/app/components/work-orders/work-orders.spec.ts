import { ComponentFixture, TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { provideRouter } from '@angular/router';
import { Subject, of, throwError } from 'rxjs';
import { vi } from 'vitest';
import { AssetService } from '../../services/asset.service';
import { AuthService } from '../../services/auth.service';
import { User } from '../../services/user.service';
import { ServiceRecordService } from '../../services/service-record.service';
import { WorkOrder, WorkOrderService } from '../../services/work-order.service';
import { WorkCompletion } from '../work-completion/work-completion';
import { WorkOrders } from './work-orders';
import { By } from '@angular/platform-browser';

describe('WorkOrders completed records', () => {
  let fixture: ComponentFixture<WorkOrders>;
  const order: WorkOrder = {
    id: 1,
    title: 'ตรวจเครื่อง',
    assetId: 1,
    priority: 'Medium',
    assignee: 'Unassigned',
    status: 'Completed',
    scheduledDate: '2026-01-01',
    time: '09:00',
    details: 'ตรวจสายพาน',
    workLog: 'เสร็จแล้ว',
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-01-01T00:00:00Z',
  };
  const update = vi.fn();
  const create = vi.fn();
  const retrieveAssets = vi.fn();
  const getAttachments = vi.fn();
  const uploadAttachments = vi.fn();
  const getTechnicians = vi.fn();
  const currentUser = signal<User | null>(null);

  beforeEach(async () => {
    update.mockReset();
    create.mockReset();
    retrieveAssets.mockReset();
    getAttachments.mockReset().mockReturnValue(of([]));
    uploadAttachments.mockReset();
    getTechnicians.mockReset().mockReturnValue(of([
      { id: 2, fullName: 'ช่างหนึ่ง', username: 'tech1', isActive: true },
      { id: 3, fullName: 'ช่างสอง', username: 'tech2', isActive: false },
    ]));
    currentUser.set({ id: 1, username: 'admin', fullName: 'Admin', role: 'Administrator', isActive: true });
    retrieveAssets.mockReturnValue(of([
      { id: 1, equipment_code: 'A1', location: 'อาคาร A' },
      { id: 2, equipment_code: 'B2', location: 'อาคาร B' },
    ]));
    vi.spyOn(window, 'confirm').mockReturnValue(false);
    await TestBed.configureTestingModule({
      imports: [WorkOrders],
      providers: [
        provideRouter([]),
        { provide: WorkOrderService, useValue: {
          get: () => of([order]), create, update, getAttachments, uploadAttachments, getTechnicians,
          getAttachmentDownloadUrl: (id: number) => `/attachment/${id}`,
          deleteAttachment: vi.fn(),
        } },
        { provide: ServiceRecordService, useValue: {} },
        { provide: AssetService, useValue: { retrieveAssets } },
        { provide: AuthService, useValue: { currentUser, refresh: vi.fn() } },
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(WorkOrders);
    fixture.detectChanges();
  });

  afterEach(() => vi.restoreAllMocks());

  function openActiveOrder(): WorkCompletion {
    const active: WorkOrder = { ...order, status: 'Open' };
    fixture.componentInstance['workOrders'].set([active]);
    fixture.componentInstance['editOrder'](active);
    fixture.detectChanges();
    return fixture.debugElement.query(By.directive(WorkCompletion)).componentInstance;
  }

  it('opens the work section after creating an order', () => {
    create.mockImplementation((draft) => of({ ...order, ...draft, id: 2 }));
    fixture.componentInstance['openForm']();
    fixture.componentInstance['requestForm'].patchValue({ title: 'งานใหม่' });
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('บันทึกใบสั่งงานก่อนเพื่อเพิ่มรายละเอียด');
    fixture.componentInstance['createWorkOrder']();
    fixture.detectChanges();
    expect(fixture.debugElement.query(By.directive(WorkCompletion))).not.toBeNull();
    expect(getAttachments).toHaveBeenCalledWith(2);
  });

  it('lists technicians from the API and saves the selected user', () => {
    create.mockImplementation((draft) => of({ ...order, ...draft, id: 2 }));
    fixture.componentInstance['openForm']();
    fixture.componentInstance['requestForm'].patchValue({ title: 'งานใหม่' });
    fixture.detectChanges();
    const select = fixture.nativeElement.querySelector(
      'select[formControlName="assignee"]',
    ) as HTMLSelectElement;
    expect(Array.from(select.options).map((option) => option.textContent?.trim())).toEqual([
      'Unassigned', 'ช่างหนึ่ง (tech1)', 'ช่างสอง (tech2) (ไม่ใช้งาน)',
    ]);
    select.value = '@tech1';
    select.dispatchEvent(new Event('change'));
    fixture.componentInstance['createWorkOrder']();
    expect(create).toHaveBeenCalledWith(expect.objectContaining({
      assignee: '@tech1', status: 'Assigned',
    }));
  });

  it('distinguishes technicians with identical names', () => {
    getTechnicians.mockReturnValue(of([
      { id: 2, fullName: 'ช่างหนึ่ง', username: 'tech1', isActive: true },
      { id: 3, fullName: 'ช่างหนึ่ง', username: 'tech2', isActive: true },
    ]));
    fixture.componentInstance['openForm']();
    fixture.detectChanges();
    const select = fixture.nativeElement.querySelector(
      'select[formControlName="assignee"]',
    ) as HTMLSelectElement;
    expect(Array.from(select.options).map((option) => option.value)).toEqual([
      'Unassigned', '@tech1', '@tech2',
    ]);
  });

  it('ignores a stale technician response when the dialog is reopened', () => {
    const first = new Subject<{ id: number; fullName: string; username: string; isActive: boolean }[]>();
    getTechnicians.mockReturnValueOnce(first);
    fixture.componentInstance['openForm']();
    fixture.componentInstance['closeForm']();
    fixture.componentInstance['openForm']();
    first.next([{ id: 99, fullName: 'เก่า', username: 'old', isActive: true }]);
    fixture.detectChanges();
    const select = fixture.nativeElement.querySelector(
      'select[formControlName="assignee"]',
    ) as HTMLSelectElement;
    expect(select.textContent).toContain('ช่างหนึ่ง');
    expect(select.textContent).not.toContain('เก่า');
  });

  it('preserves a previous assignee when the technician list is unavailable and allows retry', () => {
    const active: WorkOrder = { ...order, status: 'Open', assignee: 'ชื่อเดิม' };
    fixture.componentInstance['workOrders'].set([active]);
    getTechnicians.mockReturnValueOnce(throwError(() => ({ status: 500 })));
    update.mockImplementation((_id, draft) => of({ ...active, ...draft }));
    fixture.componentInstance['editOrder'](active);
    fixture.detectChanges();
    const select = fixture.nativeElement.querySelector(
      'select[formControlName="assignee"]',
    ) as HTMLSelectElement;
    expect(select.value).toBe('ชื่อเดิม');
    expect(fixture.nativeElement.textContent).toContain('ไม่สามารถโหลดรายชื่อช่างเทคนิคได้');
    const retry = Array.from(fixture.nativeElement.querySelectorAll('button') as NodeListOf<HTMLButtonElement>)
      .find((button) => button.textContent?.trim() === 'ลองอีกครั้ง');
    retry!.click();
    fixture.detectChanges();
    expect(select.value).toBe('ชื่อเดิม');
    expect(select.options.length).toBe(4);
    fixture.componentInstance['createWorkOrder']();
    expect(update).toHaveBeenCalledWith(active.id, expect.objectContaining({ assignee: 'ชื่อเดิม' }));
  });

  it('does not display machine status on work orders and preserves existing status', () => {
    const active: WorkOrder = {
      ...order, status: 'Open',
      workLog: 'สถานะเครื่องจักร: ใช้งานไม่ได้\nรายละเอียดการปฏิบัติงาน: เดิม',
    };
    fixture.componentInstance['workOrders'].set([active]);
    fixture.componentInstance['editOrder'](active);
    update.mockImplementation((_id, draft) => of({ ...active, ...draft }));
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('app-work-completion select[formControlName="machineStatus"]')).toBeNull();
    const details = fixture.nativeElement.querySelector('app-work-completion textarea') as HTMLTextAreaElement;
    expect(details.value).toBe('เดิม');
    details.value = 'ใหม่';
    details.dispatchEvent(new Event('input'));
    fixture.componentInstance['createWorkOrder']();
    expect(update).toHaveBeenCalledWith(active.id, expect.objectContaining({
      workLog: 'สถานะเครื่องจักร: ใช้งานไม่ได้\nรายละเอียดการปฏิบัติงาน: ใหม่',
    }));
  });

  it('previews images and video and saves work and order changes together', async () => {
    const active: WorkOrder = { ...order, status: 'Open' };
    getAttachments.mockReturnValue(of([
      { id: 20, fileName: 'saved.jpg', fileType: 'image/jpeg' },
      { id: 21, fileName: 'saved.mp4', fileType: 'video/mp4' },
    ]));
    update.mockImplementation((_id, draft) => of({ ...active, ...draft }));
    uploadAttachments.mockReturnValue(of({
      uploaded: [
        { id: 22, fileName: 'new.jpg', fileType: 'image/jpeg' },
        { id: 23, fileName: 'new.mp4', fileType: 'video/mp4' },
      ],
      failed: [],
    }));
    const completion = openActiveOrder();
    const section = fixture.nativeElement.querySelector('.work-completion-section') as HTMLElement;
    expect(section.previousElementSibling?.querySelector('textarea[formControlName="details"]')).not.toBeNull();
    expect(section.nextElementSibling?.querySelector('input[formControlName="date"]')).not.toBeNull();
    expect(section.querySelector('img[src="/attachment/20"]')).not.toBeNull();
    expect(section.querySelector('video[src="/attachment/21"]')).not.toBeNull();
    expect(section.querySelector('button[type="submit"]')).toBeNull();

    const image = new File(['image'], 'new.jpg', { type: 'image/jpeg' });
    const video = new File(['video'], 'new.mp4', { type: 'video/mp4' });
    const input = section.querySelector('.media-input') as HTMLInputElement;
    Object.defineProperty(input, 'files', { configurable: true, value: [image, video] });
    input.dispatchEvent(new Event('change'));
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(section.querySelectorAll('.media-gallery .media-item')).toHaveLength(4);
    });
    expect(section.querySelectorAll('video')).toHaveLength(2);
    (section.querySelector('[aria-label="ดูรูปภาพตัวอย่าง"]') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.image-lightbox')).not.toBeNull();
    (fixture.nativeElement.querySelector('.image-lightbox [aria-label="ปิด"]') as HTMLButtonElement).click();
    completion['workCompletionForm'].patchValue({ workDetails: 'ผลตรวจใหม่', machineStatus: 'normal' });
    fixture.componentInstance['requestForm'].patchValue({
      title: 'เปลี่ยนหัวข้อ', assetId: 2, date: '2026-01-02',
    });
    (fixture.nativeElement.querySelector('.dialog-actions button[type="submit"]') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(update).toHaveBeenCalledTimes(1);
    expect(update).toHaveBeenCalledWith(1, expect.objectContaining({
      title: 'เปลี่ยนหัวข้อ',
      assetId: 2,
      scheduledDate: '2026-01-02',
      workLog: 'สถานะเครื่องจักร: ปกติ\nรายละเอียดการปฏิบัติงาน: ผลตรวจใหม่',
    }));
    expect(uploadAttachments).toHaveBeenCalledWith(1, [image, video]);
    expect(fixture.componentInstance['workOrders']()[0].workLog).toContain('ผลตรวจใหม่');
    expect(fixture.nativeElement.querySelector('#work-order-form')).toBeNull();
  });

  it('retains failed uploads for retry and warns before leaving', () => {
    const active: WorkOrder = { ...order, status: 'Open' };
    update.mockImplementation((_id, draft) => of({ ...active, ...draft }));
    uploadAttachments.mockReturnValue(of({ uploaded: [], failed: ['new.jpg'] }));
    const completion = openActiveOrder();
    const image = new File(['image'], 'new.jpg', { type: 'image/jpeg' });
    completion['mediaItems'].set([{ id: 'new', file: image, type: 'image', preview: '' }]);
    completion['workCompletionForm'].patchValue({ workDetails: 'ตรวจแล้ว' });
    fixture.componentInstance['createWorkOrder']();
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('อัปโหลดไฟล์ไม่สำเร็จ: new.jpg');
    expect(completion['mediaItems']()).toHaveLength(1);
    expect(fixture.componentInstance['workOrders']()[0].workLog).toContain('ตรวจแล้ว');
    fixture.componentInstance['closeForm']();
    expect(window.confirm).toHaveBeenCalledWith(
      'ข้อมูลการปฏิบัติงานหรือไฟล์ที่ยังไม่ได้บันทึกจะหายไป ต้องการดำเนินการต่อหรือไม่?',
    );
    expect(fixture.componentInstance['isFormOpen']()).toBe(true);
    uploadAttachments.mockReturnValue(of({
      uploaded: [{ id: 22, fileName: 'new.jpg', fileType: 'image/jpeg' }], failed: [],
    }));
    fixture.componentInstance['createWorkOrder']();
    fixture.detectChanges();
    expect(uploadAttachments).toHaveBeenCalledTimes(2);
    expect(fixture.nativeElement.querySelector('#work-order-form')).toBeNull();
  });

  it('saves edited work details and fields below the work section without attachments', () => {
    const active: WorkOrder = { ...order, status: 'Open' };
    update.mockImplementation((_id, draft) => of({ ...active, ...draft }));
    openActiveOrder();
    const details = fixture.nativeElement.querySelector(
      'app-work-completion textarea',
    ) as HTMLTextAreaElement;
    details.value = 'ตรวจเรียบร้อย';
    details.dispatchEvent(new Event('input'));
    const date = fixture.nativeElement.querySelector('input[formControlName="date"]') as HTMLInputElement;
    date.value = '2026-01-03';
    date.dispatchEvent(new Event('input'));
    const priority = fixture.nativeElement.querySelector(
      'select[formControlName="priority"]',
    ) as HTMLSelectElement;
    priority.value = 'High';
    priority.dispatchEvent(new Event('change'));
    (fixture.nativeElement.querySelector('.dialog-actions button[type="submit"]') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(update).toHaveBeenCalledWith(active.id, expect.objectContaining({
      scheduledDate: '2026-01-03',
      priority: 'High',
      workLog: expect.stringContaining('ตรวจเรียบร้อย'),
    }));
    expect(uploadAttachments).not.toHaveBeenCalled();
    expect(fixture.nativeElement.querySelector('#work-order-form')).toBeNull();
  });

  it('validates changed work details before saving order fields', () => {
    const completion = openActiveOrder();
    completion['workCompletionForm'].patchValue({ workDetails: '' });
    completion['workCompletionForm'].markAsDirty();
    fixture.componentInstance['createWorkOrder']();
    fixture.detectChanges();
    expect(update).not.toHaveBeenCalled();
    expect(fixture.nativeElement.textContent).toContain('กรุณาระบุรายละเอียดการปฏิบัติงาน');
  });

  it('prevents exiting during a combined save and preserves unsaved fields on failure', () => {
    const response = new Subject<WorkOrder>();
    update.mockReturnValue(response);
    const completion = openActiveOrder();
    completion['workCompletionForm'].patchValue({ workDetails: 'ตรวจแล้ว' });
    completion['workCompletionForm'].markAsDirty();
    fixture.componentInstance['requestForm'].patchValue({ title: 'แก้ไขหัวข้อ' });
    fixture.componentInstance['createWorkOrder']();
    fixture.detectChanges();
    expect((fixture.nativeElement.querySelector('.dialog-actions .secondary-button') as HTMLButtonElement).disabled).toBe(true);
    expect((fixture.nativeElement.querySelector('.dialog-actions button[type="submit"]') as HTMLButtonElement).disabled).toBe(true);
    fixture.componentInstance['closeForm']();
    expect(fixture.componentInstance['isFormOpen']()).toBe(true);
    response.error({ error: { error: 'บันทึกไม่สำเร็จ' } });
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('บันทึกไม่สำเร็จ');
    expect(fixture.componentInstance['requestForm'].controls.title.value).toBe('แก้ไขหัวข้อ');
    expect(completion['workCompletionForm'].controls.workDetails.value).toBe('ตรวจแล้ว');
  });

  it('warns once before closing an order with unsaved attachments', () => {
    const active: WorkOrder = { ...order, status: 'Open' };
    const completion = openActiveOrder();
    const image = new File(['image'], 'new.jpg', { type: 'image/jpeg' });
    completion['mediaItems'].set([{ id: 'new', file: image, type: 'image', preview: '' }]);
    update.mockReturnValue(of({ ...active, status: 'Completed' }));
    vi.mocked(window.confirm).mockReturnValue(true);
    fixture.componentInstance['closeOrder'](active, undefined, true);
    fixture.detectChanges();
    expect(window.confirm).toHaveBeenCalledTimes(1);
    expect(window.confirm).toHaveBeenCalledWith('ยืนยันการปิดงาน Work Order? การแก้ไขที่ยังไม่บันทึกจะสูญหาย');
    expect(fixture.nativeElement.querySelector('#work-order-form')).toBeNull();
  });

  it('shows completed orders in green regardless of priority in both calendar views', () => {
    const orders: WorkOrder[] = [
      { ...order, title: 'ปิด High', priority: 'High' },
      { ...order, id: 2, title: 'เปิด High', priority: 'High', status: 'Open' },
      { ...order, id: 3, title: 'ปิด Medium', priority: 'Medium' },
    ];
    fixture.componentInstance['workOrders'].set(orders);
    for (const view of ['month', 'week'] as const) {
      fixture.componentInstance['setView'](view);
      fixture.detectChanges();
      const events = fixture.nativeElement.querySelectorAll('.calendar-event') as NodeListOf<HTMLElement>;
      expect(events).toHaveLength(3);
      expect(events[0].classList.contains('completed')).toBe(true);
      expect(events[0].classList.contains('high')).toBe(false);
      expect(events[0].title).toBe('ปิดงานแล้ว');
      expect(events[1].classList.contains('completed')).toBe(false);
      expect(events[1].classList.contains('high')).toBe(true);
      expect(events[2].classList.contains('completed')).toBe(true);
      expect(getComputedStyle(events[0]).backgroundColor).toBe('rgb(228, 246, 236)');
      expect(getComputedStyle(events[1]).backgroundColor).not.toBe('rgb(228, 246, 236)');
      const badges = fixture.nativeElement.querySelectorAll('.order-meta .priority') as NodeListOf<HTMLElement>;
      expect(getComputedStyle(badges[0]).backgroundColor).toBe('rgb(228, 246, 236)');
      expect(badges[1].classList.contains('completed')).toBe(false);
      expect(getComputedStyle(badges[2]).backgroundColor).toBe('rgb(228, 246, 236)');
    }
  });

  it('changes the event and priority badge to green after closing an order', () => {
    const active: WorkOrder = { ...order, priority: 'High', status: 'In progress' };
    fixture.componentInstance['workOrders'].set([active]);
    update.mockReturnValue(of({
      ...active, status: 'Completed', scheduledDate: '2026-01-01T00:00:00Z',
    }));
    vi.mocked(window.confirm).mockReturnValue(true);
    fixture.detectChanges();
    fixture.componentInstance['closeOrder'](active);
    fixture.detectChanges();
    const event = fixture.nativeElement.querySelector('.calendar-event') as HTMLElement;
    const badge = fixture.nativeElement.querySelector('.order-meta .priority') as HTMLElement;
    expect(getComputedStyle(event).backgroundColor).toBe('rgb(228, 246, 236)');
    expect(getComputedStyle(badge).backgroundColor).toBe('rgb(228, 246, 236)');
    expect(fixture.nativeElement.textContent).not.toContain('เปลี่ยนสถานะ');
    expect(fixture.nativeElement.querySelector('.order-meta button')).toBeNull();
    fixture.componentInstance['setView']('week');
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.calendar-event.completed')).not.toBeNull();
    expect(fixture.nativeElement.querySelector('.selected-events article')?.textContent).toContain(active.title);
  });

  it('displays completed orders read-only and allows open orders to be edited', () => {
    fixture.componentInstance['editOrder'](order);
    fixture.detectChanges();
    expect(fixture.componentInstance['requestForm'].disabled).toBe(true);
    expect((fixture.nativeElement.querySelector('app-work-completion textarea') as HTMLTextAreaElement).disabled).toBe(true);
    expect(fixture.nativeElement.querySelector('app-work-completion .media-input')).toBeNull();
    expect(fixture.nativeElement.textContent).toContain('ปิดงานแล้ว');
    expect(fixture.nativeElement.querySelector('.dialog-actions button[type="submit"]')).toBeNull();
    fixture.componentInstance['createWorkOrder']();
    expect(update).not.toHaveBeenCalled();

    fixture.componentInstance['editOrder']({ ...order, status: 'Open' });
    fixture.detectChanges();
    expect(fixture.componentInstance['requestForm'].enabled).toBe(true);
    expect(
      fixture.nativeElement.querySelector('.dialog-actions button[type="submit"]'),
    ).not.toBeNull();
  });

  it('requires confirmation before changing status to completed', () => {
    fixture.componentInstance['closeOrder']({ ...order, status: 'In progress' });
    expect(window.confirm).toHaveBeenCalledWith('ยืนยันการปิดงาน Work Order?');
    expect(update).not.toHaveBeenCalled();
  });

  it('only shows and allows the close action for administrators', () => {
    const active: WorkOrder = { ...order, status: 'In progress' };
    fixture.componentInstance['workOrders'].set([active]);
    fixture.detectChanges();
    const closeButton = () => Array.from(
      fixture.nativeElement.querySelectorAll('.order-meta button') as NodeListOf<HTMLButtonElement>,
    ).find((button) => button.textContent?.trim() === 'ปิดงาน');
    expect(closeButton()).toBeDefined();
    currentUser.set({ id: 2, username: 'tech', fullName: 'Tech', role: 'Technician', isActive: true });
    fixture.detectChanges();
    expect(closeButton()).toBeUndefined();
    vi.mocked(window.confirm).mockReturnValue(true);
    fixture.componentInstance['closeOrder'](active);
    fixture.componentInstance['advanceStatus'](active);
    expect(update).not.toHaveBeenCalled();
    currentUser.set({ id: 1, username: 'admin', fullName: 'Admin', role: 'Administrator', isActive: false });
    fixture.detectChanges();
    expect(closeButton()).toBeUndefined();
    fixture.componentInstance['closeOrder'](active);
    expect(update).not.toHaveBeenCalled();
    currentUser.set(null);
    fixture.detectChanges();
    expect(closeButton()).toBeUndefined();
  });

  it('surfaces a rejected close request and revalidates the user', () => {
    const active: WorkOrder = { ...order, status: 'In progress' };
    fixture.componentInstance['workOrders'].set([active]);
    update.mockReturnValue(throwError(() => ({ status: 403, error: { error: 'ไม่มีสิทธิ์ปิดงาน' } })));
    vi.mocked(window.confirm).mockReturnValue(true);
    fixture.detectChanges();
    const button = fixture.nativeElement.querySelector('.order-meta button') as HTMLButtonElement;
    button.click();
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('ไม่มีสิทธิ์ปิดงาน');
    expect(TestBed.inject(AuthService).refresh).toHaveBeenCalled();
    expect(fixture.componentInstance['updatingOrderIds']().size).toBe(0);
  });

  it('lets an administrator close an order from the edit dialog', () => {
    const active: WorkOrder = { ...order, status: 'In progress' };
    fixture.componentInstance['workOrders'].set([active]);
    update.mockReturnValue(of({
      ...active, status: 'Completed', scheduledDate: '2026-01-01T00:00:00Z',
    }));
    fixture.detectChanges();
    fixture.componentInstance['editOrder'](active);
    fixture.detectChanges();
    const close = Array.from(
      fixture.nativeElement.querySelectorAll('.dialog-actions button') as NodeListOf<HTMLButtonElement>,
    ).find((button) => button.textContent?.trim() === 'ปิดงาน');
    expect(close).toBeDefined();
    close!.click();
    expect(update).not.toHaveBeenCalled();
    vi.mocked(window.confirm).mockReturnValue(true);
    close!.click();
    fixture.detectChanges();
    expect(update).toHaveBeenCalledWith(active.id, { status: 'Completed' });
    expect(fixture.nativeElement.querySelector('#work-order-form')).toBeNull();
    expect(fixture.nativeElement.querySelector('.calendar-event.completed')).not.toBeNull();
    expect(fixture.nativeElement.querySelector('.selected-events article')?.textContent).toContain(active.title);
  });

  it('keeps an order visible when advancing its status returns a timestamp', () => {
    const active: WorkOrder = { ...order, status: 'Open' };
    fixture.componentInstance['workOrders'].set([active]);
    update.mockReturnValue(of({
      ...active, status: 'Assigned', scheduledDate: '2026-01-01T00:00:00Z',
    }));
    fixture.detectChanges();
    fixture.componentInstance['advanceStatus'](active);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.calendar-event')?.textContent).toContain(active.title);
    expect(fixture.nativeElement.querySelector('.selected-events article')?.textContent).toContain('Assigned');
  });

  it('hides the dialog close action for other users, completed orders and new orders', () => {
    const active: WorkOrder = { ...order, status: 'Open' };
    fixture.componentInstance['workOrders'].set([active, { ...order, id: 2 }]);
    const dialogClose = () => Array.from(
      fixture.nativeElement.querySelectorAll('.dialog-actions button') as NodeListOf<HTMLButtonElement>,
    ).find((button) => button.textContent?.trim() === 'ปิดงาน');
    fixture.componentInstance['editOrder'](active);
    fixture.detectChanges();
    expect(dialogClose()).toBeDefined();
    currentUser.set({ id: 2, username: 'tech', fullName: 'Tech', role: 'Technician', isActive: true });
    fixture.detectChanges();
    expect(dialogClose()).toBeUndefined();
    currentUser.set({ id: 1, username: 'admin', fullName: 'Admin', role: 'Administrator', isActive: false });
    fixture.detectChanges();
    expect(dialogClose()).toBeUndefined();
    currentUser.set({ id: 1, username: 'admin', fullName: 'Admin', role: 'Administrator', isActive: true });
    fixture.componentInstance['editOrder']({ ...order, id: 2 });
    fixture.detectChanges();
    expect(dialogClose()).toBeUndefined();
    fixture.componentInstance['openForm']();
    fixture.detectChanges();
    expect(dialogClose()).toBeUndefined();
  });

  it('warns about unsaved edits and keeps the dialog open when closing fails', () => {
    const active: WorkOrder = { ...order, status: 'Open' };
    fixture.componentInstance['workOrders'].set([active]);
    fixture.componentInstance['editOrder'](active);
    fixture.detectChanges();
    const input = fixture.nativeElement.querySelector('#work-order-form input[formControlName="title"]') as HTMLInputElement;
    input.value = 'เปลี่ยนหัวข้องาน';
    input.dispatchEvent(new Event('input'));
    update.mockReturnValue(throwError(() => ({ status: 403, error: { error: 'ไม่มีสิทธิ์ปิดงาน' } })));
    vi.mocked(window.confirm).mockReturnValue(true);
    const close = Array.from(
      fixture.nativeElement.querySelectorAll('.dialog-actions button') as NodeListOf<HTMLButtonElement>,
    ).find((button) => button.textContent?.trim() === 'ปิดงาน');
    close!.click();
    fixture.detectChanges();
    expect(window.confirm).toHaveBeenCalledWith('ยืนยันการปิดงาน Work Order? การแก้ไขที่ยังไม่บันทึกจะสูญหาย');
    expect(fixture.nativeElement.querySelector('#work-order-form')).not.toBeNull();
    expect(input.value).toBe('เปลี่ยนหัวข้องาน');
    expect(fixture.nativeElement.textContent).toContain('ไม่มีสิทธิ์ปิดงาน');
  });

  it('prevents concurrent edits and does not close a different dialog when the request completes', () => {
    const active: WorkOrder = { ...order, status: 'Open' };
    const response = new Subject<WorkOrder>();
    fixture.componentInstance['workOrders'].set([active]);
    fixture.componentInstance['editOrder'](active);
    update.mockReturnValue(response);
    vi.mocked(window.confirm).mockReturnValue(true);
    fixture.detectChanges();
    const close = Array.from(
      fixture.nativeElement.querySelectorAll('.dialog-actions button') as NodeListOf<HTMLButtonElement>,
    ).find((button) => button.textContent?.trim() === 'ปิดงาน');
    close!.click();
    fixture.detectChanges();
    expect(close!.disabled).toBe(true);
    expect((fixture.nativeElement.querySelector('#work-order-form fieldset') as HTMLFieldSetElement).disabled).toBe(true);
    expect((fixture.nativeElement.querySelector('.dialog-actions button[type="submit"]') as HTMLButtonElement).disabled).toBe(true);
    fixture.componentInstance['createWorkOrder']();
    expect(update).toHaveBeenCalledTimes(1);
    fixture.componentInstance['closeForm']();
    fixture.componentInstance['editOrder'](active);
    expect(fixture.componentInstance['isFormOpen']()).toBe(false);
    fixture.componentInstance['openForm']();
    response.next({ ...active, status: 'Completed' });
    fixture.detectChanges();
    expect(fixture.componentInstance['isFormOpen']()).toBe(true);
    expect(fixture.componentInstance['editingOrderId']()).toBeNull();
  });

  it('creates and edits order details in the calendar', () => {
    create.mockImplementation((draft) => of({ ...order, ...draft, id: 2 }));
    fixture.componentInstance['openForm']();
    fixture.componentInstance['requestForm'].patchValue({
      title: 'งานใหม่',
      details: '  ตรวจมอเตอร์  ',
    });
    fixture.componentInstance['createWorkOrder']();
    expect(create.mock.calls[0][0].details).toBe('ตรวจมอเตอร์');
    expect(create.mock.calls[0][0].assetId).toBeNull();
    expect(create.mock.calls[0][0]).not.toHaveProperty('asset');

    update.mockImplementation((_id, draft) => of({ ...order, ...draft }));
    fixture.componentInstance['editOrder']({ ...order, status: 'Open' });
    expect(fixture.componentInstance['requestForm'].value.details).toBe('ตรวจสายพาน');
    fixture.componentInstance['requestForm'].patchValue({ details: 'ตรวจใบพัด' });
    fixture.componentInstance['createWorkOrder']();
    expect(update.mock.calls[0][1].details).toBe('ตรวจใบพัด');
    expect(update.mock.calls[0][1]).not.toHaveProperty('assetId');
    expect(update.mock.calls[0][1]).not.toHaveProperty('workLog');
  });

  it('shows equipment code and location and creates a linked order', () => {
    create.mockImplementation((draft) => of({ ...order, ...draft, id: 2 }));
    fixture.componentInstance['openForm']();
    fixture.detectChanges();
    const select = fixture.nativeElement.querySelector('select[formControlName="assetId"]') as HTMLSelectElement;
    expect(select.options[0].textContent).toContain('ไม่ระบุเครื่องจักร');
    expect(select.options[1].textContent).toContain('A1 - อาคาร A');
    expect(select.options[2].textContent).toContain('B2 - อาคาร B');
    select.value = select.options[2].value;
    select.dispatchEvent(new Event('change'));
    fixture.componentInstance['requestForm'].patchValue({ title: 'งานใหม่' });
    fixture.componentInstance['createWorkOrder']();
    expect(create.mock.calls[0][0].assetId).toBe(2);
  });

  it('preserves, changes and clears an existing equipment selection', () => {
    update.mockImplementation((_id, draft) => of({ ...order, ...draft }));
    fixture.componentInstance['editOrder']({ ...order, status: 'Open' });
    fixture.detectChanges();
    let select = fixture.nativeElement.querySelector('select[formControlName="assetId"]') as HTMLSelectElement;
    expect(select.selectedOptions[0].textContent).toContain('A1 - อาคาร A');
    fixture.componentInstance['createWorkOrder']();
    expect(update.mock.calls[0][1]).not.toHaveProperty('assetId');

    fixture.componentInstance['editOrder']({ ...order, status: 'Open' });
    fixture.detectChanges();
    select = fixture.nativeElement.querySelector('select[formControlName="assetId"]') as HTMLSelectElement;
    select.value = select.options[2].value;
    select.dispatchEvent(new Event('change'));
    fixture.componentInstance['createWorkOrder']();
    expect(update.mock.calls[1][1].assetId).toBe(2);

    fixture.componentInstance['editOrder']({ ...order, status: 'Open' });
    fixture.detectChanges();
    select = fixture.nativeElement.querySelector('select[formControlName="assetId"]') as HTMLSelectElement;
    select.value = select.options[0].value;
    select.dispatchEvent(new Event('change'));
    fixture.componentInstance['createWorkOrder']();
    expect(update.mock.calls[2][1].assetId).toBeNull();
  });

  it('preserves the original equipment if loading fails and allows retry', () => {
    retrieveAssets.mockReturnValueOnce(throwError(() => ({ error: { error: 'โหลดเครื่องจักรไม่สำเร็จ' } })));
    update.mockImplementation((_id, draft) => of({ ...order, ...draft }));
    fixture.componentInstance['editOrder']({ ...order, status: 'Open' });
    fixture.detectChanges();
    const select = fixture.nativeElement.querySelector('select[formControlName="assetId"]') as HTMLSelectElement;
    expect(select.selectedOptions[0].textContent).toContain('ไม่พบข้อมูลเครื่องจักรที่เลือก');
    expect(fixture.nativeElement.textContent).toContain('โหลดเครื่องจักรไม่สำเร็จ');
    const retry = Array.from(fixture.nativeElement.querySelectorAll('button') as NodeListOf<HTMLButtonElement>)
      .find((button) => button.textContent?.trim() === 'ลองอีกครั้ง');
    if (!retry) throw new Error('Retry button not found');
    retry.click();
    fixture.detectChanges();
    expect(select.selectedOptions[0].textContent).toContain('A1 - อาคาร A');
    fixture.componentInstance['createWorkOrder']();
    expect(update.mock.calls[0][1]).not.toHaveProperty('assetId');
  });

  it('does not remove an existing equipment association when saving after a loading failure', () => {
    retrieveAssets.mockReturnValueOnce(throwError(() => ({ status: 500 })));
    update.mockImplementation((_id, draft) => of({ ...order, ...draft }));
    fixture.componentInstance['editOrder']({ ...order, status: 'Open' });
    fixture.detectChanges();
    fixture.componentInstance['createWorkOrder']();
    expect(update.mock.calls[0][1]).not.toHaveProperty('assetId');
  });

  it('ignores a previous equipment request when the form is reopened', () => {
    const first = new Subject<{ id: number; equipment_code: string; location: string }[]>();
    retrieveAssets.mockReturnValueOnce(first);
    fixture.componentInstance['openForm']();
    fixture.componentInstance['closeForm']();
    fixture.componentInstance['openForm']();
    first.next([{ id: 3, equipment_code: 'OLD', location: 'old' }]);
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('A1 - อาคาร A');
    expect(fixture.nativeElement.textContent).not.toContain('OLD');
  });
});
