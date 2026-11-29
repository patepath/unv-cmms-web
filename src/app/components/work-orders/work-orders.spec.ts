import { ComponentFixture, TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { Subject, of, throwError } from 'rxjs';
import { vi } from 'vitest';
import { AssetService } from '../../services/asset.service';
import { AuthService } from '../../services/auth.service';
import { User } from '../../services/user.service';
import { WorkOrder, WorkOrderService } from '../../services/work-order.service';
import { WorkOrders } from './work-orders';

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
  const currentUser = signal<User | null>(null);

  beforeEach(async () => {
    update.mockReset();
    create.mockReset();
    retrieveAssets.mockReset();
    currentUser.set({ id: 1, username: 'admin', fullName: 'Admin', role: 'Administrator', isActive: true });
    retrieveAssets.mockReturnValue(of([
      { id: 1, equipment_code: 'A1', location: 'อาคาร A' },
      { id: 2, equipment_code: 'B2', location: 'อาคาร B' },
    ]));
    vi.spyOn(window, 'confirm').mockReturnValue(false);
    await TestBed.configureTestingModule({
      imports: [WorkOrders],
      providers: [
        { provide: WorkOrderService, useValue: { get: () => of([order]), create, update } },
        { provide: AssetService, useValue: { retrieveAssets } },
        { provide: AuthService, useValue: { currentUser, refresh: vi.fn() } },
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(WorkOrders);
    fixture.detectChanges();
  });

  afterEach(() => vi.restoreAllMocks());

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
    expect(fixture.nativeElement.textContent).toContain('ปิดงานแล้ว');
    expect(fixture.nativeElement.querySelector('.event-dialog button[type="submit"]')).toBeNull();
    fixture.componentInstance['createWorkOrder']();
    expect(update).not.toHaveBeenCalled();

    fixture.componentInstance['editOrder']({ ...order, status: 'Open' });
    fixture.detectChanges();
    expect(fixture.componentInstance['requestForm'].enabled).toBe(true);
    expect(
      fixture.nativeElement.querySelector('.event-dialog button[type="submit"]'),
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
    (fixture.nativeElement.querySelector('.calendar-event') as HTMLElement).click();
    fixture.detectChanges();
    const close = Array.from(
      fixture.nativeElement.querySelectorAll('.event-dialog button') as NodeListOf<HTMLButtonElement>,
    ).find((button) => button.textContent?.trim() === 'ปิดงาน');
    expect(close).toBeDefined();
    close!.click();
    expect(update).not.toHaveBeenCalled();
    vi.mocked(window.confirm).mockReturnValue(true);
    close!.click();
    fixture.detectChanges();
    expect(update).toHaveBeenCalledWith(active.id, { status: 'Completed' });
    expect(fixture.nativeElement.querySelector('.event-dialog')).toBeNull();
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
      fixture.nativeElement.querySelectorAll('.event-dialog button') as NodeListOf<HTMLButtonElement>,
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
    const input = fixture.nativeElement.querySelector('.event-dialog input[formControlName="title"]') as HTMLInputElement;
    input.value = 'เปลี่ยนหัวข้องาน';
    input.dispatchEvent(new Event('input'));
    update.mockReturnValue(throwError(() => ({ status: 403, error: { error: 'ไม่มีสิทธิ์ปิดงาน' } })));
    vi.mocked(window.confirm).mockReturnValue(true);
    const close = Array.from(
      fixture.nativeElement.querySelectorAll('.event-dialog button') as NodeListOf<HTMLButtonElement>,
    ).find((button) => button.textContent?.trim() === 'ปิดงาน');
    close!.click();
    fixture.detectChanges();
    expect(window.confirm).toHaveBeenCalledWith('ยืนยันการปิดงาน Work Order? การแก้ไขที่ยังไม่บันทึกจะสูญหาย');
    expect(fixture.nativeElement.querySelector('.event-dialog')).not.toBeNull();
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
      fixture.nativeElement.querySelectorAll('.event-dialog button') as NodeListOf<HTMLButtonElement>,
    ).find((button) => button.textContent?.trim() === 'ปิดงาน');
    close!.click();
    fixture.detectChanges();
    expect(close!.disabled).toBe(true);
    expect((fixture.nativeElement.querySelector('.event-dialog fieldset') as HTMLFieldSetElement).disabled).toBe(true);
    expect((fixture.nativeElement.querySelector('.event-dialog button[type="submit"]') as HTMLButtonElement).disabled).toBe(true);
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
